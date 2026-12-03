export type CertId = 'CCAR-F' | 'CCDV-F';

export interface SubskillMeta {
  id: string;
  name: string;
  weightPct: number;
}

export interface DomainMeta {
  id: string;
  code: string;
  name: string;
  weightPct: number;
  targetItemCount: number;
  subskills?: SubskillMeta[];
}

export interface ScenarioMeta {
  id: string;
  code: string;
  title: string;
  summary: string;
}

export interface ExamBlueprint {
  certId: CertId;
  title: string;
  shortTitle: string;
  version: string;
  totalItems: number;
  timeLimitMinutes: number;
  minScale: number;
  maxScale: number;
  passingScaledScore: number;
  passingRawPctReference: number;
  domains: DomainMeta[];
  scenarios?: ScenarioMeta[];
  scenariosPerExam?: number;
}

export interface QuestionOption {
  id: string;
  text: string;
  explanation?: string;
}

export interface QuestionItem {
  id: string;
  certId: CertId;
  domainId: string;
  subskillId?: string;
  scenarioId?: string;
  questionType: 'single' | 'multi';
  selectCount: number;
  situation?: string;
  prompt: string;
  options: QuestionOption[];
  correctOptionIds: string[];
  overallExplanation: string;
  sourceSet: string;
  sourceRef: string;
  difficultyWeight: number;
  hasLetterBiasFixed?: boolean;
}

export interface PresetFormDefinition {
  id: string;
  certId: CertId;
  title: string;
  description: string;
  sourceFile: string;
  questionIds: string[];
  timeLimitMinutes: number;
  isFullLength: boolean;
}

export type ExamMode = 'proctored' | 'study';

export type ExamCompositionKind =
  | 'blueprint-mock'
  | 'preset'
  | 'domain-drill'
  | 'scenario-drill'
  | 'multi-response-drill'
  | 'missed-review';

export interface ExamConfig {
  certId: CertId;
  mode: ExamMode;
  kind: ExamCompositionKind;
  presetId?: string;
  domainFilterIds?: string[];
  scenarioIds?: string[];
  questionCount: number;
  timeLimitMinutes: number;
  untimed?: boolean;
  shuffleOptions: boolean;
  seed: number;
  title: string;
}

export interface ActiveExamSession {
  id: string;
  config: ExamConfig;
  questions: QuestionItem[];
  optionOrders: Record<string, string[]>;
  answers: Record<string, string[]>;
  checkedInStudy: Record<string, boolean>;
  flaggedIds: string[];
  currentIndex: number;
  startedAt: string;
  elapsedSeconds: number;
  isPaused: boolean;
}

export type DomainPerformanceBand = 'strong' | 'on-track' | 'needs-review';

export interface DomainScoreBreakdown {
  domainId: string;
  code: string;
  name: string;
  weightPct: number;
  correct: number;
  total: number;
  accuracyPct: number;
  band: DomainPerformanceBand;
}

export interface ScenarioScoreBreakdown {
  scenarioId: string;
  title: string;
  correct: number;
  total: number;
  accuracyPct: number;
}

export interface ScoredQuestionResponse {
  questionId: string;
  selectedOptionIds: string[];
  optionOrder: string[];
  isCorrect: boolean;
  isUnanswered: boolean;
  isIncompleteMulti: boolean;
}

export interface AttemptResult {
  id: string;
  certId: CertId;
  title: string;
  kind: ExamCompositionKind;
  mode: ExamMode;
  completedAt: string;
  elapsedSeconds: number;
  timeLimitMinutes: number;
  isFullOfficialExam: boolean;
  rawCorrect: number;
  totalItems: number;
  rawPct: number;
  weightedPct: number;
  scaledScore: number;
  passed: boolean;
  singleCorrect: number;
  singleTotal: number;
  multiCorrect: number;
  multiTotal: number;
  domainBreakdown: DomainScoreBreakdown[];
  scenarioBreakdown?: ScenarioScoreBreakdown[];
  responses: ScoredQuestionResponse[];
  flaggedIds: string[];
}

export interface QuestionBankBundle {
  generatedAt: string;
  ccarfQuestions: QuestionItem[];
  ccdvfQuestions: QuestionItem[];
  presets: PresetFormDefinition[];
  report: {
    totalRawExtracted: number;
    totalUniqueRetained: number;
    duplicatesRemoved: number;
    errataPatchesApplied: number;
    quarantinedCount: number;
    sourceBreakdown: Array<{
      sourceSet: string;
      certId: CertId;
      extracted: number;
      retained: number;
      multiCount: number;
    }>;
  };
}
