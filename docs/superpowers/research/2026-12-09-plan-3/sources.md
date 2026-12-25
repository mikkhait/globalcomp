# Plan 3: licence and terms of candidate band sources

Checked 2026-12-09/10 for t_f911ad45. "Confirmed" means the terms page was read in this session and the quoted conditions are the ones recorded here. "Not confirmed" means the terms could not be read (page blocked or missing) or were not looked at; **no data from a source in that state goes into the repo.**

| Source | Covers | Status | Conditions to honour |
|---|---|---|---|
| BLS OEWS via the BLS Public Data API v1 | us-ca, us-ny, us-tx, us-wa | **Confirmed** — https://www.bls.gov/developers/termsOfService.htm (Last Modified 2023-08-30) | Cite the date retrieved; state "BLS.gov cannot vouch for the data or analyses derived from these data after the data have been retrieved from BLS.gov"; do not modify content and still cite it as BLS (a derived band must say "derived from", never "BLS says"); no BLS logo; bls.gov web pages refuse automated clients, so use the API only. Every extract carries the notice. |
| UK ONS (ASHE), Table 14 | uk | **Confirmed** — dataset page read 2026-12-22 (https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/earningsandworkinghours/datasets/occupation4digitsoc2010ashetable14, 2026 provisional edition released 2026-10-22; every ONS page states "All content is available under the Open Government Licence v3.0", https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). The zip downloads from ons.gov.uk with a plain HTTP client; no block, no login. | Attribution: "Contains public sector information licensed under the Open Government Licence v3.0", link to the licence; no implied endorsement (every extract and band carries it). ONS suppresses estimates with CV > 20% ("x"); the build never fills a suppressed point in. |
| Statistics Canada (LFS wage tables) | ca-bc | Licence confirmed (Statistics Canada Open Licence, https://www.statcan.gc.ca/en/terms-conditions/open-licence). Datasets located and read 2026-12-25: they do **not** supply an occupation-level wage distribution for BC (see the Canada section below). | Notice "Adapted from Statistics Canada, <product>, <reference date>. This does not constitute an endorsement by Statistics Canada of this product."; no logos; do not misrepresent. |
| ESDC Job Bank wages (open.canada.ca) | ca-bc | **Confirmed** — dataset "Wages" (adad580f-76b0-4502-bd05-20c125de9116) on open.canada.ca, licence "Open Government Licence - Canada" (ca-ogl-lgo), read 2026-12-25 through the CKAN `package_show` API; the 2026 edition's resource is d40ef986-af07-4682-8f7f-43f019a6e588. The Employment Outlooks dataset (b0e112e9-cf53-4e79-8838-23cd98debe5b) carries the same licence. | Attribution notice on every extract and band: "Contains information licensed under the Open Government Licence – Canada"; no endorsement implied; the estimates derive from the Statistics Canada Labour Force Survey, so the StatCan notice travels with them. The jobbank.gc.ca website itself is not used as a source. |
| Destatis (Germany) | de | Licence confirmed (Datenlizenz Deutschland – Namensnennung 2.0, https://www.govdata.de/dl-de/by-2-0) | Provider name, "dl-de/by-2-0" with link, dataset URI; changes must be flagged as changed data. |
| Eurostat | de, es, lt, sk (and others) | **Not confirmed** (the copyright page returned 404 this session). Eurostat's reuse policy is believed to be CC BY 4.0 — verify before use. | — |
| INE (Spain), GUS (Poland), Lithuanian and Slovak statistics offices, Derzhstat (Ukraine) | es, pl, lt, sk, ua | **Not confirmed** — not read | — |
| Levels.fyi | all | **Not confirmed** — terms page returned 403 to automated fetch. Treat as **not usable** (commercial compilation; no stated public-data licence) until permission or an open licence is found. | — |
| justjoin.it, nofluffjobs | pl | **Not confirmed** — terms page not retrievable. Scraping postings is not assumed to be allowed. | — |
| DOU.ua salary survey, Djinni public stats | ua | **Not confirmed** — survey is published (winter 2026 wave opened 2026-11-30) but reuse terms not read | — |
| Job-posting pay ranges (CA/NY/WA pay-transparency laws) | us-ca, us-ny, us-wa | Not a source in itself: each posting sits on a board whose terms govern collection. Not confirmed per board. | — |

## What this means for the order of work

1. US states: BLS OEWS is the only fully confirmed per-state source, and it is public data. Landed as raw extracts (20 cells); engineer + designer bands adopted for us-ca/ny/tx/wa.
2. UK: ASHE Table 14.7a located and extracted (below). Canada, Germany: licence confirmed; the actual datasets (Statistics Canada wage tables, Destatis Verdiensterhebung) still have to be located and extracted. Same constraint as OEWS: they describe occupations, not seniority levels.
3. ES, PL, LT, SK, UA and any Levels.fyi / job-board / survey data: blocked on licence confirmation. Which of these to chase, or whether to ask Levels.fyi for permission, is Gena's/Michael's call.

## The limit every confirmed source shares

None of the confirmed sources publishes pay by seniority level. They give a distribution for a whole occupation in a place. Turning that into L2–L6 bands needs an assumption (which part of the distribution is which level). That is a product decision about what a published band is allowed to claim and is **not** made in this PR.

## UK: what ASHE supplies (checked 2026-12-22)

Dataset: ASHE Table 14.7a, annual pay - gross, full-time employee jobs, UK, tax year ended 5 April 2026, SOC 2020 four-digit unit groups, 2026 provisional edition. The unmodified workbook is `data/raw/api/ons-ashe-table14-7a-2026-provisional-retrieved-2026-12-22.xlsx` (from `ashetable142026provisional.zip`, sha256 of the zip 4719f364d596739679d1bb492a1fc42e4c8e980a5b93ffc791e350f4ba8f4f1d); `scripts/ashe-fetch.ts` rebuilds the extracts from it and a test fails if they drift. ASHE publishes P10, 20, 25, 30, 40, median, 60, 70, 75, 80, 90, and replaces any estimate with a CV above 20% by `x`. The sheet is "Full-Time" (not "All"): the all-employee sheet counts part-time annual pay, which would read low for a salary band.

| Role | SOC 2020 unit group | Median (FT) | Usable for the level model (needs P10-P90)? |
|---|---|---|---|
| engineer | 2134 Programmers and software development professionals (direct) | £59,862.5 | **Yes** — all points published (P90 CV 12%, "acceptable"; P10-P75 CV <= 5%). Built. |
| designer | 2141 Web design professionals (direct: UI/UX designers are coded here) | £50,962.6 | **No** — P10, P75, P80, P90 suppressed (11 thousand jobs). |
| designer | 2142 Graphic and multimedia designers (proxy for a UI/UX role) | £35,702.8 | **No** — P90 suppressed; and it is a proxy. |
| designer | 214 Web and Multimedia Design Professionals (3-digit) | £38,352.2 | **No** — P90 suppressed. |
| designer | 342 Design Occupations (interior, fashion; not digital) | £41,808.6 | **No** — P90 suppressed; not the role. |
| dataEngineer, devOpsEngineer, pm | none | — | No ASHE unit group; stay on legacy bands (proxy roles). |

The 2025 revised edition has the same suppression for 2141/2142. The level model's L6 p75 sits at P87.5, which needs P90 (band-build refuses to extrapolate), so **designer/uk is not built**; it keeps its legacy band and its `KNOWN_LEVEL_MONOTONIC_DEFECTS` entry. Ways forward (a product decision, not made here): accept a lower cap on the top slice for this one cell, accept 2142 as a proxy, or leave designer/uk legacy until a source with a spread for UI/UX design exists.

## Canada: what the sources supply (checked 2026-12-25)

Statistics Canada's own tables cannot do this job; ESDC's Job Bank can.

| Source | Geography | What it gives | Usable for the level model (needs P10-P90 of the occupation in the place)? |
|---|---|---|---|
| StatCan table 14-10-0417-01, Employee wages by occupation, annual (LFS), 2021-2025 | Canada + provinces, including British Columbia | Average and median hourly and weekly wage rate, by type of work, gender and age group. For BC only 59 NOC categories, the closest to our roles being "Professional occupations in engineering [213]" and "Professional occupations in applied sciences (except engineering) [212]". No detailed occupation at provincial level, and **no distribution**. | **No.** An average and a median for a broad group are not a distribution, and [213] is a proxy for a software engineer. |
| StatCan table 14-10-0413-01, Weekly wage distributions by occupation, annual (LFS), to 2025 | **Canada only** (GEO has one value) | Number of employees by weekly wage **bins** ("Less than $500", "$500 to $799", ...), for 61 NOC categories, closest to our roles again [212] and [213]. | **No.** Bins rather than percentiles, and Canada-wide rather than BC. |
| ESDC Job Bank wages (open.canada.ca dataset adad580f-76b0-4502-bd05-20c125de9116, 2026 edition) | national, provincial, territorial and economic-region rows, by NOC unit group | **Hourly wage percentiles per NOC unit group: low (P10), Q1 (P25), median (P50), Q3 (P75), high (P90)**. British Columbia rows exist for NOC 21231 Software engineers and designers and NOC 21233 Web designers, both direct matches for the occupations the US bands use. | **Yes.** |

Job Bank wage semantics (wage-methodology page, modified 2026-11-18): "The low wage, in most cases, corresponds to the 10th percentile", the median is the middle of the distribution, and "The high wage, in most cases, corresponds to the 90th percentile". The hourly rate is the annual earnings estimate divided by the annual usual hours (52 weeks x usual weekly hours), so the inverse conversion uses StatCan table 14-10-0408-01 "average usual hours (main job)" for the same province: British Columbia, occupation group [212], 38.7 h (2024) and 38.5 h (2025), pooled to 38.6 h because the wage estimate pools the 2024-2025 labour force survey. The hours are published for a broad group that contains both unit groups, so the factor is an approximation for either one. Employment comes from the ESDC 3-Year Employment Outlooks 2026-2028 (27,000 in BC for 21231; 2,100 for 21233).

Files: the unmodified wages response is `data/raw/api/esdc-jobbank-wages-2026-retrieved-2026-12-25.json`, the unmodified outlooks workbook is `data/raw/api/esdc-employment-outlooks-2026-2028-retrieved-2026-12-25.xlsx`, and the verbatim rows of vector v1481235964 of table 14-10-0408-01 are in `data/raw/api/statcan-lfs-14100408-usual-hours-bc-retrieved-2026-12-25.json` together with the bulk-CSV URL and the zip's sha256, so the original file can be fetched and diffed. `scripts/jobbank-fetch.ts` rebuilds the extracts from them and a test fails if they drift.
