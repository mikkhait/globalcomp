# Germany — sourced parameters and calculator cross-check (2026-12-08)

Researched and verified by Builder against official pages (each value re-read from the source named, not carried from a summary).

## Scenario modelled
Single employee, tax class I, no children, no church tax, statutory health insurance at the BMG average additional rate, not Saxony, full year, bonus taxed as ordinary annual pay (design D-bonus). Result = the Lohnsteuer the BMF Programmablaufplan (PAP) 2026 produces for a whole year, plus Solidaritätszuschlag.

## Sources
| Item | Value | Source |
|---|---|---|
| Income-tax tariff 2026 | Grundfreibetrag 12,348; (914.51·y+1400)·y; (173.10·z+2397)·z+1034.87; 0.42·x−11135.63; 0.45·x−19470.38 | § 32a Abs. 1 EStG, https://www.gesetze-im-internet.de/estg/__32a.html (and PAP XML `UPTAB26`) |
| Arbeitnehmer-Pauschbetrag / Sonderausgaben-Pauschbetrag | 1,230 / 36 | PAP 2026 XML `MZTABFB` https://www.bmf-steuerrechner.de/jakarta.faces.resource/daten/xmls/Lohnsteuer2026.xml.xhtml |
| Vorsorgepauschale rules | RV 9.3 % to 101,400; KV 7.0 % + ½ Zusatzbeitrag to 69,750; PV 1.8 % (+0.6 % childless); AV 1.3 % minimum rule capped 1,900 | PAP 2026 XML `MPARA`, `UPEVP`, `MVSPKVPV`, `MVSPHB` |
| Solidaritätszuschlag | 5.5 %, at most 11.9 % of the excess over the exemption; exemption 20,350 (class I) | § 4 SolzG https://www.gesetze-im-internet.de/solzg_1995/__4.html; PAP `MSOLZ`; § 3 Abs. 3 SolzG |
| Ceilings 2026 | RV/AV 101,400 a year; KV/PV 69,750 a year | SVBezGrV 2026 https://www.gesetze-im-internet.de/svbezgrv_2026/BJNR1160A0025.html; BMG https://www.bundesgesundheitsministerium.de/beitraege/seite |
| Health insurance | general 14.6 %, shared equally; average Zusatzbeitrag 2.9 %, shared equally | BMG page above; BAnz AT 10.11.2025 B7 |
| Insolvenzgeldumlage | 0.15 %, employer only | statutory rate; TK Firmenkunden page (corroboration only) |

## Calculator cross-check (BMF Lohn- und Einkommensteuerrechner, Lohnsteuer 2026)
URL https://www.bmf-steuerrechner.de/bl/bl2026/eingabeformbl2026.xhtml, run 2026-12-08: Jahr, Steuerklasse 1, 0 Kinderfreibeträge, keine Kirchensteuer, gesetzliche RV/AloV/KV, Zusatzbeitragssatz 2,90 %, Pflegeversicherung „mit Zuschlag". 19 salaries from €16,000 to €300,000 are pinned in `tests/golden/de.test.ts`; all match to the cent (Lohnsteuer is whole euros). The tariff is additionally swept at every whole-euro taxable income against the statute formulas written out independently.

## 2027
- Sozialversicherungs-Rechengrößenverordnung 2027 passed the Bundesrat 2026-11-20: RV ceiling 8,850 €/month, KV/PV 6,375 €/month (Deutsche Rentenversicherung press release https://www.deutsche-rentenversicherung.de/DRV/DE/Ueber-uns-und-Presse/Presse/Meldungen/2026/261120-sv-rechengroessen-vo-2027). Average Zusatzbeitrag 2027 stays 2.9 % (BMG press release 2026-10-30).
- The 2027 income-tax tariff (Grundfreibetrag 12,564), Arbeitnehmer-Pauschbetrag 1,430 and the 2027 PAP exist only as a bill / draft: BMF letter of 2026-12-04 tells employers to keep the 2026 PAP until the final 2027 PAP is published. **No 2027 file is written** (a value not yet law is not data); 2027 scenarios use 2026 rules and the result is flagged stale via `expectedNextFrom: 2027-01-01`. A 2027 file follows when the Einkommensteuerreformgesetz 2027 and the final PAP 2027 are published.

## Assumptions (product-level; recorded, reversible in data)
1. Childless care surcharge (0.6 %) applies — consistent with "no dependants".
2. Health insurance at the BMG average additional rate (2.9 %); individual funds range roughly 2.2–4.5 %.
3. No church tax; shown as not modelled.
4. Not modelled (employer-specific, no single published rate): Berufsgenossenschaft accident insurance, U1/U2 levies.
5. Lohnsteuer (withholding algorithm over a full year) rather than the final assessed Einkommensteuer; the two differ slightly (actual vs. pauschal provision costs) — the BMF calculator says as much.
