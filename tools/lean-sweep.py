"""Chooses the 2-player play of the fair Expert (docs/fair-expert-plan.md): one (lean, riders) pair per call.

  python tools/lean-sweep.py OUT.npz LEAN RIDERS

Solves the leaning game (tools/solve-lean.py), then tries "at level, bank first once the pot reaches T" on top (the cure for
0-0 ties against somebody who never banks) and prints, for each T, the exact share against the worst rival and a row of types.
Unlike duel-eval.py, pots above the cap follow the rival's own habit, so a rival who never banks really never banks.
"""
import importlib.util, os, sys, time
from concurrent.futures import ProcessPoolExecutor
import numpy as np
_d = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("solve_lean", os.path.join(_d, "solve-lean.py"))
sl = importlib.util.module_from_spec(spec); spec.loader.exec_module(sl)
de, ADDS, SAFE = sl.de, sl.ADDS, sl.SAFE
ROUNDS = 20


def evaluate(me, rival, rounds=ROUNDS, DM=1500, PM=1000):
    """My exact share, by rounds to play and lead. me / rival = (both, solo) chances to bank; rival None = the worst one."""
    D = np.arange(-DM, DM + 1); big, size = 2 * PM + 1, 2 * DM + 1
    I = lambda d: np.clip(d, -DM, DM) + DM
    v0 = np.where(D > 0, 1.0, np.where(D < 0, 0.0, 0.5)); vals = [v0]
    for left in range(rounds):
        at = lambda d: v0[I(d)]
        A = np.empty((big, size)); R = np.empty((big, size)); W = np.empty((big, size))
        for P in range(PM + 1, big):                                   # above the cap I bank; he keeps his habit
            A[P] = at(D + P)
            roll = at(D + P) / 6 + at(D - 7) * (4 / 6) + at(D - P) / 6  # I banked, he rolls once and banks
            if rival is None:
                R[P] = np.minimum(at(D - P), v0); W[P] = np.minimum(v0, roll)
            else:
                q = rival[1](left, -D, P); R[P] = q * at(D - P) + (1 - q) * v0
                q2 = rival[0](left, -D, P); q3 = rival[1](left, -(D + P), P)
                W[P] = q2 * v0 + (1 - q2) * (q3 * roll + (1 - q3) * at(D + P))
        for P in range(PM, 0, -1):
            a, r, w = (v0 + A[2 * P]) / 6, (v0 + R[2 * P]) / 6, (v0 + W[2 * P]) / 6
            for s, c in ADDS:
                a = a + A[P + s] * (c / 36); r = r + R[P + s] * (c / 36); w = w + W[P + s] * (c / 36)
            ps = me[1](left, D, P); hb = at(D - P)
            A[P] = ps * at(D + P) + (1 - ps) * a
            if rival is None: R[P] = np.minimum(hb, r)
            else:
                q = rival[1](left, -D, P); R[P] = q * hb + (1 - q) * r
            p = me[0](left, D, P)
            he_bank = p * v0 + (1 - p) * a[I(D - P)]
            he_stay = p * r[I(D + P)] + (1 - p) * w
            if rival is None: W[P] = np.minimum(he_bank, he_stay)
            else:
                q = rival[0](left, -D, P); W[P] = q * he_bank + (1 - q) * he_stay
        cur = W
        for hi in (141, 71, 1):
            nxt = np.zeros((hi, size))
            for P in range(hi):
                for s, c in SAFE: nxt[P] += cur[P + s] * (c / 36)
            cur = nxt
        v0 = cur[0]; vals.append(v0)
    return np.array(vals)


def opener(me, T, last):
    """me, plus: at level, both in, bank once the pot reaches T (only with at least `last` rounds after this one)."""
    def both(left, D, P):
        p = np.array(me[0](left, D, P), float)
        if left >= last and P >= T: p[D == 0] = 1.0
        return p
    return both, me[1]


RIVALS = [("worst", None)] + [(str(T), de.fixed(T)) for T in (50, 100, 150, 200, 300, 500, 1000)] + \
    [("never", de.fixed(10 ** 9)), ("copier", de.copier(200)), ("smart200", de.smart(200))]


def job(a):
    path, T, last, name = a
    z = np.load(path); o = dict(bank=z["bank"], solo=z["solo"], DM=int(z["DM"]), PM=int(z["PM"]))
    me = sl.policy(o)
    if T: me = opener(me, T, last)
    v = evaluate(me, dict(RIVALS)[name])
    return [100 * v[r][v.shape[1] // 2] for r in (5, 10, 15, 20)]


if __name__ == "__main__":
    out, lean, riders = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
    t = time.time()
    o = sl.solve(lean, sl.crowd(riders), ROUNDS, 1500, 1000)
    np.savez_compressed(out, V=o["V"], bank=np.array(o["bank"]), solo=np.array(o["solo"]), DM=1500, PM=1000, lean=lean, riders=riders)
    print(f"solved lean {lean} riders {riders} in {time.time() - t:.0f}s; value when 7 behind, by rounds to play:",
          " ".join(f"{100 * v[1500 - 7]:.1f}" for v in o["V"]), flush=True)
    tops = [(0, 0)] + [(T, last) for last in (0, 1, 3) for T in (150, 300, 500, 800)]
    todo = [(out, T, last, n) for T, last in tops for n, _ in RIVALS]
    with ProcessPoolExecutor(int(os.environ.get("PROCS", 4))) as ex: res = list(ex.map(job, todo))
    print("share at 5/10/15/20 rounds")
    for i, (T, last) in enumerate(tops):
        row = res[i * len(RIVALS):(i + 1) * len(RIVALS)]
        print(f"opener {T or '-'} last {last}: " + "  ".join(f"{n} " + "/".join(f"{x:.1f}" for x in v) for (n, _), v in zip(RIVALS, row)), flush=True)
    print(f"total {time.time() - t:.0f}s")
