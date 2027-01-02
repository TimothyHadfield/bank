"""The solved 2-player play on a coarse grid -> js/fair-duel.mjs, with the GRID checked against the worst rival, not the solver.

  python tools/fair/duel-table.py LEAN,RIDERS RULES js/fair-duel.mjs tests/fair-duel-cases.json

Solves the leaning game itself (tools/lean-pick.py, a few seconds). RULES = the opening at level for 5;10;15;20 rounds, each X,x,Y:
in the first x rounds (a fraction is a chance) bank first at once when the rival let a pot of X or more go in an earlier round and
nobody has banked all game (X 0 = never), or from a pot of Y whatever he did (Y 0 = never). See tools/waiter-sweep.py.
"""
import importlib.util, json, os, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
_d = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("lean_pick", os.path.join(_d, "..", "lean-pick.py"))
lp = importlib.util.module_from_spec(spec); spec.loader.exec_module(lp)
spec = importlib.util.spec_from_file_location("waiter_sweep", os.path.join(_d, "..", "waiter-sweep.py"))
ws = importlib.util.module_from_spec(spec); spec.loader.exec_module(ws)
DM, PM, N, D = lp.DM, lp.PM, lp.N, lp.D
CH = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_"
GN = [1, 2, 3, 5, 8, 12, 18, 26, 36, 48, 62, 80, 100, 125, 155, 190, 235, 290, 360, 450, 560, 700, 880, 1100, 1500]   # points apart
BELOW = [0.02, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.88, 0.95, 0.99]                     # pot / points apart, when the pot is smaller
ABOVE = [1, 3, 6, 11, 18, 28, 42, 60, 85, 115, 150, 200, 270, 360, 480, 650, 1000]           # pot - points apart, when it is bigger
GV = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 17, 20, 25, 30, 36, 43, 51, 60, 70, 82, 96, 112, 130, 150, 175, 205, 240, 280, 330, 390, 460, 540, 640, 760, 900, 1100, 1300, 1500]
COLS = len(BELOW) + 1 + len(ABOVE)


def spot(grid, x):
    """Lower grid index and weight of the next one."""
    g = np.array(grid, float); i = np.clip(np.searchsorted(g, x, side="right") - 1, 0, len(g) - 2)
    return i, np.clip((x - g[i]) / (g[i + 1] - g[i]), 0, 1)


def sample(bank):
    t = np.zeros((N, 2, len(GN), COLS), int)
    for left in range(N):
        for sg, sign in enumerate((-1, 1)):
            for a, n in enumerate(GN):
                P = [min(max(round(f * n), 1), max(n - 1, 1)) for f in BELOW] + [n] + [n + e for e in ABOVE]
                for c, p in enumerate(P): t[left, sg, a, c] = round(63 * bank[left, min(p, PM), DM + sign * n] / 255)
    return t


def full(t):
    """Bank chances [left, P, D] from the grid, exactly as js/fair-duel.mjs reads it."""
    out = np.zeros((N, PM + 1, 2 * DM + 1), np.float32); n = np.arange(1, DM + 1); i, w = spot(GN, n)
    for P in range(1, PM + 1):
        below = P < n; same = P == n
        cb, wb = spot(BELOW, P / n); ca, wa = spot(ABOVE, P - n)
        c = np.where(same, len(BELOW), np.where(below, cb, len(BELOW) + 1 + ca)); wc = np.where(same, 0, np.where(below, wb, wa)); c1 = np.where(same, c, c + 1)
        for sg in (0, 1):
            g = t[:, sg] / 63
            v = (1 - w) * ((1 - wc) * g[:, i, c] + wc * g[:, i, c1]) + w * ((1 - wc) * g[:, i + 1, c] + wc * g[:, i + 1, c1])
            if sg: out[:, P, DM + 1:] = v
            else: out[:, P, :DM] = v[:, ::-1]
    return out


def values(V):
    """V on its grid, 4 decimals, and read back."""
    g = np.array([[[round(1e4 * V[left][DM + s * n]) for n in GV] for s in (-1, 1)] for left in range(N)]); mid = [round(1e4 * V[left][DM]) for left in range(N)]
    out = np.zeros((N, 2 * DM + 1)); i, w = spot(GV, np.arange(1, DM + 1))
    for left in range(N):
        lo = ((1 - w) * g[left, 0, i] + w * g[left, 0, i + 1]) / 1e4; hi = ((1 - w) * g[left, 1, i] + w * g[left, 1, i + 1]) / 1e4
        out[left] = np.concatenate([lo[::-1], [mid[left] / 1e4], hi])
    return g, mid, out


def alone(Vr):
    solo = np.ones((N, PM + 1, 2 * DM + 1), bool)
    for left in range(N):
        v0 = Vr[left]; A = np.empty((2 * PM + 1, 2 * DM + 1))
        for P in range(2 * PM, 0, -1):
            b = v0[lp.I(D + P)]
            if P > PM: A[P] = b; continue
            r = (v0 + A[2 * P]) / 6
            for s, c in lp.ADDS: r = r + A[P + s] * (c / 36)
            solo[left][P] = b >= r - 1e-12; A[P] = np.maximum(b, r)
    return solo


def job(a):
    path, R, rule, name = a; z = np.load(path); X, x, same = rule
    return ws.evaluate(z["bank"], z["solo"], ws.rule(R, 1, x, same), X or 10 ** 9, ws.RIV[name], R)


JS = '''// The Expert's solved play for 2 players (docs/fair-expert-plan.md). Made by tools/fair/duel-table.py. Do not edit.
//   bankChance: both still in. Behind it mostly goes first, in front it mostly waits, each by a chance so it can't be read.
//               At level it waits, unless the rival looks like somebody who only waits too: OPEN, by rounds in the game, is
//               [X, x, Y]: in the first x rounds bank first at once if he let a pot of X or more go in an EARLIER round and nobody
//               has banked all game, or from a pot of Y whatever he did (0 = never).
//   alone     : the rival has banked; worked out from the value table V (chance to win with so many points ahead).
const CH = "%(CH)s";
const code = Object.fromEntries([...CH].map((c, i) => [c, i]));
const GN = %(GN)s, BELOW = %(BELOW)s, ABOVE = %(ABOVE)s, GV = %(GV)s;
const OPEN = %(X)s;
const V = %(V)s;
const B = [
%(B)s
];
const COLS = BELOW.length + 1 + ABOVE.length, PM = %(PM)d, DM = %(DM)d;
/** [lower index, weight of the next one] */
function spot(g, x) { let i = 0; while (i < g.length - 2 && x >= g[i + 1]) i++; return [i, Math.min(1, Math.max(0, (x - g[i]) / (g[i + 1] - g[i])))]; }

/** letGo: the biggest pot he let a 7 take in an earlier round of a game in which nobody has banked yet (else 0). */
export function bankChance(left, lead, pot, rounds = 20, letGo = 0) {
  if (lead === 0) {
    const len = [5, 10, 15, 20].reduce((a, b) => (Math.abs(b - rounds) < Math.abs(a - rounds) ? b : a));
    const [X, x, Y] = OPEN[len];
    return (X && letGo >= X) || (Y && pot >= Y) ? Math.min(1, Math.max(0, x - (rounds - 1 - left))) : 0;
  }
  const n = Math.min(DM, Math.abs(lead)), P = Math.min(PM, pot), row = B[left * 2 + (lead > 0 ? 1 : 0)];
  const [i, w] = spot(GN, n);
  let c, wc = 0;
  if (P === n) c = BELOW.length;
  else if (P < n) [c, wc] = spot(BELOW, P / n);
  else { [c, wc] = spot(ABOVE, P - n); c += BELOW.length + 1; }
  const at = (a, b) => code[row[a * COLS + b]] / 63, line = (a) => (1 - wc) * at(a, c) + (wc ? wc * at(a, c + 1) : 0);
  return (1 - w) * line(i) + (w ? w * line(i + 1) : 0);
}

/** My chance to win with `left` rounds to play after this one and `d` points ahead. */
const row = [], memo = new Map();
function value(left) {
  if (row[left]) return row[left];
  const [lo, mid, hi] = V[left], a = new Float64Array(2 * DM + 1); a[DM] = mid / 1e4;
  for (let n = 1; n <= DM; n++) { const [i, w] = spot(GV, n); a[DM - n] = ((1 - w) * lo[i] + w * lo[i + 1]) / 1e4; a[DM + n] = ((1 - w) * hi[i] + w * hi[i + 1]) / 1e4; }
  return (row[left] = a);
}
const ADDS = [[3, 2], [4, 2], [5, 4], [6, 4], [8, 4], [9, 4], [10, 2], [11, 2]];
export function alone(left, lead, pot) {
  if (pot > PM) return true;
  const key = left * 1e5 + lead;
  let m = memo.get(key);
  if (!m) {
    const v = value(left), at = (d) => v[Math.max(-DM, Math.min(DM, d)) + DM], A = new Float64Array(2 * PM + 1), lose = at(lead);
    m = new Uint8Array(PM + 1);
    for (let P = 2 * PM; P > 0; P--) {
      const b = at(lead + P);
      if (P > PM) { A[P] = b; continue; }
      let r = (lose + A[2 * P]) / 6;
      for (const [s, c] of ADDS) r += (A[P + s] * c) / 36;
      m[P] = b >= r - 1e-12 ? 1 : 0; A[P] = Math.max(b, r);
    }
    if (memo.size > 400) memo.clear();
    memo.set(key, m);
  }
  return !!m[pot];
}
'''


if __name__ == "__main__":
    src, js, cases = sys.argv[1], sys.argv[3], sys.argv[4]; X = {R: [float(v) for v in r.split(",")] for R, r in zip(lp.LENGTHS, sys.argv[2].split(";"))}
    lean, riders = map(float, src.split(",")); V, bk, so = lp.solve(lean, lp.sl.crowd(riders)); z = dict(V=V, bank=(bk * 255).round(), solo=so); t = sample(z["bank"].astype(float)); bank = full(t); g, mid, Vr = values(z["V"]); solo = alone(Vr)
    print(f"alone: same answer as the solver in {100 * (solo == z['solo']).mean():.2f}% of states; bank chance off by {np.abs(bank[:, 6:, :] - z['bank'][:, 6:, :] / 255).mean():.4f} on average", flush=True)
    tmp = js + ".tmp.npz"; np.savez(tmp, bank=bank * 255, solo=solo); names = ["worst", "50", "100", "150", "200", "300", "400", "500", "700", "1000", "never", "copier", "smart200"]
    with ProcessPoolExecutor(int(os.environ.get("PROCS", 4))) as ex:
        res = list(ex.map(job, [(tmp, R, X[R], n) for R in lp.LENGTHS for n in names]))
    for i, R in enumerate(lp.LENGTHS): print(f"shipped grid, {R} rounds, opening {X[R]}: " + "  ".join(f"{n} {v:.2f}" for n, v in zip(names, res[i * len(names):])), flush=True)
    os.remove(tmp); j = lambda o: json.dumps(o, separators=(",", ":"))
    rows = ",\n".join('"' + "".join(CH[v] for v in t[left, sg].flatten()) + '"' for left in range(N) for sg in (0, 1))
    vv = "[" + ",\n".join(j([g[left, 0].tolist(), mid[left], g[left, 1].tolist()]) for left in range(N)) + "]"
    with open(js, "w", newline="\n") as f: f.write(JS % dict(CH=CH, GN=j(GN), BELOW=j(BELOW), ABOVE=j(ABOVE), GV=j(GV), X=j(X), V=vv, B=rows, PM=PM, DM=DM))
    r = np.random.default_rng(1); out = []
    for k in range(400):
        left, P, rb = int(r.integers(N)), int(6 + np.exp(r.uniform(0, 6.8))), int(r.integers(2)); d = int(r.integers(-400, 401)) if k % 3 else int(r.integers(-12, 13))
        if rb: p = float(solo[left, min(P, PM), DM + d])
        elif d: p = float(bank[left, min(P, PM), DM + d])
        else: p = 0.0 if X[20][2] == 0 else None
        if p is not None: out.append([left, d, P, rb, round(p, 7)])
    for R in lp.LENGTHS:                                                     # level: [left, 0, pot, 0, chance, rounds, pot let go earlier]
        for left in range(R):
            for P, go in ((9, 0), (9, 90), (40, 160), (700, 0), (700, 2000)):
                out.append([left, 0, P, 0, round(float(ws.rule(R, 1, X[R][1], X[R][2])(left, P, int(X[R][0] > 0 and go >= X[R][0]))), 7), R, go])
    json.dump(out, open(cases, "w", newline="\n"), separators=(",", ":"))
