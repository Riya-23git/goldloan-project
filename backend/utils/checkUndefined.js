#!/usr/bin/env node
/**
 * Find identifiers a module USES but never imports or declares.
 *
 * WHY THIS EXISTS
 *   Splitting the 4,408-line LoanService.js into loan/LoanQuery.js,
 *   loan/LoanWrite.js and loan/LoanAnalytics.js moved function bodies into new
 *   files but carried across only a hardcoded list of shared imports. Anything
 *   the original file imported that was not on that list silently became an
 *   undefined reference:
 *
 *     ReferenceError: nextLoanNumber is not defined
 *       at createLoanWithGoldAndDocuments (Service/loan/LoanWrite.js:302)
 *
 *   Every existing check passed. `node --check` validates syntax, not name
 *   resolution. The barrel test asserted the export SURFACE was unchanged —
 *   which it was — but never that each module's own body could resolve. And
 *   nothing imports LoanWrite at load time in a way that would surface it, so
 *   the failure waited until a clerk pressed Submit.
 *
 *   This is the check that was missing.
 *
 * USAGE
 *   node checkUndefined.js Service/loan/*.js
 *   node checkUndefined.js            # defaults to the whole Service tree
 */

const fs = require("fs");
const path = require("path");

/** Things that exist without being imported. */
const AMBIENT = new Set([
  // JS
  "Object","Array","String","Number","Boolean","Math","JSON","Date","RegExp",
  "Promise","Set","Map","WeakMap","Symbol","Error","TypeError","RangeError",
  "parseInt","parseFloat","isNaN","isFinite","encodeURIComponent",
  "decodeURIComponent","BigInt","Intl","structuredClone","globalThis",
  // Node
  "require","module","exports","process","console","Buffer","__dirname",
  "__filename","setTimeout","clearTimeout","setInterval","clearInterval",
  "setImmediate","URL","URLSearchParams","TextEncoder","TextDecoder",
  "AbortController","queueMicrotask","fetch",
  // keywords that survive the crude tokeniser
  "true","false","null","undefined","this","arguments","async","await","new",
  "typeof","instanceof","void","delete","in","of","return","if","else","for",
  "while","do","switch","case","break","continue","function","class","const",
  "let","var","try","catch","finally","throw","yield","from","as","default",
  "export","import","extends","super","static","get","set","NaN","Infinity",
]);

function stripLiterals(src) {
  // Remove comments, strings and template literals so their contents are not
  // mistaken for identifiers.
  return src
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/(^|[^:])\/\/.*$/gm, "$1 ")
    .replace(/`(?:\\.|\$\{[^}]*\}|[^`\\])*`/g, " ` ` ")
    .replace(/'(?:\\.|[^'\\])*'/g, " '' ")
    .replace(/"(?:\\.|[^"\\])*"/g, ' "" ');
}

function declaredNames(src) {
  const out = new Set();
  const add = (n) => n && out.add(n.trim());

  // const/let/var/function/class X
  for (const m of src.matchAll(/\b(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/g)) add(m[1]);
  // destructuring: const { a, b: c } = ... / const [a, b] = ...
  for (const m of src.matchAll(/\b(?:const|let|var)\s*[{[]([^}\]]*)[}\]]\s*=/g)) {
    for (const part of m[1].split(",")) {
      const name = part.includes(":") ? part.split(":")[1] : part;
      add(name.replace(/[.\s]/g, "").replace(/=.*$/, ""));
    }
  }
  // function params, arrow params, catch(e)
  for (const m of src.matchAll(/(?:function\s*[\w$]*\s*|catch\s*)\(([^)]*)\)/g)) {
    for (const p of m[1].split(",")) add(p.split("=")[0].replace(/[{}[\].\s]/g, ""));
  }
  for (const m of src.matchAll(/\(([^()]*)\)\s*=>/g)) {
    for (const p of m[1].split(",")) add(p.split("=")[0].replace(/[{}[\].\s]/g, ""));
  }
  for (const m of src.matchAll(/(?:^|[^\w.])([A-Za-z_$][\w$]*)\s*=>/g)) add(m[1]);
  // labels used as object keys or after a dot are handled by the usage filter
  return out;
}

function usedNames(src) {
  const out = new Set();
  // identifier NOT preceded by a dot and NOT an object key (`foo:`)
  for (const m of src.matchAll(/(^|[^\w$.])([A-Za-z_$][\w$]*)\s*(?!\s*:)/g)) {
    out.add(m[2]);
  }
  return out;
}

function check(file) {
  const raw = fs.readFileSync(file, "utf8");
  const src = stripLiterals(raw);

  const declared = declaredNames(src);
  const used = usedNames(src);

  // Only report names that LOOK like they are being called or referenced as
  // values — a crude tokeniser produces too much noise otherwise.
  const called = new Set(
    [...src.matchAll(/(^|[^\w$.])([A-Za-z_$][\w$]*)\s*\(/g)].map((m) => m[2]),
  );

  const missing = [...called].filter(
    (n) => !declared.has(n) && !AMBIENT.has(n) && !/^[A-Z_]+$/.test(n),
  );

  return [...new Set(missing)].sort();
}

const targets = process.argv.slice(2);
const files = targets.length
  ? targets
  : (function walk(dir, acc = []) {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p, acc);
        else if (e.name.endsWith(".js") && !e.name.endsWith(".test.js")) acc.push(p);
      }
      return acc;
    })("Service");

let bad = 0;
for (const f of files) {
  const missing = check(f);
  if (missing.length) {
    bad += missing.length;
    console.log(`\n  \x1b[31m✗\x1b[0m ${f}`);
    for (const m of missing) console.log(`      ${m}  — called but never imported or declared`);
  }
}

console.log(
  bad
    ? `\n  \x1b[31m${bad} undefined reference(s)\x1b[0m\n`
    : `\n  \x1b[32m✓ every called function resolves in ${files.length} file(s)\x1b[0m\n`,
);
process.exit(bad ? 1 : 0);
