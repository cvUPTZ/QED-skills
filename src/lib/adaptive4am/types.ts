export type Role = 'screening' | 'confirm' | 'transfer' | 'retention';
export type Confidence = 'sure' | 'unsure' | 'guess';
export type ItemFormat = 'qcm' | 'numeric' | 'open';
export type Trimester = 1 | 2 | 3;

export type SkillStatus =
  | 'not_assessed'
  | 'unknown'
  | 'suspected'
  | 'confirmed'
  | 'unstable'
  | 'likely'
  | 'inferred'
  | 'pending_retention'
  | 'mastered';

export interface Choice {
  id: string;
  text: string;
  misconceptionId?: string;
}

export interface Item {
  id: string;
  skillId: string;
  role: Role;
  format: ItemFormat;
  stem: string;
  choices?: Choice[];
  answer: string;
  trimester: Trimester;
  reviewedBy?: string;
}

export interface Response {
  itemId: string;
  choiceId: string | 'dont_know';
  correct: boolean | null; // null until an open answer is marked
  confidence?: Confidence;
  ms: number;
  at: string;
}

export interface SkillNode {
  skillId: string;
  nameAr: string;
  trimester: Trimester;
  prereqSkillIds: string[];
}

export interface PrerequisiteGraph {
  track: string;
  nodes: SkillNode[];
}

export interface MisconceptionEntry {
  id: string;
  skillId: string;
  labelAr: string;
  explanationAr: string;
}

export interface WorkedExample {
  skillId: string;
  problemAr: string;
  stepsAr: string[];
  finalAnswerAr: string;
  reviewedBy?: string;
}

export interface PracticeExercise {
  id: string;
  skillId: string;
  promptAr: string;
  answerAr: string;
  reviewedBy?: string;
}

export interface Adaptive4amBank {
  version: string;
  track: string;
  graph: PrerequisiteGraph;
  misconceptions?: MisconceptionEntry[];
  items: Item[];
  workedExamples?: WorkedExample[];
  practiceExercises?: PracticeExercise[];
}

export type ValidationErrorCode =
  | 'DUPLICATE_ITEM_ID'
  | 'UNKNOWN_SKILL_ID'
  | 'EMPTY_FIELD'
  | 'INVALID_TRIMESTER'
  | 'INVALID_ROLE_FORMAT'
  | 'QCM_MISSING_CHOICES'
  | 'DUPLICATE_CHOICE'
  | 'ANSWER_NOT_IN_CHOICES'
  | 'WRONG_CHOICE_NO_MISCONCEPTION'
  | 'UNKNOWN_MISCONCEPTION_ID'
  | 'CORRECT_CHOICE_HAS_MISCONCEPTION'
  | 'PLACEHOLDER_TEXT'
  | 'PREREQ_CYCLE'
  | 'MISSING_FIVE_ITEM_SET'
  | 'UNREVIEWED_ITEM';

export interface ValidationError {
  code: ValidationErrorCode;
  message: string;
  itemId?: string;
  skillId?: string;
  choiceId?: string;
}

export interface ValidationResult {
  ok: boolean;
  errors: ValidationError[];
}
