import React, { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, X } from 'lucide-react';
import type { CommunityNotification } from '../types/journal';
import { formatRelativeNotificationTime } from '../types/journal';

interface NotificationBellProps {
  notifications: CommunityNotification[];
  unreadCount: number;
  onOpenNotification: (notification: CommunityNotification) => void;
  onMarkAllRead: () => void;
  onDismissNotification: (notificationId: string) => void;
}

export function formatNotificationHeadline(notification: CommunityNotification): string {
  const title = notification.entryTitle || 'Untitled Community Folio';
  if (notification.type === 'resonance') {
    return `${notification.actorLabel} resonated with your folio “${title}”.`;
  }
  if (notification.type === 'encouraging_note') {
    return `${notification.actorLabel} left an encouraging note on “${title}”.`;
  }
  return `${notification.actorLabel} appreciated your encouraging note on “${title}”.`;
}

export function NotificationBell({
  notifications,
  unreadCount,
  onOpenNotification,
  onMarkAllRead,
  onDismissNotification,
}: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={
          unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'
        }
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`inline-flex items-center gap-1.5 px-2.5 py-2 border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
          open
            ? 'bg-[#FAF5E8] border-[#7C2D26] text-[#7C2D26]'
            : unreadCount > 0
              ? 'bg-[#FAF5E8] border-[#B8A482] text-[#261C15] hover:border-[#7C2D26]'
              : 'bg-transparent border-[#C4B292] text-[#433529] hover:border-[#7C2D26] hover:text-[#261C15]'
        }`}
      >
        <Bell className="w-4 h-4 shrink-0" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="tabular-meta text-xs font-bold text-[#7C2D26]">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Community notifications"
          className="absolute right-0 mt-2.5 w-[min(23rem,calc(100vw-2rem))] vintage-folio shadow-xl z-40 overflow-hidden"
        >
          <div className="px-4 py-3 double-rule-b bg-[#EFE6D1]/80 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-editorial text-base font-semibold text-[#261C15]">
                Notifications
              </h2>
              <p className="tabular-meta text-[11px] text-[#615040]">
                {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
              </p>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#7C2D26] hover:underline whitespace-nowrap shrink-0"
              >
                <CheckCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <div className="px-5 py-8 text-center">
              <p className="font-editorial text-base text-[#261C15] mb-1.5">
                No community notices yet
              </p>
              <p className="text-xs text-[#615040] leading-relaxed">
                When a fellow writer resonates with your shared folio, leaves an encouraging note,
                or appreciates a note you wrote, it will appear here.
              </p>
            </div>
          ) : (
            <ol className="max-h-96 overflow-y-auto divide-y divide-[#D2C2A1]">
              {notifications.map((notif) => (
                <li
                  key={notif.id}
                  className={`transition-colors ${
                    notif.isRead ? 'bg-[#F8F3E6]' : 'bg-[#FAF5E8]'
                  }`}
                >
                  <div className="flex items-start gap-2 px-4 py-3.5 hover:bg-[#EFE6D1]/65 transition-colors">
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        onOpenNotification(notif);
                      }}
                      className="flex-1 text-left min-w-0"
                    >
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#615040] mb-1">
                        <span className="tabular-meta">
                          {formatRelativeNotificationTime(notif.createdAt)}
                        </span>
                        {!notif.isRead && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[#7C2D26]">Unread</span>
                          </>
                        )}
                      </div>

                      <p
                        className={`text-xs leading-relaxed ${
                          notif.isRead ? 'text-[#433529]' : 'text-[#261C15] font-medium'
                        }`}
                      >
                        {formatNotificationHeadline(notif)}
                      </p>

                      {notif.noteExcerpt && (
                        <p className="mt-1 text-xs italic text-[#615040] line-clamp-2">
                          “{notif.noteExcerpt}”
                        </p>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDismissNotification(notif.id);
                      }}
                      aria-label="Dismiss notification"
                      className="p-1 text-[#615040] hover:text-[#7A1F2B] shrink-0 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
