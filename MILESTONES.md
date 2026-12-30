# Milestones

**Status: M1-M5 are planned and unstarted. They are NOT delivered.** Only
M0 exists in this repository today. See `README.md` for the implemented M0
scope and `AI-ASSISTANCE.md` for the provenance disclosure.

All milestones use the same baseline acceptance commands:

```bash
bun test
bunx tsc --noEmit
```

## Planned milestones

| Milestone | Status | Deliverables | Acceptance commands | Notes |
|---|---|---|---|---|
| **M1** | Planned, unstarted | Language-neutral intermediate representation between the LaTeX parser and per-language verbalizers. | Baseline commands plus new M1 IR tests under `bun test`. | No IR exists in M0; the verbalizer currently emits a flat Polish string. |
| **M2** | Planned, unstarted | Full Polish morphological rules and a golden CKE conformance corpus. | Baseline commands plus new M2 tests under `bun test`. | M0 has no morphological agreement and no CKE conformance corpus. |
| **M3** | Planned, unstarted | Upstream Polish (`pl`) locale for Speech Rule Engine, plus conformance test contributions aligned with the CKE corpus. | Baseline commands plus new M3 tests under `bun test`; upstream contributions are reviewed in the relevant upstream repositories. | Verified status at the 2026-12-22 audit: Speech Rule Engine has no `pl` locale on `master` (nor on the `l10n_crowdin` / `l10n_scand` branches checked; `l10n_crowdin` was last committed 2021-11-10). MathCAT already has active Polish (`pl`) rules maintained via DAISY/FIRR (Polish speech PR #1272 and braille PR #764 closed 2026-12-16), so open-math does not claim to duplicate them. It targets a mobile/offline verbalizer, upstream Speech Rule Engine `pl` work, and a CKE test corpus. |
| **M4** | Planned, unstarted | English and German verbalizers on the shared IR. | Baseline commands plus new M4 tests under `bun test`. | M0 provides Polish only. |
| **M5** | Planned, unstarted | Android and iOS haptic and audio adapters for the sonification output. | Baseline commands plus new M5 tests under `bun test`. | M0 emits data only; it plays no sound and drives no vibration motor. |

## Already implemented (M0)

M0 contains the exploratory LaTeX-to-Polish verbalizer
(`packages/accessibility-plus`) and the eyes-free graph sonification
specification (`packages/open-tactile-math-sonification`), their tests and
boundary guards. All `.ts` files carry Apache-2.0 SPDX headers.
