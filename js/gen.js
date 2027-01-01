/* Makes "Which query is right?" questions from the SQL tasks. Each wrong query is a small change to the solution,
   and is only used if the engine shows that it fails or gives another result on one of the two sets of data */
{
const { C, SEC, VARY, compare, split } = OL, dbs = {};
const sec = d => OL.PROJ[d] ? 4 : +d === 17 ? 11 : SEC.findIndex(s => s[3].includes(+d)) + 1;
/* text values are hidden, so that the rules below never change them */
const mask = s => s.replace(/'(?:[^']|'')*'/g, m => "'" + "#".repeat(m.length - 2) + "'");
const RULES = [
  ["and", /\bAND\b/gi, (m, b) => /\bBETWEEN\s+\S+(\s*\([^()]*\))?\s+$/i.test(b) ? null : "OR"], ["or", /\bOR\b/gi, () => "AND"],
  ["ge", />=/g, () => ">"], ["le", /<=/g, () => "<"], ["gt", /(?<![<>])>(?!=)/g, () => ">="], ["lt", /(?<!>)<(?![=>])/g, () => "<="], ["ne", /<>/g, () => "="],
  ["nn", /\bIS\s+NOT\s+NULL\b/gi, () => "<> NULL"], ["nl", /\bIS\s+NULL\b/gi, () => "= NULL"],
  ["left", /\bLEFT\s+(OUTER\s+)?JOIN\b/gi, () => "JOIN"], ["right", /\bLEFT\s+(OUTER\s+)?JOIN\b/gi, () => "RIGHT JOIN"], ["join", /(?<!\b(LEFT|RIGHT|FULL|OUTER|CROSS|NATURAL)\s+)\bJOIN\b/gi, () => "LEFT JOIN"],
  ["cnt", /\bCOUNT\s*\((?!\s*(\*|DISTINCT))[^()]*\)/gi, () => "COUNT(*)"], ["cd", /\bCOUNT\s*\(\s*DISTINCT\s+/gi, () => "COUNT("], ["star", /\bCOUNT\s*\(\s*\*\s*\)/gi, () => "SUM(1)"],
  ["max", /\bMAX\s*\(/gi, () => "MIN("], ["min", /\bMIN\s*\(/gi, () => "MAX("], ["avg", /\bAVG\s*\(/gi, () => "MEDIAN("],
  ["desc", /\s+DESC\b/gi, () => ""], ["ua", /\bUNION\s+ALL\b/gi, () => "UNION"], ["un", /\bUNION\b(?!\s+ALL)/gi, () => "UNION ALL"], ["mi", /\bMINUS\b/gi, () => "INTERSECT"], ["is", /\bINTERSECT\b/gi, () => "MINUS"],
  ["hav", /\bHAVING\b/gi, () => "WHERE"], ["ni", /\bNOT\s+IN\b/gi, () => "<> ALL"], ["ni2", /\bNOT\s+IN\b/gi, () => "IN"], ["ne2", /\bNOT\s+EXISTS\b/gi, () => "EXISTS"],
  ["dist", /\bSELECT\s+DISTINCT\b/gi, () => "SELECT"], ["any", /\bALL\s*\(\s*SELECT/gi, () => "ANY (SELECT"], ["all", /\bANY\s*\(\s*SELECT/gi, () => "ALL (SELECT"],
  ["grp", /\bGROUP\s+BY\s+[\w.]+\s*,\s*[\w.]+/gi, m => m.replace(/\s*,\s*[\w.]+$/, "")], ["nogrp", /\s+GROUP\s+BY\s+[\w.]+(\s*,\s*[\w.]+)*(?=\s*(HAVING|ORDER|$))/gi, () => ""],
  ["ties", /\bROWS\s+ONLY\b/gi, () => "ROWS WITH TIES"], ["only", /\bROWS\s+WITH\s+TIES\b/gi, () => "ROWS ONLY"],
  ["nvl", /\bNVL\s*\(\s*([\w.]+)\s*,\s*[^(),]+\)/gi, m => /\(\s*([\w.]+)/.exec(m)[1]], ["rnd", /\bROUND\s*\(/gi, () => "TRUNC("], ["up", /\bUPPER\s*\(/gi, () => "INITCAP("], ["low", /\bLOWER\s*\(/gi, () => "INITCAP("],
  ["am", /\bADD_MONTHS\s*\(\s*([\w.]+)\s*,\s*(-?\d+)\s*\)/gi, m => m.replace(/ADD_MONTHS\s*\(\s*([\w.]+)\s*,\s*(-?\d+)\s*\)/i, "($1 + 30 * $2)")], ["mb", /\bMONTHS_BETWEEN\s*\(([^(),]+),([^(),]+)\)/gi, m => m.replace(/MONTHS_BETWEEN\s*\(([^(),]+),([^(),]+)\)/i, "($1 -$2)")],
  ["sub", /\bSUBSTR\s*\(\s*[\w.]+\s*,\s*1\b/gi, m => m.replace(/1$/, "2")], ["btw", /\bBETWEEN\s+(\d+)\s+AND\s+(\d+)/gi, m => m.replace(/(\d+)(\s+AND\s+)(\d+)/i, "$3$2$1")],
  ["like", /\bLIKE\s+'/gi, () => "= '"], ["tc", /\bTO_CHAR\s*\(\s*([\w.]+)\s*,\s*'[^']*'\s*\)/gi, m => /\(\s*([\w.]+)/.exec(m)[1]], ["eq", /(?<![<>])=/g, (m, b) => (b.match(/\b(WHERE|ON|HAVING)\b/gi) || []).pop()?.toUpperCase() === "WHERE" ? "<>" : null],
  ["part", /\bPARTITION\s+BY\s+[\w.]+\s*/gi, () => ""], ["rk", /\b(?<!DENSE_)RANK\s*\(/gi, () => "ROW_NUMBER("], ["dr", /\bDENSE_RANK\s*\(/gi, () => "RANK("], ["ord", /\bORDER\s+BY\s+([\w.]+)(?=\s*(,|\)|$|FETCH|OFFSET))/gi, m => m + " DESC"],
  ["ord2", /\bORDER\s+BY\s+([\w.]+(?:\s+DESC)?)\s*,\s*([\w.]+(?:\s+DESC)?)(?=\s*(\)|$|FETCH|OFFSET))/gi, m => m.replace(/(ORDER\s+BY\s+)([\w.]+(?:\s+DESC)?)\s*,\s*([\w.]+(?:\s+DESC)?)$/i, "$1$3, $2")],
  ["cat", /\|\|/g, () => "+"], ["qal", /\bAS\s+"[^"]+"/gi, m => m.replace(/"/g, "'")], ["els", /\s+ELSE\s+[^\s()]+(?=\s+END)/gi, () => ""],
  ["pct", /\bLIKE\s+'[^']*'/gi, m => { const t = /'([^']*)'/.exec(m)[1], n = t.startsWith("%") ? t.slice(1) : "%" + t; return m.replace(/'[^']*'/, `'${n}'`); }], ["und", /\bLIKE\s+'[^']*_[^']*'/gi, m => m.replace(/_/, "%")],
  ["sbs", /\bSUBSTR\s*\(\s*[\w.]+\s*,\s*-?\d+\s*,\s*\d+/gi, m => m.replace(/(-?\d+)(\s*,\s*)(\d+)$/, (_, a, c, b) => a === b ? `${a}${c}${+b + 1}` : `${b}${c}${Math.abs(a)}`)], ["ins", /\bINSTR\s*\(\s*([\w.]+)\s*,\s*('[^']*')/gi, m => m.replace(/\(\s*([\w.]+)\s*,\s*('[^']*')/, "($2, $1")],
  ["tru", /\bTRUNC\s*\(/gi, () => "ROUND("], ["ini", /\bINITCAP\s*\(/gi, () => "UPPER("], ["lp", /\bLPAD\s*\(/gi, () => "RPAD("], ["rp", /\bRPAD\s*\(/gi, () => "LPAD("], ["cei", /\bCEIL\s*\(/gi, () => "FLOOR("], ["len", /\bLENGTH\s*\(/gi, () => "LEN("], ["ext", /\bEXTRACT\s*\(\s*(YEAR|MONTH)/gi, m => /YEAR/i.test(m) ? m.replace(/YEAR/i, "MONTH") : m.replace(/MONTH/i, "DAY")],
  ["nv2", /\bNVL\s*\(/gi, () => "NVL2("], ["nif", /\bNVL\s*\(/gi, () => "NULLIF("], ["isn", /\bNVL\s*\(/gi, () => "ISNULL("], ["coa", /\bCOALESCE\s*\(\s*([\w.]+)\s*,\s*([\w.]+)/gi, m => m.replace(/([\w.]+)(\s*,\s*)([\w.]+)$/, "$3$2$1")], ["ad", /\bADD_MONTHS\s*\(/gi, () => "DATEADD("],
  ["swp", /\bON\s+(\w+)\.(\w+)\s*=\s*(\w+)\.(\w+)/gi, m => { const [, a, c, b, e] = /(\w+)\.(\w+)\s*=\s*(\w+)\.(\w+)/.exec(m); return c.toUpperCase() !== e.toUpperCase() ? `ON ${a}.${e} = ${b}.${c}` : /DEPARTMENT_ID/i.test(c) ? `ON ${a}.manager_id = ${b}.manager_id` : null; }],
  ["full", /\bLEFT\s+(OUTER\s+)?JOIN\b/gi, () => "FULL JOIN"], ["r2l", /\bRIGHT\s+(OUTER\s+)?JOIN\b/gi, () => "LEFT JOIN"], ["f2l", /\bFULL\s+(OUTER\s+)?JOIN\b/gi, () => "LEFT JOIN"], ["wh", /\bON\s+(?=[\w.]+\s*=)/gi, (m, b) => /\bJOIN\s+\w+(\s+\w+)?\s+$/i.test(b) ? "USING " : null],
  ["ins1", /(?<!NOT\s+)\bIN\s*\(\s*SELECT/gi, () => "= (SELECT"], ["avs", /\(\s*SELECT\s+(AVG|MAX|MIN)\s*\(\s*([\w.]+)\s*\)\s+FROM\s+\w+\s*\)/gi, m => /(AVG|MAX|MIN)\s*\([^)]*\)/i.exec(m)[0]], ["exn", /(?<!NOT\s+)\bEXISTS\b/gi, () => "NOT EXISTS"], ["sub0", /\s+WHERE\s+(\w+\.\w+)\s*=\s*(\w+\.\w+)(?=\s*\))/gi, () => ""],
  ["sum", /\bSUM\s*\(/gi, () => "COUNT("], ["cn1", /\bCOUNT\s*\(\s*\*\s*\)/gi, () => "COUNT(DISTINCT 1)"], ["gadd", /\bGROUP\s+BY\s+[\w.]+(?=\s*(HAVING|ORDER|$|\)))/gi, (m, b) => /\bFROM\s+employees\b/i.test(b) && !/\bJOIN\b/i.test(b) ? m + ", salary" : null], 
  ["nbt", /\bBETWEEN\s+\S+\s+AND\s+[\w.]+/gi, (m, b) => { const c = /([\w.]+)\s+$/.exec(b); return c ? m.replace(/BETWEEN\s+(\S+)\s+AND\s+(\S+)/i, `> $1 AND ${c[1]} < $2`) : null; }], ["prt", /\bPRIOR\s+(\w+)\s*=\s*(\w+)/gi, m => m.replace(/PRIOR\s+(\w+)\s*=\s*(\w+)/i, "$1 = PRIOR $2")], ["rol", /\bROLLUP\b/gi, () => "CUBE"],
  ["off", /\bOFFSET\s+(\d+)/gi, m => m.replace(/\d+/, n => +n + 1)], ["now", /\s+WHERE\s+[^()]*?(?=\s+(GROUP|ORDER|FETCH|OFFSET)\b|$)/gi, () => ""], ["cols", /^SELECT\s+([\w.]+)\s*,\s*([\w.]+)(?=\s*(,|FROM))/gi, m => m.replace(/([\w.]+)(\s*,\s*)([\w.]+)$/, "$3$2$1")],
];
const WEAK = new Set(["now", "cols", "star", "cn1", "sum", "eq", "ne2", "exn"]); /* easy to see, so used last */
const POOL = Object.entries(C).flatMap(([d, l]) => l.map((c, i) => ({ d, i, c, s: OL.ADV[d] ? 0 : sec(d) }))).filter(x => !x.c.p && /^\s*(SELECT|WITH)\b/i.test(x.c.s) && x.c.s.length <= 260 && !/&|;|NEXTVAL|SYSDATE|CURRENT_|LOCALTIMESTAMP|SYSTIMESTAMP/i.test(x.c.s));
const open = s => dbs[s] || (dbs[s] = [new OL.DB(s), (d => { d.script(VARY[s]); return d; })(new OL.DB(s))]);
const run = (d, q) => d.script(q)[0], pl = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`, mix = a => { a = [...a]; for (let i = a.length; i > 1;) { const j = Math.floor(Math.random() * i--); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/* all small changes of one query: [rule, text] */
function mutants(s) { const t = mask(s), out = []; for (const [k, re, f] of RULES) for (const m of t.matchAll(re)) { const r = f(s.slice(m.index, m.index + m[0].length), t.slice(0, m.index)); if (r !== null) out.push([k, (s.slice(0, m.index) + r + s.slice(m.index + m[0].length)).trim()]); } return out; }
function make(x) {
  const { c } = x, set = c.set || "hr", [A, B] = open(set), wa = run(A, c.s), wb = run(B, c.s); if (wa.kind !== "rows" || wb.kind !== "rows") return null;
  const used = new Set(), bad = [], all = mix(mutants(c.s)).sort((a, b) => WEAK.has(a[0]) - WEAK.has(b[0])); let errs = 0;
  for (const [k, q, last] of [...all, ...all.map(x => [...x, 1])]) {
    if (bad.length === 3) break; if (used.has(k) || q === c.s || bad.some(b => b[0] === q)) continue; const a = run(A, q); if (a.lab) continue; let w;
    if (a.kind === "err") { if (errs && (!last || errs > 1)) continue; w = `It fails with ${a.msg.split(/[:.](\s|$)/)[0]}${/^ORA-\d+: /.test(a.msg) ? ": " + a.msg.replace(/^ORA-\d+: /, "").split(". ")[0] : ""}.`; errs++; }
    else { const r = compare(a, wa, wa.ordered); if (r.ok) { const b = run(B, q); if (b.lab || (b.kind === "rows" && compare(b, wb, wb.ordered).ok)) continue; w = "It gives the right rows with today's data, but not when the data changes."; } else w = a.rows.length !== wa.rows.length ? `It returns ${pl(a.rows.length, "row")} instead of ${wa.rows.length}.` : /order/.test(r.why) ? "It has the right rows, but in the wrong order." : "It returns the right number of rows, but with other values."; }
    used.add(k); bad.push([q, w]);
  }
  if (bad.length < 3) return null;
  return { d: x.s || 2, q: c.q, c: [c.s, ...bad.map(b => b[0])].map(q => OL.format(q)), a: [0], w: [`It returns the ${pl(wa.rows.length, "row")} the task asks for.`, ...bad.map(b => b[1])], e: c.h ? "Hint for next time: " + c.h : "", g: 1, set };
}
/* n questions, from the sections given */
function gen(n, secs, skip = new Set()) { const l = mix(POOL.filter(x => x.s && (!secs || secs.includes(x.s)) && !skip.has(x.d + "-" + x.i))), out = []; for (const x of l) { if (out.length === n) break; const q = make(x); if (q) { q.id = `g-${x.d}-${x.i}`; out.push(q); } } return out; }
OL.gen = gen; OL.genSections = () => [...new Set(POOL.map(x => x.s).filter(Boolean))]; OL.genAll = () => POOL.map(x => [x, make(x)]);
}
