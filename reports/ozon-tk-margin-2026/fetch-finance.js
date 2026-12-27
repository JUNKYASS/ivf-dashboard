const fs = require('fs');
const path = require('path');

const outDir = 'c:/Workingfiles/Code/ivf-dashboard/reports/ozon-tk-margin-2026';
fs.mkdirSync(outDir, { recursive: true });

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
const clientId = env.TK_OZON_CLIENT_ID;
const apiKey = env.TK_OZON_API_KEY;
if (!clientId || !apiKey) {
  throw new Error('TK Ozon credentials missing');
}

async function ozon(apiPath, body) {
  const res = await fetch('https://api-seller.ozon.ru' + apiPath, {
    method: 'POST',
    headers: {
      'Client-Id': clientId,
      'Api-Key': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body ?? {}),
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
}

function save(name, data) {
  fs.writeFileSync(path.join(outDir, name), JSON.stringify(data, null, 2), 'utf8');
}

async function main() {
  const periods = [
    ['2026-09-01', '2026-09-30'],
    ['2026-10-01', '2026-10-30'],
    ['2026-10-01', '2026-10-31'],
    ['2026-11-01', '2026-11-30'],
    ['2026-12-01', '2026-12-25'],
    ['2026-12-01', '2026-12-30'],
  ];

  for (const [from, to] of periods) {
    const bal = await ozon('/v1/finance/balance', { date_from: from, date_to: to });
    save(`balance-${from}_${to}.json`, bal);
    const sales = bal.json?.cashflows?.sales?.amount?.value;
    const accrued = bal.json?.total?.accrued?.value;
    console.log('balance', from, to, 'status', bal.status, 'sales', sales, 'accrued', accrued);
  }

  for (const [from, to] of [
    ['2026-09-01', '2026-09-30'],
    ['2026-10-01', '2026-10-31'],
    ['2026-11-01', '2026-11-30'],
    ['2026-12-01', '2026-12-25'],
  ]) {
    const list = await ozon('/v1/report/finance/realization/list', { from, to });
    save(`realization-list-${from}_${to}.json`, list);
    console.log('realization-list', from, to, 'status', list.status, JSON.stringify(list.json));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
