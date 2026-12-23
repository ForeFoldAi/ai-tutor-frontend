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

/**
 * The lesson roadmap: "Here are the teaching steps: 1. The Locker Puzzle. 2. Factors and Open
 * Lockers. … 9. Finding the Next Square. First, think about this: …" → one step per line.
 */
function numberedListForDisplay(text: string): string {
  const head = /:\s+1\.\s+/.exec(text);
  if (!head) return text;
  const starts: { at: number; body: number }[] = [{ at: head.index + 1, body: head.index + head[0].length }];
  for (let k = 2; ; k++) {
    // "2. " must start after a finished title ("…Puzzle. 2. Factors"), counting up from 1.
    const re = new RegExp(`(?<=[.?!])\\s+${k}\\.\\s+(?=[A-Z"'(])`, "g");
    re.lastIndex = starts[starts.length - 1].body;
    const m = re.exec(text);
    if (!m) break;
    starts.push({ at: m.index, body: m.index + m[0].length });
  }
  if (starts.length < 3) return text;
  const items = starts.map((st, i) => {
    const end = i + 1 < starts.length ? starts[i + 1].at : text.length;
    return text.slice(st.body, end).trim();
  });
  // The last item runs on into the next sentence: keep its first sentence only.
  const last = items[items.length - 1];
  const cut = /[.?!](?=\s+[A-Z"'(])/.exec(last);
  const outro = cut ? last.slice(cut.index + 1).trim() : "";
  items[items.length - 1] = cut ? last.slice(0, cut.index + 1) : last;
  const intro = text.slice(0, head.index + 1).trim();
  const lines = items.map((t, i) => `${i + 1}. ${t.replace(/\.$/, "")}`);
  return [intro, lines.join("\n"), outro].filter(Boolean).join("\n\n");
}

export function spokenListForDisplay(text: string): string {
  if (!text || text.includes("\n-") || text.includes("\n•")) return text;
  const matches = [...text.matchAll(ITEM_RE)];
  if (matches.length < 3) return numberedListForDisplay(text);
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
