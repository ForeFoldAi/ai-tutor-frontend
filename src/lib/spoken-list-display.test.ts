import assert from "node:assert/strict";
import { spokenListForDisplay } from "./spoken-list-display";

const spoken =
  "This chapter, Chapter 2 - Reshaping India’s Political Map, has 7 main topics. Topic 1: Rise and Fall of the Delhi Sultanate. Topic 2: Resistance to the Delhi Sultanate. Topic 3: The Vijayanagara Empire. Topic 4: The Mughals. It covers Babur and India, Akbar and Aurangzeb. Topic 5: Resistance to the Mughals. It covers Surge of the Rajputs, The Ahoms and The Rise of the Sikhs. Topic 6: Administering India. It covers Administration under the Delhi Sultanate and The Mughal administrative framework. Topic 7: People's Lives. Which topic should we start with?";

const out = spokenListForDisplay(spoken);
assert.equal(
  out,
  [
    "This chapter, Chapter 2 - Reshaping India’s Political Map, has 7 main topics.",
    [
      "- **Topic 1:** Rise and Fall of the Delhi Sultanate.",
      "- **Topic 2:** Resistance to the Delhi Sultanate.",
      "- **Topic 3:** The Vijayanagara Empire.",
      "- **Topic 4:** The Mughals. It covers Babur and India, Akbar and Aurangzeb.",
      "- **Topic 5:** Resistance to the Mughals. It covers Surge of the Rajputs, The Ahoms and The Rise of the Sikhs.",
      "- **Topic 6:** Administering India. It covers Administration under the Delhi Sultanate and The Mughal administrative framework.",
      "- **Topic 7:** People's Lives.",
    ].join("\n"),
    "Which topic should we start with?",
  ].join("\n\n"),
);

// Left alone: ordinary prose, a single mention, or numbers that don't count up.
const prose = "Let's start topic 4. Topic 4: The Mughals. Babur won at Panipat.";
assert.equal(spokenListForDisplay(prose), prose);
const odd = "Topic 4: A. Topic 2: B. Topic 9: C.";
assert.equal(spokenListForDisplay(odd), odd);
// Already a markdown list: unchanged.
const md = "Topics:\n- Topic 1: A\n- Topic 2: B\n- Topic 3: C";
assert.equal(spokenListForDisplay(md), md);

// Lesson roadmap (live voice test 2026-12-21): numbered steps on their own lines, the hook below.
const roadmap =
  "I'll teach it in 4 teaching steps. Here are the teaching steps: 1. The Locker Puzzle. " +
  "2. What is a Square Number?. 3. Zeros in Squares. 4. Finding the Next Square. First, think about this: Which lockers stay open?";
assert.equal(
  spokenListForDisplay(roadmap),
  [
    "I'll teach it in 4 teaching steps. Here are the teaching steps:",
    "1. The Locker Puzzle\n2. What is a Square Number?\n3. Zeros in Squares\n4. Finding the Next Square",
    "First, think about this: Which lockers stay open?",
  ].join("\n\n"),
);
const numbersInProse = "The answer is 2. 3 is wrong. Try again: 1. 2. 3.";
assert.equal(spokenListForDisplay(numbersInProse), numbersInProse);

console.log("spoken-list-display: ok");
