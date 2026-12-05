import {
  FairModelBranch,
  FairScenario,
  SimulationResult,
  ThreePointEstimate,
  BranchCalculationSummary
} from '../types/fair';
import { samplePert, SeededRandom } from './distributions';
import { convertFromUsd } from './currency';

/* -------------------------------------------------------------------------- */
/*  Leaf variable registry                                                    */
/* -------------------------------------------------------------------------- */

export type BranchKey = 'current' | 'proposed';

export type LeafVariableKey =
  | 'DirectLEF'
  | 'DirectTEF'
  | 'CF'
  | 'PoA'
  | 'DirectVuln'
  | 'TC'
  | 'RS'
  | 'PLM_Prod'
  | 'PLM_Resp'
  | 'PLM_Repl'
  | 'PLM_Fine'
  | 'PLM_Comp'
  | 'PLM_Repu'
  | 'SLEF'
  | 'SLM_Prod'
  | 'SLM_Resp'
  | 'SLM_Repl'
  | 'SLM_Fine'
  | 'SLM_Comp'
  | 'SLM_Repu'
  | 'Downtime'
  | 'DataLost';

export interface VariableMeta {
  key: LeafVariableKey;
  label: string;
  short: string;
  group: 'Frequency' | 'Vulnerability' | 'Primary Loss' | 'Secondary Loss' | 'Operational';
  unit: 'perYear' | 'fraction' | 'percent' | 'currency' | 'hours' | 'records';
  description: string;
  aiAnchorHint?: string;
}

export const LEAF_VARIABLE_META: Record<LeafVariableKey, VariableMeta> = {
  DirectLEF: {
    key: 'DirectLEF',
    label: 'Direct Loss Event Frequency',
    short: 'LEF',
    group: 'Frequency',
    unit: 'perYear',
    description: 'Annual rate of loss events entered directly, bypassing TEF × Vulnerability decomposition.',
    aiAnchorHint: 'A direct LEF is usually preferable only when you have calibrated telemetry from the last 24 months.'
  },
  DirectTEF: {
    key: 'DirectTEF',
    label: 'Direct Threat Event Frequency',
    short: 'TEF',
    group: 'Frequency',
    unit: 'perYear',
    description: 'Annual rate of threat contact events entered directly instead of CF × PoA.',
    aiAnchorHint: 'Direct TEF skips the action-probability decomposition; use it when contact telemetry is reliable.'
  },
  CF: {
    key: 'CF',
    label: 'Contact Frequency',
    short: 'CF',
    group: 'Frequency',
    unit: 'perYear',
    description: 'How often a threat community probes or encounters the asset boundary each year.',
    aiAnchorHint: 'Internet-facing assets are typically contacted orders of magnitude more often than internal segmentation assumes.'
  },
  PoA: {
    key: 'PoA',
    label: 'Probability of Action',
    short: 'PoA',
    group: 'Frequency',
    unit: 'fraction',
    description: 'Likelihood (0–1) that a threat actor acts once contact occurs, driven by perceived reward vs. effort.',
    aiAnchorHint: 'PoA above 0.85 is rare: it implies near-certain exploitation on every contact. Verify against incident telemetry.'
  },
  DirectVuln: {
    key: 'DirectVuln',
    label: 'Direct Vulnerability',
    short: 'Vuln',
    group: 'Vulnerability',
    unit: 'fraction',
    description: 'Probability (0–1) that a threat event becomes a loss event, entered directly instead of TC vs. RS.',
    aiAnchorHint: 'Direct vulnerability should be evidence-based (pen-test success rate), not a control gap guess.'
  },
  TC: {
    key: 'TC',
    label: 'Threat Capability',
    short: 'TC',
    group: 'Vulnerability',
    unit: 'percent',
    description: 'Relative capability score (0–100) of the threat community against this asset.',
    aiAnchorHint: 'Capability is a property of the threat community, not your defenses. Do not lower it to model better controls.'
  },
  RS: {
    key: 'RS',
    label: 'Resistance Strength',
    short: 'RS',
    group: 'Vulnerability',
    unit: 'percent',
    description: 'Control strength score (0–100) opposing threat capability. Raising RS is how preventive controls enter FAIR.',
    aiAnchorHint: 'Resistance Strength should map to verified control efficacy, not budget spent. Anchor the mode to the weakest tested layer.'
  },
  PLM_Prod: {
    key: 'PLM_Prod',
    label: 'Primary Productivity Loss',
    short: 'Productivity',
    group: 'Primary Loss',
    unit: 'currency',
    description: 'Downtime and labor disruption directly halting revenue-generating work.',
    aiAnchorHint: 'Productivity loss is bounded by gross margin at risk, not gross revenue.'
  },
  PLM_Resp: {
    key: 'PLM_Resp',
    label: 'Primary Response Costs',
    short: 'Response',
    group: 'Primary Loss',
    unit: 'currency',
    description: 'Forensics, legal counsel, crisis PR and incident remediation fees borne directly.',
    aiAnchorHint: 'Response cost high anchors are frequently under-estimated; breach counsel alone often exceeds the mode.'
  },
  PLM_Repl: {
    key: 'PLM_Repl',
    label: 'Primary Replacement Costs',
    short: 'Replacement',
    group: 'Primary Loss',
    unit: 'currency',
    description: 'Capital cost to rebuild or replace compromised systems, data and code.',
    aiAnchorHint: 'Replacement includes re-implementation labor and migration risk, not just hardware list price.'
  },
  PLM_Fine: {
    key: 'PLM_Fine',
    label: 'Primary Fines & Judgements',
    short: 'Fines',
    group: 'Primary Loss',
    unit: 'currency',
    description: 'Regulatory fines and contractual penalties paid directly by the organization.',
    aiAnchorHint: 'Anchor fines to the actual regulatory regime and revenue base, not generic industry averages.'
  },
  PLM_Comp: {
    key: 'PLM_Comp',
    label: 'Primary Competitive Advantage',
    short: 'Competitive',
    group: 'Primary Loss',
    unit: 'currency',
    description: 'Loss of trade secrets, IP or strategic differentiation.',
    aiAnchorHint: 'Competitive loss is deferred revenue erosion; align it to a multi-year margin view.'
  },
  PLM_Repu: {
    key: 'PLM_Repu',
    label: 'Primary Reputation Damage',
    short: 'Reputation',
    group: 'Primary Loss',
    unit: 'currency',
    description: 'Immediate market capitalization and client contract impact.',
    aiAnchorHint: 'Reputation loss is highly fat-tailed. Keep the high anchor generous relative to the mode.'
  },
  SLEF: {
    key: 'SLEF',
    label: 'Secondary Loss Event Frequency',
    short: 'SLEF',
    group: 'Secondary Loss',
    unit: 'percent',
    description: 'Percentage of primary events that cascade into secondary stakeholder loss.',
    aiAnchorHint: 'SLEF is a probability, not a frequency. Values above 40% imply most incidents become public and litigated.'
  },
  SLM_Prod: {
    key: 'SLM_Prod',
    label: 'Secondary Productivity Loss',
    short: '2° Productivity',
    group: 'Secondary Loss',
    unit: 'currency',
    description: 'Downstream productivity loss triggered by stakeholder reaction.',
    aiAnchorHint: 'Secondary productivity loss reflects customer and partner disruption, not internal downtime.'
  },
  SLM_Resp: {
    key: 'SLM_Resp',
    label: 'Secondary Response Costs',
    short: '2° Response',
    group: 'Secondary Loss',
    unit: 'currency',
    description: 'Class action defence, regulator response and public relations remediation.',
    aiAnchorHint: 'Secondary response scales with the number of affected stakeholders.'
  },
  SLM_Repl: {
    key: 'SLM_Repl',
    label: 'Secondary Replacement Costs',
    short: '2° Replacement',
    group: 'Secondary Loss',
    unit: 'currency',
    description: 'Credits, make-goods and replacement services owed to stakeholders.',
    aiAnchorHint: 'Secondary replacement is often capped by contract terms; model the cap explicitly.'
  },
  SLM_Fine: {
    key: 'SLM_Fine',
    label: 'Secondary Fines & Lawsuits',
    short: '2° Fines',
    group: 'Secondary Loss',
    unit: 'currency',
    description: 'Class actions and multi-jurisdiction regulator enforcement.',
    aiAnchorHint: 'This is usually the dominant tail driver for regulated industries. Validate against precedent settlements.'
  },
  SLM_Comp: {
    key: 'SLM_Comp',
    label: 'Secondary Competitive Loss',
    short: '2° Competitive',
    group: 'Secondary Loss',
    unit: 'currency',
    description: 'Long-term share loss following public stakeholder harm.',
    aiAnchorHint: 'Model competitive loss as a persistent margin haircut rather than a one-off charge.'
  },
  SLM_Repu: {
    key: 'SLM_Repu',
    label: 'Secondary Brand & Churn',
    short: '2° Churn',
    group: 'Secondary Loss',
    unit: 'currency',
    description: 'Client churn and increased cost of capital over multi-year horizons.',
    aiAnchorHint: 'Churn compounds; the high anchor should reflect a multi-year revenue loss, not a single quarter.'
  },
  Downtime: {
    key: 'Downtime',
    label: 'Service Downtime Hours',
    short: 'Downtime',
    group: 'Operational',
    unit: 'hours',
    description: 'Cumulative outage duration per loss event across critical services.',
    aiAnchorHint: 'Downtime anchors should reference real recovery-time objectives and tested failover.'
  },
  DataLost: {
    key: 'DataLost',
    label: 'Data Records Compromised',
    short: 'Records',
    group: 'Operational',
    unit: 'records',
    description: 'Sensitive records exposed per loss event (thousands of records).',
    aiAnchorHint: 'Records exposed is bounded by the dataset population you actually retain.'
  }
};

export const LEAF_VARIABLE_ORDER: LeafVariableKey[] = [
  'CF',
  'PoA',
  'TC',
  'RS',
  'DirectTEF',
  'DirectVuln',
  'DirectLEF',
  'PLM_Prod',
  'PLM_Resp',
  'PLM_Repl',
  'PLM_Fine',
  'PLM_Comp',
  'PLM_Repu',
  'SLEF',
  'SLM_Prod',
  'SLM_Resp',
  'SLM_Repl',
  'SLM_Fine',
  'SLM_Comp',
  'SLM_Repu',
  'Downtime',
  'DataLost'
];

/* -------------------------------------------------------------------------- */
/*  Branch getters / setters                                                  */
/* -------------------------------------------------------------------------- */

export function poaFraction(mode: number): number {
  if (!Number.isFinite(mode) || mode <= 0) return 0;
  return mode > 1 ? mode / 100 : mode;
}

const PRIMARY_FIELD: Partial<Record<LeafVariableKey, keyof FairModelBranch['primaryLoss']>> = {
  PLM_Prod: 'productivity',
  PLM_Resp: 'response',
  PLM_Repl: 'replacement',
  PLM_Fine: 'finesAndJudgements',
  PLM_Comp: 'competitiveAdvantage',
  PLM_Repu: 'reputation'
};

const SECONDARY_FIELD: Partial<Record<LeafVariableKey, keyof FairModelBranch['secondaryLoss']>> = {
  SLM_Prod: 'productivity',
  SLM_Resp: 'response',
  SLM_Repl: 'replacement',
  SLM_Fine: 'finesAndJudgements',
  SLM_Comp: 'competitiveAdvantage',
  SLM_Repu: 'reputation'
};

export function getLeafEstimate(branch: FairModelBranch, key: LeafVariableKey): ThreePointEstimate | null {
  const lef = branch.lef;
  switch (key) {
    case 'DirectLEF':
      return lef.directLef;
    case 'DirectTEF':
      return lef.directTef;
    case 'CF':
      return lef.contactFrequency;
    case 'PoA':
      return lef.probabilityOfAction;
    case 'DirectVuln':
      return lef.directVuln;
    case 'TC':
      return lef.threatCapability;
    case 'RS':
      return lef.resistanceStrength;
    case 'SLEF':
      return branch.secondaryLossEventFreq;
    case 'Downtime':
      return branch.operationalLoss.serviceDowntimeHours;
    case 'DataLost':
      return branch.operationalLoss.dataRecordsLoss;
    default:
      break;
  }
  const primaryField = PRIMARY_FIELD[key];
  if (primaryField) return branch.primaryLoss[primaryField];
  const secondaryField = SECONDARY_FIELD[key];
  if (secondaryField) return branch.secondaryLoss[secondaryField];
  return null;
}

export function isLeafActive(branch: FairModelBranch, key: LeafVariableKey): boolean {
  const lef = branch.lef;
  switch (key) {
    case 'DirectLEF':
      return lef.useDirectLef;
    case 'DirectTEF':
      return !lef.useDirectLef && lef.useDirectTef;
    case 'CF':
    case 'PoA':
      return !lef.useDirectLef && !lef.useDirectTef;
    case 'DirectVuln':
      return !lef.useDirectLef && lef.useDirectVuln;
    case 'TC':
    case 'RS':
      return !lef.useDirectLef && !lef.useDirectVuln;
    default:
      return true;
  }
}

function setLeafOnBranch(
  branch: FairModelBranch,
  key: LeafVariableKey,
  estimate: ThreePointEstimate
): FairModelBranch {
  const next: FairModelBranch = JSON.parse(JSON.stringify(branch));
  switch (key) {
    case 'DirectLEF':
      next.lef.directLef = estimate;
      return next;
    case 'DirectTEF':
      next.lef.directTef = estimate;
      return next;
    case 'CF':
      next.lef.contactFrequency = estimate;
      return next;
    case 'PoA':
      next.lef.probabilityOfAction = estimate;
      return next;
    case 'DirectVuln':
      next.lef.directVuln = estimate;
      return next;
    case 'TC':
      next.lef.threatCapability = estimate;
      return next;
    case 'RS':
      next.lef.resistanceStrength = estimate;
      return next;
    case 'SLEF':
      next.secondaryLossEventFreq = estimate;
      return next;
    case 'Downtime':
      next.operationalLoss.serviceDowntimeHours = estimate;
      return next;
    case 'DataLost':
      next.operationalLoss.dataRecordsLoss = estimate;
      return next;
    default:
      break;
  }
  const primaryField = PRIMARY_FIELD[key];
  if (primaryField) {
    next.primaryLoss[primaryField] = estimate;
    return next;
  }
  const secondaryField = SECONDARY_FIELD[key];
  if (secondaryField) {
    next.secondaryLoss[secondaryField] = estimate;
    return next;
  }
  return next;
}

export function updateLeafEstimate(
  scenario: FairScenario,
  branchKey: BranchKey,
  key: LeafVariableKey,
  estimate: ThreePointEstimate
): FairScenario {
  const next: FairScenario = JSON.parse(JSON.stringify(scenario));
  const patched = setLeafOnBranch(next[branchKey], key, normalizeEstimate(estimate, key));
  next[branchKey] = patched;
  next.updatedAt = new Date().toISOString();
  return next;
}

export function normalizeEstimate(
  estimate: ThreePointEstimate,
  key?: LeafVariableKey
): ThreePointEstimate {
  let { low, mode, high } = estimate;
  low = Number.isFinite(low) ? low : 0;
  mode = Number.isFinite(mode) ? mode : 0;
  high = Number.isFinite(high) ? high : 0;
  if (low > high) [low, high] = [high, low];
  mode = Math.max(low, Math.min(high, mode));

  if (key === 'PoA' || key === 'DirectVuln' || key === 'SLEF') {
    const cap = key === 'SLEF' ? 100 : 1;
    low = Math.max(0, Math.min(cap, low));
    high = Math.max(0, Math.min(cap, high));
    mode = Math.max(low, Math.min(high, mode));
  }
  if (key === 'TC' || key === 'RS') {
    low = Math.max(0, Math.min(100, low));
    high = Math.max(0, Math.min(100, high));
    mode = Math.max(low, Math.min(high, mode));
  }
  if (!['PoA', 'DirectVuln'].includes(key || '')) {
    low = Math.max(0, low);
    high = Math.max(0, high);
    mode = Math.max(0, mode);
  }

  return { ...estimate, low, mode, high };
}

/* -------------------------------------------------------------------------- */
/*  Aggregate estimates for the graph                                         */
/* -------------------------------------------------------------------------- */

function sumEstimates(estimates: ThreePointEstimate[]): ThreePointEstimate {
  return estimates.reduce<ThreePointEstimate>(
    (acc, e) => ({
      low: acc.low + e.low,
      mode: acc.mode + e.mode,
      high: acc.high + e.high,
      confidence: acc.confidence,
      distributionType: acc.distributionType
    }),
    { low: 0, mode: 0, high: 0, confidence: 4 }
  );
}

function multiplyEstimates(a: ThreePointEstimate, b: ThreePointEstimate): ThreePointEstimate {
  return {
    low: a.low * b.low,
    mode: a.mode * b.mode,
    high: a.high * b.high,
    confidence: Math.min(a.confidence || 4, b.confidence || 4)
  };
}

export interface DerivedGraphValues {
  tef: ThreePointEstimate;
  vulnProbability: number;
  lefMode: number;
  plm: ThreePointEstimate;
  slm: ThreePointEstimate;
  slefFraction: number;
  lm: ThreePointEstimate;
  aleMode: number;
}

const enabledForms = (forms: Record<string, ThreePointEstimate>): ThreePointEstimate[] =>
  Object.values(forms).filter(f => f && f.enabled !== false);

function normalCdf(z: number): number {
  // Abramowitz & Stegun approximation, accurate to ~1e-7
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const p =
    d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}

export function vulnProbability(tc: ThreePointEstimate, rs: ThreePointEstimate): number {
  const tcStd = Math.max(0.001, (tc.high - tc.low) / 3.2897);
  const rsStd = Math.max(0.001, (rs.high - rs.low) / 3.2897);
  const z = (tc.mode - rs.mode) / Math.sqrt(tcStd * tcStd + rsStd * rsStd);
  return Math.max(0, Math.min(1, normalCdf(z)));
}

export function deriveGraphValues(branch: FairModelBranch): DerivedGraphValues {
  const lef = branch.lef;
  const tef = lef.useDirectLef
    ? lef.directLef
    : lef.useDirectTef
    ? lef.directTef
    : multiplyEstimates(lef.contactFrequency, {
        ...lef.probabilityOfAction,
        low: poaFraction(lef.probabilityOfAction.low),
        mode: poaFraction(lef.probabilityOfAction.mode),
        high: poaFraction(lef.probabilityOfAction.high)
      });

  const vuln = lef.useDirectLef
    ? 1
    : lef.useDirectVuln
    ? poaFraction(lef.directVuln.mode)
    : vulnProbability(lef.threatCapability, lef.resistanceStrength);

  const lefMode = lef.useDirectLef ? lef.directLef.mode : tef.mode * vuln;

  const plm = sumEstimates(enabledForms(branch.primaryLoss as unknown as Record<string, ThreePointEstimate>));
  const slm = sumEstimates(enabledForms(branch.secondaryLoss as unknown as Record<string, ThreePointEstimate>));
  const slefFraction = Math.max(
    0,
    Math.min(1, branch.secondaryLossEventFreq.mode > 1 ? branch.secondaryLossEventFreq.mode / 100 : branch.secondaryLossEventFreq.mode)
  );

  const lm: ThreePointEstimate = {
    low: plm.low + slm.low * slefFraction,
    mode: plm.mode + slm.mode * slefFraction,
    high: plm.high + slm.high * slefFraction,
    confidence: 4
  };

  return {
    tef,
    vulnProbability: vuln,
    lefMode,
    plm,
    slm,
    slefFraction,
    lm,
    aleMode: lefMode * lm.mode
  };
}

/* -------------------------------------------------------------------------- */
/*  Beta-PERT sparkline                                                       */
/* -------------------------------------------------------------------------- */

export function buildPertSparkline(estimate: ThreePointEstimate, buckets = 26): number[] {
  const values: number[] = [];
  const random = new SeededRandom(424242);
  const draws = 180;
  for (let i = 0; i < draws; i++) {
    values.push(samplePert(estimate, () => random.next()));
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
    return new Array(buckets).fill(0);
  }
  const bins = new Array(buckets).fill(0);
  for (const v of values) {
    const idx = Math.min(buckets - 1, Math.floor(((v - min) / (max - min)) * buckets));
    bins[idx] += 1;
  }
  const peak = Math.max(...bins, 1);
  return bins.map(b => b / peak);
}

/* -------------------------------------------------------------------------- */
/*  Sanity checks                                                             */
/* -------------------------------------------------------------------------- */

export interface SanityFinding {
  id: string;
  severity: 'error' | 'warn' | 'info';
  title: string;
  detail: string;
}

function checkEstimate(
  findings: SanityFinding[],
  meta: VariableMeta,
  estimate: ThreePointEstimate
) {
  const { low, mode, high } = estimate;
  if (low > mode || mode > high) {
    findings.push({
      id: `order-${meta.key}`,
      severity: 'error',
      title: `${meta.short}: percentile ordering violated`,
      detail: `${meta.label} has Low ${low}, Mode ${mode}, High ${high}. Low ≤ Mode ≤ High is required or the simulation will distort.`
    });
    return;
  }
  if (high > 0 && low >= 0 && high / Math.max(low, 0.0001) > 60 && mode > 0) {
    findings.push({
      id: `spread-${meta.key}`,
      severity: 'warn',
      title: `${meta.short}: implausibly wide interval`,
      detail: `High/Low ratio is ${(high / Math.max(low, 0.0001)).toFixed(0)}×. Extreme spreads usually mean the anchors mix different scenarios.`
    });
  }
  if (mode <= low || mode >= high) {
    findings.push({
      id: `edge-${meta.key}`,
      severity: 'info',
      title: `${meta.short}: mode sits on an anchor`,
      detail: `The most likely value equals a bound. Beta-PERT assumes the mode is interior; verify this is intentional.`
    });
  }
}

export function runSanityChecks(scenario: FairScenario, branchKey: BranchKey = 'current'): SanityFinding[] {
  const findings: SanityFinding[] = [];
  const branch = scenario[branchKey];
  const lef = branch.lef;

  if (lef.useDirectLef) {
    checkEstimate(findings, LEAF_VARIABLE_META.DirectLEF, lef.directLef);
  } else {
    if (lef.useDirectTef) {
      checkEstimate(findings, LEAF_VARIABLE_META.DirectTEF, lef.directTef);
    } else {
      checkEstimate(findings, LEAF_VARIABLE_META.CF, lef.contactFrequency);
      checkEstimate(findings, LEAF_VARIABLE_META.PoA, lef.probabilityOfAction);
      if (lef.probabilityOfAction.mode > 1) {
        findings.push({
          id: 'poa-scale',
          severity: 'warn',
          title: 'PoA is not on the 0–1 scale',
          detail: 'Probability of Action should be a fraction. Values above 1 will be interpreted as a percentage by some templates.'
        });
      }
    }
    if (lef.useDirectVuln) {
      checkEstimate(findings, LEAF_VARIABLE_META.DirectVuln, lef.directVuln);
    } else {
      checkEstimate(findings, LEAF_VARIABLE_META.TC, lef.threatCapability);
      checkEstimate(findings, LEAF_VARIABLE_META.RS, lef.resistanceStrength);
      if (lef.threatCapability.mode > lef.resistanceStrength.high) {
        findings.push({
          id: 'vuln-certain',
          severity: 'warn',
          title: 'Vulnerability is effectively certain',
          detail: `Threat Capability mode (${lef.threatCapability.mode}) exceeds the entire Resistance Strength range (high ${lef.resistanceStrength.high}). The model will treat every contact as a loss event.`
        });
      }
    }
  }

  for (const key of LEAF_VARIABLE_ORDER) {
    if (!isLeafActive(branch, key)) continue;
    if (key === 'DirectLEF' || key === 'DirectTEF' || key === 'CF' || key === 'PoA' || key === 'DirectVuln' || key === 'TC' || key === 'RS') {
      continue;
    }
    const est = getLeafEstimate(branch, key);
    if (est) checkEstimate(findings, LEAF_VARIABLE_META[key], est);
  }

  const primarySum = enabledForms(branch.primaryLoss as unknown as Record<string, ThreePointEstimate>).reduce(
    (a, f) => a + f.mode,
    0
  );
  const secondarySum = enabledForms(branch.secondaryLoss as unknown as Record<string, ThreePointEstimate>).reduce(
    (a, f) => a + f.mode,
    0
  );
  if (secondarySum > primarySum * 1.5 && secondarySum > 0) {
    findings.push({
      id: 'slm-gt-plm',
      severity: 'warn',
      title: 'Secondary loss dwarfs primary loss',
      detail: `Secondary loss modes total ${secondarySum.toLocaleString()} vs primary ${primarySum.toLocaleString()}. Confirm stakeholder cascade assumptions or the tail will dominate.`
    });
  }

  if (deriveGraphValues(branch).lefMode <= 0) {
    findings.push({
      id: 'lef-zero',
      severity: 'info',
      title: 'Loss event frequency is zero',
      detail: 'At least one frequency anchor is zero, so the simulated ALE will be zero. Raise the anchors if loss is possible.'
    });
  }

  if (scenario.hasProposed) {
    const proposed = scenario.proposed;
    if (proposed.lef.resistanceStrength.mode < lef.resistanceStrength.mode) {
      findings.push({
        id: 'controls-lower-rs',
        severity: 'error',
        title: 'Proposed controls reduce resistance',
        detail: 'The proposed branch has a lower Resistance Strength than the current state. Control investment should not increase vulnerability.'
      });
    }
  }

  return findings;
}

/* -------------------------------------------------------------------------- */
/*  AI-style anchor suggestions (air-gapped heuristic)                        */
/* -------------------------------------------------------------------------- */

export interface AnchorSuggestion {
  estimate: ThreePointEstimate;
  rationale: string;
}

export function suggestDebiasedAnchors(
  scenario: FairScenario,
  key: LeafVariableKey,
  branchKey: BranchKey = 'current'
): AnchorSuggestion {
  const meta = LEAF_VARIABLE_META[key];
  const current = getLeafEstimate(scenario[branchKey], key) || { low: 0, mode: 1, high: 10, confidence: 4 };
  const wideMode = current.mode;
  const isFraction = key === 'PoA' || key === 'DirectVuln' || key === 'SLEF';
  const isPercent = key === 'TC' || key === 'RS';

  let low = current.low * 0.7;
  let high = current.high * 1.3;
  let mode = current.mode;

  if (isFraction) {
    const cap = key === 'SLEF' ? 100 : 1;
    low = Math.max(0, current.low * 0.75);
    high = Math.min(cap, Math.max(current.high * 1.15, mode + (cap - mode) * 0.15));
  } else if (isPercent) {
    low = Math.max(0, current.low * 0.85);
    high = Math.min(100, current.high * 1.08);
  } else if (meta.group.includes('Loss')) {
    low = Math.max(0, current.low * 0.65);
    high = Math.max(current.high * 1.45, mode * 2.2);
  } else {
    low = Math.max(0, current.low * 0.6);
    high = Math.max(current.high * 1.8, mode * 2.5);
  }

  const estimate = normalizeEstimate({ ...current, low, high, mode }, key);
  return {
    estimate,
    rationale:
      `${meta.aiAnchorHint || 'Widen the tails to counter anchoring on the point estimate.'} ` +
      `Suggested anchors keep the mode at ${wideMode} but stretch the ${isFraction || isPercent ? 'bounds' : 'financial tail'} asymmetrically, ` +
      `which typically raises P95/VaR without inflating the mean.`
  };
}

/* -------------------------------------------------------------------------- */
/*  SME confidence calibration                                                */
/* -------------------------------------------------------------------------- */

export const SME_CONFIDENCE_LEVELS: { id: 'low' | 'standard' | 'high'; label: string; gamma: number; hint: string }[] = [
  { id: 'low', label: 'Low', gamma: 2, hint: 'Wide Beta-PERT spread — sparse evidence or strong disagreement' },
  { id: 'standard', label: 'Standard', gamma: 4, hint: 'Canonical Open FAIR PERT shape — workshop consensus' },
  { id: 'high', label: 'High', gamma: 7, hint: 'Tight Beta-PERT spread — calibrated telemetry or SME certainty' }
];

export function applySmeConfidence(scenario: FairScenario, gamma: number): FairScenario {
  const next: FairScenario = JSON.parse(JSON.stringify(scenario));
  const bump = (est: ThreePointEstimate) => {
    est.confidence = gamma;
  };
  for (const branchKey of ['current', 'proposed'] as BranchKey[]) {
    const branch = next[branchKey];
    bump(branch.lef.directLef);
    bump(branch.lef.directTef);
    bump(branch.lef.contactFrequency);
    bump(branch.lef.probabilityOfAction);
    bump(branch.lef.directVuln);
    bump(branch.lef.threatCapability);
    bump(branch.lef.resistanceStrength);
    Object.values(branch.primaryLoss).forEach(f => f && bump(f));
    Object.values(branch.secondaryLoss).forEach(f => f && bump(f));
    bump(branch.secondaryLossEventFreq);
    bump(branch.operationalLoss.serviceDowntimeHours);
    bump(branch.operationalLoss.dataRecordsLoss);
  }
  next.updatedAt = new Date().toISOString();
  return next;
}

/* -------------------------------------------------------------------------- */
/*  Portfolio controls mapped to FAIR nodes                                   */
/* -------------------------------------------------------------------------- */

export interface PortfolioControl {
  id: string;
  name: string;
  short: string;
  fairstNode: string;
  description: string;
  annualCostUSD: number;
  mutate: (branch: FairModelBranch) => void;
}

const scaleEstimate = (est: ThreePointEstimate, factor: number, cap = Number.POSITIVE_INFINITY) => {
  est.low = Math.min(cap, Math.max(0, est.low * factor));
  est.mode = Math.min(cap, Math.max(est.low, est.mode * factor));
  est.high = Math.min(cap, Math.max(est.mode, est.high * factor));
};

const shiftEstimate = (est: ThreePointEstimate, delta: number, cap = 100) => {
  est.low = Math.min(cap, Math.max(0, est.low + delta));
  est.mode = Math.min(cap, Math.max(est.low, est.mode + delta));
  est.high = Math.min(cap, Math.max(est.mode, est.high + delta));
};

export const PORTFOLIO_CONTROLS: PortfolioControl[] = [
  {
    id: 'mfa',
    name: 'Phishing-Resistant MFA / FIDO2',
    short: 'MFA',
    fairstNode: 'Probability of Action (PoA)',
    description: 'Blocks credential replay after contact, lowering the chance a contact becomes an action.',
    annualCostUSD: 120000,
    mutate: branch => scaleEstimate(branch.lef.probabilityOfAction, 0.55, 1)
  },
  {
    id: 'edr',
    name: 'Endpoint Detection & Response',
    short: 'EDR',
    fairstNode: 'Resistance Strength (RS)',
    description: 'Raises effective resistance against capable threat communities across endpoints.',
    annualCostUSD: 210000,
    mutate: branch => shiftEstimate(branch.lef.resistanceStrength, 18, 99)
  },
  {
    id: 'immutable-backups',
    name: 'Immutable Offline Backups',
    short: 'Immutable Backups',
    fairstNode: 'Secondary Loss Magnitude (SLM)',
    description: 'Removes extortion leverage, compressing secondary fines, churn and brand loss.',
    annualCostUSD: 160000,
    mutate: branch => {
      Object.values(branch.secondaryLoss).forEach(f => f && f.enabled !== false && scaleEstimate(f, 0.6));
      scaleEstimate(branch.secondaryLossEventFreq, 0.7, 100);
    }
  },
  {
    id: 'segmentation',
    name: 'Zero-Trust Network Segmentation',
    short: 'Segmentation',
    fairstNode: 'Contact Frequency (CF)',
    description: 'Shrinks the reachable attack surface so threat actors encounter the asset less often.',
    annualCostUSD: 140000,
    mutate: branch => scaleEstimate(branch.lef.contactFrequency, 0.7)
  },
  {
    id: 'awareness',
    name: 'Security Awareness & Simulation',
    short: 'Awareness',
    fairstNode: 'Probability of Action (PoA)',
    description: 'Reduces successful social engineering, lowering action probability after contact.',
    annualCostUSD: 60000,
    mutate: branch => scaleEstimate(branch.lef.probabilityOfAction, 0.8, 1)
  },
  {
    id: 'dlp',
    name: 'Data Loss Prevention & Classification',
    short: 'DLP',
    fairstNode: 'Fines & Reputation (PLM / SLM)',
    description: 'Limits exfiltration volume, reducing regulatory and stakeholder penalties.',
    annualCostUSD: 90000,
    mutate: branch => {
      scaleEstimate(branch.primaryLoss.finesAndJudgements, 0.85);
      scaleEstimate(branch.secondaryLoss.finesAndJudgements, 0.75);
      scaleEstimate(branch.secondaryLoss.reputation, 0.85);
    }
  },
  {
    id: 'ir-retainer',
    name: 'Incident Response Retainer',
    short: 'IR Retainer',
    fairstNode: 'Response Costs (PLM)',
    description: 'Pre-negotiated forensics and counsel reduce response cost and downtime per event.',
    annualCostUSD: 110000,
    mutate: branch => {
      scaleEstimate(branch.primaryLoss.response, 0.75);
      scaleEstimate(branch.operationalLoss.serviceDowntimeHours, 0.7);
    }
  }
];

export interface MitigatedScenario {
  scenario: FairScenario;
  annualControlCostUnits: number;
  appliedControls: PortfolioControl[];
}

/**
 * The control catalogue above is priced in USD. Every scenario needs a
 * same-currency cost so ROSI stays comparable; `convertFromUsd` applies the
 * explicit planning rates in `utils/currency.ts` rather than silently
 * treating USD figures as local currency.
 */
export function controlCostInCurrency(annualCostUSD: number, scenario: FairScenario): number {
  return convertFromUsd(annualCostUSD, scenario.currency);
}

export function applyControlsToScenario(
  scenario: FairScenario,
  controlIds: string[]
): MitigatedScenario {
  const appliedControls = PORTFOLIO_CONTROLS.filter(c => controlIds.includes(c.id));
  const proposedBranch: FairModelBranch = JSON.parse(JSON.stringify(scenario.current));
  for (const control of appliedControls) {
    control.mutate(proposedBranch);
  }
  const annualControlCostAbsolute = appliedControls.reduce(
    (acc, c) => acc + controlCostInCurrency(c.annualCostUSD, scenario),
    0
  );
  const annualControlCostUnits = annualControlCostAbsolute / (scenario.unitScale || 1);

  return {
    scenario: {
      ...JSON.parse(JSON.stringify(scenario)),
      hasProposed: appliedControls.length > 0,
      proposed: proposedBranch,
      proposedControlCost: Math.round(annualControlCostUnits),
      updatedAt: new Date().toISOString()
    },
    annualControlCostUnits,
    appliedControls
  };
}

/* -------------------------------------------------------------------------- */
/*  Joint LEC + insurance overlay                                             */
/* -------------------------------------------------------------------------- */

export interface JointLecPoint {
  exceedancePct: number;
  gross: number;
  net?: number;
  grossFormatted: string;
  netFormatted?: string;
}

export interface JointLecResult {
  points: JointLecPoint[];
  grossMean: number;
  grossP95: number;
  grossP99: number;
  netMean?: number;
  netP95?: number;
  netP99?: number;
  sampleSize: number;
  scenarioCount: number;
}

const percentileOfSorted = (sorted: number[], p: number): number => {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(p * sorted.length)));
  return sorted[idx];
};

export function buildJointLec(
  results: SimulationResult[],
  insurance?: { retention: number; limit: number },
  formatter?: (value: number) => string
): JointLecResult {
  const usable = results.filter(r => r.sampledPointsCur && r.sampledPointsCur.length > 0);
  if (usable.length === 0) {
    return { points: [], grossMean: 0, grossP95: 0, grossP99: 0, sampleSize: 0, scenarioCount: 0 };
  }

  const n = Math.min(...usable.map(r => r.sampledPointsCur.length));
  const gross: number[] = new Array(n).fill(0);
  for (const result of usable) {
    for (let i = 0; i < n; i++) {
      gross[i] += result.sampledPointsCur[i].totalAle;
    }
  }

  const sortedGross = [...gross].sort((a, b) => a - b);
  let sortedNet: number[] | null = null;
  if (insurance && insurance.limit > 0) {
    const net = gross.map(total => {
      const payout = Math.min(Math.max(total - insurance.retention, 0), insurance.limit);
      return total - payout;
    });
    sortedNet = net.sort((a, b) => a - b);
  }

  const fmt = formatter || ((v: number) => Math.round(v).toLocaleString());
  const points: JointLecPoint[] = [];
  for (let i = 0; i < 40; i++) {
    const p = 0.005 + (i / 39) * 0.99;
    const grossLoss = percentileOfSorted(sortedGross, p);
    const netLoss = sortedNet ? percentileOfSorted(sortedNet, p) : undefined;
    points.push({
      exceedancePct: Math.round((1 - p) * 1000) / 10,
      gross: Math.round(grossLoss),
      net: netLoss !== undefined ? Math.round(netLoss) : undefined,
      grossFormatted: fmt(grossLoss),
      netFormatted: netLoss !== undefined ? fmt(netLoss) : undefined
    });
  }

  const mean = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / Math.max(1, arr.length);

  return {
    points,
    grossMean: mean(gross),
    grossP95: percentileOfSorted(sortedGross, 0.95),
    grossP99: percentileOfSorted(sortedGross, 0.99),
    netMean: sortedNet ? mean(sortedNet) : undefined,
    netP95: sortedNet ? percentileOfSorted(sortedNet, 0.95) : undefined,
    netP99: sortedNet ? percentileOfSorted(sortedNet, 0.99) : undefined,
    sampleSize: n,
    scenarioCount: usable.length
  };
}

/* -------------------------------------------------------------------------- */
/*  ROSI waterfall                                                            */
/* -------------------------------------------------------------------------- */

export interface WaterfallStage {
  stage: string;
  base: number;
  span: number;
  color: string;
  label: string;
  kind: 'total' | 'reduction' | 'cost' | 'net';
}

export interface RosiSummary {
  inherentAle: number;
  residualAle: number;
  riskReduction: number;
  riskReductionPct: number;
  annualControlCost: number;
  netBenefit: number;
  rosi: number | null;
  stages: WaterfallStage[];
}

export function buildRosiSummary(
  currentBranch: BranchCalculationSummary | undefined,
  proposedBranch: BranchCalculationSummary | undefined,
  annualControlCost: number
): RosiSummary {
  const inherentAle = currentBranch?.totalAleMean || 0;
  const residualAle = proposedBranch ? proposedBranch.totalAleMean : inherentAle;
  const riskReduction = Math.max(0, inherentAle - residualAle);
  const riskReductionPct = inherentAle > 0 ? (riskReduction / inherentAle) * 100 : 0;
  const netBenefit = riskReduction - annualControlCost;
  const rosi = annualControlCost > 0 ? (netBenefit / annualControlCost) * 100 : null;

  const stages: WaterfallStage[] = [
    {
      stage: 'Inherent ALE',
      base: 0,
      span: inherentAle,
      color: '#f97316',
      label: 'Inherent',
      kind: 'total'
    },
    {
      stage: 'Risk Reduction',
      base: residualAle,
      span: riskReduction,
      color: '#10b981',
      label: 'Reduction',
      kind: 'reduction'
    },
    {
      stage: 'Annual Control Cost',
      base: Math.max(0, residualAle - annualControlCost),
      span: annualControlCost,
      color: '#f43f5e',
      label: 'Control cost',
      kind: 'cost'
    },
    {
      stage: 'Net Financial Benefit',
      base: 0,
      span: Math.max(0, netBenefit),
      color: netBenefit >= 0 ? '#22d3ee' : '#fb7185',
      label: 'Net benefit',
      kind: 'net'
    }
  ];

  return {
    inherentAle,
    residualAle,
    riskReduction,
    riskReductionPct,
    annualControlCost,
    netBenefit,
    rosi,
    stages
  };
}
