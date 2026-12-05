# QuantRiskScale — Risk Studio Redesign

The application shell was consolidated from four overlapping workspaces into three
purpose-built surfaces, all reachable from the collapsible left rail:

| Workspace | Purpose |
| --- | --- |
| **Risk Studio** | Split-pane FAIR ontology + progressive Monte Carlo analytics |
| **Portfolio & ROSI** | Multi-scenario joint LEC, control-to-FAIR mapping, insurance overlay, ROSI waterfall |
| **Governance & Vault** | Visual run-history timeline, parameter/VaR diff, asset & threat catalogues, SQL console |

A one-click **Executive Boardroom** theme (top bar / sidebar) swaps the analytics
panes for plain-English briefs and hides formulas, trial counters and tuning tools.

---

## 1. Structural wireframes

### 1.1 Risk Studio — split-pane (desktop ≥ 1024 px)

```text
┌──────────────┬─────────────────────────────────────────────┬──────────────────────────────────────────┐
│ QUANTRISKSCALE│ TOP BAR                                     │                                          │
│ technoscope   │ [Scenario ▾] [Boardroom] [Search ⌘K] [PDF]  │                                          │
│               │ [Run Simulation]                            │                                          │
│ WORKSPACES    ├─────────────────────────┬───────────────────┴──────────────────────────────────────────┤
│ ▸ Risk Studio │ RISK STUDIO  36-38 %    │ LIVE ANALYTICS  62-64 %                                  │
│   (active)    │                         │                                                          │
│   Portfolio   │ Scenario · asset        │ [LIVE PREVIEW · 2,000] [Quick tune] [Run 10,000]         │
│   Governance  │ [Inherent | Residual]   │ ┌── sanity banner: 0 errors · N warnings ──────────────┐ │
│               │ SME confidence → PERT γ │ │ tap to expand findings                               │ │
│ QUICK TOOLS   │ [Low | Standard | High] │ └──────────────────────────────────────────────────────┘ │
│ Quick Tune    │                         │ ┌ ALE MEAN ┐ ┌ VaR P95 ┐ ┌ VaR P99 ┐ ┌ ROSI ───────┐ │
│ AI Advisory   │   ┌ CF ──┐  ┌ PoA ──┐  │ └──────────┘ └─────────┘ └─────────┘ └─────────────┘ │
│ Export Report │   └──┬───┘  └──┬────┘  │ residual strip: Residual ALE $x (−99 %) · P95 $y        │
│ Risk Lexicon  │      ▼         ▼        │ ┌ LOSS EXCEEDANCE CURVE ──────────────────────────────┐ │
│               │   ┌ TEF ────────┐      │ │ 100% ┤╲                                              │ │
│ ACTIVE        │   └──────┬──────┘      │ │      │ ╲ ┄┄┄ residual (dashed green)                │ │
│ Bank      SV  │  ┌ TC ┐ ┌ RS ┐        │ │  50% ┤  ╲___ inherent (cyan)                        │ │
│ ALE $36.7M/yr │  └──┬─┘ └─┬──┘        │ │   0% └────┼──────────────────────────────────────── │ │
│               │     ▼     ▼            │ │           ▲ tolerance line (amber dashed)            │ │
│               │   ┌ Vuln ─────────┐    │ │  hover crosshair + inherent/residual tooltip         │ │
│               │   └──────┬────────┘    │ └──────────────────────────────────────────────────────┘ │
│               │   ┌ LEF ───────────┐   │ ┌ SENSITIVITY TORNADO (P95 VaR drivers) ──────────────┐ │
│               │   └──┬──────────┬───┘   │ │ secondary loss ███████░░░  primary loss ████░░░      │ │
│               │  ┌ PLM ┐   ┌ SLM ┐      │ │ freq  ██████░░  threat capability ███░░              │ │
│               │  └──┬──┘   └──┬──┘      │ └──────────────────────────────────────────────────────┘ │
│               │   ┌ LM ──────────┐     │                                                          │
│               │   └──────┬───────┘     │                                                          │
│               │   ┌ ALE ──────────┐    │                                                          │
│               │   └────────────────┘    │                                                          │
│               │ ┌ INSPECTOR DRAWER ───┐ │                                                          │
│               │ │ Contact Frequency   │ │                                                          │
│               │ │ Low 2 · Mode 5 · Hi 12                                                             │
│               │ │ [Beta-PERT ▾]  γ 2 4 7                                                             │
│               │ │ [Apply & re-simulate] [AI suggest] [reset] [x]                                     │
│               │ └─────────────────────┘ │                                                          │
├──────────────┴─────────────────────────┴──────────────────────────────────────────────────────────┤
│ footer: Open FAIR engine · technoscope.co.in · O-FAIR / ISO 27005 / NIST CSF · N trials            │
└────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

Below 1024 px the two columns stack: ontology first (`min-h-[360px]`), analytics
second with its own scroll container.

**Graph focus mode.** The Expand button in the ontology header promotes the graph
panel to a full-viewport overlay; Restore (or `Esc`) returns it to the split pane.
Both swaps refit the React Flow viewport after the container settles, and page
scrolling is locked while the overlay is open.

Derived nodes (TEF, Vuln, LEF, PLM, SLM, LM, ALE) open a read-only formula card.
Because PLM and SLM aggregate six loss forms, their drawers also expose a
six-button component strip — productivity, response, replacement, fines,
competitive advantage, reputation — and each component opens the same
Low / Most likely / High, distribution, γ and **AI Suggest** editor used by
leaf nodes (with a `← PLM` / `← SLM` back control).

### 1.2 Executive Boardroom state

```text
┌──────────────┬────────────────────────────────────────────────────────────────────────────────────┐
│ warm rail    │ KPI: ALE $36.73M/yr │ P95 $94.51M │ P99 $110.19M │ ROSI 5,492 %       [Exit]      │
│ (amber/wood) ├────────────────────────────────────────────────────────────────────────────────────┤
│ WORKSPACES   │ Boardroom briefing                                                                 │
│ Risk Studio  │ Bank: SWIFT Wire Interception & Core Banking Ransomware                              │
│ Portfolio    │ Core Banking Ledger · Organized Cybercrime · Severe risk                           │
│ Governance   │                                                  [Board PDF] [Exit]                │
│              │ ┌────────────────────┐ ┌────────────────────┐ ┌────────────────────┐              │
│ QUICK TOOLS  │ │ Expected annual    │ │ 1-in-20 year loss  │ │ 1-in-100 year loss │              │
│ Export       │ │ $36.73M            │ │ $94.51M            │ │ $110.19M           │              │
│ Lexicon      │ │ budget the average │ │ exceeded with 5 %  │ │ capital planning   │              │
│              │ └────────────────────┘ └────────────────────┘ └────────────────────┘              │
│ (Quick Tune, │ ┌ Proposed control program ──────────────────────── ROSI 5,492 % ─────────────┐  │
│  AI Advisory │ │ −99.0 % expected loss · inherent ──────────────── residual                  │  │
│  hidden)     │ └──────────────────────────────────────────────────────────────────────────────┘  │
│              │ ┌ What drives the number ┐ ┌ What drives the tail ┐ ┌ Model provenance ───────┐ │
│              │ │ Data Records ... 24.8 % │ │ tail 2.59× normal  │ │ Open FAIR · no counters │ │
│              │ └─────────────────────────┘ └────────────────────┘ └─────────────────────────┘ │
└──────────────┴────────────────────────────────────────────────────────────────────────────────────┘
```

Boardroom mode is a theme (`theme-boardroom`) plus conditional rendering:

- Top bar drops the trial counter, Quick Tune, Guided Intake and AI Advisory.
- Sidebar hides tuning/AI tools.
- Risk Studio renders `BoardroomBrief` instead of graph + charts.
- Portfolio renders its own boardroom briefing (`Control investment & ROSI`).
- The global footer is hidden.

### 1.3 Portfolio & ROSI (auxiliary surface)

```text
JOINT PORTFOLIO · chips for every stored scenario (3–5 selected)
┌ JOINT LOSS EXCEEDANCE CURVE ────────────────┐ ┌ ROSI WATERFALL ────────────────────┐
│ mean · gross P95 · net P95                  │ │ Inherent ALE ███████████           │
│ gross (cyan) vs net of insurance (green)    │ │ Risk reduction ████████ (green)    │
│ retention / limit inputs                    │ │ Control cost █ (rose)              │
└─────────────────────────────────────────────┘ │ Net benefit █████████ (emerald)    │
┌ CONTROL-TO-FAIR NODE MAPPING ───────────────────────────────────────────────────────┐
│ ☑ MFA/FIDO2        → PoA ×0.55      $120k/yr                                        │
│ ☑ EDR              → Resistance +18 $210k/yr                                        │
│ ☑ Immutable backup → SLM ×0.6, SLEF ×0.7                                           │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

Controls are applied to the FAIR branch (PoA multiplier, Resistance additive,
SLM/SLEF multipliers) and re-simulated at 2,000 trials — never flat percentage
discounts on ALE.

---

## 2. State & simulation loop

### 2.1 Ownership

```text
App.tsx
 ├─ scenarios: FairScenario[]          (DEFAULT_SCENARIOS ∪ SQLite)
 ├─ activeScenarioId
 ├─ simulationResults: Record<id, SimulationResult>   ← committed runs only
 ├─ isSimulating
 └─ executeSimulationForScenario(scenario, trials?)
        │
        ├─ runSimulationAsync(scenario, trials)      ← Web Worker
        ├─ setSimulationResults(...)
        ├─ logSimulationRun(..., buildRunParamSummary())  → SQLite history
        └─ saveScenarioSnapshot(...)                       → SQLite snapshots
```

`RiskStudio` never writes committed results. It owns only `previewResult`
(2,000 trials) and shows whichever of preview/committed is newer:

```text
effectiveResult = previewResult.timestamp > result.timestamp
                    ? previewResult
                    : result
isPreview = effectiveResult === previewResult
```

### 2.2 Two-tier Monte Carlo loop

| Tier | Trigger | Trials | Mechanism | UI |
| --- | --- | --- | --- | --- |
| **Live preview** | Any edit to the scenario (`updatedAt`, `current`, `proposed`, `hasProposed`), branch toggle, SME confidence change | 2,000 | 220 ms debounce, cancel-on-change, module Web Worker | Badge `LIVE PREVIEW · 2,000`; charts tick without blocking typing/dragging |
| **Committed run** | Run button, Apply & re-simulate, Promote to proposed, scenario save | `scenariosCount` (10k–100k) | Worker queue; result stored in `App`; logged + snapshotted | Badge `Committed · 10,000` |

```text
 slider / input change
        │
        ▼
 React state (scenario.updatedAt++)
        │
        ▼ 220 ms debounce (reset on each keystroke)
 runSimulationAsync(scenario, 2_000)
        │
        ▼  postMessage({ requestId, scenario, trials })
 simulationWorker.ts  — Beta-PERT draws, LEF → LM → ALE per trial,
        │               percentiles, LEC points (≤1,000), sensitivities
        ▼
 onmessage → resolve Promise → previewResult (only if not cancelled)
        │
        ▼
 newest timestamp wins → KPI ribbon, LEC, tornado re-render
```

### 2.3 Worker lifecycle and resilience

`src/services/simulationRunner.ts` keeps one module worker:

- Requests are queued in a `Map<requestId, {resolve, reject}>`.
- `worker.onerror`, construction failure, or `postMessage` clone failure switch the
  runner to `workerUnavailable = true` and **drain every queued request on the main
  thread** with `runFairSimulation`, so the UI can never hang.
- Scenario payloads are structured-cloned; the synchronous fallback yields one
  frame first so React can paint the "simulating" state.
- Production build emits a separate `simulationWorker-*.js` chunk, keeping the
  main bundle under control; a 100k-trial run stays off the render thread.

### 2.4 Persistence (SQLite / localStorage fallback)

- `simulation_history` stores scenario id, timestamp, trials, current/proposed
  mean/P90/P95, reduction %, risk rating, and `params_json`
  (`buildRunParamSummary`: TEF mode, vulnerability %, TC/RS modes, PLM/SLM modes,
  SLEF mode, control cost, currency, unit scale).
- `scenario_snapshots` stores the versioned parameter set plus a human summary.
- Schema migration adds `params_json` with `ALTER TABLE ... ADD COLUMN`; history
  reads retry without the column if an older database is opened.
- If WASM SQLite is unavailable, the same records fall back to
  `open_fair_sim_history_json` / `open_fair_snapshots_json` in localStorage.
- Governance timeline selects two runs and diffs their `params_json` plus
  VaR P90/P95/residual/reduction — no Monte Carlo replay required.

### 2.5 Joint portfolio loop

- On entering Portfolio, any selected scenario without a committed result is
  previewed once at 2,000 trials (active scenario first).
- The joint portfolio is gated to scenarios sharing the active scenario's
  `currency` and `unitScale`; incompatible scenarios are listed as excluded
  instead of being summed. Joint KPIs/axes format in the active currency.
- Per-trial totals are normalized by each scenario's `unitScale` before summing
  (`independence assumption`).
- Insurance: `net = gross − min(max(gross − retention, 0), limit)` per trial.
  Retention/limit are absolute amounts derived from the active scenario's
  `moderateMax` / `highMax` tolerance bands (not the legacy USD defaults).
- The control catalogue is priced in USD; INR scenarios convert through an
  explicit `₹83/USD` planning rate so ROSI costs stay in the same currency as
  the loss estimates.
- ROSI uses the committed active-scenario branch and the 2k mitigated branch:
  `ROSI = (risk reduction − annual control cost) ÷ annual control cost`.
  Waterfall stages are returned by `buildRosiSummary` and rendered as a stacked
  bar chart with a transparent base.

### 2.6 Files

| File | Responsibility |
| --- | --- |
| `src/App.tsx` | Shell, committed simulation state, SQLite logging, boardroom toggle |
| `src/components/RiskStudio.tsx` | Split-pane, debounced preview loop, KPI/LEC/tornado, boardroom brief |
| `src/components/FairNodeGraph.tsx` | Interactive `@xyflow/react` FAIR ontology with sparklines and full-screen focus mode |
| `src/components/NodeInspectorDrawer.tsx` | Low/mode/high drawer, distribution, γ, AI anchors |
| `src/components/PortfolioRosiComparator.tsx` | Scenario selection, joint LEC, insurance, controls, waterfall |
| `src/components/GovernanceVault.tsx` | Timeline + parameter/VaR diff, catalogues, SQL console |
| `src/utils/fairStudio.ts` | Shared estimates, derivation, sanity checks, controls, joint LEC, ROSI |
| `src/services/simulationRunner.ts` | Worker queue + synchronous fallback |
| `src/services/sqliteService.ts` | Schema, history, snapshots, localStorage fallback |

### 2.7 Interaction budget

| Interaction | Blocking work | Target |
| --- | --- | --- |
| Slider / text edit | none (React + 220 ms debounce) | < 16 ms per frame |
| 2,000-trial preview | worker | 30–80 ms |
| 10,000-trial commit | worker | 150–400 ms |
| 100,000-trial commit | worker | 1–4 s, main thread responsive |
| Boardroom toggle | CSS class + render swap | < 50 ms |

## 3. Scenario import & the DPDP Act, 2023 pack

### 3.1 Accepted payloads

| Shape | Detection | Notes |
| --- | --- | --- |
| Native pack | `{ scenarios: [...] }`, each with `current` | Canonical QUANTRISKSCALE envelope |
| Native array | root is `array` | Each element validated as a scenario |
| Single native scenario | root has `current` | Saved as one scenario |
| Compact DPDP pack | `scenarios[n].fair_parameters` | Converted (CF/PoA/TCap/RS, PLM/SLM breakdowns, controls) |

The importer normalizes every estimate (`low ≤ mode ≤ high`, `confidence`
1–10), repairs tolerances, fills a missing `proposed` branch by cloning the
baseline, and reports every repair as a warning rather than failing silently.
Imports are merged by `id` (replace), persisted to SQLite, activated, and run.

### 3.2 Native envelope

```json
{
  "schema_version": "quantriskscale.openfair.v3",
  "framework": "Open FAIR (O-RT / O-RA)",
  "regulatory_anchor": "The Digital Personal Data Protection Act, 2023",
  "currency": "INR",
  "currency_symbol": "₹",
  "unit_scale": 1,
  "scenarios": [{ "id": "...", "current": {}, "proposed": {}, "riskTolerance": {} }]
}
```

### 3.3 INR and Schedule anchoring

- Currency is `₹`, `unitScale = 1`, so stored values are raw INR and
  `formatAmount` renders crore/lakh (`₹250.00 Cr`, `₹6.70 Cr`).
- Risk tolerance is the Schedule ceiling × `0.5% / 2% / 5% / 10% / 25%`
  (very low → high) with a `targetPercentile` of 95.
- Schedule ceilings: DPDP-01/02/06 `₹250 Cr`, DPDP-03/04 `₹200 Cr`,
  DPDP-05 `₹150 Cr`, DPDP-07 `₹50 Cr`.
- Secondary loss event frequency is authored per scenario (45–90%) because
  the compact source omits SLEF; operational downtime and record volumes are
  also authored.
- Proposed branches are derived from `proposed_controls`: `RS` deltas scale
  resistance strength (≤99.9), `PLM` deltas scale primary loss forms, and
  `proposedControlCost` is the sum of annual control costs.

### 3.4 Files

| File | Responsibility |
| --- | --- |
| `public/scenarios/dpdp/dpdp-act-2023.pack.json` | Seven native ₹-anchored scenarios |
| `public/scenarios/dpdp/dpdp-0N-*.json` | Individual downloadable payloads |
| `public/scenarios/dpdp/manifest.json` | Pack index with ceilings and file names |
| `scripts/build-dpdp-pack.ts` | Regenerates the pack (`npm run build:dpdp`) |
| `src/services/scenarioImportService.ts` | Parse, convert, validate, normalize |
| `src/components/ScenarioImportModal.tsx` | Browse/drop/paste UI and bundled pack |

## 4. Currency model

Scenarios store an ISO 4217 code in `currency` (`USD`, `INR`, `EUR`, …). Legacy
payloads that carry a bare symbol (`$`, `£`, `€`, `¥`, `₹`) are resolved through
the same registry, so imported saves, SQLite rows and the bundled DPDP pack keep
rendering correctly without a migration.

`src/utils/currency.ts` is the single registry. It provides symbol, name,
region, locale, Indian grouping and a USD planning rate for each currency:

| Code | Symbol | Jurisdiction | Units per USD |
| --- | --- | --- | --- |
| AUD | A$ | Australia | 1.55 |
| BRL | R$ | Brazil | 5.4 |
| CAD | C$ | Canada | 1.36 |
| CNY | ¥ | China | 7.2 |
| ETB | Br | Ethiopia | 57 |
| EUR | € | France / Germany / Eurozone | 0.92 |
| INR | ₹ | India | 83 |
| JPY | ¥ | Japan | 150 |
| KES | KSh | Kenya | 129 |
| LRD | L$ | Liberia | 190 |
| PEN | S/ | Peru | 3.75 |
| ZAR | R | South Africa | 18.5 |
| GBP | £ | United Kingdom | 0.79 |
| USD | $ | United States | 1 |

### 4.1 One currency in, the same currency out

- Every monetary input is labelled with the active symbol: the full builder,
  Quick Tune, the New Simulation wizard and the stakeholder intake all read from
  `currencySymbol(scenario.currency)`.
- `formatAmount` renders the matching symbol and conventions: INR uses crore /
  lakh with `en-IN` grouping applied to the leading figure (`₹1,114.03 Cr`), and
  other currencies use `B` / `M` / `k` with their locale grouping.
- KPIs, loss exceedance, tornado, histogram, PDF, CSV, tooltips and AI prompts
  call the same `formatAmount`, so no surface falls back to a dollar label.
- The PDF modal's boilerplate "Executive Observations" narrative is rebuilt from
  the active result in the scenario currency, while analyst edits are preserved.
- The New Simulation wizard converts its USD-authored template defaults when the
  currency is switched, so an INR form starts at rupee-scale values.
- PDF amounts use the ISO code prefix (`INR 250.00 Cr`) because jsPDF core fonts
  lack the ₹ glyph; on-screen output keeps the symbol.

### 4.2 Where the planning rates are used

They are **not** a live FX feed. They only express USD-priced content in the
active currency:

- the control catalogue (`PORTFOLIO_CONTROLS.annualCostUSD`) when computing
  residual ROSI, so controls and losses share one currency;
- the heatmap's USD-anchored reference bands, which are re-expressed in the
  active currency before scenarios are positioned;
- stakeholder-intake tolerance bands and default loss magnitudes.

Currency changes never rewrite an existing scenario's calibrated estimates; they
change the unit every input and output is expressed in.

### 4.3 Files

| File | Responsibility |
| --- | --- |
| `src/utils/currency.ts` | Registry, legacy-symbol resolution, planning FX, unit labels, input steps |
| `src/utils/distributions.ts` | `formatAmount` symbol/locale rendering shared by every surface |
| `src/utils/pdfExport.ts` | ISO-code formatting for jsPDF core fonts |
| `src/components/FairScenarioBuilder.tsx` | 14-currency selector, currency-derived unit scale labels |
| `src/components/NewSimulationModal.tsx` | Currency picker plus template-value conversion |
| `src/components/StakeholderIntakeWizard.tsx` | Currency-labelled LM inputs and defaults |
