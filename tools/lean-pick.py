"""The 2-player play, second pass (docs/fair-expert-plan.md): the leaning game with honest play above the pot cap, plus
"at level, sometimes bank first at a big pot" spent up to a floor: the worst rival may not get me below FLOOR at any length.

  python tools/lean-pick.py OUT.npz LEAN RIDERS [FLOOR=48]

Saves bank / solo chances by (rounds left, pot, lead) and the opening chances q by rounds left for each opening pot T.
"""
import importlib.util, os, sys, time
from concurrent.futures import ProcessPoolExecutor
import numpy as np
_d = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("lean_sweep", os.path.join(_d, "lean-sweep.py"))
ls = importlib.util.module_from_spec(spec); spec.loader.exec_module(ls)
sl, de, sd, ADDS, SAFE = ls.sl, ls.de, ls.sl.sd, ls.ADDS, ls.SAFE
DM, PM, N = 1500, 1000, 20
D = np.arange(-DM, DM + 1); BIG, SIZE = 2 * PM + 1, 2 * DM + 1
I = lambda d: np.clip(d, -DM, DM) + DM
END = np.where(D > 0, 1.0, np.where(D < 0, 0.0, 0.5))


def safe(W):
    cur = W
    for hi in (141, 71, 1):
        nxt = np.zeros((hi, SIZE))
        for P in range(hi):
            for s, c in SAFE: nxt[P] += cur[P + s] * (c / 36)
        cur = nxt
    return cur[0]


def far(v0, P):
    """Above the cap: I banked and he rolls once more, then banks / he banked and I do."""
    at = lambda d: v0[I(d)]
    return at(D + P) / 6 + at(D - 7) * (4 / 6) + at(D - P) / 6, at(D - P) / 6 + at(D + 7) * (4 / 6) + at(D + P) / 6


def solve(lean, h):
    v0, V, banks, solos = END, [END], [], []
    mix = lambda m, x: lean * m + (1 - lean) * x
    for k in range(1, N + 1):
        A = np.empty((BIG, SIZE)); R = np.empty((BIG, SIZE)); W = np.empty((BIG, SIZE))
        bank = np.ones((PM + 1, SIZE), np.float32); solo = np.ones((PM + 1, SIZE), bool)
        for P in range(PM + 1, BIG):
            he, my = far(v0, P); hz = h(P); A[P] = np.maximum(v0[I(D + P)], v0); R[P] = np.minimum(v0[I(D - P)], v0)
            W[P] = sd.saddle(mix(v0, v0), mix(hz * v0 + (1 - hz) * v0[I(D + P)], he), mix(hz * my + (1 - hz) * v0, my), v0)[0]
        for P in range(PM, 0, -1):
            a, r, w = (v0 + A[2 * P]) / 6, (v0 + R[2 * P]) / 6, (v0 + W[2 * P]) / 6
            for s, c in ADDS:
                a = a + A[P + s] * (c / 36); r = r + R[P + s] * (c / 36); w = w + W[P + s] * (c / 36)
            hz = h(P); mb = v0[I(D + P)]; hb = v0[I(D - P)]
            A[P] = np.maximum(mb, a); solo[P] = mb >= a
            hs = np.where(D - P < 0, 1.0, 0.0) if k == 1 else hz
            R[P] = lean * (hs * hb + (1 - hs) * r) + (1 - lean) * np.minimum(hb, r)
            bb, sb, bs, ss = v0, a[I(D - P)], r[I(D + P)], w
            mB, mS = hz * bb + (1 - hz) * bs, hz * sb + (1 - hz) * ss
            W[P], bank[P] = sd.saddle(mix(mB, bb), mix(mB, bs), mix(mS, sb), mix(mS, ss))
        v0 = safe(W); V.append(v0); banks.append(bank); solos.append(solo)
    return np.array(V), np.array(banks), np.array(solos)


def evaluate(bank, solo, T, q, rival, rounds=N):
    """My exact share; at level I bank first only by the opening rule (chance q[left] once the pot is T or more)."""
    v0, vals = END, [END]
    for left in range(rounds):
        A = np.empty((BIG, SIZE)); R = np.empty((BIG, SIZE)); W = np.empty((BIG, SIZE))
        for P in range(BIG - 1, 0, -1):
            p = bank[left][min(P, PM)].astype(float); p[DM] = q[left] if P >= T else 0
            at = lambda d: v0[I(d)]; hb = at(D - P); mb = at(D + P)
            if P > PM:
                he, my = far(v0, P); a, r, w = mb, v0, v0; A[P] = np.maximum(mb, v0)
                a_, r_ = my, he
            else:
                a, r, w = (v0 + A[2 * P]) / 6, (v0 + R[2 * P]) / 6, (v0 + W[2 * P]) / 6
                for s, c in ADDS:
                    a = a + A[P + s] * (c / 36); r = r + R[P + s] * (c / 36); w = w + W[P + s] * (c / 36)
                A[P] = np.where(solo[left][P], mb, a); a_, r_ = a[I(D - P)], r[I(D + P)]
            if rival is None:
                R[P] = np.minimum(hb, r); he_stay = p * r_ + (1 - p) * w; W[P] = np.minimum(p * v0 + (1 - p) * a_, he_stay)
            else:
                qs = rival[1](left, -D, P); R[P] = qs * hb + (1 - qs) * r
                if P > PM:                                       # he keeps his habit after my bank: banks there, or rides to the 7
                    z = rival[1](left, -(D + P), P); r_ = z * r_ + (1 - z) * mb
                qb = rival[0](left, -D, P); W[P] = qb * (p * v0 + (1 - p) * a_) + (1 - qb) * (p * r_ + (1 - p) * w)
        v0 = safe(W); vals.append(v0)
    return np.array(vals)


def tune(bank, solo, V, T, floor):
    """Opening chances: the most that keeps the worst rival's hold on me at `floor` or better at 5, 10, 15 and 20 rounds."""
    q = np.zeros(N); cost = np.maximum(2 / 3 * (0.5 - V[:N, DM - 7]), 1e-4)       # V here is the unleaned value
    for lo, hi in ((0, 5), (5, 10), (10, 15), (15, 20)):
        a, b = 0.0, 1.0
        for i in range(7):
            m = b if i == 0 else (a + b) / 2
            q[lo:hi] = np.minimum(1, m * (cost[hi - 1] / cost[lo:hi]) ** 2)
            if 100 * evaluate(bank, solo, T, q, None, hi)[hi][DM] >= floor: a = m
            else: b = m
            if a == 1: break
        q[lo:hi] = np.minimum(1, a * (cost[hi - 1] / cost[lo:hi]) ** 2)
    return q


RIVALS = dict([("worst", None)] + [(str(t), de.fixed(t)) for t in (50, 100, 150, 200, 300, 500, 1000)] + [("never", de.fixed(10 ** 9)), ("copier", de.copier(200)), ("smart200", de.smart(200))])


def job(a):
    path, T, floor = a; z = np.load(path)
    q = tune(z["bank"], z["solo"], z["V0"], T, floor) if T else np.zeros(N)
    out = [(n, [100 * v[r][DM] for r in (5, 10, 15, 20)]) for n, rv in RIVALS.items() for v in [evaluate(z["bank"], z["solo"], T or 9 ** 9, q, rv)]]
    return T, q, out


if __name__ == "__main__":
    path, lean, riders = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]); floor = float(sys.argv[4]) if len(sys.argv) > 4 else 48
    t = time.time(); V0 = solve(0, sl.crowd(0.15))[0]; V, bank, solo = solve(lean, sl.crowd(riders)) if lean else solve(0, sl.crowd(0.15))
    tmp = path + ".tmp.npz"; np.savez(tmp, V0=V0, bank=bank, solo=solo)
    print(f"solved lean {lean} riders {riders}, {time.time() - t:.0f}s", flush=True); qs = {}
    with ProcessPoolExecutor(int(os.environ.get("PROCS", 4))) as ex:
        for T, q, out in ex.map(job, [(tmp, T, floor) for T in (0, 400, 600, 900)]):
            qs[f"q{T}"] = q
            print(f"open at {T or '-'}: " + "  ".join(f"{n} " + "/".join(f"{x:.1f}" for x in v) for n, v in out) + "\n   q by rounds left: " + " ".join(f"{x:.2f}" for x in q), flush=True)
    os.remove(tmp)
    np.savez_compressed(path, V0=V0, V=V, bank=(bank * 255).round().astype(np.uint8), solo=solo, lean=lean, riders=riders, **qs)
    print(f"total {time.time() - t:.0f}s")
