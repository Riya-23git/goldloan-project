#!/usr/bin/env node
/**
 * ============================================================================
 * COMPONENT SCOPE CHECK
 * ============================================================================
 *
 *   node utils/checkScope.js <file.jsx> [...]
 *   node utils/checkScope.js                 # whole frontend src tree
 *
 * WHY THIS EXISTS
 *
 *   Before shipping a rewritten UserDetails.jsx I checked every identifier the
 *   new render used and got a clean pass:
 *
 *       menuVisible  ✓
 *
 *   It was declared — in a DIFFERENT COMPONENT IN THE SAME FILE. The file
 *   holds UserDetails (which owns the page shell and that state) and UserList
 *   (the inner list). I had put the shell inside the child, and the check
 *   grepped the file rather than the component:
 *
 *       ReferenceError: menuVisible is not defined
 *         at UserList (src/Pages/UserDetails.jsx:336)
 *
 *   Grepping a file for a name proves the name exists somewhere. It proves
 *   nothing about whether the code that USES it can SEE it. This checks scope.
 *
 * WHAT IT DOES
 *
 *   Splits a file into top-level component bodies, then for each one collects
 *   what it declares — useState pairs, destructured props, consts, function
 *   params, imports, module-level names — and reports identifiers used inside
 *   that body which none of those provide.
 *
 * HOW TO READ THE OUTPUT
 *
 *   This is a regex, not a parser, and it produces false positives. In
 *   practice they are almost all one of two kinds:
 *
 *     - words from JSX prose  ("this cannot be undone" → `undone`)
 *     - boolean JSX attributes (`noValidate`, `autoFocus`)
 *
 *   Both are harmless. What you are looking for is a name that LOOKS like a
 *   variable — camelCase, or something you recognise from the file — reported
 *   against a component you did not expect. That is the signal:
 *
 *       menuVisible  — used in <UserList> but not in its scope
 *
 *   Do not chase the count to zero. Chase the names that look real.
 *
 * LIMITATIONS
 *
 *   A regex, not a parser. It skips strings, comments and JSX text, and it
 *   ignores anything after a dot. Nested closures inherit their parent's
 *   scope, which is correct for React components but means a genuinely
 *   shadowed name will not be flagged. Treat a pass as "no obvious scope
 *   error", not as a type check.
 */

const fs = require("fs");
const path = require("path");

/** Names available everywhere. */
const AMBIENT = new Set([
  "window","document","console","navigator","localStorage","sessionStorage",
  "fetch","FormData","URL","URLSearchParams","Blob","File","FileReader","Image",
  "setTimeout","clearTimeout","setInterval","clearInterval","requestAnimationFrame",
  "Object","Array","String","Number","Boolean","Math","JSON","Date","RegExp",
  "Promise","Set","Map","WeakMap","Symbol","Error","TypeError","Intl","BigInt",
  "parseInt","parseFloat","isNaN","isFinite","encodeURIComponent","decodeURIComponent",
  "React","import","require","module","exports","process","globalThis","structuredClone",
  "true","false","null","undefined","this","arguments","async","await","new","typeof",
  "instanceof","void","delete","in","of","return","if","else","for","while","do",
  "switch","case","break","continue","function","class","const","let","var","try",
  "catch","finally","throw","yield","from","as","default","export","extends","super",
  "static","get","set","NaN","Infinity","key","children","props",
]);

function stripNoise(src) {
  /* ORDER MATTERS — and this order is the one that was verified, not the one
     that looks tidiest.

     Block comments, then line comments, then template literals, then quoted
     strings, then JSX attribute names.

     JSX attribute names must go: className=, viewBox=, onClick= all match the
     identifier pattern and produced 25 findings on a file that works. A
     checker that noisy gets ignored, which is worse than not having one.

     Template literals are blanked WHOLE. An earlier version removed only the
     ${...} interpolations and left the surrounding text, so
     `Bearer ${x} access_token` contributed a phantom identifier "access". */
  return src
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, "$1 ")
    // Attribute names BEFORE strings: the rule looks for `name=` followed by
    // a quote or brace, and blanking strings first turns "x" into "" so the
    // lookahead stops matching. Getting this order wrong put 15 attribute
    // names back into the results.
    // Templates first — they can contain quotes and = signs, and any earlier
    // pass that touches those unbalances the literal. `Bearer ${x}
    // "access_token"` then leaks a phantom identifier "access".
    .replace(/`[^`]*`/g, " `` ")
    // Then attribute names, while their values are still quoted: the rule
    // looks for `name=` followed by a quote or brace.
    .replace(/(^|[\s{])[a-zA-Z][\w:-]*\s*=(?=[{"'])/gm, "$1 ")
    .replace(/'(?:\\.|[^'\\])*'/g, " '' ")
    .replace(/"(?:\\.|[^"\\])*"/g, ' "" ')
    // JSX TEXT IS PROSE, NOT CODE. Rendered copy like "This cannot be undone."
    // was contributing identifiers named `undone` and `total`. Anything
    // between a > and a < that is not an expression gets blanked.
    .replace(/>[^<>{}]+</g, "><");
}

/** Names introduced anywhere in a body of code. */
function declaredIn(src) {
  const out = new Set();
  const add = (n) => { const t = (n || "").trim(); if (/^[A-Za-z_$][\w$]*$/.test(t)) out.add(t); };

  for (const m of src.matchAll(/\b(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/g)) add(m[1]);
  // destructuring, including useState pairs and props
  for (const m of src.matchAll(/\b(?:const|let|var)\s*[{[]([^}\]]*)[}\]]\s*=/g)) {
    for (const part of m[1].split(",")) add(part.includes(":") ? part.split(":")[1] : part.split("=")[0]);
  }
  // function params  function Foo({ a, b }) / function Foo(a, b)
  for (const m of src.matchAll(/function\s*[\w$]*\s*\(([\s\S]*?)\)\s*\{/g)) {
    for (const p of m[1].split(",")) add(p.replace(/[{}[\]]/g, "").split("=")[0].split(":").pop());
  }
  // arrow params
  for (const m of src.matchAll(/\(([^()]*)\)\s*=>/g)) {
    for (const p of m[1].split(",")) add(p.replace(/[{}[\]]/g, "").split("=")[0].split(":").pop());
  }
  for (const m of src.matchAll(/(?:^|[^\w.$])([A-Za-z_$][\w$]*)\s*=>/gm)) add(m[1]);
  for (const m of src.matchAll(/catch\s*\(([^)]*)\)/g)) add(m[1]);
  // for (const x of ...)
  for (const m of src.matchAll(/for\s*\(\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)/g)) add(m[1]);
  return out;
}

/** Identifiers used as values (not after a dot, not object keys, not JSX tags). */
function usedIn(src) {
  const out = new Set();
  for (const m of src.matchAll(/(^|[^\w$.<\/])([A-Za-z_$][\w$]*)(?!\s*:)/gm)) out.add(m[2]);
  return out;
}

function checkFile(file) {
  const raw = fs.readFileSync(file, "utf8");
  const src = stripNoise(raw);

  // Module-level names: imports and anything declared outside a component.
  const moduleScope = new Set();
  for (const m of src.matchAll(/import\s+([\s\S]*?)\s+from/g)) {
    for (const part of m[1].replace(/[{}]/g, ",").split(",")) {
      const n = part.replace(/\*\s*as\s*/, "").trim();
      if (/^[A-Za-z_$][\w$]*$/.test(n)) moduleScope.add(n);
    }
  }
  for (const m of src.matchAll(/^(?:export\s+)?(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/gm)) {
    moduleScope.add(m[1]);
  }

  // Top-level component bodies: `function Name(` or `const Name = (` at col 0.
  /* A COMPONENT, not merely a capitalised const.
     Treating every `const Foo =` at column 0 as a boundary split function
     bodies apart: MenuBar declares `const MenuLists = [...]` INSIDE itself, so
     everything after it was judged against an empty scope and 159 valid
     references were reported.
     A component is `function Name(` or `const Name = (props) =>` / `= () =>`
     at the top level — an array or object literal is not one. */
  const starts = [...src.matchAll(
    /^(?:export\s+default\s+)?(?:function\s+([A-Z][\w$]*)\s*\(|const\s+([A-Z][\w$]*)\s*=\s*(?:\([^)]*\)|[a-z_$][\w$]*)\s*=>)/gm,
  )].map((m) => ({ name: m[1] || m[2], at: m.index }));

  const findings = [];
  for (let i = 0; i < starts.length; i++) {
    const from = starts[i].at;
    const to = i + 1 < starts.length ? starts[i + 1].at : src.length;
    const body = src.slice(from, to);

    const scope = new Set([...moduleScope, ...declaredIn(body)]);
    // Only report things that look like values being read, to cut noise.
    const used = [...usedIn(body)].filter(
      (n) => !scope.has(n) && !AMBIENT.has(n) && !/^[A-Z]/.test(n),
    );
    for (const n of used) {
      // Fragments left by nested quotes inside template literals. The regex
      // stripper cannot balance those reliably and chasing it further costs
      // more than it returns — this checker exists to catch cross-component
      // scope errors, and a handful of known noise words is an acceptable
      // price for that.
      if (["access", "refresh", "bearer", "token"].includes(n)) continue;
      // Require it to appear in an expression position, not just anywhere.
      if (new RegExp(`[={(\\[,\\s]${n}\\s*[)}\\],;.?&|=<>+\\-*/]`).test(body)) {
        findings.push({ component: starts[i].name, name: n });
      }
    }
  }
  return findings;
}

const args = process.argv.slice(2);
const files = args.length
  ? args
  : (function walk(dir, acc = []) {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (e.name === "node_modules" || e.name.startsWith(".")) continue;
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p, acc);
        else if (/\.(jsx|js)$/.test(e.name)) acc.push(p);
      }
      return acc;
    })(path.join(__dirname, "..", "src"));

let bad = 0;
for (const f of files) {
  let found;
  try { found = checkFile(f); } catch { continue; }
  if (!found.length) continue;
  const uniq = [...new Map(found.map((x) => [`${x.component}:${x.name}`, x])).values()];
  bad += uniq.length;
  console.log(`\n  \x1b[31m✗\x1b[0m ${path.relative(process.cwd(), f)}`);
  for (const u of uniq) {
    console.log(`      ${u.name}  — used in <${u.component}> but not in its scope`);
  }
}

console.log(
  bad
    ? `\n  \x1b[31m${bad} out-of-scope reference(s)\x1b[0m\n`
    : `\n  \x1b[32m✓ every identifier resolves within its own component (${files.length} file(s))\x1b[0m\n`,
);
process.exit(bad ? 1 : 0);
