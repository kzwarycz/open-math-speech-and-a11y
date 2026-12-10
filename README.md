# open-math-speech-and-a11y

Deterministic, offline mathematics speech for Polish, plus an exploratory
specification for eyes-free function-graph sonification.

**Status: M0, TRL 2–3 exploratory prototype.** Not production code. See
[AI-ASSISTANCE.md](./AI-ASSISTANCE.md) for how AI tools were used.

License: [Apache-2.0](./LICENSE).

## Packages

| Package | What it does |
| --- | --- |
| [`packages/accessibility-plus`](./packages/accessibility-plus) | LaTeX (KaTeX subset) → spoken Polish string. Recursive-descent parser; compound fractions, roots, exponents and subscripts get explicit spoken end markers. `stemToPolishSpeech` replaces `$…$` / `$$…$$` spans inside running text. Exposes a `SpeechPort` interface for a host TTS engine. |
| [`packages/open-tactile-math-sonification`](./packages/open-tactile-math-sonification) | AI-generated specification: symbolic expression trees → roots, extrema, inflections, vertical asymptotes, holes, monotonicity → pitch / pan / timbre parameters and 20 ms PWM haptic schedules. Emits data only. |

## Implemented today (M0)

Verified on 2026-12-10 with Bun 1.3.13 and TypeScript 5.9.3:

| | accessibility-plus | open-tactile-math-sonification | Total |
| --- | ---: | ---: | ---: |
| Source lines (`src/`) | 586 | 727 | 1,313 |
| Test lines (`test/`) | 264 | 411 | 675 |
| Tests (`bun test`) | 36 (30 verbalizer + 6 boundary) | 47 (24 analyzer + 20 compiler + 3 boundary) | 83 |
| Runtime dependencies | 0 | 0 | 0 |

- `tsc --noEmit` passes under `strict` and `noUncheckedIndexedAccess`.
- Boundary tests enforce that `src/` imports only its own files (no
  external modules, no `node:*`) and uses no network, timer or random APIs.
- Dev dependencies only: `typescript`, `@types/bun`.

### Observed verbalizer output

Exact current output of `latexToPolishSpeech`:

| Input | Output |
| --- | --- |
| `\sqrt{2}` | pierwiastek z 2 |
| `\frac{3}{4}` | 3 przez 4 |
| `\frac{x}{4}` | x przez 4 |
| `\log_2 8` | logarytm przy podstawie 2 z 8 |
| `\frac{x^2 + 1}{x - 3}` | ułamek, w liczniku x do kwadratu plus 1, w mianowniku x minus 3, koniec ułamka |
| `\int_0^1 x^2 dx` | całka od 0 do 1, x do kwadratu d x |
| `\lim_{x \to \infty} \frac{1}{x}` | granica przy x dążącym do nieskończoności, 1 przez x |
| `x \in \mathbb{R} \setminus \{0\}` | x należy do zbioru liczb rzeczywistych minus zbiór 0, koniec zbioru |
| `\sin^2\alpha + \cos^2\alpha = 1` | sinus kwadrat alfa plus cosinus kwadrat alfa równa się 1 |
| `\frac{1}{\sqrt{x` (malformed) | ułamek, w liczniku 1, w mianowniku pierwiastek z x, koniec ułamka |
| `\frac{1}` (malformed) | 1 przez |

### Known limitations

Verbalizer:

- Polish only; output is a flat string, not a language-neutral
  intermediate representation.
- No morphological agreement: numbers stay as digits for the TTS engine,
  so `\frac{3}{4}` reads "3 przez 4", not "trzy czwarte".
- Malformed input never throws: unclosed groups are closed silently at end
  of input and no diagnostic is reported (see the last two rows above).
- Set-literal phrasing is ambiguous ("minus zbiór 0").
- No golden conformance corpus checked against CKE examination conventions.

Sonification:

- No natural-domain handling: `ln x` on [−1, 3] does not report the
  asymptote at 0; fractional powers likewise.
- No horizontal or oblique asymptotes, no piecewise functions, no
  parameterised families.
- Grid sampling (4,096 cells) can miss two roots closer than one cell.
- No native audio or haptic output drivers; no latency or synchronisation
  work. Mappings not tested with blind or low-vision learners.

## Planned milestones (funded work)

Not implemented. Listed so the boundary between today and planned work is
explicit.

1. Language-neutral intermediate representation between the LaTeX parser
   and per-language verbalizers.
2. Full Polish morphological rules and a golden CKE conformance corpus.
3. Upstream Polish (`pl`) locale for Speech Rule Engine / MathJax 4.2,
   reviving the CrowdIn translation and grammar rules.
4. Conformance test contributions to MathCAT's existing `pl` rules
   (DAISY / FIRR).
5. English and German verbalizers on the shared IR.
6. Android and iOS haptic and audio adapters for the sonification output.

## Development

```bash
bun install
bun test           # all packages
bunx tsc --noEmit  # typecheck
```

CI runs the same two commands (`.github/workflows/ci.yml`).
