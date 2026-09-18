/** Preview-only travel, in source pixels. Exported sprite cells never move. */
export function jumpHeight(key: string, progress: number): number {
  const t = Math.max(0, Math.min(1, progress));
  switch (key) {
    case "rise": return 14 * (1 - (1 - t) ** 2);
    case "apex": return 14 + 2 * Math.sin(Math.PI * t);
    case "fall": return 14 * (1 - t * t);
    default: return 0;
  }
}
