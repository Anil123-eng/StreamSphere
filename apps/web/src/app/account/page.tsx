'use client';

import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, getAccessToken, setAccessToken } from '@/lib/api';
import { Navbar } from '@/components/Navbar';
import { Spinner, ErrorState } from '@/components/States';

interface Me { id: string; email: string; name: string; role: string }
interface Subscription { id: string; plan: string; status: string; expiresAt: string }

export default function AccountPage() {
  useEffect(() => {
    const t = getAccessToken() ?? (typeof window !== 'undefined' ? localStorage.getItem('ss_access') : null);
    if (t) setAccessToken(t);
  }, []);

  const me = useQuery({ queryKey: ['me'], queryFn: () => api<Me>('/api/auth/me', { auth: true }) });
  const subs = useQuery({ queryKey: ['subs'], queryFn: () => api<Subscription[]>('/api/subscriptions/me', { auth: true }) });

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-2xl px-4 py-6">
        <h1 className="mb-6 text-2xl font-bold">Account</h1>
        {me.isLoading && <Spinner />}
        {me.error && <ErrorState message="Please sign in to view your account." />}
        {me.data && (
          <div className="mb-6 rounded-lg bg-neutral-900 p-4">
            <p className="font-semibold">{me.data.name}</p>
            <p className="text-sm text-neutral-400">{me.data.email}</p>
            <p className="mt-1 text-xs text-neutral-500">Role: {me.data.role}</p>
          </div>
        )}
        <h2 className="mb-2 text-lg font-semibold">Subscriptions</h2>
        {subs.data?.length === 0 && <p className="text-neutral-400">No subscriptions yet.</p>}
        <ul className="space-y-2">
          {subs.data?.map((s) => (
            <li key={s.id} className="flex justify-between rounded bg-neutral-900 px-4 py-2 text-sm">
              <span className="font-semibold">{s.plan}</span>
              <span className={s.status === 'ACTIVE' ? 'text-green-400' : 'text-red-400'}>{s.status}</span>
              <span className="text-neutral-500">until {new Date(s.expiresAt).toLocaleDateString()}</span>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}