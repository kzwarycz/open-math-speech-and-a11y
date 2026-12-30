// SPDX-FileCopyrightText: 2026 LogicLoom Kamil Zwarycz
// SPDX-License-Identifier: Apache-2.0
/**
 * Critical point & topology analyzer — TRL 2/3 exploratory specification.
 *
 * AI-generated throwaway prototype. It exists only to show that the feature
 * set a blind learner needs from a matura function graph (roots, extrema,
 * inflection points, vertical asymptotes, monotonicity) can be found
 * deterministically, on-device, with no CAS and no network. It is not
 * production code: tolerances, sampling density and numeric robustness have
 * not been engineered or validated (see AI-ASSISTANCE.md).
 *
 * Method: functions are small expression trees with exact symbolic
 * derivatives. Each of f, f′, f″ is sampled on a fixed grid, sign changes
 * are bracketed and refined by bisection, and every candidate is classified
 * by the sign of the relevant function on either side. Poles come from the
 * roots of every denominator in the tree, so a sign flip across a pole is
 * never reported as a root or an inflection point.
 */

// ---------------------------------------------------------------------------
// Expression tree
// ---------------------------------------------------------------------------

export type Expr =
  | { readonly op: 'const'; readonly value: number }
  | { readonly op: 'x' }
  | { readonly op: 'add'; readonly a: Expr; readonly b: Expr }
  | { readonly op: 'mul'; readonly a: Expr; readonly b: Expr }
  | { readonly op: 'div'; readonly a: Expr; readonly b: Expr }
  /** a^n for a constant exponent n. */
  | { readonly op: 'pow'; readonly a: Expr; readonly n: number }
  | { readonly op: 'sin'; readonly a: Expr }
  | { readonly op: 'cos'; readonly a: Expr }
  | { readonly op: 'exp'; readonly a: Expr }
  | { readonly op: 'ln'; readonly a: Expr };

export const x: Expr = { op: 'x' };

export function c(value: number): Expr {
  return { op: 'const', value };
}

function isConst(e: Expr, v?: number): e is { op: 'const'; value: number } {
  return e.op === 'const' && (v === undefined || e.value === v);
}

export function add(a: Expr, b: Expr): Expr {
  if (isConst(a) && isConst(b)) return c(a.value + b.value);
  if (isConst(a, 0)) return b;
  if (isConst(b, 0)) return a;
  return { op: 'add', a, b };
}

export function mul(a: Expr, b: Expr): Expr {
  if (isConst(a) && isConst(b)) return c(a.value * b.value);
  if (isConst(a, 0) || isConst(b, 0)) return c(0);
  if (isConst(a, 1)) return b;
  if (isConst(b, 1)) return a;
  return { op: 'mul', a, b };
}

export function sub(a: Expr, b: Expr): Expr {
  return add(a, mul(c(-1), b));
}

export function div(a: Expr, b: Expr): Expr {
  if (isConst(a, 0)) return c(0);
  if (isConst(b, 1)) return a;
  if (isConst(a) && isConst(b)) return c(a.value / b.value);
  return { op: 'div', a, b };
}

export function pow(a: Expr, n: number): Expr {
  if (n === 0) return c(1);
  if (n === 1) return a;
  if (isConst(a)) return c(a.value ** n);
  return { op: 'pow', a, n };
}

export function sin(a: Expr): Expr {
  return { op: 'sin', a };
}

export function cos(a: Expr): Expr {
  return { op: 'cos', a };
}

export function exp(a: Expr): Expr {
  return { op: 'exp', a };
}

export function ln(a: Expr): Expr {
  return { op: 'ln', a };
}

/** tan a = sin a / cos a, so its poles are found like any other denominator. */
export function tan(a: Expr): Expr {
  return div(sin(a), cos(a));
}

/** base^e for a constant base > 0, as exp(e · ln base). */
export function expBase(base: number, e: Expr): Expr {
  if (!(base > 0)) throw new RangeError('expBase: base must be > 0');
  return exp(mul(c(Math.log(base)), e));
}

/** Polynomial from coefficients, highest power first: poly([1, -4, 3]) = x² − 4x + 3. */
export function poly(coefficients: readonly number[]): Expr {
  const deg = coefficients.length - 1;
  return coefficients.reduce<Expr>((acc, k, i) => add(acc, mul(c(k), pow(x, deg - i))), c(0));
}

export function evaluate(e: Expr, at: number): number {
  switch (e.op) {
    case 'const':
      return e.value;
    case 'x':
      return at;
    case 'add':
      return evaluate(e.a, at) + evaluate(e.b, at);
    case 'mul':
      return evaluate(e.a, at) * evaluate(e.b, at);
    case 'div': {
      const d = evaluate(e.b, at);
      return d === 0 ? Number.NaN : evaluate(e.a, at) / d;
    }
    case 'pow':
      return evaluate(e.a, at) ** e.n;
    case 'sin':
      return Math.sin(evaluate(e.a, at));
    case 'cos':
      return Math.cos(evaluate(e.a, at));
    case 'exp':
      return Math.exp(evaluate(e.a, at));
    case 'ln': {
      const v = evaluate(e.a, at);
      return v > 0 ? Math.log(v) : Number.NaN;
    }
  }
}

export function derivative(e: Expr): Expr {
  switch (e.op) {
    case 'const':
      return c(0);
    case 'x':
      return c(1);
    case 'add':
      return add(derivative(e.a), derivative(e.b));
    case 'mul':
      return add(mul(derivative(e.a), e.b), mul(e.a, derivative(e.b)));
    case 'div':
      // (a′b − ab′) / b²
      return div(sub(mul(derivative(e.a), e.b), mul(e.a, derivative(e.b))), pow(e.b, 2));
    case 'pow':
      return mul(mul(c(e.n), pow(e.a, e.n - 1)), derivative(e.a));
    case 'sin':
      return mul(cos(e.a), derivative(e.a));
    case 'cos':
      return mul(mul(c(-1), sin(e.a)), derivative(e.a));
    case 'exp':
      return mul(e, derivative(e.a));
    case 'ln':
      return div(derivative(e.a), e.a);
  }
}

/** Every denominator in the tree (including the denominators of denominators). */
function denominators(e: Expr): Expr[] {
  switch (e.op) {
    case 'const':
    case 'x':
      return [];
    case 'add':
    case 'mul':
      return [...denominators(e.a), ...denominators(e.b)];
    case 'div':
      return [e.b, ...denominators(e.a), ...denominators(e.b)];
    case 'pow':
      return e.n < 0 ? [e.a, ...denominators(e.a)] : denominators(e.a);
    case 'sin':
    case 'cos':
    case 'exp':
    case 'ln':
      return denominators(e.a);
  }
}

// ---------------------------------------------------------------------------
// Analysis result
// ---------------------------------------------------------------------------

export interface Domain {
  readonly from: number;
  readonly to: number;
}

export interface Root {
  readonly x: number;
  /** 'crossing' = sign change (odd multiplicity); 'touching' = graph touches the axis. */
  readonly kind: 'crossing' | 'touching';
}

export interface Extremum {
  readonly x: number;
  readonly y: number;
  readonly kind: 'min' | 'max';
}

export interface Inflection {
  readonly x: number;
  readonly y: number;
}

export interface Asymptote {
  readonly x: number;
}

export interface MonotonicInterval {
  readonly from: number;
  readonly to: number;
  readonly trend: 'increasing' | 'decreasing' | 'constant';
}

export interface GraphAnalysis {
  readonly domain: Domain;
  readonly roots: readonly Root[];
  readonly extrema: readonly Extremum[];
  readonly inflections: readonly Inflection[];
  readonly asymptotes: readonly Asymptote[];
  /** Removable discontinuities, e.g. x = 1 in (x² − 1)/(x − 1). */
  readonly holes: readonly number[];
  readonly monotonicity: readonly MonotonicInterval[];
}

export interface AnalyzeOptions {
  /** Grid cells per pass. Default 4096. */
  readonly samples?: number;
}

// ---------------------------------------------------------------------------
// Numerics
// ---------------------------------------------------------------------------

const ZERO_TOL = 1e-12;
const BISECT_STEPS = 200;

type Fn = (t: number) => number;

function sign(v: number): -1 | 0 | 1 {
  if (Math.abs(v) <= ZERO_TOL) return 0;
  return v > 0 ? 1 : -1;
}

function bisect(g: Fn, lo: number, hi: number): number {
  let sLo = sign(g(lo));
  for (let i = 0; i < BISECT_STEPS && hi - lo > 0; i++) {
    const mid = (lo + hi) / 2;
    if (mid === lo || mid === hi) break;
    const sMid = sign(g(mid));
    if (sMid === 0) return mid;
    if (sMid === sLo) {
      lo = mid;
      sLo = sMid;
    } else {
      hi = mid;
    }
  }
  return (lo + hi) / 2;
}

function grid(from: number, to: number, n: number): number[] {
  const out: number[] = [];
  for (let i = 0; i <= n; i++) out.push(i === n ? to : from + ((to - from) * i) / n);
  return out;
}

function dedupe(values: number[], tol: number): number[] {
  const sorted = [...values].sort((p, q) => p - q);
  const out: number[] = [];
  for (const v of sorted) {
    const last = out[out.length - 1];
    if (last === undefined || v - last > tol) out.push(v);
  }
  return out;
}

/**
 * Points in [from, to] where g is zero: sign changes (bracketed and
 * bisected) plus grid points where g is exactly zero to tolerance. Grid
 * cells containing a pole are skipped.
 */
function zerosOf(
  g: Fn,
  from: number,
  to: number,
  n: number,
  poles: readonly number[],
  tol: number,
): number[] {
  const pts = grid(from, to, n);
  const found: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const t = pts[i] as number;
    const v = g(t);
    if (!Number.isFinite(v)) continue;
    if (sign(v) === 0) {
      found.push(t);
      continue;
    }
    const next = pts[i + 1];
    if (next === undefined) continue;
    const w = g(next);
    if (!Number.isFinite(w) || sign(w) === 0 || sign(w) === sign(v)) continue;
    if (poles.some((p) => p >= t - tol && p <= next + tol)) continue;
    found.push(bisect(g, t, next));
  }
  return dedupe(found, tol);
}

/** Sign of g just left and right of t (NaN-safe; 0 if undefined on that side). */
function sidesOf(g: Fn, t: number, h: number): [-1 | 0 | 1, -1 | 0 | 1] {
  const l = g(t - h);
  const r = g(t + h);
  return [Number.isFinite(l) ? sign(l) : 0, Number.isFinite(r) ? sign(r) : 0];
}

function polesOf(
  e: Expr,
  d: Domain,
  n: number,
  tol: number,
): { asymptotes: number[]; holes: number[] } {
  const f: Fn = (t) => evaluate(e, t);
  const candidates = dedupe(
    denominators(e).flatMap((den) => zerosOf((t) => evaluate(den, t), d.from, d.to, n, [], tol)),
    tol,
  );
  const asymptotes: number[] = [];
  const holes: number[] = [];
  const width = d.to - d.from;
  for (const p of candidates) {
    // Diverging if |f| keeps growing as we approach p from either side.
    const near = width * 1e-7;
    const far = width * 1e-4;
    const grows = [-1, 1].some((s) => {
      const a = Math.abs(f(p + s * far));
      const b = Math.abs(f(p + s * near));
      return Number.isFinite(a) && (!Number.isFinite(b) || b > 10 * a + 1);
    });
    (grows ? asymptotes : holes).push(p);
  }
  return { asymptotes, holes };
}

// ---------------------------------------------------------------------------
// analyzeGraph
// ---------------------------------------------------------------------------

export function analyzeGraph(e: Expr, domain: Domain, options: AnalyzeOptions = {}): GraphAnalysis {
  const { from, to } = domain;
  if (!(Number.isFinite(from) && Number.isFinite(to) && to > from)) {
    throw new RangeError(`analyzeGraph: domain must satisfy from < to, got [${from}, ${to}]`);
  }
  const n = options.samples ?? 4096;
  const width = to - from;
  const tol = width * 1e-9 + 1e-12;
  const h = width / n / 4;

  const d1 = derivative(e);
  const d2 = derivative(d1);
  const f: Fn = (t) => evaluate(e, t);
  const f1: Fn = (t) => evaluate(d1, t);
  const f2: Fn = (t) => evaluate(d2, t);

  const { asymptotes, holes } = polesOf(e, domain, n, tol);
  const singular = [...asymptotes, ...holes];
  const nearSingular = (t: number): boolean => singular.some((p) => Math.abs(p - t) <= 2 * tol);
  const interior = (t: number): boolean => t > from + tol && t < to - tol;

  // Extrema: interior zeros of f′ where f′ changes sign.
  const extrema: Extremum[] = [];
  for (const t of zerosOf(f1, from, to, n, singular, tol)) {
    if (!interior(t) || nearSingular(t)) continue;
    const [l, r] = sidesOf(f1, t, h);
    if (l === 0 || r === 0 || l === r) continue;
    extrema.push({ x: t, y: f(t), kind: l < 0 ? 'min' : 'max' });
  }

  // Roots: sign changes of f, plus extrema sitting on the axis (touching roots).
  const rootMap = new Map<number, Root>();
  for (const t of zerosOf(f, from, to, n, singular, tol)) {
    if (nearSingular(t)) continue;
    const [l, r] = sidesOf(f, t, h);
    const touching = interior(t) && l !== 0 && l === r;
    rootMap.set(t, { x: t, kind: touching ? 'touching' : 'crossing' });
  }
  for (const ex of extrema) {
    if (
      Math.abs(ex.y) <= 1e-9 &&
      ![...rootMap.keys()].some((k) => Math.abs(k - ex.x) <= width * 1e-6)
    ) {
      rootMap.set(ex.x, { x: ex.x, kind: 'touching' });
    }
  }
  const roots = [...rootMap.values()].sort((p, q) => p.x - q.x);

  // Inflection points: interior zeros of f″ with a sign change, away from poles.
  const inflections: Inflection[] = [];
  for (const t of zerosOf(f2, from, to, n, singular, tol)) {
    if (!interior(t) || nearSingular(t)) continue;
    const [l, r] = sidesOf(f2, t, h);
    if (l === 0 || r === 0 || l === r) continue;
    inflections.push({ x: t, y: f(t) });
  }

  // Monotonicity: split at extrema and asymptotes, classify by f′ at the midpoint.
  const cuts = dedupe([from, ...extrema.map((ex) => ex.x), ...asymptotes, to], tol);
  const monotonicity: MonotonicInterval[] = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const lo = cuts[i] as number;
    const hi = cuts[i + 1] as number;
    const s = sign(f1((lo + hi) / 2));
    const trend = s > 0 ? 'increasing' : s < 0 ? 'decreasing' : 'constant';
    const last = monotonicity[monotonicity.length - 1];
    if (last && last.trend === trend && !asymptotes.includes(lo)) {
      monotonicity[monotonicity.length - 1] = { ...last, to: hi };
    } else {
      monotonicity.push({ from: lo, to: hi, trend });
    }
  }

  return {
    domain: { from, to },
    roots,
    extrema,
    inflections,
    asymptotes: asymptotes.map((p) => ({ x: p })),
    holes,
    monotonicity,
  };
}
