# Spain — sourced parameters (2026-12-08)

Draft research by a sub-agent; Builder then re-read the BOE texts for every number used: Ley 35/2006 (arts. 57, 63, 19.2.f, 20), RDL 5/2026 art. 28 (DA 61 deduction), RDL 38/2026 art. 5 (2027 deduction), Orden PJC/297/2026 (arts. 16, 17, 33, group bases), RDL 3/2026 (max base, AT/EP tariff row CNAE 62 = 1.50 %), Madrid DL 1/2010 as amended by Ley 13/2023, Cataluña Código tributario arts. 611-1/611-2, TRLGSS DT 43 (MEI 2027).

## Decision needed (product call): which region is "Spain"?
IRPF has a state part and a regional part, and the regional scale differs. Shipped default: **Comunidad de Madrid** (labelled in the line name). Cataluña is pinned in the tests; the swap is a data-only edit of the `region` block. Gap at €50,000 gross: about €880 a year (Cataluña higher). Other 13 common-regime regions were not verified. Basque Country and Navarra (foral regime) are out of scope. An option is a per-region parameter in the UI — a bigger change that Michael should choose.

## Calculator cross-check
None. The AEAT tool computes monthly withholding rather than annual liability; the Seguridad Social tools need a login. Goldens are statute arithmetic from an independent Decimal model. One discrepancy found in the sub-agent's worked example (Madrid €50,000: 4,957.54 vs 4,957.53 here) is a one-cent difference from truncating instead of rounding the minimum's quota half-up — the sheet's number is not used.

## 2027
**No 2027 file.** The 2027 contribution order, maximum base and AT/EP tariff are not published; only MEI 1.00 % (0.83/0.17) and the solidarity tranches (1.38/1.50/1.75 %) are in the LGSS. The 2026 file carries `expectedNextFrom: 2027-01-01`, so 2027 scenarios reuse it and show a stale notice. The 2027 DA 61 deduction (1,033.58 up to 18,004, nil from 23,171.89; RDL 38/2026 art. 5) only affects pay under about €23k and is not modelled until the contribution order lands. Press projections of a 2027 maximum base (≈5,342) are not official and not used.

## Assumptions
1. Pay spread evenly over 12 months; contributions rounded to the cent per line for the year.
2. Group-1 minimum base (1,989.30 a month) only binds below about €23,900 a year; not modelled.
3. DA 61 deduction is capped at the total quota (the statute's cap is the quota share attributable to work income, which equals the total here).
4. Employee solidarity contribution is deducted as a social-security expense for IRPF (art. 19.2.a).
5. Employer accident rate 1.50 % assumes the company reported CNAE-2025 code 62; otherwise DT 45 applies the highest mapped rate (not modelled).
