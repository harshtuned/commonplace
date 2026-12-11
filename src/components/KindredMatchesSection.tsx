import React from 'react';
import { ArrowUpRight, Heart, MessageSquare, RefreshCw, Users } from 'lucide-react';
import type { KindredMatch } from '../types/journal';
import { formatArchivalDate } from '../types/journal';

interface KindredMatchesSectionProps {
  matches: KindredMatch[];
  loading: boolean;
  error: string | null;
  hasChecked: boolean;
  onOpenCommunityEntry: (communityEntryId: string) => void;
  onRefreshMatches: () => void;
  onOpenCommunity: () => void;
}

export function KindredMatchesSection({
  matches,
  loading,
  error,
  hasChecked,
  onOpenCommunityEntry,
  onRefreshMatches,
  onOpenCommunity,
}: KindredMatchesSectionProps) {
  return (
    <section aria-label="Kindred Entries from the Community" className="vintage-folio p-6 sm:p-10">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-4 mb-7 double-rule-b">
        <div>
          <p className="tabular-meta text-xs text-[#7C2D26] mb-1">
            Section V · Community Resonance
          </p>
          <h2 className="font-editorial text-2xl font-semibold text-[#261C15]">
            Kindred entries from other writers
          </h2>
          <p className="text-sm italic text-[#615040] mt-1">
            Shared folios from the community reflecting on a similar tension or turning point.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onRefreshMatches}
            disabled={loading}
            className="btn-parchment inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 shrink-0 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{loading ? 'Searching…' : 'Refresh matches'}</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-4 animate-pulse" aria-busy="true">
          <p className="tabular-meta text-xs text-[#615040]">
            Comparing themes with shared community folios…
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="border border-[#C4B292] bg-[#FAF5E8] p-5 space-y-3">
              <div className="h-3 bg-[#DFD2B5] w-1/3" />
              <div className="h-5 bg-[#DFD2B5] w-2/3" />
              <div className="h-4 bg-[#EAE0C8] w-full" />
              <div className="h-4 bg-[#EAE0C8] w-4/5" />
            </div>
            <div className="border border-[#C4B292] bg-[#FAF5E8] p-5 space-y-3">
              <div className="h-3 bg-[#DFD2B5] w-1/3" />
              <div className="h-5 bg-[#DFD2B5] w-2/3" />
              <div className="h-4 bg-[#EAE0C8] w-full" />
              <div className="h-4 bg-[#EAE0C8] w-4/5" />
            </div>
          </div>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="border border-[#7A1F2B]/35 bg-[#7A1F2B]/6 px-5 py-4 text-sm text-[#7A1F2B] flex items-center justify-between gap-4"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={onRefreshMatches}
            className="underline font-semibold whitespace-nowrap shrink-0"
          >
            Try again
          </button>
        </div>
      ) : matches.length === 0 ? (
        <div className="vintage-folio-deep p-7 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
          <div className="max-w-xl">
            <p className="font-editorial text-lg font-semibold text-[#261C15] mb-1.5">
              {hasChecked
                ? 'No closely matching community entries yet'
                : 'Ready to search for kindred entries'}
            </p>
            <p className="text-sm text-[#433529] leading-relaxed">
              {hasChecked
                ? 'No other writers have published a closely related reflection yet. You can browse the Community Reading Room or share your own folio to begin the thread.'
                : 'Tap Refresh matches to compare this entry against publicly shared community folios.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenCommunity}
            className="btn-parchment inline-flex items-center gap-2 px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Open Community</span>
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {matches.map((match) => {
              const excerpt =
                match.entry.content.length > 175
                  ? `${match.entry.content.slice(0, 175).trimEnd()}…`
                  : match.entry.content;

              return (
                <article
                  key={match.entry.id}
                  className="border border-[#B8A482] bg-[#FAF5E8] p-5 flex flex-col justify-between gap-5"
                >
                  <div>
                    <p className="tabular-meta text-xs text-[#7C2D26] mb-1.5">
                      Shared thread · {match.sharedTheme}
                    </p>
                    <p className="font-editorial italic text-sm text-[#433529] leading-relaxed pb-3 mb-3 border-b border-[#D9CCA9]">
                      {match.connection}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#615040] mb-1.5">
                      <span className="font-medium text-[#261C15]">{match.entry.authorLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-meta">
                        {formatArchivalDate(match.entry.createdAt)}
                      </span>
                      {match.entry.mood && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="italic">{match.entry.mood}</span>
                        </>
                      )}
                    </div>

                    <h3 className="font-editorial text-lg font-semibold text-[#261C15] leading-snug mb-2">
                      {match.entry.title || 'Untitled Folio'}
                    </h3>

                    <p className="text-sm text-[#433529] leading-relaxed">{excerpt}</p>
                  </div>

                  <div className="pt-3 border-t border-[#D9CCA9] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 tabular-meta text-xs text-[#615040]">
                      <span className="inline-flex items-center gap-1">
                        <Heart className="w-3 h-3 text-[#7C2D26]" aria-hidden="true" />
                        {match.entry.resonanceCount}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare className="w-3 h-3" aria-hidden="true" />
                        {match.entry.noteCount}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenCommunityEntry(match.entry.id)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#7C2D26] hover:underline whitespace-nowrap shrink-0"
                    >
                      <span>Read &amp; encourage</span>
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={onOpenCommunity}
              className="text-xs font-medium text-[#615040] hover:text-[#7C2D26] underline underline-offset-2"
            >
              Browse all shared folios in Community
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
