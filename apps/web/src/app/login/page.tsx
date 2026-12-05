'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, setAccessToken } from '@/lib/api';
import type { AuthTokens } from '@/lib/types';
import { Navbar } from '@/components/Navbar';
import { ErrorState } from '@/components/States';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('viewer@streamsphere.test');
  const [password, setPassword] = useState('Password123!');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const tokens = await api<AuthTokens>('/api/auth/login', { method: 'POST', body: { email, password } });
      setAccessToken(tokens.accessToken);
      if (typeof window !== 'undefined') localStorage.setItem('ss_access', tokens.accessToken);
      router.push('/account');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Login failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-sm px-4 py-10">
        <h1 className="mb-6 text-2xl font-bold">Sign in</h1>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label htmlFor="email" className="mb-1 block text-sm text-neutral-400">Email</label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded border border-neutral-700 bg-neutral-900 px-3 py-2 outline-none focus:border-brand"
            />
          </div>
          <div>
            <label htmlFor="password" className="mb-1 block text-sm text-neutral-400">Password</label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded border border-neutral-700 bg-neutral-900 px-3 py-2 outline-none focus:border-brand"
            />
          </div>
          {error && <ErrorState message={error} />}
          <button disabled={busy} className="w-full rounded bg-brand py-2 font-semibold hover:bg-brand-dark disabled:opacity-50">
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        <p className="mt-4 text-xs text-neutral-500">
          Demo: viewer@streamsphere.test / Password123!
        </p>
        <p className="mt-6 text-sm text-neutral-400">
          Don't have an account?{' '}
          <a href="/register" className="text-brand hover:underline">
            Create account
          </a>
        </p>
      </main>
    </>
  );
}