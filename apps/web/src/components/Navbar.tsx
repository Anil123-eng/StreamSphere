'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const links = [
  { href: '/', label: 'Home' },
  { href: '/playlists', label: 'My List' },
  { href: '/account', label: 'Account' },
  { href: '/admin', label: 'Admin' },
];

export function Navbar() {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-10 border-b border-neutral-800 bg-neutral-950/90 backdrop-blur">
      <nav className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
        <Link href="/" className="text-xl font-black uppercase tracking-tight text-brand">
          StreamSphere
        </Link>
        <ul className="flex gap-4 text-sm">
          {links.map((l) => {
            const active = pathname === l.href;
            return (
              <li key={l.href}>
                <Link
                  href={l.href}
                  aria-current={active ? 'page' : undefined}
                  className={active ? 'font-semibold text-white' : 'text-neutral-400 hover:text-white'}
                >
                  {l.label}
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="ml-auto gap-3 flex">
          <Link href="/register" className="rounded border border-neutral-600 bg-transparent px-3 py-1.5 text-sm font-semibold text-neutral-300 hover:text-white hover:bg-neutral-800">
            Register
          </Link>
          <Link href="/login" className="rounded bg-brand px-3 py-1.5 text-sm font-semibold hover:bg-brand-dark">
            Sign in
          </Link>
        </div>
      </nav>
    </header>
  );
}