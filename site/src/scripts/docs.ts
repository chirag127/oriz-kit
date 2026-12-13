interface Entry {
  t: string;
  s: string;
  h: string;
}

function initSearch() {
  const dlg = document.getElementById('search') as HTMLDialogElement | null;
  const q = document.getElementById('search-q') as HTMLInputElement | null;
  const out = document.getElementById('search-results');
  const raw = document.getElementById('search-index')?.textContent;
  if (!dlg || !q || !out || !raw) return;
  const index = JSON.parse(raw) as Entry[];
  let hits: Entry[] = index;
  const render = () => {
    const term = q.value.trim().toLowerCase();
    hits = term ? index.filter((e) => `${e.t} ${e.s}`.toLowerCase().includes(term)) : index;
    out.replaceChildren(
      ...(hits.length
        ? hits.map((e, i) => {
            const li = document.createElement('li');
            const a = document.createElement('a');
            a.href = e.h;
            a.className = 'block rounded-md px-3 py-2 hover:bg-accent focus:bg-accent focus:outline-none';
            if (i === 0) a.setAttribute('data-first', '');
            const t = document.createElement('span');
            t.className = 'block font-medium';
            t.textContent = e.t;
            const s = document.createElement('span');
            s.className = 'block text-sm text-foreground/70';
            s.textContent = e.s;
            a.append(t, s);
            li.append(a);
            return li;
          })
        : [
            Object.assign(document.createElement('li'), { className: 'px-3 py-2 text-sm', textContent: 'No results.' }),
          ]),
    );
  };
  const open = () => {
    q.value = '';
    render();
    dlg.showModal();
    q.focus();
  };
  for (const b of document.querySelectorAll('[data-search-open]')) b.addEventListener('click', open);
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      open();
    }
  });
  q.addEventListener('input', render);
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && hits[0]) location.href = hits[0].h;
  });
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) dlg.close();
  });
  out.addEventListener('click', () => dlg.close());
}

function initToc() {
  const links = [...document.querySelectorAll<HTMLAnchorElement>('[data-toc]')];
  if (!links.length || !('IntersectionObserver' in window)) return;
  const set = (id: string) =>
    links.forEach((l) => {
      const on = l.dataset.toc === id;
      l.classList.toggle('toc-active', on);
      if (on) l.setAttribute('aria-current', 'location');
      else l.removeAttribute('aria-current');
    });
  const io = new IntersectionObserver(
    (es) => {
      const v = es
        .filter((e) => e.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (v) set(v.target.id);
    },
    { rootMargin: '-80px 0px -65% 0px' },
  );
  links.forEach((l) => {
    const h = document.getElementById(l.dataset.toc ?? '');
    if (h) io.observe(h);
  });
}

function initAnchors() {
  document.querySelectorAll<HTMLElement>('[data-content] h2[id], [data-content] h3[id]').forEach((h) => {
    const a = document.createElement('a');
    a.href = `#${h.id}`;
    a.className = 'heading-anchor';
    a.setAttribute('aria-label', `Link to ${h.textContent ?? 'section'}`);
    a.textContent = '#';
    h.append(a);
  });
}

function addCopy(pre: HTMLElement) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'copy-btn';
  b.textContent = 'Copy';
  b.setAttribute('aria-label', 'Copy code');
  b.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(pre.querySelector('code')?.textContent ?? '');
      b.textContent = 'Copied';
    } catch {
      b.textContent = 'Copy failed';
    }
    setTimeout(() => {
      b.textContent = 'Copy';
    }, 1500);
  });
  pre.classList.add('relative');
  pre.append(b);
}

function initTabs() {
  document.querySelectorAll<HTMLElement>('[data-tabs]').forEach((root) => {
    const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role=tab]')];
    const select = (i: number) =>
      tabs.forEach((t, j) => {
        t.setAttribute('aria-selected', String(i === j));
        t.tabIndex = i === j ? 0 : -1;
        const p = document.getElementById(t.getAttribute('aria-controls') ?? '');
        if (p) p.hidden = i !== j;
      });
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(i));
      t.addEventListener('keydown', (e) => {
        const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!d) return;
        const n = (i + d + tabs.length) % tabs.length;
        select(n);
        tabs[n].focus();
      });
    });
  });
}

function toMarkdown(root: Element): string {
  const parts: string[] = [`# ${document.querySelector('article h1')?.textContent ?? ''}`, ''];
  root.querySelectorAll('h2, h3, p, li, pre, tr').forEach((el) => {
    const text =
      (el.tagName === 'PRE' ? el.querySelector('code')?.textContent : el.textContent)?.replace(/#$/, '').trim() ?? '';
    if (el.tagName === 'H2') parts.push(`## ${text}`);
    else if (el.tagName === 'H3') parts.push(`### ${text}`);
    else if (el.tagName === 'LI') parts.push(`- ${text}`);
    else if (el.tagName === 'PRE') parts.push('```', text, '```');
    else if (el.tagName === 'TR') parts.push(`| ${[...el.children].map((c) => c.textContent?.trim()).join(' | ')} |`);
    else if (!el.closest('li')) parts.push(text);
  });
  return parts.join('\n');
}

function initActions() {
  const btn = document.querySelector<HTMLButtonElement>('[data-copy-md]');
  const content = document.querySelector('[data-content]');
  btn?.addEventListener('click', async () => {
    if (!content) return;
    try {
      await navigator.clipboard.writeText(toMarkdown(content));
      btn.textContent = 'Copied';
    } catch {
      btn.textContent = 'Copy failed';
    }
    setTimeout(() => {
      btn.textContent = 'Copy page as Markdown';
    }, 1500);
  });
  const msg = document.querySelector('[data-vote-msg]');
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-vote]'))
    b.addEventListener('click', () => {
      try {
        localStorage.setItem(`docs-vote:${location.pathname}`, b.dataset.vote ?? '');
      } catch {
        /* storage blocked */
      }
      if (msg) msg.textContent = 'Thanks for the feedback.';
    });
}

function initDrawer() {
  const d = document.getElementById('docs-drawer') as HTMLDialogElement | null;
  if (!d) return;
  for (const b of document.querySelectorAll('[data-nav-open]')) b.addEventListener('click', () => d.showModal());
  d.querySelector('[data-nav-close]')?.addEventListener('click', () => d.close());
  d.addEventListener('click', (e) => {
    if (e.target === d) d.close();
  });
}

export function initDocs() {
  initDrawer();
  if (/Mac|iPhone|iPad/.test(navigator.platform))
    for (const k of document.querySelectorAll('[data-kbd]')) k.textContent = '⌘K';
  initAnchors();
  document.querySelectorAll<HTMLElement>('[data-content] pre').forEach(addCopy);
  initTabs();
  initToc();
  initSearch();
  initActions();
}
