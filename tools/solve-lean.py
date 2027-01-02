"""The fair 2-player play that also punishes ordinary rivals (docs/fair-expert-plan.md, "restricted Nash response").

Same sweep as solve-duel.py, but the rival is assumed to follow an ordinary model on a share `lean` of his choices and to
play the strongest reply on the rest. lean = 0 is the pure equilibrium (never below half); more lean wins more against
ordinary play and gives up a little against a perfect rival. tools/duel-eval.py measures both exactly.
"""
import importlib.util, os, sys, time
import numpy as np
_d = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("duel_eval", os.path.join(_d, "duel-eval.py"))
de = importlib.util.module_from_spec(spec); spec.loader.exec_module(de)
sd = de.sd; ADDS, SAFE = sd.ADDS, sd.SAFE


def crowd(riders=0.15, lo=70, hi=450, n=40):
    """Chance that somebody still in banks on pot P, over a crowd of people with their own target pots (log-spread
    lo..hi) plus a share `riders` who (almost) never bank. The longer he waits, the likelier he is a rider."""
    T = np.exp(np.linspace(np.log(lo), np.log(hi), n)); w = np.ones(n) * (1 - riders) / n
    def h(P):
        if P < lo: return 0.0
        prev = w[T > P * 0.9].sum() + riders; now = w[(T <= P) & (T > P * 0.9)].sum()
        return float(now / prev)
    return h


def solve(lean, h, rounds=20, DM=1000, PM=600):
    D = np.arange(-DM, DM + 1); I = lambda d: np.clip(d, -DM, DM) + DM
    v0 = np.where(D > 0, 1.0, np.where(D < 0, 0.0, 0.5))
    V, banks, solos = [v0], [], []
    big, size = 2 * PM + 1, 2 * DM + 1
    for k in range(1, rounds + 1):
        A = np.empty((big, size)); R = np.empty((big, size)); W = np.empty((big, size))
        for P in range(PM + 1, big): A[P] = v0[I(D + P)]; R[P] = v0[I(D - P)]; W[P] = v0
        bank = np.ones((PM + 1, size), np.float32); solo = np.ones((PM + 1, size), bool)
        for P in range(PM, 0, -1):
            a, r, w = (v0 + A[2 * P]) / 6, (v0 + R[2 * P]) / 6, (v0 + W[2 * P]) / 6
            for s, c in ADDS:
                a = a + A[P + s] * (c / 36); r = r + R[P + s] * (c / 36); w = w + W[P + s] * (c / 36)
            hz = h(P); mb = v0[I(D + P)]
            A[P] = np.maximum(mb, a); solo[P] = mb >= a
            hb = v0[I(D - P)]
            hs = np.where(D - P < 0, 1.0, 0.0) if k == 1 else hz                  # last round: a model rival rolls until ahead
            R[P] = lean * (hs * hb + (1 - hs) * r) + (1 - lean) * np.minimum(hb, r)
            bb, sb, bs, ss = v0, a[I(D - P)], r[I(D + P)], w
            mB, mS = hz * bb + (1 - hz) * bs, hz * sb + (1 - hz) * ss
            mix = lambda m, x: lean * m + (1 - lean) * x
            W[P], bank[P] = sd.saddle(mix(mB, bb), mix(mB, bs), mix(mS, sb), mix(mS, ss))
        cur = W
        for hi in (141, 71, 1):
            nxt = np.zeros((hi, size))
            for P in range(hi):
                for s, c in SAFE: nxt[P] += cur[P + s] * (c / 36)
            cur = nxt
        v0 = cur[0]; V.append(v0); banks.append(bank); solos.append(solo)
    return dict(V=np.array(V), bank=banks, solo=solos, DM=DM, PM=PM)


def policy(o):
    DM, PM = o["DM"], o["PM"]
    f = lambda t: (lambda left, D, P: t[left][P][np.clip(D, -DM, DM) + DM].astype(float) if P <= PM else np.ones(len(D)))
    return f(o["bank"]), f(o["solo"])


if __name__ == "__main__":
    R, rid = int(sys.argv[1]), float(sys.argv[2])
    show = [r for r in (5, 10, 20) if r <= R]
    for lean in map(float, sys.argv[3:]):
        o = solve(lean, crowd(rid), R); me = policy(o); out = []
        for name, rv in [("worst", None), ("50", de.fixed(50)), ("100", de.fixed(100)), ("200", de.fixed(200)), ("300", de.fixed(300)), ("500", de.fixed(500)), ("never", de.fixed(10 ** 9)), ("copier", de.copier(200))]:
            v = de.evaluate(me, rv, R, 1000, 600); out.append(name + " " + "/".join(f"{100 * v[r][1000]:.1f}" for r in show))
        print(f"lean {lean} riders {rid}: " + "  ".join(out), flush=True)
