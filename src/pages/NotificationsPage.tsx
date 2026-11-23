import {
  AlertCircle,
  ArrowRight,
  Bell,
  CheckCheck,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { WorkspaceLayout } from '../components/WorkspaceLayout.tsx';
import { apiRequest } from '../lib/api.ts';
import { formatDateTime } from '../lib/clinicalRules.ts';
import type { PortalNotification } from '../types/user.ts';

interface NotificationsPageProps {
  onNavigate: (path: string) => void;
}

type ReadFilter = 'all' | 'unread';

export function NotificationsPage({ onNavigate }: NotificationsPageProps) {
  const [notifications, setNotifications] = useState<PortalNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [filter, setFilter] = useState<ReadFilter>('all');
  const [markingAll, setMarkingAll] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{
        notifications: PortalNotification[];
        unreadCount: number;
      }>('/api/notifications');
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const filteredNotifications = useMemo(() => {
    if (filter === 'unread') {
      return notifications.filter((n) => !n.isRead);
    }
    return notifications;
  }, [notifications, filter]);

  const handleMarkRead = async (notificationId: string) => {
    try {
      const data = await apiRequest<{ unreadCount: number }>(
        `/api/notifications/${notificationId}/read`,
        { method: 'PATCH' },
      );
      setNotifications((prev) =>
        prev.map((n) => (n.notificationId === notificationId ? { ...n, isRead: true } : n)),
      );
      setUnreadCount(data.unreadCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update notification.');
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    setError(null);
    setStatusMessage(null);
    try {
      const data = await apiRequest<{ message: string }>('/api/notifications/read-all', {
        method: 'PATCH',
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
      setStatusMessage(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to mark notifications as read.');
    } finally {
      setMarkingAll(false);
    }
  };

  const handleOpenNotification = async (item: PortalNotification) => {
    if (!item.isRead) {
      await handleMarkRead(item.notificationId);
    }
    if (item.targetRoute && item.targetRoute !== '/notifications') {
      onNavigate(item.targetRoute);
    }
  };

  return (
    <WorkspaceLayout
      currentPath="/notifications"
      pageTitle="Notification Center"
      onNavigate={onNavigate}
    >
      <section className="surface-3d rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <p className="text-xs font-medium text-slate-500">
              <span>Unified In-App Alerts</span>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span className="font-mono font-semibold tabular-nums text-[#991B1B]">
                {unreadCount} Unread
              </span>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span className="font-mono tabular-nums">{notifications.length} Total</span>
            </p>
            <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-950">
              In-App Notification Center
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Track blood request verifications, ranked donor match invitations, donor responses,
              hospital approvals, and blood report freshness notices in one place.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={loadNotifications}
              className="btn-secondary-3d inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Refresh</span>
            </button>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                disabled={markingAll}
                className="btn-crimson-3d inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-60"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{markingAll ? 'Updating...' : 'Mark All as Read'}</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadNotifications}
            className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-700"
          >
            Retry
          </button>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="mt-6 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Filter Bar */}
      <section className="mt-6 flex items-center justify-between">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              filter === 'all'
                ? 'bg-[#FEF2F2] text-[#991B1B]'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            All ({notifications.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('unread')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              filter === 'unread'
                ? 'bg-[#FEF2F2] text-[#991B1B]'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            Unread ({unreadCount})
          </button>
        </div>
      </section>

      {/* Notifications List */}
      <section className="mt-5 space-y-3">
        {loading ? (
          Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="surface-3d h-24 animate-pulse rounded-2xl p-5" />
          ))
        ) : filteredNotifications.length === 0 ? (
          <div className="surface-3d rounded-2xl px-6 py-12 text-center">
            <Bell className="mx-auto h-7 w-7 text-slate-300" aria-hidden="true" />
            <p className="mt-3 font-display text-base font-semibold text-slate-950">
              {filter === 'unread' ? 'No unread notifications' : 'No notifications recorded yet'}
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
              Coordination updates across requests, hospital verifications, blood report reviews,
              and donor matches will appear here automatically.
            </p>
          </div>
        ) : (
          filteredNotifications.map((item) => (
            <article
              key={item.notificationId}
              className={`surface-3d rounded-2xl p-5 transition-colors ${
                item.isRead ? 'bg-white' : 'bg-[#FEF2F2]/40'
              }`}
            >
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                    <span className="font-mono tabular-nums">{formatDateTime(item.createdAt)}</span>
                    {item.relatedRecordId && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-medium text-slate-700">
                          {item.relatedRecordId}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-semibold ${
                        item.isRead ? 'text-slate-500' : 'text-[#991B1B]'
                      }`}
                    >
                      {item.isRead ? 'Read' : 'Unread'}
                    </span>
                  </p>
                  <h3 className="mt-1 font-display text-base font-semibold text-slate-950">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">{item.message}</p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {!item.isRead && (
                    <button
                      type="button"
                      onClick={() => handleMarkRead(item.notificationId)}
                      className="btn-secondary-3d whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold"
                    >
                      Mark Read
                    </button>
                  )}
                  {item.targetRoute && item.targetRoute !== '/notifications' && (
                    <button
                      type="button"
                      onClick={() => handleOpenNotification(item)}
                      className="btn-crimson-3d inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-1.5 text-xs font-semibold"
                    >
                      <span>Open Record</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))
        )}
      </section>
    </WorkspaceLayout>
  );
}
