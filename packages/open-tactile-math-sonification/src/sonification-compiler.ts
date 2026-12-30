// SPDX-FileCopyrightText: 2026 LogicLoom Kamil Zwarycz
// SPDX-License-Identifier: Apache-2.0
/**
 * Sonification & haptic timeline compiler — TRL 2/3 exploratory specification.
 *
 * AI-generated throwaway prototype. It defines *what* an eyes-free graph
 * should sound and feel like, as pure data: synthesiser parameters per finger
 * position, and an on/off vibration schedule on a 20 ms PWM grid. It does not
 * play audio or drive a motor. Doing that with audio and haptics staying in
 * sync (< 10 ms) needs native iOS/Android code (C++/JSI) that does not exist
 * yet, and the mappings below have not been tested with blind learners
 * (see AI-ASSISTANCE.md).
 *
 * Mapping:
 * - pitch  ← f(x), logarithmic between C3 (130.81 Hz) and C6 (1046.50 Hz),
 *            so equal steps in value are equal musical intervals;
 * - pan    ← x, linear from hard left (−1) to hard right (+1);
 * - timbre ← sign of f(x): harmonicity 1 (integer ratio, consonant) above
 *            the axis, √2 (inharmonic, rough) below it;
 * - gain   ← 0 where f is undefined (poles, holes, outside its domain).
 */

import { evaluate, type Domain, type Expr, type GraphAnalysis } from './graph-analyzer';

// ---------------------------------------------------------------------------
// Audio parameters
// ---------------------------------------------------------------------------

/** C3 in 12-TET, A4 = 440 Hz. */
export const FREQ_MIN_HZ = 130.81;
/** C6 in 12-TET, A4 = 440 Hz. */
export const FREQ_MAX_HZ = 1046.5;

export const HARMONICITY_POSITIVE = 1;
export const HARMONICITY_NEGATIVE = Math.SQRT2;

export interface ValueRange {
  readonly min: number;
  readonly max: number;
}

export type ValueSign = 'positive' | 'negative' | 'zero' | 'undefined';

export interface SynthFrame {
  readonly x: number;
  readonly y: number;
  readonly frequencyHz: number;
  /** −1 hard left … +1 hard right. */
  readonly pan: number;
  /** FM carrier:modulator ratio. Integer = harmonic. */
  readonly harmonicity: number;
  /** 0 = silent, 1 = full. */
  readonly gain: number;
  readonly sign: ValueSign;
}

const ZERO_EPS = 1e-9;

function clamp01(t: number): number {
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

export function frequencyForValue(y: number, range: ValueRange): number {
  const span = range.max - range.min;
  const t = span > 0 ? clamp01((y - range.min) / span) : 0.5;
  return FREQ_MIN_HZ * (FREQ_MAX_HZ / FREQ_MIN_HZ) ** t;
}

export function panForPosition(at: number, domain: Domain): number {
  const t = clamp01((at - domain.from) / (domain.to - domain.from));
  return 2 * t - 1;
}

function percentile(sorted: readonly number[], p: number): number {
  const i = Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))));
  return sorted[i] as number;
}

/**
 * Value range for the pitch mapping. Uses the 2nd–98th percentile of the
 * sampled values, so the blow-up next to an asymptote does not squeeze the
 * rest of the graph into one note.
 */
export function defaultValueRange(e: Expr, domain: Domain, samples = 1024): ValueRange {
  const ys: number[] = [];
  for (let i = 0; i <= samples; i++) {
    const v = evaluate(e, domain.from + ((domain.to - domain.from) * i) / samples);
    if (Number.isFinite(v)) ys.push(v);
  }
  if (ys.length === 0) return { min: -1, max: 1 };
  ys.sort((p, q) => p - q);
  return { min: percentile(ys, 0.02), max: percentile(ys, 0.98) };
}

export interface SonificationOptions {
  readonly valueRange?: ValueRange;
}

export interface Sonification {
  readonly domain: Domain;
  readonly valueRange: ValueRange;
  /** Synth parameters for a finger at position x. */
  at(x: number): SynthFrame;
  /** n evenly spaced frames from domain.from to domain.to (n ≥ 2). */
  frames(n: number): SynthFrame[];
}

export function compileSonification(
  e: Expr,
  domain: Domain,
  options: SonificationOptions = {},
): Sonification {
  const valueRange = options.valueRange ?? defaultValueRange(e, domain);

  const at = (px: number): SynthFrame => {
    const y = evaluate(e, px);
    const pan = panForPosition(px, domain);
    if (!Number.isFinite(y)) {
      return {
        x: px,
        y,
        frequencyHz: frequencyForValue(valueRange.min, valueRange),
        pan,
        harmonicity: HARMONICITY_POSITIVE,
        gain: 0,
        sign: 'undefined',
      };
    }
    const sign: ValueSign = Math.abs(y) <= ZERO_EPS ? 'zero' : y > 0 ? 'positive' : 'negative';
    return {
      x: px,
      y,
      frequencyHz: frequencyForValue(y, valueRange),
      pan,
      harmonicity: sign === 'negative' ? HARMONICITY_NEGATIVE : HARMONICITY_POSITIVE,
      gain: 1,
      sign,
    };
  };

  const frames = (n: number): SynthFrame[] => {
    if (!Number.isInteger(n) || n < 2) throw new RangeError('frames: n must be an integer >= 2');
    const out: SynthFrame[] = [];
    for (let i = 0; i < n; i++) {
      out.push(
        at(i === n - 1 ? domain.to : domain.from + ((domain.to - domain.from) * i) / (n - 1)),
      );
    }
    return out;
  };

  return { domain, valueRange, at, frames };
}

// ---------------------------------------------------------------------------
// Haptics
// ---------------------------------------------------------------------------

/** One PWM step. Budget Android vibrators cannot resolve shorter on/off pulses reliably. */
export const PWM_PERIOD_MS = 20;

export type HapticFeature = 'root' | 'extremum' | 'inflection' | 'asymptote';

/**
 * Alternating on/off durations in ms, starting and ending with "on".
 * root = 1 sharp tap, extremum = 2 pulses, inflection = 3 pulses,
 * asymptote = 6-pulse warning buzz at the PWM rate.
 */
export const HAPTIC_PATTERNS: Readonly<Record<HapticFeature, readonly number[]>> = {
  root: [20],
  extremum: [20, 60, 20],
  inflection: [20, 60, 20, 60, 20],
  asymptote: [20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20],
};

const FEATURE_ORDER: Record<HapticFeature, number> = {
  asymptote: 0,
  root: 1,
  extremum: 2,
  inflection: 3,
};

export interface GraphFeature {
  readonly x: number;
  readonly feature: HapticFeature;
}

/** Every haptic-relevant feature of the analysis, sorted by x (ties: asymptote, root, extremum, inflection). */
export function featuresOf(a: GraphAnalysis): GraphFeature[] {
  const all: GraphFeature[] = [
    ...a.asymptotes.map((p) => ({ x: p.x, feature: 'asymptote' as const })),
    ...a.roots.map((p) => ({ x: p.x, feature: 'root' as const })),
    ...a.extrema.map((p) => ({ x: p.x, feature: 'extremum' as const })),
    ...a.inflections.map((p) => ({ x: p.x, feature: 'inflection' as const })),
  ];
  return all.sort((p, q) => p.x - q.x || FEATURE_ORDER[p.feature] - FEATURE_ORDER[q.feature]);
}

export interface HapticEvent extends GraphFeature {
  /** Start time on the PWM grid. */
  readonly atMs: number;
  /** How far the event was pushed later so it does not overlap the previous one. */
  readonly shiftedMs: number;
  readonly pattern: readonly number[];
}

export interface PwmSegment {
  readonly startMs: number;
  readonly endMs: number;
}

export interface HapticTimeline {
  readonly sweepMs: number;
  readonly events: readonly HapticEvent[];
  /** Absolute "motor on" intervals, for a PWM driver. */
  readonly schedule: readonly PwmSegment[];
}

export interface HapticTimelineOptions {
  /** Duration of one left-to-right sweep over the whole domain. */
  readonly sweepMs: number;
}

function onGrid(ms: number): number {
  return Math.round(ms / PWM_PERIOD_MS) * PWM_PERIOD_MS;
}

function ceilGrid(ms: number): number {
  return Math.ceil(ms / PWM_PERIOD_MS) * PWM_PERIOD_MS;
}

/**
 * Haptic timeline for an automatic sweep at constant speed. Events are
 * quantised to the PWM grid and serialised: one that would start before the
 * previous pattern has ended plus one PWM gap is pushed later.
 */
export function compileHapticTimeline(
  a: GraphAnalysis,
  options: HapticTimelineOptions,
): HapticTimeline {
  const { sweepMs } = options;
  if (!(sweepMs > 0)) throw new RangeError('compileHapticTimeline: sweepMs must be > 0');
  const { from, to } = a.domain;

  const events: HapticEvent[] = [];
  let earliest = 0;
  for (const f of featuresOf(a)) {
    const ideal = onGrid(((f.x - from) / (to - from)) * sweepMs);
    const atMs = Math.max(ideal, events.length === 0 ? 0 : earliest);
    const pattern = HAPTIC_PATTERNS[f.feature];
    events.push({ ...f, atMs, shiftedMs: atMs - ideal, pattern });
    earliest = ceilGrid(atMs + pattern.reduce((s, v) => s + v, 0) + PWM_PERIOD_MS);
  }

  const schedule: PwmSegment[] = [];
  for (const ev of events) {
    let t = ev.atMs;
    ev.pattern.forEach((dur, i) => {
      if (i % 2 === 0) schedule.push({ startMs: t, endMs: t + dur });
      t += dur;
    });
  }

  return { sweepMs, events, schedule };
}

/**
 * Features the finger passed when moving from `previousX` to `currentX`,
 * in the order it met them. Half-open, so a feature fires once per pass.
 */
export function featuresCrossed(
  a: GraphAnalysis,
  previousX: number,
  currentX: number,
): GraphFeature[] {
  if (previousX === currentX) return [];
  const forward = currentX > previousX;
  const hit = featuresOf(a).filter((f) =>
    forward ? f.x > previousX && f.x <= currentX : f.x < previousX && f.x >= currentX,
  );
  return forward ? hit : hit.reverse();
}
