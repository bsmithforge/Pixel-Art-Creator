// Human-friendly random seeds. Non-deterministic on purpose — this is the one
// place chance is allowed; everything downstream of a seed is reproducible.

const ADJ = [
  "amber", "brisk", "cinder", "dusky", "ember", "frost", "gilded", "hazel",
  "iron", "jade", "lunar", "mossy", "noble", "opal", "pale", "quiet",
  "rusty", "slate", "tidal", "umber", "velvet", "wild",
];

const NOUN = [
  "fox", "ridge", "comet", "pine", "drake", "harbor", "meadow", "spire",
  "wolf", "canyon", "bloom", "raven", "summit", "glade", "reef", "hollow",
];

export function randomSeed(): string {
  const pick = (arr: string[]) => arr[Math.floor(Math.random() * arr.length)];
  return `${pick(ADJ)}-${pick(NOUN)}-${10 + Math.floor(Math.random() * 90)}`;
}
