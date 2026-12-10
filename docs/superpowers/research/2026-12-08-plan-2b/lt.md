# Lithuania — sourced parameters and calculator cross-check (2026-12-08)

Draft research by a sub-agent; every number below was re-read by Builder from the page named, or is marked unverified.

## Scenario modelled
Resident employee, indefinite contract, single, no children, no pillar II enrolment (voluntary from 2026), accident group I, annual liability; bonus is ordinary annual income.

## Verified
| Item | Value | Source |
|---|---|---|
| GPM bands | 20 % to 36 VDU, 25 % to 60 VDU, 32 % above; VDU 2026 = 2,312.15 → 83,237.40 / 138,729 | VMI https://www.vmi.lt/evmi/tarifai-6-str.-1 and VMI commentary; law XV-632 art. 4 |
| Annual non-taxable amount (MNPD) | 8,964 up to 12 × MMA (13,836); then 8,964 − 0.49 × (income − 13,836); zero from 32,129.88. Tax = band tax − 20 % × MNPD | GPMĮ art. 20(1); VMI https://www.vmi.lt/evmi/pajam%C5%B3-deklaravimas1; mechanics confirmed by the calculator |
| Employee | VSD 12.52 % (8.72 + 1.99 + 1.81), PSD 6.98 % | Sodra rates page https://sodra.lt/imoku-tarifai/imoku-tarifai-taikomi-uz-samdomus-darbuotojus (re-read) |
| Employer, indefinite | 1.77 % = unemployment 1.31 + accident group I 0.14 + Guarantee Fund 0.16 + LTDF 0.16 | same Sodra page (re-read) |
| 60-VDU ceiling | applies to VSD and the employer's social-insurance contributions | Sodra 2026 notice https://sodra.lt/wp-content/uploads/2025/12/Aktuali-informacija-draudejams-2026-metais.pdf |
| MMA 2027 | 1,245 | VMI notice (official); Ministry of Social Security |

## Calculator cross-check
VMI annual GPM calculator (https://www.vmi.lt/TPP/GPMSkaiciuokle/, tax period 2026, Darbo užmokesčio pajamos), run by Builder 2026-12-08 at 15 incomes from €10,000 to €200,000; all match to the cent and are pinned in `tests/golden/lt.test.ts` (incl. 32,129 vs 32,130 at the MNPD zero point, and 83,237 / 138,729 at the band edges). The calculator covers 2026 only; there is no official 2027 calculator.

## 2027 — unverified
The 2027 VDU (2,522.15) is only in the draft 2027 Sodra budget law; the Seimas was to vote on 2026-12-10. Bands (90,797.40 / 151,329) and the ceiling are derived from it. MMA 1,245 is official. Rates in the draft are unchanged; PSD, Guarantee Fund and LTDF 2027 are not in the draft and are carried. The 2027 file is `verified: false` and its source name says unverified. **Replace it after the Seimas vote.**

## Open points
1. Guarantee Fund: the consolidated fund law (XII-2604 art. 4(3)) still reads 0.2 %; Sodra and the Ministry publish 0.16 %. 0.16 % used; needs a legal check before any number is quoted as final.
2. Guarantee Fund and LTDF modelled on the whole wage (Sodra states no cap on their base); employer unemployment and accident stop at the ceiling. At €150,000 the difference is about €18.
3. Pillar II (3 % employee), accident groups II–IV and fixed-term contracts are not modelled.
4. Solidarity contribution: none found in official sources.
