import type {
  FairScenario,
  FairModelBranch,
  ThreePointEstimate,
  RiskToleranceScale
} from '../types/fair';
import { unitLabelFor } from '../utils/currency';

/**
 * Scenario Import Service
 * ----------------------------------------------------------------------------
 * Accepts three payload shapes and produces native QUANTRISKSCALE Open FAIR
 * scenarios that can be persisted to SQLite and simulated immediately:
 *
 *  1. Native pack   { schema_version, framework, currency, scenarios: [...] }
 *  2. Native array  [ FairScenario, ... ]
 *  3. Compact DPDP  { scenarios: [{ fair_parameters: { CF, PoA, TCap, RS,
 *                       PLM: { breakdown }, SLM: { breakdown } },
 *                       proposed_controls: [...] }] }
 *
 * All monetary values are stored in the scenario's own currency with
 * `unitScale = 1` (exact units) unless the payload says otherwise, so INR
 * payloads render as ₹ crore-scale figures through formatAmount().
 */

export const DPDP_ACT_2023 =
  'The Digital Personal Data Protection Act, 2023 (No. 22 of 2023)';

const CONFIDENCE_BY_LABEL: Record<string, number> = {
  low: 2,
  standard: 4,
  medium: 4,
  high: 7
};

interface CompactControl {
  name?: string;
  target_node?: string;
  delta_pct?: number;
  annual_cost?: number;
}

interface DpdpProfile {
  ceilingInr: number;
  slefPct: number;
  category: string;
  thresholdPct?: [number, number, number, number, number];
  operations: {
    downtime: [number, number, number];
    records: [number, number, number];
  };
  slug: string;
}

/** Authored assumptions for the seven Schedule-anchored DPDP scenarios. */
const DPDP_PROFILES: Record<string, DpdpProfile> = {
  'DPDP-01': {
    ceilingInr: 2_500_000_000,
    slefPct: 60,
    category: 'DPDP Act 2023 · Data Safeguards',
    slug: 'external-exfiltration-failure-of-safeguards',
    operations: { downtime: [24, 72, 240], records: [250, 1200, 5000] }
  },
  'DPDP-02': {
    ceilingInr: 2_500_000_000,
    slefPct: 70,
    category: 'DPDP Act 2023 · Ransomware & Availability',
    slug: 'ransomware-operational-loss',
    operations: { downtime: [12, 48, 168], records: [50, 400, 2500] }
  },
  'DPDP-03': {
    ceilingInr: 2_000_000_000,
    slefPct: 85,
    category: 'DPDP Act 2023 · Breach Notification',
    slug: 'delayed-breach-notification',
    operations: { downtime: [2, 8, 24], records: [5, 40, 200] }
  },
  'DPDP-04': {
    ceilingInr: 2_000_000_000,
    slefPct: 80,
    category: 'DPDP Act 2023 · Children’s Data',
    slug: 'childrens-data-tracking',
    operations: { downtime: [0, 4, 16], records: [2, 20, 120] }
  },
  'DPDP-05': {
    ceilingInr: 1_500_000_000,
    slefPct: 90,
    category: 'DPDP Act 2023 · SDF Governance',
    slug: 'sdf-dpia-audit-failure',
    operations: { downtime: [0, 2, 8], records: [0, 1, 5] }
  },
  'DPDP-06': {
    ceilingInr: 2_500_000_000,
    slefPct: 45,
    category: 'DPDP Act 2023 · Processor Obligations',
    slug: 'processor-erasure-breakdown',
    operations: { downtime: [4, 12, 36], records: [10, 80, 400] }
  },
  'DPDP-07': {
    ceilingInr: 500_000_000,
    slefPct: 55,
    category: 'DPDP Act 2023 · Cross-Border & Grievance',
    slug: 'cross-border-transfer-grievance',
    operations: { downtime: [1, 6, 24], records: [1, 10, 50] }
  }
};

const TOLERANCE_FACTORS: [number, number, number, number, number] = [
  0.005, 0.02, 0.05, 0.1, 0.25
];

export interface ScenarioPackMeta {
  schemaVersion: string;
  framework: string;
  regulatoryAnchor: string;
  currency: string;
  unitScale: number;
  scenarioCount: number;
  sourceFormat:
    | 'native-pack'
    | 'native-array'
    | 'native-scenario'
    | 'compact-pack'
    | 'compact-scenario';
}

export interface ScenarioImportResult {
  scenarios: FairScenario[];
  warnings: string[];
  meta: ScenarioPackMeta;
}

export class ScenarioImportError extends Error {
  issues: string[];

  constructor(message: string, issues: string[] = []) {
    super(message);
    this.name = 'ScenarioImportError';
    this.issues = issues;
  }
}

/* -------------------------------------------------------------------------- */
/* Small numeric helpers                                                      */
/* -------------------------------------------------------------------------- */

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const round = (v: number, digits = 4) => {
  const f = Math.pow(10, digits);
  return Math.round(v * f) / f;
};
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function toNumber(v: unknown, fallback = 0): number {
  if (isNum(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) {
    return Number(v);
  }
  return fallback;
}

function zeroEstimate(): ThreePointEstimate {
  return { low: 0, mode: 0, high: 0, confidence: 4, enabled: false };
}

function makeEstimate(
  low: number,
  mode: number,
  high: number,
  confidence = 4,
  enabled = true
): ThreePointEstimate {
  const lo = Math.max(0, Math.min(low, mode, high));
  const hi = Math.max(low, mode, high);
  return {
    low: round(lo),
    mode: round(clamp(mode, lo, hi)),
    high: round(hi),
    confidence,
    enabled
  };
}

function scaleEstimate(est: ThreePointEstimate, factor: number): ThreePointEstimate {
  return {
    ...est,
    low: round(Math.max(0, est.low * factor)),
    mode: round(Math.max(0, est.mode * factor)),
    high: round(Math.max(0, est.high * factor))
  };
}

function multiplyEstimates(a: ThreePointEstimate, b: ThreePointEstimate): ThreePointEstimate {
  return {
    low: round(a.low * b.low),
    mode: round(a.mode * b.mode),
    high: round(a.high * b.high),
    confidence: Math.min(a.confidence, b.confidence),
    enabled: true
  };
}

/** Approximate P(TC > RS) from two PERT triples (used only for display fields). */
function approximateVulnerability(
  tc: ThreePointEstimate,
  rs: ThreePointEstimate
): ThreePointEstimate {
  const meanTc = (tc.low + 4 * tc.mode + tc.high) / 6;
  const meanRs = (rs.low + 4 * rs.mode + rs.high) / 6;
  const sdTc = Math.max(0.5, (tc.high - tc.low) / 6);
  const sdRs = Math.max(0.5, (rs.high - rs.low) / 6);
  const sd = Math.sqrt(sdTc * sdTc + sdRs * sdRs) || 1;
  const p = clamp(1 / (1 + Math.exp(-1.702 * ((meanTc - meanRs) / sd))), 0.01, 0.95);
  return makeEstimate(
    round(clamp(p * 0.45, 0.01, 0.9), 4),
    round(p, 4),
    round(clamp(p * 1.65, 0.02, 0.99), 4),
    4,
    true
  );
}

/** Anchor a risk-tolerance ladder to a statutory ceiling in scenario units. */
export function toleranceFromCeiling(
  ceiling: number,
  factors: [number, number, number, number, number] = TOLERANCE_FACTORS,
  targetPercentile = 95
): RiskToleranceScale {
  return {
    veryLowMax: Math.round(ceiling * factors[0]),
    lowMax: Math.round(ceiling * factors[1]),
    moderateMax: Math.round(ceiling * factors[2]),
    significantMax: Math.round(ceiling * factors[3]),
    highMax: Math.round(ceiling * factors[4]),
    targetPercentile
  };
}

/** Highest Schedule penalty expressed in a statutory reference string. */
export function ceilingFromReference(reference: string | undefined): number | null {
  if (!reference) return null;
  const matches = [...reference.matchAll(/₹\s*([\d,.]+)\s*(cr|crore|crores|lakh|lakhs|bn|billion|mn|million)?/gi)];
  if (matches.length === 0) return null;
  let best = 0;
  for (const match of matches) {
    const value = Number(match[1].replace(/,/g, ''));
    if (!Number.isFinite(value)) continue;
    const unit = (match[2] || '').toLowerCase();
    const multiplier = unit.startsWith('cr')
      ? 1e7
      : unit.startsWith('lakh')
      ? 1e5
      : unit.startsWith('bn') || unit.startsWith('billion')
      ? 1e9
      : unit.startsWith('mn') || unit.startsWith('million')
      ? 1e6
      : 1;
    best = Math.max(best, value * multiplier);
  }
  return best > 0 ? best : null;
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 72);
}

function threatEffectFromLabel(label: string | undefined): FairScenario['threatEffect'] {
  const value = (label || '').toLowerCase();
  if (value.includes('confidentiality') && value.includes('integrity')) return 'All';
  if (value.includes('availability') && value.includes('integrity')) return 'All';
  if (value.includes('confidentiality')) return 'Confidentiality';
  if (value.includes('integrity')) return 'Integrity';
  if (value.includes('availability')) return 'Availability';
  return 'All';
}

/* -------------------------------------------------------------------------- */
/* Compact DPDP conversion                                                    */
/* -------------------------------------------------------------------------- */

function compactEstimate(
  raw: any,
  path: string,
  warnings: string[],
  options: { percentage?: boolean } = {}
): ThreePointEstimate {
  if (!raw || typeof raw !== 'object') {
    warnings.push(`${path} missing; defaulted to a zero estimate.`);
    return zeroEstimate();
  }
  let low = toNumber(raw.low ?? raw.min, 0);
  let mode = toNumber(raw.mode ?? raw.mostLikely ?? raw.ml, 0);
  let high = toNumber(raw.high ?? raw.max, 0);

  if (options.percentage) {
    const maxAbs = Math.max(Math.abs(low), Math.abs(mode), Math.abs(high));
    if (maxAbs > 0 && maxAbs <= 1) {
      low *= 100;
      mode *= 100;
      high *= 100;
    }
  }

  if (high < low) {
    warnings.push(`${path} had high < low; bounds were swapped.`);
    [low, high] = [high, low];
  }
  if (mode < low || mode > high) {
    warnings.push(`${path} mode fell outside [low, high]; it was clamped.`);
    mode = clamp(mode, low, high);
  }

  const confidence =
    typeof raw.confidence === 'number'
      ? clamp(raw.confidence, 1, 10)
      : CONFIDENCE_BY_LABEL[String(raw.confidence || '').toLowerCase()] || 4;

  const enabled =
    raw.enabled === false
      ? false
      : options.percentage
      ? true
      : high > 0 || mode > 0 || low > 0;

  return makeEstimate(low, mode, high, confidence, enabled);
}

function compactLoss(
  raw: any,
  path: string,
  warnings: string[]
): ThreePointEstimate {
  return compactEstimate(raw, path, warnings, {});
}

function buildCompactBranch(
  parameters: any,
  profile: DpdpProfile,
  path: string,
  warnings: string[]
): FairModelBranch {
  if (!parameters || typeof parameters !== 'object') {
    throw new ScenarioImportError(`Missing fair_parameters at ${path}.`);
  }

  const cf = compactEstimate(parameters.CF, `${path}.CF`, warnings);
  const poa = compactEstimate(parameters.PoA, `${path}.PoA`, warnings);
  const tc = compactEstimate(parameters.TCap, `${path}.TCap`, warnings, { percentage: true });
  const rs = compactEstimate(parameters.RS, `${path}.RS`, warnings, { percentage: true });
  const tef = multiplyEstimates(cf, poa);
  const vuln = approximateVulnerability(tc, rs);

  const plmSource = parameters.PLM?.breakdown || {};
  const slmSource = parameters.SLM?.breakdown || {};

  const productivity = compactLoss(plmSource.productivity, `${path}.PLM.productivity`, warnings);
  const response = compactLoss(plmSource.response, `${path}.PLM.response`, warnings);
  const replacement = compactLoss(plmSource.replacement, `${path}.PLM.replacement`, warnings);
  const fines = compactLoss(
    slmSource.fines_and_judgments ?? slmSource.finesAndJudgments,
    `${path}.SLM.fines_and_judgments`,
    warnings
  );
  const reputation = compactLoss(
    slmSource.reputation_and_churn ?? slmSource.reputationAndChurn,
    `${path}.SLM.reputation_and_churn`,
    warnings
  );
  const competitive = compactLoss(
    slmSource.competitive_advantage ?? slmSource.competitiveAdvantage,
    `${path}.SLM.competitive_advantage`,
    warnings
  );

  const slefMode = toNumber(parameters.slef ?? parameters.SLEF, profile.slefPct);
  const slef = makeEstimate(
    clamp(slefMode - 15, 1, 98),
    clamp(slefMode, 1, 98),
    clamp(slefMode + 15, 1, 99),
    3,
    true
  );

  return {
    lef: {
      useDirectLef: false,
      directLef: multiplyEstimates(tef, vuln),
      useDirectTef: false,
      directTef: tef,
      contactFrequency: cf,
      probabilityOfAction: poa,
      useDirectVuln: false,
      directVuln: vuln,
      threatCapability: tc,
      resistanceStrength: rs
    },
    primaryLoss: {
      productivity,
      response,
      replacement,
      finesAndJudgements: zeroEstimate(),
      competitiveAdvantage: zeroEstimate(),
      reputation: zeroEstimate()
    },
    secondaryLossEventFreq: slef,
    secondaryLoss: {
      productivity: zeroEstimate(),
      response: zeroEstimate(),
      replacement: zeroEstimate(),
      finesAndJudgements: fines,
      competitiveAdvantage: competitive,
      reputation
    },
    operationalLoss: {
      serviceDowntimeHours: makeEstimate(
        profile.operations.downtime[0],
        profile.operations.downtime[1],
        profile.operations.downtime[2],
        3,
        true
      ),
      dataRecordsLoss: makeEstimate(
        profile.operations.records[0],
        profile.operations.records[1],
        profile.operations.records[2],
        3,
        true
      )
    }
  };
}

function applyCompactControls(
  branch: FairModelBranch,
  controls: CompactControl[],
  path: string,
  warnings: string[]
): { branch: FairModelBranch; annualCost: number } {
  let rsDelta = 0;
  let plmDelta = 0;
  let annualCost = 0;

  for (const control of controls || []) {
    const delta = toNumber(control.delta_pct, 0);
    const cost = toNumber(control.annual_cost, 0);
    annualCost += cost;
    const target = String(control.target_node || '').toUpperCase();
    if (target === 'RS') {
      rsDelta += delta;
    } else if (target === 'PLM') {
      plmDelta += delta;
    } else if (target) {
      warnings.push(
        `${path}: control “${control.name || target}” targets ${target}; only RS and PLM adjustments are auto-applied.`
      );
    }
  }

  const next: FairModelBranch = JSON.parse(JSON.stringify(branch));

  if (rsDelta !== 0) {
    const factor = 1 + rsDelta;
    next.lef.resistanceStrength = makeEstimate(
      clamp(next.lef.resistanceStrength.low * factor, 0, 99.9),
      clamp(next.lef.resistanceStrength.mode * factor, 0, 99.9),
      clamp(next.lef.resistanceStrength.high * factor, 0, 99.9),
      next.lef.resistanceStrength.confidence,
      true
    );
  }

  if (plmDelta !== 0) {
    const factor = Math.max(0, 1 + plmDelta);
    for (const key of [
      'productivity',
      'response',
      'replacement',
      'finesAndJudgements',
      'competitiveAdvantage',
      'reputation'
    ] as const) {
      next.primaryLoss[key] = scaleEstimate(next.primaryLoss[key], factor);
    }
  }

  const vuln = approximateVulnerability(next.lef.threatCapability, next.lef.resistanceStrength);
  next.lef.directVuln = vuln;
  next.lef.directLef = multiplyEstimates(next.lef.directTef, vuln);

  return { branch: next, annualCost };
}

function convertCompactScenario(
  raw: any,
  index: number,
  warnings: string[]
): FairScenario {
  const path = `scenarios[${index}]`;
  const identifier = String(raw.id || `IMPORT-${index + 1}`);
  const profile =
    DPDP_PROFILES[identifier] ||
    ({
      ceilingInr:
        toNumber(raw.schedule_ceiling_inr, 0) ||
        ceilingFromReference(raw.statutory_reference) ||
        1_000_000_000,
      slefPct: 60,
      category: raw.category || 'Imported Scenario',
      slug: slugify(raw.title || identifier) || `imported-${index + 1}`,
      operations: { downtime: [4, 24, 96], records: [10, 100, 500] }
    } as DpdpProfile);

  const current = buildCompactBranch(raw.fair_parameters, profile, `${path}.fair_parameters`, warnings);
  const controls: CompactControl[] = Array.isArray(raw.proposed_controls)
    ? raw.proposed_controls
    : [];
  const proposedResult = applyCompactControls(current, controls, path, warnings);

  const title = raw.title || `Imported Scenario ${index + 1}`;
  const ceilingLabel =
    profile.ceilingInr >= 1e7
      ? `₹${round(profile.ceilingInr / 1e7, 2)} crore`
      : `₹${profile.ceilingInr.toLocaleString('en-IN')}`;
  const controlNote =
    controls.length > 0
      ? controls
          .map(control => {
            const delta = toNumber(control.delta_pct, 0);
            const cost = toNumber(control.annual_cost, 0);
            return `${control.name || control.target_node} (${control.target_node} ${
              delta >= 0 ? '+' : ''
            }${round(delta * 100, 1)}%, ₹${round(cost / 1e7, 2)} crore/yr)`;
          })
          .join('; ')
      : 'none modelled';

  const description = [
    `${title}. ${raw.effect || 'Privacy loss event'} affecting ${raw.asset || 'the data estate'}.`,
    raw.statutory_reference ? `Statutory anchor: ${raw.statutory_reference}.` : '',
    `The DPDP Act Schedule ceiling is ${ceilingLabel}; monetary estimates are INR and calibrated to that exposure.`,
    `Assumes ${profile.slefPct}% of primary incidents escalate into secondary sanctions, litigation, and churn.`,
    `Proposed controls: ${controlNote}.`,
    raw.insurable_ratio !== undefined
      ? `Indicative insurable share: ${round(toNumber(raw.insurable_ratio, 0) * 100, 0)}%.`
      : ''
  ]
    .filter(Boolean)
    .join(' ');

  const now = new Date().toISOString();

  return {
    id: `${identifier.toLowerCase()}-${profile.slug}`,
    name: `${identifier} · ${title}`,
    description,
    asset: raw.asset || 'Imported asset',
    threatCommunity: raw.threat_actor || 'Imported threat community',
    threatEffect: threatEffectFromLabel(raw.effect),
    status: 'Approved',
    category: profile.category,
    currency: '₹',
    unitScale: 1,
    unitLabel: '₹ (Exact)',
    simulationsCount: toNumber(raw.simulations_count, 10000),
    randomSeed: toNumber(raw.random_seed, 9200 + index + 1),
    riskTolerance: toleranceFromCeiling(profile.ceilingInr, TOLERANCE_FACTORS, 95),
    current,
    proposed: proposedResult.branch,
    hasProposed: true,
    proposedControlCost: proposedResult.annualCost,
    createdAt: raw.createdAt || now,
    updatedAt: raw.updatedAt || now,
    regulatory: {
      statutory_reference: raw.statutory_reference,
      ceiling_inr: profile.ceilingInr,
      insurable_ratio: raw.insurable_ratio
    }
  } as FairScenario;
}

/* -------------------------------------------------------------------------- */
/* Native scenario normalization                                              */
/* -------------------------------------------------------------------------- */

function normalizeEstimate(
  raw: any,
  fallback: ThreePointEstimate,
  path: string,
  warnings: string[]
): ThreePointEstimate {
  if (!raw || typeof raw !== 'object') {
    if (raw !== undefined) warnings.push(`${path} was not an object; a default estimate was used.`);
    return { ...fallback };
  }
  let low = toNumber(raw.low, fallback.low);
  let mode = toNumber(raw.mode, fallback.mode);
  let high = toNumber(raw.high, fallback.high);
  if (low < 0) {
    warnings.push(`${path}.low was negative; set to 0.`);
    low = 0;
  }
  if (high < low) {
    warnings.push(`${path}.high was below low; bounds were swapped.`);
    [low, high] = [high, low];
  }
  if (mode < low || mode > high) {
    warnings.push(`${path}.mode was outside [low, high]; it was clamped.`);
    mode = clamp(mode, low, high);
  }
  return {
    low: round(low),
    mode: round(mode),
    high: round(high),
    confidence: clamp(toNumber(raw.confidence, fallback.confidence || 4), 1, 10),
    enabled: raw.enabled === undefined ? fallback.enabled !== false : raw.enabled !== false,
    distributionType: raw.distributionType || fallback.distributionType
  };
}

function normalizeBranch(
  raw: any,
  fallback: FairModelBranch,
  path: string,
  warnings: string[]
): FairModelBranch {
  const source = raw && typeof raw === 'object' ? raw : {};
  const lefSource = source.lef && typeof source.lef === 'object' ? source.lef : {};

  return {
    lef: {
      useDirectLef:
        lefSource.useDirectLef === undefined ? fallback.lef.useDirectLef : !!lefSource.useDirectLef,
      directLef: normalizeEstimate(
        lefSource.directLef,
        fallback.lef.directLef,
        `${path}.lef.directLef`,
        warnings
      ),
      useDirectTef:
        lefSource.useDirectTef === undefined ? fallback.lef.useDirectTef : !!lefSource.useDirectTef,
      directTef: normalizeEstimate(
        lefSource.directTef,
        fallback.lef.directTef,
        `${path}.lef.directTef`,
        warnings
      ),
      contactFrequency: normalizeEstimate(
        lefSource.contactFrequency,
        fallback.lef.contactFrequency,
        `${path}.lef.contactFrequency`,
        warnings
      ),
      probabilityOfAction: normalizeEstimate(
        lefSource.probabilityOfAction,
        fallback.lef.probabilityOfAction,
        `${path}.lef.probabilityOfAction`,
        warnings
      ),
      useDirectVuln:
        lefSource.useDirectVuln === undefined ? fallback.lef.useDirectVuln : !!lefSource.useDirectVuln,
      directVuln: normalizeEstimate(
        lefSource.directVuln,
        fallback.lef.directVuln,
        `${path}.lef.directVuln`,
        warnings
      ),
      threatCapability: normalizeEstimate(
        lefSource.threatCapability,
        fallback.lef.threatCapability,
        `${path}.lef.threatCapability`,
        warnings
      ),
      resistanceStrength: normalizeEstimate(
        lefSource.resistanceStrength,
        fallback.lef.resistanceStrength,
        `${path}.lef.resistanceStrength`,
        warnings
      )
    },
    primaryLoss: {
      productivity: normalizeEstimate(
        source.primaryLoss?.productivity,
        fallback.primaryLoss.productivity,
        `${path}.primaryLoss.productivity`,
        warnings
      ),
      response: normalizeEstimate(
        source.primaryLoss?.response,
        fallback.primaryLoss.response,
        `${path}.primaryLoss.response`,
        warnings
      ),
      replacement: normalizeEstimate(
        source.primaryLoss?.replacement,
        fallback.primaryLoss.replacement,
        `${path}.primaryLoss.replacement`,
        warnings
      ),
      finesAndJudgements: normalizeEstimate(
        source.primaryLoss?.finesAndJudgements,
        fallback.primaryLoss.finesAndJudgements,
        `${path}.primaryLoss.finesAndJudgements`,
        warnings
      ),
      competitiveAdvantage: normalizeEstimate(
        source.primaryLoss?.competitiveAdvantage,
        fallback.primaryLoss.competitiveAdvantage,
        `${path}.primaryLoss.competitiveAdvantage`,
        warnings
      ),
      reputation: normalizeEstimate(
        source.primaryLoss?.reputation,
        fallback.primaryLoss.reputation,
        `${path}.primaryLoss.reputation`,
        warnings
      )
    },
    secondaryLossEventFreq: normalizeEstimate(
      source.secondaryLossEventFreq,
      fallback.secondaryLossEventFreq,
      `${path}.secondaryLossEventFreq`,
      warnings
    ),
    secondaryLoss: {
      productivity: normalizeEstimate(
        source.secondaryLoss?.productivity,
        fallback.secondaryLoss.productivity,
        `${path}.secondaryLoss.productivity`,
        warnings
      ),
      response: normalizeEstimate(
        source.secondaryLoss?.response,
        fallback.secondaryLoss.response,
        `${path}.secondaryLoss.response`,
        warnings
      ),
      replacement: normalizeEstimate(
        source.secondaryLoss?.replacement,
        fallback.secondaryLoss.replacement,
        `${path}.secondaryLoss.replacement`,
        warnings
      ),
      finesAndJudgements: normalizeEstimate(
        source.secondaryLoss?.finesAndJudgements,
        fallback.secondaryLoss.finesAndJudgements,
        `${path}.secondaryLoss.finesAndJudgements`,
        warnings
      ),
      competitiveAdvantage: normalizeEstimate(
        source.secondaryLoss?.competitiveAdvantage,
        fallback.secondaryLoss.competitiveAdvantage,
        `${path}.secondaryLoss.competitiveAdvantage`,
        warnings
      ),
      reputation: normalizeEstimate(
        source.secondaryLoss?.reputation,
        fallback.secondaryLoss.reputation,
        `${path}.secondaryLoss.reputation`,
        warnings
      )
    },
    operationalLoss: {
      serviceDowntimeHours: normalizeEstimate(
        source.operationalLoss?.serviceDowntimeHours,
        fallback.operationalLoss.serviceDowntimeHours,
        `${path}.operationalLoss.serviceDowntimeHours`,
        warnings
      ),
      dataRecordsLoss: normalizeEstimate(
        source.operationalLoss?.dataRecordsLoss,
        fallback.operationalLoss.dataRecordsLoss,
        `${path}.operationalLoss.dataRecordsLoss`,
        warnings
      )
    }
  };
}

function normalizeTolerance(
  raw: any,
  fallbackCeiling: number,
  path: string,
  warnings: string[]
): RiskToleranceScale {
  if (!raw || typeof raw !== 'object') {
    warnings.push(`${path}.riskTolerance was missing; anchored to an inferred statutory ceiling.`);
    return toleranceFromCeiling(fallbackCeiling);
  }
  const values = [
    toNumber(raw.veryLowMax, 0),
    toNumber(raw.lowMax, 0),
    toNumber(raw.moderateMax, 0),
    toNumber(raw.significantMax, 0),
    toNumber(raw.highMax, 0)
  ];
  if (values.some(v => v <= 0) || values.some((v, i) => i > 0 && v <= values[i - 1])) {
    warnings.push(`${path}.riskTolerance was not strictly increasing; a ceiling-anchored ladder was used.`);
    return toleranceFromCeiling(fallbackCeiling);
  }
  return {
    veryLowMax: values[0],
    lowMax: values[1],
    moderateMax: values[2],
    significantMax: values[3],
    highMax: values[4],
    targetPercentile: clamp(toNumber(raw.targetPercentile, 95), 50, 99.9)
  };
}

function normalizeNativeScenario(
  raw: any,
  index: number,
  warnings: string[]
): FairScenario {
  const path = `scenarios[${index}]`;
  if (!raw || typeof raw !== 'object') {
    throw new ScenarioImportError(`${path} is not an object.`);
  }
  if (!raw.current || typeof raw.current !== 'object') {
    throw new ScenarioImportError(
      `${path} is missing the Open FAIR “current” branch.`,
      [`${path}.current is required.`]
    );
  }

  const defaultBranch: FairModelBranch = {
    lef: {
      useDirectLef: false,
      directLef: { low: 0.2, mode: 1, high: 3, confidence: 4, enabled: true },
      useDirectTef: false,
      directTef: { low: 2, mode: 6, high: 15, confidence: 4, enabled: true },
      contactFrequency: { low: 2, mode: 6, high: 18, confidence: 4, enabled: true },
      probabilityOfAction: { low: 0.1, mode: 0.3, high: 0.6, confidence: 4, enabled: true },
      useDirectVuln: false,
      directVuln: { low: 0.05, mode: 0.2, high: 0.5, confidence: 4, enabled: true },
      threatCapability: { low: 40, mode: 60, high: 85, confidence: 4, enabled: true },
      resistanceStrength: { low: 45, mode: 65, high: 85, confidence: 4, enabled: true }
    },
    primaryLoss: {
      productivity: { low: 100000, mode: 500000, high: 2000000, confidence: 4, enabled: true },
      response: { low: 100000, mode: 400000, high: 1500000, confidence: 4, enabled: true },
      replacement: { low: 0, mode: 50000, high: 200000, confidence: 4, enabled: false },
      finesAndJudgements: { low: 0, mode: 0, high: 0, confidence: 4, enabled: false },
      competitiveAdvantage: { low: 0, mode: 0, high: 0, confidence: 4, enabled: false },
      reputation: { low: 0, mode: 0, high: 0, confidence: 4, enabled: false }
    },
    secondaryLossEventFreq: { low: 40, mode: 60, high: 85, confidence: 3, enabled: true },
    secondaryLoss: {
      productivity: { low: 0, mode: 0, high: 0, confidence: 4, enabled: false },
      response: { low: 50000, mode: 200000, high: 800000, confidence: 4, enabled: true },
      replacement: { low: 0, mode: 0, high: 0, confidence: 4, enabled: false },
      finesAndJudgements: { low: 500000, mode: 5000000, high: 50000000, confidence: 2, enabled: true },
      competitiveAdvantage: { low: 0, mode: 0, high: 0, confidence: 4, enabled: false },
      reputation: { low: 100000, mode: 1000000, high: 10000000, confidence: 2, enabled: true }
    },
    operationalLoss: {
      serviceDowntimeHours: { low: 2, mode: 12, high: 48, confidence: 3, enabled: true },
      dataRecordsLoss: { low: 1, mode: 25, high: 250, confidence: 3, enabled: true }
    }
  };

  const current = normalizeBranch(raw.current, defaultBranch, `${path}.current`, warnings);

  let proposed: FairModelBranch;
  if (raw.proposed && typeof raw.proposed === 'object') {
    proposed = normalizeBranch(raw.proposed, current, `${path}.proposed`, warnings);
  } else {
    proposed = JSON.parse(JSON.stringify(current));
    warnings.push(`${path} had no “proposed” branch; baseline was duplicated for comparison.`);
  }

  const hasProposed = raw.hasProposed === undefined ? raw.proposed !== undefined : !!raw.hasProposed;
  const scheduleCeiling =
    toNumber(raw.regulatory?.ceiling_inr, 0) ||
    toNumber(raw.statutory_ceiling_inr, 0) ||
    ceilingFromReference(raw.regulatory?.statutory_reference) ||
    ceilingFromReference(raw.statutory_reference) ||
    Math.max(
      proposed.secondaryLoss.finesAndJudgements.high,
      current.secondaryLoss.finesAndJudgements.high,
      1_000_000
    );

  const name = String(raw.name || raw.title || `Imported Scenario ${index + 1}`);
  const id = String(raw.id || slugify(name) || `imported-scenario-${index + 1}`);
  const now = new Date().toISOString();
  const unitScale = toNumber(raw.unitScale, 1) || 1;
  const currency = String(raw.currency || '₹');

  return {
    ...raw,
    id,
    name,
    description: String(raw.description || `${name} imported from an Open FAIR JSON payload.`),
    asset: String(raw.asset || 'Unspecified asset'),
    threatCommunity: String(raw.threatCommunity || 'Unspecified threat community'),
    threatEffect: (['Confidentiality', 'Integrity', 'Availability', 'All'] as const).includes(
      raw.threatEffect
    )
      ? raw.threatEffect
      : 'All',
    status: (['Draft', 'Approved', 'Archived'] as const).includes(raw.status)
      ? raw.status
      : 'Draft',
    category: String(raw.category || 'Imported Scenario'),
    currency,
    unitScale,
    unitLabel: String(raw.unitLabel || unitLabelFor(currency, unitScale)),
    simulationsCount: clamp(Math.round(toNumber(raw.simulationsCount, 10000)), 100, 250000),
    randomSeed: toNumber(raw.randomSeed, 9100 + index + 1),
    riskTolerance: normalizeTolerance(
      raw.riskTolerance,
      scheduleCeiling / unitScale,
      path,
      warnings
    ),
    current,
    proposed,
    hasProposed,
    proposedControlCost: Math.max(0, toNumber(raw.proposedControlCost, 0)),
    createdAt: raw.createdAt || now,
    updatedAt: raw.updatedAt || now
  } as FairScenario;
}

/* -------------------------------------------------------------------------- */
/* Public API                                                                 */
/* -------------------------------------------------------------------------- */

function isCompactScenario(value: any): boolean {
  return !!value && typeof value === 'object' && !!value.fair_parameters;
}

export function parseScenarioPayload(text: string): ScenarioImportResult {
  let root: any;
  try {
    root = JSON.parse(text);
  } catch (error) {
    throw new ScenarioImportError(
      'The file is not valid JSON.',
      [error instanceof Error ? error.message : String(error)]
    );
  }

  if (!root || typeof root !== 'object') {
    throw new ScenarioImportError('The payload must be a JSON object or array of scenarios.');
  }

  let candidates: any[];
  let sourceFormat: ScenarioPackMeta['sourceFormat'];
  let envelope: any = {};

  if (Array.isArray(root)) {
    candidates = root;
    sourceFormat = 'native-array';
  } else if (Array.isArray(root.scenarios)) {
    candidates = root.scenarios;
    envelope = root;
    sourceFormat = candidates.some(isCompactScenario) ? 'compact-pack' : 'native-pack';
  } else if (isCompactScenario(root)) {
    candidates = [root];
    sourceFormat = 'compact-scenario';
  } else if (root.current && typeof root.current === 'object') {
    candidates = [root];
    sourceFormat = 'native-scenario';
  } else {
    throw new ScenarioImportError(
      'No scenarios found. Expected a native scenario (current/proposed), an array, or an envelope with a “scenarios” array.',
      ['Root object has neither “scenarios”, “current”, nor “fair_parameters”.']
    );
  }

  if (candidates.length === 0) {
    throw new ScenarioImportError('The payload contains an empty scenario list.');
  }

  const warnings: string[] = [];
  const scenarios: FairScenario[] = [];
  const seen = new Set<string>();

  candidates.forEach((candidate, index) => {
    const scenario = isCompactScenario(candidate)
      ? convertCompactScenario(candidate, index, warnings)
      : normalizeNativeScenario(candidate, index, warnings);

    if (seen.has(scenario.id)) {
      warnings.push(`Duplicate id “${scenario.id}” was skipped (first definition wins).`);
      return;
    }
    seen.add(scenario.id);
    scenarios.push(scenario);
  });

  if (scenarios.length === 0) {
    throw new ScenarioImportError('No importable scenarios remained after validation.');
  }

  const first = candidates[0] || {};
  const meta: ScenarioPackMeta = {
    schemaVersion: String(
      envelope.schema_version || envelope.schemaVersion || 'quantriskscale.openfair.v3'
    ),
    framework: String(envelope.framework || 'Open FAIR (O-RT / O-RA)'),
    regulatoryAnchor: String(
      envelope.regulatory_anchor ||
        envelope.regulatoryAnchor ||
        (DPDP_PROFILES[String(first.id)] ? DPDP_ACT_2023 : 'Not specified')
    ),
    currency: String(
      envelope.currency_symbol ||
        envelope.currency ||
        scenarios[0].currency ||
        '₹'
    ),
    unitScale: toNumber(envelope.unit_scale, scenarios[0].unitScale || 1),
    scenarioCount: scenarios.length,
    sourceFormat
  };

  return { scenarios, warnings, meta };
}

/** Load the Schedule-anchored DPDP Act, 2023 pack shipped with the app. */
export async function loadBundledDpdpPack(): Promise<ScenarioImportResult> {
  const base = import.meta.env.BASE_URL || '/';
  const url = `${base}scenarios/dpdp/dpdp-act-2023.pack.json`.replace(/\/{2,}/g, '/');
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) {
    throw new ScenarioImportError(
      `Bundled DPDP pack could not be loaded (HTTP ${response.status}).`,
      [url]
    );
  }
  return parseScenarioPayload(await response.text());
}
