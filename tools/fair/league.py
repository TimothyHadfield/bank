"""Trains the 3-8 player Expert on from a finished one, together with a rival that learns only to beat it (docs/fair-expert-plan.md, NEXT IDEA).

  python tools/fair/league.py OUT_DIR MINUTES SEED START.pt [--share 0.5] [--rival FILE.pt] [--resets 2] [--past FILE.pt,...]

Three kinds of tables: the Expert in every seat but one, where the rival (or an earlier rival) sits; itself; the crowd of train.py.
--share: how many are of the first kind. --rival: start of the rival (default: from scratch). --resets: how often he starts again from scratch.
"""
import argparse, copy, os, sys, time
import torch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from table import *
from train import dealer

RIVAL, PAST = 10, 11


def deal_league(share):
    crowd = dealer(0.15, None)
    def deal(k):
        n, R, kind, T = crowd(k); t = torch.rand(k) < share
        m = torch.where(torch.rand(k) < 0.25, 3, torch.randint(3, 9, (k,)))                      # somewhat more 3-player tables: the rival gains most there
        k2 = torch.full((k, S), ME); k2[torch.arange(k), (torch.rand(k) * m).long()] = torch.where(torch.rand(k) < 0.75, RIVAL, PAST)
        return torch.where(t, m, n), R, torch.where(t[:, None], k2, kind), torch.where(t[:, None], 0.0, T)
    return deal


def advantages(rec, B):
    """train.py's walk back over each seat's own choices."""
    nv = torch.zeros(B, S); na = torch.zeros(B, S); seen = torch.zeros(B, S, dtype=torch.bool); data = []
    for b, m, x, act, lp, v, ended, share in reversed(rec):
        nv[ended] = share[ended]; na[ended] = 0; seen[ended] = True
        ok = seen[b, m]; d = nv[b, m] - v; a = d + 0.97 * na[b, m]
        data.append(([t[ok] for t in x], act[ok], lp[ok], a[ok], (a + v)[ok]))
        nv[b, m] = v; na[b, m] = torch.where(ok, a, 0.0); seen[b, m] = True
    return [torch.cat([d[0][i] for d in data]) for i in range(3)], *(torch.cat([d[i] for d in data]) for i in range(1, 5))


def learn(net, opt, lr, ent, batch, size):
    X, A, LP, ADV, RET = batch; N = len(A); adv = (ADV - ADV.mean()) / (ADV.std() + 1e-8)
    for g in opt.param_groups: g["lr"] = lr
    for _ in range(2):
        for p in torch.randperm(N).split(size):
            if len(p) < size // 4: continue
            lo, v = net(X[0][p], X[1][p], X[2][p]); lp = torch.nn.functional.logsigmoid(torch.where(A[p], lo, -lo)); r = (lp - LP[p]).exp(); a = adv[p]
            pr = torch.sigmoid(lo); H = -(pr * torch.nn.functional.logsigmoid(lo) + (1 - pr) * torch.nn.functional.logsigmoid(-lo)).mean()
            loss = -torch.min(r * a, r.clamp(0.85, 1.15) * a).mean() + 2 * ((v - RET[p]) ** 2).mean() - ent * H
            opt.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_(net.parameters(), 0.5); opt.step()
    return N


def load(f):
    n = Net(); n.load_state_dict(torch.load(f)); return n


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("out"); ap.add_argument("minutes", type=float); ap.add_argument("seed", type=int); ap.add_argument("start")
    ap.add_argument("--share", type=float, default=0.5); ap.add_argument("--rival"); ap.add_argument("--resets", type=int, default=0); ap.add_argument("--past", default="")
    a = ap.parse_args(); os.makedirs(a.out, exist_ok=True); torch.set_num_threads(int(os.environ.get("THREADS", 4)))
    B, H = int(os.environ.get("TABLES", 6144)), 48
    env = Tables(B, deal_league(a.share), a.seed); new = lambda n, lr: torch.optim.Adam(n.parameters(), lr=lr, eps=1e-5)
    me = load(a.start); riv = load(a.rival) if a.rival else Net(); om, orv = new(me, 5e-4), new(riv, 1e-3)
    old = [copy.deepcopy(me)]; past = [load(f) for f in a.past.split(",") if f] or [copy.deepcopy(riv)]
    t0 = last = time.time(); it = games = resets = 0; born = 0.0; tab = torch.zeros(9, 3); cnt = torch.zeros(9, 3)
    while (el := (time.time() - t0) / 60) < a.minutes:
        f = el / a.minutes
        if resets < a.resets and f > (resets + 1) / (a.resets + 1):
            past.append(copy.deepcopy(riv)); riv = Net(); orv = new(riv, 1e-3); resets += 1; born = f
        o, q = old[torch.randint(0, len(old), ()).item()], past[torch.randint(0, len(past), ()).item()]; rec = {ME: [], RIVAL: []}
        with torch.no_grad():
            for _ in range(H):
                bank = env.others_bank(); live = ~env.out; got = {}
                for k, net in ((OLD, o), (PAST, q)):
                    b, m = torch.nonzero(live & (env.kind == k), as_tuple=True)
                    if len(b): bank[b, m] = torch.rand(len(b)) < torch.sigmoid(net(*env.inputs(b, m))[0])
                for k, net in ((ME, me), (RIVAL, riv)):
                    b, m = torch.nonzero(live & (env.kind == k), as_tuple=True); x = env.inputs(b, m); lo, v = net(*x)
                    act = torch.rand(len(b)) < torch.sigmoid(lo); bank[b, m] = act
                    got[k] = (b, m, x, act, torch.nn.functional.logsigmoid(torch.where(act, lo, -lo)), v)
                env.step(bank); e = env.ended
                for k in rec: rec[k].append((*got[k], e, env.share))
                if e.any():
                    games += int(e.sum()); k = env.final_kind[e]; n = env.final_n[e]; sh = env.share[e]; here = torch.arange(S)[None] < n[:, None]
                    beat = ((k == RIVAL) | (k == PAST)).any(1, keepdim=True)
                    for c, mine in enumerate((here & (k == ME) & ~beat, here & (k == RIVAL), here & (k == PAST))):
                        cnt[:, c] += torch.bincount(n, mine.sum(1).float(), minlength=9); tab[:, c] += torch.bincount(n, (sh * mine).sum(1), minlength=9)
            dm, dr = advantages(rec[ME], B), advantages(rec[RIVAL], B)
        N = learn(me, om, 5e-4 * (1 - f) + 3e-5, 0.004 * (1 - f) ** 2 + 0.0003, dm, 16384)
        age = min((f - born) * (a.resets + 1), 1)                                                # the rival's own clock since his last start
        NR = learn(riv, orv, 1e-3 * (1 - 0.8 * age), 0.01 * (1 - age) ** 2 + 0.0003, dr, 8192)
        it += 1
        if it % 60 == 0: old = (old + [copy.deepcopy(me)])[-12:]
        if it % 200 == 0: past = past[:1] + (past[1:] + [copy.deepcopy(riv)])[-9:]
        if time.time() - last > float(os.environ.get("LOG", 120)):
            last = time.time(); s = 100 * tab / cnt.clamp(min=1); row = lambda c: " ".join(f"{s[n, c]:.1f}" for n in range(3, 9))
            print(f"{el:5.1f} min, {it} updates, {games / 1e6:.2f}M games, {N}+{NR} choices; 3-8 players: rival {row(1)} | earlier rivals {row(2)} | Expert in the crowd {row(0)}", flush=True)
            tab.zero_(); cnt.zero_(); torch.save(me.state_dict(), f"{a.out}/net.pt"); torch.save(riv.state_dict(), f"{a.out}/rival.pt")
    torch.save(me.state_dict(), f"{a.out}/net.pt"); torch.save(riv.state_dict(), f"{a.out}/rival.pt")


if __name__ == "__main__": main()
