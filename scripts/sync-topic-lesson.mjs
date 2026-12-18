#!/usr/bin/env node
/**
 * Phase 6: keep text + voice topic-lesson state machines in sync.
 * Source of truth: ai-tutor-frontend/src/lib/topic-lesson.ts
 * Target: ai-tutor-backend-voice/src/modules/tutor/topic-lesson.ts
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const srcPath = join(root, "ai-tutor-frontend/src/lib/topic-lesson.ts");
const dstPath = join(root, "ai-tutor-backend-voice/src/modules/tutor/topic-lesson.ts");

let src = readFileSync(srcPath, "utf8");
const oldImport =
  'import type { RelatedTextbookImage as RagRelatedImage } from "@/components/assistant-message-content";';
const newImport = 'import { RagRelatedImage } from "./interfaces";';
if (!src.includes(oldImport)) {
  console.error("Expected frontend import not found — aborting sync.");
  process.exit(1);
}
src = src.replace(oldImport, newImport);
const header = `// Keep in sync with ai-tutor-frontend/src/lib/topic-lesson.ts
// Run from repo: node ai-tutor-frontend/scripts/sync-topic-lesson.mjs
`;
const lines = src.split(/(?<=\n)/);
while (
  lines[0] &&
  (lines[0].startsWith("// COPY") ||
    lines[0].startsWith("// Keep in sync") ||
    lines[0].startsWith("// Run from") ||
    lines[0].startsWith("// state machine") ||
    lines[0].startsWith("// voice file") ||
    lines[0].startsWith("// After changing"))
) {
  lines.shift();
}
writeFileSync(dstPath, header + lines.join(""));
console.log(`Synced topic-lesson → ${dstPath}`);
