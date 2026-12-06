# British Columbia — sourced parameters (fetched by Gena, 2026-12-06)

Michael, 2026-12-06: "when it comes to Canada, we only care about British Columbia." Location `ca-bc` replaces `ca-on`.

## Personal income tax (same for 2026 and 2027 — Budget 2026 paused indexation for 2027–2030)

Source: CRA T4127-JAN 2027 (124th ed.), Table 8.1 (2027) and Table 8.22 (2026), BC rows — read in full via browser
<https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/t4127-payroll-deductions-formulas/t4127-jan/t4127-jan-payroll-deductions-formulas-computer-programs.html>;
cross-checked against gov.bc.ca <https://www2.gov.bc.ca/gov/content/taxes/income-taxes/personal/tax-rates> (2026 table, identical).

| Taxable income | Rate |
|---|---|
| 0 – 50,363 | 5.60% |
| 50,363 – 100,728 | 7.70% |
| 100,728 – 115,648 | 10.50% |
| 115,648 – 140,430 | 12.29% |
| 140,430 – 190,405 | 14.70% |
| 190,405 – 265,545 | 16.80% |
| over 265,545 | 20.50% |

T4127 verbatim: "On February 17, 2026, the Government of British Columbia announced that for 2027 to 2030 taxation years, indexation for personal income tax brackets, and NRTCs is temporarily paused at their 2026 levels".

- BC basic personal amount: **13,216** (2026 and 2027). T4127 Table 8.2/8.23; gov.bc.ca basic credits page "Basic personal amount | $13,216".
- Credits at the lowest BC rate (5.60%): BPA + CPP **base** contribution + EI premium (T4127 K1P, K2P).
- BC tax reduction (factor S), 2026 and 2027: **$690**, reduced by **3.56%** of net income over **$25,570**, zero at **$44,952**; limited to basic BC tax. gov.bc.ca credits/basic: "Budget 2026 increased the annual B.C. tax reduction credit from $575 to $690 for the 2026 to 2030 tax years." T4127-JAN 2027 BC factor S formula uses $690 / $25,570 / 3.56% / $44,952.
  - Note: T4127 Table 8.23 (2026) lists S2 = 575 — the pre-Budget payroll value. Annual liability uses $690 per gov.bc.ca. Recorded as a ruling.
- No BC health premium (MSP premiums ended 2020) — nothing to model.

## Employer health tax (EHT) — <https://www2.gov.bc.ca/gov/content/taxes/employer-health-tax/employer-health-tax-overview>
"Of $1,000,000 (exemption amount) or less do not pay employer health tax · Between $1,000,000.01 and $1,500,000 … 5.85% x (B.C. remuneration - $1,000,000) · Greater than $1,500,000 pay the tax on their total B.C. remuneration as calculated: 1.95% x total B.C. remuneration".
→ `established` (payroll > $1.5M): **1.95%** of the employee's pay. `small`: 0. The $1M–$1.5M notch is not per-employee and is not modelled.

## WorkSafeBC — 2027 Classification and Rate List (PDF, effective Jan 1 2027)
<https://www.worksafebc.com/resources/law-policy/classification-and-rate-lists/2027-classification-and-rate-list?lang=en&direct>
- CU **763007** "Computer Software Consulting, Programming, Design, or Production": Final 2026 base rate **0.15**, Final 2027 base rate **0.15** (% of assessable payroll).
- "For 2027, the maximum assessable payroll per worker is **$130,800**."
- 2026 maximum assessable payroll: **not sourced** (2026 list PDF needs OCR). → 2026 WorkSafeBC is `notModelled`; 2027 is modelled.
