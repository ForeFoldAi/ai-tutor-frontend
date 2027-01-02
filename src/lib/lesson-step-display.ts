/**
 * A voice lesson step is written for speech, so the transcript got one block:
 * "Step 1 of 9: The Locker Puzzle. <explanation…> Side by side: … Write in your notes: A. B.
 *  Word to know: toggle means … Careful: … Now tell me: …?"
 * For the screen, give each part its own labelled section; the explanation is split into short
 * paragraphs and the notes into bullets. Speech is untouched. Text without a "Step n of m:"
 * heading is returned unchanged.
 */
import { spokenListForDisplay } from "./spoken-list-display";
import { spokenMathForDisplay } from "./spoken-math-display";

/** A voice reply as the screen shows it, in the call and again when the saved chat is opened. */
export const voiceTextForDisplay = (text: string): string => lessonStepForDisplay(spokenListForDisplay(spokenMathForDisplay(text)));

const HEAD_RE = /\bStep (\d+) of (\d+): ([^.?!]+)[.?!]?\s*/;
const SENTENCE_RE = /(?<=[.?!])\s+(?=[A-Z"'(])/;

type Kind = "worked" | "example" | "notes" | "words" | "careful" | "turn";
const MARKERS: { re: RegExp; kind: Kind; title: string }[] = [
  { re: /Let's solve it step by step\.\s*/, kind: "worked", title: "Let's solve it step by step" },
  { re: /Let's follow one example\.\s*/, kind: "example", title: "Let's follow one example" },
  { re: /Side by side:\s*/, kind: "example", title: "Side by side" },
  { re: /Work through this:\s*/, kind: "example", title: "Work through this" },
  { re: /Another example from your textbook:\s*/, kind: "example", title: "Example from your textbook" },
  { re: /For example,\s*/, kind: "example", title: "For example" },
  { re: /Write in your notes:\s*/, kind: "notes", title: "Write in your notes" },
  { re: /Hold onto this:\s*/, kind: "notes", title: "Hold onto this" },
  { re: /Words? to know:\s*/, kind: "words", title: "Word to know" },
  { re: /Careful:\s*/, kind: "careful", title: "Careful" },
  { re: /(?:(?:Now tell me|Try this|Now):|Now your turn\.)\s*/, kind: "turn", title: "Your turn" },
];
// Short on-screen cues ("Look at Figure 1.2 on your screen.") get their own italic line.
const CUE_RE =
  /(?:Look at Figures? (?:[\d.()]+(?:,\s*|\s+and\s+)?)+\s*(?:on your screen)?\.|Look at the pictures on your screen\.|Press Play on the picture[^.?!]*\.|Use the (?:math visual|lab) on your screen\.)/g;
// Older replies had no "Careful:" label: a warning sentence after the notes / words.
const WARNING_RE = /^(?:Don't|Do not|Never|A common mistake|Remember,? (?:it is|it's) not)\b/;

function paragraphs(text: string, per = 3): string[] {
  const sentences = text.split(SENTENCE_RE).map((x) => x.trim()).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < sentences.length; i += per) out.push(sentences.slice(i, i + per).join(" "));
  return out;
}

function splitWarnings(sentences: string[]): { keep: string[]; warn: string[] } {
  const i = sentences.findIndex((x) => WARNING_RE.test(x));
  return i < 0 ? { keep: sentences, warn: [] } : { keep: sentences.slice(0, i), warn: sentences.slice(i) };
}

export function lessonStepForDisplay(text: string): string {
  if (!text) return text;
  if (text.includes("\n")) {
    // The opening reply is the step list (already a list) followed by step 1: format the last block.
    const blocks = text.split("\n\n");
    const last = blocks[blocks.length - 1];
    if (blocks.length < 2 || last.includes("\n")) return text;
    const done = formatStep(last);
    return done === last ? text : [...blocks.slice(0, -1), done].join("\n\n");
  }
  return formatStep(text);
}

function formatStep(text: string): string {
  const head = HEAD_RE.exec(text);
  if (!head) return text;

  const before = text.slice(0, head.index).trim();
  let rest = text.slice(head.index + head[0].length);
  // Some steps end on a bare question ("Will locker 16 stay open or closed? Why?") with no label:
  // give it one, so it is not swallowed by the section before it.
  if (!/(?:Now tell me|Try this|Now):\s*|Now your turn\./.test(rest)) {
    const sentences = rest.split(SENTENCE_RE);
    let k = sentences.length;
    while (k > 1 && /\?\s*$/.test(sentences[k - 1])) k--;
    if (k < sentences.length) rest = `${sentences.slice(0, k).join(" ")} Now: ${sentences.slice(k).join(" ")}`;
  }

  // Every marker that starts a sentence, in text order.
  const found: { at: number; body: number; kind: Kind; title: string }[] = [];
  for (const m of MARKERS) {
    const re = new RegExp(`(?:^|(?<=[.?!]\\s))${m.re.source}`, "g");
    for (const hit of rest.matchAll(re)) {
      if (found.some((f) => f.at === hit.index)) continue;
      found.push({ at: hit.index!, body: hit.index! + hit[0].length, kind: m.kind, title: m.title });
    }
  }
  found.sort((a, b) => a.at - b.at);
  // One turn line, the last one: "Now:" can also open an ordinary sentence earlier on.
  const turns = found.filter((f) => f.kind === "turn");
  const sections = found.filter((f) => f.kind !== "turn" || f === turns[turns.length - 1]);
  if (!sections.length) return text;

  const out: string[] = [];
  // "Part 2: Patterns in squares." said before its first step: a line of its own above the step.
  const part = /(?:^|\s)(Part \d+: [^.]+)\.$/.exec(before);
  const lead = part ? before.slice(0, part.index).trim() : before;
  if (lead) out.push(lead);
  if (part) out.push(part[1].replace(/: (.+)$/, ": **$1**"));
  // The chat renderer drops a heading that stands alone in its block: keep it on top of its text.
  const heading = `**Step ${head[1]} of ${head[2]} · ${head[3].trim()}**`;

  const cues: string[] = [];
  const takeCues = (t: string) => t.replace(CUE_RE, (c) => (cues.push(c.trim()), "")).replace(/\s{2,}/g, " ").trim();

  const explain = paragraphs(takeCues(rest.slice(0, sections[0].at)));
  out.push(explain.length ? `${heading}\n${explain[0]}` : heading, ...explain.slice(1));

  let carriedWarnings: string[] = [];
  sections.forEach((sec, i) => {
    const end = i + 1 < sections.length ? sections[i + 1].at : rest.length;
    const body = takeCues(rest.slice(sec.body, end));
    if (!body) return;
    if (sec.kind === "notes") {
      const { keep, warn } = splitWarnings(body.split(SENTENCE_RE).map((x) => x.trim()).filter(Boolean));
      carriedWarnings = warn;
      out.push(`**${sec.title}:**\n${keep.map((p) => `- ${p.replace(/\.$/, "")}`).join("\n")}`);
    } else if (sec.kind === "words") {
      const sentences = body.split(SENTENCE_RE).map((x) => x.trim()).filter(Boolean);
      const terms = (sentences.shift() || "").replace(/\.$/, "").split(/;\s*/).filter(Boolean);
      carriedWarnings = sentences;
      const lines = terms.map((t) => {
        const m = /^(.+?) means (.+)$/.exec(t);
        return m ? `- **${m[1]}**: ${m[2]}` : `- ${t}`;
      });
      out.push(`**${terms.length > 1 ? "Words to know" : "Word to know"}:**\n${lines.join("\n")}`);
    } else if (sec.kind === "worked") {
      // "Given: … Find: … Step 1: … Answer: …": one line each, like on the board.
      const lines = body.split(/(?:^|(?<=\.)\s+)(?=(?:Given|Find|Step \d+|Answer): )/).filter(Boolean);
      const [first = "", ...more] = lines.map((l) => l.trim().replace(/^([^:]+:)/, "**$1**"));
      // On top of its first line: the chat renderer drops a heading that stands alone.
      out.push(`**${sec.title}**\n${first}`, ...more);
    } else if (sec.kind === "example") {
      const [first, ...more] = paragraphs(body);
      out.push(`**${sec.title}:** ${first}`, ...more);
    } else {
      if (carriedWarnings.length && sec.kind !== "careful") {
        out.push(`**Careful:** ${carriedWarnings.join(" ")}`);
      }
      carriedWarnings = [];
      out.push(`**${sec.title}:** ${body}`);
    }
  });
  if (carriedWarnings.length) out.push(`**Careful:** ${carriedWarnings.join(" ")}`);
  if (cues.length) out.splice(out.length - 1, 0, ...cues.map((c) => `*${c}*`));
  return out.join("\n\n");
}
