"""Exact win share (no dice noise) of a 2-player policy against a given rival, or against the rival that hurts it most.
Same sweep as tools/solve-duel.py, with the policy held fixed. A policy is two functions of (rounds after this one, D, P):
  both(left, D, P) -> chance to bank while both are in;  solo(left, D, P) -> chance to bank once the rival has banked
D is the policy's own lead before banking. Used by the plan's probes and by tools/solve-duel.py's checks.
"""
import importlib.util, os, sys
import numpy as np
spec = importlib.util.spec_from_file_location("solve_duel", os.path.join(os.path.dirname(os.path.abspath(__file__)), "solve-duel.py"))
sd = importlib.util.module_from_spec(spec); spec.loader.exec_module(sd)
ADDS, SAFE = sd.ADDS, sd.SAFE


def evaluate(me, rival, rounds=20, DM=1500, PM=1000):
    """rival = (both, solo), or None for the worst possible one (who knows my policy but not my draw)."""
    D = np.arange(-DM, DM + 1)
    v0 = np.where(D > 0, 1.0, np.where(D < 0, 0.0, 0.5))
    vals, big, size = [v0], 2 * PM + 1, 2 * DM + 1
    for k in range(1, rounds + 1):
        left = k - 1
        at = lambda d: v0[np.clip(d, -DM, DM) + DM]
        A = np.empty((big, size)); R = np.empty((big, size)); W = np.empty((big, size))   # I'm alone, he's alone, both in
        for P in range(PM + 1, big):
            A[P] = at(D + P); R[P] = at(D - P); W[P] = v0
        for P in range(PM, 0, -1):
            a, r, w = (v0 + A[2 * P]) / 6, (v0 + R[2 * P]) / 6, (v0 + W[2 * P]) / 6
            for s, c in ADDS:
                a = a + A[P + s] * (c / 36); r = r + R[P + s] * (c / 36); w = w + W[P + s] * (c / 36)
            ps = me[1](left, D, P)
            A[P] = ps * at(D + P) + (1 - ps) * a
            hb = at(D - P)
            if rival is None:
                R[P] = np.minimum(hb, r)
            else:
                q = rival[1](left, -D, P); R[P] = q * hb + (1 - q) * r
            p = me[0](left, D, P)
            on = a[np.clip(D - P, -DM, DM) + DM] * 0        # placeholder shape
            # he banks: his lead grows by P. I bank too: nothing changes. I stay: I must roll, D - P behind.
            # a[] is "I roll, alone, with lead n"; r[] is "he rolls, alone, my lead n"
            my_roll = a[np.clip(D - P, -DM, DM) + DM]
            his_roll = r[np.clip(D + P, -DM, DM) + DM]
            he_bank = p * v0 + (1 - p) * my_roll
            he_stay = p * his_roll + (1 - p) * w
            if rival is None:
                W[P] = np.minimum(he_bank, he_stay)
            else:
                q = rival[0](left, -D, P); W[P] = q * he_bank + (1 - q) * he_stay
        cur = W
        for hi in (141, 71, 1):
            nxt = np.zeros((hi, size))
            for P in range(hi):
                for s, c in SAFE:
                    nxt[P] += cur[P + s] * (c / 36)
            cur = nxt
        v0 = cur[0]
        vals.append(v0)
    return np.array(vals)


def table_policy(npz):
    z = np.load(npz); DM, PM = int(z["DM"]), int(z["PM"]); bank, alone = z["bank"] / 65535.0, z["alone"].astype(float)
    def both(left, D, P): return bank[left, min(P, PM)][np.clip(D, -DM, DM) + DM] if P <= PM else np.ones(len(D))
    def solo(left, D, P): return alone[left, min(P, PM)][np.clip(D, -DM, DM) + DM] if P <= PM else np.ones(len(D))
    return both, solo


fixed = lambda T: (lambda left, D, P: np.full(len(D), float(P >= T)),) * 2
def copier(T):
    """Banks on the pot after the rival did (or at T)."""
    return (lambda left, D, P: np.full(len(D), float(P >= T)), lambda left, D, P: np.ones(len(D)))
def smart(T):
    """Banks at T; once the rival has banked, rolls until ahead in the last round."""
    return (lambda left, D, P: np.full(len(D), float(P >= T)), lambda left, D, P: (((D + P) > 0) | (left > 0)).astype(float) * (P >= (T if left else 0)))


if __name__ == "__main__":
    me = table_policy(sys.argv[1]); R = int(sys.argv[2]) if len(sys.argv) > 2 else 20
    DM = 1000; show = [r for r in (1, 2, 5, 10, 15, 20) if r <= R]
    def line(name, rv):
        v = evaluate(me, rv, R, DM, 600); print(f"{name:28s}" + "  ".join(f"{r}r {100 * v[r][DM]:5.1f}" for r in show), flush=True)
    line("worst rival", None); line("itself", me)
    for T in (50, 100, 150, 200, 300, 500): line(f"always bank at {T}", fixed(T))
    line("never banks", fixed(10 ** 9))
    line("copies next pot, or 200", copier(200))
