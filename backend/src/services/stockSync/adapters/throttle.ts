export function createThrottle(minIntervalMs: number): () => Promise<void> {
  let lastAt = 0;
  return async () => {
    const wait = minIntervalMs - (Date.now() - lastAt);
    if (wait > 0) {
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
    lastAt = Date.now();
  };
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
