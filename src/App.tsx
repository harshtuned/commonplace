import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TopBar } from './components/TopBar';
import type { AppView } from './components/TopBar';
import { EditorialWelcome } from './components/EditorialWelcome';
import { WriteWorkspace } from './components/WriteWorkspace';
import { ArchiveView } from './components/ArchiveView';
import { PrecedentsView } from './components/PrecedentsView';
import { CommunityView } from './components/CommunityView';
import { AccountView } from './components/AccountView';
import { PenCursor } from './components/PenCursor';
import { LiveNotificationToast } from './components/LiveNotificationToast';
import { FloatingPagesOverlay } from './components/FloatingPagesOverlay';
import {
  applyReflectionToEntry,
  createJournalEntry,
  deleteJournalEntry,
  saveReflectionAnswers,
  subscribeToEntries,
  swapHistoricalParallelOnEntry,
  updateEntrySharing,
  updateJournalEntryText,
} from './lib/journalService';
import {
  fetchPublicCommunityCandidates,
  publishOrUpdateCommunityEntry,
  subscribeToCommunityEntries,
  syncCommunityEntryReflection,
  unpublishCommunityEntry,
} from './lib/communityService';
import {
  dismissNotification,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeToNotifications,
} from './lib/notificationService';
import { requestKindredMatches, requestReflection } from './lib/reflectApi';
import { resolveAuthorLabel } from './types/journal';
import type {
  CommunityEntry,
  CommunityNotification,
  EntryMood,
  JournalEntry,
  KindredMatch,
  ReflectionQuestion,
  SharingPreferences,
} from './types/journal';

interface MatchRecord {
  matches: KindredMatch[];
  checked: boolean;
}

const EFFECTS_3D_STORAGE_KEY = 'commonplace_3d_effects';

function getInitial3DEffectsPreference(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const saved = window.localStorage.getItem(EFFECTS_3D_STORAGE_KEY);
    if (saved === 'true') return true;
    if (saved === 'false') return false;
  } catch {
    // Ignore storage access errors in restricted frames
  }
  try {
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return true;
  }
}

function CommonplaceShell() {
  const { user, authReady, signingIn, authError, signInWithGoogle, signOutUser } = useAuth();

  const [effects3DEnabled, setEffects3DEnabled] = useState<boolean>(() =>
    getInitial3DEffectsPreference()
  );

  const handleToggleEffects3D = useCallback(() => {
    setEffects3DEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(EFFECTS_3D_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }, []);

  const [activeView, setActiveView] = useState<AppView>('write');
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [entriesLoading, setEntriesLoading] = useState(false);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);

  const [communityEntries, setCommunityEntries] = useState<CommunityEntry[]>([]);
  const [communityLoading, setCommunityLoading] = useState(false);
  const [communityError, setCommunityError] = useState<string | null>(null);
  const [selectedCommunityEntryId, setSelectedCommunityEntryId] = useState<string | null>(null);
  const [communityReturnToWrite, setCommunityReturnToWrite] = useState(false);

  const [activeEntryId, setActiveEntryId] = useState<string | null>(null);
  const [isComposingNew, setIsComposingNew] = useState(true);

  const [savingEntry, setSavingEntry] = useState(false);
  const [updatingShare, setUpdatingShare] = useState(false);
  const [reflecting, setReflecting] = useState(false);
  const [swappingParallel, setSwappingParallel] = useState(false);
  const [reflectionError, setReflectionError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [matchesByEntryId, setMatchesByEntryId] = useState<Record<string, MatchRecord>>({});
  const [matchingLoading, setMatchingLoading] = useState(false);
  const [matchingError, setMatchingError] = useState<string | null>(null);
  const matchRequestSeq = useRef(0);

  const [notifications, setNotifications] = useState<CommunityNotification[]>([]);
  const [liveToast, setLiveToast] = useState<CommunityNotification | null>(null);
  const seenNotificationIds = useRef<Set<string>>(new Set());
  const notificationsInitialized = useRef(false);

  const uid = user?.uid;
  const userDisplayName = user?.displayName || 'Journal Writer';

  // Subscribe to owner's private journal entries
  useEffect(() => {
    if (!authReady || !uid) {
      setEntries([]);
      setEntriesLoading(false);
      setActiveEntryId(null);
      setIsComposingNew(true);
      setMatchesByEntryId({});
      return;
    }

    setEntriesLoading(true);
    setFirestoreError(null);

    const unsubscribe = subscribeToEntries(
      uid,
      (nextEntries) => {
        setEntries(nextEntries);
        setEntriesLoading(false);
      },
      (err) => {
        setEntriesLoading(false);
        setFirestoreError(
          err.message.includes('Quota exceeded')
            ? 'Daily database quota has been reached. Quota resets at midnight Pacific.'
            : 'Unable to sync your archive right now. Please refresh or sign in again.'
        );
      }
    );

    return unsubscribe;
  }, [authReady, uid]);

  // Subscribe to public community reading room entries
  useEffect(() => {
    if (!authReady || !uid) {
      setCommunityEntries([]);
      setCommunityLoading(false);
      setCommunityError(null);
      setSelectedCommunityEntryId(null);
      return;
    }

    setCommunityLoading(true);
    setCommunityError(null);

    const unsubscribe = subscribeToCommunityEntries(
      (nextCommunity) => {
        setCommunityEntries(nextCommunity);
        setCommunityLoading(false);
      },
      (err) => {
        setCommunityLoading(false);
        setCommunityError(
          err.message.includes('Quota exceeded')
            ? 'Daily database quota has been reached. Quota resets at midnight Pacific.'
            : 'Unable to load the Community reading room right now.'
        );
      }
    );

    return unsubscribe;
  }, [authReady, uid]);

  // Subscribe to real-time private notifications for the signed-in user
  useEffect(() => {
    if (!authReady || !uid) {
      setNotifications([]);
      setLiveToast(null);
      seenNotificationIds.current = new Set();
      notificationsInitialized.current = false;
      return;
    }

    notificationsInitialized.current = false;
    seenNotificationIds.current = new Set();

    const unsubscribe = subscribeToNotifications(
      uid,
      (nextNotifications) => {
        if (!notificationsInitialized.current) {
          notificationsInitialized.current = true;
          nextNotifications.forEach((n) => seenNotificationIds.current.add(n.id));
        } else {
          const newlyArrivedUnread = nextNotifications.find(
            (n) => !n.isRead && !seenNotificationIds.current.has(n.id)
          );
          nextNotifications.forEach((n) => seenNotificationIds.current.add(n.id));
          if (newlyArrivedUnread) {
            setLiveToast(newlyArrivedUnread);
          }
        }
        setNotifications(nextNotifications);
      },
      () => {
        // Silently degrade notification feed if offline/quota exceeded
      }
    );

    return unsubscribe;
  }, [authReady, uid]);

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const handleOpenNotification = useCallback(
    (notification: CommunityNotification) => {
      if (uid && !notification.isRead) {
        void markNotificationRead(uid, notification.id).catch(() => undefined);
      }
      setLiveToast((current) => (current?.id === notification.id ? null : current));
      setSelectedCommunityEntryId(notification.entryId || null);
      setCommunityReturnToWrite(false);
      setActiveView('community');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [uid]
  );

  const handleMarkAllNotificationsRead = useCallback(() => {
    if (!uid) return;
    const unreadIds = notifications.filter((n) => !n.isRead).map((n) => n.id);
    if (unreadIds.length === 0) return;
    void markAllNotificationsRead(uid, unreadIds).catch(() => undefined);
  }, [uid, notifications]);

  const handleDismissNotification = useCallback(
    (notificationId: string) => {
      if (!uid) return;
      setLiveToast((current) => (current?.id === notificationId ? null : current));
      void dismissNotification(uid, notificationId).catch(() => undefined);
    },
    [uid]
  );

  const handleCloseLiveToast = useCallback(() => {
    setLiveToast(null);
  }, []);

  const activeEntry = useMemo(
    () => (activeEntryId ? entries.find((e) => e.id === activeEntryId) ?? null : null),
    [entries, activeEntryId]
  );

  const flashNotice = (message: string) => {
    setStatusNotice(message);
    setTimeout(() => {
      setStatusNotice((current) => (current === message ? null : current));
    }, 3200);
  };

  // Run AI kindred-entry matching against publicly shared entries from other writers
  const runKindredMatch = useCallback(
    async (entry: { id: string; title: string; content: string; mood: EntryMood }) => {
      if (!uid) return;
      const reqId = ++matchRequestSeq.current;
      setMatchingLoading(true);
      setMatchingError(null);

      try {
        const candidates = await fetchPublicCommunityCandidates(uid);
        if (reqId !== matchRequestSeq.current) return;

        if (candidates.length === 0) {
          setMatchesByEntryId((prev) => ({
            ...prev,
            [entry.id]: { matches: [], checked: true },
          }));
          return;
        }

        const hydrated = await requestKindredMatches({
          entry: {
            title: entry.title,
            content: entry.content,
            mood: entry.mood,
          },
          candidates,
        });

        if (reqId !== matchRequestSeq.current) return;

        setMatchesByEntryId((prev) => ({
          ...prev,
          [entry.id]: { matches: hydrated, checked: true },
        }));
      } catch (err) {
        if (reqId !== matchRequestSeq.current) return;
        setMatchingError(
          err instanceof Error
            ? err.message
            : 'Unable to check for kindred community entries right now.'
        );
      } finally {
        if (reqId === matchRequestSeq.current) {
          setMatchingLoading(false);
        }
      }
    },
    [uid]
  );

  // Resolve live community entry objects for active entry's matches (so counts stay fresh and unpublished entries drop out)
  const activeMatchState = useMemo(() => {
    if (!activeEntryId) {
      return { matches: [] as KindredMatch[], checked: false };
    }
    const record = matchesByEntryId[activeEntryId];
    if (!record) {
      return { matches: [] as KindredMatch[], checked: false };
    }
    const liveById = new Map(communityEntries.map((c) => [c.id, c]));
    const liveMatches = record.matches
      .map((m) => {
        const fresh = liveById.get(m.entry.id);
        return fresh ? { ...m, entry: fresh } : m;
      })
      .filter((m) => communityEntries.length === 0 || liveById.has(m.entry.id));

    return { matches: liveMatches, checked: record.checked };
  }, [activeEntryId, matchesByEntryId, communityEntries]);

  // Spotlight matches for Community tab (from active entry or most recent matched entry)
  const latestKindredMatches = useMemo(() => {
    const liveById = new Map(communityEntries.map((c) => [c.id, c]));
    const targetId =
      (activeEntryId && matchesByEntryId[activeEntryId]?.matches.length ? activeEntryId : null) ||
      entries.find((e) => (matchesByEntryId[e.id]?.matches.length ?? 0) > 0)?.id ||
      null;

    if (!targetId) return [];
    const record = matchesByEntryId[targetId];
    if (!record) return [];
    return record.matches
      .map((m) => {
        const fresh = liveById.get(m.entry.id);
        return fresh ? { ...m, entry: fresh } : null;
      })
      .filter((m): m is KindredMatch => m !== null);
  }, [activeEntryId, entries, matchesByEntryId, communityEntries]);

  const handleStartNewEntry = () => {
    setActiveEntryId(null);
    setIsComposingNew(true);
    setReflectionError(null);
    setMatchingError(null);
    setActiveView('write');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectEntry = (entryId: string) => {
    setActiveEntryId(entryId);
    setIsComposingNew(false);
    setReflectionError(null);
    setMatchingError(null);
    setActiveView('write');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    const entry = entries.find((e) => e.id === entryId);
    if (entry && !matchesByEntryId[entryId]?.checked) {
      void runKindredMatch({
        id: entry.id,
        title: entry.title,
        content: entry.content,
        mood: entry.mood,
      });
    }
  };

  const handleOpenCommunityEntryFromMatch = (communityEntryId: string) => {
    setSelectedCommunityEntryId(communityEntryId);
    setCommunityReturnToWrite(true);
    setActiveView('community');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveDraft = async (
    draft: { title: string; content: string; mood: EntryMood; sharing: SharingPreferences },
    existingId?: string
  ) => {
    if (!uid) return;
    setSavingEntry(true);
    setReflectionError(null);
    try {
      let targetId = existingId;
      const prevEntry = existingId ? entries.find((e) => e.id === existingId) : undefined;

      if (existingId) {
        await updateJournalEntryText(uid, existingId, draft);
      } else {
        targetId = await createJournalEntry(uid, draft);
      }

      if (!targetId) return;

      // Sync opt-in community sharing
      if (draft.sharing.isShared) {
        const authorLabel = resolveAuthorLabel(
          draft.sharing.authorIdentityMode,
          draft.sharing.authorPenName,
          userDisplayName
        );
        await publishOrUpdateCommunityEntry(uid, targetId, {
          authorLabel,
          title: draft.title,
          content: draft.content,
          mood: draft.mood,
          historicalFigureName: prevEntry?.historicalFigureName ?? '',
          historicalEra: prevEntry?.historicalEra ?? '',
        });
      } else if (prevEntry?.isShared) {
        await unpublishCommunityEntry(targetId);
      }

      setActiveEntryId(targetId);
      setIsComposingNew(false);
      flashNotice(
        draft.sharing.isShared
          ? existingId
            ? 'Entry updated and shared with the Community.'
            : 'Draft saved and shared with the Community.'
          : existingId
            ? 'Entry changes saved to your archive.'
            : 'Draft saved to your archive.'
      );

      // Non-blocking kindred match lookup
      void runKindredMatch({
        id: targetId,
        title: draft.title,
        content: draft.content,
        mood: draft.mood,
      });
    } catch (err) {
      setReflectionError(err instanceof Error ? err.message : 'Unable to save entry.');
    } finally {
      setSavingEntry(false);
    }
  };

  const handleSaveAndReflect = async (
    draft: { title: string; content: string; mood: EntryMood; sharing: SharingPreferences },
    existingId?: string
  ) => {
    if (!uid) return;
    setSavingEntry(true);
    setReflectionError(null);

    let targetId = existingId;
    let previousExplored: string[] = [];
    const prevEntry = existingId ? entries.find((e) => e.id === existingId) : undefined;

    try {
      if (existingId) {
        previousExplored = prevEntry?.exploredFigures ?? [];
        await updateJournalEntryText(uid, existingId, draft);
      } else {
        targetId = await createJournalEntry(uid, draft);
      }

      if (!targetId) return;

      if (draft.sharing.isShared) {
        const authorLabel = resolveAuthorLabel(
          draft.sharing.authorIdentityMode,
          draft.sharing.authorPenName,
          userDisplayName
        );
        await publishOrUpdateCommunityEntry(uid, targetId, {
          authorLabel,
          title: draft.title,
          content: draft.content,
          mood: draft.mood,
          historicalFigureName: prevEntry?.historicalFigureName ?? '',
          historicalEra: prevEntry?.historicalEra ?? '',
        });
      } else if (prevEntry?.isShared) {
        await unpublishCommunityEntry(targetId);
      }

      setActiveEntryId(targetId);
      setIsComposingNew(false);
      setSavingEntry(false);
      setReflecting(true);

      // Run kindred match in parallel with the reflection brief
      void runKindredMatch({
        id: targetId,
        title: draft.title,
        content: draft.content,
        mood: draft.mood,
      });

      const reflection = await requestReflection({
        content: draft.content,
        title: draft.title,
        mood: draft.mood,
        mode: 'full',
      });

      await applyReflectionToEntry(uid, targetId, reflection, draft.title, previousExplored);

      if (draft.sharing.isShared) {
        const finalTitle = draft.title.trim() || reflection.suggestedTitle || 'Untitled Entry';
        await syncCommunityEntryReflection(
          targetId,
          finalTitle,
          reflection.historicalParallel?.figureName ?? '',
          reflection.historicalParallel?.era ?? ''
        );
      }

      flashNotice(
        draft.sharing.isShared
          ? 'Entry, reflection brief, and Community folio saved.'
          : 'Entry and reflection brief saved.'
      );
    } catch (err) {
      setReflectionError(
        err instanceof Error ? err.message : 'Could not complete your reflection brief.'
      );
    } finally {
      setSavingEntry(false);
      setReflecting(false);
    }
  };

  const handleUpdateEntrySharing = async (entry: JournalEntry, sharing: SharingPreferences) => {
    if (!uid) return;
    setUpdatingShare(true);
    setReflectionError(null);
    try {
      await updateEntrySharing(uid, entry.id, sharing);
      if (sharing.isShared) {
        const authorLabel = resolveAuthorLabel(
          sharing.authorIdentityMode,
          sharing.authorPenName,
          userDisplayName
        );
        await publishOrUpdateCommunityEntry(uid, entry.id, {
          authorLabel,
          title: entry.title,
          content: entry.content,
          mood: entry.mood,
          historicalFigureName: entry.historicalFigureName,
          historicalEra: entry.historicalEra,
        });
        flashNotice(`Shared in Community as ${authorLabel}.`);
      } else {
        await unpublishCommunityEntry(entry.id);
        flashNotice('Entry is now private and removed from Community.');
      }
    } catch (err) {
      setReflectionError(
        err instanceof Error ? err.message : 'Could not update community sharing settings.'
      );
    } finally {
      setUpdatingShare(false);
    }
  };

  const handleUnpublishFromCommunity = async (entryId: string) => {
    if (!uid) return;
    await unpublishCommunityEntry(entryId);
    const matchingPrivate = entries.find((e) => e.id === entryId);
    if (matchingPrivate?.isShared) {
      await updateEntrySharing(uid, entryId, {
        isShared: false,
        authorIdentityMode: matchingPrivate.authorIdentityMode,
        authorPenName: matchingPrivate.authorPenName,
      });
    }
    flashNotice('Folio removed from the Community reading room.');
  };

  const handleGenerateReflectionForEntry = async (entry: JournalEntry) => {
    if (!uid) return;
    setReflecting(true);
    setReflectionError(null);
    try {
      const reflection = await requestReflection({
        content: entry.content,
        title: entry.title,
        mood: entry.mood,
        mode: 'full',
      });
      await applyReflectionToEntry(uid, entry.id, reflection, entry.title, entry.exploredFigures);

      if (entry.isShared) {
        const finalTitle = entry.title.trim() || reflection.suggestedTitle || 'Untitled Entry';
        await syncCommunityEntryReflection(
          entry.id,
          finalTitle,
          reflection.historicalParallel?.figureName ?? '',
          reflection.historicalParallel?.era ?? ''
        );
      }

      flashNotice('Reflection brief updated.');
    } catch (err) {
      setReflectionError(
        err instanceof Error ? err.message : 'Could not generate a reflection brief right now.'
      );
    } finally {
      setReflecting(false);
    }
  };

  const handleExploreAnotherParallel = async (entry: JournalEntry) => {
    if (!uid) return;
    setSwappingParallel(true);
    setReflectionError(null);
    try {
      const excludeList =
        entry.exploredFigures.length > 0
          ? entry.exploredFigures
          : entry.historicalFigureName
            ? [entry.historicalFigureName]
            : [];

      const reflection = await requestReflection({
        content: entry.content,
        title: entry.title,
        mood: entry.mood,
        mode: 'parallel',
        excludeFigures: excludeList,
      });

      await swapHistoricalParallelOnEntry(uid, entry.id, reflection, excludeList);

      if (entry.isShared) {
        await syncCommunityEntryReflection(
          entry.id,
          entry.title,
          reflection.historicalParallel?.figureName ?? '',
          reflection.historicalParallel?.era ?? ''
        );
      }

      flashNotice(`Now showing parallel with ${reflection.historicalParallel.figureName}.`);
    } catch (err) {
      setReflectionError(
        err instanceof Error ? err.message : 'Could not load another historical parallel.'
      );
    } finally {
      setSwappingParallel(false);
    }
  };

  const handleSaveReflectionAnswers = async (
    entryId: string,
    updatedQuestions: ReflectionQuestion[]
  ) => {
    if (!uid) return;
    await saveReflectionAnswers(uid, entryId, updatedQuestions);
  };

  const handleDeleteEntry = async (entryId: string) => {
    if (!uid) return;
    const existing = entries.find((e) => e.id === entryId);
    await deleteJournalEntry(uid, entryId);
    if (existing?.isShared) {
      try {
        await unpublishCommunityEntry(entryId);
      } catch {
        // Community copy may already be removed
      }
    }
    setActiveEntryId(null);
    setIsComposingNew(true);
    setActiveView('archive');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F3EBD8] flex items-center justify-center px-6">
        <div className="text-center">
          <p className="font-editorial text-2xl font-semibold text-[#261C15] mb-2">Commonplace</p>
          <p className="tabular-meta text-xs text-[#615040]">Opening your volume…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen text-[#261C15] flex flex-col">
      <FloatingPagesOverlay enabled={effects3DEnabled} />

      <TopBar
        isAuthenticated={Boolean(user)}
        activeView={activeView}
        notifications={notifications}
        unreadNotificationCount={unreadNotificationCount}
        onSelectView={(view) => {
          if (view === 'community') {
            setSelectedCommunityEntryId(null);
            setCommunityReturnToWrite(false);
          }
          setActiveView(view);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onNewEntry={handleStartNewEntry}
        onSignIn={() => void signInWithGoogle()}
        signingIn={signingIn}
        onOpenNotification={handleOpenNotification}
        onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
        onDismissNotification={handleDismissNotification}
      />

      {firestoreError && user && (
        <div role="alert" className="max-w-6xl w-full mx-auto px-5 sm:px-8 pt-6">
          <div className="border border-[#7A1F2B]/35 bg-[#7A1F2B]/6 px-4 py-3 text-sm text-[#7A1F2B]">
            {firestoreError}
          </div>
        </div>
      )}

      <div className="flex-1">
        {!user ? (
          <EditorialWelcome
            onSignIn={() => void signInWithGoogle()}
            signingIn={signingIn}
            authError={authError}
          />
        ) : activeView === 'write' ? (
          <WriteWorkspace
            userDisplayName={userDisplayName}
            activeEntry={activeEntry}
            recentEntries={entries}
            isComposingNew={isComposingNew}
            reflecting={reflecting}
            swappingParallel={swappingParallel}
            savingEntry={savingEntry}
            updatingShare={updatingShare}
            reflectionError={reflectionError}
            statusNotice={statusNotice}
            kindredMatches={activeMatchState.matches}
            matchingLoading={matchingLoading}
            matchingError={matchingError}
            hasCheckedMatches={activeMatchState.checked}
            onStartNewEntry={handleStartNewEntry}
            onSelectEntry={handleSelectEntry}
            onSaveDraft={handleSaveDraft}
            onSaveAndReflect={handleSaveAndReflect}
            onUpdateEntrySharing={handleUpdateEntrySharing}
            onGenerateReflectionForEntry={handleGenerateReflectionForEntry}
            onExploreAnotherParallel={handleExploreAnotherParallel}
            onSaveReflectionAnswers={handleSaveReflectionAnswers}
            onDeleteEntry={handleDeleteEntry}
            onGoToArchive={() => {
              setActiveView('archive');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenCommunityEntry={handleOpenCommunityEntryFromMatch}
            onRefreshMatches={() => {
              if (activeEntry) {
                void runKindredMatch({
                  id: activeEntry.id,
                  title: activeEntry.title,
                  content: activeEntry.content,
                  mood: activeEntry.mood,
                });
              }
            }}
            onOpenCommunity={() => {
              setSelectedCommunityEntryId(null);
              setCommunityReturnToWrite(false);
              setActiveView('community');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : activeView === 'archive' ? (
          <ArchiveView
            entries={entries}
            loading={entriesLoading}
            onSelectEntry={handleSelectEntry}
            onStartNewEntry={handleStartNewEntry}
          />
        ) : activeView === 'precedents' ? (
          <PrecedentsView
            entries={entries}
            onSelectEntry={handleSelectEntry}
            onStartNewEntry={handleStartNewEntry}
          />
        ) : activeView === 'community' ? (
          <CommunityView
            entries={communityEntries}
            loading={communityLoading}
            error={communityError}
            currentUserUid={user.uid}
            currentUserDisplayName={userDisplayName}
            selectedEntryId={selectedCommunityEntryId}
            returnToWrite={communityReturnToWrite}
            latestKindredMatches={latestKindredMatches}
            onSelectEntry={(id) => {
              setSelectedCommunityEntryId(id);
              if (id === null) {
                setCommunityReturnToWrite(false);
              }
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onReturnToWrite={() => {
              setCommunityReturnToWrite(false);
              setActiveView('write');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onStartNewEntry={handleStartNewEntry}
            onUnpublishOwnEntry={handleUnpublishFromCommunity}
          />
        ) : (
          <AccountView
            user={user}
            entries={entries}
            effects3DEnabled={effects3DEnabled}
            onToggleEffects3D={handleToggleEffects3D}
            onSignOut={() => void signOutUser()}
          />
        )}
      </div>

      <footer className="double-rule-t bg-[#EFE6D1]/85 mt-16">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-[#615040]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-editorial text-sm font-semibold text-[#261C15]">Commonplace</span>
            <span className="italic">Personal reflection paired with world history</span>
          </div>
          <button
            type="button"
            onClick={handleToggleEffects3D}
            aria-pressed={effects3DEnabled}
            className="btn-parchment inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{effects3DEnabled ? '3D Pages: On' : '3D Pages: Off'}</span>
          </button>
        </div>
      </footer>

      {user && (
        <LiveNotificationToast
          notification={liveToast}
          onOpen={handleOpenNotification}
          onClose={handleCloseLiveToast}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <PenCursor />
        <CommonplaceShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
