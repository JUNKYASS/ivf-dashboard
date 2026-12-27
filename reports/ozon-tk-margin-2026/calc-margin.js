const r2 = (n) => Math.round(n * 100) / 100;
const vatIn = (gross) => r2((gross * 22) / 122);

const COST = {
  'GT-220120-BZ-33': 4257,
  'GT-220140-BZ-33': 5511,
  'GT-220110-PP-33': 4653,
  'GT-150120-BZ-50': 4000,
  'GT-150140-BZ-50': 4750,
};

const periods = {
  nov: {
    income: 1882412,
    afterOzon: 821180.84,
    accountant: 20000,
    families: [
      ['GT-220120-BZ-33', 87, 963900],
      ['GT-220110-PP-33', 40, 448235],
      ['GT-150120-BZ-50', 33, 368901],
      ['GT-220140-BZ-33', 8, 101376],
    ],
  },
  dec: {
    income: 3686508,
    afterOzon: 1541395.6,
    accountant: 20000,
    families: [
      ['GT-220120-BZ-33', 144, 1656300],
      ['GT-220110-PP-33', 97, 1040983],
      ['GT-150120-BZ-50', 79, 826865],
      ['GT-220140-BZ-33', 3, 39600],
      ['TT-220120-M-BZ-6', 9, 28800],
      ['TT-220120-M-BZ-33', 1, 20000],
      ['LT-240105-MCFS-12', 5, 16750],
      ['TT-220120-M-BZ-8', 4, 15800],
      ['LT-240105-MCFS-8', 3, 8250],
      ['TT-220120-M-BZ-4', 3, 7350],
      ['LT-240105-MCFS-10', 2, 6110],
      ['LT-240105-MCFS-4', 3, 6000],
      ['LT-220105-MCFS-8', 2, 5500],
      ['za-bal', 1, 5500],
      ['LT-240105-MCFS-1', 8, 2400],
      ['LT-220105-MCFS-1', 1, 300],
    ],
  },
};

function cogsOf(families) {
  let cogs = 0;
  let knownIncome = 0;
  let unknownIncome = 0;
  let knownQty = 0;
  let unknownQty = 0;
  const missing = [];
  const lines = [];
  for (const [fam, qty, seller] of families) {
    const unit = COST[fam];
    if (unit == null) {
      missing.push({ fam, qty, seller });
      unknownIncome += seller;
      unknownQty += qty;
      continue;
    }
    const sum = r2(unit * qty);
    cogs += sum;
    knownIncome += seller;
    knownQty += qty;
    lines.push({
      fam,
      qty,
      seller,
      avg: r2(seller / qty),
      unit,
      cogs: sum,
      leftover: r2(seller - sum),
      leftoverPct: r2(((seller - sum) / seller) * 100),
    });
  }
  return {
    cogs: r2(cogs),
    knownIncome: r2(knownIncome),
    unknownIncome: r2(unknownIncome),
    knownQty,
    unknownQty,
    missing,
    lines,
  };
}

function taxVat0(income, afterOzon, cogs, accountant) {
  const profit = r2(afterOzon - cogs - accountant);
  const margin = profit / income;
  const usn15 = r2(Math.max(profit, 0) * 0.15);
  const minTax = r2(income * 0.01);
  const usn = Math.max(usn15, minTax);
  return {
    profitBeforeTax: profit,
    marginPct: r2(margin * 100),
    usn15,
    minTax,
    usnPaid: usn,
    minTaxApplies: usn15 < minTax,
    netAfterUsn: r2(profit - usn),
  };
}

function taxVat22(income, afterOzon, cogs, accountant) {
  const ozon = r2(income - afterOzon);
  const outVat = vatIn(income);
  const inCogs = vatIn(cogs);
  const inOzon = vatIn(ozon);
  const vatPay = r2(outVat - inCogs - inOzon);
  const incomeNet = r2(income - outVat);
  const cogsNet = r2(cogs - inCogs);
  const ozonNet = r2(ozon - inOzon);
  const usnBase = r2(incomeNet - cogsNet - ozonNet - accountant);
  const cashProfit = r2(afterOzon - cogs - accountant - vatPay);
  const usn15 = r2(Math.max(usnBase, 0) * 0.15);
  const minTax = r2(incomeNet * 0.01);
  const usn = Math.max(usn15, minTax);
  return {
    ozon,
    outVat,
    inCogs,
    inOzon,
    vatPay,
    incomeNet,
    usnBase,
    marginGrossPct: r2((cashProfit / income) * 100),
    marginNetPct: r2((usnBase / incomeNet) * 100),
    usn15,
    minTax,
    usnPaid: usn,
    minTaxApplies: usn15 < minTax,
    cashProfitBeforeUsn: cashProfit,
    netAfterVatUsn: r2(cashProfit - usn),
  };
}

function pack(income, afterOzon, cogs, accountant) {
  return {
    income,
    afterOzon,
    cogs,
    ozon: r2(income - afterOzon),
    contribBeforeCogsPct: r2((afterOzon / income) * 100),
    maxCogsFor667: r2(afterOzon - accountant - 0.0667 * income),
    vat0: taxVat0(income, afterOzon, cogs, accountant),
    vat0NoAcc: taxVat0(income, afterOzon, cogs, 0),
    vat22: taxVat22(income, afterOzon, cogs, accountant),
    vat22NoAcc: taxVat22(income, afterOzon, cogs, 0),
  };
}

const result = { COST, periods: {} };
for (const [name, p] of Object.entries(periods)) {
  const c = cogsOf(p.families);
  const gtShare = c.knownIncome / p.income;
  const afterKnown = r2(p.afterOzon * gtShare);
  const unknownCogsSameRatio = c.knownIncome
    ? r2(c.unknownIncome * (c.cogs / c.knownIncome))
    : 0;
  result.periods[name] = {
    ...c,
    fullIfUnknownCogs0: pack(p.income, p.afterOzon, c.cogs, p.accountant),
    fullIfUnknownSameRatio: pack(
      p.income,
      p.afterOzon,
      r2(c.cogs + unknownCogsSameRatio),
      p.accountant,
    ),
    knownOnly: pack(c.knownIncome, afterKnown, c.cogs, r2(p.accountant * gtShare)),
    unknownCogsSameRatio,
  };
}

const nov = result.periods.nov;
const dec = result.periods.dec;
const combIncome = periods.nov.income + periods.dec.income;
const combAfter = r2(periods.nov.afterOzon + periods.dec.afterOzon);
const combCogs0 = r2(nov.cogs + dec.cogs);
const combCogsRatio = r2(nov.cogs + dec.cogs + dec.unknownCogsSameRatio);
result.combinedUnknown0 = pack(combIncome, combAfter, combCogs0, 40000);
result.combinedSameRatio = pack(combIncome, combAfter, combCogsRatio, 40000);

const scale = 31 / 25;
const decFullIncome = r2(periods.dec.income * scale);
const decFullAfter = r2(periods.dec.afterOzon * scale);
const decFullCogs = r2((dec.cogs + dec.unknownCogsSameRatio) * scale);
result.decFullEst = pack(decFullIncome, decFullAfter, decFullCogs, 20000);

const twoMonthIncome = r2(periods.nov.income + decFullIncome);
const twoMonthAfter = r2(periods.nov.afterOzon + decFullAfter);
const twoMonthCogs = r2(nov.cogs + decFullCogs);
result.yearRunRate = {
  monthlyIncome: r2(twoMonthIncome / 2),
  annualIncome: r2(twoMonthIncome * 6),
  ...pack(twoMonthIncome * 6, twoMonthAfter * 6, twoMonthCogs * 6, 240000),
};

console.log(JSON.stringify(result, null, 2));
