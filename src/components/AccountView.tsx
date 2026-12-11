import React from 'react';
import { LogOut } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { JournalEntry } from '../types/journal';

interface AccountViewProps {
  user: User;
  entries: JournalEntry[];
  onSignOut: () => void;
}

export function AccountView({ user, entries, onSignOut }: AccountViewProps) {
  const reflectedCount = entries.filter((e) => e.hasReflection).length;
  const uniqueFigures = new Set(
    entries
      .map((e) => e.historicalFigureName.trim().toLowerCase())
      .filter((name) => name.length > 0)
  ).size;
  const answeredNotes = entries.reduce(
    (sum, entry) =>
      sum + entry.reflectionQuestions.filter((q) => q.answer.trim().length > 0).length,
    0
  );

  return (
    <main className="max-w-3xl mx-auto px-5 sm:px-8 py-9 sm:py-12">
      <div className="vintage-folio p-7 sm:p-10">
        <header className="pb-5 mb-8 double-rule-b">
          <p className="tabular-meta text-xs text-[#7C2D26] mb-2">Ex Libris · Cloud Archive</p>
          <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#261C15]">
            Account &amp; Archive
          </h1>
        </header>

        <section className="space-y-8">
          {/* Owner Details */}
          <dl className="divide-y divide-[#D2C2A1] border-b border-[#D2C2A1]">
            <div className="py-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
              <dt className="tabular-meta text-xs text-[#615040]">Signed-in owner</dt>
              <dd className="sm:col-span-2 text-sm text-[#261C15] font-semibold">
                {user.displayName || 'Journal Writer'}
              </dd>
            </div>
            <div className="py-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
              <dt className="tabular-meta text-xs text-[#615040]">Email</dt>
              <dd className="sm:col-span-2 text-sm text-[#433529]">{user.email || '—'}</dd>
            </div>
            <div className="py-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
              <dt className="tabular-meta text-xs text-[#615040]">Archive privacy</dt>
              <dd className="sm:col-span-2 text-sm text-[#433529] leading-relaxed">
                All entries, reflection briefs, and follow-up notes are stored in your private cloud
                collection and accessible only when signed in as you.
              </dd>
            </div>
          </dl>

          {/* Archive Metrics (Tabular Numerals) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 py-2">
            <div>
              <p className="tabular-meta text-2xl font-bold text-[#7C2D26]">{entries.length}</p>
              <p className="text-xs text-[#615040] mt-1">Entries archived</p>
            </div>
            <div>
              <p className="tabular-meta text-2xl font-bold text-[#261C15]">{reflectedCount}</p>
              <p className="text-xs text-[#615040] mt-1">Briefs generated</p>
            </div>
            <div>
              <p className="tabular-meta text-2xl font-bold text-[#261C15]">{uniqueFigures}</p>
              <p className="text-xs text-[#615040] mt-1">Figures consulted</p>
            </div>
            <div>
              <p className="tabular-meta text-2xl font-bold text-[#261C15]">{answeredNotes}</p>
              <p className="text-xs text-[#615040] mt-1">Reflection notes</p>
            </div>
          </div>

          {/* Sign Out */}
          <div className="pt-6 double-rule-t">
            <button
              type="button"
              onClick={onSignOut}
              className="btn-parchment inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
