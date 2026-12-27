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

function family(offer) {
  if (!offer) return 'UNKNOWN';
  const m = String(offer).match(/^(2?[A-Z]+-\d+(?:-[A-Z]+)*-\d+)/i);
  if (m) return m[1].replace(/^2/, '');
  return String(offer);
}

function r2(n) {
  return Math.round(n * 100) / 100;
}

function empty() {
  return {
    sales: 0,
    returns: 0,
    seller: 0,
    saleAmount: 0,
    salePrice: 0,
    commission: 0,
    bonus: 0,
    delivery: 0,
    postingTotal: 0,
    acquiring: 0,
    otherItem: 0,
    reverseDelivery: 0,
    reverseOther: 0,
  };
}

const months = {};
const postingByUnit = new Map();

for (const a of accruals) {
  const month = String(a.date).slice(0, 7);
  months[month] ??= { families: {}, cabinet: empty(), penalties: 0, other: 0, total: 0 };
  const M = months[month];
  M.total += Number(a.total_amount?.amount || 0);

  if (a.accrued_category === 'POSTING') {
    for (const p of a.posting?.products || []) {
      const offer = skuToOffer.get(Number(p.sku));
      const fam = family(offer);
      M.families[fam] ??= empty();
      const F = M.families[fam];
      const comm = p.commission;
      const delivery = Number(p.delivery?.total_accrued?.amount || 0);
      const total = Number(a.total_amount?.amount || 0);
      if (comm?.seller_price) {
        const seller = Number(comm.seller_price.amount || 0);
        const qty = Number(p.quantity || 1);
        const sign = seller >= 0 ? 1 : -1;
        const bucketSeller = seller * qty;
        F.seller += bucketSeller;
        F.saleAmount += Number(comm.sale_amount?.amount || 0);
        F.salePrice += Number(comm.sale_price?.amount || 0);
        F.commission += Number(comm.commission?.amount || 0);
        F.bonus += Number(comm.bonus?.amount || 0);
        F.delivery += delivery;
        F.postingTotal += total;
        if (seller >= 0) F.sales += qty;
        else F.returns += qty;
        M.cabinet.seller += bucketSeller;
        M.cabinet.saleAmount += Number(comm.sale_amount?.amount || 0);
        M.cabinet.commission += Number(comm.commission?.amount || 0);
        M.cabinet.bonus += Number(comm.bonus?.amount || 0);
        M.cabinet.delivery += delivery;
        M.cabinet.postingTotal += total;
        if (seller >= 0) M.cabinet.sales += qty;
        else M.cabinet.returns += qty;
        postingByUnit.set(a.unit_number, { fam, month, seller, qty });
      } else {
        F.reverseDelivery += delivery;
        F.reverseOther += total;
        M.cabinet.reverseDelivery += delivery;
        M.cabinet.reverseOther += total;
      }
    }
  } else if (a.accrued_category === 'ITEM') {
    for (const feeSku of a.item_fees?.fees || []) {
      const offer = skuToOffer.get(Number(feeSku.sku));
      const fam = family(offer);
      M.families[fam] ??= empty();
      for (const fee of feeSku.fees || []) {
        const amt = Number(fee.accrued?.amount || 0);
        if (fee.type_id === 1) {
          M.families[fam].acquiring += amt;
          M.cabinet.acquiring += amt;
        } else {
          M.families[fam].otherItem += amt;
          M.cabinet.otherItem += amt;
        }
      }
    }
  } else if (a.accrued_category === 'NON_ITEM') {
    const amt = Number(a.non_item_fee?.accrued?.amount || 0);
    const hit = postingByUnit.get(a.unit_number);
    if (hit) {
      M.families[hit.fam] ??= empty();
      M.families[hit.fam].otherItem += amt;
    }
    M.penalties += amt;
  } else {
    M.other += Number(a.total_amount?.amount || 0);
  }
}

function pack(F) {
  const netQty = F.sales - F.returns;
  const cash =
    F.postingTotal + F.acquiring + F.otherItem + F.reverseDelivery + F.reverseOther;
  return {
    sales: F.sales,
    returns: F.returns,
    netQty,
    seller: r2(F.seller),
    saleAmount: r2(F.saleAmount),
    salePrice: r2(F.salePrice),
    commission: r2(F.commission),
    bonus: r2(F.bonus),
    delivery: r2(F.delivery),
    postingTotal: r2(F.postingTotal),
    acquiring: r2(F.acquiring),
    otherItem: r2(F.otherItem),
    reverseDelivery: r2(F.reverseDelivery),
    reverseOther: r2(F.reverseOther),
    cash: r2(cash),
    avgSeller: F.sales ? r2(F.seller / Math.max(F.sales, 1)) : 0,
    keepPct: F.seller ? r2((cash / F.seller) * 100) : 0,
    commPctOfSeller: F.seller ? r2((Math.abs(F.commission) / Math.abs(F.seller)) * 100) : 0,
    saleAmtPct: F.seller ? r2((F.saleAmount / F.seller) * 100) : 0,
    avgDelivery: F.sales ? r2(Math.abs(F.delivery) / F.sales) : 0,
    avgAcq: F.sales ? r2(Math.abs(F.acquiring) / F.sales) : 0,
  };
}

const out = {};
for (const [month, M] of Object.entries(months)) {
  const families = {};
  for (const [fam, F] of Object.entries(M.families)) {
    if (!fam.startsWith('GT-')) continue;
    families[fam] = pack(F);
  }
  out[month] = {
    total: r2(M.total),
    penalties: r2(M.penalties),
    cabinet: pack(M.cabinet),
    families,
  };
}

console.log(JSON.stringify(out, null, 2));
fs.writeFileSync(
  'c:/Workingfiles/Code/ivf-dashboard/reports/ozon-tk-margin-2026/gt-fees.json',
  JSON.stringify(out, null, 2),
);
