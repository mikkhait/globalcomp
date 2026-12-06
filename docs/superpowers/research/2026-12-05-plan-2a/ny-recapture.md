# New York — single-filer rates and tax-benefit recapture (fetched by Gena, 2026-12-06)

Source: NY Tax Law §601 — <https://www.nysenate.gov/legislation/laws/TAX/601> (HTML fetched directly; the extractor truncates at 50K).

## Rate schedules, §601(c)(1)(B) — resident unmarried individuals
(vii) "For taxable years beginning after two thousand twenty-five and before two thousand twenty-seven" (= 2026):
Not over $8,500 3.90% · $332 + 4.40% over $8,500 · $473 + 5.15% over $11,700 · $586 + 5.40% over $13,900 ·
$4,191 + 5.90% over $80,650 · $12,141 + 6.85% over $215,400 · $71,198 + 9.65% over $1,077,550 ·
$449,714 + 10.30% over $5,000,000 · $2,509,714 + 10.90% over $25,000,000.

(viii) "after two thousand twenty-six and before two thousand thirty-three" (= 2027–2032):
3.80% · $323 + 4.30% over $8,500 · $461 + 5.05% over $11,700 · $572 + 5.30% over $13,900 ·
$4,110 + 5.80% over $80,650 · $11,926 + 6.85% over $215,400 · $70,983 + 9.65% over $1,077,550 ·
$449,499 + 10.30% over $5,000,000 · $2,509,499 + 10.90% over $25,000,000.

## Recapture — §601(d-5)(3) for 2026, §601(d-6)(3) for 2027–2032 (single)
"(A) If New York adjusted gross income is greater than $107,650, but not over $25,000,000:
(i) the recapture base and incremental benefit shall be determined by New York taxable income as follows:"

| NY taxable income | 2026 base | 2026 incremental | 2027 base | 2027 incremental | applicable amount = NYAGI minus |
|---|---|---|---|---|---|
| $80,650 – $215,400 | $0 | $567 | $0 | $568 | $107,650 |
| $215,400 – $1,077,550 | $567 | $2,047 | $568 | $2,261 | $215,400 |
| $1,077,550 – $5,000,000 | $2,614 | $30,172 | $2,829 | $30,172 | $1,077,550 |
| $5,000,000 – $25,000,000 | $32,786 | $32,500 | $33,001 | $32,500 | $5,000,000 |

"(iii) the phase-in fraction … the lesser of fifty thousand dollars or the applicable amount and the denominator … fifty thousand dollars; and
(iv) the supplemental tax due shall equal the sum of the recapture base and the product of (i) the incremental benefit and (ii) the phase-in fraction."
Taxable income under $80,650: (5.90% [2026] / 5.80% [2027] × taxable − table tax) × min(50,000, NYAGI − 107,650)/50,000.
"(B) If New York adjusted gross income is greater than twenty-five million dollars, the supplemental tax due shall equal the difference between the product of 10.90 percent and New York taxable income and the tax table computation".

Sanity: 2026 NYAGI $300,000 → taxable 292,000 → table 12,141 + 6.85% × 76,600 = 17,388.10; recapture 567 + 2,047 × 1 = 2,614; total 20,002.10 = 6.85% × 292,000 (flat), as the recapture intends.
