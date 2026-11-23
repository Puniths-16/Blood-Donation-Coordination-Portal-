import { AlertCircle, CheckCircle2, RefreshCw, Search } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { WorkspaceLayout } from '../components/WorkspaceLayout.tsx';
import { apiRequest } from '../lib/api.ts';
import { formatDate, getFreshnessTextClass } from '../lib/clinicalRules.ts';
import type { AdminUserRecord } from '../types/user.ts';

interface AdminUsersPageProps {
  onNavigate: (path: string) => void;
}

type UserFilter = 'all' | 'donors' | 'non-donors' | 'suspended';

export function AdminUsersPage({ onNavigate }: AdminUsersPageProps) {
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<UserFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ users: AdminUserRecord[] }>('/api/admin/users');
      setUsers(data.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load users and donors.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (filterMode === 'donors' && !u.isDonor) return false;
      if (filterMode === 'non-donors' && u.isDonor) return false;
      if (filterMode === 'suspended' && u.accountStatus !== 'suspended') return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.location.toLowerCase().includes(q) ||
        u.userId.toLowerCase().includes(q) ||
        (u.donor?.bloodGroup.toLowerCase().includes(q) ?? false)
      );
    });
  }, [users, filterMode, searchQuery]);

  const handleToggleStatus = async (userRecord: AdminUserRecord) => {
    const nextStatus = userRecord.accountStatus === 'active' ? 'suspended' : 'active';
    setUpdatingUserId(userRecord.userId);
    setError(null);
    setStatusMessage(null);
    try {
      const data = await apiRequest<{ message: string; user: { accountStatus: 'active' | 'suspended' } }>(
        `/api/admin/users/${userRecord.userId}/status`,
        {
          method: 'PATCH',
          body: { accountStatus: nextStatus },
        },
      );
      setUsers((prev) =>
        prev.map((u) =>
          u.userId === userRecord.userId ? { ...u, accountStatus: data.user.accountStatus } : u,
        ),
      );
      setStatusMessage(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update account status.');
    } finally {
      setUpdatingUserId(null);
    }
  };

  const donorCount = users.filter((u) => u.isDonor).length;
  const suspendedCount = users.filter((u) => u.accountStatus === 'suspended').length;

  return (
    <WorkspaceLayout
      currentPath="/admin/users"
      pageTitle="Users & Voluntary Donors"
      onNavigate={onNavigate}
    >
      <section className="surface-3d rounded-2xl p-6 sm:p-8">
        <p className="text-xs font-medium text-slate-500">
          <span className="font-mono tabular-nums text-slate-900">{users.length} Users</span>
          <span className="mx-2" aria-hidden="true">
            ·
          </span>
          <span className="font-mono tabular-nums text-[#991B1B]">{donorCount} Donors</span>
          <span className="mx-2" aria-hidden="true">
            ·
          </span>
          <span className="font-mono tabular-nums">{suspendedCount} Suspended</span>
        </p>
        <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-950">
          Registered Accounts &amp; Donor Oversight
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Inspect unified user accounts, optional donor enrollment status, blood report freshness,
          and account access status.
        </p>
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
            onClick={loadUsers}
            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-700"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Retry</span>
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

      <section className="mt-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1">
          {(
            [
              { id: 'all', label: `All (${users.length})` },
              { id: 'donors', label: `Donors (${donorCount})` },
              { id: 'non-donors', label: `Non-Donors (${users.length - donorCount})` },
              { id: 'suspended', label: `Suspended (${suspendedCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                filterMode === tab.id
                  ? 'bg-[#FEF2F2] text-[#991B1B]'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, email, city, blood group..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-[#991B1B] focus:outline-none"
          />
        </div>
      </section>

      <section className="surface-3d mt-6 rounded-2xl p-6">
        {loading ? (
          <div className="h-40 animate-pulse rounded-xl bg-slate-100" />
        ) : filteredUsers.length === 0 ? (
          <div className="py-10 text-center">
            <p className="font-display text-base font-semibold text-slate-900">
              No registered users found
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Users who sign up on the portal will appear here in real time.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 font-semibold text-slate-500">
                  <th className="py-3 pr-4">User</th>
                  <th className="py-3 pr-4">Location</th>
                  <th className="py-3 pr-4">Donor Profile</th>
                  <th className="py-3 pr-4">Blood Report</th>
                  <th className="py-3 pr-4">Requests</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.map((u) => (
                  <tr key={u.userId} className="hover:bg-slate-50/70">
                    <td className="py-3.5 pr-4">
                      <p className="font-semibold text-slate-950">{u.fullName}</p>
                      <p className="text-slate-500">{u.email}</p>
                      <p className="font-mono text-[11px] text-slate-400">
                        {u.userId} · Joined {formatDate(u.createdAt)}
                      </p>
                    </td>
                    <td className="py-3.5 pr-4 text-slate-700">
                      <p>{u.location}</p>
                      <p className="font-mono text-[11px] tabular-nums text-slate-500">{u.phone}</p>
                    </td>
                    <td className="py-3.5 pr-4">
                      {u.isDonor && u.donor ? (
                        <div>
                          <p className="font-mono font-bold text-[#991B1B]">
                            {u.donor.bloodGroup}{' '}
                            <span className="font-sans font-medium text-slate-700">
                              · {u.donor.availability === 'available' ? 'Available' : 'Unavailable'}
                            </span>
                          </p>
                          <p className="font-mono text-[11px] text-slate-500">{u.donor.donorId}</p>
                        </div>
                      ) : (
                        <span className="text-slate-400">Not enrolled</span>
                      )}
                    </td>
                    <td className="py-3.5 pr-4">
                      {u.latestReport ? (
                        <div>
                          <p
                            className={`font-semibold ${getFreshnessTextClass(u.latestReport.freshnessStatus)}`}
                          >
                            {u.latestReport.freshnessStatus} ({u.latestReport.reportAge}d)
                          </p>
                          <p className="text-slate-500">
                            {u.latestReport.hospitalVerificationStatus}
                          </p>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3.5 pr-4 font-mono font-semibold tabular-nums text-slate-900">
                      {u.requestCount}
                    </td>
                    <td className="py-3.5 pr-4">
                      <span
                        className={`font-semibold ${
                          u.accountStatus === 'active' ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {u.accountStatus === 'active' ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                    <td className="py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(u)}
                        disabled={updatingUserId === u.userId}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold disabled:opacity-60 ${
                          u.accountStatus === 'active'
                            ? 'border-red-200 bg-white text-red-700 hover:bg-red-50'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        }`}
                      >
                        {updatingUserId === u.userId
                          ? 'Saving...'
                          : u.accountStatus === 'active'
                            ? 'Suspend'
                            : 'Reactivate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </WorkspaceLayout>
  );
}
