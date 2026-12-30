// SPDX-FileCopyrightText: 2026 LogicLoom Kamil Zwarycz
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'bun:test';

import {
  add,
  analyzeGraph,
  c,
  cos,
  derivative,
  div,
  evaluate,
  expBase,
  mul,
  poly,
  pow,
  sin,
  sub,
  x,
} from '../src/graph-analyzer';

const PI = Math.PI;

function xs(points: readonly { x: number }[]): number[] {
  return points.map((p) => p.x);
}

function expectClose(actual: readonly number[], expected: readonly number[], digits = 6): void {
  expect(actual).toHaveLength(expected.length);
  expected.forEach((e, i) => expect(actual[i]).toBeCloseTo(e, digits));
}

describe('expression tree', () => {
  it('poly() builds coefficients from the highest power down', () => {
    // 2x^2 - 3x + 1
    const f = poly([2, -3, 1]);
    expect(evaluate(f, 0)).toBe(1);
    expect(evaluate(f, 2)).toBe(3);
  });

  it('differentiates sums, products, quotients, powers and trig symbolically', () => {
    const f = add(mul(x, sin(x)), div(c(1), x)); // x sin x + 1/x
    const df = derivative(f); // sin x + x cos x - 1/x^2
    for (const t of [0.5, 1, 2.3]) {
      expect(evaluate(df, t)).toBeCloseTo(Math.sin(t) + t * Math.cos(t) - 1 / (t * t), 10);
    }
    const g = pow(sub(x, c(1)), 3);
    expect(evaluate(derivative(derivative(g)), 4)).toBeCloseTo(6 * 3, 10);
    expect(evaluate(derivative(cos(x)), 1)).toBeCloseTo(-Math.sin(1), 12);
  });

  it('differentiates a^x as a^x ln a', () => {
    const f = expBase(2, x);
    expect(evaluate(derivative(f), 3)).toBeCloseTo(8 * Math.LN2, 10);
  });
});

describe('analyzeGraph: quadratic parabola (CKE: f(x) = x^2 - 4x + 3)', () => {
  const a = analyzeGraph(poly([1, -4, 3]), { from: -1, to: 5 });

  it('finds both roots', () => {
    expectClose(xs(a.roots), [1, 3]);
    expect(a.roots.every((r) => r.kind === 'crossing')).toBe(true);
  });

  it('finds the vertex as a local minimum with its value', () => {
    expect(a.extrema).toHaveLength(1);
    expect(a.extrema[0]?.kind).toBe('min');
    expect(a.extrema[0]?.x).toBeCloseTo(2, 6);
    expect(a.extrema[0]?.y).toBeCloseTo(-1, 6);
  });

  it('has no inflection points and no asymptotes', () => {
    expect(a.inflections).toEqual([]);
    expect(a.asymptotes).toEqual([]);
  });

  it('reports monotonicity split at the vertex', () => {
    expect(a.monotonicity.map((m) => m.trend)).toEqual(['decreasing', 'increasing']);
    expect(a.monotonicity[0]?.from).toBe(-1);
    expect(a.monotonicity[0]?.to).toBeCloseTo(2, 6);
    expect(a.monotonicity[1]?.to).toBe(5);
  });
});

describe('analyzeGraph: touching root (f(x) = x^2)', () => {
  const a = analyzeGraph(poly([1, 0, 0]), { from: -2, to: 2 });

  it('reports a double root that touches the axis without crossing', () => {
    expect(a.roots).toHaveLength(1);
    expect(a.roots[0]?.x).toBeCloseTo(0, 6);
    expect(a.roots[0]?.kind).toBe('touching');
  });
});

describe('analyzeGraph: sine wave (f(x) = sin x on [0, 2pi])', () => {
  const a = analyzeGraph(sin(x), { from: 0, to: 2 * PI });

  it('finds roots at 0, pi and 2pi, including the endpoints', () => {
    expectClose(xs(a.roots), [0, PI, 2 * PI]);
  });

  it('finds the maximum at pi/2 and the minimum at 3pi/2', () => {
    expect(a.extrema.map((e) => e.kind)).toEqual(['max', 'min']);
    expectClose(xs(a.extrema), [PI / 2, (3 * PI) / 2]);
    expect(a.extrema[0]?.y).toBeCloseTo(1, 6);
  });

  it('finds the interior inflection point at pi only', () => {
    expectClose(xs(a.inflections), [PI]);
  });

  it('alternates increasing / decreasing / increasing', () => {
    expect(a.monotonicity.map((m) => m.trend)).toEqual(['increasing', 'decreasing', 'increasing']);
  });
});

describe('analyzeGraph: hyperbola (CKE: f(x) = 1/(x - 1) + 2)', () => {
  const a = analyzeGraph(add(div(c(1), sub(x, c(1))), c(2)), { from: -3, to: 5 });

  it('finds the vertical asymptote x = 1', () => {
    expect(a.asymptotes).toHaveLength(1);
    expect(a.asymptotes[0]?.x).toBeCloseTo(1, 6);
  });

  it('finds the single root x = 1/2 and does not mistake the pole for a root', () => {
    expectClose(xs(a.roots), [0.5]);
  });

  it('has no extrema and no inflection point (the concavity flip is at the pole)', () => {
    expect(a.extrema).toEqual([]);
    expect(a.inflections).toEqual([]);
  });

  it('is decreasing on both branches, split at the asymptote', () => {
    expect(a.monotonicity.map((m) => m.trend)).toEqual(['decreasing', 'decreasing']);
    expect(a.monotonicity[0]?.to).toBeCloseTo(1, 6);
    expect(a.monotonicity[1]?.from).toBeCloseTo(1, 6);
  });
});

describe('analyzeGraph: other CKE function families', () => {
  it('cubic x^3 - 3x: max at -1, min at 1, inflection at 0, three roots', () => {
    const a = analyzeGraph(poly([1, 0, -3, 0]), { from: -3, to: 3 });
    expectClose(xs(a.roots), [-Math.sqrt(3), 0, Math.sqrt(3)]);
    expect(a.extrema.map((e) => e.kind)).toEqual(['max', 'min']);
    expectClose(xs(a.extrema), [-1, 1]);
    expectClose(xs(a.inflections), [0]);
  });

  it('x^4 has a minimum at 0 but no inflection there (f″ touches zero without a sign change)', () => {
    const a = analyzeGraph(poly([1, 0, 0, 0, 0]), { from: -2, to: 2 });
    expect(a.inflections).toEqual([]);
    expect(a.extrema).toHaveLength(1);
    expect(a.extrema[0]?.kind).toBe('min');
  });

  it('exponential 2^x - 4: one root at 2, increasing everywhere, no extrema', () => {
    const a = analyzeGraph(sub(expBase(2, x), c(4)), { from: 0, to: 3 });
    expectClose(xs(a.roots), [2]);
    expect(a.extrema).toEqual([]);
    expect(a.monotonicity.map((m) => m.trend)).toEqual(['increasing']);
  });

  it('rational (x^2 - 1)/(x - 1): removable hole at 1, not an asymptote', () => {
    const a = analyzeGraph(div(poly([1, 0, -1]), sub(x, c(1))), { from: -3, to: 3 });
    expect(a.asymptotes).toEqual([]);
    expectClose(a.holes, [1]);
    expectClose(xs(a.roots), [-1]);
  });

  it('1/x^2 is an asymptote with no sign change across it', () => {
    const a = analyzeGraph(div(c(1), pow(x, 2)), { from: -2, to: 2 });
    expectClose(xs(a.asymptotes), [0]);
    expect(a.roots).toEqual([]);
    expect(a.monotonicity.map((m) => m.trend)).toEqual(['increasing', 'decreasing']);
  });
});

describe('analyzeGraph: contract', () => {
  it('is deterministic', () => {
    const f = add(mul(c(2), sin(x)), cos(mul(c(3), x)));
    expect(analyzeGraph(f, { from: -4, to: 4 })).toEqual(analyzeGraph(f, { from: -4, to: 4 }));
  });

  it('rejects an empty or reversed domain', () => {
    expect(() => analyzeGraph(x, { from: 1, to: 1 })).toThrow(RangeError);
    expect(() => analyzeGraph(x, { from: 2, to: 1 })).toThrow(RangeError);
  });

  it('returns every point list sorted by x', () => {
    const a = analyzeGraph(mul(x, sin(x)), { from: -10, to: 10 });
    for (const list of [a.roots, a.extrema, a.inflections, a.asymptotes]) {
      const v = xs(list);
      expect(v).toEqual([...v].sort((p, q) => p - q));
    }
  });
});
