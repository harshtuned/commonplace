import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookMarked,
  Compass,
  Edit3,
  Globe,
  Lock,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import type {
  AuthorIdentityMode,
  EntryMood,
  JournalEntry,
  KindredMatch,
  ReflectionQuestion,
  SharingPreferences,
} from '../types/journal';
import {
  computeWordCount,
  ENTRY_MOODS,
  formatArchivalDate,
  formatLongArchivalDate,
  LIMITS,
  resolveAuthorLabel,
} from '../types/journal';
import { ReflectionBrief } from './ReflectionBrief';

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

interface WriteWorkspaceProps {
  userDisplayName: string;
  activeEntry: JournalEntry | null;
  recentEntries: JournalEntry[];
  isComposingNew: boolean;
  reflecting: boolean;
  swappingParallel: boolean;
  savingEntry: boolean;
  updatingShare: boolean;
  reflectionError: string | null;
  statusNotice: string | null;
  kindredMatches: KindredMatch[];
  matchingLoading: boolean;
  matchingError: string | null;
  hasCheckedMatches: boolean;
  onStartNewEntry: () => void;
  onSelectEntry: (entryId: string) => void;
  onSaveDraft: (
    draft: { title: string; content: string; mood: EntryMood; sharing: SharingPreferences },
    existingId?: string
  ) => Promise<void>;
  onSaveAndReflect: (
    draft: { title: string; content: string; mood: EntryMood; sharing: SharingPreferences },
    existingId?: string
  ) => Promise<void>;
  onUpdateEntrySharing: (entry: JournalEntry, sharing: SharingPreferences) => Promise<void>;
  onGenerateReflectionForEntry: (entry: JournalEntry) => Promise<void>;
  onExploreAnotherParallel: (entry: JournalEntry) => Promise<void>;
  onSaveReflectionAnswers: (entryId: string, updatedQuestions: ReflectionQuestion[]) => Promise<void>;
  onDeleteEntry: (entryId: string) => Promise<void>;
  onGoToArchive: () => void;
  onOpenCommunityEntry: (communityEntryId: string) => void;
  onRefreshMatches: () => void;
  onOpenCommunity: () => void;
}

const STARTER_PROMPTS = [
  'What decision have I been postponing, and what am I afraid will happen if I commit?',
  'What friction or setback today taught me something uncomfortable about my own habits?',
  'Where am I spending energy trying to control something outside my reach?',
];

export function WriteWorkspace({
  userDisplayName,
  activeEntry,
  recentEntries,
  isComposingNew,
  reflecting,
  swappingParallel,
  savingEntry,
  updatingShare,
  reflectionError,
  statusNotice,
  kindredMatches,
  matchingLoading,
  matchingError,
  hasCheckedMatches,
  onStartNewEntry,
  onSelectEntry,
  onSaveDraft,
  onSaveAndReflect,
  onUpdateEntrySharing,
  onGenerateReflectionForEntry,
  onExploreAnotherParallel,
  onSaveReflectionAnswers,
  onDeleteEntry,
  onGoToArchive,
  onOpenCommunityEntry,
  onRefreshMatches,
  onOpenCommunity,
}: WriteWorkspaceProps) {
  const [editingExisting, setEditingExisting] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [mood, setMood] = useState<EntryMood>('');
  const [isShared, setIsShared] = useState(false);
  const [identityMode, setIdentityMode] = useState<AuthorIdentityMode>('anonymous');
  const [penName, setPenName] = useState(() => getSavedPenName());
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showSharePanel, setShowSharePanel] = useState(false);

  useEffect(() => {
    setConfirmingDelete(false);
    setFormError(null);
    setShowSharePanel(false);
    if (isComposingNew || !activeEntry) {
      setEditingExisting(false);
      setTitle('');
      setContent('');
      setMood('');
      setIsShared(false);
      setIdentityMode('anonymous');
      setPenName(getSavedPenName());
    } else {
      setEditingExisting(false);
      setTitle(activeEntry.title);
      setContent(activeEntry.content);
      setMood(activeEntry.mood);
      setIsShared(activeEntry.isShared);
      setIdentityMode(activeEntry.authorIdentityMode || 'anonymous');
      setPenName(activeEntry.authorPenName || getSavedPenName());
    }
  }, [activeEntry?.id, isComposingNew]);

  const showEditor = isComposingNew || !activeEntry || editingExisting;
  const liveWordCount = computeWordCount(content);

  const validateDraft = (): boolean => {
    const trimmed = content.trim();
    if (trimmed.length < 10) {
      setFormError('Write at least a short sentence or two before saving.');
      return false;
    }
    if (trimmed.length > LIMITS.CONTENT_MAX) {
      setFormError(`Entries are limited to ${LIMITS.CONTENT_MAX.toLocaleString()} characters.`);
      return false;
    }
    if (isShared && identityMode === 'pen_name' && !penName.trim()) {
      setFormError('Enter a pen name or choose Anonymous / My Name for community sharing.');
      return false;
    }
    setFormError(null);
    return true;
  };

  const buildSharingPreferences = (): SharingPreferences => {
    if (identityMode === 'pen_name' && penName.trim()) {
      persistPenName(penName);
    }
    return {
      isShared,
      authorIdentityMode: identityMode,
      authorPenName: penName.trim().slice(0, LIMITS.PEN_NAME_MAX),
    };
  };

  const handleSaveDraftClick = async () => {
    if (!validateDraft()) return;
    await onSaveDraft(
      { title, content, mood, sharing: buildSharingPreferences() },
      editingExisting && activeEntry ? activeEntry.id : undefined
    );
    setEditingExisting(false);
  };

  const handleSaveAndReflectClick = async () => {
    if (!validateDraft()) return;
    await onSaveAndReflect(
      { title, content, mood, sharing: buildSharingPreferences() },
      editingExisting && activeEntry ? activeEntry.id : undefined
    );
    setEditingExisting(false);
  };

  const handlePublishExistingEntry = async () => {
    if (!activeEntry) return;
    if (identityMode === 'pen_name' && !penName.trim()) {
      setFormError('Please enter a pen name before publishing.');
      return;
    }
    setFormError(null);
    if (identityMode === 'pen_name' && penName.trim()) {
      persistPenName(penName);
    }
    await onUpdateEntrySharing(activeEntry, {
      isShared: true,
      authorIdentityMode: identityMode,
      authorPenName: penName.trim().slice(0, LIMITS.PEN_NAME_MAX),
    });
    setShowSharePanel(false);
  };

  const handleUnpublishExistingEntry = async () => {
    if (!activeEntry) return;
    await onUpdateEntrySharing(activeEntry, {
      isShared: false,
      authorIdentityMode: activeEntry.authorIdentityMode,
      authorPenName: activeEntry.authorPenName,
    });
    setShowSharePanel(false);
  };

  const handleDeleteConfirm = async () => {
    if (!activeEntry) return;
    setDeleting(true);
    try {
      await onDeleteEntry(activeEntry.id);
    } finally {
      setDeleting(false);
      setConfirmingDelete(false);
    }
  };

  const handleApplyStarterPrompt = (promptText: string) => {
    if (!content.trim()) {
      setContent(`${promptText}\n\n`);
    } else {
      setContent((prev) => `${prev.trimEnd()}\n\n${promptText}\n`);
    }
  };

  const identityPreview = resolveAuthorLabel(identityMode, penName, userDisplayName);

  if (showEditor) {
    return (
      <main className="max-w-6xl mx-auto px-5 sm:px-8 py-9 sm:py-12">
        {statusNotice && (
          <div
            role="status"
            className="mb-6 border border-[#254A33]/35 bg-[#254A33]/8 px-4 py-2.5 text-sm text-[#254A33]"
          >
            {statusNotice}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Primary Vintage Folio Writing Sheet */}
          <section className="lg:col-span-8 vintage-folio p-6 sm:p-9">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-6 double-rule-b">
              <div className="flex items-center gap-2 text-xs text-[#615040]">
                <span className="tabular-meta">
                  {editingExisting && activeEntry
                    ? formatLongArchivalDate(activeEntry.createdAt)
                    : formatLongArchivalDate(new Date())}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-meta">
                  {liveWordCount} {liveWordCount === 1 ? 'word' : 'words'}
                </span>
              </div>

              {editingExisting && activeEntry && (
                <button
                  type="button"
                  onClick={() => {
                    setTitle(activeEntry.title);
                    setContent(activeEntry.content);
                    setMood(activeEntry.mood);
                    setIsShared(activeEntry.isShared);
                    setIdentityMode(activeEntry.authorIdentityMode);
                    setPenName(activeEntry.authorPenName || getSavedPenName());
                    setEditingExisting(false);
                    setFormError(null);
                  }}
                  className="text-xs font-medium text-[#615040] hover:text-[#7C2D26] underline underline-offset-2 transition-colors whitespace-nowrap shrink-0"
                >
                  Cancel editing
                </button>
              )}
            </div>

            <div className="space-y-6">
              <div>
                <label htmlFor="entry-title" className="sr-only">
                  Entry Title
                </label>
                <input
                  id="entry-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value.slice(0, LIMITS.TITLE_MAX))}
                  placeholder="Give this folio a heading (optional)"
                  className="w-full bg-transparent font-editorial text-2xl sm:text-3xl font-semibold text-[#261C15] placeholder:text-[#615040]/55 placeholder:italic border-b border-[#D2C2A1] focus:border-[#7C2D26] pb-2.5 focus:outline-none transition-colors"
                />
              </div>

              {/* Mood / Context Interactive Controls */}
              <div>
                <p className="tabular-meta text-xs text-[#615040] mb-2.5">Context (optional)</p>
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Entry context">
                  {ENTRY_MOODS.map((option) => {
                    const selected = mood === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setMood(selected ? '' : option)}
                        className={`px-3 py-1.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 border ${
                          selected
                            ? 'bg-[#7C2D26] text-[#FAF5E8] border-[#571D18]'
                            : 'bg-[#EFE6D1] text-[#433529] border-[#C4B292] hover:border-[#7C2D26] hover:text-[#261C15]'
                        }`}
                      >
                        {option}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Ruled Vellum Ledger Textarea */}
              <div>
                <label htmlFor="entry-content" className="sr-only">
                  Journal Entry
                </label>
                <textarea
                  id="entry-content"
                  value={content}
                  onChange={(e) => {
                    setContent(e.target.value.slice(0, LIMITS.CONTENT_MAX));
                    if (formError) setFormError(null);
                  }}
                  rows={12}
                  placeholder="Write freely about what happened today, a decision ahead of you, or a tension you are trying to untangle…"
                  className="ruled-ledger w-full border border-[#B8A482] px-5 py-4 text-[16px] text-[#261C15] placeholder:text-[#615040]/60 placeholder:italic focus:border-[#7C2D26] focus:outline-none transition-colors resize-y"
                />
                <div className="mt-2.5 flex items-center justify-between text-xs text-[#615040]">
                  <span className="italic">
                    Private by default. Kindred community matches appear after saving either way.
                  </span>
                  <span className="tabular-meta">
                    {content.length.toLocaleString()} / {LIMITS.CONTENT_MAX.toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Opt-in Community Sharing Control (Private by Default) */}
              <div className="border-t border-[#D2C2A1] pt-5">
                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isShared}
                    onChange={(e) => {
                      setIsShared(e.target.checked);
                      if (formError) setFormError(null);
                    }}
                    className="mt-1 h-4 w-4 accent-[#7C2D26]"
                  />
                  <div>
                    <span className="text-sm font-semibold text-[#261C15] block">
                      Share this entry with the Community
                    </span>
                    <span className="text-xs text-[#615040] block mt-0.5">
                      Optional — lets other readers discover, resonate with, and leave brief notes on
                      this entry. Your email and private reflection answers are never shared.
                    </span>
                  </div>
                </label>

                {isShared && (
                  <div className="mt-4 pl-7 space-y-3.5">
                    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Shared author identity">
                      {(
                        [
                          { id: 'anonymous', label: 'Anonymous' },
                          { id: 'pen_name', label: 'Pen Name' },
                          { id: 'display_name', label: 'My Name' },
                        ] as { id: AuthorIdentityMode; label: string }[]
                      ).map((choice) => {
                        const active = identityMode === choice.id;
                        return (
                          <button
                            key={choice.id}
                            type="button"
                            onClick={() => setIdentityMode(choice.id)}
                            className={`px-3 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                              active
                                ? 'bg-[#261C15] text-[#FAF5E8] border-[#261C15]'
                                : 'bg-[#EFE6D1] text-[#433529] border-[#C4B292] hover:border-[#7C2D26]'
                            }`}
                          >
                            {choice.label}
                          </button>
                        );
                      })}
                    </div>

                    {identityMode === 'pen_name' && (
                      <div className="max-w-xs">
                        <label htmlFor="author-pen-name" className="sr-only">
                          Pen Name
                        </label>
                        <input
                          id="author-pen-name"
                          type="text"
                          value={penName}
                          onChange={(e) => setPenName(e.target.value.slice(0, LIMITS.PEN_NAME_MAX))}
                          placeholder="e.g., Quiet Cartographer"
                          className="w-full bg-[#FAF5E8] border border-[#B8A482] px-3 py-2 text-sm text-[#261C15] placeholder:text-[#615040]/60 placeholder:italic focus:border-[#7C2D26] focus:outline-none"
                        />
                      </div>
                    )}

                    <p className="tabular-meta text-xs text-[#615040]">
                      Will appear in Community as:{' '}
                      <span className="text-[#261C15] font-bold">{identityPreview}</span>
                    </p>
                  </div>
                )}
              </div>

              {formError && (
                <div
                  role="alert"
                  className="border border-[#7A1F2B]/35 bg-[#7A1F2B]/6 px-4 py-3 text-sm text-[#7A1F2B]"
                >
                  {formError}
                </div>
              )}

              {/* Primary & Secondary Actions */}
              <div className="pt-2 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => void handleSaveAndReflectClick()}
                  disabled={savingEntry || reflecting}
                  className="btn-letterpress inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {savingEntry || reflecting ? 'Saving & Reflecting…' : 'Save & Reflect'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleSaveDraftClick()}
                  disabled={savingEntry || reflecting}
                  className="btn-parchment inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <Save className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{editingExisting ? 'Save Changes' : 'Save Draft'}</span>
                </button>
              </div>
            </div>
          </section>

          {/* Right Marginalia Desk */}
          <aside className="lg:col-span-4 space-y-8">
            <div className="vintage-folio-deep p-6">
              <p className="tabular-meta text-xs text-[#7C2D26] mb-1.5">Marginalia · Method</p>
              <h2 className="font-editorial text-lg font-semibold text-[#261C15] pb-2.5 mb-3 border-b border-[#C4B292]">
                What your brief includes
              </h2>
              <ul className="space-y-2.5 text-sm text-[#433529] leading-relaxed">
                <li>
                  <span className="font-semibold text-[#261C15]">Historical parallel</span> — a real
                  figure from world history who faced an analogous moment and how they handled it.
                </li>
                <li>
                  <span className="font-semibold text-[#261C15]">What to do &amp; avoid</span> — clear
                  steps forward and specific pitfalls to watch for.
                </li>
                <li>
                  <span className="font-semibold text-[#261C15]">Reflection questions</span> — four
                  tailored prompts with space to record your own answers.
                </li>
                <li>
                  <span className="font-semibold text-[#261C15]">Kindred entries</span> — similar
                  reflections shared by other writers in the Community.
                </li>
              </ul>
            </div>

            <div className="vintage-folio p-6">
              <p className="tabular-meta text-xs text-[#615040] mb-1.5">Opening Inquiries</p>
              <h2 className="font-editorial text-base font-semibold text-[#261C15] pb-2.5 mb-3 border-b border-[#D2C2A1]">
                Starting prompts
              </h2>
              <div className="divide-y divide-[#D9CCA9]">
                {STARTER_PROMPTS.map((prompt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleApplyStarterPrompt(prompt)}
                    className="block w-full text-left text-sm italic text-[#433529] hover:text-[#7C2D26] leading-relaxed py-3 first:pt-1 last:pb-0 transition-colors"
                  >
                    “{prompt}”
                  </button>
                ))}
              </div>
            </div>

            {recentEntries.length > 0 && (
              <div className="vintage-folio p-6">
                <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-[#D2C2A1]">
                  <p className="tabular-meta text-xs text-[#615040]">Recent Folios</p>
                  <button
                    type="button"
                    onClick={onGoToArchive}
                    className="text-xs font-medium text-[#7C2D26] hover:underline whitespace-nowrap shrink-0"
                  >
                    View all
                  </button>
                </div>
                <div className="space-y-3.5">
                  {recentEntries.slice(0, 4).map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => onSelectEntry(entry.id)}
                      className="block w-full text-left group"
                    >
                      <p className="font-editorial text-sm font-semibold text-[#261C15] group-hover:text-[#7C2D26] truncate transition-colors">
                        {entry.title || 'Untitled Entry'}
                      </p>
                      <p className="text-xs text-[#615040] mt-0.5 flex items-center gap-1.5 truncate">
                        <span className="tabular-meta">{formatArchivalDate(entry.createdAt)}</span>
                        {entry.historicalFigureName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate italic">{entry.historicalFigureName}</span>
                          </>
                        )}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      </main>
    );
  }

  // Reading & Reflection Folio View for Active Entry
  const paragraphs = activeEntry.content.split(/\n+/).filter((p) => p.trim().length > 0);
  const activeSharedLabel = resolveAuthorLabel(
    activeEntry.authorIdentityMode,
    activeEntry.authorPenName,
    userDisplayName
  );

  return (
    <main className="max-w-5xl mx-auto px-5 sm:px-8 py-9 sm:py-12">
      {/* Top quiet utility bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 mb-8 double-rule-b">
        <button
          type="button"
          onClick={onGoToArchive}
          className="inline-flex items-center gap-1.5 text-sm text-[#615040] hover:text-[#261C15] transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>All entries</span>
        </button>

        <div className="flex flex-wrap items-center gap-4 text-xs font-medium">
          <button
            type="button"
            onClick={() => setShowSharePanel((v) => !v)}
            className="inline-flex items-center gap-1.5 text-[#433529] hover:text-[#7C2D26] transition-colors whitespace-nowrap shrink-0"
          >
            {activeEntry.isShared ? (
              <>
                <Globe className="w-3.5 h-3.5 shrink-0 text-[#254A33]" aria-hidden="true" />
                <span>Community settings</span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Share to Community</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setEditingExisting(true)}
            className="inline-flex items-center gap-1.5 text-[#433529] hover:text-[#7C2D26] transition-colors whitespace-nowrap shrink-0"
          >
            <Edit3 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Edit entry</span>
          </button>

          {activeEntry.hasReflection && (
            <button
              type="button"
              onClick={() => void onGenerateReflectionForEntry(activeEntry)}
              disabled={reflecting}
              className="inline-flex items-center gap-1.5 text-[#433529] hover:text-[#7C2D26] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 shrink-0 ${reflecting ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Regenerate brief</span>
            </button>
          )}

          {!confirmingDelete ? (
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              className="inline-flex items-center gap-1.5 text-[#615040] hover:text-[#7A1F2B] transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Delete</span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-2.5 border border-[#7A1F2B]/40 bg-[#7A1F2B]/6 px-3 py-1">
              <span className="text-[#7A1F2B]">Delete entry?</span>
              <button
                type="button"
                onClick={() => void handleDeleteConfirm()}
                disabled={deleting}
                className="font-semibold text-[#7A1F2B] hover:underline whitespace-nowrap shrink-0"
              >
                {deleting ? 'Deleting…' : 'Confirm'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="text-[#615040] hover:text-[#261C15] whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Expandable Share / Unpublish Panel for Existing Saved Entry */}
      {showSharePanel && (
        <section className="mb-8 vintage-folio-deep p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="tabular-meta text-xs text-[#7C2D26] mb-1">Community Visibility</p>
              <h2 className="font-editorial text-lg font-semibold text-[#261C15]">
                {activeEntry.isShared
                  ? `Published in Community as ${activeSharedLabel}`
                  : 'This folio is currently private'}
              </h2>
              <p className="text-xs text-[#433529] mt-1">
                Only your entry text, title, context, and linked historical figure are shared—never
                your email or personal reflection answers.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSharePanel(false)}
              className="text-xs text-[#615040] hover:text-[#261C15] underline"
            >
              Close
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Publish identity">
            {(
              [
                { id: 'anonymous', label: 'Anonymous' },
                { id: 'pen_name', label: 'Pen Name' },
                { id: 'display_name', label: 'My Name' },
              ] as { id: AuthorIdentityMode; label: string }[]
            ).map((choice) => {
              const active = identityMode === choice.id;
              return (
                <button
                  key={choice.id}
                  type="button"
                  onClick={() => setIdentityMode(choice.id)}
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

          {identityMode === 'pen_name' && (
            <div className="max-w-xs">
              <input
                type="text"
                value={penName}
                onChange={(e) => setPenName(e.target.value.slice(0, LIMITS.PEN_NAME_MAX))}
                placeholder="Enter pen name"
                className="w-full bg-[#FAF5E8] border border-[#B8A482] px-3 py-2 text-sm text-[#261C15] focus:border-[#7C2D26] focus:outline-none"
              />
            </div>
          )}

          {formError && <p className="text-xs text-[#7A1F2B]">{formError}</p>}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => void handlePublishExistingEntry()}
              disabled={updatingShare}
              className="btn-letterpress px-4 py-2 text-xs font-medium disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {updatingShare
                ? 'Updating…'
                : activeEntry.isShared
                  ? `Update as ${identityPreview}`
                  : `Publish as ${identityPreview}`}
            </button>

            {activeEntry.isShared && (
              <button
                type="button"
                onClick={() => void handleUnpublishExistingEntry()}
                disabled={updatingShare}
                className="btn-parchment px-4 py-2 text-xs font-medium disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                Make private (remove from Community)
              </button>
            )}
          </div>
        </section>
      )}

      {statusNotice && (
        <div
          role="status"
          className="mb-8 border border-[#254A33]/35 bg-[#254A33]/8 px-4 py-2.5 text-sm text-[#254A33]"
        >
          {statusNotice}
        </div>
      )}

      {/* Bound Folio Journal Entry */}
      <article className="vintage-folio p-7 sm:p-11">
        <div className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#615040] pb-4 mb-5 border-b border-[#D2C2A1]">
            <span className="tabular-meta">{formatLongArchivalDate(activeEntry.createdAt)}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-meta">
              {activeEntry.wordCount} {activeEntry.wordCount === 1 ? 'word' : 'words'}
            </span>
            {activeEntry.mood && (
              <>
                <span aria-hidden="true">·</span>
                <span className="italic text-[#7C2D26]">{activeEntry.mood}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className={activeEntry.isShared ? 'text-[#254A33] font-medium' : ''}>
              {activeEntry.isShared ? `Shared as ${activeSharedLabel}` : 'Private folio'}
            </span>
          </div>

          <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#261C15] leading-tight mb-7">
            {activeEntry.title || 'Untitled Entry'}
          </h1>

          <div className="space-y-4 text-[16px] text-[#261C15] leading-[1.85]">
            {paragraphs.map((para, idx) => (
              <p key={idx} className={idx === 0 ? 'editorial-dropcap' : ''}>
                {para}
              </p>
            ))}
          </div>
        </div>
      </article>

      {/* Unified Reflection Brief + Kindred Community Matches directly below entry */}
      <ReflectionBrief
        entry={activeEntry}
        loading={reflecting}
        swappingParallel={swappingParallel}
        error={reflectionError}
        kindredMatches={kindredMatches}
        matchingLoading={matchingLoading}
        matchingError={matchingError}
        hasCheckedMatches={hasCheckedMatches}
        onRetryReflection={() => void onGenerateReflectionForEntry(activeEntry)}
        onExploreAnotherParallel={() => void onExploreAnotherParallel(activeEntry)}
        onSaveAnswers={(updatedQuestions) =>
          onSaveReflectionAnswers(activeEntry.id, updatedQuestions)
        }
        onOpenCommunityEntry={onOpenCommunityEntry}
        onRefreshMatches={onRefreshMatches}
        onOpenCommunity={onOpenCommunity}
      />

      {/* Quiet bottom folio colophon */}
      <div className="mt-14 pt-6 double-rule-t flex items-center justify-between gap-4">
        <span className="text-xs italic text-[#615040] inline-flex items-center gap-1.5">
          <BookMarked className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Bound in your Commonplace archive</span>
        </span>
        <button
          type="button"
          onClick={onStartNewEntry}
          className="text-sm font-medium text-[#7C2D26] hover:underline whitespace-nowrap shrink-0"
        >
          Write another entry
        </button>
      </div>
    </main>
  );
}
