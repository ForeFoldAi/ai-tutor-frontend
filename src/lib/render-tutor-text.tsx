import { type ReactNode } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { cn, cleanDisplayText } from "@/lib/utils";

// *** / ** / *word* (letter-only italic so `2*3*4` stays math). Same-length
// open/close: `***lonely***` must not render as `*lonely*`.
const EMPH_RE =
  /(\*{2,3}|_{2,3})([^*_\n]+)\1|(?<![*\w])\*([^\s*](?:[^*\n]{0,120}?[^\s*])?)\*(?![*\w])/g;
const DISPLAY_MATH_RE = /\$\$([\s\S]*?)\$\$/g;
const INLINE_MATH_RE = /(?<!\$)\$(?!\$)((?:\\.|[^$\\])+)\$(?!\$)/g;
const LATEX_DISPLAY_RE = /\\\[([\s\S]*?)\\\]/g;
const LATEX_INLINE_RE = /\\\(([\s\S]*?)\\\)/g;
const DELIMITED_MATH_SPLIT_RE = /(\$\$[\s\S]*?\$\$|\$(?:\\.|[^$\\])+\$)/g;

function readBalanced(text: string, start: number, open: string, close: string): number {
  if (text[start] !== open) return start;
  let depth = 0;
  let i = start;
  while (i < text.length) {
    if (text[i] === open) depth++;
    else if (text[i] === close) {
      depth--;
      if (depth === 0) return i + 1;
    }
    i++;
  }
  return start;
}

function readLatexCommand(text: string, start: number): number {
  if (text[start] !== "\\") return start;
  let i = start + 1;
  if (i >= text.length || !/[a-zA-Z]/.test(text[i])) return start;
  while (i < text.length && /[a-zA-Z]/.test(text[i])) i++;
  while (i < text.length && (text[i] === "[" || text[i] === "{")) {
    const open = text[i];
    const close = open === "[" ? "]" : "}";
    const next = readBalanced(text, i, open, close);
    if (next === i) break;
    i = next;
  }
  return i;
}

function readLatexSpan(text: string, start: number): number {
  const cmdEnd = readLatexCommand(text, start);
  if (cmdEnd === start) return start;
  let i = cmdEnd;
  while (i < text.length) {
    if (text[i] === "^" || text[i] === "_") {
      i++;
      if (i < text.length && text[i] === "{") {
        i = readBalanced(text, i, "{", "}");
      } else if (i < text.length && /[0-9a-zA-Z]/.test(text[i])) {
        i++;
      } else {
        break;
      }
      continue;
    }
    if (text[i] === " " && i + 1 < text.length && text[i + 1] === "\\") {
      const nextEnd = readLatexCommand(text, i + 1);
      if (nextEnd > i + 1) {
        i = nextEnd;
        continue;
      }
      break;
    }
    if (/[+−\-=(),.;]/.test(text[i]) && i + 1 < text.length && text[i + 1] === "\\") {
      i++;
      const nextEnd = readLatexCommand(text, i);
      if (nextEnd > i) {
        i = nextEnd;
        continue;
      }
      break;
    }
    break;
  }
  return i;
}

function wrapBareLatexInPlainSegment(text: string): string {
  if (!/\\[a-zA-Z]/.test(text)) return text;
  let out = "";
  let i = 0;
  while (i < text.length) {
    if (text[i] === "\\") {
      const end = readLatexSpan(text, i);
      if (end > i) {
        out += `$${text.slice(i, end)}$`;
        i = end;
        continue;
      }
    }
    out += text[i];
    i++;
  }
  return out
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.includes("$")) return line;
      if (
        (trimmed.startsWith("=") || /^[-+]?\s*\\/.test(trimmed)) &&
        /\\(?:frac|sqrt|text|times|div|cdot|pi|theta|alpha|beta|gamma|Delta)|[\^_{}]/.test(trimmed)
      ) {
        const indent = line.match(/^\s*/)?.[0] ?? "";
        return `${indent}$$${trimmed}$$`;
      }
      return line;
    })
    .join("\n");
}

/** Wrap bare `\frac{a}{b}`-style LaTeX so KaTeX can render it in tutor/voice transcripts. */
export function wrapBareLatexInText(text: string): string {
  if (!text || !/\\[a-zA-Z]/.test(text)) return text;
  return text
    .split(DELIMITED_MATH_SPLIT_RE)
    .map((part, idx) => (idx % 2 === 1 ? part : wrapBareLatexInPlainSegment(part)))
    .join("");
}

/** Mistral often emits `\(...\)` / `\[...\]`; KaTeX expects `$...$` / `$$...$$`. */
export function normalizeTutorMathDelimiters(text: string): string {
  let out = text;
  out = out.replace(LATEX_DISPLAY_RE, (_, inner) => `$$${inner.trim()}$$`);
  out = out.replace(LATEX_INLINE_RE, (_, inner) => `$${inner.trim()}$`);
  // Truncated streams leave a lonely opener — drop it so students don't see `\[`
  out = out.replace(/\\\[[\t ]*$/gm, "");
  out = out.replace(/\\\([\t ]*$/gm, "");
  out = out.replace(/\\\[(?![\s\S]*?\\\])/g, "");
  out = out.replace(/\\\((?![\s\S]*?\\\))/g, "");
  return wrapBareLatexInText(out);
}

function renderKaTeX(latex: string, displayMode: boolean, key: number): ReactNode {
  try {
    const html = katex.renderToString(latex.trim(), {
      displayMode,
      throwOnError: false,
      strict: "ignore",
    });
    if (displayMode) {
      return (
        <span
          key={key}
          className="block my-2 overflow-x-auto text-[1.05em]"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    }
    return (
      <span
        key={key}
        className="mx-0.5"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  } catch {
    return displayMode ? `$$${latex}$$` : `$${latex}$`;
  }
}

function renderInlineSegments(text: string, keyPrefix: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;
  let match: RegExpExecArray | null;

  INLINE_MATH_RE.lastIndex = 0;
  while ((match = INLINE_MATH_RE.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(
        ...renderBoldSegments(text.slice(lastIndex, match.index), `${keyPrefix}-t${key}`),
      );
    }
    parts.push(renderKaTeX(match[1], false, key++));
    lastIndex = INLINE_MATH_RE.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(...renderBoldSegments(text.slice(lastIndex), `${keyPrefix}-t${key}`));
  }

  return parts.length === 0 ? renderBoldSegments(text, keyPrefix) : parts;
}

function collapseEmphasisRuns(text: string): string {
  return text.replace(/\*{4,}/g, "**").replace(/_{4,}/g, "__");
}

function stripStrayEmphasis(text: string): string {
  return text.replace(/\*{2,}|_{2,}/g, "");
}

function renderBoldSegments(text: string, keyPrefix: string): ReactNode[] {
  const src = collapseEmphasisRuns(text);
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;
  let match: RegExpExecArray | null;

  EMPH_RE.lastIndex = 0;
  while ((match = EMPH_RE.exec(src)) !== null) {
    if (match.index > lastIndex) {
      parts.push(stripStrayEmphasis(src.slice(lastIndex, match.index)));
    }
    parts.push(
      <strong key={`${keyPrefix}-b${key++}`} className="font-semibold">
        {match[2] || match[3]}
      </strong>,
    );
    lastIndex = EMPH_RE.lastIndex;
  }

  if (lastIndex < src.length) {
    parts.push(stripStrayEmphasis(src.slice(lastIndex)));
  }

  return parts.length === 0 ? [stripStrayEmphasis(src)] : parts;
}

const TOPIC_HEADING_RE = /^\*{2,3}[^*\n]+?\*{2,3}:?\s*$/;
/** ATX headings (`### Title`) — model uses these when `*` is banned in the prompt. */
const ATX_HEADING_RE = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/;
const EMPTY_BULLET_RE = /^\s*[•\-*]\s*$/;
const LEADING_COLON_RE = /^\s*:\s*/;
const HR_LINE_RE = /^\s*[-*_]{3,}\s*$/;
const MARKDOWN_UNWRAP_RE = /```markdown\s*\n?([\s\S]*?)```/gi;
const CLOSED_FENCE_RE = /```[\s\S]*?```/g;
const UNCLOSED_FENCE_RE = /```[\s\S]*$/;
/** Drop emoji / pictographs from tutor prose before paint. */
const EMOJI_RE = /\p{Extended_Pictographic}|[\uFE0F\u200D]/gu;
/** `*` between maths terms is multiplication, not markdown: `2*3*4` must not paint as "234". */
const MATH_STAR_RE = /(\d|[)²³]|\b[a-zA-Z]\b)[ \t]*\*(?!\*)[ \t]*(?=\d|\(|\b[a-zA-Z]\b)/g;

/** Drop empty bullets, HR lines, and ```math-lesson JSON so study notes render cleanly. */
export function sanitizeTutorDisplayText(text: string): string {
  if (!text) return text;
  const DISPLAY_BOX_ARTIFACT_RE =
    /[\uFFFD\u25A1\u25A0\u25FB\u25FC\u25FD\u25FE\u2588▌▍▮▯▢▣▤▥▦▧]/g;

  let normalized = cleanDisplayText(text)
    .replace(DISPLAY_BOX_ARTIFACT_RE, "")
    .replace(EMOJI_RE, "")
    .replace(MATH_STAR_RE, "$1 × ")
    .replace(/[ \t]{2,}/g, " ");
  normalized = normalized.replace(MARKDOWN_UNWRAP_RE, "$1");
  normalized = normalized.replace(CLOSED_FENCE_RE, "");
  normalized = normalized.replace(UNCLOSED_FENCE_RE, "");

  const out: string[] = [];
  for (const line of normalized.replace(/\r\n/g, "\n").split("\n")) {
    if (EMPTY_BULLET_RE.test(line) || HR_LINE_RE.test(line) || /^\s*:\s*$/.test(line)) continue;
    const atx = line.match(ATX_HEADING_RE);
    if (atx) {
      const label = atx[1].trim();
      if (!label) continue;
      // Reuse **heading** path the prose renderer already understands.
      out.push(`**${label}**`);
      continue;
    }
    const cleaned = line.replace(LEADING_COLON_RE, "");
    if (!cleaned.trim()) {
      if (out.length > 0 && out[out.length - 1].trim() !== "") out.push("");
      continue;
    }
    out.push(cleaned);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function countTopicHeadingLines(text: string): number {
  return text.split("\n").filter((line) => isTopicHeadingLine(line)).length;
}

/** Standalone **Subtopic:** line — not inline bold inside a sentence. */
export function isTopicHeadingLine(line: string): boolean {
  return TOPIC_HEADING_RE.test(line.trim());
}

/** Split tutor prose into paragraph/topic blocks (blank lines + standalone headings). */
export function splitTutorProseBlocks(text: string): string[] {
  const allowHeadingSplit = countTopicHeadingLines(text) >= 2;
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: string[] = [];
  let current: string[] = [];

  const flush = () => {
    const joined = current.join("\n").trim();
    if (joined) blocks.push(joined);
    current = [];
  };

  for (const line of lines) {
    if (!line.trim()) {
      flush();
      continue;
    }
    if (allowHeadingSplit && isTopicHeadingLine(line) && current.length > 0) {
      flush();
    }
    current.push(line);
  }
  flush();
  return blocks;
}

function headingLabel(line: string): string {
  const trimmed = line.trim();
  const match = trimmed.match(/^\*{2,3}([^*]+)\*{2,3}:?\s*$/);
  return match ? match[1].trim().replace(/:+$/, "") : trimmed;
}

const BULLET_LINE_RE = /^\s*[•\-*]\s+(.*)$/;

function parseBulletLine(line: string): string | null {
  const match = line.match(BULLET_LINE_RE);
  return match ? match[1] : null;
}

const NUMBERED_LINE_RE = /^\s{0,3}(\d{1,2})[.)]\s+(.*)$/;
/** "**Rule:** …", "**Answer:** …": the line to remember gets its own box. */
const KEY_LINE_RE = /^\*\*(?:Rule|Answer|Final answer|Formula):?\*\*:?\s*\S/i;
/** "Blocks in one layer: 2 × 2 = 4" -> the words, then the sum, so that the sum stands out. */
const LABEL_SUM_RE = /^([^:=|]{2,70}):\s+([^:]*\d[^:]*=[^:]*)$/;

const TABLE_LINE_RE = /^\s*\|.*\|?\s*$/;

/** "| a | b |" lines as a real table. The row of dashes is dropped; the first row is the heading. */
function renderTable(lines: string[], key: string): ReactNode {
  const [head, ...rows] = lines
    .filter((l) => !/^[\s|:-]+$/.test(l))
    .map((l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
  if (!head) return null;
  return (
    <div key={key} className="overflow-x-auto rounded-lg border border-border/60">
      <table className="w-full border-collapse text-left">
        <thead className="bg-muted/40">
          <tr>{head.map((c, i) => <th key={i} className="px-2 py-2 sm:px-3 align-top font-semibold">{renderTutorText(c)}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-border/40">
              {head.map((_, j) => <td key={j} className="min-w-[4.5rem] break-words px-2 py-2 sm:min-w-[7rem] sm:px-3 align-top">{renderTutorText(r[j] ?? "")}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Render prose lines; bullets use hanging indent so wrap stays under the text, not under •. */
function renderLinesWithBullets(text: string, keyPrefix: string): ReactNode {
  const lines = text.split("\n");
  const nodes: ReactNode[] = [];
  let para: string[] = [];
  let bullets: string[] = [];
  let table: string[] = [];
  let numbered: [string, string][] = [];
  let part = 0;

  const flushNumbered = () => {
    if (numbered.length === 0) return;
    nodes.push(
      <ol key={`${keyPrefix}-ol${part++}`} className="m-0 list-none space-y-1.5 p-0">
        {numbered.map(([n, item], i) => {
          const sum = item.match(LABEL_SUM_RE);
          return (
            <li key={`${keyPrefix}-n${i}`} className="flex gap-2">
              <span className="min-w-[1.25rem] shrink-0 select-none text-right tabular-nums text-muted-foreground">{n}.</span>
              <span className="min-w-0 flex-1">
                {sum ? (
                  <>
                    {renderTutorText(sum[1])}:{" "}
                    <span className="inline-block rounded bg-background/70 px-1.5 font-semibold tabular-nums">{renderTutorText(sum[2])}</span>
                  </>
                ) : (
                  renderTutorText(item)
                )}
              </span>
            </li>
          );
        })}
      </ol>,
    );
    numbered = [];
  };

  const flushTable = () => {
    if (table.length > 0) nodes.push(renderTable(table, `${keyPrefix}-t${part++}`));
    table = [];
  };

  const flushPara = () => {
    if (para.length === 0) return;
    nodes.push(
      <p key={`${keyPrefix}-p${part++}`} className="m-0 whitespace-pre-wrap">
        {renderTutorText(para.join("\n"))}
      </p>,
    );
    para = [];
  };

  const flushBullets = () => {
    if (bullets.length === 0) return;
    nodes.push(
      <ul key={`${keyPrefix}-ul${part++}`} className="m-0 list-none space-y-1 p-0">
        {bullets.map((item, i) => (
          <li key={`${keyPrefix}-li${i}`} className="flex gap-2">
            <span className="shrink-0 select-none" aria-hidden>
              •
            </span>
            <span className="min-w-0 flex-1">{renderTutorText(item)}</span>
          </li>
        ))}
      </ul>,
    );
    bullets = [];
  };

  for (const line of lines) {
    if (TABLE_LINE_RE.test(line)) {
      flushPara();
      flushBullets();
      flushNumbered();
      table.push(line);
      continue;
    }
    flushTable();
    const bulletBody = parseBulletLine(line);
    if (bulletBody !== null) {
      flushPara();
      flushNumbered();
      bullets.push(bulletBody);
      continue;
    }
    flushBullets();
    const item = line.match(NUMBERED_LINE_RE);
    if (item) {
      flushPara();
      numbered.push([item[1], item[2]]);
      continue;
    }
    flushNumbered();
    if (KEY_LINE_RE.test(line.trim())) {
      flushPara();
      nodes.push(
        <p key={`${keyPrefix}-k${part++}`} className="m-0 rounded-lg border-l-4 border-primary/60 bg-primary/10 px-3 py-2">
          {renderTutorText(line.trim())}
        </p>,
      );
      continue;
    }
    para.push(line);
  }
  flushPara();
  flushBullets();
  flushNumbered();
  flushTable();

  if (nodes.length === 0) return null;
  if (nodes.length === 1) return nodes[0];
  return <div className="flex flex-col gap-1.5">{nodes}</div>;
}

function renderProseBlock(block: string, key: number, allowHeadingSplit: boolean): ReactNode {
  const lines = block.split("\n");
  const firstLine = lines[0] ?? "";

  if (allowHeadingSplit && isTopicHeadingLine(firstLine)) {
    const rest = lines.slice(1).join("\n").trim();
    // Skip bare headings left after empty bullets were stripped (e.g. **Key Points** alone).
    if (!rest) return null;
    return (
      <div key={key} className="flex flex-col gap-1">
        <p className="m-0 font-semibold text-foreground tracking-tight">
          {headingLabel(firstLine)}
        </p>
        <div className="text-foreground/90">{renderLinesWithBullets(rest, `h${key}`)}</div>
      </div>
    );
  }

  return (
    <div key={key}>
      {renderLinesWithBullets(block, `b${key}`)}
    </div>
  );
}

/** Tutor response body: 1.5 line height, enter-gap between topics/sub-headings. */
export function TutorMessageProse({
  text,
  className,
  children,
}: {
  text: string;
  className?: string;
  children?: ReactNode;
}) {
  const cleaned = sanitizeTutorDisplayText(text);
  const blocks = splitTutorProseBlocks(cleaned);
  const allowHeadingSplit = countTopicHeadingLines(cleaned) >= 2;
  const rendered = blocks
    .map((block, idx) => renderProseBlock(block, idx, allowHeadingSplit))
    .filter(Boolean);

  if (rendered.length === 0) {
    return children ? <div className={cn("tutor-message-prose", className)}>{children}</div> : null;
  }

  if (rendered.length === 1) {
    return (
      <div className={cn("tutor-message-prose text-sm leading-[1.5]", className)}>
        {rendered[0]}
        {children}
      </div>
    );
  }

  return (
    <div className={cn("tutor-message-prose flex flex-col gap-3 text-sm leading-[1.5]", className)}>
      {rendered}
      {children}
    </div>
  );
}

/** Render tutor prose: **bold**, $inline math$, and $$display math$$. */
export function renderTutorText(text: string): ReactNode {
  const normalized = normalizeTutorMathDelimiters(text);
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;
  let match: RegExpExecArray | null;

  DISPLAY_MATH_RE.lastIndex = 0;
  while ((match = DISPLAY_MATH_RE.exec(normalized)) !== null) {
    if (match.index > lastIndex) {
      parts.push(...renderInlineSegments(normalized.slice(lastIndex, match.index), `pre-${key}`));
    }
    parts.push(renderKaTeX(match[1], true, key++));
    lastIndex = DISPLAY_MATH_RE.lastIndex;
  }

  const tail = normalized.slice(lastIndex);
  if (tail) {
    parts.push(...renderInlineSegments(tail, `tail-${key}`));
  }

  if (parts.length === 0) {
    return text;
  }
  if (parts.length === 1) {
    return parts[0];
  }
  return parts;
}

// ponytail: dev-only guard — split on blank lines and **heading** lines
if (import.meta.env.DEV) {
  const sample = splitTutorProseBlocks("Intro line.\n\n**Key points:**\n• one\n• two");
  console.assert(
    sample.length === 2 && sample[1].startsWith("**Key points:**"),
    "splitTutorProseBlocks: expected intro + key-points blocks",
  );
  const sanitized = sanitizeTutorDisplayText("**Key Points**\n•\n: The Mamluks ruled first.\n•");
  console.assert(
    !sanitized.includes("\n•\n") &&
      !sanitized.startsWith(":") &&
      sanitized.includes("The Mamluks ruled first."),
    "sanitizeTutorDisplayText: strip empty bullets and leading colons",
  );
  console.assert(
    parseBulletLine("• Mamluks (Slave dynasty): first") === "Mamluks (Slave dynasty): first" &&
      parseBulletLine("plain text") === null,
    "parseBulletLine: strip bullet marker for hanging indent",
  );
  const vis = (s: string) =>
    sanitizeTutorDisplayText(s)
      .replace(/(\*{2,3}|_{2,3})([^*_\n]+)\1/g, "$2")
      .replace(/(?<![*\w])\*([^\s*](?:[^*\n]{0,120}?[^\s*])?)\*(?![*\w])/g, "$1")
      .replace(/\*{2,}|_{2,}/g, "");
  console.assert(
    !vis("he was ***lonely*** and his **mind and body** weren't healthy.").includes("*") &&
      vis("he was *lonely*") === "he was lonely",
    "emphasis markers must not leak into visible tutor text",
  );
  const fenced = sanitizeTutorDisplayText(
    "Find the cube root of 64.\n---\n```math-lesson\n{\"conceptName\":\"Squares\"}",
  );
  console.assert(
    !fenced.includes("```") &&
      !fenced.includes("conceptName") &&
      !fenced.includes("---") &&
      fenced.includes("cube root"),
    "sanitizeTutorDisplayText: strip HR and unclosed math-lesson JSON",
  );
  const atx = sanitizeTutorDisplayText(
    "### Examples from your textbook:\n• one\n#### Practice with me:",
  );
  console.assert(
    !atx.includes("#") &&
      atx.includes("**Examples from your textbook:**") &&
      atx.includes("**Practice with me:**"),
    "sanitizeTutorDisplayText: convert ATX headings to **heading**",
  );
  const noEmoji = sanitizeTutorDisplayText("🌱 Hello 💡 world ✅");
  console.assert(
    !noEmoji.includes("🌱") &&
      !noEmoji.includes("💡") &&
      !noEmoji.includes("✅") &&
      noEmoji.includes("Hello") &&
      noEmoji.includes("world"),
    "sanitizeTutorDisplayText: strip emojis",
  );
  console.assert(
    sanitizeTutorDisplayText("(3 + 4)² = 3² + 2*3*4 + 4²") === "(3 + 4)² = 3² + 2 × 3 × 4 + 4²" &&
      sanitizeTutorDisplayText("2ab = 2 * a * b") === "2ab = 2 × a × b" &&
      sanitizeTutorDisplayText("he was *lonely* and **calm**") === "he was *lonely* and **calm**",
    "sanitizeTutorDisplayText: `*` between maths terms becomes ×, emphasis untouched",
  );
}

/**
 * Render a whole maths expression (formula / worked-step line). Strings that
 * already use `$…$` delimiters go through renderTutorText; strings with bare
 * LaTeX commands (`\frac{3}{4} \times 100`) are typeset as one KaTeX span so
 * `=` and numbers between commands stay inside the formula; plain text
 * (`Area = l × b`) is returned unchanged.
 */
export function renderMathExpression(text: string): ReactNode {
  if (!text) return text;
  if (/\$|\\\(|\\\[/.test(text)) return renderTutorText(text);
  if (!/\\[a-zA-Z]/.test(text)) return text;
  return renderKaTeX(text, false, 0);
}
