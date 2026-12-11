import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Compass,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import type { JournalEntry, KindredMatch, ReflectionQuestion } from '../types/journal';
import { LIMITS } from '../types/journal';
import { KindredMatchesSection } from './KindredMatchesSection';

interface ReflectionBriefProps {
  entry: JournalEntry;
  loading: boolean;
  swappingParallel: boolean;
  error: string | null;
  kindredMatches: KindredMatch[];
  matchingLoading: boolean;
  matchingError: string | null;
  hasCheckedMatches: boolean;
  onRetryReflection: () => void;
  onExploreAnotherParallel: () => void;
  onSaveAnswers: (updatedQuestions: ReflectionQuestion[]) => Promise<void>;
  onOpenCommunityEntry: (communityEntryId: string) => void;
  onRefreshMatches: () => void;
  onOpenCommunity: () => void;
}

export function ReflectionBrief({
  entry,
  loading,
  swappingParallel,
  error,
  kindredMatches,
  matchingLoading,
  matchingError,
  hasCheckedMatches,
  onRetryReflection,
  onExploreAnotherParallel,
  onSaveAnswers,
  onOpenCommunityEntry,
  onRefreshMatches,
  onOpenCommunity,
}: ReflectionBriefProps) {
  const [draftAnswers, setDraftAnswers] = useState<Record<string, string>>({});
  const [savingQuestionId, setSavingQuestionId] = useState<string | null>(null);
  const [savedQuestionId, setSavedQuestionId] = useState<string | null>(null);
  const [answerError, setAnswerError] = useState<string | null>(null);

  useEffect(() => {
    const next: Record<string, string> = {};
    for (const q of entry.reflectionQuestions) {
      next[q.id] = q.answer;
    }
    setDraftAnswers(next);
    setAnswerError(null);
  }, [entry.id, entry.reflectionQuestions]);

  const handleSaveSingleAnswer = async (questionId: string) => {
    const original = entry.reflectionQuestions.find((q) => q.id === questionId);
    const nextText = (draftAnswers[questionId] ?? '').trim();
    if (!original || nextText === original.answer.trim()) {
      return;
    }

    setSavingQuestionId(questionId);
    setAnswerError(null);
    try {
      const updated = entry.reflectionQuestions.map((q) =>
        q.id === questionId ? { ...q, answer: nextText.slice(0, LIMITS.QUESTION_ANSWER_MAX) } : q
      );
      await onSaveAnswers(updated);
      setSavedQuestionId(questionId);
      setTimeout(() => {
        setSavedQuestionId((current) => (current === questionId ? null : current));
      }, 2000);
    } catch (err) {
      setAnswerError(err instanceof Error ? err.message : 'Unable to save your answer right now.');
    } finally {
      setSavingQuestionId(null);
    }
  };

  if (loading) {
    return (
      <section
        aria-live="polite"
        aria-busy="true"
        className="mt-12 space-y-8"
      >
        <div className="flex items-center gap-4 text-[#8C6A2F]" aria-hidden="true">
          <span className="h-px flex-1 bg-[#C4B292]" />
          <span className="font-editorial text-lg leading-none select-none">❦</span>
          <span className="h-px flex-1 bg-[#C4B292]" />
        </div>

        <div>
          <p className="tabular-meta text-xs text-[#7C2D26] mb-1.5">
            Consulting historical archive…
          </p>
          <h2 className="font-editorial text-2xl font-semibold text-[#261C15]">
            Composing your reflection brief
          </h2>
        </div>

        <div className="space-y-6 animate-pulse">
          <div className="h-4 bg-[#DFD2B5] w-3/4" />
          <div className="vintage-folio-deep p-7 space-y-4">
            <div className="h-3 bg-[#D2C2A1] w-1/3" />
            <div className="h-7 bg-[#D2C2A1] w-1/2" />
            <div className="h-4 bg-[#D2C2A1] w-full" />
            <div className="h-4 bg-[#D2C2A1] w-5/6" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-3">
              <div className="h-5 bg-[#DFD2B5] w-1/3" />
              <div className="h-16 bg-[#F8F3E6] border border-[#C4B292]" />
              <div className="h-16 bg-[#F8F3E6] border border-[#C4B292]" />
            </div>
            <div className="space-y-3">
              <div className="h-5 bg-[#DFD2B5] w-1/3" />
              <div className="h-16 bg-[#F8F3E6] border border-[#C4B292]" />
              <div className="h-16 bg-[#F8F3E6] border border-[#C4B292]" />
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (error && !entry.hasReflection) {
    return (
      <section role="alert" className="mt-10">
        <div className="border border-[#7A1F2B]/35 bg-[#7A1F2B]/6 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#7A1F2B] mb-1">
              Reflection brief could not be generated
            </p>
            <p className="text-sm text-[#433529]">{error}</p>
          </div>
          <button
            type="button"
            onClick={onRetryReflection}
            className="btn-letterpress inline-flex items-center gap-2 px-4 py-2 text-sm font-medium whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Try again</span>
          </button>
        </div>
      </section>
    );
  }

  if (!entry.hasReflection) {
    return (
      <div className="mt-10 space-y-10">
        <section>
          <div className="vintage-folio-deep p-7 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
            <div className="max-w-xl">
              <p className="tabular-meta text-xs text-[#7C2D26] mb-1.5">Unreflected Draft</p>
              <h2 className="font-editorial text-xl font-semibold text-[#261C15] mb-2">
                Ready for historical perspective?
              </h2>
              <p className="text-sm text-[#433529] leading-relaxed">
                Generate your reflection brief to receive tailored questions, a parallel moment from
                world history, and clear guidance on what to do and avoid.
              </p>
            </div>
            <button
              type="button"
              onClick={onRetryReflection}
              className="btn-letterpress inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium whitespace-nowrap shrink-0 self-start sm:self-center"
            >
              <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Generate Reflection Brief</span>
            </button>
          </div>
        </section>

        <KindredMatchesSection
          matches={kindredMatches}
          loading={matchingLoading}
          error={matchingError}
          hasChecked={hasCheckedMatches}
          onOpenCommunityEntry={onOpenCommunityEntry}
          onRefreshMatches={onRefreshMatches}
          onOpenCommunity={onOpenCommunity}
        />
      </div>
    );
  }

  return (
    <section aria-label="Reflection Brief" className="mt-12 space-y-11">
      {/* Classical ornament divider */}
      <div className="flex items-center gap-4 text-[#8C6A2F]" aria-hidden="true">
        <span className="h-px flex-1 bg-[#C4B292]" />
        <span className="font-editorial text-lg leading-none select-none">❦</span>
        <span className="h-px flex-1 bg-[#C4B292]" />
      </div>

      {/* Inline error notice if a parallel swap or refresh failed */}
      {error && (
        <div
          role="alert"
          className="border border-[#7A1F2B]/35 bg-[#7A1F2B]/6 px-5 py-4 text-sm text-[#7A1F2B] flex items-center justify-between gap-4"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={onExploreAnotherParallel}
            className="underline font-semibold whitespace-nowrap shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Brief header + core synthesis */}
      <div className="max-w-3xl">
        <p className="tabular-meta text-xs text-[#7C2D26] mb-2">
          Reflection Brief · Complete Folio
        </p>
        <p className="font-editorial italic text-xl sm:text-2xl text-[#261C15] leading-relaxed">
          {entry.reflectionSummary}
        </p>
      </div>

      {/* Section I: Historical Parallel Plate */}
      <article className="vintage-folio-deep p-6 sm:p-10">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-6 double-rule-b">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#615040] mb-2">
              <span className="tabular-meta text-[#7C2D26]">Section I · Historical Parallel</span>
              {entry.historicalEra && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-meta">{entry.historicalEra}</span>
                </>
              )}
              {entry.historicalDiscipline && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="italic">{entry.historicalDiscipline}</span>
                </>
              )}
            </div>
            <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#261C15]">
              {entry.historicalFigureName}
            </h2>
          </div>

          <button
            type="button"
            onClick={onExploreAnotherParallel}
            disabled={swappingParallel}
            className="btn-parchment inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium disabled:opacity-60 whitespace-nowrap shrink-0 self-start"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 shrink-0 ${swappingParallel ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{swappingParallel ? 'Consulting archive…' : 'Explore another parallel'}</span>
          </button>
        </div>

        <div
          className={`transition-opacity duration-150 ${swappingParallel ? 'opacity-50' : 'opacity-100'}`}
          aria-busy={swappingParallel}
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 pt-7">
            <div>
              <h3 className="font-editorial text-base font-semibold text-[#261C15] mb-2.5">
                The similar moment they faced
              </h3>
              <p className="text-[15.5px] text-[#261C15] leading-[1.82]">
                {entry.historicalSituation}
              </p>
            </div>
            <div>
              <h3 className="font-editorial text-base font-semibold text-[#261C15] mb-2.5">
                How they dealt with it
              </h3>
              <p className="text-[15.5px] text-[#261C15] leading-[1.82]">
                {entry.historicalResponse}
              </p>
            </div>
          </div>

          {/* Classic Book-Press Pull Quote with Double Hairlines */}
          {entry.historicalQuote && (
            <blockquote className="my-8 py-6 double-rule-y max-w-3xl">
              <p className="font-editorial italic text-xl sm:text-2xl text-[#261C15] leading-relaxed mb-2.5">
                “{entry.historicalQuote}”
              </p>
              <footer className="tabular-meta text-xs text-[#615040]">
                — {entry.historicalFigureName}
                {entry.historicalQuoteContext ? `, ${entry.historicalQuoteContext}` : ''}
              </footer>
            </blockquote>
          )}

          {entry.historicalLesson && (
            <div className="pt-1">
              <h3 className="tabular-meta text-xs text-[#7C2D26] mb-1.5">Enduring Principle</h3>
              <p className="text-[15.5px] text-[#261C15] leading-[1.78] max-w-3xl">
                {entry.historicalLesson}
              </p>
            </div>
          )}
        </div>
      </article>

      {/* Section II & III: What To Do & What Not To Do */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-10">
        {/* What To Do */}
        <div className="vintage-folio p-6 sm:p-8">
          <div className="flex items-center gap-2.5 pb-4 mb-6 double-rule-b">
            <CheckCircle2 className="w-4 h-4 text-[#254A33] shrink-0" aria-hidden="true" />
            <div>
              <p className="tabular-meta text-xs text-[#615040]">Section II · Constructive Counsel</p>
              <h2 className="font-editorial text-xl font-semibold text-[#254A33]">What to do</h2>
            </div>
          </div>

          <ol className="space-y-6">
            {entry.whatToDo.map((item, idx) => (
              <li key={`do-${idx}`} className="flex gap-3.5">
                <span className="tabular-meta text-xs text-[#254A33] font-bold pt-1 shrink-0">
                  {String(idx + 1).padStart(2, '0')}.
                </span>
                <div>
                  <h3 className="font-editorial text-[16px] font-semibold text-[#261C15] mb-1">
                    {item.title}
                  </h3>
                  <p className="text-sm text-[#433529] leading-[1.75]">{item.guidance}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        {/* What Not To Do */}
        <div className="vintage-folio p-6 sm:p-8">
          <div className="flex items-center gap-2.5 pb-4 mb-6 double-rule-b">
            <AlertTriangle className="w-4 h-4 text-[#7A1F2B] shrink-0" aria-hidden="true" />
            <div>
              <p className="tabular-meta text-xs text-[#615040]">Section III · Cautions &amp; Pitfalls</p>
              <h2 className="font-editorial text-xl font-semibold text-[#7A1F2B]">What not to do</h2>
            </div>
          </div>

          <ol className="space-y-6">
            {entry.whatNotToDo.map((item, idx) => (
              <li key={`dont-${idx}`} className="flex gap-3.5">
                <span className="tabular-meta text-xs text-[#7A1F2B] font-bold pt-1 shrink-0">
                  {String(idx + 1).padStart(2, '0')}.
                </span>
                <div>
                  <h3 className="font-editorial text-[16px] font-semibold text-[#261C15] mb-1">
                    {item.title}
                  </h3>
                  <p className="text-sm text-[#433529] leading-[1.75]">{item.guidance}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>

      {/* Section IV: Questions to Reflect On */}
      <div className="vintage-folio p-6 sm:p-10">
        <div className="pb-4 mb-8 double-rule-b">
          <p className="tabular-meta text-xs text-[#7C2D26] mb-1">Section IV · Self-Examination</p>
          <h2 className="font-editorial text-2xl font-semibold text-[#261C15]">
            Questions to reflect on
          </h2>
          <p className="text-sm italic text-[#615040] mt-1">
            Record your thoughts beneath any question—your notes bind directly to this folio.
          </p>
        </div>

        {answerError && (
          <div
            role="alert"
            className="mb-6 border border-[#7A1F2B]/35 bg-[#7A1F2B]/6 px-4 py-3 text-sm text-[#7A1F2B]"
          >
            {answerError}
          </div>
        )}

        <div className="space-y-8 max-w-3xl">
          {entry.reflectionQuestions.map((q, idx) => {
            const currentVal = draftAnswers[q.id] ?? '';
            const isDirty = currentVal.trim() !== q.answer.trim();
            const isSaving = savingQuestionId === q.id;
            const justSaved = savedQuestionId === q.id;

            return (
              <div key={q.id} className="pb-8 border-b border-[#D2C2A1] last:border-b-0 last:pb-0">
                <label
                  htmlFor={`reflection-q-${q.id}`}
                  className="block font-editorial text-lg font-semibold text-[#261C15] leading-snug mb-3"
                >
                  <span className="tabular-meta text-xs text-[#7C2D26] mr-2.5">
                    {String(idx + 1).padStart(2, '0')}.
                  </span>
                  {q.prompt}
                </label>

                <textarea
                  id={`reflection-q-${q.id}`}
                  value={currentVal}
                  onChange={(e) =>
                    setDraftAnswers((prev) => ({
                      ...prev,
                      [q.id]: e.target.value.slice(0, LIMITS.QUESTION_ANSWER_MAX),
                    }))
                  }
                  onBlur={() => {
                    if (isDirty) {
                      void handleSaveSingleAnswer(q.id);
                    }
                  }}
                  rows={3}
                  placeholder="Write your reflection here…"
                  className="ruled-ledger w-full border border-[#B8A482] px-4 py-2 text-[15px] text-[#261C15] placeholder:text-[#615040]/60 placeholder:italic focus:border-[#7C2D26] focus:outline-none transition-colors resize-y"
                />

                <div className="mt-2.5 flex items-center justify-between gap-4">
                  <span className="tabular-meta text-xs text-[#615040]">
                    {currentVal.length > 0
                      ? `${currentVal.length} / ${LIMITS.QUESTION_ANSWER_MAX}`
                      : 'Optional follow-up note'}
                  </span>

                  <div className="flex items-center gap-3">
                    {justSaved && !isDirty && (
                      <span className="inline-flex items-center gap-1 text-xs text-[#254A33] font-medium">
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Saved</span>
                      </span>
                    )}
                    {isDirty && (
                      <button
                        type="button"
                        onClick={() => void handleSaveSingleAnswer(q.id)}
                        disabled={isSaving}
                        className="btn-letterpress px-3.5 py-1.5 text-xs font-medium disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        {isSaving ? 'Saving…' : 'Save note'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Section V: Kindred Entries from the Community */}
      <KindredMatchesSection
        matches={kindredMatches}
        loading={matchingLoading}
        error={matchingError}
        hasChecked={hasCheckedMatches}
        onOpenCommunityEntry={onOpenCommunityEntry}
        onRefreshMatches={onRefreshMatches}
        onOpenCommunity={onOpenCommunity}
      />
    </section>
  );
}
