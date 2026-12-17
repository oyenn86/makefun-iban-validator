// Fastest Bulk IBAN Checksum Validator (Node 22, no dependencies).
//
// Grader mode: read every /input/<id>.in (MAKEFUN_INPUT_DIR if set) and
// write /output/<id>.out (MAKEFUN_OUTPUT_DIR if set). With no input
// directory present, read stdin and write stdout (the public sample).
//
// Per line: strip spaces, uppercase, then the candidate is valid iff its
// length is 15..34, it matches /^[A-Z]{2}\d{2}[A-Z0-9]+$/, and moving the
// first 4 chars to the end with A-Z mapped to 10-35 gives 1 mod 97.
// Output '<CC> VALID' / '<CC> INVALID', or 'XX INVALID' when the line has
// fewer than 2 leading ASCII letters.
//
// Speed: one pass over the raw bytes, no per-line strings, regex, or
// allocations. The mod-97 remainder of the suffix (chars from position 4)
// is accumulated while scanning; the first 4 chars are folded in at the
// end of the line, which is exactly the rotate-by-4 the spec asks for.
// Any pattern violation or a 35th character settles the line as INVALID
// with its country code already known, so scanning stops there.

import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

function processBuffer(buf) {
  const n = buf.length;
  let cap = n + 1024;
  let out = Buffer.allocUnsafe(cap);
  let o = 0;
  let start = 0;

  while (start < n) {
    let end = buf.indexOf(10, start);
    if (end === -1) end = n;

    let pos = 0; // normalized length so far
    let mod = 0; // mod-97 of the suffix (positions >= 4) so far
    let bad = 0;
    let a0 = 0, a1 = 0, a2 = 0, a3 = 0; // first 4 normalized chars

    for (let i = start; i < end; i++) {
      const b = buf[i];
      if (b === 32 || b === 13) continue; // space (stripped), CR of CRLF
      if (pos === 34) { bad = 1; break; } // length would exceed 34

      if (b >= 48 && b <= 57) { // digit
        if (pos < 2) { // country code must be letters
          if (pos === 0) a0 = b; else a1 = b;
          bad = 1; break;
        }
        if (pos < 4) { if (pos === 2) a2 = b; else a3 = b; }
        else mod = (mod * 10 + (b - 48)) % 97;
      } else if (b >= 65 && b <= 90) { // uppercase letter
        if (pos < 2) { if (pos === 0) a0 = b; else a1 = b; }
        else if (pos < 4) { bad = 1; break; } // check digits must be digits
        else mod = (mod * 100 + (b - 55)) % 97; // A=10 .. Z=35
      } else if (b >= 97 && b <= 122) { // lowercase letter -> uppercase
        const u = b - 32;
        if (pos < 2) { if (pos === 0) a0 = u; else a1 = u; }
        else if (pos < 4) { bad = 1; break; }
        else mod = (mod * 100 + (u - 55)) % 97;
      } else { // any other byte breaks the pattern
        if (pos === 0) a0 = b; else if (pos === 1) a1 = b;
        bad = 1; break;
      }
      pos++;
    }

    let valid = 0;
    if (!bad && pos >= 15) {
      // Fold the rotated first 4 chars in after the suffix.
      mod = (mod * 100 + (a0 - 55)) % 97;
      mod = (mod * 100 + (a1 - 55)) % 97;
      mod = (mod * 10 + (a2 - 48)) % 97;
      mod = (mod * 10 + (a3 - 48)) % 97;
      valid = mod === 1 ? 1 : 0;
    }

    if (o + 11 > cap) {
      cap = cap * 2 + 1024;
      const bigger = Buffer.allocUnsafe(cap);
      out.copy(bigger, 0, 0, o);
      out = bigger;
    }
    // Country code only when both leading chars are ASCII letters.
    if (a0 >= 65 && a0 <= 90 && a1 >= 65 && a1 <= 90) {
      out[o++] = a0; out[o++] = a1;
    } else {
      out[o++] = 88; out[o++] = 88; // 'XX'
    }
    if (valid) {
      out[o++] = 32; out[o++] = 86; out[o++] = 65; out[o++] = 76;
      out[o++] = 73; out[o++] = 68; out[o++] = 10; // ' VALID\n'
    } else {
      out[o++] = 32; out[o++] = 73; out[o++] = 78; out[o++] = 86;
      out[o++] = 65; out[o++] = 76; out[o++] = 73; out[o++] = 68;
      out[o++] = 10; // ' INVALID\n'
    }

    start = end + 1;
  }

  return out.subarray(0, o);
}

const inputDir = process.env.MAKEFUN_INPUT_DIR;
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

let names = null;
if (inputDir) {
  names = readdirSync(inputDir);
} else {
  try {
    const found = readdirSync('/input');
    for (const name of found) {
      if (name.endsWith('.in')) { names = found; break; }
    }
  } catch {
    names = null; // no /input here: fall through to stdin
  }
}

if (names !== null) {
  const dir = inputDir || '/input';
  for (const name of names) {
    if (!name.endsWith('.in')) continue;
    const data = readFileSync(dir + '/' + name);
    writeFileSync(outputDir + '/' + name.slice(0, -3) + '.out', processBuffer(data));
  }
} else {
  writeFileSync(1, processBuffer(readFileSync(0)));
}
