# Poland — sourced parameters (2026-12-08)

Draft research by a sub-agent; every number below was then re-read by Builder from the official page named, or is marked unverified.

## Scenario modelled
Employee on an indefinite contract (umowa o pracę), single, no children, standard cost of revenue (KUP) for work in the town of residence, no PPK, annual liability, bonus taxed as ordinary annual pay.

## Verified (re-read by Builder)
| Item | Value | Source |
|---|---|---|
| PIT scale 2026 | 12 % minus kwota zmniejszająca 3,600 up to 120,000; 10,800 + 32 % of the excess | podatki.gov.pl https://www.podatki.gov.pl/podatki-firmowe/pit/informacje-podstawowe/co-jest-opodatkowane/rozliczenie-dochodow-opodatkowanych-skala-podatkowa (art. 27 ust. 1) |
| Solidarity levy | 4 % of income over 1,000,000 after the social contributions of art. 26 ust. 1 pkt 2 (art. 30h ust. 1–2); filed by 30 April | ISAP/OpenLEX text of Dz.U. 2026 poz. 592 |
| Rounding | tax base and tax to whole PLN, 50 grosze up (art. 63 § 1 Ordynacja podatkowa) | Ordynacja podatkowa, t.j. Dz.U. 2026 poz. 622 |
| 30x ceiling | 2026: 282,600 (average wage 9,420) — Monitor Polski 2025 poz. 1206; 2027: 300,990 (10,033) — Monitor Polski 2026 poz. 1098 | https://dziennikustaw.gov.pl/M2025000120601.pdf, https://dziennikustaw.gov.pl/M2026000109801.pdf |
| Accident insurance | 1.67 % up to 9 insured; from 10 insured the group rate (section J "Informacja i komunikacja" 0.67 %) unless ZUS sets an individual rate | ZUS guide stan 1.1.2026 https://www.zus.pl/documents/10182/167567/poradnik_wypadkowe.pdf |
| Labour Fund | 1.00 % (no ceiling) | https://www.zus.pl/pracujacy/fundusze-pozaubezpieczeniowe/fp |
| Employee/employer rates | pension 9.76 % each; disability 1.5 % employee / 6.5 % employer; sickness 2.45 % employee; health 9 % of gross minus employee social, not deductible | ZUS guide https://www.zus.pl/documents/10182/167567/Zasady%2Bustalania%2Bpws%2Bpracownik%C3%B3w.pdf; ZUS health base page |
| Solidarity Fund 1.45 %, FGŚP 0.10 % | no ceiling | ZUS pages (as quoted in the research draft); statutory, unchanged since 2020 |

## 2027
- Ceiling 300,990: official (above). **Scale unchanged**: the Sejm's 2027 amendment (130,000 / 24 % band / levy 5 %) was vetoed by the President (Sejm print 3418) and is not law.
- 2027 Labour/Solidarity/FGŚP rates are only in the 2027 budget bill (passed by the Sejm, not confirmed enacted); the 2027 accident table (from 1 April 2027) is not published. These are carried from 2026 in a **`verified: false`** 2027 file.

## Calculator cross-check
The Ministry of Finance wage calculator (https://niskiepodatki-kalkulator.mf.gov.pl/, announced on gov.pl 2022-07-27) did not respond from our network on 2026-12-08 (HTTP timeout) and podatki.gov.pl lists no other wage calculator; ZUS offers none for pay. **There is no official-calculator golden for Poland yet.** `tests/golden/pl.test.ts` pins hand arithmetic from the statute; re-run against the MF calculator when reachable.

## Assumptions (product-level; reversible in data)
1. KUP 250 PLN/month (work in the town of residence), not 300.
2. Employer accident rate: `established` = 0.67 % (IT group, ≥10 insured), `small` = 1.67 % (≤9 insured) — mapped onto the existing employer-size input. (Here "small" costs more, unlike BC/UK where small-employer exemptions reduce cost.)
3. PPK (employer 1.5 %, opt-out) is not modelled and shown as such.
4. Annual liability with PIT rounded once per year, not monthly advances.
