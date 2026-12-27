const fs = require('fs');

const fees = JSON.parse(
  fs.readFileSync(
    'c:/Workingfiles/Code/ivf-dashboard/reports/ozon-tk-margin-2026/gt-fees.json',
    'utf8',
  ),
);
const prices = JSON.parse(
  fs.readFileSync(
    'c:/Workingfiles/Code/ivf-dashboard/reports/ozon-tk-margin-2026/gt-prices.json',
    'utf8',
  ),
);

const COST = {
  'GT-220120-BZ-33': 4257,
  'GT-220140-BZ-33': 5511,
  'GT-220110-PP-33': 4653,
  'GT-150120-BZ-50': 4000,
  'GT-150140-BZ-50': 4750,
};

const r2 = (n) => Math.round(n * 100) / 100;
const ceil10 = (n) => Math.ceil(n / 10) * 10;
const vatIn = (g) => (g * 22) / 122;

function add(a, b) {
  const o = { ...a };
  for (const [k, v] of Object.entries(b)) {
    if (typeof v === 'number') o[k] = (o[k] || 0) + v;
  }
  return o;
}

const empty = {
  sales: 0,
  returns: 0,
  netQty: 0,
  seller: 0,
  commission: 0,
  delivery: 0,
  acquiring: 0,
  otherItem: 0,
  reverseDelivery: 0,
  cash: 0,
};

const combined = {};
for (const month of Object.values(fees)) {
  for (const [fam, F] of Object.entries(month.families)) {
    combined[fam] = add(combined[fam] || { ...empty }, F);
  }
}

const cabSales = Object.values(combined).reduce((s, F) => s + F.sales, 0);
const cabSeller = Object.values(combined).reduce((s, F) => s + F.seller, 0);
const cabPenalties = Math.abs(fees['2026-11'].penalties) + Math.abs(fees['2026-12'].penalties);
const penaltyPerSale = cabPenalties / cabSales;
const accountantPerSale = 20000 / (cabSales / 1.8); // ~1.8 months Nov+25d Dec

function feeModel(F) {
  const sales = F.sales || 1;
  const commRate = Math.abs(F.commission) / Math.abs(F.seller);
  const acqRate = Math.abs(F.acquiring) / Math.abs(F.seller);
  const deliv = Math.abs(F.delivery) / sales;
  const reverse = Math.abs(F.reverseDelivery) / sales;
  const other = Math.abs(F.otherItem) / sales;
  return {
    commRate,
    acqRate,
    varRate: commRate + acqRate,
    deliv,
    reverse,
    other,
    penalty: penaltyPerSale,
    fixed: deliv + reverse + other + penaltyPerSale,
    keep: F.cash / F.seller,
    avgSeller: F.seller / sales,
  };
}

function targetPrice({ cost, varRate, fixed, accountant, margin }) {
  // VAT 22%: net margin threshold. Accountant assumed without VAT.
  // P * (1 - margin - varRate) >= cost + fixed + accountant * 1.22
  const denom = 1 - margin - varRate;
  return (cost + fixed + accountant * 1.22) / denom;
}

function unitAt(P, cost, m, accountant) {
  const ozon = P * m.varRate + m.fixed;
  const after = P - ozon;
  const vatPay = vatIn(P) - vatIn(cost) - vatIn(ozon);
  const incomeNet = P - vatIn(P);
  const profitNet = incomeNet - (cost - vatIn(cost)) - (ozon - vatIn(ozon)) - accountant;
  const cashBeforeUsn = after - cost - vatPay - accountant;
  const usn15 = Math.max(profitNet, 0) * 0.15;
  const minTax = incomeNet * 0.01;
  const usn = Math.max(usn15, minTax);
  return {
    P: r2(P),
    ozon: r2(ozon),
    after: r2(after),
    vatPay: r2(vatPay),
    profitNet: r2(profitNet),
    marginNetPct: r2((profitNet / incomeNet) * 100),
    usn15: r2(usn15),
    minTax: r2(minTax),
    usnPaid: r2(usn),
    minTaxApplies: usn15 < minTax,
    net: r2(cashBeforeUsn - usn),
    cashBeforeUsn: r2(cashBeforeUsn),
  };
}

const out = {
  penaltyPerSale: r2(penaltyPerSale),
  accountantPerSale: r2(accountantPerSale),
  cabSales,
  families: {},
};

for (const fam of Object.keys(COST)) {
  const F = combined[fam];
  const list = prices.summary[fam]?.avg || null;
  const model = F
    ? feeModel(F)
    : feeModel(combined['GT-150120-BZ-50']);
  // API commission is 50%; use max(hist, 50%) for conservative var rate plus actual acquiring
  const apiComm = 0.5;
  const acqRate = F ? Math.abs(F.acquiring) / Math.abs(F.seller) : 0.011;
  const used = {
    ...model,
    commRate: apiComm,
    acqRate,
    varRate: apiComm + acqRate,
  };
  const sold = F ? F.seller / F.sales : null;
  const p667 = targetPrice({
    cost: COST[fam],
    varRate: used.varRate,
    fixed: used.fixed,
    accountant: accountantPerSale,
    margin: 1 / 15,
  });
  const p10 = targetPrice({
    cost: COST[fam],
    varRate: used.varRate,
    fixed: used.fixed,
    accountant: accountantPerSale,
    margin: 0.1,
  });
  const p667noAcc = targetPrice({
    cost: COST[fam],
    varRate: used.varRate,
    fixed: used.fixed,
    accountant: 0,
    margin: 1 / 15,
  });
  const currentP = sold || list;
  out.families[fam] = {
    cost: COST[fam],
    list,
    soldAvg: sold ? r2(sold) : null,
    sales: F?.sales || 0,
    hist: F
      ? {
          commRate: r2(model.commRate * 100),
          acqRate: r2(model.acqRate * 100),
          deliv: r2(model.deliv),
          reverse: r2(model.reverse),
          other: r2(model.other),
          keepPct: r2(model.keep * 100),
          varRateHist: r2(model.varRate * 100),
        }
      : { note: 'нет продаж, логистика как у GT-150120-BZ-50' },
    used: {
      varRate: r2(used.varRate * 100),
      fixed: r2(used.fixed),
      deliv: r2(used.deliv),
    },
    current: currentP ? unitAt(currentP, COST[fam], used, accountantPerSale) : null,
    atList: list ? unitAt(list, COST[fam], used, accountantPerSale) : null,
    target667: r2(p667),
    target667ceil: ceil10(p667),
    target667noAcc: ceil10(p667noAcc),
    target10: ceil10(p10),
    atTarget667: unitAt(ceil10(p667), COST[fam], used, accountantPerSale),
    atTarget10: unitAt(ceil10(p10), COST[fam], used, accountantPerSale),
    listIfDiscount: sold && list ? ceil10(ceil10(p667) / (sold / list)) : null,
  };
}

console.log(JSON.stringify(out, null, 2));
fs.writeFileSync(
  'c:/Workingfiles/Code/ivf-dashboard/reports/ozon-tk-margin-2026/gt-target-price.json',
  JSON.stringify(out, null, 2),
);
