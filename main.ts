const fs = require('node:fs');
const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = fs.readdirSync(inDir)[0];
const buf = fs.readFileSync(inDir + '/' + name);
const n = buf.length;

// Hash table (open addressing, linear probing) for words of 4+ letters.
// Interleaved slots: [key, start, len, count]; count 0 = empty.
// key is the exact 5-bit packing for len<=6, else a 31-multiplier hash
// (full byte comparison on a key match, native memcmp for long words).
// Words of <=3 letters use a direct array indexed by their 5-bit packing
// (the packing ranges for lengths 1, 2, 3 are disjoint).
let size = 1024;
while (size < 131072 && size * 6 < n) size <<= 1;
let mask = size - 1;
let limit = (size * 3) >> 2;
let tab = new Int32Array(size * 4);
let distinct = [];
const smallCounts = new Int32Array(32768);
const smallDistinct = [];

function grow() {
  const old = tab;
  size <<= 1;
  mask = size - 1;
  limit = (size * 3) >> 2;
  tab = new Int32Array(size * 4);
  const nd = [];
  for (let d = 0; d < distinct.length; d++) {
    const ob = distinct[d];
    const key = old[ob], len = old[ob + 2];
    let idx = len <= 6
      ? (Math.imul(key, 2654435761) >>> 14) & mask
      : ((key ^ (key >>> 16)) & mask);
    while (tab[(idx << 2) + 3] !== 0) idx = (idx + 1) & mask;
    const base = idx << 2;
    tab[base] = key;
    tab[base + 1] = old[ob + 1];
    tab[base + 2] = len;
    tab[base + 3] = old[ob + 3];
    nd.push(base);
  }
  distinct = nd;
}

let i = 0;
while (i < n) {
  let b = buf[i];
  if (b < 97 || b > 122) { i++; continue; }
  const start = i;
  let h = 0, pack = 0;
  while (i < n) {
    b = buf[i];
    if (b < 97 || b > 122) break;
    h = ((h << 5) - h + b) | 0;
    pack = (pack << 5) + (b - 96);
    i++;
  }
  const len = i - start;
  if (len <= 3) {
    if (smallCounts[pack] === 0) smallDistinct.push(pack);
    smallCounts[pack]++;
    continue;
  }
  if (distinct.length >= limit) grow();
  let key, idx;
  if (len <= 6) {
    key = (len << 30) | pack;
    idx = (Math.imul(key, 2654435761) >>> 14) & mask;
  } else {
    key = h ^ len;
    idx = (key ^ (key >>> 16)) & mask;
  }
  for (;;) {
    const base = idx << 2;
    const cnt = tab[base + 3];
    if (cnt === 0) {
      tab[base] = key;
      tab[base + 1] = start;
      tab[base + 2] = len;
      tab[base + 3] = 1;
      distinct.push(base);
      break;
    }
    if (tab[base] === key && tab[base + 2] === len) {
      if (len <= 6) { tab[base + 3] = cnt + 1; break; }
      const s2 = tab[base + 1];
      if (len > 16) {
        if (buf.compare(buf, s2, s2 + len, start, start + len) === 0) {
          tab[base + 3] = cnt + 1;
          break;
        }
      } else {
        let eq = true;
        for (let k = 0; k < len; k++) {
          if (buf[start + k] !== buf[s2 + k]) { eq = false; break; }
        }
        if (eq) { tab[base + 3] = cnt + 1; break; }
      }
    }
    idx = (idx + 1) & mask;
  }
}

// Keep the best ten: count descending, then word ascending (byte order).
const tc = new Int32Array(10);
const ts = new Int32Array(10);
const tl = new Int32Array(10);
const tcode = new Int32Array(10); // >=0: small word packing; -1: use ts/tl
let tn = 0;
let worst = 0;

function lexCmp(aS, aL, aC, bS, bL, bC) {
  const m = aL < bL ? aL : bL;
  for (let k = 0; k < m; k++) {
    const ca = aC >= 0 ? ((aC >> (5 * (aL - 1 - k))) & 31) + 96 : buf[aS + k];
    const cb = bC >= 0 ? ((bC >> (5 * (bL - 1 - k))) & 31) + 96 : buf[bS + k];
    if (ca !== cb) return ca - cb;
  }
  return aL - bL;
}

function consider(cnt, start, len, code) {
  if (tn === 10) {
    if (cnt < tc[9]) return;
    if (cnt === tc[9] && lexCmp(start, len, code, ts[9], tl[9], tcode[9]) >= 0) return;
  }
  let j = tn < 10 ? tn : 9;
  while (j > 0) {
    if (tc[j - 1] > cnt) break;
    if (tc[j - 1] === cnt &&
        lexCmp(ts[j - 1], tl[j - 1], tcode[j - 1], start, len, code) < 0) break;
    tc[j] = tc[j - 1]; ts[j] = ts[j - 1]; tl[j] = tl[j - 1]; tcode[j] = tcode[j - 1];
    j--;
  }
  tc[j] = cnt; ts[j] = start; tl[j] = len; tcode[j] = code;
  if (tn < 10) tn++;
  worst = tn === 10 ? tc[9] : 0;
}

for (let d = 0; d < distinct.length; d++) {
  const base = distinct[d];
  const cnt = tab[base + 3];
  if (cnt < worst) continue;
  consider(cnt, tab[base + 1], tab[base + 2], -1);
}
for (let d = 0; d < smallDistinct.length; d++) {
  const code = smallDistinct[d];
  const cnt = smallCounts[code];
  if (cnt < worst) continue;
  consider(cnt, 0, code < 32 ? 1 : (code < 1024 ? 2 : 3), code);
}

let out = '';
for (let j = 0; j < tn; j++) {
  const code = tcode[j], len = tl[j];
  if (code >= 0) {
    for (let k = 0; k < len; k++) {
      out += String.fromCharCode(((code >> (5 * (len - 1 - k))) & 31) + 96);
    }
  } else {
    out += buf.toString('latin1', ts[j], ts[j] + len);
  }
  out += ' ' + tc[j] + '\n';
}
const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
fs.writeFileSync(outDir + '/' + outName, out);
