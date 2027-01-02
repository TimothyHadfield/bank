"""Many Bank tables at once, for training the 3-8 player Expert (docs/fair-expert-plan.md).

Everybody still in chooses on the same pot at the same moment; a seat's inputs never contain a choice made on that pot.
Rolls 1-3 can't bust, so a round starts at roll 3 (only Easy may bank before that, as in js/bots.mjs).
Hard, Medium and Easy are the site's own players (js/bots.mjs); where the site takes a fixed draw from a player's name,
this takes a random one.
"""
import json, os, re
import torch

ME, OLD, HARD, MED, EASY, FIXED, COPY, CHASE, ROLLS, LAST = range(10)
NAMES = ["me", "old", "hard", "medium", "easy", "fixed", "copier", "chaser", "rolls", "last"]
S = 8
OTHERS = torch.tensor([[j for j in range(S) if j != i] for i in range(S)])
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")


class SiteNet:
    """js/net-weights.mjs (Medium's network)."""
    def __init__(self):
        t = open(os.path.join(ROOT, "js", "net-weights.mjs"), encoding="utf-8").read()
        d = json.loads(re.sub(r"([{,]\s*)([A-Za-z]\w*)\s*:", r'\1"\2":', t[t.index("{", t.index("NET")):t.rindex("}") + 1]))
        self.w = [(torch.tensor(d[f"w{i}"], dtype=torch.float32), torch.tensor(d[f"b{i}"], dtype=torch.float32)) for i in range(3)]

    def __call__(self, x):
        for i, (w, b) in enumerate(self.w):
            x = x @ w.T + b
            if i < 2: x = x.relu()
        return torch.sigmoid(x[:, 0] - x[:, 1])


def sq(x):
    return torch.stack([torch.sign(x), torch.tanh(x / 30), torch.tanh(x / 150), torch.tanh(x / 600)], -1)


class Tables:
    def __init__(self, B, deal, seed=1):
        """deal(k) -> (n, rounds, kind[k,8], T[k,8]) for k new games."""
        self.B, self.deal, self.site = B, deal, SiteNet()
        torch.manual_seed(seed)
        z = lambda *s: torch.zeros(*s)
        self.n = torch.zeros(B, dtype=torch.long); self.R = z(B); self.left = z(B); self.pot = z(B); self.roll = z(B)
        self.score = z(B, S); self.gain = z(B, S); self.nb = z(B, S); self.lg = z(B, S); self.T = z(B, S); self.jit = z(B, S); self.draw = z(B, S)
        self.out = torch.ones(B, S, dtype=torch.bool); self.absent = torch.ones(B, S, dtype=torch.bool); self.kind = torch.zeros(B, S, dtype=torch.long)
        self.game(torch.arange(B)); self.round(torch.arange(B))

    def game(self, i):
        n, R, kind, T = self.deal(len(i))
        self.n[i] = n; self.R[i] = R.float(); self.left[i] = R.float() - 1; self.kind[i] = kind; self.T[i] = T.float()
        self.absent[i] = torch.arange(S)[None] >= n[:, None]
        for a in (self.score, self.nb, self.lg): a[i] = 0

    def easy_target(self, i):
        r = (self.R - self.left)[i].long()
        return 60 + ((torch.arange(S)[None] * 37 + r[:, None] * 53) % 9) * 15.0

    def round(self, i):
        k = len(i)
        if not k: return
        self.out[i] = self.absent[i]; self.gain[i] = 0; self.jit[i] = torch.rand(k, S); self.draw[i] = torch.rand(k, S)
        d = torch.randint(1, 7, (k, 3, 2)).sum(-1).float(); d = torch.where(d == 7, 70.0, d); p = d.cumsum(1)
        tgt = self.easy_target(i); easy = (self.kind[i] == EASY) & ~self.absent[i]
        for r in (0, 1):                                           # Easy may take the pot before roll 3
            b = easy & ~self.out[i] & (p[:, r:r + 1] >= tgt)
            self.gain[i] = torch.where(b, p[:, r:r + 1].expand(k, S), self.gain[i]); self.score[i] += b * p[:, r:r + 1]; self.out[i] |= b
        self.pot[i] = p[:, 2]; self.roll[i] = 3
        # a table where every Easy left early and nobody else sits can't happen: there is always somebody else or a later pot
        e = self.out[i].all(1)
        if e.any(): self.finish(i[e])

    def finish(self, i):
        """Round over at tables i; returns nothing, fills self.ended / self.share for games that ended."""
        g = self.gain[i]; self.nb[i] += g > 0; self.lg[i] += torch.where(g > 0, torch.log(g.clamp(min=1)), torch.zeros(()))
        self.left[i] -= 1
        e = i[self.left[i] < 0]
        if len(e):
            s = self.score[e].masked_fill(self.absent[e], -1); w = (s == s.max(1, keepdim=True)[0]).float()
            self.ended[e] = True; self.share[e] = w / w.sum(1, keepdim=True); self.final_kind[e] = self.kind[e]; self.final_n[e] = self.n[e]; self.final_R[e] = self.R[e]; self.final_T[e] = self.T[e]
            self.game(e)
        self.round(i)

    # ---- what a seat may look at
    def inputs(self, b, m):
        """Inputs of seats m at tables b: (rivals [k,7,16], present [k,7], own [k,17])."""
        o = OTHERS[m]; B = b[:, None]
        here = ~self.absent[B, o]; my = self.score[b, m][:, None]; his = self.score[B, o]; pot = self.pot[b][:, None]
        played = (self.R - 1 - self.left)[b][:, None]; nb = self.nb[B, o]
        riv = torch.cat([sq(my - his), sq(my + pot - his), sq(my - his - pot),
                         torch.stack([(~self.out[B, o]).float(), nb / played.clamp(min=1), self.lg[B, o] / nb.clamp(min=1) / 7, (played / 20).expand_as(his)], -1)], -1)
        best = his.masked_fill(~here, -1e9).max(1)[0]; left = self.left[b]; p = self.pot[b]; n = self.n[b].float()
        own = torch.cat([torch.stack([torch.log(p.clamp(min=1)) / 7, torch.tanh(p / 150), torch.tanh(p / 600), left / 20, 1 / (left + 1), (left == 0).float(), (left == 1).float(),
                                      n / 8, (~self.out[b]).sum(1) / 8.0], -1), sq(my[:, 0] - best), sq(my[:, 0] + p - best)], -1)
        return riv * here[..., None], here, own

    def site_prob(self, b, m):
        """js/bots.mjs netInputs + network."""
        o = OTHERS[m]; B = b[:, None]; here = ~self.absent[B, o]
        sc = self.score[b].masked_fill(self.absent[b], -1e9); my = self.score[b, m]; his = self.score[B, o].masked_fill(~here, -1e9)
        keep = torch.sort(torch.sort(his, dim=1, descending=True, stable=True)[1][:, :5], dim=1)[0]
        h5 = his.gather(1, keep); in5 = (~self.out[B, o]).gather(1, keep).float(); h5 = h5.clamp(min=0) / 1000
        lo = self.score[b].masked_fill(self.absent[b], 1e9).min(1)[0]; hi = sc.max(1)[0]; hiO = his.max(1)[0]
        left = self.left[b]; p = self.pot[b]; n = self.n[b].float(); ro = self.roll[b]
        r = 10 - left.clamp(max=9)
        x = torch.stack([p / 1000, ro / 10, r.clamp(min=1) / 10, my / 1000, (~self.out[b]).sum(1).clamp(max=6) / 6.0, left.clamp(max=9) / 10, (left == 0).float(), (ro - 3).clamp(min=0) / 10,
                         (1 + (sc > my[:, None]).sum(1)) / n, (my - hi) / 1000, (my - lo) / 1000, (my + p >= hiO).float()], 1)
        return self.site(torch.cat([x, h5, in5], 1))

    def rules(self, b, m):
        o = OTHERS[m]; B = b[:, None]; my = self.score[b, m]; lead = self.score[B, o].masked_fill(self.absent[B, o], 0).max(1)[0]
        left = self.left[b]; nin = (~self.out[b]).sum(1); gap = lead - my; per = gap / (left + 1)
        T = 146.8 + 22.75 * (nin - 2) + torch.where(gap > 0, 1.38 * per * (1 + 2.57 / (left + 1)), 0.1 * per)
        T = (T * (1 + 0.25 * (self.jit[b, m] * 2 - 1))).clamp(min=30)
        return (self.pot[b] >= T) | (self.roll[b] >= 19)

    def last_round(self, b, m):
        """js/bots.mjs finalRound: 1 bank, 0 stay, -1 no answer."""
        o = OTHERS[m]; B = b[:, None]; here = ~self.absent[B, o]; isin = here & ~self.out[B, o]; his = self.score[B, o]
        bb = his.masked_fill(~(here & self.out[B, o]), 0).max(1)[0].clamp(min=0); bi = his.masked_fill(~isin, -1).max(1)[0]
        my = self.score[b, m]; tot = my + self.pot[b]; a = torch.full_like(my, -1)
        a = torch.where((bi + self.pot[b] <= tot - 1) & (my >= bi), 1.0, a)
        a = torch.where(tot <= bi, 0.0, a); a = torch.where(bi < 0, 1.0, a); a = torch.where(tot <= bb, 0.0, a)
        return torch.where(self.left[b] == 0, a, -1.0)

    def others_bank(self):
        """Choices of every seat that is not a network of ours."""
        bank = torch.zeros(self.B, S, dtype=torch.bool); live = ~self.out; pot = self.pot[:, None]; k = self.kind
        tgt = self.easy_target(torch.arange(self.B)); banked = self.out & ~self.absent; someone = banked.any(1, keepdim=True)
        bank |= (k == EASY) & (pot >= tgt)
        bank |= (k == FIXED) & (pot >= self.T)
        bank |= (k == COPY) & ((pot >= self.T) | someone)
        bank |= (k == LAST) & someone
        bank |= (k == ROLLS) & (self.roll[:, None] >= self.T)
        sc = self.score.masked_fill(self.absent, -1e9); top = sc.max(1, keepdim=True)[0]; ahead = self.score >= top
        bank |= (k == CHASE) & torch.where(ahead, pot >= self.T, self.score + pot > top)
        b, m = torch.nonzero(live & ((k == HARD) | (k == MED)), as_tuple=True)
        if len(b):
            hard = k[b, m] == HARD; n = self.n[b]; short = self.R[b] <= 5; d = self.draw[b, m]
            net = torch.rand(len(b)) < self.site_prob(b, m); easy = self.pot[b] >= tgt[b, m]
            med = torch.where(d < 0.5, easy, net); ru = self.rules(b, m)
            lng = torch.where(n == 2, ru, torch.where((n >= 5) & (d < 0.35), easy, net))
            sh = torch.where(n >= 6, med, torch.where(d < 0.5, ru, net))
            f = self.last_round(b, m); h = torch.where(short, sh, lng); h = torch.where(f >= 0, f > 0, h)
            bank[b, m] = torch.where(hard, h, med)
        return bank & live

    def step(self, bank):
        """All choices at once, then the dice. Fills ended, share, final_*."""
        B = self.B
        self.ended = torch.zeros(B, dtype=torch.bool); self.share = torch.zeros(B, S); self.final_kind = self.kind.clone(); self.final_n = self.n.clone(); self.final_R = self.R.clone(); self.final_T = self.T.clone()
        bank = bank & ~self.out; p = self.pot[:, None]
        self.gain = torch.where(bank, p, self.gain); self.score += bank * p; self.out |= bank
        empty = self.out.all(1)
        a = torch.randint(1, 7, (B,)); c = torch.randint(1, 7, (B,)); t = a + c
        bust = ~empty & (t == 7)
        self.pot = torch.where(a == c, self.pot * 2, self.pot + t); self.roll += 1
        over = torch.nonzero(empty | bust)[:, 0]
        if len(over): self.finish(over)


class Net(torch.nn.Module):
    def __init__(self, h=32, g=64):
        super().__init__(); L = torch.nn.Linear
        self.r1, self.r2 = L(33, h), L(h, h); self.h1, self.h2 = L(2 * h + 17, g), L(g, 32); self.pi, self.v = L(32, 1), L(32, 1)
        torch.nn.init.zeros_(self.pi.weight); torch.nn.init.constant_(self.pi.bias, -1.5)

    def forward(self, riv, here, own):
        x = torch.cat([riv, own[:, None].expand(-1, 7, -1)], -1)
        x = self.r2(self.r1(x).relu()).relu() * here[..., None]
        y = torch.cat([x.sum(1) / 4, x.max(1)[0], own], -1)
        y = self.h2(self.h1(y).relu()).relu()
        return self.pi(y)[:, 0], self.v(y)[:, 0]
