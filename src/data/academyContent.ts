import { LEAF_VARIABLE_META, LEAF_VARIABLE_ORDER } from '../utils/fairStudio';
import type { LeafVariableKey, VariableMeta } from '../utils/fairStudio';
import type {
  AcademyLesson,
  AcademyTrack,
  MicroLesson,
  MicroLessonKey,
  ScenarioWalkthrough,
  TaxonomyNode
} from '../types/training';

/* -------------------------------------------------------------------------- */
/*  Tracks & lessons                                                          */
/* -------------------------------------------------------------------------- */

export const ACADEMY_TRACKS: AcademyTrack[] = [
  {
    id: 'foundations',
    index: '01',
    title: 'Foundations',
    tagline: 'The Open FAIR ontology',
    description:
      'Build the map before the math: how loss event frequency, vulnerability and loss magnitude fit together, and where every Risk Studio node comes from.',
    accent: 'cyan'
  },
  {
    id: 'calibration',
    index: '02',
    title: 'Calibration Lab',
    tagline: 'Three-point estimates and Beta-PERT',
    description:
      'Turn expert ranges into distributions. Move the anchors, watch the PDF and CDF respond, and learn why the mean hides the tail.',
    accent: 'amber'
  },
  {
    id: 'scenarios',
    index: '03',
    title: 'Scenario Walkthroughs',
    tagline: 'Real models, step by step',
    description:
      'Read three live scenarios the way an analyst does: scope, frequency, magnitude, decision. DPDPA breach, ransomware, and a cloud RAG exposure.',
    accent: 'emerald'
  },
  {
    id: 'controls',
    index: '04',
    title: 'Controls & ROSI',
    tagline: 'Price the mitigation',
    description:
      'Select real controls, respect a budget, run the Monte Carlo engine, and promote the result into Risk Studio for the full 10,000-trial run.',
    accent: 'violet'
  }
];

export const ACADEMY_LESSONS: AcademyLesson[] = [
  {
    id: 'fx-taxonomy',
    trackId: 'foundations',
    title: 'The FAIR taxonomy, node by node',
    summary: 'Explore the O-RT tree and see how each node maps into Risk Studio.',
    minutes: 8
  },
  {
    id: 'fx-frequency',
    trackId: 'foundations',
    title: 'The frequency chain',
    summary: 'TEF = CF x PoA. LEF = TEF x Vulnerability. Read it on a live scenario.',
    minutes: 7
  },
  {
    id: 'fx-magnitude',
    trackId: 'foundations',
    title: 'The magnitude chain',
    summary: 'PLM, SLEF and SLM: why secondary loss creates the tail.',
    minutes: 7
  },
  {
    id: 'cal-three-point',
    trackId: 'calibration',
    title: 'Why three points beat one number',
    summary: 'Low, most likely and high anchors, plus the confidence shape parameter.',
    minutes: 6
  },
  {
    id: 'cal-pert-lab',
    trackId: 'calibration',
    title: 'Beta-PERT lab',
    summary: 'Move the anchors and watch the PDF and CDF change in real time.',
    minutes: 10
  },
  {
    id: 'cal-tail',
    trackId: 'calibration',
    title: 'Reading the tail',
    summary: 'P50, P90 and P95: what the percentiles say that the mean does not.',
    minutes: 6
  },
  {
    id: 'scn-dpdpa',
    trackId: 'scenarios',
    title: 'DPDPA personal data breach',
    summary: 'Walk the bundled DPTP-01 scenario from scope to board decision.',
    minutes: 9
  },
  {
    id: 'scn-ransomware',
    trackId: 'scenarios',
    title: 'SWIFT wire fraud and ransomware',
    summary: 'Trace a banking scenario through frequency, magnitude and controls.',
    minutes: 9
  },
  {
    id: 'scn-cloud-rag',
    trackId: 'scenarios',
    title: 'Cloud RAG permission inversion',
    summary: 'Model an AI retrieval exposure without inventing a new taxonomy.',
    minutes: 8
  },
  {
    id: 'ctl-map',
    trackId: 'controls',
    title: 'Map controls to FAIR nodes',
    summary: 'Every control should move a specific frequency or magnitude input.',
    minutes: 7
  },
  {
    id: 'ctl-budget',
    trackId: 'controls',
    title: 'Budget, simulate, price the return',
    summary: 'Select controls within budget and run the real engine.',
    minutes: 10
  },
  {
    id: 'ctl-promote',
    trackId: 'controls',
    title: 'Promote to Risk Studio',
    summary: 'Carry the mitigated model into the decision workspace.',
    minutes: 4
  }
];

/* -------------------------------------------------------------------------- */
/*  Micro-lessons (used by Learn This triggers and Quick Jump)                */
/* -------------------------------------------------------------------------- */

const UNIT_HINT: Record<VariableMeta['unit'], string> = {
  perYear: 'events per year',
  fraction: '0 to 1 probability',
  percent: '0 to 100 score or percent',
  currency: 'currency, in scenario units',
  hours: 'hours per event',
  records: 'thousands of records per event'
};

const GROUP_WHY: Record<VariableMeta['group'], string> = {
  Frequency:
    'Frequency assumptions usually dominate ALE variance: a small change compounds with vulnerability before a single dollar of loss is counted.',
  Vulnerability:
    'Vulnerability is where preventive controls enter the model. Calibration errors here misprice every control investment that follows.',
  'Primary Loss':
    'Primary loss forms set the floor of loss magnitude. They are usually the best-evidenced part of the model because incident response sees them directly.',
  'Secondary Loss':
    'Secondary loss forms create the fat tail. Regulators, litigants and customers act after the event, so these anchors should stay deliberately pessimistic.',
  Operational:
    'Operational telemetry (hours and records) is recorded per event for recovery planning. The engine does not add it separately to ALE.'
};

const baseLeafLesson = (key: LeafVariableKey): MicroLesson => {
  const meta = LEAF_VARIABLE_META[key];
  return {
    key,
    title: meta.label,
    short: meta.short,
    oneLiner: meta.description,
    whyItMatters: GROUP_WHY[meta.group],
    calibrate: [
      'Anchor Low at a plausible best case. Use zero only when zero is genuinely possible.',
      meta.aiAnchorHint || 'Set the mode from the most recent comparable incident or tested control result.',
      'Keep High deliberately pessimistic: the Beta-PERT tail should represent real uncertainty, not the budget you wish you had.',
      'Express the estimate in the scenario unit scale before entering it (for example $k, not $).'
    ],
    pitfalls: [
      'Low above mode, or mode above high: the sampler re-orders silently, which hides a calibration mistake.',
      'Anchoring High at "what we can afford" rather than at a plausible loss.',
      'Copying anchors between scenarios with different scope, currency or unit scale.'
    ],
    glossaryTerm: meta.label,
    unitHint: UNIT_HINT[meta.unit]
  };
};

const leafLessons = Object.fromEntries(
  LEAF_VARIABLE_ORDER.map(key => [key, baseLeafLesson(key)])
) as Record<LeafVariableKey, MicroLesson>;

export const MICRO_LESSONS: Record<MicroLessonKey, MicroLesson> = {
  ...leafLessons,

  CF: {
    ...leafLessons.CF,
    whyItMatters:
      'Contact frequency is the size of the exposure surface. Firewalls, segmentation and attack-surface management act here before a threat actor ever reaches a vulnerability.',
    calibrate: [
      'Use telemetry: WAF, netflow, honeypot or phishing-gateway counts, not intuition.',
      'Count contacts with the asset boundary, not every scan on the internet.',
      'Separate internal and external contact rates when segmentation is uneven.'
    ],
    pitfalls: [
      'Treating automated scanning volume as meaningful contact frequency.',
      'Using the same CF for a segmented service and a flat network.',
      'Quoting contacts per day while the model expects per year.'
    ]
  },
  PoA: {
    ...leafLessons.PoA,
    whyItMatters:
      'Probability of action is the intent filter. It separates "we are contacted constantly" from "someone actually tries to exploit this asset".',
    calibrate: [
      'Use 0 to 1. The UI accepts a percentage, but 0.35 is the canonical form.',
      'Anchor on evidence of targeting: exploit attempts, credential attacks, fraud attempts.',
      'Raising PoA to 1.0 means every contact becomes an action, which is almost never true.'
    ],
    pitfalls: [
      'Entering 35 when you mean 0.35.',
      'Using PoA to model control strength; that belongs in Resistance Strength.',
      'Ignoring that a financially motivated actor may act on a low-value contact because effort is cheap.'
    ]
  },
  TC: {
    ...leafLessons.TC,
    whyItMatters:
      'Threat capability is a property of the threat community, not of your defenses. It is the moving adversary side of the vulnerability test.',
    calibrate: [
      'Score the community against this asset class, not against your best-protected system.',
      'Use incident evidence, threat intelligence and sector reporting.',
      'Distinguish commodity crime from elite or nation-state capability.'
    ],
    pitfalls: [
      'Lowering TC to reflect better controls. Controls belong in RS.',
      'Using one capability score for every threat community in a portfolio.',
      'Forgetting that a capable actor can also choose a different, easier asset.'
    ]
  },
  RS: {
    ...leafLessons.RS,
    whyItMatters:
      'Resistance strength is the control side of the vulnerability equation. It is the most direct place to price preventive investment.',
    calibrate: [
      'Anchor on tested efficacy: red-team results, control test coverage, tabletop findings.',
      'Score the weakest tested layer, not the strongest marketing claim.',
      'Raise RS only for controls that actually oppose the relevant threat capability.'
    ],
    pitfalls: [
      'Mapping budget spent to resistance strength.',
      'Assuming a new tool raises RS before it is deployed and tested.',
      'Ignoring that RS is relative to the specific threat community.'
    ]
  },
  SLEF: {
    ...leafLessons.SLEF,
    whyItMatters:
      'Secondary loss event frequency is the probability that a primary event cascades into stakeholder reaction. It is the gate on the tail, not a per-year frequency.',
    calibrate: [
      'Express as a percentage of primary loss events, 0 to 100.',
      'Anchor on disclosure obligations, breach-notification thresholds and litigation history.',
      'Treat high SLEF with care: above 85 percent, most incidents become public and contested.'
    ],
    pitfalls: [
      'Entering events per year instead of a percentage.',
      'Setting SLEF low because public relations is good at containment; the legal clock still runs.',
      'Forgetting that the secondary branch multiplies an already large SLM.'
    ]
  },
  PLM_Resp: {
    ...leafLessons.PLM_Resp,
    whyItMatters:
      'Response cost is the most predictable primary loss form in the first 72 hours: forensics, counsel, notification and crisis communication.',
    calibrate: [
      'Use retainer rates and prior invoices, not list prices.',
      'Separate primary response (your costs) from secondary response (class action defence).',
      'Include notification and call-centre costs when personal data is involved.'
    ],
    pitfalls: [
      'Underestimating breach counsel, which often exceeds the technical forensics bill.',
      'Double-counting the same legal cost in primary and secondary loss.'
    ]
  },
  PLM_Fine: {
    ...leafLessons.PLM_Fine,
    whyItMatters:
      'Primary fines are the direct regulatory and contractual penalty. They are policy-driven and can be anchored to a specific statute rather than a sector average.',
    calibrate: [
      'Anchor to the actual regime (DPDPA, GDPR, sector rules) and the revenue base it uses.',
      'Use the statutory maximum as the High anchor only when the facts could support it.',
      'Model contractual penalties separately from regulator fines when both apply.'
    ],
    pitfalls: [
      'Using the maximum statutory fine as the mode.',
      'Mixing jurisdictions with different revenue tests and cure periods.',
      'Ignoring that fines can be appealed and paid over time; ROSI still needs an annual view.'
    ]
  },
  PLM_Repu: {
    ...leafLessons.PLM_Repu,
    whyItMatters:
      'Primary reputation damage captures immediate market and client reaction: contract pauses, share-price moves and executive distraction.',
    calibrate: [
      'Use market-cap or revenue benchmarks from comparable public incidents.',
      'Keep the High anchor generous; reputation loss is fat-tailed.',
      'Separate immediate primary impact from multi-year secondary churn.'
    ],
    pitfalls: [
      'Assuming no impact because the brand is strong.',
      'Double-counting reputation in primary and secondary branches.'
    ]
  },
  SLM_Fine: {
    ...leafLessons.SLM_Fine,
    whyItMatters:
      'Secondary fines and lawsuits are often the dominant tail driver for regulated and consumer-facing organizations.',
    calibrate: [
      'Anchor on precedent settlements and enforcement actions in the relevant jurisdiction.',
      'Use class-action and multi-jurisdiction scenarios for the High anchor.',
      'Remember this is per secondary event, multiplied by SLEF.'
    ],
    pitfalls: [
      'Treating the statutory ceiling as the expected settlement.',
      'Ignoring defence costs that sit alongside the settlement.',
      'Forgetting currency conversion when the regulator fines in another currency.'
    ]
  },
  SLM_Repu: {
    ...leafLessons.SLM_Repu,
    whyItMatters:
      'Secondary brand and churn loss compounds over multiple years and is usually the slowest, largest part of stakeholder harm.',
    calibrate: [
      'Model a multi-year revenue or margin haircut, not a single-quarter charge.',
      'Anchor on observed churn after comparable disclosures.',
      'Keep High wide: customer reaction is nonlinear and sticky.'
    ],
    pitfalls: [
      'Using a one-quarter marketing budget as the whole loss.',
      'Assuming full recovery within a year.',
      'Double-counting the same revenue loss as primary competitive loss.'
    ]
  },
  Downtime: {
    ...leafLessons.Downtime,
    whyItMatters:
      'Downtime is an operational diagnostic. It connects the FAIR loss to recovery objectives and business-continuity testing.',
    calibrate: [
      'Anchor on tested recovery time, not the RTO written in the plan.',
      'Include dependent-system recovery, not just the primary service.',
      'Record per loss event, not per year.'
    ],
    pitfalls: [
      'Using the best-ever recovery time as the mode.',
      'Forgetting that ransomware recovery often includes rebuild and validation time.'
    ]
  },
  DataLost: {
    ...leafLessons.DataLost,
    whyItMatters:
      'Records exposed bounds the privacy and notification exposure. It is stored in thousands of records in this model.',
    calibrate: [
      'Cap the anchor at the dataset population you actually retain.',
      'Use thousands: 850 means 850,000 records.',
      'Distinguish records exposed from records confirmed exfiltrated.'
    ],
    pitfalls: [
      'Entering raw record counts beside a thousands-scaled field.',
      'Assuming encryption removes notification duties in every jurisdiction.'
    ]
  },

  TEF: {
    key: 'TEF',
    title: 'Threat Event Frequency',
    short: 'TEF',
    oneLiner: 'How often a threat community acts against the asset in a year.',
    whyItMatters:
      'TEF is the bridge between exposure (contacts) and action (intent). It is a frequency, not a probability, so it can exceed 1.',
    calibrate: [
      'Compute it as Contact Frequency multiplied by Probability of Action.',
      'Inspect the two children rather than entering a direct TEF unless you have calibrated telemetry.',
      'Keep it in events per year.'
    ],
    pitfalls: [
      'Confusing TEF with LEF. TEF counts attempts; LEF counts successful loss events.',
      'Entering a direct TEF and then editing CF or PoA, which are bypassed in that mode.'
    ],
    formula: 'TEF = CF x PoA',
    glossaryTerm: 'Threat Event Frequency'
  },
  Vuln: {
    key: 'Vuln',
    title: 'Vulnerability',
    short: 'Vuln',
    oneLiner: 'The probability that a threat event becomes a loss event.',
    whyItMatters:
      'Vulnerability is the control-sensitive half of LEF. It rises when threat capability exceeds resistance strength.',
    calibrate: [
      'Keep the decomposed view: Threat Capability versus Resistance Strength.',
      'Use a direct vulnerability only when you have a tested success rate.',
      'Watch the overlap: if TC mode exceeds the entire RS range, vulnerability is effectively certain.'
    ],
    pitfalls: [
      'Treating vulnerability as a static property of the asset rather than a relationship to a threat community.',
      'Using direct vulnerability and forgetting it bypasses TC and RS.'
    ],
    formula: 'Vuln = P(TC > RS)',
    glossaryTerm: 'Vulnerability'
  },
  LEF: {
    key: 'LEF',
    title: 'Loss Event Frequency',
    short: 'LEF',
    oneLiner: 'How many loss events actually occur per year after controls resist the threat.',
    whyItMatters:
      'LEF is the frequency half of ALE. Getting it wrong scales every dollar of loss magnitude up or down.',
    calibrate: [
      'Drive it from TEF and vulnerability, or from a direct LEF with strong telemetry.',
      'Sanity-check that LEF is lower than TEF whenever vulnerability is below 100 percent.',
      'Read LEF together with the loss distribution; a low LEF with a huge LM can still dominate the tail.'
    ],
    pitfalls: [
      'Entering a direct LEF while the graph still shows decomposed inputs.',
      'Treating LEF as a count of incidents you remember rather than a rate.'
    ],
    formula: 'LEF = TEF x Vulnerability',
    glossaryTerm: 'Loss Event Frequency'
  },
  PLM: {
    key: 'PLM',
    title: 'Primary Loss Magnitude',
    short: 'PLM',
    oneLiner: 'The direct financial impact per primary loss event.',
    whyItMatters:
      'PLM is the best-evidenced part of magnitude. It covers your own productivity, response, replacement, fines, competitive and reputation costs.',
    calibrate: [
      'Sum only the loss forms that are enabled and relevant to the scenario.',
      'Use incident invoices, retainer rates and tested recovery data.',
      'Keep the three-point range wide enough to reflect event-to-event variation.'
    ],
    pitfalls: [
      'Leaving default loss forms enabled when they do not apply.',
      'Mixing per-event and annual costs.',
      'Double-counting a cost that also appears in secondary loss.'
    ],
    formula: 'PLM = sum of enabled primary loss forms',
    glossaryTerm: 'Primary Loss Magnitude'
  },
  SLM: {
    key: 'SLM',
    title: 'Secondary Loss Magnitude',
    short: 'SLM',
    oneLiner: 'The stakeholder-driven impact per secondary loss event.',
    whyItMatters:
      'SLM holds the catastrophic tail: fines, lawsuits, churn and long-term brand damage after the event becomes public.',
    calibrate: [
      'Anchor on precedent enforcement and observed churn, not on internal optimism.',
      'Keep the High anchor multi-year and deliberately wide.',
      'Remember SLM is multiplied by SLEF before it enters loss magnitude.'
    ],
    pitfalls: [
      'Assuming a strong brand eliminates secondary loss.',
      'Setting secondary fines below plausible class-action defence costs.',
      'Forgetting that secondary loss often dwarfs primary loss in regulated sectors.'
    ],
    formula: 'SLM = sum of enabled secondary loss forms',
    glossaryTerm: 'Secondary Loss Magnitude'
  },
  LM: {
    key: 'LM',
    title: 'Loss Magnitude',
    short: 'LM',
    oneLiner: 'Expected financial impact per primary event, including the chance of a stakeholder cascade.',
    whyItMatters:
      'LM joins primary and secondary loss in the correct proportion, so the tail is weighted by the probability of cascade.',
    calibrate: [
      'Inspect PLM first, then SLEF, then SLM. The chain matters more than a single LM number.',
      'Do not enter LM directly; it is derived by the engine.',
      'Compare LM with LEF: a modest LM and high LEF is a different risk shape from a low LEF and huge LM.'
    ],
    pitfalls: [
      'Reading LM as the worst-case loss. It is per event, not the portfolio tail.',
      'Forgetting that SLEF is a percentage, not a frequency.'
    ],
    formula: 'LM = PLM + (SLEF x SLM)',
    glossaryTerm: 'Loss Magnitude'
  },
  ALE: {
    key: 'ALE',
    title: 'Annualized Loss Exposure',
    short: 'ALE',
    oneLiner: 'The FAIR outcome: expected annual loss before tolerance is applied.',
    whyItMatters:
      'ALE turns frequency and magnitude into a currency number the board can compare with control cost.',
    calibrate: [
      'Read it as a mean, not a budget: half of simulated years land above or below depending on skew.',
      'Pair it with P95 and P99 before making a decision.',
      'Keep the scenario scope narrow enough that ALE is attributable.'
    ],
    pitfalls: [
      'Treating the mean as a worst case.',
      'Comparing ALE across scenarios with different currencies or unit scales.',
      'Ignoring the tail when the mean looks acceptable.'
    ],
    formula: 'ALE = LEF x LM',
    glossaryTerm: 'Annualized Loss Expectancy'
  }
};

/* -------------------------------------------------------------------------- */
/*  O-RT taxonomy                                                             */
/* -------------------------------------------------------------------------- */

const leafNode = (key: LeafVariableKey): TaxonomyNode => {
  const meta = LEAF_VARIABLE_META[key];
  return {
    id: key,
    label: meta.label,
    short: meta.short,
    kind: 'leaf',
    definition: meta.description,
    calibration: meta.aiAnchorHint || 'Calibrate from the closest comparable evidence.',
    lessonKey: key
  };
};

const primaryChildren = (
  ['PLM_Prod', 'PLM_Resp', 'PLM_Repl', 'PLM_Fine', 'PLM_Comp', 'PLM_Repu'] as LeafVariableKey[]
).map(leafNode);

const secondaryChildren = (
  ['SLM_Prod', 'SLM_Resp', 'SLM_Repl', 'SLM_Fine', 'SLM_Comp', 'SLM_Repu'] as LeafVariableKey[]
).map(leafNode);

export const TAXONOMY_TREE: TaxonomyNode[] = [
  {
    id: 'LEF',
    label: 'Loss Event Frequency',
    short: 'LEF',
    kind: 'frequency',
    definition:
      'The rate at which loss events occur per year. LEF is the frequency half of the FAIR model and sits above threat event frequency and vulnerability.',
    formula: 'LEF = TEF x Vulnerability',
    calibration:
      'Drive LEF from its children unless you have calibrated direct telemetry. A low LEF with a huge loss magnitude can still dominate the tail.',
    lessonKey: 'LEF',
    children: [
      {
        id: 'TEF',
        label: 'Threat Event Frequency',
        short: 'TEF',
        kind: 'frequency',
        definition:
          'How often a threat community acts against the asset. It combines exposure to the threat with the probability that contact becomes action.',
        formula: 'TEF = CF x PoA',
        calibration:
          'Inspect contact frequency and probability of action separately. This keeps exposure and intent assumptions visible to reviewers.',
        lessonKey: 'TEF',
        children: [
          {
            id: 'CF',
            label: 'Contact Frequency',
            short: 'CF',
            kind: 'leaf',
            definition: leafLessons.CF.oneLiner,
            calibration: leafLessons.CF.calibrate[0],
            lessonKey: 'CF'
          },
          {
            id: 'PoA',
            label: 'Probability of Action',
            short: 'PoA',
            kind: 'leaf',
            definition: leafLessons.PoA.oneLiner,
            calibration: leafLessons.PoA.calibrate[0],
            lessonKey: 'PoA'
          }
        ]
      },
      {
        id: 'Vuln',
        label: 'Vulnerability',
        short: 'Vuln',
        kind: 'derived',
        definition:
          'The probability that a threat event becomes a loss event. It is a relationship between the threat community capability and the resistance strength of controls.',
        formula: 'Vuln = P(TC > RS)',
        calibration:
          'Keep the decomposed view. Raising resistance strength is how preventive controls enter FAIR.',
        lessonKey: 'Vuln',
        children: [
          {
            id: 'TC',
            label: 'Threat Capability',
            short: 'TC',
            kind: 'leaf',
            definition: leafLessons.TC.oneLiner,
            calibration: leafLessons.TC.calibrate[0],
            lessonKey: 'TC'
          },
          {
            id: 'RS',
            label: 'Resistance Strength',
            short: 'RS',
            kind: 'leaf',
            definition: leafLessons.RS.oneLiner,
            calibration: leafLessons.RS.calibrate[0],
            lessonKey: 'RS'
          }
        ]
      }
    ]
  },
  {
    id: 'LM',
    label: 'Loss Magnitude',
    short: 'LM',
    kind: 'magnitude',
    definition:
      'The financial impact per primary loss event, including the probability that the event cascades into secondary stakeholder loss.',
    formula: 'LM = PLM + (SLEF x SLM)',
    calibration:
      'Read PLM, SLEF and SLM in that order. The secondary branch is where catastrophic tail risk usually lives.',
    lessonKey: 'LM',
    children: [
      {
        id: 'PLM',
        label: 'Primary Loss Magnitude',
        short: 'PLM',
        kind: 'magnitude',
        definition:
          'Direct costs borne by the primary organization per loss event: productivity, response, replacement, fines, competitive and reputation loss.',
        formula: 'PLM = sum of enabled primary forms',
        calibration: 'Disable loss forms that do not apply; leaving defaults enabled inflates the floor silently.',
        lessonKey: 'PLM',
        children: primaryChildren
      },
      {
        id: 'SLM',
        label: 'Secondary Loss Magnitude',
        short: 'SLM',
        kind: 'magnitude',
        definition:
          'Stakeholder-driven costs per secondary event: fines and lawsuits, response, replacement, productivity, competition and churn.',
        formula: 'SLM = sum of enabled secondary forms',
        calibration:
          'Keep High anchors deliberate and wide. Secondary fines and churn often dominate the P95 and P99.',
        lessonKey: 'SLM',
        children: [
          {
            id: 'SLEF',
            label: 'Secondary Loss Event Frequency',
            short: 'SLEF',
            kind: 'leaf',
            definition: leafLessons.SLEF.oneLiner,
            calibration: leafLessons.SLEF.calibrate[0],
            lessonKey: 'SLEF'
          },
          ...secondaryChildren
        ]
      }
    ]
  }
];

/** Core concepts a learner must open before the taxonomy lesson counts as explored. */
export const TAXONOMY_CORE_IDS = ['LEF', 'TEF', 'Vuln', 'LM', 'PLM', 'SLM'];

/* -------------------------------------------------------------------------- */
/*  Scenario walkthroughs                                                     */
/* -------------------------------------------------------------------------- */

export const SCENARIO_WALKTHROUGHS: ScenarioWalkthrough[] = [
  {
    lessonId: 'scn-dpdpa',
    scenarioId: 'dptp-01-dpdpa-section-8-5-data-breach',
    eyebrow: 'Regulatory scenario',
    title: 'DPDPA personal data breach',
    subtitle:
      'DPTP-01 models a loss of 2.5 million citizen records and the statutory exposure under India DPDPA Section 8(5). Watch how a high secondary-loss frequency turns a compliance incident into a tail event.',
    focus: ['Confidentiality', 'Statutory fines', 'Stakeholder cascade'],
    steps: [
      {
        title: '1. Frame the loss event',
        body:
          'A data fiduciary loses personal data through missing technical safeguards. The asset is the customer PII and health-record store; the threat community is an organized cybercrime syndicate. Scope is confined to this dataset, which keeps ALE attributable.',
        lookFor:
          'Threat effect is Confidentiality, not All. The scenario uses thousands of dollars as its unit scale, so a value of 2,000 means $2 million.'
      },
      {
        title: '2. Decompose frequency',
        body:
          'Contact frequency describes how often criminals reach the boundary. Probability of action captures whether they exploit it. Threat capability is scored against a capable syndicate, while resistance strength reflects the current control stack.',
        lookFor:
          'Open the Inherent graph in Risk Studio. If threat capability sits above the resistance range, vulnerability is effectively certain and frequency is driven by TEF alone.'
      },
      {
        title: '3. Build magnitude',
        body:
          'Primary loss includes response, fines, competitive and reputation costs. Secondary loss adds the stakeholder branch: notification, class actions and the DPDPA statutory exposure. SLEF decides how often that branch fires.',
        lookFor:
          'The secondary fines form is where the statutory ceiling lives. SLEF above 85 percent means almost every primary event cascades, so secondary loss dominates the tail.'
      },
      {
        title: '4. Make the decision',
        body:
          'The proposed branch raises resistance strength and adds DLP, tokenization and consent controls at an annual cost. The question is not whether residual ALE is lower, but whether the reduction justifies the cost at the tolerance level the board cares about.',
        lookFor:
          'Compare mean ALE, P95 and ROSI. A control can improve the mean and still fail to move the P95 that drives capital planning.'
      }
    ],
    question: {
      prompt: 'Which input most directly models the effect of preventive controls in this scenario?',
      options: [
        { label: 'Threat Capability (TC)' },
        { label: 'Resistance Strength (RS)', correct: true },
        { label: 'Secondary fines in SLM' },
        { label: 'Contact Frequency (CF)' }
      ],
      explanation:
        'Preventive controls improve the organization side of the vulnerability test, which is Resistance Strength. TC is a property of the threat community, and fines belong to loss magnitude.'
    }
  },
  {
    lessonId: 'scn-ransomware',
    scenarioId: 'scenario-bank-wire-fraud-ransomware',
    eyebrow: 'Operations scenario',
    title: 'SWIFT wire fraud and core banking ransomware',
    subtitle:
      'A banking scenario with two loss stories in one scope: fraudulent wire movement and an operational ransomware event against the core ledger. Use it to practice separating primary response from secondary stakeholder harm.',
    focus: ['Integrity and availability', 'Response cost', 'Extortion'],
    steps: [
      {
        title: '1. Check the scope',
        body:
          'The scenario covers the core banking ledger and SWIFT payment terminal, with an organized cybercrime threat community. The effect spans integrity and availability because funds can move and operations can stop.',
        lookFor:
          'A scope with two effects is legitimate, but the loss forms must not double-count the same downtime in primary and secondary branches.'
      },
      {
        title: '2. Read frequency with controls in mind',
        body:
          'Contact frequency reflects how exposed the payment perimeter is. Probability of action reflects whether the syndicate chooses this bank. Resistance strength should reflect tested controls, not the control budget.',
        lookFor:
          'Inspect the sanity banner. If proposed controls lower RS instead of raising it, the model is upside down.'
      },
      {
        title: '3. Split the magnitude',
        body:
          'Primary loss carries fraud loss, response, replacement and reputation. Secondary loss carries regulator action, customer churn and litigation after a public event. SLEF is the probability the incident becomes a stakeholder event.',
        lookFor:
          'Ransomware tail risk is often driven by downtime and secondary response. Immutable backups reduce extortion leverage, which is a secondary-loss control, not a frequency control.'
      },
      {
        title: '4. Compare control portfolios',
        body:
          'EDR raises resistance strength. Segmentation reduces contact frequency. MFA lowers probability of action. Immutable backups compress secondary loss. A credible program usually moves more than one node.',
        lookFor:
          'Use the Portfolio & ROSI workspace after this lesson to compare joint loss exceedance across scenarios.'
      }
    ],
    question: {
      prompt: 'Which control most directly reduces Contact Frequency in the FAIR graph?',
      options: [
        { label: 'Phishing-resistant MFA' },
        { label: 'Zero-trust network segmentation', correct: true },
        { label: 'Immutable offline backups' },
        { label: 'Incident response retainer' }
      ],
      explanation:
        'Segmentation shrinks the reachable attack surface, so threat actors encounter the asset less often. MFA acts on probability of action, backups on secondary loss, and the retainer on response cost.'
    }
  },
  {
    lessonId: 'scn-cloud-rag',
    scenarioId: 'scenario-ai-rag-permission-inversion',
    eyebrow: 'AI and cloud scenario',
    title: 'Cloud RAG permission inversion',
    subtitle:
      'An enterprise retrieval index returns documents to users who should never have seen them. No new taxonomy is required: this is a confidentiality loss event with cloud-scale contact frequency.',
    focus: ['Confidentiality', 'Retrieval permissions', 'Cloud exposure'],
    steps: [
      {
        title: '1. Translate the AI story into FAIR',
        body:
          'The asset is the vector index and the documents behind it. The threat community is an adversary or curious insider who can query the assistant. The loss event is unauthorized disclosure through retrieval, not model theft.',
        lookFor:
          'Resist inventing new variables. The existing frequency and magnitude branches already describe this event.'
      },
      {
        title: '2. Calibrate frequency',
        body:
          'Cloud services are contacted constantly, so contact frequency is high. Probability of action depends on whether users or outsiders probe permissions. Vulnerability reflects whether retrieval honours document ACLs.',
        lookFor:
          'A permission inversion is usually a vulnerability problem, not a contact-frequency problem. Raising RS means fixing authorization, not hiding the endpoint.'
      },
      {
        title: '3. Size the loss',
        body:
          'Primary loss includes response and replacement of the index. Secondary loss includes notification, regulator action and client churn if the exposed documents contain personal or confidential data.',
        lookFor:
          'The number of records exposed bounds the privacy exposure. Do not enter raw record counts in a field scaled to thousands.'
      },
      {
        title: '4. Choose the intervention',
        body:
          'Document-level ACL enforcement and retrieval filtering raise resistance strength. DLP and classification reduce fines and reputation loss. Segmentation lowers contact frequency for the index itself.',
        lookFor:
          'Run the control lab and check whether the program moves the tail, not just the mean.'
      }
    ],
    question: {
      prompt: 'A RAG permission inversion is primarily which kind of loss event?',
      options: [
        { label: 'Availability' },
        { label: 'Integrity' },
        { label: 'Confidentiality', correct: true },
        { label: 'All effects equally' }
      ],
      explanation:
        'The assistant discloses documents to the wrong audience, which is a confidentiality loss. Availability and integrity matter only if the content is also altered or the service is taken down.'
    }
  }
];

export const TRACK_LESSONS = (trackId: AcademyTrack['id']) =>
  ACADEMY_LESSONS.filter(lesson => lesson.trackId === trackId);