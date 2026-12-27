const fs = require('fs');

const accruals = JSON.parse(
  fs.readFileSync(
    'c:/Workingfiles/Code/ivf-dashboard/reports/ozon-tk-margin-2026/accruals-nov-dec.json',
    'utf8',
  ),
);

function loadPostings(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

const skuToOffer = new Map();
for (const file of [
  'c:/Workingfiles/Code/ivf-dashboard/reports/ozon-tk-margin-2026/fbs-nov.json',
  'c:/Workingfiles/Code/ivf-dashboard/reports/ozon-tk-margin-2026/fbo-nov.json',
  'c:/Workingfiles/Code/ivf-dashboard/reports/ozon-tk-margin-2026/fbs-dec.json',
  'c:/Workingfiles/Code/ivf-dashboard/reports/ozon-tk-margin-2026/fbo-dec.json',
]) {
  for (const p of loadPostings(file)) {
    for (const prod of p.products || []) {
      if (prod.sku && prod.offer_id) skuToOffer.set(Number(prod.sku), prod.offer_id);
    }
  }
}

function family(offer) {
  if (!offer) return 'UNKNOWN';
  const m = String(offer).match(/^2([A-Z0-9]+)-([0-9A-Z-]+)/i);
  const parts = String(offer).split('-');
  if (parts.length >= 4) return parts.slice(0, 4).join('-').replace(/^2/, '');
  return offer;
}

function monthOf(date) {
  return String(date).slice(0, 7);
}

function emptyMonth() {
  return {
    seller: 0,
    saleAmount: 0,
    saleCommission: 0,
    commissionField: 0,
    delivery: 0,
    acquiring: 0,
    penalties: 0,
    other: 0,
    total: 0,
    saleQty: 0,
    postingSales: 0,
    families: {},
    unknownSku: {},
  };
}

const months = {};
const returnsHint = [];

for (const a of accruals) {
  const m = monthOf(a.date);
  months[m] ??= emptyMonth();
  const bucket = months[m];
  const total = Number(a.total_amount?.amount || 0);
  bucket.total += total;

  if (a.accrued_category === 'POSTING') {
    for (const p of a.posting?.products || []) {
      const qty = Number(p.quantity || 0);
      const comm = p.commission;
      const delivery = Number(p.delivery?.total_accrued?.amount || 0);
      bucket.delivery += delivery;
      if (comm && comm.seller_price) {
        const seller = Number(comm.seller_price.amount || 0) * (qty || 1);
        const saleAmount = Number(comm.sale_amount?.amount || 0);
        const saleComm = Number(comm.sale_commission?.amount || 0);
        const commAmt = Number(comm.commission?.amount || 0);
        bucket.seller += seller;
        bucket.saleAmount += saleAmount;
        bucket.saleCommission += saleComm;
        bucket.commissionField += commAmt;
        bucket.saleQty += qty || 1;
        bucket.postingSales += 1;
        const sku = Number(p.sku);
        const offer = skuToOffer.get(sku);
        const fam = family(offer);
        bucket.families[fam] ??= { qty: 0, seller: 0, offer };
        bucket.families[fam].qty += qty || 1;
        bucket.families[fam].seller += seller;
        if (!offer) {
          bucket.unknownSku[sku] = (bucket.unknownSku[sku] || 0) + (qty || 1);
        }
        if (seller < 0) returnsHint.push({ date: a.date, unit: a.unit_number, seller });
      }
    }
  } else if (a.accrued_category === 'ITEM') {
    for (const feeSku of a.item_fees?.fees || []) {
      for (const fee of feeSku.fees || []) {
        const amt = Number(fee.accrued?.amount || 0);
        if (fee.type_id === 1) bucket.acquiring += amt;
        else bucket.other += amt;
      }
    }
  } else if (a.accrued_category === 'NON_ITEM') {
    const amt = Number(a.non_item_fee?.accrued?.amount || 0);
    const type = a.non_item_fee?.type_id;
    if (type === 139 || type === 94) bucket.penalties += amt;
    else bucket.other += amt;
  } else {
    bucket.other += total;
  }
}

function roundMonth(b) {
  const families = Object.entries(b.families)
    .map(([fam, v]) => ({
      fam,
      qty: v.qty,
      seller: +v.seller.toFixed(2),
      avg: +(v.seller / v.qty).toFixed(2),
    }))
    .sort((a, c) => c.seller - a.seller);
  return {
    seller: +b.seller.toFixed(2),
    saleAmount: +b.saleAmount.toFixed(2),
    saleCommission: +b.saleCommission.toFixed(2),
    commissionField: +b.commissionField.toFixed(2),
    delivery: +b.delivery.toFixed(2),
    acquiring: +b.acquiring.toFixed(2),
    penalties: +b.penalties.toFixed(2),
    other: +b.other.toFixed(2),
    total: +b.total.toFixed(2),
    saleQty: b.saleQty,
    postingSales: b.postingSales,
    families,
    unknownSku: b.unknownSku,
  };
}

const out = {};
for (const [m, b] of Object.entries(months)) out[m] = roundMonth(b);
console.log(JSON.stringify({ months: out, skuMapped: skuToOffer.size, returnsHint }, null, 2));
fs.writeFileSync(
  'c:/Workingfiles/Code/ivf-dashboard/reports/ozon-tk-margin-2026/accrual-summary.json',
  JSON.stringify({ months: out, skuMapped: skuToOffer.size }, null, 2),
);
