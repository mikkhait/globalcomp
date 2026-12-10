# Ukraine — sourced parameters (2026-12-08)

Draft research by a sub-agent; Builder re-read, from the zakon.rada.gov.ua texts, PIT 18 % (Tax Code art. 167.1), employer ESV 22 % and "employee pays none" (Law 2464-VI art. 8(5), 8(2)), minimum wage 8,647 (Budget Law 4695-IX art. 8) and the 20 × minimum-wage ESV cap from 1 Jan 2026 (art. 32).

## Not verified by me
- **Military levy 5 %**: taken from the State Tax Service notice (svp.tax.gov.ua/media-ark/news-ark/1006912.html, text re-read); the Tax Code's Section XX (p. 16-1) is beyond what we could fetch, so the rate is not read from the Code itself.
- No separate occupational-risk employer rate found on an official page.

## 2027: no file
The 2027 State Budget Law (bill 16000) is not law (plenary vote reported for 2026-12-10). Draft minimum wage 9,546 and ESV cap 190,920 are not used. 2026 carries `expectedNextFrom: 2027-01-01` → stale notice. **Re-check after the vote and add a 2027 file.**

## Calculator cross-check
None exists. Goldens are statute arithmetic.

## Assumptions / open points
1. PSP (social tax benefit) not modelled: applies only to months under ~4,660.
2. Pay spread evenly: ESV computed on the monthly pay, rounded to the kopiyka, ×12.
3. Whether the PSP reduces the military-levy base is unresolved in the sources; irrelevant here since PSP is not modelled.
4. Diia.City (optional: 5 % PIT, minimum ESV) not modelled — default would change the answer for IT employers; Michael may want it as a toggle (separate scope).
