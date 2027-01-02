"""Trained network -> js/fair-net.mjs, plus a few positions with the network's own answers for the tests.
  python tools/fair/export.py NET.pt js/fair-net.mjs tests/fair-net-cases.json"""
import json, os, sys
import torch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from table import *

net = Net(); net.load_state_dict(torch.load(sys.argv[1])); q = lambda t: [round(float(x), 4) for x in t.detach().flatten()]
d = {k: [q(getattr(net, k).weight), q(getattr(net, k).bias)] for k in ("r1", "r2", "h1", "h2", "pi")}
with open(sys.argv[2], "w", newline="\n") as f:
    f.write("// The Expert's network for 3 to 8 players. Made by tools/fair/export.py from tools/fair/train.py. Do not edit.\nexport const NET = " + json.dumps(d, separators=(",", ":")) + ";\n")
if len(sys.argv) > 3:
    def deal(k): return torch.randint(3, 9, (k,)), torch.full((k,), 20), torch.full((k, S), HARD), torch.zeros(k, S)
    e = Tables(60, deal, 3); out = []
    with torch.no_grad():
        for step in range(60):
            if step % 6 == 5:
                b, m = torch.nonzero(~e.out, as_tuple=True); j = int(torch.randint(0, len(b), ())); b, m = b[j:j + 1], m[j:j + 1]; t, n = int(b), int(e.n[b])
                p = float(torch.sigmoid(net(*e.inputs(b, m))[0]))
                out.append(dict(me=int(m), n=n, round=int(20 - e.left[t]), roll=int(e.roll[t]), pot=float(e.pot[t]), scores=e.score[t, :n].tolist(), banked=e.out[t, :n].tolist(), nb=e.nb[t, :n].tolist(), lg=e.lg[t, :n].tolist(), p=p))
            e.step(e.others_bank())
    json.dump(out, open(sys.argv[3], "w", newline="\n"), separators=(",", ":"))
