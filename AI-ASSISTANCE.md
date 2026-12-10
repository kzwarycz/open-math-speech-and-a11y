# AI assistance disclosure

This repository is an M0 exploratory prototype. AI coding assistants were
used while writing it. This file records what is known, so reviewers can
weigh the code accordingly.

## packages/open-tactile-math-sonification

AI-generated. Written by an AI coding assistant (Claude, Anthropic) on
2026-11-15 under the copyright holder's direction, solely to check that the
algorithms are feasible (TRL 2/3). It is a specification to test against,
not a codebase to extend:

- no mapping (pitch range, timbre contrast, pulse counts, buzz length) has
  been tested with blind or low-vision learners;
- tolerances, sampling density and domain-boundary edge cases have not been
  engineered or validated;
- it emits parameters and schedules only; it plays no sound and drives no
  vibration motor.

Funded production work is to be designed and written from scratch by a
human developer, not derived from this code.

## packages/accessibility-plus (LaTeX-to-Polish verbalizer)

Developed in an AI-assisted exploratory workflow under the author's
supervision. The commit history does not record a per-file split between
human-written and AI-generated code, so the whole package should be treated
as AI-assisted prototype code.

## Summary

Both M0 prototypes in this repository (the verbalizer and the
sonification specification) were developed in an AI-assisted exploratory
workflow under the author's supervision.

## Planned production work

The planned production rewrite, including the language-neutral
intermediate representation, the Polish morphological rules, and the
upstream Speech Rule Engine / MathJax 4.2 contributions, will be written by
hand. In that work AI tools are restricted to read-only review and testing
support; they will not generate the production code.

## Extraction

This standalone repository was extracted from a private application
repository with AI assistance (2026-12-10): React/React Native UI, host
adapters and app-specific modules were removed, and the build was moved to
Bun. No algorithmic code was changed during extraction.
