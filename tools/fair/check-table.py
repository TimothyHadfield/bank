"""The training tables against the site's own numbers (docs/levels.md): one Hard among Mediums, one Medium among Easys.
  python tools/fair/check-table.py [steps] [rounds]"""
import os, sys
import torch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from table import *
torch.set_num_threads(2)
steps = int(sys.argv[1]) if len(sys.argv) > 1 else 400; R = int(sys.argv[2]) if len(sys.argv) > 2 else 20
for a, b in ((HARD, MED), (MED, EASY)):
    def deal(k):
        kind = torch.full((k, S), b); n = torch.randint(2, 9, (k,)); kind[torch.arange(k), (torch.rand(k) * n).long()] = a
        return n, torch.full((k,), R), kind, torch.zeros(k, S)
    e = Tables(3000, deal, 5); w = torch.zeros(9); c = torch.zeros(9)
    with torch.no_grad():
        for _ in range(steps):
            e.step(e.others_bank()); i = e.ended
            if i.any():
                s = (e.share[i] * (e.final_kind[i] == a)).sum(1)
                w += torch.bincount(e.final_n[i], s, minlength=9); c += torch.bincount(e.final_n[i], minlength=9)
    print(f"1 {NAMES[a]} among {NAMES[b]}, {R} rounds: " + "  ".join(f"{n}p {100 * w[n] / c[n]:.1f} ({int(c[n])})" for n in range(2, 9)))
