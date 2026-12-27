const fs = require('fs');

const accruals = JSON.parse(
  fs.readFileSync(
    'c:/Workingfiles/Code/ivf-dashboard/reports/ozon-tk-margin-2026/accruals-nov-dec.json',
    'utf8',
  ),
);
const products = JSON.parse(
  fs.readFileSync(
    'c:/Workingfiles/Code/ivf-dashboard/reports/ozon-tk-margin-2026/products.json',
    'utf8',
  ),
);
const skuToOffer = new Map(products.filter((p) => p.sku).map((p) => [Number(p.sku), p.offer_id]));
const vatSet = [...new Set(products.map((p) => String(p.vat)))];

function family(offer) {
  if (!offer) return 'UNKNOWN';
  const s = String(offer);
  const m = s.match(/^(2?[A-Z]+-\d+(?:-[A-Z]+)*-\d+)/i);
  if (m) return m[1].replace(/^2/, '');
  return s;
}

function metersOf(fam) {
  const parts = String(fam).split('-');
  const n = Number(parts[parts.length - 1]);
  return Number.isFinite(n) ? n : null;
}

const months = {};
for (const a of accruals) {
  if (a.accrued_category !== 'POSTING') continue;
  const m = String(a.date).slice(0, 7);
  months[m] ??= { families: {}, salesQty: 0, returnQty: 0, salesSeller: 0, returnSeller: 0 };
  for (const p of a.posting?.products || []) {
    const comm = p.commission;
    if (!comm?.seller_price) continue;
    const qty = Number(p.quantity || 1);
    const seller = Number(comm.seller_price.amount || 0);
    const offer = skuToOffer.get(Number(p.sku));
    const fam = family(offer);
    months[m].families[fam] ??= {
      offerSample: offer,
      salesQty: 0,
      returnQty: 0,
      salesSeller: 0,
      returnSeller: 0,
      meters: metersOf(fam),
    };
    const f = months[m].families[fam];
    if (seller >= 0) {
      f.salesQty += qty;
      f.salesSeller += seller * qty;
      months[m].salesQty += qty;
      months[m].salesSeller += seller * qty;
    } else {
      f.returnQty += qty;
      f.returnSeller += seller * qty;
      months[m].returnQty += qty;
      months[m].returnSeller += seller * qty;
    }
  }
}

function r2(n) {
  return Math.round(n * 100) / 100;
}

const out = { vatSet, months: {} };
for (const [m, b] of Object.entries(months)) {
  const families = Object.entries(b.families)
    .map(([fam, v]) => ({
      fam,
      meters: v.meters,
      netQty: v.salesQty - v.returnQty,
      salesQty: v.salesQty,
      returnQty: v.returnQty,
      netSeller: r2(v.salesSeller + v.returnSeller),
      avg: r2((v.salesSeller + v.returnSeller) / Math.max(1, v.salesQty - v.returnQty)),
    }))
    .sort((a, c) => c.netSeller - a.netSeller);
  out.months[m] = {
    salesQty: b.salesQty,
    returnQty: b.returnQty,
    netQty: b.salesQty - b.returnQty,
    netSeller: r2(b.salesSeller + b.returnSeller),
    families,
  };
}
console.log(JSON.stringify(out, null, 2));
fs.writeFileSync(
  'c:/Workingfiles/Code/ivf-dashboard/reports/ozon-tk-margin-2026/net-qty.json',
  JSON.stringify(out, null, 2),
);
