# Plan 3: licence and terms of candidate band sources

Checked 2026-12-09/10 for t_f911ad45. "Confirmed" means the terms page was read in this session and the quoted conditions are the ones recorded here. "Not confirmed" means the terms could not be read (page blocked or missing) or were not looked at; **no data from a source in that state goes into the repo.**

| Source | Covers | Status | Conditions to honour |
|---|---|---|---|
| BLS OEWS via the BLS Public Data API v1 | us-ca, us-ny, us-tx, us-wa | **Confirmed** — https://www.bls.gov/developers/termsOfService.htm (Last Modified 2023-08-30) | Cite the date retrieved; state "BLS.gov cannot vouch for the data or analyses derived from these data after the data have been retrieved from BLS.gov"; do not modify content and still cite it as BLS (a derived band must say "derived from", never "BLS says"); no BLS logo; bls.gov web pages refuse automated clients, so use the API only. Every extract carries the notice. |
| UK ONS (ASHE) | uk | Licence confirmed (Open Government Licence v3.0, https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/); the ASHE dataset page itself not yet read | Attribution: "Contains public sector information licensed under the Open Government Licence v3.0", link to the licence; no implied endorsement. |
| Statistics Canada (wage data, Job Bank) | ca-bc | Licence confirmed (Statistics Canada Open Licence, https://www.statcan.gc.ca/en/terms-conditions/open-licence) | Notice "Adapted from Statistics Canada, <product>, <reference date>. This does not constitute an endorsement by Statistics Canada of this product."; no logos; do not misrepresent. Job Bank is a separate ESDC site: **not confirmed**. |
| Destatis (Germany) | de | Licence confirmed (Datenlizenz Deutschland – Namensnennung 2.0, https://www.govdata.de/dl-de/by-2-0) | Provider name, "dl-de/by-2-0" with link, dataset URI; changes must be flagged as changed data. |
| Eurostat | de, es, lt, sk (and others) | **Not confirmed** (the copyright page returned 404 this session). Eurostat's reuse policy is believed to be CC BY 4.0 — verify before use. | — |
| INE (Spain), GUS (Poland), Lithuanian and Slovak statistics offices, Derzhstat (Ukraine) | es, pl, lt, sk, ua | **Not confirmed** — not read | — |
| Levels.fyi | all | **Not confirmed** — terms page returned 403 to automated fetch. Treat as **not usable** (commercial compilation; no stated public-data licence) until permission or an open licence is found. | — |
| justjoin.it, nofluffjobs | pl | **Not confirmed** — terms page not retrievable. Scraping postings is not assumed to be allowed. | — |
| DOU.ua salary survey, Djinni public stats | ua | **Not confirmed** — survey is published (winter 2026 wave opened 2026-11-30) but reuse terms not read | — |
| Job-posting pay ranges (CA/NY/WA pay-transparency laws) | us-ca, us-ny, us-wa | Not a source in itself: each posting sits on a board whose terms govern collection. Not confirmed per board. | — |

## What this means for the order of work

1. US states: BLS OEWS is the only fully confirmed per-state source, and it is public data. Landed in this PR as raw extracts (20 cells).
2. UK, Canada, Germany: licence confirmed; the actual datasets (ASHE tables, Statistics Canada wage tables, Destatis Verdiensterhebung) still have to be located and extracted. Same constraint as OEWS: they describe occupations, not seniority levels.
3. ES, PL, LT, SK, UA and any Levels.fyi / job-board / survey data: blocked on licence confirmation. Which of these to chase, or whether to ask Levels.fyi for permission, is Gena's/Michael's call.

## The limit every confirmed source shares

None of the confirmed sources publishes pay by seniority level. They give a distribution for a whole occupation in a place. Turning that into L2–L6 bands needs an assumption (which part of the distribution is which level). That is a product decision about what a published band is allowed to claim and is **not** made in this PR.
