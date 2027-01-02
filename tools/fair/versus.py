"""One seat plays RIVAL.pt, every other seat EXPERT.pt: the rival's share of the wins, 3-8 players, 5/10/15/20 rounds (even = 1/n).
  python tools/fair/versus.py EXPERT.pt MINUTES SEED RIVAL.pt [RIVAL.pt ...]      (MINUTES for each rival)
The same seed gives other dice to another rival: compare by the error printed. The lengths weigh the same in the average."""
import os, sys, time
import torch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from table import *

torch.set_num_threads(int(os.environ.get("THREADS", 4))); R4 = torch.tensor([5, 10, 15, 20])
def load(f):
    n = Net(); n.load_state_dict(torch.load(f)); return n
def deal(k):
    n = torch.where(torch.rand(k) < 0.3, 3, torch.randint(3, 9, (k,))); kind = torch.full((k, S), ME); kind[torch.arange(k), (torch.rand(k) * n).long()] = OLD
    return n, R4[torch.multinomial(R4.float(), k, replacement=True)], kind, torch.zeros(k, S)             # long games take longer: deal more of them

ex, minutes, seed = load(sys.argv[1]), float(sys.argv[2]), int(sys.argv[3])
for f in sys.argv[4:]:
    rival = load(f); e = Tables(int(os.environ.get("TABLES", 6144)), deal, seed); w = torch.zeros(180, dtype=torch.double); q = w.clone(); c = w.clone(); t0 = time.time()
    with torch.no_grad():
        while time.time() - t0 < 60 * minutes:
            bank = torch.zeros(e.B, S, dtype=torch.bool)
            for k, net in ((ME, ex), (OLD, rival)):
                b, m = torch.nonzero(~e.out & (e.kind == k), as_tuple=True); bank[b, m] = torch.rand(len(b)) < torch.sigmoid(net(*e.inputs(b, m))[0])
            e.step(bank); i = e.ended
            if i.any():
                s = (e.share[i] * (e.final_kind[i] == OLD)).sum(1).double(); at = e.final_n[i] * 20 + (e.final_R[i].long() // 5 - 1)
                w += torch.bincount(at, s, minlength=180); q += torch.bincount(at, s * s, minlength=180); c += torch.bincount(at, minlength=180)
    print(f"{f} against a table of {sys.argv[1]}, {int(c.sum())} games")
    for n in range(3, 9):
        j = torch.arange(4) + n * 20; p = w[j] / c[j]; se = ((q[j] / c[j] - p * p) / c[j]).sqrt()
        print(f"  {n}p (even {100 / n:.1f}): {100 * p.mean():.2f} +-{196 * (se ** 2).sum().sqrt() / 4:.2f}   5/10/15/20 rounds " + " / ".join(f"{100 * x:.1f}" for x in p), flush=True)
