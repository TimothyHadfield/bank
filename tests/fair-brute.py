"""Bar 1: the 2-player solver against a plain recursion written from the rules, on a small game (2 rounds, pots to 110).
  python tests/fair-brute.py        exit code 1 if they differ by 1e-9 anywhere; a planted fault in the solver must be caught."""
import importlib.util, os, sys
from functools import lru_cache
import numpy as np
spec = importlib.util.spec_from_file_location("lean_pick", os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tools", "lean-pick.py"))
lp = importlib.util.module_from_spec(spec); spec.loader.exec_module(lp)
CAP = 110
lp.DM, lp.PM, lp.N = 800, CAP, 2
lp.D = np.arange(-lp.DM, lp.DM + 1); lp.BIG, lp.SIZE = 2 * CAP + 1, 2 * lp.DM + 1; lp.END = np.where(lp.D > 0, 1.0, np.where(lp.D < 0, 0.0, 0.5))
sys.setrecursionlimit(100000)
DICE = [(a, b) for a in range(1, 7) for b in range(1, 7)]


def game(bb, bs, sb, ss):
    """Value of a 2x2 zero-sum game: best of my mixtures at the points that can matter."""
    f = lambda p: min(p * bb + (1 - p) * sb, p * bs + (1 - p) * ss)
    ps = [0.0, 1.0]; den = bb - sb - bs + ss
    if abs(den) > 1e-15: ps.append(min(1.0, max(0.0, (ss - sb) / den)))
    return max(f(p) for p in ps)


@lru_cache(None)
def start(k, d):
    """k rounds to play, d ahead."""
    if k == 0: return 1.0 if d > 0 else 0.0 if d < 0 else 0.5
    return rolled(k, d, 0, 0)


@lru_cache(None)
def rolled(k, d, pot, n):
    """Both in, n rolls made, n < 3."""
    t = 0
    for a, b in DICE:
        p = pot + (70 if a + b == 7 else a + b); t += both(k, d, p) if n == 2 else rolled(k, d, p, n + 1)
    return t / 36


def dice(k, d, pot, then):
    return sum(start(k - 1, d) if a + b == 7 else then(k, d, 2 * pot if a == b else pot + a + b) for a, b in DICE) / 36


@lru_cache(None)
def me(k, d, pot):
    """He is out, I'm in, d ahead before I bank."""
    bank = start(k - 1, d + pot)
    return max(bank, start(k - 1, d)) if pot > CAP else max(bank, dice(k, d, pot, me))


@lru_cache(None)
def he(k, d, pot):
    bank = start(k - 1, d - pot)
    return min(bank, start(k - 1, d)) if pot > CAP else min(bank, dice(k, d, pot, he))


@lru_cache(None)
def both(k, d, pot):
    v = lambda x: start(k - 1, x)
    if pot > CAP:    # the solver's own ending above the cap: one more roll for the one left in
        return game(v(d), (v(d + pot) + 4 * v(d - 7) + v(d - pot)) / 6, (v(d - pot) + 4 * v(d + 7) + v(d + pot)) / 6, v(d))
    return game(v(d), dice(k, d + pot, pot, he), dice(k, d - pot, pot, me), dice(k, d, pot, both))


def gap():
    V = lp.solve(0, lp.sl.crowd(0.15))[0]
    return max(abs(V[k][lp.DM + d] - start(k, d)) for k, ds in ((1, range(-60, 61, 3)), (2, (-40, -7, 0, 1, 25))) for d in ds)


ok = gap(); adds = lp.ADDS[:]; lp.ADDS[2] = (5, 3); lp.ADDS[3] = (6, 5); bad = gap(); lp.ADDS[:] = adds
print(f"largest difference {ok:.1e}; with a planted fault in the dice {bad:.1e}")
sys.exit(0 if ok < 1e-9 < bad else 1)
