import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  clampString,
  computeWordCount,
  LIMITS,
  sanitizeMood,
} from '../types/journal';
import type { CommunityEntry, EncouragingNote, EntryMood } from '../types/journal';

function toDateOrNull(val: unknown): Date | null {
  if (val instanceof Timestamp) {
    return val.toDate();
  }
  if (
    val &&
    typeof val === 'object' &&
    'toDate' in val &&
    typeof (val as { toDate: unknown }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate();
  }
  return null;
}

function parseCommunityEntry(id: string, data: Record<string, unknown>): CommunityEntry {
  return {
    id,
    authorUid: typeof data.authorUid === 'string' ? data.authorUid : '',
    authorLabel: typeof data.authorLabel === 'string' && data.authorLabel.trim() ? data.authorLabel : 'Anonymous Writer',
    visibility: 'public',
    title: typeof data.title === 'string' ? data.title : '',
    content: typeof data.content === 'string' ? data.content : '',
    mood: sanitizeMood(data.mood),
    wordCount:
      typeof data.wordCount === 'number'
        ? data.wordCount
        : computeWordCount(String(data.content ?? '')),
    historicalFigureName:
      typeof data.historicalFigureName === 'string' ? data.historicalFigureName : '',
    historicalEra: typeof data.historicalEra === 'string' ? data.historicalEra : '',
    resonanceCount: typeof data.resonanceCount === 'number' && data.resonanceCount >= 0 ? data.resonanceCount : 0,
    noteCount: typeof data.noteCount === 'number' && data.noteCount >= 0 ? data.noteCount : 0,
    createdAt: toDateOrNull(data.createdAt),
    updatedAt: toDateOrNull(data.updatedAt),
  };
}

function generateNoteId(): string {
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `note_${Date.now()}_${randomPart}`;
}

export async function publishOrUpdateCommunityEntry(
  authorUid: string,
  entryId: string,
  payload: {
    authorLabel: string;
    title: string;
    content: string;
    mood: EntryMood;
    historicalFigureName?: string;
    historicalEra?: string;
  }
): Promise<void> {
  const path = `communityEntries/${entryId}`;
  const ref = doc(db, 'communityEntries', entryId);

  const cleanContent = clampString(payload.content, LIMITS.CONTENT_MAX);
  const cleanTitle = clampString(payload.title, LIMITS.TITLE_MAX);
  const cleanMood = sanitizeMood(payload.mood);
  const cleanLabel = clampString(payload.authorLabel, LIMITS.AUTHOR_LABEL_MAX) || 'Anonymous Writer';
  const cleanFigure = clampString(payload.historicalFigureName ?? '', LIMITS.FIGURE_NAME_MAX);
  const cleanEra = clampString(payload.historicalEra ?? '', LIMITS.ERA_MAX);
  const wordCount = computeWordCount(cleanContent);

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        authorUid: clampString(authorUid, LIMITS.UID_MAX),
        authorLabel: cleanLabel,
        visibility: 'public',
        title: cleanTitle,
        content: cleanContent,
        mood: cleanMood,
        wordCount,
        historicalFigureName: cleanFigure,
        historicalEra: cleanEra,
        resonanceCount: 0,
        noteCount: 0,
        lastNoteId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        authorLabel: cleanLabel,
        title: cleanTitle,
        content: cleanContent,
        mood: cleanMood,
        wordCount,
        historicalFigureName: cleanFigure,
        historicalEra: cleanEra,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncCommunityEntryReflection(
  entryId: string,
  title: string,
  historicalFigureName: string,
  historicalEra: string
): Promise<void> {
  const path = `communityEntries/${entryId}`;
  const ref = doc(db, 'communityEntries', entryId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      title: clampString(title, LIMITS.TITLE_MAX),
      historicalFigureName: clampString(historicalFigureName, LIMITS.FIGURE_NAME_MAX),
      historicalEra: clampString(historicalEra, LIMITS.ERA_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function unpublishCommunityEntry(entryId: string): Promise<void> {
  const path = `communityEntries/${entryId}`;
  const ref = doc(db, 'communityEntries', entryId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await deleteDoc(ref);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToCommunityEntries(
  onData: (entries: CommunityEntry[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'communityEntries';
  const q = query(
    collection(db, 'communityEntries'),
    where('visibility', '==', 'public'),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) =>
        parseCommunityEntry(d.id, d.data() as Record<string, unknown>)
      );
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

export async function fetchPublicCommunityCandidates(
  excludeAuthorUid: string
): Promise<CommunityEntry[]> {
  const path = 'communityEntries';
  try {
    const q = query(
      collection(db, 'communityEntries'),
      where('visibility', '==', 'public'),
      limit(40)
    );
    const snap = await getDocs(q);
    const items = snap.docs
      .map((d) => parseCommunityEntry(d.id, d.data() as Record<string, unknown>))
      .filter((entry) => entry.authorUid !== excludeAuthorUid);

    items.sort((a, b) => {
      const timeA = a.createdAt ? a.createdAt.getTime() : 0;
      const timeB = b.createdAt ? b.createdAt.getTime() : 0;
      return timeB - timeA;
    });

    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function checkUserResonated(entryId: string, uid: string): Promise<boolean> {
  const path = `communityEntries/${entryId}/resonances/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'communityEntries', entryId, 'resonances', uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function toggleResonance(
  entryId: string,
  uid: string,
  currentlyResonated: boolean
): Promise<boolean> {
  const path = `communityEntries/${entryId}/resonances/${uid}`;
  const entryRef = doc(db, 'communityEntries', entryId);
  const resonanceRef = doc(db, 'communityEntries', entryId, 'resonances', uid);

  try {
    const batch = writeBatch(db);
    if (!currentlyResonated) {
      batch.set(resonanceRef, {
        uid: clampString(uid, LIMITS.UID_MAX),
        createdAt: serverTimestamp(),
      });
      batch.update(entryRef, {
        resonanceCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return true;
    } else {
      batch.delete(resonanceRef);
      batch.update(entryRef, {
        resonanceCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return false;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToEntryNotes(
  entryId: string,
  onData: (notes: EncouragingNote[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `communityEntries/${entryId}/notes`;
  const q = query(
    collection(db, 'communityEntries', entryId, 'notes'),
    where('visibility', '==', 'public'),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: EncouragingNote[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          authorUid: typeof data.authorUid === 'string' ? data.authorUid : '',
          authorLabel:
            typeof data.authorLabel === 'string' && data.authorLabel.trim()
              ? data.authorLabel
              : 'Anonymous Writer',
          body: typeof data.body === 'string' ? data.body : '',
          visibility: 'public',
          appreciationCount:
            typeof data.appreciationCount === 'number' && data.appreciationCount >= 0
              ? data.appreciationCount
              : 0,
          createdAt: toDateOrNull(data.createdAt),
        };
      });

      // Place the most appreciated encouraging notes at the top in descending order (newest breaks ties)
      items.sort((a, b) => {
        if (b.appreciationCount !== a.appreciationCount) {
          return b.appreciationCount - a.appreciationCount;
        }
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

export async function addEncouragingNote(
  entryId: string,
  authorUid: string,
  authorLabel: string,
  body: string
): Promise<string> {
  const noteId = generateNoteId();
  const path = `communityEntries/${entryId}/notes/${noteId}`;
  const cleanBody = clampString(body, LIMITS.NOTE_BODY_MAX);
  const cleanLabel = clampString(authorLabel, LIMITS.AUTHOR_LABEL_MAX) || 'Anonymous Writer';

  if (!cleanBody) {
    throw new Error('Write a brief encouraging note before sending.');
  }

  const entryRef = doc(db, 'communityEntries', entryId);
  const noteRef = doc(db, 'communityEntries', entryId, 'notes', noteId);

  try {
    const batch = writeBatch(db);
    batch.set(noteRef, {
      authorUid: clampString(authorUid, LIMITS.UID_MAX),
      authorLabel: cleanLabel,
      body: cleanBody,
      visibility: 'public',
      appreciationCount: 0,
      createdAt: serverTimestamp(),
    });
    batch.update(entryRef, {
      noteCount: increment(1),
      lastNoteId: noteId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return noteId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteEncouragingNote(entryId: string, noteId: string): Promise<void> {
  const path = `communityEntries/${entryId}/notes/${noteId}`;
  const entryRef = doc(db, 'communityEntries', entryId);
  const noteRef = doc(db, 'communityEntries', entryId, 'notes', noteId);

  try {
    const batch = writeBatch(db);
    batch.delete(noteRef);
    batch.update(entryRef, {
      noteCount: increment(-1),
      lastNoteId: noteId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function checkUserAppreciatedNotes(
  entryId: string,
  noteIds: string[],
  uid: string
): Promise<Set<string>> {
  const appreciated = new Set<string>();
  if (noteIds.length === 0) return appreciated;

  await Promise.all(
    noteIds.map(async (noteId) => {
      try {
        const snap = await getDoc(
          doc(db, 'communityEntries', entryId, 'notes', noteId, 'appreciations', uid)
        );
        if (snap.exists()) {
          appreciated.add(noteId);
        }
      } catch {
        // Ignore individual read failures so other notes still load cleanly
      }
    })
  );

  return appreciated;
}

export async function toggleNoteAppreciation(
  entryId: string,
  noteId: string,
  uid: string,
  currentlyAppreciated: boolean
): Promise<boolean> {
  const path = `communityEntries/${entryId}/notes/${noteId}/appreciations/${uid}`;
  const noteRef = doc(db, 'communityEntries', entryId, 'notes', noteId);
  const appreciationRef = doc(
    db,
    'communityEntries',
    entryId,
    'notes',
    noteId,
    'appreciations',
    uid
  );

  try {
    const batch = writeBatch(db);
    if (!currentlyAppreciated) {
      batch.set(appreciationRef, {
        uid: clampString(uid, LIMITS.UID_MAX),
        createdAt: serverTimestamp(),
      });
      batch.update(noteRef, {
        appreciationCount: increment(1),
      });
      await batch.commit();
      return true;
    } else {
      batch.delete(appreciationRef);
      batch.update(noteRef, {
        appreciationCount: increment(-1),
      });
      await batch.commit();
      return false;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
