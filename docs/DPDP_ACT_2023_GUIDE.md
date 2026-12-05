# DPDP Act, 2023 Scenario Pack — Guideline & User Guide

> **Scope.** This guide documents the seven ₹-anchored scenarios built for **The Digital Personal Data Protection Act, 2023 (No. 22 of 2023)** and the JSON import workflow that loads them into QUANTRISKSCALE. It covers the statutory anchoring, the Open FAIR mapping, how to use the pack in the app, how to author your own payloads, and how to rebuild the bundle.

> **Not legal advice.** The Schedule ceilings below are statutory *maximum penalties*. The tolerance ladders and SLEF/operational assumptions are quantitative risk-appetite choices, not statutory values. Validate any board-facing number with your DPO and counsel.

---

## 1. What ships

| Asset | Purpose |
| --- | --- |
| `public/scenarios/dpdp/dpdp-act-2023.pack.json` | Native pack envelope with all seven scenarios; used by the **DPDP 2023 PACK** button |
| `public/scenarios/dpdp/manifest.json` | Index of scenario ids, categories, ceilings, and control costs |
| `public/scenarios/dpdp/dpdp-01…07-*.json` | Individual native scenarios for single-file import or diffs |
| `public/scenarios/dpdp/dpdp-act-2023.compact.json` | Compact source payload (the editable input for the build) |
| `src/services/scenarioImportService.ts` | Parser, compact→native converter, tolerance helpers, bundled loader |
| `src/components/ScenarioImportModal.tsx` | Browse/drop, paste, bundled-pack, validation and selection UI |
| `scripts/build-dpdp-pack.ts` | Regenerates the pack, manifest, and seven native files from the compact source |

---

## 2. Scenario catalogue

### 2.1 Statutory anchor and exposure

| ID | Scenario | Statutory reference | Schedule ceiling | Scenario id (used for replace/upsert) |
| --- | --- | --- | ---: | --- |
| DPDP-01 | External Exfiltration & Failure of Reasonable Safeguards | Section 8(5), 8(1); Schedule Sl. No. 1 | ₹250 Cr | `dpdp-01-external-exfiltration-failure-of-safeguards` |
| DPDP-02 | Ransomware / Operational Loss of Access & Service Interruption | Section 2(u), 2(p)(i), 37(1); Schedule Sl. No. 1 | ₹250 Cr | `dpdp-02-ransomware-operational-loss` |
| DPDP-03 | Delayed or Suppressed Personal Data Breach Notification | Section 8(6), 33(2)(e); Schedule Sl. No. 2 | ₹200 Cr | `dpdp-03-delayed-breach-notification` |
| DPDP-04 | Unlawful Processing or Behavioral Tracking of Children's Data | Section 9(1), 9(3); Schedule Sl. No. 3 | ₹200 Cr | `dpdp-04-childrens-data-tracking` |
| DPDP-05 | Significant Data Fiduciary (SDF) DPIA & Independent Audit Failure | Section 10(2)(a)-(c), 28(7); Schedule Sl. No. 4 | ₹150 Cr | `dpdp-05-sdf-dpia-audit-failure` |
| DPDP-06 | Third-Party Data Processor Contract & Erasure Breakdown | Section 8(1), 8(2), 8(7)(b); Schedule Sl. No. 1 & 7 | ₹250 Cr | `dpdp-06-processor-erasure-breakdown` |
| DPDP-07 | Cross-Border Transfer Restriction & Grievance Redressal Default | Section 16(1), 12, 13; Schedule Sl. No. 7 | ₹50 Cr | `dpdp-07-cross-border-transfer-grievance` |

### 2.2 Modelling assumptions carried in the pack

| ID | Category | SLEF assumption | Indicative insurable share | Authored annual control cost |
| --- | --- | ---: | ---: | ---: |
| DPDP-01 | Data Safeguards | 60% | 75% | ₹67 L |
| DPDP-02 | Ransomware & Availability | 70% | 80% | ₹63 L |
| DPDP-03 | Breach Notification | 85% | 25% | ₹12 L |
| DPDP-04 | Children's Data | 80% | 20% | ₹18 L |
| DPDP-05 | SDF Governance | 90% | 15% | ₹32 L |
| DPDP-06 | Processor Obligations | 45% | 60% | ₹19 L |
| DPDP-07 | Cross-Border & Grievance | 55% | 20% | ₹15 L |

SLEF is authored as a Beta-PERT triple `mode ± 15` points with confidence `γ = 3`, capped to `1–99%`. Operational downtime and record volumes per scenario are also authored in the converter (`DPDP_PROFILES`) and appear as non-financial outputs.

---

## 3. How INR and the Schedule ceilings are represented

### 3.1 Currency convention

- `currency = "₹"`, `unitScale = 1`, `unitLabel = "₹ (Exact)"`.
- All monetary estimates are stored as **raw INR**, not lakh/crore units.
- `formatAmount` renders Indian numbering with two fixed thresholds: `≥ ₹1 Cr` → crore, `≥ ₹1 L` → lakh, otherwise `en-IN` grouping.

```ts
formatAmount(2_500_000_000, '₹', 1); // "₹250.00 Cr"
formatAmount(6_700_000, '₹', 1);     // "₹67.00 L"
formatAmount(85_000, '₹', 1);        // "₹85,000"
```

### 3.2 Resistance ladder from the ceiling

`toleranceFromCeiling(ceiling)` multiplies the Schedule maximum penalty by five fixed appetite factors:

| Band | Factor | DPDP-01/02/06 (₹250 Cr) | DPDP-03/04 (₹200 Cr) | DPDP-05 (₹150 Cr) | DPDP-07 (₹50 Cr) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Very Low max | 0.5% | ₹1.25 Cr | ₹1.00 Cr | ₹75 L | ₹25 L |
| Low max | 2% | ₹5.00 Cr | ₹4.00 Cr | ₹3.00 Cr | ₹1.00 Cr |
| Moderate max | 5% | ₹12.50 Cr | ₹10.00 Cr | ₹7.50 Cr | ₹2.50 Cr |
| Significant max | 10% | ₹25.00 Cr | ₹20.00 Cr | ₹15.00 Cr | ₹5.00 Cr |
| High max | 25% | ₹62.50 Cr | ₹50.00 Cr | ₹37.50 Cr | ₹12.50 Cr |

The target percentile is **P95** for every scenario, so risk ratings are driven by the 95th-percentile VaR against these bands.

### 3.3 Ceiling inference for non-DPDP payloads

If a compact payload uses an id outside `DPDP-01…07`, the converter resolves the ceiling in this order:

1. `schedule_ceiling_inr`
2. highest `₹… Cr / L / Bn / Mn` value found in `statutory_reference`
3. fallback **₹100 Cr**

For native payloads, the order is `regulatory.ceiling_inr` → `statutory_ceiling_inr` → `regulatory.statutory_reference` → `statutory_reference` → the larger of the current/proposed SLM fines `high` bound → a `1,000,000` scenario-unit floor (₹10 L at scale 1). The fines fallback ignores `enabled`, so a disabled fines form still contributes its `high` bound.

This inferred ceiling only seeds `riskTolerance` when the payload does not already carry a valid ladder (it also emits a warning).

---

## 4. Open FAIR mapping (compact → native)

| Compact field | Native node | Conversion |
| --- | --- | --- |
| `fair_parameters.CF` | `lef.contactFrequency` | PERT triple, events/yr |
| `fair_parameters.PoA` | `lef.probabilityOfAction` | PERT triple, probability |
| `fair_parameters.TCap` | `lef.threatCapability` | Percentile 0–100; values authored as 0–1 are ×100 |
| `fair_parameters.RS` | `lef.resistanceStrength` | Percentile 0–100; values authored as 0–1 are ×100 |
| `PLM.breakdown.productivity` | `primaryLoss.productivity` | Direct |
| `PLM.breakdown.response` | `primaryLoss.response` | Direct |
| `PLM.breakdown.replacement` | `primaryLoss.replacement` | Direct |
| `SLM.breakdown.fines_and_judgments` | `secondaryLoss.finesAndJudgements` | Direct |
| `SLM.breakdown.reputation_and_churn` | `secondaryLoss.reputation` | Direct |
| `SLM.breakdown.competitive_advantage` | `secondaryLoss.competitiveAdvantage` | Direct |
| `slef` / `SLEF` (optional) | `secondaryLossEventFreq` | Defaults to the profile's SLEF; triple `mode ± 15`, γ 3 |
| `insurable_ratio` | `regulatory.insurable_ratio` | Metadata only |
| `statutory_reference` | `regulatory.statutory_reference` | Metadata + ceiling inference |
| `proposed_controls[]` | `proposed` branch | See below |

Derived display fields:

- `TEF = CF × PoA`
- `Vulnerability ≈ P(TC > RS)` from a normal approximation of the two PERT means
- `LEF = TEF × Vulnerability`
- `LM = PLM + (SLEF × SLM)`

The Monte Carlo engine remains the authority; the derived fields are for graph captions and quick previews.

### 4.1 Control rules

Compact controls are intentionally limited to two targets:

| `target_node` | Effect | Formula |
| --- | --- | --- |
| `RS` | Raises resistance strength | each RS point × `(1 + Σ delta_pct)` |
| `PLM` | Reduces primary loss forms | each PLM form × `max(0, 1 + Σ delta_pct)` |

After applying controls, `directVuln` and `directLef` are recomputed. Unknown targets are imported but only produce a warning; they do not alter the branch.

`proposedControlCost` is the sum of `annual_cost` across controls. The proposed branch is always created (`hasProposed = true`); with no controls it is a clone of the current branch and cost is ₹0.

---

## 5. Using the bundled pack in the app

### 5.1 Load all seven scenarios

1. Open the scenario selector in the top bar (the button showing the active scenario).
2. Choose **Import JSON** (or use **More Options → Import Scenario JSON**, the command palette, or the `Import JSON` button at XL widths).
3. In the modal, click **DPDP 2023 PACK**.
4. Review the checklist: each row shows the statutory ceiling, control cost, and whether it **replaces an existing** scenario id.
5. Keep the scenarios you want and click **Import N scenarios**.

The importer:

- validates and normalizes every scenario,
- saves each one to SQLite (localStorage fallback),
- replaces any existing scenario with the same id,
- switches the active scenario to the first imported one,
- opens **Risk Studio** and runs a full simulation.

### 5.2 Import your own file

Use the **Browse / drop file** tab to pick a `.json` (or drop it on the panel), or the **Paste JSON** tab. The preview shows the payload format, currency, scale, warnings, and a per-scenario checklist before anything is written.

### 5.3 Read the results

- **Risk Studio** shows inherent/residual ALE, P95/P99 VaR, the LEC, and the sensitivity tornado. All values use ₹ crore/lakh formatting.
- **Portfolio & ROSI** aggregates only scenarios that share the active scenario's currency and unit scale. For DPDP this means the seven ₹/exact scenarios; legacy `$k` scenarios are listed as excluded instead of being silently summed.
- Insurance retention/limit default to the active scenario's `moderateMax` / `highMax` bands (for DPDP-01: ₹12.50 Cr / ₹62.50 Cr).
- The portfolio control catalogue is priced in USD and converted at an explicit **₹83/USD** planning rate; the UI shows the conversion note.

> **ROSI caveat.** DPDP ROSI is driven by the control costs authored in the compact payload. DPDP-01, for example, models ₹67 L of annual controls against a large modelled ALE reduction, so the reported ROSI is very high. Treat it as a sensitivity to the payload, not a procurement benchmark.

---

## 6. Accepted payload shapes

`parseScenarioPayload(text)` detects the shape in this order:

| Shape | Detection | Notes |
| --- | --- | --- |
| Native array | root is `[…]` | Each entry normalized as a native scenario |
| Native/compact pack | root has `scenarios: […]` | Mixed packs are allowed; each entry is detected individually |
| Compact single | root has `fair_parameters` | Converted with the DPDP profile or a generic profile |
| Native single | root has `current` | Normalized, missing fields filled from defaults |

Pack-level metadata (`schema_version`, `framework`, `regulatory_anchor`, `currency`) is surfaced in the modal but does not override each scenario's own currency/scale.

### 6.1 Validation and replace semantics

- Invalid JSON → hard error with the parser message.
- No recognizable scenarios → hard error listing the expected keys.
- Empty `scenarios` array → hard error.
- Duplicate ids inside one payload → first wins, later duplicates are skipped with a warning.
- Existing ids in the database → **replaced** after import.
- `high < low` → bounds swapped with a warning; `mode` outside `[low, high]` → clamped with a warning.
- Missing native branch fields → filled from baseline values, with warnings only where a value was malformed.

---

## 7. Authoring a compact payload

Minimal structure (INR, raw values):

```json
{
  "schema_version": "quantriskscale.openfair.v3",
  "framework": "Open FAIR (O-RT / O-RA)",
  "regulatory_anchor": "The Digital Personal Data Protection Act, 2023 (No. 22 of 2023)",
  "currency": "INR",
  "scenarios": [
    {
      "id": "DPDP-01",
      "title": "External Exfiltration & Failure of Reasonable Safeguards",
      "statutory_reference": "Section 8(5), Section 8(1), Schedule Sl. No. 1 (Up to ₹250 Cr)",
      "asset": "Customer Digital Personal Data Store",
      "threat_actor": "External Cybercriminal / Organized Group",
      "effect": "Confidentiality Breach",
      "insurable_ratio": 0.75,
      "fair_parameters": {
        "CF":  { "low": 24, "mode": 72, "high": 240, "confidence": "standard" },
        "PoA": { "low": 0.08, "mode": 0.2, "high": 0.45, "confidence": "standard" },
        "TCap": { "low": 0.45, "mode": 0.7, "high": 0.92, "confidence": "standard" },
        "RS":   { "low": 0.5, "mode": 0.75, "high": 0.94, "confidence": "high" },
        "PLM": {
          "low": 1500000, "mode": 6500000, "high": 35000000, "unit": "INR",
          "breakdown": {
            "productivity": { "low": 200000, "mode": 1000000, "high": 5000000 },
            "response":     { "low": 1000000, "mode": 4500000, "high": 22000000 },
            "replacement":  { "low": 300000, "mode": 1000000, "high": 8000000 }
          }
        },
        "SLM": {
          "low": 10000000, "mode": 120000000, "high": 2500000000, "unit": "INR",
          "breakdown": {
            "fines_and_judgments":  { "low": 5000000, "mode": 80000000, "high": 2500000000 },
            "reputation_and_churn": { "low": 4000000, "mode": 30000000, "high": 250000000 },
            "competitive_advantage":{ "low": 1000000, "mode": 10000000, "high": 50000000 }
          }
        }
      },
      "proposed_controls": [
        { "name": "Zero-Trust Segmentation & Tokenization", "target_node": "RS",  "delta_pct": 0.14,  "annual_cost": 4500000 },
        { "name": "Automated DLP & Egress Monitoring",      "target_node": "PLM", "delta_pct": -0.25, "annual_cost": 2200000 }
      ]
    }
  ]
}
```

Field notes:

- `confidence`: `"low"` → γ2, `"standard"`/`"medium"` → γ4, `"high"` → γ7. A numeric 1–10 is also accepted.
- `TCap`/`RS`: author as percentiles (`45`, `70`) or fractions (`0.45`, `0.70`). Fractions are multiplied by 100 only when all three bounds are ≤ 1.
- `PLM`/`SLM` top-level triples are informative; the **breakdown** drives the native branch. All three breakdown keys per side are expected; a missing or non-object key becomes a zero form and adds a `"<path> missing; defaulted to a zero estimate."` warning to the preview.
- Snake_case and camelCase keys are both accepted for loss-form names.
- `slef` is optional. If omitted, the profile default is used (table in §2.2); for unknown ids the default is 60%.
- `delta_pct` is a signed fraction: `0.14` = +14%, `-0.25` = −25%.
- `annual_cost` is raw INR per year.

---

## 8. Authoring a native payload

A native scenario is a full `FairScenario` object. The minimum practical shape is:

```json
{
  "id": "my-scenario",
  "name": "My Scenario",
  "description": "…",
  "asset": "…",
  "threatCommunity": "…",
  "threatEffect": "Confidentiality",
  "status": "Approved",
  "category": "Imported Scenario",
  "currency": "₹",
  "unitScale": 1,
  "unitLabel": "₹ (Exact)",
  "simulationsCount": 10000,
  "riskTolerance": {
    "veryLowMax": 12500000,
    "lowMax": 50000000,
    "moderateMax": 125000000,
    "significantMax": 250000000,
    "highMax": 625000000,
    "targetPercentile": 95
  },
  "current":  { "lef": {}, "primaryLoss": {}, "secondaryLossEventFreq": {}, "secondaryLoss": {}, "operationalLoss": {} },
  "proposed": { "lef": {}, "primaryLoss": {}, "secondaryLossEventFreq": {}, "secondaryLoss": {}, "operationalLoss": {} },
  "hasProposed": true,
  "proposedControlCost": 0,
  "createdAt": "2026-11-23T00:00:00.000Z",
  "updatedAt": "2026-11-23T00:00:00.000Z",
  "regulatory": {
    "statutory_reference": "…",
    "ceiling_inr": 2500000000,
    "insurable_ratio": 0.75
  }
}
```

The abbreviated branch objects above are illustrative — use a generated file as the canonical template:

- `public/scenarios/dpdp/dpdp-01-external-exfiltration-failure-of-safeguards.json`, or
- `public/scenarios/dpdp/dpdp-act-2023.pack.json`.

Normalization fills missing branch fields, clones `current` into `proposed` when absent, clamps `simulationsCount` to `100–250000`, and defaults currency to `₹` and scale to `1`.

---

## 9. Programmatic API

```ts
import {
  parseScenarioPayload,
  loadBundledDpdpPack,
  toleranceFromCeiling,
  ceilingFromReference,
  DPDP_ACT_2023
} from '../services/scenarioImportService';

// Parse any accepted shape from a string or file read
const { scenarios, warnings, meta } = parseScenarioPayload(jsonText);
console.log(meta.sourceFormat, scenarios.length, warnings);

// Load the shipped pack (browser only — uses fetch + BASE_URL)
const bundled = await loadBundledDpdpPack();

// Build a tolerance ladder in raw INR
const ladder = toleranceFromCeiling(2_500_000_000);
// → { veryLowMax: 12_500_000, …, highMax: 625_000_000, targetPercentile: 95 }

// Infer the largest penalty from a reference string
ceilingFromReference('Schedule Sl. No. 2 (Up to ₹200 Cr)'); // 2_000_000_000
```

`parseScenarioPayload` is synchronous and DOM-free, so it can run in Node/tsx for CI checks.

---

## 10. Rebuilding and verifying the pack

Edit the compact source, then regenerate:

```bash
npm run build:dpdp
```

The script reads `public/scenarios/dpdp/dpdp-act-2023.compact.json` and writes:

- `dpdp-act-2023.pack.json`
- `manifest.json`
- seven `dpdp-0N-*.json` native files

Verify parsing and run the project checks:

```bash
npx tsx -e "import fs from 'node:fs'; import { parseScenarioPayload } from './src/services/scenarioImportService'; const r = parseScenarioPayload(fs.readFileSync('./public/scenarios/dpdp/dpdp-act-2023.pack.json','utf8')); console.log(r.scenarios.length, r.warnings);"

npm run lint
npm run build
```

Expected parse result: `7 []` (seven scenarios, zero warnings).

### 10.1 Maintenance checklist

1. Update the compact JSON (values, controls, statutory references).
2. Run `npm run build:dpdp`.
3. Confirm `manifest.json` ceilings/control costs match the source.
4. Run the parse check above — no warnings.
5. Spot-check INR formatting in Risk Studio and the Portfolio joint LEC.
6. Commit the compact source **and** the generated files together.

---

## 11. Troubleshooting

| Symptom | Cause | Resolution |
| --- | --- | --- |
| “The file is not valid JSON.” | Parser error | Inspect the reported message; remove comments/trailing commas |
| “No scenarios found…” | Root has no `scenarios`, `current`, or `fair_parameters` | Use one of the four accepted shapes |
| “The payload contains an empty scenario list.” | `scenarios: []` | Add at least one scenario |
| “No importable scenarios remained after validation.” | Every entry crashed normalization | Check the console for per-entry details |
| Imported values are 100× too large | `TCap`/`RS` authored as `45/70/92` but interpreted as percentiles is correct; `0.45/0.70/0.92` is auto-scaled | Keep one convention per payload |
| “high < low; bounds were swapped.” | Inverted PERT bounds | Fix the source values |
| “mode fell outside [low, high]; it was clamped.” | Inconsistent triple | Fix the source values |
| Control appears in the list but residual is unchanged | Unknown `target_node` | Only `RS` and `PLM` are auto-applied |
| Imported scenario replaced an existing one | Same `id` | Expected upsert behaviour; export first if you need a copy |
| Portfolio excludes DPDP scenarios | Active scenario uses a different currency/scale | Switch to a ₹/exact scenario or import a matching set |

---

## 12. Assumptions, limitations, and governance notes

- **Ceilings are maxima, not expected losses.** The tolerance ladder converts a statutory maximum into appetite bands; it does not assert that a breach will cost ₹250 Cr.
- **SLEF, downtime, and record volumes are authored assumptions.** They live in `DPDP_PROFILES` and are intentionally explicit so reviewers can challenge them.
- **Insurable ratios are indicative metadata.** They do not alter the simulation and are not an insurance quotation.
- **Control cost is the dominant ROSI sensitivity.** The compact payload's `annual_cost` values were authored at relatively low levels, which produces very high ROSI on high-exposure scenarios. Re-cost controls with your own procurement data before board use.
- **Portfolio FX is a planning assumption.** The control catalogue is USD-priced and converted at ₹83/USD; change the constant in `src/utils/fairStudio.ts` if your planning rate differs.
- **Local-first.** Imports are persisted to in-browser SQLite (localStorage fallback); no data leaves the machine.
- **Legal review.** Statutory references and penalty ceilings should be re-verified against the current Act, Rules, and any notified schedules before publication.

---

## 13. Related files

| File | Role |
| --- | --- |
| `docs/RISK_STUDIO_REDESIGN.md` | Risk Studio, Portfolio, Governance architecture and the import section |
| `src/services/scenarioImportService.ts` | `DPDP_PROFILES`, `TOLERANCE_FACTORS`, `parseScenarioPayload`, `loadBundledDpdpPack` |
| `src/components/ScenarioImportModal.tsx` | Import UI, checklist, warnings, bundled-pack button |
| `src/utils/distributions.ts` | `formatAmount` Indian numbering branch for `₹` |
| `src/utils/fairStudio.ts` | Portfolio controls, `controlCostInCurrency`, joint LEC, ROSI |
| `src/components/PortfolioRosiComparator.tsx` | Single-currency joint portfolio and insurance defaults |
| `scripts/build-dpdp-pack.ts` | Regeneration pipeline for pack, manifest, and native files |
