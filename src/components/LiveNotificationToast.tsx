import React, { useEffect } from 'react';
import { ArrowUpRight, Bell, X } from 'lucide-react';
import type { CommunityNotification } from '../types/journal';
import { formatRelativeNotificationTime } from '../types/journal';
import { formatNotificationHeadline } from './NotificationBell';

interface LiveNotificationToastProps {
  notification: CommunityNotification | null;
  onOpen: (notification: CommunityNotification) => void;
  onClose: () => void;
}

export function LiveNotificationToast({
  notification,
  onOpen,
  onClose,
}: LiveNotificationToastProps) {
  useEffect(() => {
    if (!notification) return;
    const timer = window.setTimeout(() => {
      onClose();
    }, 6500);
    return () => window.clearTimeout(timer);
  }, [notification?.id, onClose]);

  if (!notification) return null;

  return (
    <aside
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-40 max-w-sm w-[calc(100vw-2.5rem)] vintage-folio p-4 shadow-xl"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] text-[#7C2D26] mb-1">
            <Bell className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span className="tabular-meta font-semibold">Community Notice</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-meta text-[#615040]">
              {formatRelativeNotificationTime(notification.createdAt)}
            </span>
          </div>

          <p className="text-xs font-medium text-[#261C15] leading-relaxed">
            {formatNotificationHeadline(notification)}
          </p>

          {notification.noteExcerpt && (
            <p className="mt-1 text-xs italic text-[#615040] line-clamp-2">
              “{notification.noteExcerpt}”
            </p>
          )}

          <div className="mt-3 flex items-center gap-4">
            <button
              type="button"
              onClick={() => onOpen(notification)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#7C2D26] hover:underline whitespace-nowrap shrink-0"
            >
              <span>Open folio</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-xs text-[#615040] hover:text-[#261C15] whitespace-nowrap shrink-0"
            >
              Dismiss
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close live notification"
          className="p-1 text-[#615040] hover:text-[#261C15] shrink-0"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
