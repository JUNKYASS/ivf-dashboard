const FAMILY_PATTERNS = [
  /^(?:2)?(GT-\d+-[A-Z]+-\d+)/i,
  /^(?:2)?(TT-\d+-M-BZ-\d+)/i,
  /^(?:2)?(LT-\d+-MCFS-\d+)/i,
] as const;

/** Ключ семейства без префикса кабинета: `GT-220120-BZ-33`. */
export function parseFamilyKey(offerId: string | null | undefined): string | null {
  if (!offerId) return null;
  const raw = String(offerId).trim();
  if (!raw) return null;
  for (const pattern of FAMILY_PATTERNS) {
    const match = raw.match(pattern);
    if (match?.[1]) return match[1].toUpperCase();
  }
  return null;
}

export function displayFamilyKey(familyKey: string, articlePrefix: string): string {
  return `${articlePrefix}${familyKey}`;
}

export const TK_OZON_SEED_FAMILIES = [
  'GT-220120-BZ-33',
  'GT-220140-BZ-33',
  'GT-220110-PP-33',
  'GT-150120-BZ-50',
  'TT-220120-M-BZ-4',
  'TT-220120-M-BZ-6',
  'TT-220120-M-BZ-8',
  'TT-220120-M-BZ-33',
  'LT-240105-MCFS-1',
  'LT-240105-MCFS-4',
  'LT-240105-MCFS-8',
  'LT-240105-MCFS-10',
  'LT-240105-MCFS-12',
  'LT-220105-MCFS-1',
  'LT-220105-MCFS-4',
  'LT-220105-MCFS-8',
  'LT-220105-MCFS-10',
  'LT-220105-MCFS-12',
] as const;

export const TK_GT_COSTS: Record<string, number> = {
  'GT-220120-BZ-33': 4257,
  'GT-220140-BZ-33': 5511,
  'GT-220110-PP-33': 4653,
  'GT-150120-BZ-50': 4000,
};

export const TK_OZON_TAX_SEED = {
  usnRate: 0.15,
  vatRate: 0.22,
  minTaxRate: 0.01,
  targetMargin: 0.07,
} as const;
