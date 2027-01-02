import assert from "node:assert/strict";
import { lessonStepForDisplay, voiceTextForDisplay } from "./lesson-step-display";

// Live voice test 2026-12-21: a whole step arrived as one paragraph.
const step =
  "Nice, so you've seen it yourself. Let's look closer. Step 1 of 9: The Locker Puzzle. Queen Ratnamanjuri left a puzzle. " +
  "There are 100 people and 100 lockers. Person 1 opens every locker. Person 2 toggles every 2nd locker. " +
  "Toggling means changing the state. Side by side: Person 1 opens locker 1, 2, 3... Person 2 closes locker 2, 4, 6... " +
  "Write in your notes: 100 people, 100 lockers. Person n toggles every nth locker. " +
  "Word to know: toggle means change state (open to closed or vice versa). " +
  "Don't think Person 1 only opens locker 1. Person 1 opens ALL lockers first. " +
  "Now tell me: What does Person 2 do to the lockers?";
const out = lessonStepForDisplay(step);
assert.equal(
  out,
  [
    "Nice, so you've seen it yourself. Let's look closer.",
    "**Step 1 of 9 · The Locker Puzzle**\nQueen Ratnamanjuri left a puzzle. There are 100 people and 100 lockers. Person 1 opens every locker.",
    "Person 2 toggles every 2nd locker. Toggling means changing the state.",
    "**Side by side:** Person 1 opens locker 1, 2, 3... Person 2 closes locker 2, 4, 6...",
    "**Write in your notes:**\n- 100 people, 100 lockers\n- Person n toggles every nth locker",
    "**Word to know:**\n- **toggle**: change state (open to closed or vice versa)",
    "**Careful:** Don't think Person 1 only opens locker 1. Person 1 opens ALL lockers first.",
    "**Your turn:** What does Person 2 do to the lockers?",
  ].join("\n\n"),
);

// New replies label the warning themselves; a figure cue gets its own line before the question.
const labelled = lessonStepForDisplay(
  "Step 3 of 5: Mirrors. A mirror reflects light. Look at Figure 10.2 on your screen. " +
    "Careful: A mirror does not make light. Try this: What does a mirror do?",
);
assert.ok(labelled.includes("**Careful:** A mirror does not make light."));
assert.ok(labelled.includes("*Look at Figure 10.2 on your screen.*\n\n**Try this:**".replace("Try this", "Your turn")));

// Not a lesson step, or already formatted: unchanged.
const plain = "Yes, 64 is a square number. It's 8 × 8. Now: why does locker 6 end up closed?";
assert.equal(lessonStepForDisplay(plain), plain);
const md = "### Step 1 of 9: A\nText";
assert.equal(lessonStepForDisplay(md), md);

console.log("lesson-step-display: ok");

// Opening reply: step list already split into lines by spokenListForDisplay, then step 1.
const opening = "Here are the teaching steps:\n\n1. A\n2. B\n3. C\n\nStep 1 of 3: A. Text here. Now tell me: Why?";
assert.equal(
  lessonStepForDisplay(opening),
  "Here are the teaching steps:\n\n1. A\n2. B\n3. C\n\n**Step 1 of 3 · A**\nText here.\n\n**Your turn:** Why?",
);
console.log("lesson-step-display: opening ok");

// A bare closing question gets its own "Your turn", not merged into the warning.
const bare = lessonStepForDisplay(
  "Step 3 of 9: Why Squares Stay Open. Most numbers pair up. Hold onto this: Squares have an odd count. " +
    "Don't think all odd counts are squares. Will locker 16 stay open or closed? Why?",
);
assert.ok(bare.endsWith("**Careful:** Don't think all odd counts are squares.\n\n**Your turn:** Will locker 16 stay open or closed? Why?"), bare);
console.log("lesson-step-display: bare question ok");

// A worked problem is shown like on the board, one line each (live voice test 2026-12-23).
const board = lessonStepForDisplay(
  "Step 6 of 10: Breaking Even. 4m + 2q is always even. Let's solve it step by step. Given: m = 4, q = -9. Find: Is 4m + 2q even. " +
    "Step 1: 4m = 4 × 4 = 16. Step 2: 16 + (-18) = -2. Answer: -2, which is even. Now tell me: Is 6x + 4 always even?",
);
assert.equal(
  board,
  [
    "**Step 6 of 10 · Breaking Even**\n4m + 2q is always even.",
    "**Let's solve it step by step**\n**Given:** m = 4, q = -9.",
    "**Find:** Is 4m + 2q even.",
    "**Step 1:** 4m = 4 × 4 = 16.",
    "**Step 2:** 16 + (-18) = -2.",
    "**Answer:** -2, which is even.",
    "**Your turn:** Is 6x + 4 always even?",
  ].join("\n\n"),
);

// A saved voice chat opened again (user's screenshot, 2027-01-01): laid out like in the call, not one block.
const saved = voiceTextForDisplay(
  "Interesting thought. Let's check it. Step 1 of 10: Building Cubes with Unit Blocks. You want to build a big cube. To make a 2 cm cube, you need two layers. " +
    "You multiply 4 by 2. This gives 8 blocks total. Let's follow one example. Start with a 2 cm cube. 4 plus 4 is 8. " +
    "Press Play on the picture to watch it step by step. Now your turn. How many 1 cm cubes make a 4 cm cube?",
);
assert.ok(saved.includes("**Step 1 of 10 · Building Cubes with Unit Blocks**\n"));
assert.ok(saved.includes("\n\n**Let's follow one example:** Start with a 2 cm cube. 4 + 4 is 8."));
assert.ok(saved.endsWith("\n\n**Your turn:** How many 1 cm cubes make a 4 cm cube?"));
const laidOut = "### Step 1 of 10: Cubes\nWe build.\n\n**Cube with side 2 cm**\n1. Blocks in one layer: 2 × 2 = 4\n\n**Your turn:** How many?";
assert.equal(voiceTextForDisplay(laidOut), laidOut);

// The part is named before its first step: a line of its own.
assert.ok(
  lessonStepForDisplay("Great, let's go on. Part 2: Patterns in squares. Step 3 of 9: Last Digits. Squares end in 0 or 1. Now your turn. Is 7 a square?").startsWith(
    "Great, let's go on.\n\nPart 2: **Patterns in squares**\n\n**Step 3 of 9 · Last Digits**\n",
  ),
);
