import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Landmark, Search, X } from 'lucide-react';
import type { JournalEntry } from '../types/journal';
import { formatArchivalDate } from '../types/journal';

interface PrecedentsViewProps {
  entries: JournalEntry[];
  onSelectEntry: (entryId: string) => void;
  onStartNewEntry: () => void;
}

interface PrecedentRecord {
  key: string;
  figureName: string;
  era: string;
  discipline: string;
  lesson: string;
  quote: string;
  quoteContext: string;
  linkedEntries: JournalEntry[];
}

const BANNER_IMAGE_PATH = '/src/assets/images/historical_study_banner_1797009784575.jpg';

export function PrecedentsView({
  entries,
  onSelectEntry,
  onStartNewEntry,
}: PrecedentsViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [bannerFailed, setBannerFailed] = useState(false);

  const precedents = useMemo<PrecedentRecord[]>(() => {
    const grouped = new Map<string, PrecedentRecord>();

    for (const entry of entries) {
      if (!entry.hasReflection || !entry.historicalFigureName.trim()) continue;
      const key = entry.historicalFigureName.trim().toLowerCase();
      const existing = grouped.get(key);
      if (existing) {
        existing.linkedEntries.push(entry);
      } else {
        grouped.set(key, {
          key,
          figureName: entry.historicalFigureName.trim(),
          era: entry.historicalEra,
          discipline: entry.historicalDiscipline,
          lesson: entry.historicalLesson,
          quote: entry.historicalQuote,
          quoteContext: entry.historicalQuoteContext,
          linkedEntries: [entry],
        });
      }
    }

    return Array.from(grouped.values());
  }, [entries]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return precedents;
    return precedents.filter(
      (item) =>
        item.figureName.toLowerCase().includes(q) ||
        item.era.toLowerCase().includes(q) ||
        item.discipline.toLowerCase().includes(q) ||
        item.lesson.toLowerCase().includes(q)
    );
  }, [precedents, searchTerm]);

  return (
    <main className="max-w-5xl mx-auto px-5 sm:px-8 py-9 sm:py-12">
      {/* Tipped-in Archival Plate Banner */}
      <figure className="mb-10 p-2.5 bg-[#EFE6D1] border border-[#AE9976] shadow-sm">
        <div className="relative w-full aspect-[16/6] min-h-[190px] overflow-hidden border border-[#C4B292] bg-[#EAE0C8]">
          {!bannerFailed ? (
            <img
              src={BANNER_IMAGE_PATH}
              alt="A quiet archival reading room with open historical manuscripts laid flat across a pale oak table in warm afternoon light"
              referrerPolicy="no-referrer"
              onError={() => setBannerFailed(true)}
              className="w-full h-full object-cover sepia-[0.26] contrast-[1.04]"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-r from-[#F3EBD8] via-[#EAE0C8] to-[#DFD2B5]">
              <Landmark className="w-8 h-8 text-[#615040] mb-2" aria-hidden="true" />
              <p className="font-editorial text-lg text-[#261C15]">Index of Historical Precedents</p>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#261C15]/82 via-[#261C15]/32 to-transparent flex items-end p-6 sm:p-8">
            <div className="text-[#FAF5E8]">
              <p className="tabular-meta text-xs text-[#F3EBD8]/85 mb-1.5">
                Curated Index · {precedents.length}{' '}
                {precedents.length === 1 ? 'Historical Figure' : 'Historical Figures'}
              </p>
              <h1 className="font-editorial text-2xl sm:text-4xl font-semibold">
                Historical Precedents
              </h1>
            </div>
          </div>
        </div>
      </figure>

      {precedents.length > 0 && (
        <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 double-rule-b">
          <p className="text-sm text-[#433529] max-w-xl leading-relaxed">
            Every thinker, leader, scientist, and creator cited across your reflections is cataloged
            here alongside the enduring principle they illuminated.
          </p>

          <div className="relative w-full sm:w-72 shrink-0">
            <Search
              className="w-4 h-4 text-[#615040] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter figures or eras…"
              aria-label="Filter historical precedents"
              className="w-full bg-[#FAF5E8] border border-[#B8A482] pl-10 pr-8 py-2 text-sm text-[#261C15] placeholder:text-[#615040]/65 placeholder:italic focus:border-[#7C2D26] focus:outline-none transition-colors"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label="Clear filter"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#615040] hover:text-[#261C15]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {precedents.length === 0 ? (
        <div className="vintage-folio p-10 text-center max-w-xl mx-auto">
          <p className="tabular-meta text-xs text-[#7C2D26] mb-2">Index Unopened</p>
          <h2 className="font-editorial text-2xl font-semibold text-[#261C15] mb-3">
            No historical precedents cataloged yet
          </h2>
          <p className="text-sm text-[#433529] leading-relaxed mb-6">
            Complete a journal entry and generate a reflection brief to begin assembling your
            personal catalog of historical parallels and lessons.
          </p>
          <button
            type="button"
            onClick={onStartNewEntry}
            className="btn-letterpress px-5 py-2.5 text-sm font-medium"
          >
            Write an entry
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-10">
          <p className="font-editorial text-xl text-[#261C15] mb-2">No figures match “{searchTerm}”</p>
          <button
            type="button"
            onClick={() => setSearchTerm('')}
            className="text-sm font-medium text-[#7C2D26] hover:underline"
          >
            Clear search
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {filtered.map((item) => (
            <article
              key={item.key}
              className="vintage-folio p-6 sm:p-7 flex flex-col justify-between gap-6"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#615040] mb-2">
                  {item.era && <span className="tabular-meta text-[#7C2D26]">{item.era}</span>}
                  {item.era && item.discipline && <span aria-hidden="true">·</span>}
                  {item.discipline && <span className="italic">{item.discipline}</span>}
                </div>

                <h2 className="font-editorial text-2xl font-semibold text-[#261C15] pb-3 mb-4 border-b border-[#D2C2A1]">
                  {item.figureName}
                </h2>

                {item.lesson && (
                  <p className="text-sm text-[#433529] leading-[1.78] mb-4">{item.lesson}</p>
                )}

                {item.quote && (
                  <blockquote className="py-3.5 double-rule-y my-4">
                    <p className="font-editorial italic text-[15px] text-[#261C15] leading-relaxed">
                      “{item.quote}”
                    </p>
                    {item.quoteContext && (
                      <footer className="tabular-meta text-xs text-[#615040] mt-1.5">
                        {item.quoteContext}
                      </footer>
                    )}
                  </blockquote>
                )}
              </div>

              <div>
                <p className="tabular-meta text-xs text-[#615040] mb-2">
                  Referenced in {item.linkedEntries.length}{' '}
                  {item.linkedEntries.length === 1 ? 'folio' : 'folios'}
                </p>
                <div className="space-y-1.5">
                  {item.linkedEntries.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => onSelectEntry(entry.id)}
                      className="w-full flex items-center justify-between gap-3 text-left text-sm text-[#7C2D26] hover:underline py-1"
                    >
                      <span className="truncate font-medium">
                        {entry.title || 'Untitled Entry'}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-meta text-xs text-[#615040] shrink-0">
                        {formatArchivalDate(entry.createdAt)}
                        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
