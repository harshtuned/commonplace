import React, { useState } from 'react';
import { ArrowRight, BookOpen } from 'lucide-react';

interface EditorialWelcomeProps {
  onSignIn: () => void;
  signingIn: boolean;
  authError: string | null;
}

const COVER_IMAGE_PATH = '/src/assets/images/archival_desk_cover_1797009781183.jpg';

export function EditorialWelcome({ onSignIn, signingIn, authError }: EditorialWelcomeProps) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <main className="max-w-6xl mx-auto px-5 sm:px-8 py-10 sm:py-16">
      {/* Antique Broadsheet Cover Plate */}
      <section className="vintage-folio p-6 sm:p-10 lg:p-12">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-8 double-rule-b text-xs text-[#615040]">
          <span className="tabular-meta">Personal Commonplace Book · Folio Edition</span>
          <span className="tabular-meta">World History &amp; Daily Examination</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between py-1">
            <div>
              <p className="font-editorial italic text-sm text-[#7C2D26] mb-3">
                A private ledger for thought &amp; precedent
              </p>
              <h1 className="font-editorial text-4xl sm:text-5xl font-semibold tracking-tight text-[#261C15] leading-[1.12] mb-6">
                Write what weighs on you. Meet who faced it before.
              </h1>
              <p className="editorial-dropcap text-[15.5px] sm:text-base text-[#433529] leading-[1.82] max-w-xl mb-8">
                Commonplace revives the centuries-old tradition of the personal commonplace book.
                After you record an entry, it returns four things together: tailored questions to
                examine your own thinking, a documented parallel from world history showing how
                someone navigated a similar moment, and clear guidance on what to do—and what to
                avoid.
              </p>
            </div>

            <div className="space-y-4 pt-2">
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={signingIn}
                  className="btn-letterpress inline-flex items-center gap-2.5 px-6 py-3 text-sm font-medium disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <span>{signingIn ? 'Opening Google Sign-In…' : 'Sign in with Google'}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
                <span className="tabular-meta text-xs text-[#615040]">
                  Private archive · Synced across devices
                </span>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="border border-[#7A1F2B]/35 bg-[#7A1F2B]/5 px-4 py-3 text-sm text-[#7A1F2B]"
                >
                  {authError}
                </div>
              )}
            </div>
          </div>

          <figure className="lg:col-span-6 flex flex-col">
            <div className="relative w-full aspect-[4/3] lg:h-full lg:aspect-auto min-h-[280px] p-2.5 bg-[#EFE6D1] border border-[#AE9976] shadow-sm">
              <div className="w-full h-full overflow-hidden border border-[#C4B292] bg-[#EAE0C8]">
                {!imageFailed ? (
                  <img
                    src={COVER_IMAGE_PATH}
                    alt="An open cream linen-bound commonplace journal beside a brass fountain pen, tied letters, and pocket compass on a limestone reading desk"
                    referrerPolicy="no-referrer"
                    onError={() => setImageFailed(true)}
                    className="w-full h-full object-cover sepia-[0.22] contrast-[1.03]"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-10 text-center bg-gradient-to-br from-[#F3EBD8] via-[#EAE0C8] to-[#DFD2B5]">
                    <BookOpen className="w-9 h-9 text-[#615040] mb-4" aria-hidden="true" />
                    <p className="font-editorial text-xl text-[#261C15] mb-1">Commonplace Desk</p>
                    <p className="text-xs text-[#615040]">Personal inquiry alongside historical record</p>
                  </div>
                )}
              </div>
            </div>
            <figcaption className="font-editorial italic text-xs text-[#615040] mt-3 text-center">
              Plate I. — Personal reflection preserved beside historical precedent and written notes.
            </figcaption>
          </figure>
        </div>
      </section>

      {/* Classical fleuron ornament divider */}
      <div className="flex items-center gap-4 my-12 text-[#8C6A2F]" aria-hidden="true">
        <span className="h-px flex-1 bg-[#C4B292]" />
        <span className="font-editorial text-lg leading-none select-none">❦</span>
        <span className="h-px flex-1 bg-[#C4B292]" />
      </div>

      {/* Three numbered chapters */}
      <section id="method" className="grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-10">
        <article className="vintage-folio p-6 sm:p-7">
          <p className="tabular-meta text-xs text-[#7C2D26] mb-2">Chapter I · Self-Examination</p>
          <h2 className="font-editorial text-xl font-semibold text-[#261C15] pb-3 mb-3 border-b border-[#D2C2A1]">
            Tailored reflection questions
          </h2>
          <p className="text-sm text-[#433529] leading-[1.78]">
            Receive four specific, open-ended questions drawn directly from the tensions in your
            entry. Record your answers right beneath each prompt and keep them bound with the page.
          </p>
        </article>

        <article id="historical-lens" className="vintage-folio p-6 sm:p-7">
          <p className="tabular-meta text-xs text-[#7C2D26] mb-2">Chapter II · World History</p>
          <h2 className="font-editorial text-xl font-semibold text-[#261C15] pb-3 mb-3 border-b border-[#D2C2A1]">
            A documented precedent
          </h2>
          <p className="text-sm text-[#433529] leading-[1.78]">
            Discover how a real thinker, scientist, artist, or leader from world history encountered
            an analogous predicament, how they dealt with it, and what endured from their decision.
          </p>
        </article>

        <article id="private-archive" className="vintage-folio p-6 sm:p-7">
          <p className="tabular-meta text-xs text-[#7C2D26] mb-2">Chapter III · Practical Clarity</p>
          <h2 className="font-editorial text-xl font-semibold text-[#261C15] pb-3 mb-3 border-b border-[#D2C2A1]">
            What to do &amp; what to avoid
          </h2>
          <p className="text-sm text-[#433529] leading-[1.78]">
            Move from contemplation to steady action with balanced counsel—clear steps to take next
            and specific pitfalls to avoid, stored permanently in your private cloud volume.
          </p>
        </article>
      </section>
    </main>
  );
}
