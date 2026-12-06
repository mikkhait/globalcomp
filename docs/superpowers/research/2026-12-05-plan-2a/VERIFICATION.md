# Plan 2a research — verification log (2026-12-05)

Research by three grok-4.6 subagents, official sources only. Subagent output is **untrusted until checked**; the items below were re-fetched from the official page by Gena and matched.

| Claim | Source re-fetched | Result |
|---|---|---|
| SS wage base 2026 $184,500; 2027 $192,300 | ssa.gov/oact/cola/cbb.html | ✅ both present |
| Fed 2026: std ded $16,100; brackets start $12,400; top over $640,600 | irs.gov rp-25-32.pdf | ✅ |
| Fed 2027: std ded $16,600; brackets start $12,800; top over $661,375 | irs.gov rp-26-35.pdf | ✅ |
| CA 2026 Schedule X: 11,456 … 768,213; base 74,675.27 | ftb.ca.gov 2026-540-tax-rate-schedules.pdf | ✅ |
| CA SDI 2026 1.3%; new-employer UI 3.4% | edd.ca.gov rates_and_withholding | ✅ |
| **CA SDI 2027 "1.4 percent"** | edd.ca.gov rates_and_withholding | ❌ **NOT on the page** (page lists 2024–2026 only). Quote was fabricated. Treat as unpublished; carry 2026 forward, flagged. |
| UK 2026/27: PT £12,570/yr, UEL £50,270/yr, employer 15%, ST £5,000/yr | gov.uk rates-and-thresholds-for-employers-2026-to-2027 | ✅ |
| CPP 2027 5.75% (YMPE 76,700, max 4,209.00); EI 2027 1.64% (MIE 70,800) | canada.ca CPP + EI rate tables | ✅ (earlier suspicion of fabrication was wrong) |
| NY PFL 2026 0.432% / $411.91; 2027 0.452% / $451.81 | paidfamilyleave.ny.gov/2026, /2027 | ✅ |
| NY Tax Law §601 contains 2026/2027 rate schedules (3.80, 5.05 present) | nysenate.gov/legislation/laws/TAX/601 | ✅ (spot) |

## Known gaps (must be handled in Plan 2a, not guessed)
- **NY tax benefit recapture** (Tax Law §601(d-1)) — not in the research; must be sourced from the statute before the NY task.
- NYC 2026 resident filing schedule unpublished → use 2025 IT-201-I schedule, labelled 2025.
- NY combined new-employer UI rate unverified (only the 3.4% normal-rate cap verified).
- WA UI new-employer rate is "115% of industry average" — no single published number → not modelled, shown as such.
- 2027 not yet published: CA PIT/std ded/exemption credit, CA SDI, NY UI wage base, TX UI, WA PFML/WA Cares/UI, FUTA credit reductions, UK 2027/28 annual secondary threshold.
- CPP 2027 base-rate cut: T4127 notes some 2027 changes apply "if enacted as proposed".
