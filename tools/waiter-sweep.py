"""2 players: how to beat somebody who just waits (always banks at 10,000, or never), and what that costs against a perfect rival.
Shares count a win 1 and a tie half. Exact sweeps on the solver's play; nothing here is a counted game (docs/fair-expert-plan.md).

  python tools/waiter-sweep.py bound            the most ANY play can score against a never-banker for a given cost
  python tools/waiter-sweep.py tie              (a) solve with a tie worth less than half to me
  python tools/waiter-sweep.py read R [FLOORS]  (b) read the rival's EARLIER rounds: once he has let a pot of X or more go by and
                                                has banked nothing all game, bank first at level from a pot of Y on
"""
import importlib.util, os, sys, tempfile
from concurrent.futures import ProcessPoolExecutor
import numpy as np
_d = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("lean_pick", os.path.join(_d, "lean-pick.py"))
lp = importlib.util.module_from_spec(spec); spec.loader.exec_module(lp)
DM, PM, N, D, I, ADDS, SAFE = lp.DM, lp.PM, lp.N, lp.D, lp.I, lp.ADDS, lp.SAFE
BIG, SIZE = lp.BIG, lp.SIZE


def evaluate(bank, solo, open_, X, rival, R, keep=False):
    """open_(left, P, seen) -> chance to bank first at level. seen: he let a pot >= X go by in an EARLIER round and never banked.
    keep: use the solved play at level instead. Returns my share from level with R rounds to play."""
    v0, s = lp.END, [0.5, 0.5]                                   # s: value of 0-0 with / without the sight of a big pot let go
    for left in range(R):
        A = np.empty((BIG, SIZE)); H = np.empty((BIG, SIZE)); W = np.empty((BIG, SIZE)); L = np.empty((BIG, 2))
        at = lambda d: v0[I(d)]
        for P in range(BIG - 1, 0, -1):
            p = bank[left][min(P, PM)] / 255.0                                   # stored as 0..255
            if not keep: p[DM] = open_(left, P, 0)
            hb, mb = at(D - P), at(D + P)
            if P > PM:
                he, my = lp.far(v0, P); r, w = v0, v0; A[P] = np.maximum(mb, v0); a_, r_ = my, he; lw = [s[1], s[1]]
            else:
                a, r, w = (v0 + A[2 * P]) / 6, (v0 + H[2 * P]) / 6, (v0 + W[2 * P]) / 6
                for d, c in ADDS:
                    a = a + A[P + d] * (c / 36); r = r + H[P + d] * (c / 36); w = w + W[P + d] * (c / 36)
                A[P] = np.where(solo[left][P], mb, a); a_, r_ = a[I(D - P)], r[I(D + P)]
                lw = [(s[1 if f or P >= X else 0] + L[2 * P, f]) / 6 + sum(L[P + d, f] * c for d, c in ADDS) / 36 for f in (0, 1)]
            if rival is None:
                H[P] = np.minimum(hb, r); W[P] = np.minimum(p * v0 + (1 - p) * a_, p * r_ + (1 - p) * w); qb = None; r0 = r_[DM]
            else:
                qs = rival[1](left, -D, P); H[P] = qs * hb + (1 - qs) * r
                if P > PM:
                    z = rival[1](left, -(D + P), P); r_ = z * r_ + (1 - z) * mb
                qb = rival[0](left, -D, P); W[P] = qb * (p * v0 + (1 - p) * a_) + (1 - qb) * (p * r_ + (1 - p) * w); r0 = r_[DM]
            for f in (0, 1):
                x = p[DM] if keep else open_(left, P, f)
                b, t = x * v0[DM] + (1 - x) * a_[DM], x * r0 + (1 - x) * lw[f]
                L[P, f] = min(b, t) if qb is None else qb[DM] * b + (1 - qb[DM]) * t
        v0 = lp.safe(W); new = []
        for f in (0, 1):
            cur = L[:, f]
            for hi in (141, 71, 1): cur = np.array([sum(cur[P + d] * c for d, c in SAFE) / 36 for P in range(hi)])
            new.append(float(cur[0]))
        s = new
    return 100 * s[0]


def rule(R, Y, x, X0):
    """In the first x rounds (a fraction counts): after the sight, bank first from Y; X0 > 0: also in the same round from X0."""
    q = lp.opening(R, x)
    return lambda left, P, seen: q[left] if (seen and P >= Y) or (X0 and P >= X0) else 0.0


RIV = dict(lp.RIVALS); RIV.update({"400": lp.de.fixed(400), "700": lp.de.fixed(700)})
SHOW = ["100", "200", "300", "400", "500", "700", "1000", "never", "copier"]


def read_job(a):
    path, R, X, Y, X0, floor = a; z = np.load(path); f = lambda x, rv: evaluate(z["bank"], z["solo"], rule(R, Y, x, X0), X, rv, R)
    lo, hi = 0.0, float(R)
    for i in range(9):
        m = hi if i == 0 else (lo + hi) / 2
        if f(m, None) >= floor: lo = m
        else: hi = m
        if lo == R: break
    lo = np.floor(lo * 100) / 100
    return a, lo, f(lo, None), [f(lo, RIV[n]) for n in SHOW]


def tie_job(a):
    path, name, R = a; z = np.load(path)
    return evaluate(z["bank"], z["solo"], None, 10 ** 9, RIV[name], R, True)


if __name__ == "__main__":
    mode = sys.argv[1]; tmp = tempfile.mkdtemp(); ex = ProcessPoolExecutor(int(os.environ.get("PROCS", 4)))
    if mode == "bound":
        # Until I bank first, a perfect rival can copy the never-banker move for move, so no reading of history tells them apart.
        # Each game in which I bank first with k rounds left then costs at least 1/2 - u[k] against the perfect one.
        V = lp.solve(0, lp.sl.crowd(0.15))[0]; u = []
        for left in range(N):
            v0 = V[left]; H = np.empty((BIG, SIZE)); best = 0
            for P in range(BIG - 1, 0, -1):
                if P > PM: H[P] = np.minimum(v0[I(D - P)], v0); continue
                r = (v0 + H[2 * P]) / 6
                for d, c in ADDS: r = r + H[P + d] * (c / 36)
                H[P] = np.minimum(v0[I(D - P)], r); best = max(best, r[DM + P])
            u.append(100 * best)
        print("best value right after banking first, by rounds left: " + " ".join(f"{x:.1f}" for x in u))
        for R in lp.LENGTHS:
            c = 50 - u[R - 1]
            print(f"{R} rounds: cheapest cost {c:.2f} a game; share against a never-banker at most " + ", ".join(f"{50 + 50 * min(1, (50 - f) / c):.1f} at a floor of {f}" for f in (47, 46, 45, 44, 43, 42, 41, 40)))
    if mode == "tie":
        end = lp.END.copy()
        for lean in (0, 0.35):
            for t in (0.5, 0.45, 0.4, 0.3, 0.2, 0.0):
                lp.END = end.copy(); lp.END[DM] = t; V, bank, solo = lp.solve(lean, lp.sl.crowd(0.15)); lp.END = end
                path = os.path.join(tmp, f"{lean}-{t}.npz"); np.savez(path, bank=(bank * 255).round().astype(np.uint8), solo=solo)
                names = ["worst"] + SHOW; res = list(ex.map(tie_job, [(path, n, R) for n in names for R in lp.LENGTHS]))
                print(f"lean {lean} tie {t}: " + "  ".join(f"{n} " + "/".join(f"{x:.1f}" for x in res[4 * i:4 * i + 4]) for i, n in enumerate(names)), flush=True)
    if mode == "read":
        R = int(sys.argv[2]); floors = [float(f) for f in (sys.argv[3] if len(sys.argv) > 3 else "46,45,44").split(",")]
        V, bank, solo = lp.solve(0.35, lp.sl.crowd(0.15)); path = os.path.join(tmp, "b.npz"); np.savez(path, bank=(bank * 255).round().astype(np.uint8), solo=solo)
        todo = [(path, R, X, Y, X0, f) for f in floors for X in (100, 150, 200, 300) for Y in (1, 100) for X0 in (0, 600)]
        todo += [(path, R, 10 ** 9, 1, X0, f) for f in floors for X0 in (1, 150, 300)]                  # no reading: the plain opening rule
        for (_, _, X, Y, X0, f), x, w, out in ex.map(read_job, todo):
            print(f"{R} rounds, floor {f:.0f}, seen {X if X < 10 ** 9 else '-'} then from {Y}, same round from {X0 or '-'}: for {x:.2f} rounds: worst {w:.1f}  " + "  ".join(f"{n} {v:.1f}" for n, v in zip(SHOW, out)), flush=True)
