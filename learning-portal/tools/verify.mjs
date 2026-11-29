// Checks that the teaching content still matches the real code:
//   - site/data/sources.js is up to date with the files on disk,
//   - every annotated line ("m"), stage, simulator step, syntax example and evidence link resolves,
//   - every lesson section points to an existing block, every internal link points to something real,
//   - no secret-looking text was copied into the site.
// Usage: node learning-portal/tools/verify.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { extract, portalRoot } from './extract-sources.mjs';

const site = path.join(portalRoot, 'site');
const errors = [];
const warnings = [];
let checks = 0;

// 1. Fresh extraction vs. the generated data file.
const fresh = extract();
if (fresh.problems.length) errors.push(...fresh.problems);
const sandbox = { console };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(site, 'data/sources.js'), 'utf8'), sandbox);
const S = sandbox.window.SOURCES;
for (const [file, f] of Object.entries(fresh.files)) {
  checks++;
  if (!S.files[file] || S.files[file].sha256 !== f.sha256) errors.push(`sources.js is stale for ${file}: run "npm run extract"`);
}
for (const [id, f] of Object.entries(fresh.fns)) {
  checks++;
  const old = S.fns[id];
  if (!old || old.start !== f.start || old.end !== f.end) errors.push(`sources.js block ${id} moved (now ${f.start}-${f.end}): run "npm run extract"`);
}

// 2. Load the content files in the same order as index.html.
const html = fs.readFileSync(path.join(site, 'index.html'), 'utf8');
const contentFiles = [...html.matchAll(/<script src="(content\/[^"]+)"/g)].map(m => m[1]);
for (const file of contentFiles) {
  if (!fs.existsSync(path.join(site, file))) { warnings.push('content file not written yet: ' + file); continue; }
  try { vm.runInContext(fs.readFileSync(path.join(site, file), 'utf8'), sandbox, { filename: file }); }
  catch (e) { errors.push(`${file}: ${e.message}`); }
}
const C = sandbox.window.OA_CONTENT;

function lineOf(fnId, m, nth) {
  const f = fresh.fns[fnId];
  if (!f) return null;
  const lines = fresh.files[f.file].lines;
  let count = 0;
  for (let i = f.start - 1; i < f.end; i++) {
    if (lines[i].includes(m)) { count++; if (count === (nth || 1)) return i + 1; }
  }
  return null;
}
function needFn(id, where) { checks++; if (!fresh.fns[id]) errors.push(`${where}: unknown block "${id}"`); }
function needLine(fnId, m, nth, where) {
  checks++;
  if (!fresh.fns[fnId]) { errors.push(`${where}: unknown block "${fnId}"`); return; }
  if (!lineOf(fnId, m, nth)) errors.push(`${where}: text not found in ${fnId}${nth ? ' (#' + nth + ')' : ''}: ${m}`);
}

// 3. Function docs.
for (const [id, d] of Object.entries(C.fnDocs)) {
  needFn(id, 'fnDocs');
  (d.notes || []).forEach((n, i) => needLine(id, n.m, n.n, `fnDocs.${id}.notes[${i}]`));
  (d.stages || []).forEach((s, i) => { needLine(id, s.from, s.fromN, `fnDocs.${id}.stages[${i}].from`); needLine(id, s.to, s.toN, `fnDocs.${id}.stages[${i}].to`); });
  const seen = new Set();
  (d.notes || []).forEach(n => { const l = lineOf(id, n.m, n.n); if (l && seen.has(l)) warnings.push(`fnDocs.${id}: two notes on line ${l}`); seen.add(l); });
}

// 4. Lessons and chapters.
const lessonIds = new Set(Object.keys(C.lessons));
for (const ch of C.chapters) for (const id of ch.lessons) { checks++; if (!lessonIds.has(id)) errors.push(`chapter ${ch.n}: missing lesson ${id}`); }
const textBlobs = [];
for (const [id, l] of Object.entries(C.lessons)) {
  textBlobs.push([`lesson ${id}`, JSON.stringify(l)]);
  (l.sections || []).forEach((s, i) => {
    const where = `lesson ${id} section ${i} (${s.t})`;
    if (s.t === 'fn') needFn(s.id, where);
    if (s.t === 'code') { needFn(s.fn, where); (s.notes || []).forEach((n, k) => needLine(s.fn, n.m, n.n, `${where} note ${k}`)); }
    if (s.t === 'flow') (s.steps || []).forEach((st, k) => { if (st.fn) needFn(st.fn, `${where} step ${k}`); });
    if (s.t === 'quiz') (s.qs || []).forEach((q, k) => { checks++; if (q.a == null || q.a >= q.o.length) errors.push(`${where} quiz ${k}: bad answer index`); });
  });
}

// 5. Simulator scenarios.
for (const sc of C.scenarios) {
  (sc.steps || []).forEach((st, k) => {
    const where = `scenario ${sc.id} step ${k}`;
    if (st.fn) needLine(st.fn, st.m, st.n, where);
  });
}

// 6. Syntax, viva, security, acceptance evidence.
for (const s of C.syntax) {
  if (s.real) needLine(s.real.fn, s.real.m, s.real.n, `syntax "${s.term}"`);
  textBlobs.push([`syntax ${s.term}`, JSON.stringify(s)]);
}
C.viva.forEach((v, i) => { (v.ev || []).forEach(e => needLine(e.fn, e.m, e.n, `viva[${i}] evidence`)); textBlobs.push([`viva ${i}`, JSON.stringify(v)]); });
C.security.forEach((s, i) => { (s.ev || []).forEach(e => needLine(e.fn, e.m, e.n, `security[${i}] evidence`)); textBlobs.push([`security ${i}`, JSON.stringify(s)]); });
C.acceptance.forEach((a, i) => (a.links || []).forEach(x => {
  if (x.startsWith('lesson:')) { checks++; if (!lessonIds.has(x.slice(7))) errors.push(`acceptance[${i}]: unknown lesson ${x}`); }
  else if (!x.startsWith('page:')) needFn(x, `acceptance[${i}]`);
}));
Object.entries(C.fnDocs).forEach(([id, d]) => textBlobs.push([`fnDocs ${id}`, JSON.stringify(d)]));
for (const v of Object.values(C.callMap)) needFn(v, 'callMap');
for (const ep of C.endpoints) needFn(ep.fn, 'endpoints');
for (const id of Object.keys(C.graph)) needFn(id, 'graph');
const syntaxTerms = new Set(C.syntax.flatMap(s => [s.term, ...(s.aliases || [])]));

// 7. Links inside text: [[fn:..]], [[lesson:..]], [[syn:..]].
for (const [where, text] of textBlobs) {
  for (const m of text.matchAll(/\[\[fn:([^\]|]+)/g)) needFn(m[1], where + ' link');
  for (const m of text.matchAll(/\[\[lesson:([^\]|]+)/g)) { checks++; if (!lessonIds.has(m[1])) errors.push(`${where}: unknown lesson link ${m[1]}`); }
  for (const m of text.matchAll(/\[\[syn:((?:\[[^\]]*\]|[^\]|])+)/g)) { checks++; if (!syntaxTerms.has(m[1])) warnings.push(`${where}: syntax link to missing term "${m[1]}"`); }
}
// Syntax chips on notes should point to existing terms.
const chipMissing = new Set();
for (const d of Object.values(C.fnDocs)) for (const n of d.notes || []) for (const s of n.syn || []) if (!syntaxTerms.has(s)) chipMissing.add(s);
if (chipMissing.size) warnings.push('syntax chips without a Syntax Academy entry: ' + [...chipMissing].sort().join(', '));

// 8. No secrets in the site.
const secretPatterns = [/(?:^|[;"'])\s*(?:Password|Pwd)=[^;"'\s]{3,};/i, /Server=.*;Database=/i, /AIza[0-9A-Za-z_-]{20,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /ghp_[0-9A-Za-z]{20,}/, /sk-[0-9A-Za-z]{20,}/];
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(js|html|css|json)$/.test(e.name)) {
      const text = fs.readFileSync(p, 'utf8');
      for (const re of secretPatterns) { checks++; const m = re.exec(text); if (m) errors.push(`possible secret in ${path.relative(portalRoot, p)}: ${m[0].slice(0, 40)}`); }
    }
  }
}
walk(site);

console.log(`Checked ${checks} references across ${Object.keys(C.fnDocs).length} documented blocks, ${lessonIds.size} lessons, ${C.scenarios.length} scenarios, ${C.syntax.length} syntax entries, ${C.viva.length} viva questions.`);
if (warnings.length) console.log('Warnings:\n  ' + warnings.join('\n  '));
if (errors.length) { console.error(`FAILED (${errors.length}):\n  ` + errors.join('\n  ')); process.exit(1); }
console.log('OK: all quoted lines and links match the current source files.');
