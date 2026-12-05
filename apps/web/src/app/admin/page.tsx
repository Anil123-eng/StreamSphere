'use client';

import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api, getAccessToken, setAccessToken, ApiClientError } from '@/lib/api';
import { Navbar } from '@/components/Navbar';
import { ErrorState } from '@/components/States';

export default function AdminPage() {
  useEffect(() => {
    const t = getAccessToken() ?? (typeof window !== 'undefined' ? localStorage.getItem('ss_access') : null);
    if (t) setAccessToken(t);
  }, []);

  const [form, setForm] = useState({ title: '', slug: '', description: '', type: 'MOVIE', genre: '' });
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () => api('/api/catalog', { method: 'POST', auth: true, body: form }),
    onSuccess: () => {
      setMsg(`Created “${form.title}” as draft.`);
      setErr(null);
      setForm({ title: '', slug: '', description: '', type: 'MOVIE', genre: '' });
    },
    onError: (e) => setErr(e instanceof ApiClientError ? e.error.message : 'Create failed (admin/editor only).'),
  });

  function set<K extends keyof typeof form>(k: K, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-2xl px-4 py-6">
        <h1 className="mb-6 text-2xl font-bold">Content Admin</h1>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            setMsg(null);
            create.mutate();
          }}
        >
          <input required aria-label="Title" placeholder="Title" value={form.title} onChange={(e) => set('title', e.target.value)} className="w-full rounded border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm" />
          <input required aria-label="Slug" placeholder="slug (kebab-case)" value={form.slug} onChange={(e) => set('slug', e.target.value)} className="w-full rounded border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm" />
          <textarea aria-label="Description" placeholder="Description" value={form.description} onChange={(e) => set('description', e.target.value)} className="w-full rounded border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm" />
          <div className="flex gap-2">
            <select aria-label="Type" value={form.type} onChange={(e) => set('type', e.target.value)} className="rounded border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm">
              <option value="MOVIE">Movie</option>
              <option value="SERIES">Series</option>
              <option value="EPISODE">Episode</option>
            </select>
            <input aria-label="Genre" placeholder="Genre" value={form.genre} onChange={(e) => set('genre', e.target.value)} className="flex-1 rounded border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm" />
          </div>
          {err && <ErrorState message={err} />}
          {msg && <p className="text-sm text-green-400">{msg}</p>}
          <button className="rounded bg-brand px-6 py-2 font-semibold hover:bg-brand-dark">Create draft</button>
        </form>
      </main>
    </>
  );
}