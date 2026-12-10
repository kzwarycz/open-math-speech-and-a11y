# @open-math-speech/open-tactile-math-sonification

> **TRL 2/3 exploratory specification — AI-generated throwaway prototype.**
> Not production code, not tested with blind
> learners. Production funding is required for native C++/JSI audio-haptic
> synchronisation (< 10 ms latency) and for testing with blind and
> low-vision students. See [AI-ASSISTANCE.md](../../AI-ASSISTANCE.md).

Goal: make the function graphs of the Polish matura (mathematics) usable
eyes-free. A learner drags a finger across the screen; the position on the x
axis is heard as stereo position, the value of f(x) as pitch, the sign of
f(x) as timbre, and the important points of the graph are felt as vibration
patterns.

Pure TypeScript, no dependencies, deterministic (same input → same output).

## Modules

### `src/graph-analyzer.ts` — critical point & topology analyzer

Functions are small expression trees with exact symbolic derivatives:

```ts
import {
  analyzeGraph,
  add,
  c,
  div,
  poly,
  sin,
  sub,
  x,
} from '@open-math-speech/open-tactile-math-sonification';

analyzeGraph(poly([1, -4, 3]), { from: -1, to: 5 });
// roots 1, 3 · min (2, -1) · decreasing [-1, 2], increasing [2, 5]

analyzeGraph(add(div(c(1), sub(x, c(1))), c(2)), { from: -3, to: 5 });
// asymptote x = 1 · root 0.5 · decreasing on both branches
```

Builders: `x`, `c`, `add`, `sub`, `mul`, `div`, `pow` (constant exponent),
`poly`, `sin`, `cos`, `tan`, `exp`, `expBase(a, e)` (aᵉ), `ln`.

`analyzeGraph(f, { from, to })` returns:

| Field          | Meaning                                            | Method                                                   |
| -------------- | -------------------------------------------------- | -------------------------------------------------------- |
| `roots`        | f(x) = 0, `crossing` or `touching`                 | sign changes of f, bisection; extrema on the axis        |
| `extrema`      | local `min` / `max` with value                     | interior zeros of f′ with a sign change                  |
| `inflections`  | f″ = 0 with a concavity change                     | interior zeros of f″ with a sign change, away from poles |
| `asymptotes`   | vertical asymptotes                                | zeros of every denominator where \|f\| diverges          |
| `holes`        | removable discontinuities                          | denominator zeros where f stays bounded                  |
| `monotonicity` | `increasing` / `decreasing` / `constant` intervals | sign of f′, split at extrema and asymptotes              |

### `src/sonification-compiler.ts` — sonification & haptic timeline compiler

| Channel | Mapping                                                                                                    |
| ------- | ---------------------------------------------------------------------------------------------------------- |
| Pitch   | f(x) → 130.81 Hz (C3) … 1046.50 Hz (C6), logarithmic; default value range = 2nd–98th percentile of samples |
| Pan     | x ∈ [a, b] → −1.0 … +1.0, linear                                                                           |
| Timbre  | FM harmonicity 1 (harmonic) for f > 0, √2 (inharmonic) for f < 0                                           |
| Gain    | 0 where f is undefined                                                                                     |

Haptic patterns (alternating on/off ms, all multiples of the 20 ms PWM
period, so a budget phone's vibrator can render them by plain on/off
switching):

| Feature              | Pattern                                |
| -------------------- | -------------------------------------- |
| Root (zero crossing) | single sharp tap `[20]`                |
| Local extremum       | double pulse `[20, 60, 20]`            |
| Inflection point     | triple pulse `[20, 60, 20, 60, 20]`    |
| Vertical asymptote   | warning buzz, 6 pulses at the PWM rate |

- `compileSonification(f, domain).at(x)` / `.frames(n)` — synth parameters.
- `compileHapticTimeline(analysis, { sweepMs })` — events for an automatic
  sweep, quantised to the 20 ms grid and serialised so patterns never
  overlap, plus a flat `schedule` of motor-on intervals.
- `featuresCrossed(analysis, prevX, x)` — features passed during a live
  finger scrub, in the order met.

## Tests

```bash
cd packages/open-tactile-math-sonification && bun test
```

Covered: quadratic parabola, touching root x², sine on [0, 2π], hyperbola
1/(x − 1) + 2, cubic x³ − 3x, x⁴ (no false inflection), 2ˣ − 4, removable
hole (x² − 1)/(x − 1), 1/x², pitch/pan/timbre mapping, haptic patterns,
timeline serialisation, scrub crossing, purity boundary.

## Known limitations (why this is TRL 2/3)

- Natural-domain boundaries are not analysed: `ln x` on [−1, 3] does not
  report the asymptote at 0 and labels the undefined part of the domain
  with the trend of the defined part. The same applies to fractional powers.
- Grid sampling (4,096 cells) can miss two roots closer than one cell, and
  a touching root is found only if an extremum lands on the axis within
  1e-9.
- No horizontal or oblique asymptotes, no piecewise functions, no
  parameterised families (e.g. "for which m …" tasks).
- Pitch range, timbre contrast, pulse counts and gaps are first guesses, not
  validated with blind learners or tyflopedagogues.
- No audio or haptic output at all; latency and synchronisation are the
  hard, unsolved, natively implemented part.
