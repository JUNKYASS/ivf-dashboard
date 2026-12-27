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
const headers = {
  'Client-Id': env.TK_OZON_CLIENT_ID,
  'Api-Key': env.TK_OZON_API_KEY,
  'Content-Type': 'application/json',
};

async function ozon(apiPath, body) {
  const res = await fetch('https://api-seller.ozon.ru' + apiPath, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(apiPath + ' ' + res.status + ' ' + JSON.stringify(json));
  }
  return json;
}

async function listFbs(since, to) {
  const postings = [];
  let cursor = '';
  for (let page = 0; page < 300; page++) {
    const json = await ozon('/v4/posting/fbs/list', {
      sort_dir: 'asc',
      filter: { since, to },
      limit: 100,
      cursor,
      with: { financial_data: true, analytics_data: true },
    });
    const chunk = json.postings || json.result?.postings || [];
    postings.push(...chunk);
    const next = json.cursor || json.result?.cursor || '';
    const hasNext = json.has_next ?? json.result?.has_next ?? Boolean(next);
    if (!hasNext || !next || chunk.length === 0) break;
    cursor = next;
  }
  return postings;
}

async function listFbo(since, to) {
  const postings = [];
  let cursor = '';
  for (let page = 0; page < 300; page++) {
    const json = await ozon('/v3/posting/fbo/list', {
      dir: 'ASC',
      filter: { since, to },
      limit: 100,
      cursor,
      with: { financial_data: true, analytics_data: true },
    });
    const chunk = json.postings || json.result?.postings || json.result || [];
    const arr = Array.isArray(chunk) ? chunk : [];
    postings.push(...arr);
    const next = json.cursor || json.result?.cursor || '';
    const hasNext = json.has_next ?? json.result?.has_next ?? Boolean(next);
    if (!hasNext || !next || arr.length === 0) break;
    cursor = next;
  }
  return postings;
}

function summarize(postings, label) {
  const byStatus = {};
  let seller = 0;
  let customer = 0;
  let commission = 0;
  let payout = 0;
  let qty = 0;
  const delivered = [];
  for (const p of postings) {
    byStatus[p.status] = (byStatus[p.status] || 0) + 1;
    const products = p.products || [];
    const fin = p.financial_data?.products || [];
    for (let i = 0; i < products.length; i++) {
      const prod = products[i];
      const f = fin[i] || {};
      const q = Number(prod.quantity || f.quantity || 0);
      const sp = Number(
        prod.price?.amount ?? prod.price ?? f.price ?? prod.seller_price?.amount ?? 0,
      );
      const cp = Number(prod.customer_price?.amount ?? 0);
      const comm = Number(f.commission_amount ?? f.posting_commission?.amount ?? 0);
      const pay = Number(f.payout ?? f.posting_commission?.payout ?? 0);
      if (p.status === 'delivered') {
        seller += sp * q;
        customer += cp * q;
        commission += comm;
        payout += pay;
        qty += q;
        delivered.push({
          posting: p.posting_number,
          status: p.status,
          offer: prod.offer_id,
          qty: q,
          seller: sp,
          customer: cp,
          commission: comm,
          payout: pay,
        });
      }
    }
  }
  return {
    label,
    totalPostings: postings.length,
    byStatus,
    deliveredQty: qty,
    deliveredSeller: +seller.toFixed(2),
    deliveredCustomer: +customer.toFixed(2),
    deliveredCommission: +commission.toFixed(2),
    deliveredPayout: +payout.toFixed(2),
    delivered,
  };
}

async function main() {
  const periods = [
    ['nov', '2026-11-01T00:00:00.000Z', '2026-11-30T23:59:59.000Z'],
    ['dec', '2026-12-01T00:00:00.000Z', '2026-12-25T23:59:59.000Z'],
  ];
  for (const [name, since, to] of periods) {
    const fbs = await listFbs(since, to);
    const fbo = await listFbo(since, to);
    fs.writeFileSync(path.join(outDir, `fbs-${name}.json`), JSON.stringify(fbs));
    fs.writeFileSync(path.join(outDir, `fbo-${name}.json`), JSON.stringify(fbo));
    const sFbs = summarize(fbs, 'fbs-' + name);
    const sFbo = summarize(fbo, 'fbo-' + name);
    console.log(
      JSON.stringify(
        {
          fbs: { ...sFbs, delivered: undefined, deliveredCount: sFbs.delivered.length },
          fbo: { ...sFbo, delivered: undefined, deliveredCount: sFbo.delivered.length },
        },
        null,
        2,
      ),
    );
    fs.writeFileSync(
      path.join(outDir, `delivered-${name}.json`),
      JSON.stringify([...sFbs.delivered, ...sFbo.delivered], null, 2),
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
