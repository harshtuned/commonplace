import React, { useMemo, useState } from 'react';
import { ArrowUpRight, PenLine, Search, X } from 'lucide-react';
import type { EntryMood, JournalEntry } from '../types/journal';
import { ENTRY_MOODS, formatArchivalDate } from '../types/journal';

interface ArchiveViewProps {
  entries: JournalEntry[];
  loading: boolean;
  onSelectEntry: (entryId: string) => void;
  onStartNewEntry: () => void;
}

export function ArchiveView({
  entries,
  loading,
  onSelectEntry,
  onStartNewEntry,
}: ArchiveViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedMood, setSelectedMood] = useState<'all' | Exclude<EntryMood, ''>>('all');

  const filteredEntries = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return entries.filter((entry) => {
      if (selectedMood !== 'all' && entry.mood !== selectedMood) {
        return false;
      }
      if (!query) return true;
      return (
        entry.title.toLowerCase().includes(query) ||
        entry.content.toLowerCase().includes(query) ||
        entry.historicalFigureName.toLowerCase().includes(query) ||
        entry.reflectionSummary.toLowerCase().includes(query)
      );
    });
  }, [entries, searchTerm, selectedMood]);

  const totalWords = useMemo(
    () => entries.reduce((sum, entry) => sum + entry.wordCount, 0),
    [entries]
  );

  return (
    <main className="max-w-5xl mx-auto px-5 sm:px-8 py-9 sm:py-12">
      <div className="vintage-folio p-6 sm:p-10">
        <header className="pb-5 mb-8 double-rule-b flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <p className="tabular-meta text-xs text-[#7C2D26] mb-2">
              Personal Ledger · {entries.length} {entries.length === 1 ? 'Folio' : 'Folios'} ·{' '}
              {totalWords.toLocaleString()} Words
            </p>
            <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#261C15]">
              Journal Archive
            </h1>
          </div>

          <button
            type="button"
            onClick={onStartNewEntry}
            className="btn-letterpress inline-flex items-center gap-2 px-4 py-2 text-sm font-medium whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <PenLine className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Write new entry</span>
          </button>
        </header>

        {/* Search & Context Filter Bar */}
        {entries.length > 0 && (
          <section aria-label="Filter entries" className="mb-9 space-y-4">
            <div className="relative max-w-md">
              <Search
                className="w-4 h-4 text-[#615040] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search entries, themes, or historical figures…"
                aria-label="Search journal entries"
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

        {/* Loading state */}
        {loading ? (
          <div className="space-y-6 animate-pulse">
            {[1, 2, 3].map((n) => (
              <div key={n} className="pb-6 border-b border-[#D2C2A1] space-y-2.5">
                <div className="h-3 bg-[#DFD2B5] w-1/4" />
                <div className="h-6 bg-[#DFD2B5] w-1/2" />
                <div className="h-4 bg-[#EAE0C8] w-5/6" />
              </div>
            ))}
          </div>
        ) : entries.length === 0 ? (
          <div className="vintage-folio-deep p-10 text-center max-w-xl mx-auto my-6">
            <p className="tabular-meta text-xs text-[#7C2D26] mb-2">Volume I · Unopened</p>
            <h2 className="font-editorial text-2xl font-semibold text-[#261C15] mb-3">
              Your archive begins with one honest entry
            </h2>
            <p className="text-sm text-[#433529] leading-relaxed mb-6">
              Record a thought, turning point, or challenge. Commonplace will pair it with reflective
              questions, a precedent from world history, and practical guidance.
            </p>
            <button
              type="button"
              onClick={onStartNewEntry}
              className="btn-letterpress px-5 py-2.5 text-sm font-medium"
            >
              Write your first entry
            </button>
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="py-12 border-t border-[#D2C2A1]">
            <p className="font-editorial text-xl text-[#261C15] mb-2">No matching entries</p>
            <p className="text-sm text-[#615040] mb-4">
              Try clearing your search term or selecting a different context filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setSelectedMood('all');
              }}
              className="text-sm font-medium text-[#7C2D26] hover:underline"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <ol className="divide-y divide-[#D2C2A1] border-t border-[#D2C2A1]">
            {filteredEntries.map((entry, idx) => {
              const answeredCount = entry.reflectionQuestions.filter((q) => q.answer.trim().length > 0).length;
              const excerpt =
                entry.content.length > 210
                  ? `${entry.content.slice(0, 210).trimEnd()}…`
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
                        <span className="tabular-meta">{formatArchivalDate(entry.createdAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-meta">
                          {entry.wordCount} {entry.wordCount === 1 ? 'word' : 'words'}
                        </span>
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
                        {!entry.hasReflection && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="italic">Draft</span>
                          </>
                        )}
                        {answeredCount > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-meta">
                              {answeredCount} {answeredCount === 1 ? 'note' : 'notes'}
                            </span>
                          </>
                        )}
                        {entry.isShared && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#254A33] font-medium">Shared</span>
                          </>
                        )}
                      </div>

                      <h2 className="font-editorial text-xl sm:text-2xl font-semibold text-[#261C15] group-hover:text-[#7C2D26] transition-colors mb-2">
                        {entry.title || 'Untitled Entry'}
                      </h2>

                      <p className="text-sm text-[#433529] leading-[1.78]">{excerpt}</p>
                    </div>

                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#615040] group-hover:text-[#7C2D26] shrink-0 pt-1 transition-colors whitespace-nowrap">
                      <span>Open folio</span>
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
