import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const name = readdirSync('/input')[0];
const buf = readFileSync('/input/' + name);
const n = buf.length;

// Open-addressing table for words up to 10 letters. A word packs into one
// exact double: five bits per letter, values 1..26, so 10 letters stay
// under 2^50 and every packed key is unique. Longer words are rare in
// this corpus shape and go through a plain Map keyed by the word itself.
let cap = 4096;
while (cap < n / 12 && cap < 524288) cap <<= 1;
const mask = cap - 1;
const keys = new Float64Array(cap);
const counts = new Int32Array(cap);
const longWords = new Map();

let key = 0;
let hash = 0;
let len = 0;
let start = 0;

for (let i = 0; i <= n; i++) {
  const c = i < n ? buf[i] : 0;
  if (c >= 97 && c <= 122) {
    if (len === 0) start = i;
    len++;
    if (len <= 10) key = key * 32 + (c - 96);
    hash = (Math.imul(hash, 33) ^ c) | 0;
  } else if (len > 0) {
    if (len <= 10) {
      let slot = hash & mask;
      while (keys[slot] !== 0 && keys[slot] !== key) {
        slot = (slot + 1) & mask;
      }
      keys[slot] = key;
      counts[slot]++;
    } else {
      const word = buf.toString('latin1', start, start + len);
      longWords.set(word, (longWords.get(word) || 0) + 1);
    }
    key = 0;
    hash = 0;
    len = 0;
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

// Keep the best ten seen so far. Most distinct words have a small count
// and are rejected by one comparison against the current tenth place;
// the word itself is only decoded when a tie needs the lexicographic
// order decided.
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
writeFileSync('/output/' + name.replace(/\.in$/, '.out'), out);
