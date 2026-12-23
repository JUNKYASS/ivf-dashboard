export function effectiveBuffer(itemBuffer: number | null | undefined, defaultBuffer: number): number {
  return itemBuffer ?? defaultBuffer;
}

/** На витрины уходит неотрицательный свободный остаток после резерва и запаса. */
export function publishedQty(onHand: number, reserved: number, buffer: number): number {
  return Math.max(onHand - reserved - buffer, 0);
}
