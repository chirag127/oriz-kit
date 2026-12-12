import type { ReactNode } from 'react';
export type NavItem = { href: string; label: string };
export function Header({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <header className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-border bg-background px-4">
      <a href="/" className="font-semibold">
        {title}
      </a>
      {right}
    </header>
  );
}
export function Sidebar({ items }: { items: NavItem[] }) {
  return (
    <nav aria-label="Sections" className="hidden w-56 shrink-0 border-r border-border p-3 md:block">
      <ul className="space-y-1">
        {items.map((i) => (
          <li key={i.href}>
            <a className="block rounded-md px-3 py-2 text-sm hover:bg-muted" href={i.href}>
              {i.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
export function Footer() {
  return (
    <footer className="border-t border-border px-4 py-6 text-sm text-muted-foreground">
      © {new Date().getFullYear()} oriz.in ·{' '}
      <a className="underline" href="/privacy/">
        Privacy
      </a>{' '}
      ·{' '}
      <a className="underline" href="/terms/">
        Terms
      </a>
    </footer>
  );
}
