import { run } from './write.mjs';

const URL_ = 'https://www.amfiindia.com/spages/NAVAll.txt';
run('amfi-nav', new URL('../data/amfi-nav.json', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'), async () => {
  const r = await fetch(URL_);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const items = [];
  let latest = '';
  for (const line of (await r.text()).split(/\r?\n/)) {
    const p = line.split(';');
    if (p.length < 6 || !/^\d+$/.test(p[0])) continue;
    const nav = Number(p[4]);
    if (!Number.isFinite(nav)) continue;
    const d = new Date(`${p[5]} UTC`);
    const date = Number.isNaN(d.getTime()) ? p[5] : d.toISOString().slice(0, 10);
    if (date > latest) latest = date;
    items.push({ code: p[0], isin_growth: p[1] || null, isin_reinvest: p[2] || null, name: p[3], nav, date });
  }
  return { source_url: URL_, as_of: latest, items };
});
