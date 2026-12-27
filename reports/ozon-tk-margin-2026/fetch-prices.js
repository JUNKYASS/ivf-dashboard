const fs = require('fs');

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
const products = JSON.parse(
  fs.readFileSync(
    'c:/Workingfiles/Code/ivf-dashboard/reports/ozon-tk-margin-2026/products.json',
    'utf8',
  ),
);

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

function family(offer) {
  const m = String(offer).match(/^(2?[A-Z]+-\d+(?:-[A-Z]+)*-\d+)/i);
  return m ? m[1].replace(/^2/, '') : String(offer);
}

async function main() {
  const items = [];
  let cursor = '';
  for (let i = 0; i < 20; i++) {
    const json = await ozon('/v5/product/info/prices', {
      cursor,
      filter: { visibility: 'ALL' },
      limit: 1000,
    });
    items.push(...(json.items || []));
    cursor = json.cursor || '';
    if (!cursor || !(json.items || []).length) break;
  }

  const gt = items
    .filter((x) => String(x.offer_id || '').includes('GT-'))
    .map((x) => ({
      offer_id: x.offer_id,
      fam: family(x.offer_id),
      price: Number(x.price?.price || 0),
      old_price: Number(x.price?.old_price || 0),
      min_price: Number(x.price?.min_price || 0),
      vat: x.price?.vat,
      fbs: x.commissions?.sales_percent_fbs,
      fbo: x.commissions?.sales_percent_fbo,
      fbs_deliv: x.commissions?.fbs_deliv_to_customer_amount,
      fbo_deliv: x.commissions?.fbo_deliv_to_customer_amount,
      fbs_return: x.commissions?.fbs_return_flow_amount,
      fbo_return: x.commissions?.fbo_return_flow_amount,
    }));

  const byFam = {};
  for (const row of gt) {
    byFam[row.fam] ??= {
      n: 0,
      prices: [],
      fbs: [],
      fbo: [],
      fbs_deliv: [],
      vat: new Set(),
    };
    const b = byFam[row.fam];
    b.n += 1;
    b.prices.push(row.price);
    if (row.fbs != null) b.fbs.push(Number(row.fbs));
    if (row.fbo != null) b.fbo.push(Number(row.fbo));
    if (row.fbs_deliv != null) b.fbs_deliv.push(Number(row.fbs_deliv));
    b.vat.add(String(row.vat));
  }

  const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
  const summary = {};
  for (const [fam, b] of Object.entries(byFam)) {
    const prices = [...b.prices].sort((a, c) => a - c);
    summary[fam] = {
      n: b.n,
      min: prices[0],
      p50: prices[Math.floor(prices.length / 2)],
      max: prices[prices.length - 1],
      avg: Math.round(avg(prices) * 100) / 100,
      fbs: avg(b.fbs),
      fbo: avg(b.fbo),
      fbs_deliv: avg(b.fbs_deliv),
      vat: [...b.vat],
    };
  }

  fs.writeFileSync(
    'c:/Workingfiles/Code/ivf-dashboard/reports/ozon-tk-margin-2026/gt-prices.json',
    JSON.stringify({ totalItems: items.length, gtCount: gt.length, summary, gt }, null, 2),
  );
  console.log(JSON.stringify({ totalItems: items.length, gtCount: gt.length, summary }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
