import type { LeafVariableKey } from '../utils/fairStudio';

export type AcademyTrackId = 'foundations' | 'calibration' | 'scenarios' | 'controls';

/** Leaf factors plus the derived nodes that learners also need explained. */
export type MicroLessonKey =
  | LeafVariableKey
  | 'TEF'
  | 'Vuln'
  | 'LEF'
  | 'PLM'
  | 'SLM'
  | 'LM'
  | 'ALE';

export interface AcademyTrack {
  id: AcademyTrackId;
  index: string;
  title: string;
  tagline: string;
  description: string;
  accent: 'cyan' | 'amber' | 'emerald' | 'violet';
}

export interface AcademyLesson {
  id: string;
  trackId: AcademyTrackId;
  title: string;
  summary: string;
  minutes: number;
}

export interface MicroLesson {
  key: MicroLessonKey;
  title: string;
  short: string;
  oneLiner: string;
  whyItMatters: string;
  calibrate: string[];
  pitfalls: string[];
  formula?: string;
  glossaryTerm?: string;
  unitHint?: string;
}

export interface TaxonomyNode {
  id: string;
  label: string;
  short: string;
  kind: 'frequency' | 'magnitude' | 'derived' | 'leaf';
  definition: string;
  formula?: string;
  calibration: string;
  lessonKey?: MicroLessonKey;
  children?: TaxonomyNode[];
}

export interface WalkthroughStep {
  title: string;
  body: string;
  lookFor: string;
}

export interface WalkthroughQuestion {
  prompt: string;
  options: { label: string; correct?: boolean }[];
  explanation: string;
}

export interface ScenarioWalkthrough {
  lessonId: string;
  scenarioId: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  focus: string[];
  steps: WalkthroughStep[];
  question: WalkthroughQuestion;
}

export interface QuickJumpItem {
  id: string;
  kind: 'track' | 'lesson' | 'factor' | 'scenario';
  title: string;
  subtitle: string;
  trackId?: AcademyTrackId;
  lessonId?: string;
  factorKey?: MicroLessonKey;
  scenarioId?: string;
}