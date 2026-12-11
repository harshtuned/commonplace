import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Award,
  Heart,
  MessageSquare,
  PenLine,
  Search,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  AuthorIdentityMode,
  CommunityEntry,
  EncouragingNote,
  EntryMood,
  KindredMatch,
} from '../types/journal';
import {
  ENTRY_MOODS,
  formatArchivalDate,
  formatLongArchivalDate,
  LIMITS,
  resolveAuthorLabel,
} from '../types/journal';
import {
  addEncouragingNote,
  checkUserAppreciatedNotes,
  checkUserResonated,
  deleteEncouragingNote,
  subscribeToEntryNotes,
  toggleNoteAppreciation,
  toggleResonance,
} from '../lib/communityService';
import { createCommunityNotification } from '../lib/notificationService';

const PEN_NAME_STORAGE_KEY = 'commonplace_pen_name';

function getSavedPenName(): string {
  try {
    return window.localStorage.getItem(PEN_NAME_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function persistPenName(name: string) {
  try {
    if (name.trim()) {
      window.localStorage.setItem(PEN_NAME_STORAGE_KEY, name.trim().slice(0, LIMITS.PEN_NAME_MAX));
    }
  } catch {
    // ignore storage quota errors
  }
}

interface CommunityViewProps {
  entries: CommunityEntry[];
  loading: boolean;
  error: string | null;
  currentUserUid: string;
  currentUserDisplayName: string;
  selectedEntryId: string | null;
  returnToWrite: boolean;
  latestKindredMatches: KindredMatch[];
  onSelectEntry: (entryId: string | null) => void;
  onReturnToWrite: () => void;
  onStartNewEntry: () => void;
  onUnpublishOwnEntry: (entryId: string) => Promise<void>;
}

export function CommunityView({
  entries,
  loading,
  error,
  currentUserUid,
  currentUserDisplayName,
  selectedEntryId,
  returnToWrite,
  latestKindredMatches,
  onSelectEntry,
  onReturnToWrite,
  onStartNewEntry,
  onUnpublishOwnEntry,
}: CommunityViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedMood, setSelectedMood] = useState<'all' | Exclude<EntryMood, ''>>('all');
  const [scope, setScope] = useState<'all' | 'mine'>('all');

  // Reader-mode states
  const [hasResonated, setHasResonated] = useState(false);
  const [resonanceBusy, setResonanceBusy] = useState(false);
  const [resonanceError, setResonanceError] = useState<string | null>(null);

  const [notes, setNotes] = useState<EncouragingNote[]>([]);
  const [notesLoading, setNotesLoading] = useState(false);
  const [notesError, setNotesError] = useState<string | null>(null);

  const [noteBody, setNoteBody] = useState('');
  const [noteIdentityMode, setNoteIdentityMode] = useState<AuthorIdentityMode>('anonymous');
  const [notePenName, setNotePenName] = useState(() => getSavedPenName());
  const [sendingNote, setSendingNote] = useState(false);
  const [noteFormError, setNoteFormError] = useState<string | null>(null);
  const [deletingNoteId, setDeletingNoteId] = useState<string | null>(null);
  const [appreciatedNoteIds, setAppreciatedNoteIds] = useState<Set<string>>(() => new Set());
  const [appreciatingNoteId, setAppreciatingNoteId] = useState<string | null>(null);

  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const [removingEntry, setRemovingEntry] = useState(false);

  const selectedEntry = useMemo(
    () => (selectedEntryId ? entries.find((e) => e.id === selectedEntryId) ?? null : null),
    [entries, selectedEntryId]
  );

  // Sync reader state (resonance status + live notes subscription) when a community entry is opened
  useEffect(() => {
    setConfirmingRemove(false);
    setResonanceError(null);
    setNoteFormError(null);
    setNoteBody('');

    if (!selectedEntry) {
      setHasResonated(false);
      setNotes([]);
      setAppreciatedNoteIds(new Set());
      setNotesLoading(false);
      setNotesError(null);
      return;
    }

    let cancelled = false;
    setResonanceBusy(true);
    checkUserResonated(selectedEntry.id, currentUserUid)
      .then((resonated) => {
        if (!cancelled) {
          setHasResonated(resonated);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setHasResonated(false);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setResonanceBusy(false);
        }
      });

    setNotesLoading(true);
    setNotesError(null);
    const unsubscribeNotes = subscribeToEntryNotes(
      selectedEntry.id,
      (nextNotes) => {
        setNotes(nextNotes);
        setNotesLoading(false);
        void checkUserAppreciatedNotes(
          selectedEntry.id,
          nextNotes.map((n) => n.id),
          currentUserUid
        ).then((appreciatedSet) => {
          if (!cancelled) {
            setAppreciatedNoteIds(appreciatedSet);
          }
        });
      },
      () => {
        setNotesLoading(false);
        setNotesError('Unable to load encouraging notes right now.');
      }
    );

    return () => {
      cancelled = true;
      unsubscribeNotes();
    };
  }, [selectedEntry?.id, currentUserUid]);

  const filteredEntries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return entries.filter((entry) => {
      if (scope === 'mine' && entry.authorUid !== currentUserUid) {
        return false;
      }
      if (selectedMood !== 'all' && entry.mood !== selectedMood) {
        return false;
      }
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.content.toLowerCase().includes(q) ||
        entry.authorLabel.toLowerCase().includes(q) ||
        entry.historicalFigureName.toLowerCase().includes(q)
      );
    });
  }, [entries, scope, currentUserUid, selectedMood, searchTerm]);

  const ownSharedCount = useMemo(
    () => entries.filter((e) => e.authorUid === currentUserUid).length,
    [entries, currentUserUid]
  );

  const handleToggleResonance = async () => {
    if (!selectedEntry || resonanceBusy) return;
    setResonanceBusy(true);
    setResonanceError(null);
    try {
      const next = await toggleResonance(selectedEntry.id, currentUserUid, hasResonated);
      setHasResonated(next);
      if (next && selectedEntry.authorUid !== currentUserUid) {
        void createCommunityNotification({
          recipientUid: selectedEntry.authorUid,
          actorUid: currentUserUid,
          actorLabel: 'A fellow writer',
          type: 'resonance',
          entryId: selectedEntry.id,
          entryTitle: selectedEntry.title || 'Untitled Community Folio',
        });
      }
    } catch {
      setResonanceError('Could not update resonance right now. Please try again.');
    } finally {
      setResonanceBusy(false);
    }
  };

  const handleSendNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEntry || sendingNote) return;

    const trimmed = noteBody.trim();
    if (trimmed.length < 2) {
      setNoteFormError('Write a brief encouraging note before sending.');
      return;
    }
    if (noteIdentityMode === 'pen_name' && !notePenName.trim()) {
      setNoteFormError('Enter a pen name or choose Anonymous / My Name.');
      return;
    }

    setNoteFormError(null);
    setSendingNote(true);

    if (noteIdentityMode === 'pen_name' && notePenName.trim()) {
      persistPenName(notePenName);
    }

    const authorLabel = resolveAuthorLabel(noteIdentityMode, notePenName, currentUserDisplayName);

    try {
      const createdNoteId = await addEncouragingNote(
        selectedEntry.id,
        currentUserUid,
        authorLabel,
        trimmed
      );
      setNoteBody('');

      if (selectedEntry.authorUid !== currentUserUid) {
        void createCommunityNotification({
          recipientUid: selectedEntry.authorUid,
          actorUid: currentUserUid,
          actorLabel: authorLabel,
          type: 'encouraging_note',
          entryId: selectedEntry.id,
          noteId: createdNoteId,
          entryTitle: selectedEntry.title || 'Untitled Community Folio',
          noteExcerpt: trimmed.slice(0, 140),
        });
      }
    } catch (err) {
      setNoteFormError(
        err instanceof Error ? err.message : 'Unable to send your note right now.'
      );
    } finally {
      setSendingNote(false);
    }
  };

  const handleToggleNoteAppreciation = async (note: EncouragingNote) => {
    if (!selectedEntry || appreciatingNoteId) return;
    const currentlyAppreciated = appreciatedNoteIds.has(note.id);
    setAppreciatingNoteId(note.id);
    setNotesError(null);
    try {
      const next = await toggleNoteAppreciation(
        selectedEntry.id,
        note.id,
        currentUserUid,
        currentlyAppreciated
      );
      setAppreciatedNoteIds((prev) => {
        const updated = new Set(prev);
        if (next) {
          updated.add(note.id);
        } else {
          updated.delete(note.id);
        }
        return updated;
      });

      if (next && note.authorUid !== currentUserUid) {
        void createCommunityNotification({
          recipientUid: note.authorUid,
          actorUid: currentUserUid,
          actorLabel: 'A fellow writer',
          type: 'note_appreciated',
          entryId: selectedEntry.id,
          noteId: note.id,
          entryTitle: selectedEntry.title || 'Untitled Community Folio',
          noteExcerpt: note.body.slice(0, 140),
        });
      }
    } catch {
      setNotesError('Could not update appreciation right now. Please try again.');
    } finally {
      setAppreciatingNoteId(null);
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    if (!selectedEntry || deletingNoteId) return;
    setDeletingNoteId(noteId);
    try {
      await deleteEncouragingNote(selectedEntry.id, noteId);
    } catch {
      setNotesError('Unable to remove that note right now.');
    } finally {
      setDeletingNoteId(null);
    }
  };

  const handleConfirmUnpublish = async () => {
    if (!selectedEntry || removingEntry) return;
    setRemovingEntry(true);
    try {
      await onUnpublishOwnEntry(selectedEntry.id);
      setConfirmingRemove(false);
      onSelectEntry(null);
    } finally {
      setRemovingEntry(false);
    }
  };

  // ---------------------------------------------------------------------------
  // READER MODE
  // ---------------------------------------------------------------------------
  if (selectedEntry) {
    const paragraphs = selectedEntry.content.split(/\n+/).filter((p) => p.trim().length > 0);
    const isOwnEntry = selectedEntry.authorUid === currentUserUid;
    const noteAuthorPreview = resolveAuthorLabel(
      noteIdentityMode,
      notePenName,
      currentUserDisplayName
    );

    return (
      <main className="max-w-5xl mx-auto px-5 sm:px-8 py-9 sm:py-12">
        {/* Quiet reader utility bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 mb-8 double-rule-b">
          <div className="flex flex-wrap items-center gap-4">
            {returnToWrite ? (
              <>
                <button
                  type="button"
                  onClick={onReturnToWrite}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#7C2D26] hover:underline whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Return to your folio</span>
                </button>
                <span className="text-[#C4B292]" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => onSelectEntry(null)}
                  className="text-sm text-[#615040] hover:text-[#261C15] transition-colors whitespace-nowrap shrink-0"
                >
                  All community folios
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onSelectEntry(null)}
                className="inline-flex items-center gap-1.5 text-sm text-[#615040] hover:text-[#261C15] transition-colors whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Back to Community</span>
              </button>
            )}
          </div>

          {isOwnEntry && (
            <div className="text-xs font-medium">
              {!confirmingRemove ? (
                <button
                  type="button"
                  onClick={() => setConfirmingRemove(true)}
                  className="inline-flex items-center gap-1.5 text-[#615040] hover:text-[#7A1F2B] transition-colors whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Remove from Community</span>
                </button>
              ) : (
                <div className="inline-flex items-center gap-2.5 border border-[#7A1F2B]/40 bg-[#7A1F2B]/6 px-3 py-1">
                  <span className="text-[#7A1F2B]">Make private?</span>
                  <button
                    type="button"
                    onClick={() => void handleConfirmUnpublish()}
                    disabled={removingEntry}
                    className="font-semibold text-[#7A1F2B] hover:underline whitespace-nowrap shrink-0"
                  >
                    {removingEntry ? 'Removing…' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingRemove(false)}
                    className="text-[#615040] hover:text-[#261C15] whitespace-nowrap shrink-0"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Shared Folio Article */}
        <article className="vintage-folio p-7 sm:p-11">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#615040] pb-4 mb-5 border-b border-[#D2C2A1]">
              <span className="font-semibold text-[#261C15]">By {selectedEntry.authorLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-meta">{formatLongArchivalDate(selectedEntry.createdAt)}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-meta">
                {selectedEntry.wordCount} {selectedEntry.wordCount === 1 ? 'word' : 'words'}
              </span>
              {selectedEntry.mood && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="italic text-[#7C2D26]">{selectedEntry.mood}</span>
                </>
              )}
              {selectedEntry.historicalFigureName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#7C2D26] font-medium">
                    Parallel: {selectedEntry.historicalFigureName}
                    {selectedEntry.historicalEra ? ` (${selectedEntry.historicalEra})` : ''}
                  </span>
                </>
              )}
            </div>

            <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#261C15] leading-tight mb-7">
              {selectedEntry.title || 'Untitled Community Folio'}
            </h1>

            <div className="space-y-4 text-[16px] text-[#261C15] leading-[1.85]">
              {paragraphs.map((para, idx) => (
                <p key={idx} className={idx === 0 ? 'editorial-dropcap' : ''}>
                  {para}
                </p>
              ))}
            </div>

            {/* Quiet Resonance Action Bar */}
            <div className="mt-9 pt-6 border-t border-[#D2C2A1] flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => void handleToggleResonance()}
                  disabled={resonanceBusy}
                  aria-pressed={hasResonated}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 ${
                    hasResonated
                      ? 'bg-[#7C2D26] text-[#FAF5E8] border-[#571D18]'
                      : 'bg-[#FAF5E8] text-[#261C15] border-[#B8A482] hover:border-[#7C2D26]'
                  }`}
                >
                  <Heart
                    className={`w-3.5 h-3.5 shrink-0 ${hasResonated ? 'fill-current' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{hasResonated ? 'Resonated' : 'Resonate'}</span>
                  <span className="tabular-meta opacity-90">({selectedEntry.resonanceCount})</span>
                </button>

                <span className="inline-flex items-center gap-1.5 text-xs text-[#615040]">
                  <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="tabular-meta">
                    {selectedEntry.noteCount}{' '}
                    {selectedEntry.noteCount === 1 ? 'encouraging note' : 'encouraging notes'}
                  </span>
                </span>
              </div>

              {isOwnEntry && (
                <span className="tabular-meta text-xs text-[#254A33]">Your shared folio</span>
              )}
            </div>

            {resonanceError && (
              <p role="alert" className="mt-3 text-xs text-[#7A1F2B]">
                {resonanceError}
              </p>
            )}
          </div>
        </article>

        {/* Encouraging Notes Section */}
        <section
          aria-labelledby="encouraging-notes-heading"
          className="mt-8 vintage-folio-deep p-6 sm:p-9"
        >
          <div className="pb-4 mb-6 double-rule-b flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="tabular-meta text-xs text-[#7C2D26] mb-1">
                Marginalia · Community Support
              </p>
              <h2
                id="encouraging-notes-heading"
                className="font-editorial text-2xl font-semibold text-[#261C15]"
              >
                Encouraging Notes
              </h2>
            </div>
            {notes.length > 1 && (
              <span className="tabular-meta text-xs text-[#615040]">
                Ordered by most appreciated
              </span>
            )}
          </div>

          {notesError && (
            <div
              role="alert"
              className="mb-6 border border-[#7A1F2B]/35 bg-[#7A1F2B]/6 px-4 py-3 text-sm text-[#7A1F2B]"
            >
              {notesError}
            </div>
          )}

          {notesLoading ? (
            <div className="space-y-4 animate-pulse mb-8">
              <div className="h-4 bg-[#DFD2B5] w-1/3" />
              <div className="h-12 bg-[#EAE0C8] w-full" />
            </div>
          ) : notes.length === 0 ? (
            <p className="text-sm italic text-[#615040] mb-8">
              No encouraging notes yet. Leave a brief, thoughtful word for the writer below.
            </p>
          ) : (
            <ol className="divide-y divide-[#C4B292] border-t border-b border-[#C4B292] mb-8">
              {notes.map((note, idx) => {
                const canDelete =
                  note.authorUid === currentUserUid || selectedEntry.authorUid === currentUserUid;
                const isAppreciated = appreciatedNoteIds.has(note.id);
                const isTopAppreciated = idx === 0 && note.appreciationCount > 0;
                const isBusy = appreciatingNoteId === note.id;

                return (
                  <li
                    key={note.id}
                    className={`py-5 ${isTopAppreciated ? 'bg-[#FAF5E8]/65 -mx-3 px-3 sm:-mx-4 sm:px-4' : ''}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#615040]">
                        <span className="font-semibold text-[#261C15]">{note.authorLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-meta">{formatArchivalDate(note.createdAt)}</span>
                        {isTopAppreciated && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[#7C2D26]">
                              Most Appreciated
                            </span>
                          </>
                        )}
                      </div>

                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteNote(note.id)}
                          disabled={deletingNoteId === note.id}
                          className="text-xs text-[#615040] hover:text-[#7A1F2B] disabled:opacity-50 transition-colors"
                        >
                          {deletingNoteId === note.id ? 'Removing…' : 'Remove'}
                        </button>
                      )}
                    </div>

                    <p className="text-sm text-[#261C15] leading-[1.78] whitespace-pre-wrap">
                      {note.body}
                    </p>

                    <div className="mt-3 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => void handleToggleNoteAppreciation(note)}
                        disabled={isBusy}
                        aria-pressed={isAppreciated}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium border transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 ${
                          isAppreciated
                            ? 'bg-[#7C2D26] text-[#FAF5E8] border-[#571D18]'
                            : 'bg-[#FAF5E8] text-[#433529] border-[#C4B292] hover:border-[#7C2D26] hover:text-[#261C15]'
                        }`}
                      >
                        <Award className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{isAppreciated ? 'Appreciated' : 'Appreciate'}</span>
                        <span className="tabular-meta opacity-90">({note.appreciationCount})</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          {/* Brief Note Composer */}
          <form onSubmit={(e) => void handleSendNote(e)} className="space-y-4">
            <div>
              <label
                htmlFor="encouraging-note-input"
                className="block font-editorial text-base font-semibold text-[#261C15] mb-2"
              >
                Leave an encouraging note
              </label>
              <textarea
                id="encouraging-note-input"
                rows={3}
                value={noteBody}
                onChange={(e) => {
                  setNoteBody(e.target.value.slice(0, LIMITS.NOTE_BODY_MAX));
                  if (noteFormError) setNoteFormError(null);
                }}
                placeholder="Share a brief reflection, solidarity, or word of encouragement…"
                className="w-full bg-[#FAF5E8] border border-[#B8A482] px-4 py-3 text-sm text-[#261C15] placeholder:text-[#615040]/60 placeholder:italic focus:border-[#7C2D26] focus:outline-none resize-y"
              />
              <div className="mt-1.5 flex items-center justify-between text-xs text-[#615040]">
                <span className="italic">Keep notes kind, concise, and respectful.</span>
                <span className="tabular-meta">
                  {noteBody.length} / {LIMITS.NOTE_BODY_MAX}
                </span>
              </div>
            </div>

            <div className="space-y-3">
              <div
                className="flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label="Note author identity"
              >
                {(
                  [
                    { id: 'anonymous', label: 'Anonymous' },
                    { id: 'pen_name', label: 'Pen Name' },
                    { id: 'display_name', label: 'My Name' },
                  ] as { id: AuthorIdentityMode; label: string }[]
                ).map((choice) => {
                  const active = noteIdentityMode === choice.id;
                  return (
                    <button
                      key={choice.id}
                      type="button"
                      onClick={() => setNoteIdentityMode(choice.id)}
                      className={`px-3 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#261C15] text-[#FAF5E8] border-[#261C15]'
                          : 'bg-[#FAF5E8] text-[#433529] border-[#C4B292] hover:border-[#7C2D26]'
                      }`}
                    >
                      {choice.label}
                    </button>
                  );
                })}
              </div>

              {noteIdentityMode === 'pen_name' && (
                <div className="max-w-xs">
                  <label htmlFor="note-pen-name" className="sr-only">
                    Note Pen Name
                  </label>
                  <input
                    id="note-pen-name"
                    type="text"
                    value={notePenName}
                    onChange={(e) => setNotePenName(e.target.value.slice(0, LIMITS.PEN_NAME_MAX))}
                    placeholder="e.g., Quiet Cartographer"
                    className="w-full bg-[#FAF5E8] border border-[#B8A482] px-3 py-2 text-sm text-[#261C15] placeholder:text-[#615040]/60 placeholder:italic focus:border-[#7C2D26] focus:outline-none"
                  />
                </div>
              )}

              <p className="tabular-meta text-xs text-[#615040]">
                Posting note as:{' '}
                <span className="font-bold text-[#261C15]">{noteAuthorPreview}</span>
              </p>
            </div>

            {noteFormError && (
              <p role="alert" className="text-xs text-[#7A1F2B]">
                {noteFormError}
              </p>
            )}

            <button
              type="submit"
              disabled={sendingNote}
              className="btn-letterpress inline-flex items-center gap-2 px-4 py-2 text-xs font-medium disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{sendingNote ? 'Sending…' : 'Send encouraging note'}</span>
            </button>
          </form>
        </section>
      </main>
    );
  }

  // ---------------------------------------------------------------------------
  // FEED MODE
  // ---------------------------------------------------------------------------
  return (
    <main className="max-w-5xl mx-auto px-5 sm:px-8 py-9 sm:py-12">
      <div className="vintage-folio p-6 sm:p-10">
        <header className="pb-5 mb-8 double-rule-b flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <p className="tabular-meta text-xs text-[#7C2D26] mb-2">
              Reading Room · {entries.length} {entries.length === 1 ? 'Shared Folio' : 'Shared Folios'}
              {ownSharedCount > 0 ? ` · ${ownSharedCount} Yours` : ''}
            </p>
            <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#261C15]">
              Community Commonplace
            </h1>
            <p className="text-sm text-[#433529] mt-1.5 max-w-2xl">
              Read shared reflections from fellow writers, tap Resonate when a passage speaks to
              you, or leave a brief note of encouragement.
            </p>
          </div>

          <button
            type="button"
            onClick={onStartNewEntry}
            className="btn-letterpress inline-flex items-center gap-2 px-4 py-2 text-sm font-medium whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <PenLine className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Write &amp; share</span>
          </button>
        </header>

        {error && (
          <div
            role="alert"
            className="mb-8 border border-[#7A1F2B]/35 bg-[#7A1F2B]/6 px-4 py-3 text-sm text-[#7A1F2B]"
          >
            {error}
          </div>
        )}

        {/* Kindred Spotlight Band (when matches exist for the user's latest entry) */}
        {latestKindredMatches.length > 0 && scope === 'all' && !searchTerm.trim() && (
          <section
            aria-label="Matched to your latest entry"
            className="mb-9 vintage-folio-deep p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-[#C4B292]">
              <div className="inline-flex items-center gap-2">
                <Users className="w-4 h-4 text-[#7C2D26] shrink-0" aria-hidden="true" />
                <h2 className="font-editorial text-lg font-semibold text-[#261C15]">
                  Matched to your recent reflection
                </h2>
              </div>
              <span className="tabular-meta text-xs text-[#615040]">
                {latestKindredMatches.length}{' '}
                {latestKindredMatches.length === 1 ? 'kindred folio' : 'kindred folios'}
              </span>
            </div>

            <div className="divide-y divide-[#C4B292]">
              {latestKindredMatches.map((match) => (
                <div
                  key={match.entry.id}
                  className="py-4 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3"
                >
                  <div className="max-w-2xl">
                    <p className="tabular-meta text-xs text-[#7C2D26] mb-1">
                      {match.sharedTheme} · By {match.entry.authorLabel}
                    </p>
                    <h3 className="font-editorial text-lg font-semibold text-[#261C15] mb-1">
                      {match.entry.title || 'Untitled Community Folio'}
                    </h3>
                    <p className="text-sm text-[#433529] leading-relaxed">{match.connection}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectEntry(match.entry.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#7C2D26] hover:underline whitespace-nowrap shrink-0 pt-1"
                  >
                    <span>Read folio</span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Search, Scope & Context Filters */}
        {entries.length > 0 && (
          <section aria-label="Filter community entries" className="mb-9 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search
                  className="w-4 h-4 text-[#615040] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search shared folios, writers, or historical figures…"
                  aria-label="Search community entries"
                  className="w-full bg-[#FAF5E8] border border-[#B8A482] pl-10 pr-9 py-2.5 text-sm text-[#261C15] placeholder:text-[#615040]/65 placeholder:italic focus:border-[#7C2D26] focus:outline-none transition-colors"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#615040] hover:text-[#261C15]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="inline-flex border border-[#C4B292] self-start sm:self-auto" role="group" aria-label="Filter scope">
                <button
                  type="button"
                  onClick={() => setScope('all')}
                  className={`px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    scope === 'all'
                      ? 'bg-[#261C15] text-[#FAF5E8]'
                      : 'bg-[#EFE6D1] text-[#433529] hover:text-[#261C15]'
                  }`}
                >
                  All Writers
                </button>
                <button
                  type="button"
                  onClick={() => setScope('mine')}
                  className={`px-3.5 py-2 text-xs font-medium border-l border-[#C4B292] transition-colors whitespace-nowrap shrink-0 ${
                    scope === 'mine'
                      ? 'bg-[#261C15] text-[#FAF5E8]'
                      : 'bg-[#EFE6D1] text-[#433529] hover:text-[#261C15]'
                  }`}
                >
                  My Shared ({ownSharedCount})
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by context">
              <button
                type="button"
                onClick={() => setSelectedMood('all')}
                className={`px-3 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  selectedMood === 'all'
                    ? 'bg-[#261C15] text-[#FAF5E8] border-[#261C15]'
                    : 'bg-[#EFE6D1] text-[#433529] border-[#C4B292] hover:border-[#7C2D26]'
                }`}
              >
                All
              </button>
              {ENTRY_MOODS.map((moodOption) => {
                const active = selectedMood === moodOption;
                return (
                  <button
                    key={moodOption}
                    type="button"
                    onClick={() => setSelectedMood(moodOption)}
                    className={`px-3 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#261C15] text-[#FAF5E8] border-[#261C15]'
                        : 'bg-[#EFE6D1] text-[#433529] border-[#C4B292] hover:border-[#7C2D26]'
                    }`}
                  >
                    {moodOption}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Loading, Empty, or Folio Ledger List */}
        {loading ? (
          <div className="space-y-6 animate-pulse">
            {[1, 2, 3].map((n) => (
              <div key={n} className="pb-6 border-b border-[#D2C2A1] space-y-2.5">
                <div className="h-3 bg-[#DFD2B5] w-1/3" />
                <div className="h-6 bg-[#DFD2B5] w-1/2" />
                <div className="h-4 bg-[#EAE0C8] w-5/6" />
              </div>
            ))}
          </div>
        ) : entries.length === 0 ? (
          <div className="vintage-folio-deep p-10 text-center max-w-xl mx-auto my-6">
            <p className="tabular-meta text-xs text-[#7C2D26] mb-2">Reading Room · First Page</p>
            <h2 className="font-editorial text-2xl font-semibold text-[#261C15] mb-3">
              Be the first to share a folio
            </h2>
            <p className="text-sm text-[#433529] leading-relaxed mb-6">
              Journal entries are private by default. When you check “Share this entry with the
              Community” on any entry—anonymously, under a pen name, or with your name—it appears
              here for kindred writers to discover.
            </p>
            <button
              type="button"
              onClick={onStartNewEntry}
              className="btn-letterpress px-5 py-2.5 text-sm font-medium"
            >
              Write &amp; share an entry
            </button>
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="py-12 border-t border-[#D2C2A1]">
            <p className="font-editorial text-xl text-[#261C15] mb-2">
              {scope === 'mine' ? 'You have not shared any entries yet' : 'No matching community folios'}
            </p>
            <p className="text-sm text-[#615040] mb-4">
              {scope === 'mine'
                ? 'Open any of your journal entries and choose “Share to Community” to publish it here.'
                : 'Try clearing your search term or selecting a different context filter.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setSelectedMood('all');
                setScope('all');
              }}
              className="text-sm font-medium text-[#7C2D26] hover:underline"
            >
              Show all community folios
            </button>
          </div>
        ) : (
          <ol className="divide-y divide-[#D2C2A1] border-t border-[#D2C2A1]">
            {filteredEntries.map((entry, idx) => {
              const excerpt =
                entry.content.length > 220
                  ? `${entry.content.slice(0, 220).trimEnd()}…`
                  : entry.content;

              return (
                <li key={entry.id}>
                  <button
                    type="button"
                    onClick={() => onSelectEntry(entry.id)}
                    className="w-full text-left py-7 group flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 transition-colors"
                  >
                    <div className="max-w-3xl">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#615040] mb-2">
                        <span className="tabular-meta text-[#8C6A2F]">
                          No. {String(filteredEntries.length - idx).padStart(2, '0')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-[#261C15]">
                          By {entry.authorLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-meta">{formatArchivalDate(entry.createdAt)}</span>
                        {entry.mood && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="italic">{entry.mood}</span>
                          </>
                        )}
                        {entry.historicalFigureName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#7C2D26] font-medium">
                              Parallel: {entry.historicalFigureName}
                            </span>
                          </>
                        )}
                      </div>

                      <h2 className="font-editorial text-xl sm:text-2xl font-semibold text-[#261C15] group-hover:text-[#7C2D26] transition-colors mb-2">
                        {entry.title || 'Untitled Community Folio'}
                      </h2>

                      <p className="text-sm text-[#433529] leading-[1.78] mb-3">{excerpt}</p>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#615040]">
                        <span className="tabular-meta">
                          {entry.resonanceCount}{' '}
                          {entry.resonanceCount === 1 ? 'resonated' : 'resonated'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-meta">
                          {entry.noteCount} {entry.noteCount === 1 ? 'note' : 'notes'}
                        </span>
                        {entry.authorUid === currentUserUid && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#254A33] font-medium">Yours</span>
                          </>
                        )}
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#615040] group-hover:text-[#7C2D26] shrink-0 pt-1 transition-colors whitespace-nowrap">
                      <span>Read &amp; encourage</span>
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </main>
  );
}
