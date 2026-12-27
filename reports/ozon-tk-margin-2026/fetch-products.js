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

async function main() {
  const items = [];
  let lastId = '';
  for (let i = 0; i < 50; i++) {
    const json = await ozon('/v3/product/list', {
      filter: { visibility: 'ALL' },
      last_id: lastId,
      limit: 100,
    });
    const chunk = json.result?.items || [];
    items.push(...chunk);
    lastId = json.result?.last_id || '';
    if (!lastId || chunk.length === 0) break;
  }
  const infos = [];
  for (let i = 0; i < items.length; i += 100) {
    const slice = items.slice(i, i + 100);
    const json = await ozon('/v3/product/info/list', {
      product_id: slice.map((x) => String(x.product_id)),
    });
    infos.push(...(json.items || json.result?.items || []));
  }
  const map = infos.map((x) => ({
    product_id: x.id || x.product_id,
    offer_id: x.offer_id,
    sku: x.sku || x.sources?.[0]?.sku,
    name: x.name,
    vat: x.vat,
  }));
  fs.writeFileSync(
    'c:/Workingfiles/Code/ivf-dashboard/reports/ozon-tk-margin-2026/products.json',
    JSON.stringify(map, null, 2),
  );
  console.log('products', items.length, 'infos', infos.length, 'mapped', map.filter((x) => x.sku).length);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
