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
// The table starts small enough to stay cache-resident and doubles if
// the distinct count ever pushes it past 70% load.
let cap = 4096;
let bits = 12;
while (cap < n / 12 && cap < 524288) {
  cap <<= 1;
  bits++;
}
let mask = cap - 1;
let shift = 32 - bits;
let keys = new Float64Array(cap);
let counts = new Int32Array(cap);
let slots = [];
let used = 0;
const longWords = new Map();

function grow() {
  const oldKeys = keys;
  const oldCounts = counts;
  cap <<= 1;
  bits++;
  mask = cap - 1;
  shift = 32 - bits;
  keys = new Float64Array(cap);
  counts = new Int32Array(cap);
  slots = [];
  for (let j = 0; j < oldKeys.length; j++) {
    const key = oldKeys[j];
    if (key === 0) continue;
    let slot = (Math.imul(key, 2654435761) >>> shift) & mask;
    while (keys[slot] !== 0) slot = (slot + 1) & mask;
    keys[slot] = key;
    counts[slot] = oldCounts[j];
    slots.push(slot);
  }
}

// Two tight loops: skip whitespace, then scan one word. The input is
// lowercase a-z separated by whitespace, so any byte under 97 separates.
// The slot takes the high bits of the hash product: the low bits of a
// packed key only depend on the last few letters and cluster badly.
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
    let slot = (Math.imul(key, 2654435761) >>> shift) & mask;
    while (keys[slot] !== 0 && keys[slot] !== key) {
      slot = (slot + 1) & mask;
    }
    if (keys[slot] === 0) {
      keys[slot] = key;
      slots.push(slot);
      if (++used > cap * 0.7) {
        counts[slot] = 1;
        grow();
        continue;
      }
    }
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

for (const slot of slots) {
  const count = counts[slot];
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
