import assert from "node:assert/strict";
import { spokenMathForDisplay as d } from "./spoken-math-display";

assert.equal(d("Let's try adding 4 plus 5 plus 6. What do you get?"), "Let's try adding 4 + 5 + 6. What do you get?");
assert.equal(d("What do you get if you add 7 plus 8 plus 9?"), "What do you get if you add 7 + 8 + 9?");
assert.equal(d("4 plus 5 is 9. Then 9 plus 6 is 15."), "4 + 5 is 9. Then 9 + 6 is 15.");
assert.equal(d("12 times 3 equals 36"), "12 × 3 = 36");
assert.equal(d("20 minus 7 is 13, and 10 divided by 2 is 5"), "20 − 7 is 13, and 10 ÷ 2 is 5");
assert.equal(d("You get 2 plus points for this"), "You get 2 plus points for this");
assert.equal(d("Plus, it is fun."), "Plus, it is fun.");
assert.equal(d("3 times 3 times 3 making 27"), "3 × 3 × 3 making 27");
assert.equal(d("take 2 tablets 3 times 4 times a day"), "take 2 tablets 3 times 4 times a day");
console.log("spoken-math-display ok");
