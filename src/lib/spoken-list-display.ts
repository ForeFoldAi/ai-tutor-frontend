/**
 * Voice replies are written for speech, so a topic list arrives as one paragraph:
 * "…has 7 main topics. Topic 1: A. Topic 2: B. It covers X and Y. … Which topic should we start with?"
 * For the on-screen transcript, show it as a list — one topic per line — with the
 * intro above and the closing question below. Speech is untouched.
 */
const ITEM_RE = /\b(Topic|Part|Step)\s+(\d{1,2})\s*:\s*/g;
const SENTENCE_RE = /(?<=[.?!])\s+(?=[A-Z"'(])/;
// Sentences that still describe the topic just named (kept on its line).
const DETAIL_RE = /^(It|This)\s+(covers|includes|has|is about|explains)\b/i;

export function spokenListForDisplay(text: string): string {
  if (!text || text.includes("\n-") || text.includes("\n•")) return text;
  const matches = [...text.matchAll(ITEM_RE)];
  if (matches.length < 3) return text;
  const word = matches[0][1];
  if (matches.some((m) => m[1] !== word)) return text;
  // Numbers must count up from the first item (1, 2, 3 …), so a stray "Topic 4:" in prose is left alone.
  if (matches.some((m, i) => Number(m[2]) !== Number(matches[0][2]) + i)) return text;

  const intro = text.slice(0, matches[0].index).trim();
  const items: string[] = [];
  let outro = "";
  matches.forEach((m, i) => {
    const start = m.index! + m[0].length;
    const end = i + 1 < matches.length ? matches[i + 1].index! : text.length;
    const body = text.slice(start, end).trim();
    const sentences = body.split(SENTENCE_RE);
    let keep = 1;
    while (keep < sentences.length && DETAIL_RE.test(sentences[keep])) keep++;
    const isLast = i === matches.length - 1;
    const kept = (isLast ? sentences.slice(0, keep) : sentences).join(" ").trim();
    if (isLast) outro = sentences.slice(keep).join(" ").trim();
    items.push(`- **${m[1]} ${m[2]}:** ${kept}`);
  });
  return [intro, items.join("\n"), outro].filter(Boolean).join("\n\n");
}
