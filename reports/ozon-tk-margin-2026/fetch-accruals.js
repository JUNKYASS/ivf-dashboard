const fs = require('fs');
const path = require('path');

const outDir = 'c:/Workingfiles/Code/ivf-dashboard/reports/ozon-tk-margin-2026';

function loadEnv(file) {
  const map = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line || line.trim().startsWith('#') || !line.includes('=')) continue;
    const i = line.indexOf('=');
    map[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return map;
}

const env = loadEnv('c:/Workingfiles/Code/ivf-dashboard/.env');

async function ozon(apiPath, body) {
  const res = await fetch('https://api-seller.ozon.ru' + apiPath, {
    method: 'POST',
    headers: {
      'Client-Id': env.TK_OZON_CLIENT_ID,
      'Api-Key': env.TK_OZON_API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(apiPath + ' ' + res.status + ' ' + JSON.stringify(json));
  return json;
}

async function fetchDay(date) {
  const items = [];
  let lastId = '';
  for (let i = 0; i < 80; i++) {
    const json = await ozon('/v1/finance/accrual/by-day', { date, last_id: lastId });
    const chunk = json.accruals || json.result?.accruals || [];
    items.push(...chunk);
    const next = json.last_id || json.result?.last_id || '';
    if (!next || chunk.length === 0) break;
    lastId = next;
  }
  return items;
}

function daysBetween(from, to) {
  const out = [];
  const d = new Date(from + 'T00:00:00Z');
  const end = new Date(to + 'T00:00:00Z');
  while (d <= end) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

async function main() {
  const days = daysBetween('2026-11-01', '2026-12-25');
  const all = [];
  for (const date of days) {
    const items = await fetchDay(date);
    all.push(...items);
    console.log(date, items.length);
  }
  fs.writeFileSync(path.join(outDir, 'accruals-nov-dec.json'), JSON.stringify(all));
  console.log('total', all.length);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
