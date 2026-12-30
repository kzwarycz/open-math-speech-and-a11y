# AI assistance disclosure

This repository is an M0 exploratory prototype. This file records how AI
tools were used so reviewers can weigh the code accordingly.

## M0 provenance (including this pre-grant hygiene pass)

Both M0 packages were developed with AI coding assistants (Claude, Anthropic)
under Kamil Zwarycz's direction and review. The commit history does not
record a per-file split between human-written and AI-generated code, so the
whole M0 repository should be treated as AI-generated / AI-assisted prototype
code.

- **`packages/accessibility-plus` (LaTeX-to-Polish parser and verbalizer):**
  developed in an AI-assisted exploratory workflow under the author's
  supervision; no per-file human/AI split is recorded.
- **`packages/open-tactile-math-sonification`:** AI-generated exploratory
  specification written with an AI coding assistant on 2026-11-15 under the
  copyright holder's direction, solely to check that the algorithms are
  feasible (TRL 2/3). It is a specification to test against, not a codebase
  to extend:
  - no mapping (pitch range, timbre contrast, pulse counts, buzz length) has
    been tested with blind or low-vision learners;
  - tolerances, sampling density and domain-boundary edge cases have not been
    engineered or validated;
  - it emits parameters and schedules only; it plays no sound and drives no
    vibration motor.
- **Initial extraction commit `f77dbc7` (2026-12-10):** AI-assisted
  extraction from a private application repository; React/React Native UI,
  host adapters and app-specific modules were removed, and the build was
  moved to Bun. No algorithmic code was changed during extraction.
- **Pre-grant M0 hygiene pass:** this pass (SPDX headers, timer boundary
  test, README, `AI-ASSISTANCE.md` and `MILESTONES.md` updates) was also
  produced with AI coding assistance under Kamil Zwarycz's review.

No clean-room or fully human-authored claim is made for M0.

## Funded production work (planned)

Funded production work is to be designed and written from scratch by a human
developer, not derived from this M0 prototype code. All NLnet-funded M1-M5
work will be human-authored with zero GenAI code, test or documentation
generation. AI tools will not be used to generate code, tests, documentation,
schemas or milestone deliverables for that work; any use is limited to
read-only review by the author and will be disclosed.
