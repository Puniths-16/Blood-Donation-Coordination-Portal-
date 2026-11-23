import { Bell, CheckCheck, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../lib/api.ts';
import { formatDateTime } from '../lib/clinicalRules.ts';
import type { PortalNotification } from '../types/user.ts';

interface NotificationBellProps {
  onNavigate: (path: string) => void;
}

export function NotificationBell({ onNavigate }: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<PortalNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<{
        notifications: PortalNotification[];
        unreadCount: number;
      }>('/api/notifications');
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch {
      // Non-blocking background notification fetch
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
    const timer = window.setInterval(() => {
      void loadNotifications();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [loadNotifications]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      void loadNotifications();
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'PATCH' });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // Ignore transient error
    }
  };

  const handleItemClick = async (item: PortalNotification) => {
    setOpen(false);
    if (!item.isRead) {
      try {
        const res = await apiRequest<{ unreadCount: number }>(
          `/api/notifications/${item.notificationId}/read`,
          { method: 'PATCH' },
        );
        setNotifications((prev) =>
          prev.map((n) =>
            n.notificationId === item.notificationId ? { ...n, isRead: true } : n,
          ),
        );
        setUnreadCount(res.unreadCount);
      } catch {
        // Navigate regardless
      }
    }
    onNavigate(item.targetRoute || '/notifications');
  };

  const recentItems = notifications.slice(0, 6);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={open}
        className="relative inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#991B1B]"
      >
        <Bell className="h-4 w-4 text-slate-600" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="font-mono text-[11px] font-bold tabular-nums text-[#991B1B]">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Recent notifications"
          className="absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <div>
              <p className="font-display text-sm font-semibold text-slate-950">Notifications</p>
              <p className="font-mono text-[11px] tabular-nums text-slate-500">
                {unreadCount} unread
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#991B1B] hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
            {loading && recentItems.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-slate-500">
                Loading notifications...
              </p>
            ) : recentItems.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-xs font-semibold text-slate-800">You are all caught up</p>
                <p className="mt-1 text-xs text-slate-500">
                  Request updates, donor matches, and verification notices appear here.
                </p>
              </div>
            ) : (
              recentItems.map((item) => (
                <button
                  key={item.notificationId}
                  type="button"
                  onClick={() => handleItemClick(item)}
                  className={`block w-full px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                    item.isRead ? 'bg-white' : 'bg-[#FEF2F2]/55'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p
                      className={`text-xs ${
                        item.isRead
                          ? 'font-medium text-slate-800'
                          : 'font-semibold text-slate-950'
                      }`}
                    >
                      {item.title}
                    </p>
                    {!item.isRead && (
                      <span className="shrink-0 text-[10px] font-semibold text-[#991B1B]">
                        New
                      </span>
                    )}
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
                    {item.message}
                  </p>
                  <p className="mt-1.5 font-mono text-[10px] tabular-nums text-slate-400">
                    {formatDateTime(item.createdAt)}
                  </p>
                </button>
              ))
            )}
          </div>

          <div className="border-t border-slate-200 bg-[#F8FAFC] px-4 py-2.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onNavigate('/notifications');
              }}
              className="inline-flex w-full items-center justify-center gap-1 text-xs font-semibold text-slate-700 hover:text-[#991B1B]"
            >
              <span>Open Notification Center</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
