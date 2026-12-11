import React from 'react';
import { Plus } from 'lucide-react';
import type { CommunityNotification } from '../types/journal';
import { NotificationBell } from './NotificationBell';

export type AppView = 'write' | 'archive' | 'community' | 'precedents' | 'account';

interface TopBarProps {
  isAuthenticated: boolean;
  activeView: AppView;
  notifications: CommunityNotification[];
  unreadNotificationCount: number;
  onSelectView: (view: AppView) => void;
  onNewEntry: () => void;
  onSignIn: () => void;
  signingIn: boolean;
  onOpenNotification: (notification: CommunityNotification) => void;
  onMarkAllNotificationsRead: () => void;
  onDismissNotification: (notificationId: string) => void;
}

export function TopBar({
  isAuthenticated,
  activeView,
  notifications,
  unreadNotificationCount,
  onSelectView,
  onNewEntry,
  onSignIn,
  signingIn,
  onOpenNotification,
  onMarkAllNotificationsRead,
  onDismissNotification,
}: TopBarProps) {
  const navItems: { id: AppView; label: string }[] = [
    { id: 'write', label: 'Write' },
    { id: 'archive', label: 'Archive' },
    { id: 'community', label: 'Community' },
    { id: 'precedents', label: 'Precedents' },
    { id: 'account', label: 'Account' },
  ];

  return (
    <header className="sticky top-0 z-30 double-rule-b bg-[#EFE6D1]/95 backdrop-blur-sm">
      <div className="max-w-6xl mx-auto px-5 sm:px-8 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Single text element vintage masthead wordmark */}
        <button
          type="button"
          onClick={() => (isAuthenticated ? onSelectView('write') : window.scrollTo({ top: 0, behavior: 'smooth' }))}
          className="font-editorial text-xl sm:text-2xl font-semibold tracking-tight text-[#261C15] whitespace-nowrap shrink-0 text-left hover:text-[#7C2D26] transition-colors"
        >
          Commonplace
        </button>

        {/* Zone 2: Clean single-line serif navigation links */}
        {isAuthenticated ? (
          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-4 sm:gap-8 text-sm font-medium text-[#615040] overflow-x-auto"
          >
            {navItems.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectView(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors duration-150 ${
                    isActive
                      ? 'text-[#261C15] border-[#7C2D26] font-semibold'
                      : 'text-[#615040] border-transparent hover:text-[#261C15]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        ) : (
          <nav
            aria-label="Overview navigation"
            className="hidden md:flex items-center gap-8 text-sm font-medium text-[#615040]"
          >
            <a href="#method" className="hover:text-[#261C15] transition-colors whitespace-nowrap shrink-0">
              Method
            </a>
            <a href="#historical-lens" className="hover:text-[#261C15] transition-colors whitespace-nowrap shrink-0">
              Historical Lens
            </a>
            <a href="#private-archive" className="hover:text-[#261C15] transition-colors whitespace-nowrap shrink-0">
              Private Archive
            </a>
          </nav>
        )}

        {/* Zone 3: Notification bell + primary letterpress action */}
        <div className="shrink-0 flex items-center gap-2.5">
          {isAuthenticated ? (
            <>
              <NotificationBell
                notifications={notifications}
                unreadCount={unreadNotificationCount}
                onOpenNotification={onOpenNotification}
                onMarkAllRead={onMarkAllNotificationsRead}
                onDismissNotification={onDismissNotification}
              />
              <button
                type="button"
                onClick={onNewEntry}
                className="btn-letterpress inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>New Entry</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={signingIn}
              className="btn-letterpress px-4 py-2 text-xs sm:text-sm font-medium disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {signingIn ? 'Signing in…' : 'Sign in'}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
