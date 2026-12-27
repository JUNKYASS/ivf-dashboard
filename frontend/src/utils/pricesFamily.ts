const FAMILY_PATTERNS = [
  /^(?:2)?(GT-\d+-[A-Z]+-\d+)/i,
  /^(?:2)?(TT-\d+-M-BZ-\d+)/i,
  /^(?:2)?(LT-\d+-MCFS-\d+)/i,
] as const;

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
