"""Solves 2-player Bank when both players choose at the same moment on every pot (docs/fair-expert-plan.md).

Zero-sum and symmetric, so V(-D) = 1 - V(D) and level is worth exactly 1/2. Worked backwards:
  V[k][D]   my chance to win (tie = half) with k rounds to play and D points ahead
  A[n][P]   I'm alone in the round, n ahead before banking, pot P (roll 3 or later): bank or roll, whichever is better
  W[D][P]   both still in, pot P: the 2x2 game (bank / stay against bank / stay), mixed where needed
Pots only grow until a 7, so each round is one sweep from the biggest pot down. Above the cap both bank.

  python tools/solve-duel.py OUT.npz [DM] [PM] [rounds]
"""
import sys, time
import numpy as np

ADDS = [(3, 2), (4, 2), (5, 4), (6, 4), (8, 4), (9, 4), (10, 2), (11, 2)]           # roll 4 on, no double, no 7
SAFE = [(2, 1), (3, 2), (4, 3), (5, 4), (6, 5), (70, 6), (8, 5), (9, 4), (10, 3), (11, 2), (12, 1)]   # rolls 1-3


def saddle(bb, bs, sb, ss):
    """Value and my bank chance of [[bb, bs], [sb, ss]] (rows = me bank/stay, columns = rival bank/stay)."""
    lo = np.maximum(np.minimum(bb, bs), np.minimum(sb, ss))
    hi = np.minimum(np.maximum(bb, sb), np.maximum(bs, ss))
    pure = lo >= hi - 1e-13
    den = bb - bs - sb + ss
    safe = np.where(np.abs(den) < 1e-15, 1.0, den)
    p = np.clip((ss - sb) / safe, 0, 1)
    v = (bb * ss - bs * sb) / safe
    row_bank = np.minimum(bb, bs) > np.minimum(sb, ss)
    return np.where(pure, lo, v), np.where(pure, row_bank.astype(float), p)


def solve(rounds=20, DM=3000, PM=2000, keep=False, log=True):
    D = np.arange(-DM, DM + 1)
    V = [np.where(D > 0, 1.0, np.where(D < 0, 0.0, 0.5))]
    out = {"bank": [], "alone": [], "V": V}
    size = 2 * DM + 1
    for k in range(1, rounds + 1):
        t = time.time()
        v0 = V[-1]
        at = lambda d: v0[np.clip(d, -DM, DM) + DM]
        big = 2 * PM + 1
        A = np.empty((big, size), np.float64)          # A[P][n]
        W = np.empty((big, size), np.float64)
        for P in range(PM + 1, big):                   # above the cap: bank
            A[P] = at(D + P)
            W[P] = v0
        bank = np.zeros((PM + 1, size), np.float32)
        alone = np.zeros((PM + 1, size), bool)
        for P in range(PM, 0, -1):
            ro = (v0 + A[2 * P]) / 6
            ss = (v0 + W[2 * P]) / 6
            for s, c in ADDS:
                ro = ro + A[P + s] * (c / 36)
                ss = ss + W[P + s] * (c / 36)
            bk = at(D + P)
            A[P] = np.maximum(ro, bk)
            alone[P] = bk >= ro
            # I bank and the rival stays: he must roll, D+P behind. Rolling value for somebody n ahead is ro[n]
            n1 = np.clip(-(D + P), -DM, DM) + DM
            n2 = np.clip(D - P, -DM, DM) + DM
            bs = 1 - ro[n1]
            sb = ro[n2]
            w, p = saddle(v0, bs, sb, ss)
            W[P], bank[P] = w, p
        # rolls 1-3 can't bust and nobody banks before roll 3
        cur = W
        for hi in (141, 71, 1):
            nxt = np.zeros((hi, size))
            for P in range(hi):
                for s, c in SAFE:
                    nxt[P] += cur[P + s] * (c / 36)
            cur = nxt
        V.append(cur[0])
        out["bank"].append(bank)
        out["alone"].append(alone)
        if log:
            print(f"{k} rounds to play: {time.time() - t:.0f}s  V(0)={cur[0][DM]:.6f}  " +
                  " ".join(f"+{d}:{cur[0][DM + d]:.3f}" for d in (1, 20, 50, 100, 200, 400, 800, 1500) if d <= DM), flush=True)
    return out


if __name__ == "__main__":
    f = sys.argv[1]
    DM = int(sys.argv[2]) if len(sys.argv) > 2 else 2000
    PM = int(sys.argv[3]) if len(sys.argv) > 3 else 1200
    R = int(sys.argv[4]) if len(sys.argv) > 4 else 20
    o = solve(R, DM, PM)
    np.savez_compressed(f, V=np.array(o["V"], np.float64), bank=np.array([(b * 65535).round().astype(np.uint16) for b in o["bank"]]),
                        alone=np.array(o["alone"]), DM=DM, PM=PM)
