/**
 * Voice replies are written to be spoken ("4 plus 5 plus 6"), but the transcript is read:
 * show symbols between numbers ("4 + 5 + 6"). Words are only swapped when a number sits on
 * both sides, so "plus a bonus" or "times of day" stay as written.
 */
const N = String.raw`-?\d+(?:[.,]\d+)?`;
const OPS: Array<[RegExp, string]> = [
  [new RegExp(String.raw`(${N})\s+(?:multiplied\s+by|times)\s+(?=${N}(?!\s*o'?clock\b|\s*times\b(?!\s+\d)))`, "gi"), "$1 × "],
  [new RegExp(String.raw`(${N})\s+divided\s+by\s+(?=${N})`, "gi"), "$1 ÷ "],
  [new RegExp(String.raw`(${N})\s+plus\s+(?=${N})`, "gi"), "$1 + "],
  [new RegExp(String.raw`(${N})\s+minus\s+(?=${N})`, "gi"), "$1 − "],
  [new RegExp(String.raw`(${N})\s+(?:equals|is\s+equal\s+to)\s+(?=${N})`, "gi"), "$1 = "],
];

export function spokenMathForDisplay(text: string): string {
  if (!text || !/\d/.test(text)) return text;
  let out = text;
  for (const [re, sub] of OPS) out = out.replace(re, sub);
  return out;
}
