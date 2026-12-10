# Slovakia — sourced parameters (2026-12-08)

Draft research by a sub-agent; Builder then re-read the statutes themselves (Slov-Lex consolidated texts effective 2026-01-01 and 2027-01-01 were downloaded and compared) and the Sociálna poisťovňa rates table.

## Scenario modelled
Resident employee, indefinite contract, single, no children, annual liability. Pay is spread evenly over the year, so the monthly social assessment-base ceiling becomes 12 × the monthly ceiling.

## Verified (statute text read by Builder)
| Item | Value | Source |
|---|---|---|
| Base for tax | pay minus the insurance the employee pays (social + health) | zákon 595/2003 §5(8) |
| Non-taxable part | 21.0 × living minimum (ŽM) up to 91.8 × ŽM; above, 51.6 × ŽM minus a third of the base, never below zero | §11(2), Slov-Lex text effective 2026-01-01; identical in the 2027-01-01 text |
| Bands | 19 % to 154.8 × ŽM, 25 % to 212.4 ×, 30 % to 264 ×, 35 % above | §15, identical in both texts |
| Rounding | two decimals, half up; contributions rounded down to the cent | §47; zákon 580/2004 §13(17), §16(1); SP table note |
| ŽM valid on 1 Jan | 2026 = 284.13 (SP notice, from 2025-07-01); 2027 = 295.22 (Opatrenie MPSVR 155/2026 Z. z., from 2026-07-01) | SP; Slov-Lex https://www.slov-lex.sk/ezbierky/pravne-predpisy/SK/ZZ/2026/155/20260701 |
| Employee social | sickness 1.4, old-age 4, disability 3, unemployment 1 % | zákon 461/2003 §130–136; SP table (re-read) |
| Employer social | 1.4, 14, 3, unemployment 0.5 + support financing 0.5, guarantee 0.25, reserve fund 4.75 % (capped); accident 0.8 % (no ceiling) | §130–137; SP table (re-read) — rates identical in the 2027-01-01 consolidated text |
| Monthly ceiling | 2026: 16,764; 2027: 17,820 | SP table; SP notice 2026-07-30 (= 11 × 1,620) |
| Health | employee 5 % (§12(1)(a)); employer 11 % (§38ezk, valid 2026-01-01 to 2027-12-31); no ceiling | zákon 580/2004, Slov-Lex text |

## 2027
Every 2027 parameter is statute text (identical multiples and rates in the 2027-01-01 consolidated versions) times an official 2027 number (ŽM 295.22, ceiling 17,820). The Financial Directorate had not yet published the euro thresholds (45,700.06 / 62,704.73 / 77,938.08; non-taxable 6,199.62) on 2026-12-08 — they are the statute multiples × 295.22. The 2027 file is therefore `verified: true` with that explanation in its notes; re-check when the FS publishes its figures. **The health rates are only guaranteed to 2027-12-31** (the permanent text says employee 5 %, employer 10 %), so a 2028 file must be re-checked.

## Calculator cross-check
None. The Financial Directorate's "výpočet preddavkov pre FO" is for self-employed advances (the page says it is informative only); Sociálna poisťovňa's calculators cover self-employed and voluntarily insured persons only. `tests/golden/sk.test.ts` pins statute arithmetic produced by an independent Decimal model (incl. the 91.8 × ŽM kink, band edges, and the ceiling).

## Assumptions / open points (reversible in data)
1. Pay is spread evenly over the year. A bonus paid in one month can push that month over the ceiling and raise the annual social cost slightly; the model does not simulate months.
2. Employer unemployment is 1.0 % (0.5 % + 0.5 % support financing, as an employer paying the financing).
3. Not modelled: health deduction item (zero from €6,840 a year), second pillar (allocation inside the 18 % old-age total, no extra cost), child tax bonus.
4. The 2026 sickness-pay contribution change (secondary sources only) is irrelevant for a full-salary year.
