# Official-calculator cross-checks (Plan 2a, Task 11)

## Canada — CRA PDOC, British Columbia (run by Gena via browser, 2026-12-06)
PDOC <https://apps.cra-arc.gc.ca/ebci/rhpd/beta/entry> (version 2026-12-03; "January 1st, 2027 edition now available").
Salary, BC, **monthly** (PDOC has no annual period), TD1 defaults (federal = max BPA, BC 13,216), no YTD.
PDOC figures are withholding for one pay period; ×12 is shown.

| Pay date | Annual salary | Federal tax ×12 | BC tax ×12 | CPP /mo | EI /mo | Taxable /mo |
|---|---|---|---|---|---|---|
| 2027-01-01 | 60,000 | 5,228.76 | 2,573.04 | 270.73 | 82.00 | 4,952.92 |
| 2027-01-01 | 100,000 | 13,171.20 | 5,567.88 | 462.40 | 136.67 | 8,252.91 |
| 2027-01-01 | 200,000 | 38,110.20 | 18,939.12 | 941.56 | 273.33 | 16,502.92 |
| 2026-07-01 | 60,000 | 5,338.32 | 2,747.28 | 280.15 | 81.50 | 4,952.92 |
| 2026-07-01 | 100,000 | 13,334.76 | 5,743.20 | 478.48 | 135.83 | 8,252.91 |
| 2026-07-01 | 200,000 | 38,581.80 | 19,114.44 | 974.31 | 271.67 | 16,502.92 |

### Reproduction with v3 parameters, using PDOC's own taxable (taxable/period × 12)

| Case | Federal: PDOC − v3 params | BC: PDOC − v3 params |
|---|---|---|
| 2027 60k | −0.00 | −0.35 |
| 2027 100k | −0.10 | −0.36 |
| 2027 200k | −34.58 | +0.04 |
| 2026 60k | +0.02 | +179.89 |
| 2026 100k | −0.03 | +175.21 |
| 2026 200k | −49.26 | +175.60 |

Every v3 parameter (brackets, BPA, CEA, CPP base share, EI, BC brackets, BC BPA, BC reduction) reproduces PDOC to
< $0.40 except three **principled** differences:

1. **Federal at $200k (−34.58 / −49.26):** PDOC uses the TD1 claim as entered (default 16,879 / 16,452) and does not
   apply the high-income BPA reduction; annual liability does. Expected gap = 14% × BPA reduction
   (2027: 0.14 × 250.18 = 35.03; 2026: 0.14 × 349.6 = 48.94) — matches to < $0.45. v3 (annual liability) stands.
2. **BC, July 2026 payroll (+175 to +180):** mid-year catch-up, **confirmed** by CRA T4127-JUL 2026 (123rd ed.)
   <https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/t4127-payroll-deductions-formulas/t4127-jul/t4127-jul-payroll-deductions-formulas.html>:
   "For 2026 and subsequent years, the lowest personal tax rate is increased from 5.06% to 5.60% … a prorated lowest
   personal income tax rate of 6.14% will apply for the remaining six months commencing with the first payroll in July",
   and the BC tax reduction "$575 effective January 1, 2026 … a prorated basic reduction amount of $805 will apply for the
   remaining six months" (i.e. $690 for the year — confirms the $690 ruling). Recomputing at 6.14% gives 2,747.60 vs
   PDOC 2,747.28 at $60k. v3's annual 5.60% / $690 is the correct annual liability.
3. **CPP2 / enhanced-CPP timing (> YMPE):** PDOC annualises one month's contributions, so it deducts no CPP2 in a single
   period and annualises the first-additional CPP uncapped. v3 computes the full-year amounts (capped), so v3's annual
   taxable is lower at $100k/$200k — that is the annual-liability figure and is correct.

Pinned as goldens (exact comparison possible because $60,000 is under every cap): `tests/golden/ca-bc.test.ts`
"PDOC cross-check" — 2027 federal 5,228.76 and BC 2,573.04; 2026 federal 5,338.32 (±1).

## UK — HMRC "Estimate your take-home pay" (run by Gena via browser, 2026-12-06)
<https://www.tax.service.gov.uk/estimate-paye-take-home-pay> — "Your estimated take-home pay for 2026/27", yearly,
not over State Pension age, no tax code (HMRC assumes 1257L), England.

| Gross | PA | Tax 20% | Tax 40% | Tax 45% | NI | Take-home | v3 tax | v3 NI |
|---|---|---|---|---|---|---|---|---|
| £80,000 | 12,570 | 7,540 | 11,888.40 | — | 3,610.60 | 56,961 | 19,432.00 | 3,610.60 |
| £110,000 | 7,570 | 7,540 | 25,888.40 | — | 4,210.60 | 72,361 | 33,432.00 | 4,210.60 |
| £150,000 | 0 | 7,540 | 34,976 | 11,187 | 5,010.60 | 91,286.40 | 53,703.00 | 5,010.60 |

NI matches exactly in all three. Income tax matches exactly at £150,000. At £80,000/£110,000 HMRC is **£3.60 lower**:
PAYE code 1257L gives £12,579 of tax-free pay (code × 10 + 9), i.e. £9 more than the statutory £12,570 allowance;
£9 × 40% = £3.60. v3 uses the statutory allowance (annual liability) — principled, documented, pinned in
`tests/golden/uk.test.ts` "HMRC estimator cross-check".
