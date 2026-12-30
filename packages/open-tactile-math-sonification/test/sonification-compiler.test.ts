// SPDX-FileCopyrightText: 2026 LogicLoom Kamil Zwarycz
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'bun:test';

import { add, analyzeGraph, c, div, poly, sin, sub, x } from '../src/graph-analyzer';
import {
  FREQ_MAX_HZ,
  FREQ_MIN_HZ,
  HAPTIC_PATTERNS,
  PWM_PERIOD_MS,
  compileHapticTimeline,
  compileSonification,
  featuresCrossed,
  frequencyForValue,
  panForPosition,
} from '../src/sonification-compiler';

const PI = Math.PI;

describe('pitch mapping (logarithmic, C3 to C6)', () => {
  const range = { min: -1, max: 3 };

  it('maps the bottom and top of the value range to C3 and C6', () => {
    expect(FREQ_MIN_HZ).toBe(130.81);
    expect(FREQ_MAX_HZ).toBe(1046.5);
    expect(frequencyForValue(-1, range)).toBeCloseTo(130.81, 6);
    expect(frequencyForValue(3, range)).toBeCloseTo(1046.5, 6);
  });

  it('is logarithmic: the middle value sounds at the geometric mean (an octave and a half above C3)', () => {
    expect(frequencyForValue(1, range)).toBeCloseTo(Math.sqrt(130.81 * 1046.5), 6);
  });

  it('clamps values outside the range', () => {
    expect(frequencyForValue(-100, range)).toBeCloseTo(130.81, 6);
    expect(frequencyForValue(100, range)).toBeCloseTo(1046.5, 6);
  });

  it('uses the middle pitch for a constant function', () => {
    expect(frequencyForValue(5, { min: 5, max: 5 })).toBeCloseTo(Math.sqrt(130.81 * 1046.5), 6);
  });
});

describe('stereo pan', () => {
  it('maps the domain linearly from hard left to hard right', () => {
    const d = { from: -2, to: 6 };
    expect(panForPosition(-2, d)).toBe(-1);
    expect(panForPosition(6, d)).toBe(1);
    expect(panForPosition(2, d)).toBe(0);
    expect(panForPosition(100, d)).toBe(1);
  });
});

describe('compileSonification: per-position synth parameters', () => {
  const parabola = poly([1, -4, 3]);
  const s = compileSonification(parabola, { from: -1, to: 5 }, { valueRange: { min: -1, max: 8 } });

  it('gives a harmonic timbre above the axis and an inharmonic one below', () => {
    const above = s.at(0); // f(0) = 3
    const below = s.at(2); // f(2) = -1
    expect(above.sign).toBe('positive');
    expect(below.sign).toBe('negative');
    expect(above.harmonicity).toBe(1);
    expect(below.harmonicity).not.toBe(1);
    expect(Number.isInteger(below.harmonicity)).toBe(false);
  });

  it('encodes the value in pitch and the position in pan', () => {
    expect(s.at(2).frequencyHz).toBeCloseTo(130.81, 6); // vertex = range min
    expect(s.at(-1).frequencyHz).toBeCloseTo(1046.5, 6); // f(-1) = 8 = range max
    expect(s.at(-1).pan).toBe(-1);
    expect(s.at(5).pan).toBe(1);
  });

  it('marks a point on the axis as zero', () => {
    expect(s.at(1).sign).toBe('zero');
  });

  it('is silent where the function is undefined (pole)', () => {
    const h = compileSonification(add(div(c(1), sub(x, c(1))), c(2)), { from: -3, to: 5 });
    expect(h.at(1).gain).toBe(0);
    expect(h.at(3).gain).toBeGreaterThan(0);
  });

  it('derives a robust default value range that ignores the blow-up next to an asymptote', () => {
    const h = compileSonification(add(div(c(1), sub(x, c(1))), c(2)), { from: -3, to: 5 });
    expect(h.valueRange.max).toBeLessThan(1000);
    expect(h.valueRange.min).toBeGreaterThan(-1000);
  });

  it('frames(n) yields n evenly spaced deterministic frames across the domain', () => {
    const frames = s.frames(5);
    expect(frames.map((f) => f.x)).toEqual([-1, 0.5, 2, 3.5, 5]);
    expect(s.frames(5)).toEqual(frames);
  });
});

describe('haptic patterns (20 ms PWM grid)', () => {
  it('uses only multiples of the 20 ms PWM period', () => {
    expect(PWM_PERIOD_MS).toBe(20);
    for (const p of Object.values(HAPTIC_PATTERNS)) {
      for (const seg of p) expect(seg % PWM_PERIOD_MS).toBe(0);
      expect(p.length % 2).toBe(1); // starts and ends with an "on" segment
    }
  });

  it('maps each feature to its pulse count', () => {
    const pulses = (p: readonly number[]): number => Math.ceil(p.length / 2);
    expect(pulses(HAPTIC_PATTERNS.root)).toBe(1);
    expect(pulses(HAPTIC_PATTERNS.extremum)).toBe(2);
    expect(pulses(HAPTIC_PATTERNS.inflection)).toBe(3);
    expect(pulses(HAPTIC_PATTERNS.asymptote)).toBeGreaterThan(3);
  });
});

describe('compileHapticTimeline: sweep across the domain', () => {
  it('parabola: tap, double pulse, tap in left-to-right order', () => {
    const a = analyzeGraph(poly([1, -4, 3]), { from: -1, to: 5 });
    const t = compileHapticTimeline(a, { sweepMs: 3000 });
    expect(t.events.map((e) => e.feature)).toEqual(['root', 'extremum', 'root']);
    // x = 1 is 1/3 of the way through [-1, 5]
    expect(t.events[0]?.atMs).toBe(1000);
    expect(t.events[0]?.pattern).toEqual(HAPTIC_PATTERNS.root);
    expect(t.events[1]?.pattern).toEqual(HAPTIC_PATTERNS.extremum);
  });

  it('sine: includes a triple pulse at the inflection point', () => {
    const a = analyzeGraph(sin(x), { from: 0, to: 2 * PI });
    const t = compileHapticTimeline(a, { sweepMs: 4000 });
    const kinds = t.events.map((e) => e.feature);
    expect(kinds).toContain('inflection');
    expect(kinds.filter((k) => k === 'extremum')).toHaveLength(2);
  });

  it('hyperbola: warning buzz at the asymptote', () => {
    const a = analyzeGraph(add(div(c(1), sub(x, c(1))), c(2)), { from: -3, to: 5 });
    const t = compileHapticTimeline(a, { sweepMs: 2000 });
    const buzz = t.events.find((e) => e.feature === 'asymptote');
    expect(buzz?.pattern).toEqual(HAPTIC_PATTERNS.asymptote);
    expect(buzz?.atMs).toBe(1000);
  });

  it('quantises to the PWM grid and never overlaps two patterns', () => {
    // x^2 at 0 is both a root and an extremum: same instant, must be serialised.
    const a = analyzeGraph(poly([1, 0, 0]), { from: -1, to: 1 });
    const t = compileHapticTimeline(a, { sweepMs: 1000 });
    expect(t.events.map((e) => e.feature)).toEqual(['root', 'extremum']);
    let previousEnd = -Infinity;
    for (const e of t.events) {
      expect(e.atMs % PWM_PERIOD_MS).toBe(0);
      expect(e.atMs).toBeGreaterThanOrEqual(previousEnd + PWM_PERIOD_MS);
      previousEnd = e.atMs + e.pattern.reduce((s, v) => s + v, 0);
    }
    expect(t.events[1]?.shiftedMs).toBeGreaterThan(0);
  });

  it('flattens to an absolute on/off schedule for a PWM driver', () => {
    const a = analyzeGraph(poly([1, -4, 3]), { from: -1, to: 5 });
    const t = compileHapticTimeline(a, { sweepMs: 3000 });
    expect(t.schedule[0]).toEqual({ startMs: 1000, endMs: 1020 });
    for (const seg of t.schedule) {
      expect(seg.startMs % PWM_PERIOD_MS).toBe(0);
      expect((seg.endMs - seg.startMs) % PWM_PERIOD_MS).toBe(0);
    }
  });
});

describe('featuresCrossed: live finger scrub', () => {
  const a = analyzeGraph(poly([1, -4, 3]), { from: -1, to: 5 });

  it('reports features passed between two finger positions, in scrub direction', () => {
    expect(featuresCrossed(a, 0, 2.5).map((f) => f.feature)).toEqual(['root', 'extremum']);
    expect(featuresCrossed(a, 2.5, 0).map((f) => f.feature)).toEqual(['extremum', 'root']);
  });

  it('reports nothing when the finger does not move past a feature', () => {
    expect(featuresCrossed(a, 1.2, 1.8)).toEqual([]);
  });
});
