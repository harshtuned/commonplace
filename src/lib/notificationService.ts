import {
  collection,
  deleteDoc,
  doc,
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
import { clampString, LIMITS } from '../types/journal';
import type { CommunityNotification, NotificationType } from '../types/journal';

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

function sanitizeNotificationType(val: unknown): NotificationType {
  if (val === 'resonance' || val === 'encouraging_note' || val === 'note_appreciated') {
    return val;
  }
  return 'resonance';
}

function generateNotificationId(): string {
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `notif_${Date.now()}_${randomPart}`;
}

export async function createCommunityNotification(params: {
  recipientUid: string;
  actorUid: string;
  actorLabel: string;
  type: NotificationType;
  entryId: string;
  noteId?: string;
  entryTitle: string;
  noteExcerpt?: string;
}): Promise<void> {
  const recipientUid = clampString(params.recipientUid, LIMITS.UID_MAX);
  const actorUid = clampString(params.actorUid, LIMITS.UID_MAX);

  // Never notify a user about their own actions
  if (!recipientUid || !actorUid || recipientUid === actorUid) {
    return;
  }

  const notifId = generateNotificationId();
  const ref = doc(db, 'users', recipientUid, 'notifications', notifId);
  const cleanLabel = clampString(params.actorLabel, LIMITS.AUTHOR_LABEL_MAX) || 'A fellow writer';
  const cleanTitle = clampString(params.entryTitle, LIMITS.TITLE_MAX) || 'Untitled Community Folio';
  const cleanExcerpt = clampString(params.noteExcerpt ?? '', LIMITS.NOTE_EXCERPT_MAX);
  const cleanNoteId = clampString(params.noteId ?? '', LIMITS.UID_MAX);

  try {
    await setDoc(ref, {
      recipientUid,
      actorUid,
      actorLabel: cleanLabel,
      type: params.type,
      entryId: clampString(params.entryId, LIMITS.UID_MAX),
      noteId: cleanNoteId,
      entryTitle: cleanTitle,
      noteExcerpt: cleanExcerpt,
      isRead: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    // Non-blocking: failing to deliver a notification must never break the primary community action
    console.warn('Unable to deliver community notification:', error);
  }
}

export function subscribeToNotifications(
  uid: string,
  onData: (notifications: CommunityNotification[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `users/${uid}/notifications`;
  const q = query(
    collection(db, 'users', uid, 'notifications'),
    where('recipientUid', '==', uid),
    limit(30)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: CommunityNotification[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          recipientUid: typeof data.recipientUid === 'string' ? data.recipientUid : uid,
          actorUid: typeof data.actorUid === 'string' ? data.actorUid : '',
          actorLabel:
            typeof data.actorLabel === 'string' && data.actorLabel.trim()
              ? data.actorLabel
              : 'A fellow writer',
          type: sanitizeNotificationType(data.type),
          entryId: typeof data.entryId === 'string' ? data.entryId : '',
          noteId: typeof data.noteId === 'string' ? data.noteId : '',
          entryTitle: typeof data.entryTitle === 'string' ? data.entryTitle : '',
          noteExcerpt: typeof data.noteExcerpt === 'string' ? data.noteExcerpt : '',
          isRead: Boolean(data.isRead),
          createdAt: toDateOrNull(data.createdAt),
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

export async function markNotificationRead(uid: string, notificationId: string): Promise<void> {
  const path = `users/${uid}/notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notificationId), {
      isRead: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(
  uid: string,
  notificationIds: string[]
): Promise<void> {
  if (notificationIds.length === 0) return;
  const path = `users/${uid}/notifications`;
  try {
    const batch = writeBatch(db);
    for (const id of notificationIds) {
      batch.update(doc(db, 'users', uid, 'notifications', id), {
        isRead: true,
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function dismissNotification(uid: string, notificationId: string): Promise<void> {
  const path = `users/${uid}/notifications/${notificationId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'notifications', notificationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
