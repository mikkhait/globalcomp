# Plan 2a — rulings and deferred items (from the execution ledger)

Decisions made during inline execution of plan 2a, each with what it costs if wrong. Final review: grok-4.6, verdict "With fixes"; both Important findings fixed (see Final: lines).

- Setup: Ruling: Michael's "go ahead, build it" taken as approval of D1 (employerSize default established) and D2 (NY = NYC) — cost if wrong: re-run with flipped default, data only.
- Setup: Ruling: BC tax reduction uses $690 for 2026 (gov.bc.ca, Budget 2026) though T4127 Table 8.23 lists S2=575 (pre-budget payroll) — annual liability, not withholding — cost if wrong: ≤$115 for incomes < $44,952 only.
- Pre-flight: T1 (JurisdictionContext/prior) consumed by T5 (NYC uses NYS taxable), T9 (BC uses federal taxable + CPP/EI lines) — ctx.prior must expose taxable: add JurisdictionLines.taxable?: Minor (recorded as ruling in T1).
- Task 1: Ruling: component params validated by each jurisdiction's zod schema at compute (BAD_RULES) and by data:check over every file — loader stays engine-agnostic — cost if wrong: a bad param surfaces at data:check rather than loadDataset.
- Task 1: Ruling: JurisdictionLines.taxable added so later components read earlier taxable income (BC needs federal taxable) — cost if wrong: none.
- Task 3: Ruling: extracted runComponents() from compute (exported) so golden tests run real component chains before locations switch (Task 12) — cost if wrong: none.
- Task 5: Ruling: NY recapture sourced from §601(d-5)/(d-6) statute text (fetched via curl; browser hit Cloudflare); schedules implemented in statutory base+rate form (exact NY rounded bases) instead of applyBrackets — cost if wrong: none.
- Task 5: Ruling: NYAGI = gross (no NY adjustments modelled) — cost if wrong: small for W-2 single filers.
- Task 7: Ruling: WA 2026 L&I employee share 0.1007/h kept but file marked verified:false (official by-fund sheet download blocked/unapproved; 2026 composite 0.2223 verified) — cost if wrong: ~$20/yr shifted between employee and employer, total unchanged.
- Task 7: Ruling: WA 2027 file carries 2026 PFML rate/cap (verified:false) because 2027 L&I rates are published and need their own file — cost if wrong: PFML off by the unpublished 2027 change.
- Task 8: Ruling: federal tax at $100k pinned now from explicit table arithmetic (13,301.60) in addition to Task 11 PDOC — cost if wrong: none (PDOC still cross-checks).
- Task 9: Ruling: BC tax reduction netted into the bc-income-tax line (no negative line) — keeps every line ≥ 0 for the deferred line-amount guard — cost if wrong: the reduction isn't itemised in the breakdown.
- Task 10: Ruling: added the £10,000 auto-enrolment earnings trigger (sourced, same DWP review) — below it no employer pension — cost if wrong: none for any band role.
- Task 10: Ruling: UK = England/Wales/NI rates; Scottish income tax not modelled (noted in data) — cost if wrong: Scottish hires mis-taxed by up to a few %.
- Task 11: Ruling: PDOC run for British Columbia (not Ontario as the plan text says) per D9; monthly period ×12 (PDOC has no annual); only $60k pinned exactly (under all caps), higher incomes reproduced from PDOC's own taxable and the three gaps explained in calculator-checks.md — cost if wrong: none (parameters reproduce PDOC to < $0.40).
- Task 11: Ruling: BC July-2026 PDOC gap (+$176–180) attributed to a mid-year catch-up rate (~6.14%) — INFERRED, not confirmed from T4127-JUL 2026 — cost if wrong: if instead the 2026 BC annual rate differs from 5.60%, BC 2026 tax is off by ~$175/yr; 2027 matches PDOC.
- Task 11: Ruling: HMRC 1257L £3.60 gap accepted; v3 keeps statutory £12,570 allowance — cost if wrong: £3.60/yr.
- Task 11: Ruling update: BC July-2026 6.14% catch-up and $690 annual reduction CONFIRMED from T4127-JUL 2026 text — earlier 'inferred' ruling and the $690-vs-575 ruling are now sourced.
- Task 12: Ruling: migrate-v2.ts no longer wipes all of data/ — it removes only what it generates, so hand-written tax/components survive a re-migrate (verified: re-run left components untouched) — cost if wrong: none.
- Task 12: Ruling: TAX_COMPONENTS map lives in migrate-v2.ts (source of the generated location files) — cost if wrong: none.
- Task 12: Ruling: report uses role=engineer only (tax depends on salary alone) and excludes fixed overhead (identical in v2/v3) — cost if wrong: none.
- Task 12: Ruling: PR base is main (v3/foundation already merged via #6/#7), not v3/foundation as the plan says.
- Task 12: Ruling: an external process ran 'git checkout main' at 10:51:48 (reflog) mid-task; the Task 12 commit landed on local main (4ba9522, never pushed). Cherry-picked to v3/tax-2a-rest as 752f588 and reset local main to origin/main ffb3c72 — cost if wrong: none (reflog keeps 4ba9522).
- Final: fixed NY files stamped verified:true despite 2025 NYC proxy + unverified UI — "New York rules are marked unverified" RED→GREEN, suite 149/149
- Final: fixed CA/NY/TX workers' comp silently absent — "us-ca/us-ny/us-tx lists workers' comp as not modelled" RED→GREEN, suite 149/149
- Final: minor (deferred): usNy recapture row match uses taxable > over, so taxable exactly $80,650 with NYAGI > $107,650 would hit the fallback row; unreachable while NYAGI = gross. Use >= and throw on no match.
- Final: Ruling: declined items (WA L&I employee share, NYC 2025 proxy, UK 2027/28 carry, Scottish rates, no CA 2027 file, CA UI new-employer rate, WA 2027 PFML cap carry, PDOC withholding gaps) stand as previously ruled — documented in data notes/calculator-checks.md — cost if wrong: as in the original rulings.
- Final: Ruling: NY recapture low-taxable branch unreachable while NYAGI = gross — kept for when NY adjustments are modelled — cost if wrong: none today.
- Final: Ruling: CA personal exemption credit phase-out not modelled (flat $158 per plan) — cost if wrong: at most $158/yr at high incomes.
