const { readdirSync, readFileSync, writeFileSync } = require('node:fs');

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir)[0];
const buf = readFileSync(inDir + '/' + name);
const n = buf.length;

// A word of at most ten letters packs into one exact number, five bits
// per letter with values 1..26, so counting needs no string per
// occurrence. Packed keys count in an open-addressing table over typed
// arrays; the rare longer word falls back to a Map keyed by itself.
let cap = 4096;
while (cap < n / 12 && cap < 524288) cap <<= 1;
const mask = cap - 1;
const keys = new Float64Array(cap);
const counts = new Int32Array(cap);
const longWords = new Map();

// Two tight loops: skip whitespace, then scan one word. The input is
// lowercase a-z separated by whitespace, so any byte under 97 separates.
let i = 0;
while (i < n) {
  while (i < n && buf[i] < 97) i++;
  if (i >= n) break;
  const start = i;
  let key = 0;
  let len = 0;
  while (i < n) {
    const c = buf[i];
    if (c < 97) break;
    key = key * 32 + (c - 96);
    len++;
    i++;
  }
  if (len <= 10) {
    let slot = Math.imul(key, 2654435761) & mask;
    while (keys[slot] !== 0 && keys[slot] !== key) {
      slot = (slot + 1) & mask;
    }
    keys[slot] = key;
    counts[slot]++;
  } else {
    const word = buf.toString('latin1', start, i);
    longWords.set(word, (longWords.get(word) || 0) + 1);
  }
}

function unpack(packed) {
  const letters = [];
  let rest = packed;
  while (rest > 0) {
    letters.push(String.fromCharCode(96 + (rest % 32)));
    rest = Math.floor(rest / 32);
  }
  return letters.reverse().join('');
}

// Keep the best ten seen so far, count descending then word ascending.
// Most distinct words are rejected by one comparison against the current
// tenth place before their word is ever decoded.
const top = [];

function consider(word, count) {
  if (top.length === 10) {
    const worst = top[9];
    if (count < worst[1]) return;
    if (count === worst[1] && word > worst[0]) return;
  }
  let at = top.length;
  while (at > 0) {
    const prev = top[at - 1];
    if (prev[1] > count || (prev[1] === count && prev[0] < word)) break;
    at--;
  }
  top.splice(at, 0, [word, count]);
  if (top.length > 10) top.length = 10;
}

for (let slot = 0; slot < cap; slot++) {
  const count = counts[slot];
  if (count === 0) continue;
  if (top.length === 10 && count < top[9][1]) continue;
  consider(unpack(keys[slot]), count);
}
for (const [word, count] of longWords) {
  if (top.length === 10 && count < top[9][1]) continue;
  consider(word, count);
}

let out = '';
for (const [word, count] of top) out += word + ' ' + count + '\n';
writeFileSync(outDir + '/' + name.replace(/\.in$/, '.out'), out);
