import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  clampString,
  computeWordCount,
  LIMITS,
  sanitizeExploredFigures,
  sanitizeGuidanceList,
  sanitizeIdentityMode,
  sanitizeMood,
  sanitizeQuestionsList,
} from '../types/journal';
import type {
  EntryMood,
  JournalEntry,
  ReflectionApiResponse,
  ReflectionQuestion,
  SharingPreferences,
} from '../types/journal';

function toDateOrNull(val: unknown): Date | null {
  if (val instanceof Timestamp) {
    return val.toDate();
  }
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: unknown }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate();
  }
  return null;
}

function generateEntryId(): string {
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `entry_${Date.now()}_${randomPart}`;
}

export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: clampString(user.uid, LIMITS.UID_MAX),
        displayName: clampString(user.displayName || 'Journal Writer', LIMITS.DISPLAY_NAME_MAX),
        email: clampString(user.email || '', LIMITS.EMAIL_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToEntries(
  uid: string,
  onData: (entries: JournalEntry[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `users/${uid}/entries`;
  const q = query(
    collection(db, 'users', uid, 'entries'),
    where('uid', '==', uid),
    limit(100)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: JournalEntry[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          uid: typeof data.uid === 'string' ? data.uid : uid,
          title: typeof data.title === 'string' ? data.title : '',
          content: typeof data.content === 'string' ? data.content : '',
          mood: sanitizeMood(data.mood),
          wordCount: typeof data.wordCount === 'number' ? data.wordCount : computeWordCount(String(data.content ?? '')),
          hasReflection: Boolean(data.hasReflection),
          reflectionSummary: typeof data.reflectionSummary === 'string' ? data.reflectionSummary : '',
          historicalFigureName: typeof data.historicalFigureName === 'string' ? data.historicalFigureName : '',
          historicalEra: typeof data.historicalEra === 'string' ? data.historicalEra : '',
          historicalDiscipline: typeof data.historicalDiscipline === 'string' ? data.historicalDiscipline : '',
          historicalSituation: typeof data.historicalSituation === 'string' ? data.historicalSituation : '',
          historicalResponse: typeof data.historicalResponse === 'string' ? data.historicalResponse : '',
          historicalLesson: typeof data.historicalLesson === 'string' ? data.historicalLesson : '',
          historicalQuote: typeof data.historicalQuote === 'string' ? data.historicalQuote : '',
          historicalQuoteContext: typeof data.historicalQuoteContext === 'string' ? data.historicalQuoteContext : '',
          whatToDo: sanitizeGuidanceList(data.whatToDo),
          whatNotToDo: sanitizeGuidanceList(data.whatNotToDo),
          reflectionQuestions: sanitizeQuestionsList(data.reflectionQuestions),
          exploredFigures: sanitizeExploredFigures(data.exploredFigures),
          isShared: Boolean(data.isShared),
          authorIdentityMode: sanitizeIdentityMode(data.authorIdentityMode),
          authorPenName: typeof data.authorPenName === 'string' ? data.authorPenName : '',
          createdAt: toDateOrNull(data.createdAt),
          updatedAt: toDateOrNull(data.updatedAt),
        };
      });

      items.sort((a, b) => {
        const timeA = a.createdAt ? a.createdAt.getTime() : Number.MAX_SAFE_INTEGER;
        const timeB = b.createdAt ? b.createdAt.getTime() : Number.MAX_SAFE_INTEGER;
        return timeB - timeA;
      });

      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createJournalEntry(
  uid: string,
  draft: {
    title: string;
    content: string;
    mood: EntryMood;
    sharing?: SharingPreferences;
  }
): Promise<string> {
  const entryId = generateEntryId();
  const path = `users/${uid}/entries/${entryId}`;
  const cleanContent = clampString(draft.content, LIMITS.CONTENT_MAX);
  const cleanTitle = clampString(draft.title, LIMITS.TITLE_MAX);
  const cleanMood = sanitizeMood(draft.mood);
  const wordCount = computeWordCount(cleanContent);
  const isShared = Boolean(draft.sharing?.isShared);
  const authorIdentityMode = sanitizeIdentityMode(draft.sharing?.authorIdentityMode);
  const authorPenName = clampString(draft.sharing?.authorPenName ?? '', LIMITS.PEN_NAME_MAX);

  if (cleanContent.length < LIMITS.CONTENT_MIN) {
    throw new Error('Journal entry content cannot be empty.');
  }

  try {
    await setDoc(doc(db, 'users', uid, 'entries', entryId), {
      uid: clampString(uid, LIMITS.UID_MAX),
      title: cleanTitle,
      content: cleanContent,
      mood: cleanMood,
      wordCount,
      hasReflection: false,
      reflectionSummary: '',
      historicalFigureName: '',
      historicalEra: '',
      historicalDiscipline: '',
      historicalSituation: '',
      historicalResponse: '',
      historicalLesson: '',
      historicalQuote: '',
      historicalQuoteContext: '',
      whatToDo: [],
      whatNotToDo: [],
      reflectionQuestions: [],
      exploredFigures: [],
      isShared,
      authorIdentityMode,
      authorPenName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return entryId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateJournalEntryText(
  uid: string,
  entryId: string,
  draft: {
    title: string;
    content: string;
    mood: EntryMood;
    sharing?: SharingPreferences;
  }
): Promise<void> {
  const path = `users/${uid}/entries/${entryId}`;
  const cleanContent = clampString(draft.content, LIMITS.CONTENT_MAX);
  const cleanTitle = clampString(draft.title, LIMITS.TITLE_MAX);
  const cleanMood = sanitizeMood(draft.mood);
  const wordCount = computeWordCount(cleanContent);

  if (cleanContent.length < LIMITS.CONTENT_MIN) {
    throw new Error('Journal entry content cannot be empty.');
  }

  const updatePayload: Record<string, unknown> = {
    title: cleanTitle,
    content: cleanContent,
    mood: cleanMood,
    wordCount,
    updatedAt: serverTimestamp(),
  };

  if (draft.sharing) {
    updatePayload.isShared = Boolean(draft.sharing.isShared);
    updatePayload.authorIdentityMode = sanitizeIdentityMode(draft.sharing.authorIdentityMode);
    updatePayload.authorPenName = clampString(draft.sharing.authorPenName, LIMITS.PEN_NAME_MAX);
  }

  try {
    await updateDoc(doc(db, 'users', uid, 'entries', entryId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateEntrySharing(
  uid: string,
  entryId: string,
  sharing: SharingPreferences
): Promise<void> {
  const path = `users/${uid}/entries/${entryId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'entries', entryId), {
      isShared: Boolean(sharing.isShared),
      authorIdentityMode: sanitizeIdentityMode(sharing.authorIdentityMode),
      authorPenName: clampString(sharing.authorPenName, LIMITS.PEN_NAME_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function applyReflectionToEntry(
  uid: string,
  entryId: string,
  reflection: ReflectionApiResponse,
  existingTitle: string,
  previousExploredFigures: string[]
): Promise<void> {
  const path = `users/${uid}/entries/${entryId}`;
  const figureName = clampString(reflection.historicalParallel?.figureName, LIMITS.FIGURE_NAME_MAX);
  const exploredFigures = sanitizeExploredFigures([...previousExploredFigures, figureName]);
  const finalTitle = clampString(existingTitle || reflection.suggestedTitle || 'Untitled Entry', LIMITS.TITLE_MAX);

  const questions: ReflectionQuestion[] = sanitizeQuestionsList(
    (reflection.questions ?? []).map((q, index) => ({
      id: `q-${Date.now()}-${index + 1}`.slice(0, LIMITS.QUESTION_ID_MAX),
      prompt: q.prompt,
      answer: '',
    }))
  );

  try {
    await updateDoc(doc(db, 'users', uid, 'entries', entryId), {
      title: finalTitle,
      hasReflection: true,
      reflectionSummary: clampString(reflection.reflectionSummary, LIMITS.SUMMARY_MAX),
      historicalFigureName: figureName,
      historicalEra: clampString(reflection.historicalParallel?.era, LIMITS.ERA_MAX),
      historicalDiscipline: clampString(reflection.historicalParallel?.discipline, LIMITS.DISCIPLINE_MAX),
      historicalSituation: clampString(reflection.historicalParallel?.situation, LIMITS.SITUATION_MAX),
      historicalResponse: clampString(reflection.historicalParallel?.howTheyDealtWithIt, LIMITS.RESPONSE_MAX),
      historicalLesson: clampString(reflection.historicalParallel?.keyLesson, LIMITS.LESSON_MAX),
      historicalQuote: clampString(reflection.historicalParallel?.quote, LIMITS.QUOTE_MAX),
      historicalQuoteContext: clampString(reflection.historicalParallel?.quoteContext, LIMITS.QUOTE_CONTEXT_MAX),
      whatToDo: sanitizeGuidanceList(reflection.whatToDo),
      whatNotToDo: sanitizeGuidanceList(reflection.whatNotToDo),
      reflectionQuestions: questions,
      exploredFigures,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function swapHistoricalParallelOnEntry(
  uid: string,
  entryId: string,
  reflection: ReflectionApiResponse,
  previousExploredFigures: string[]
): Promise<void> {
  const path = `users/${uid}/entries/${entryId}`;
  const figureName = clampString(reflection.historicalParallel?.figureName, LIMITS.FIGURE_NAME_MAX);
  const exploredFigures = sanitizeExploredFigures([...previousExploredFigures, figureName]);

  try {
    await updateDoc(doc(db, 'users', uid, 'entries', entryId), {
      historicalFigureName: figureName,
      historicalEra: clampString(reflection.historicalParallel?.era, LIMITS.ERA_MAX),
      historicalDiscipline: clampString(reflection.historicalParallel?.discipline, LIMITS.DISCIPLINE_MAX),
      historicalSituation: clampString(reflection.historicalParallel?.situation, LIMITS.SITUATION_MAX),
      historicalResponse: clampString(reflection.historicalParallel?.howTheyDealtWithIt, LIMITS.RESPONSE_MAX),
      historicalLesson: clampString(reflection.historicalParallel?.keyLesson, LIMITS.LESSON_MAX),
      historicalQuote: clampString(reflection.historicalParallel?.quote, LIMITS.QUOTE_MAX),
      historicalQuoteContext: clampString(reflection.historicalParallel?.quoteContext, LIMITS.QUOTE_CONTEXT_MAX),
      whatToDo: sanitizeGuidanceList(reflection.whatToDo),
      whatNotToDo: sanitizeGuidanceList(reflection.whatNotToDo),
      exploredFigures,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveReflectionAnswers(
  uid: string,
  entryId: string,
  questions: ReflectionQuestion[]
): Promise<void> {
  const path = `users/${uid}/entries/${entryId}`;
  const sanitized = sanitizeQuestionsList(questions);

  try {
    await updateDoc(doc(db, 'users', uid, 'entries', entryId), {
      reflectionQuestions: sanitized,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteJournalEntry(uid: string, entryId: string): Promise<void> {
  const path = `users/${uid}/entries/${entryId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'entries', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
