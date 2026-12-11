// Reads the first sheet of an .xlsx or .csv file in the browser (used by Data import), with ExcelJS instead of the
// old SheetJS 0.18 library, which has known security issues and no fixed version on npm.
// Returns one object per row, keyed by the header row, in two forms:
//   text: every value as the text shown in Excel ("29.7", "6-2", long numbers written out in full)
//   raw:  the cell values themselves (numbers, true/false, and real dates as Date objects)
// Missing cells are null in both. Blank rows are skipped. Duplicate headers get _1, _2…; blank headers __EMPTY…

const isDateFmt = f => !!f && !/^(General|@)$/i.test(f) && /[dmyhs]/i.test(String(f).replace(/"[^"]*"|\[[^\]]*\]|\\./g, ""));

// Excel stores times without a time zone. ExcelJS returns them as UTC; read them as local wall-clock time instead,
// so "10:15" in the file stays 10:15 here (the same as the previous importer).
const wall = d => new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds());

function plain(v) {
  if (v == null) return null;
  if (v instanceof Date) return v;
  if (typeof v !== "object") return v;
  if (Array.isArray(v.richText)) return v.richText.map(t => t.text || "").join("");
  if ("hyperlink" in v || "text" in v) return plain(v.text ?? v.hyperlink ?? null);
  if ("formula" in v || "sharedFormula" in v || "result" in v) return plain(v.result ?? null);
  if ("error" in v) return v.error;
  return null;
}

// Excel's "General" look: up to 11 significant digits for fractions; whole numbers written out in full.
function general(n) {
  if (!isFinite(n)) return String(n);
  if (Number.isInteger(n)) return Math.abs(n) < 1e21 ? BigInt(n).toString() : String(n);
  return String(Number(n.toPrecision(11)));
}
function numText(n, fmt) {
  const f = String(fmt || "General").split(";")[0].replace(/"[^"]*"|\[[^\]]*\]|[_*\\]./g, "");
  if (/^(General|@)?$/i.test(f.trim())) return general(n);
  const pct = f.includes("%"); const x = pct ? n * 100 : n;
  const m = f.match(/0\.(0+)/); const dp = m ? m[1].length : 0;
  let s = Math.abs(x).toFixed(dp);
  if (/#,##0|0,0/.test(f)) { const [i, d] = s.split("."); s = i.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (d ? "." + d : ""); }
  return (x < 0 ? "-" : "") + s + (pct ? "%" : "");
}
const pad = n => String(n).padStart(2, "0");
const dateText = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` + (d.getHours() || d.getMinutes() || d.getSeconds() ? ` ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` : "");

function headerKeys(cells) {
  const seen = {}; let empty = 0;
  return cells.map(h => {
    let k = h == null || h === "" ? (empty++ ? `__EMPTY_${empty - 1}` : "__EMPTY") : String(h);
    if (seen[k] != null) { let i = ++seen[k]; while (seen[`${k}_${i}`] != null) i++; seen[k] = i; k = `${k}_${i}`; }
    seen[k] = seen[k] ?? 0; return k;
  });
}

function build(grid) {
  // grid: array of rows, each an array of { raw, text } (or null for an empty cell)
  if (!grid.length) return { text: [], raw: [] };
  const width = Math.max(...grid.map(r => r.length));
  const keys = headerKeys(Array.from({ length: width }, (_, c) => grid[0][c]?.text ?? null));
  const text = [], raw = [];
  for (const row of grid.slice(1)) {
    if (!row.some(c => c && c.raw != null && c.raw !== "")) continue;
    const t = {}, r = {};
    keys.forEach((k, c) => { const cell = row[c]; t[k] = cell && cell.raw != null && cell.raw !== "" ? cell.text : null; r[k] = cell && cell.raw != null && cell.raw !== "" ? cell.raw : null; });
    text.push(t); raw.push(r);
  }
  return { text, raw };
}

async function readXlsx(buf) {
  // the browser build of ExcelJS (this runs in the browser only)
  const mod = await import("exceljs/dist/exceljs.min.js"); const ExcelJS = mod.default || mod;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const ws = wb.worksheets.find(w => w.state !== "veryHidden" && w.state !== "hidden") || wb.worksheets[0];
  if (!ws) return { text: [], raw: [] };
  const grid = [];
  ws.eachRow({ includeEmpty: true }, (row, rn) => {
    const cells = [];
    row.eachCell({ includeEmpty: false }, (cell, cn) => {
      if (cell.isMerged && cell.master !== cell) return;
      let v = plain(cell.value);
      if (typeof v === "number" && isDateFmt(cell.numFmt)) v = new Date(Math.round((v - 25569) * 864e5));
      if (v instanceof Date) { v = wall(v); cells[cn - 1] = { raw: v, text: dateText(v) }; return; }
      if (v == null) return;
      cells[cn - 1] = { raw: v, text: typeof v === "number" ? numText(v, cell.numFmt) : typeof v === "boolean" ? (v ? "TRUE" : "FALSE") : String(v) };
    });
    grid[rn - 1] = cells;
  });
  for (let i = 0; i < grid.length; i++) grid[i] = grid[i] || [];
  // the header is the first row that has anything in it
  while (grid.length && !grid[0].some(Boolean)) grid.shift();
  return build(grid);
}

function readCsv(textIn) {
  const s = textIn.replace(/^﻿/, "");
  const first = s.slice(0, s.search(/\r?\n/) >>> 0 || s.length);
  const delim = [",", ";", "\t"].map(d => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], f = "", q = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) { if (ch === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else if (ch === "\r" && s[i + 1] === "\n") { f += "\n"; i++; } else f += ch; continue; }
    if (ch === '"' && f === "") q = true;
    else if (ch === delim) { row.push(f); f = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && s[i + 1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; }
    else f += ch;
  }
  if (f !== "" || row.length) { row.push(f); rows.push(row); }
  return build(rows.map(r => r.map(v => (v === "" ? null : { raw: v, text: v }))));
}

export async function readFirstSheet(file) {
  const name = String(file.name || "").toLowerCase();
  if (name.endsWith(".csv")) return readCsv(await file.text());
  if (name.endsWith(".xls")) throw new Error("This is an old Excel 97–2003 file. Open it in Excel, save it as an Excel Workbook (.xlsx) and upload that.");
  try { return await readXlsx(await file.arrayBuffer()); }
  catch (e) { throw new Error(`This file couldn't be read as an Excel workbook (.xlsx). ${e.message || ""}`.trim()); }
}
