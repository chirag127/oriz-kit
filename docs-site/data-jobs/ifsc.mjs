import { run } from './write.mjs';

const API = 'https://api.github.com/repos/razorpay/ifsc/releases/latest';
run('ifsc', new URL('../data/ifsc.json', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'), async () => {
  const rel = await (await fetch(API, { headers: { 'user-agent': 'oriz-data-job' } })).json();
  const asset = rel.assets?.find((a) => a.name === 'IFSC.json');
  if (!asset) throw new Error('IFSC.json asset not found');
  const r = await fetch(asset.browser_download_url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const map = await r.json(); // { BANKCODE: [IFSC, ...] }
  const items = Object.entries(map).map(([bank, codes]) => ({ bank, count: codes.length, ifsc: codes }));
  return {
    source_url: asset.browser_download_url,
    as_of: `${rel.tag_name} (${rel.published_at?.slice(0, 10)})`,
    items,
  };
});
