"""Trains the 3-8 player Expert (docs/fair-expert-plan.md): PPO on win share, against itself, older copies and a crowd.

  python tools/fair/train.py OUT_DIR MINUTES SEED [selfshare] [--beat FILE.pt]

--beat: the searcher. Trains a rival against a frozen Expert that fills every other seat (bar 4), tables of 2-8.
"""
import copy, os, sys, time
import torch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from table import *


def dealer(selfshare, beat):
    R4 = torch.tensor([5, 10, 15, 20])
    def deal(k):
        n = torch.where(torch.rand(k) < 0.06, 2, torch.randint(3, 9, (k,)))
        if beat: n = torch.randint(3, 9, (k,))                                    # 2 players: the exact worst rival instead
        R = torch.where(torch.rand(k) < 0.75, R4[torch.randint(0, 4, (k,))], torch.randint(1, 21, (k,)))
        if beat:
            kind = torch.full((k, S), OLD); kind[torch.arange(k), (torch.rand(k) * n).long()] = ME
            return n, R, kind, torch.zeros(k, S)
        def draw(*s):
            w = torch.tensor([0.0, 1.5, 2, 1.5, 1, 3, 1, 1, 0.7, 0.4]); return torch.multinomial(w, s[0] * s[1], replacement=True).view(*s)
        mix = draw(k, S); same = draw(k, 1).expand(k, S); u = torch.rand(k, 1)
        kind = torch.where(u < selfshare, torch.where(torch.rand(k, S) < 0.25, OLD, ME), torch.where(u < selfshare + (1 - selfshare) * 0.4, same, mix))
        kind[torch.arange(k), (torch.rand(k) * n).long()] = ME
        lt = lambda *s: torch.exp(torch.rand(*s) * 2.3 + 4.1)                       # 60 to 600, most people
        wide = lambda *s: torch.exp(torch.rand(*s) * 5.3 + 3.9)                     # 50 to 10,000
        T = torch.where(torch.rand(k, S) < 0.7, lt(k, S), wide(k, S)); T1 = torch.where(torch.rand(k, 1) < 0.5, lt(k, 1), wide(k, 1)).expand(k, S)
        T = torch.where((u >= selfshare) & (torch.rand(k, 1) < 0.5), T1, T).round()
        high = float(os.environ.get("HIGH", 0))                                      # extra share of fixed players who wait for 1,000 to 10,000
        if high: T = torch.where(torch.rand(k, 1) < high, torch.exp(torch.rand(k, 1) * 2.303 + 6.908).expand(k, S).round(), T)
        T = torch.where(kind == ROLLS, torch.randint(3, 12, (k, S)).float(), T)
        return n, R, kind, T
    return deal


def main():
    out, minutes, seed = sys.argv[1], float(sys.argv[2]), int(sys.argv[3]); rest = sys.argv[4:]
    beat = rest[rest.index("--beat") + 1] if "--beat" in rest else None
    selfshare = float(rest[0]) if rest and not rest[0].startswith("--") else 0.3
    os.makedirs(out, exist_ok=True); torch.set_num_threads(int(os.environ.get("THREADS", 4)))
    B, H = int(os.environ.get("TABLES", 6144)), 48
    env = Tables(B, dealer(selfshare, beat), seed); net = Net(); opt = torch.optim.Adam(net.parameters(), lr=1e-3, eps=1e-5)
    pool = [copy.deepcopy(net)]
    if beat: pool = [Net()]; pool[0].load_state_dict(torch.load(beat))
    t0 = last = time.time(); it = games = 0; tab = torch.zeros(9, 10); cnt = torch.zeros(9, 10)
    updates = int(os.environ.get("UPDATES", 0))                                          # a budget that doesn't depend on the machine; MINUTES is then only a stop
    while (el := (time.time() - t0) / 60) < minutes and not (updates and it >= updates):
        f = it / updates if updates else el / minutes
        for g in opt.param_groups: g["lr"] = 1e-3 * (1 - f) + 3e-5
        ent = (0.01 * (1 - f) ** 2 + 0.0003) * float(os.environ.get("ENT", 1))
        old = pool[torch.randint(0, len(pool), ()).item()]; rec = []
        with torch.no_grad():
            for _ in range(H):
                bank = env.others_bank(); live = ~env.out
                b, m = torch.nonzero(live & (env.kind == OLD), as_tuple=True)
                if len(b): bank[b, m] = torch.rand(len(b)) < torch.sigmoid(old(*env.inputs(b, m))[0])
                b, m = torch.nonzero(live & (env.kind == ME), as_tuple=True)
                x = env.inputs(b, m); lo, v = net(*x); act = torch.rand(len(b)) < torch.sigmoid(lo); bank[b, m] = act
                env.step(bank)
                lp = torch.nn.functional.logsigmoid(torch.where(act, lo, -lo))
                rec.append((b, m, x, act, lp, v, env.ended, env.share))
                e = env.ended
                if e.any():
                    games += int(e.sum()); k = env.final_kind[e]; n = env.final_n[e]; sh = env.share[e]; here = torch.arange(S)[None] < n[:, None]
                    mine = here & (k == ME); cnt[:, 0] += torch.bincount(n, mine.sum(1).float(), minlength=9); tab[:, 0] += torch.bincount(n, (sh * mine).sum(1), minlength=9)
            # advantages, walking back over each seat's own choices
            nv = torch.zeros(B, S); na = torch.zeros(B, S); seen = torch.zeros(B, S, dtype=torch.bool); data = []
            for b, m, x, act, lp, v, ended, share in reversed(rec):
                nv[ended] = share[ended]; na[ended] = 0; seen[ended] = True
                ok = seen[b, m]; d = nv[b, m] - v; a = d + 0.97 * na[b, m]
                data.append(([t[ok] for t in x], act[ok], lp[ok], a[ok], (a + v)[ok]))
                nv[b, m] = v; na[b, m] = torch.where(ok, a, 0.0); seen[b, m] = True
            X = [torch.cat([d[0][i] for d in data]) for i in range(3)]; A, LP, ADV, RET = (torch.cat([d[i] for d in data]) for i in range(1, 5))
        adv = (ADV - ADV.mean()) / (ADV.std() + 1e-8); N = len(A)
        for _ in range(2):
            for p in torch.randperm(N).split(16384):
                if len(p) < 4096: continue
                lo, v = net(X[0][p], X[1][p], X[2][p]); lp = torch.nn.functional.logsigmoid(torch.where(A[p], lo, -lo)); r = (lp - LP[p]).exp(); a = adv[p]
                pr = torch.sigmoid(lo); H_ = -(pr * torch.nn.functional.logsigmoid(lo) + (1 - pr) * torch.nn.functional.logsigmoid(-lo)).mean()
                loss = -torch.min(r * a, r.clamp(0.85, 1.15) * a).mean() + 2 * ((v - RET[p]) ** 2).mean() - ent * H_
                opt.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_(net.parameters(), 0.5); opt.step()
        it += 1
        if not beat and it % 40 == 0: pool = (pool + [copy.deepcopy(net)])[-12:]
        if time.time() - last > float(os.environ.get("LOG", 120)):
            last = time.time(); s = tab[:, 0] / cnt[:, 0].clamp(min=1)
            print(f"{el:5.1f} min, {it} updates, {games / 1e6:.2f}M games, {N} choices, banks {A.float().mean():.3f}, H {H_.item():.3f}; share (even = 1/n) " + " ".join(f"{n}p {100 * s[n]:.1f}" for n in range(2, 9)), flush=True)
            tab.zero_(); cnt.zero_(); torch.save(net.state_dict(), f"{out}/net.pt")
    torch.save(net.state_dict(), f"{out}/net.pt")


if __name__ == "__main__": main()
