export type EntryMood =
  | ''
  | 'Crossroads'
  | 'Contemplative'
  | 'Challenged'
  | 'Grateful'
  | 'Determined'
  | 'Uncertain';

export type AuthorIdentityMode = 'anonymous' | 'pen_name' | 'display_name';

export const ENTRY_MOODS: readonly Exclude<EntryMood, ''>[] = [
  'Crossroads',
  'Contemplative',
  'Challenged',
  'Grateful',
  'Determined',
  'Uncertain',
] as const;

export const ALLOWED_MOOD_VALUES: readonly EntryMood[] = [
  '',
  ...ENTRY_MOODS,
] as const;

export const ALLOWED_IDENTITY_MODES: readonly AuthorIdentityMode[] = [
  'anonymous',
  'pen_name',
  'display_name',
] as const;

// Validation bounds synchronized verbatim with firebase-blueprint.json and firestore.rules
export const LIMITS = {
  UID_MAX: 128,
  UID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  DISPLAY_NAME_MAX: 120,
  EMAIL_MAX: 254,
  TITLE_MAX: 160,
  CONTENT_MIN: 1,
  CONTENT_MAX: 12000,
  MOOD_MAX: 32,
  WORD_COUNT_MAX: 5000,
  SUMMARY_MAX: 600,
  FIGURE_NAME_MAX: 120,
  ERA_MAX: 80,
  DISCIPLINE_MAX: 80,
  SITUATION_MAX: 1600,
  RESPONSE_MAX: 1800,
  LESSON_MAX: 600,
  QUOTE_MAX: 500,
  QUOTE_CONTEXT_MAX: 240,
  GUIDANCE_LIST_MAX: 6,
  GUIDANCE_TITLE_MAX: 120,
  GUIDANCE_BODY_MAX: 500,
  QUESTIONS_LIST_MAX: 6,
  QUESTION_ID_MAX: 40,
  QUESTION_PROMPT_MAX: 400,
  QUESTION_ANSWER_MAX: 2500,
  EXPLORED_FIGURES_MAX: 12,
  AUTHOR_LABEL_MAX: 60,
  PEN_NAME_MAX: 40,
  NOTE_BODY_MAX: 500,
  NOTE_EXCERPT_MAX: 160,
} as const;

export interface GuidanceItem {
  title: string;
  guidance: string;
}

export interface ReflectionQuestion {
  id: string;
  prompt: string;
  answer: string;
}

export interface SharingPreferences {
  isShared: boolean;
  authorIdentityMode: AuthorIdentityMode;
  authorPenName: string;
}

export interface JournalEntry {
  id: string;
  uid: string;
  title: string;
  content: string;
  mood: EntryMood;
  wordCount: number;
  hasReflection: boolean;
  reflectionSummary: string;
  historicalFigureName: string;
  historicalEra: string;
  historicalDiscipline: string;
  historicalSituation: string;
  historicalResponse: string;
  historicalLesson: string;
  historicalQuote: string;
  historicalQuoteContext: string;
  whatToDo: GuidanceItem[];
  whatNotToDo: GuidanceItem[];
  reflectionQuestions: ReflectionQuestion[];
  exploredFigures: string[];
  isShared: boolean;
  authorIdentityMode: AuthorIdentityMode;
  authorPenName: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface CommunityEntry {
  id: string;
  authorUid: string;
  authorLabel: string;
  visibility: 'public';
  title: string;
  content: string;
  mood: EntryMood;
  wordCount: number;
  historicalFigureName: string;
  historicalEra: string;
  resonanceCount: number;
  noteCount: number;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface EncouragingNote {
  id: string;
  authorUid: string;
  authorLabel: string;
  body: string;
  visibility: 'public';
  appreciationCount: number;
  createdAt: Date | null;
}

export type NotificationType = 'resonance' | 'encouraging_note' | 'note_appreciated';

export interface CommunityNotification {
  id: string;
  recipientUid: string;
  actorUid: string;
  actorLabel: string;
  type: NotificationType;
  entryId: string;
  noteId: string;
  entryTitle: string;
  noteExcerpt: string;
  isRead: boolean;
  createdAt: Date | null;
}

export interface KindredMatch {
  entry: CommunityEntry;
  sharedTheme: string;
  connection: string;
}

export interface ReflectionApiResponse {
  suggestedTitle?: string;
  reflectionSummary?: string;
  historicalParallel: {
    figureName: string;
    era: string;
    discipline: string;
    situation: string;
    howTheyDealtWithIt: string;
    keyLesson: string;
    quote: string;
    quoteContext: string;
  };
  whatToDo: GuidanceItem[];
  whatNotToDo: GuidanceItem[];
  questions?: { prompt: string }[];
}

export function clampString(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

export function computeWordCount(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const count = trimmed.split(/\s+/).length;
  return Math.min(count, LIMITS.WORD_COUNT_MAX);
}

export function sanitizeMood(mood: unknown): EntryMood {
  if (typeof mood === 'string' && (ALLOWED_MOOD_VALUES as readonly string[]).includes(mood)) {
    return mood as EntryMood;
  }
  return '';
}

export function sanitizeIdentityMode(mode: unknown): AuthorIdentityMode {
  if (typeof mode === 'string' && (ALLOWED_IDENTITY_MODES as readonly string[]).includes(mode)) {
    return mode as AuthorIdentityMode;
  }
  return 'anonymous';
}

export function resolveAuthorLabel(
  mode: AuthorIdentityMode,
  penName: string,
  displayName: string | null | undefined
): string {
  if (mode === 'pen_name') {
    const cleanPen = clampString(penName, LIMITS.PEN_NAME_MAX);
    return cleanPen || 'Anonymous Writer';
  }
  if (mode === 'display_name') {
    const cleanName = clampString(displayName || '', LIMITS.AUTHOR_LABEL_MAX);
    return cleanName || 'Anonymous Writer';
  }
  return 'Anonymous Writer';
}

export function sanitizeGuidanceList(items: unknown): GuidanceItem[] {
  if (!Array.isArray(items)) return [];
  return items
    .slice(0, LIMITS.GUIDANCE_LIST_MAX)
    .map((item) => {
      const record = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      return {
        title: clampString(record.title, LIMITS.GUIDANCE_TITLE_MAX),
        guidance: clampString(record.guidance, LIMITS.GUIDANCE_BODY_MAX),
      };
    })
    .filter((item) => item.title.length > 0 && item.guidance.length > 0);
}

export function sanitizeQuestionsList(items: unknown): ReflectionQuestion[] {
  if (!Array.isArray(items)) return [];
  return items
    .slice(0, LIMITS.QUESTIONS_LIST_MAX)
    .map((item, idx) => {
      const record = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const rawId = typeof record.id === 'string' && record.id.trim() ? record.id.trim() : `q-${idx + 1}`;
      return {
        id: rawId.slice(0, LIMITS.QUESTION_ID_MAX),
        prompt: clampString(record.prompt, LIMITS.QUESTION_PROMPT_MAX),
        answer: clampString(record.answer, LIMITS.QUESTION_ANSWER_MAX),
      };
    })
    .filter((item) => item.prompt.length > 0);
}

export function sanitizeExploredFigures(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of items) {
    const val = clampString(item, LIMITS.FIGURE_NAME_MAX);
    if (val && !seen.has(val.toLowerCase())) {
      seen.add(val.toLowerCase());
      cleaned.push(val);
    }
    if (cleaned.length >= LIMITS.EXPLORED_FIGURES_MAX) break;
  }
  return cleaned;
}

export function formatArchivalDate(date: Date | null): string {
  if (!date) return 'Saving…';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function formatLongArchivalDate(date: Date | null): string {
  if (!date) {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date());
  }
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function formatRelativeNotificationTime(date: Date | null): string {
  if (!date) return 'Just now';
  const diffMs = Date.now() - date.getTime();
  if (diffMs < 60_000) return 'Just now';
  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return formatArchivalDate(date);
}
