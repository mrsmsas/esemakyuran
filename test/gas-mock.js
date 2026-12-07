// Tiruan ringkas Google Apps Script + Google Sheets (cukup untuk menguji logik eYuran v2)
const vm = require('vm'), fs = require('fs'), path = require('path'), crypto = require('crypto');

const colIdx = c => c.split('').reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0);
const isF = v => typeof v === 'string' && v.charAt(0) === '=';

class Sheet {
  constructor(ss, name) { this.ss = ss; this.name = name; this.v = []; this.f = []; }
  _ensure(r, c) { while (this.v.length < r) { this.v.push([]); this.f.push([]); } for (let i = 0; i < r; i++) { while (this.v[i].length < c) { this.v[i].push(''); this.f[i].push(''); } } }
  getName() { return this.name; } setName(n) { this.name = n; return this; }
  getLastRow() { let l = 0; this.v.forEach((r, i) => { if (r.some((x, j) => x !== '' || this.f[i][j])) l = i + 1; }); return l; }
  getLastColumn() { let l = 0; this.v.forEach((r, i) => r.forEach((x, j) => { if (x !== '' || this.f[i][j]) l = Math.max(l, j + 1); })); return l; }
  getDataRange() { return new Range(this, 1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
  getRange(r, c, nr = 1, nc = 1) { return new Range(this, r, c, nr, nc); }
  appendRow(arr) { const r = this.getLastRow() + 1; new Range(this, r, 1, 1, arr.length).setValues([arr]); }
  insertRowsAfter(r, k) { for (let i = 0; i < k; i++) { this.v.splice(r, 0, []); this.f.splice(r, 0, []); } this._ensure(this.v.length, 1); return this; }
  getFilter() { return this.filter || null; }
  _tersembunyi(R) { if (!this.filter || R < 1) return false; const row = this.v[R] || []; return Object.keys(this.filter.k).some(c => this.filter.k[c].getHiddenValues().indexOf(String(row[c - 1])) > -1); }
  deleteRow(r) { this.v.splice(r - 1, 1); this.f.splice(r - 1, 1); }
  copyTo(ss) { const s = new Sheet(ss, 'Copy of ' + this.name); s.v = this.v.map(r => r.slice()); s.f = this.f.map(r => r.slice()); ss.sheets.push(s); return s; }
  cell(r, c) {
    this._ensure(r, c);
    const f = this.f[r - 1][c - 1];
    return f ? this.ss.evalFormula(this, f) : this.v[r - 1][c - 1];
  }
}
class Range {
  constructor(sh, r, c, nr, nc) { Object.assign(this, { sh, r, c, nr, nc }); sh._ensure(r + nr - 1, c + nc - 1); }
  getValues() { const o = []; for (let i = 0; i < this.nr; i++) { const row = []; for (let j = 0; j < this.nc; j++) row.push(this.sh.cell(this.r + i, this.c + j)); o.push(row); } return o; }
  getValue() { return this.sh.cell(this.r, this.c); }
  getColumn() { return this.c; } getNumColumns() { return this.nc; } getRow() { return this.r; } getNumRows() { return this.nr; }
  getFormulas() { const o = []; for (let i = 0; i < this.nr; i++) { const row = []; for (let j = 0; j < this.nc; j++) row.push(this.sh.f[this.r - 1 + i][this.c - 1 + j] || ''); o.push(row); } return o; }
  setValues(a) {
    if (a.length !== this.nr || a[0].length !== this.nc) throw new Error('setValues: saiz tidak sepadan (' + a.length + 'x' + a[0].length + ' vs ' + this.nr + 'x' + this.nc + ')');
    a.forEach((row, i) => row.forEach((x, j) => this._set(i, j, x))); return this;
  }
  setFormulas(a) {
    if (a.length !== this.nr || a[0].length !== this.nc) throw new Error('setFormulas: saiz tidak sepadan');
    a.forEach((row, i) => row.forEach((x, j) => { if (x === '' || x == null) this._set(i, j, ''); else if (!isF(x)) throw new Error('bukan formula: ' + x); else this._set(i, j, x); })); return this;
  }
  setValue(x) { this._set(0, 0, x); return this; }
  setFormula(x) { if (!isF(x)) throw new Error('bukan formula: ' + x); this._set(0, 0, x); return this; }
  clearContent() { for (let i = 0; i < this.nr; i++) for (let j = 0; j < this.nc; j++) this._set(i, j, ''); return this; }
  setNumberFormat() { return this; }
  _set(i, j, x) { const R = this.r - 1 + i, C = this.c - 1 + j; this.sh._ensure(R + 1, C + 1); if (this.sh._tersembunyi(R)) return; if (isF(x)) { this.sh.f[R][C] = x; this.sh.v[R][C] = ''; } else { this.sh.f[R][C] = ''; this.sh.v[R][C] = x == null ? '' : x; } }
}
class Filter {
  constructor(sh, nc) { this.sh = sh; this.nc = nc; this.k = {}; }
  getRange() { return new Range(this.sh, 1, 1, Math.max(1, this.sh.getLastRow()), this.nc); }
  getColumnFilterCriteria(c) { return this.k[c] || null; }
  removeColumnFilterCriteria(c) { delete this.k[c]; return this; }
  setColumnFilterCriteria(c, cr) { this.k[c] = cr; return this; }
}
const penapisNama = (sh, nama) => { const f = new Filter(sh, 26); f.k[1] = { getHiddenValues: () => nama.slice() }; sh.filter = f; return f; };
class Spreadsheet {
  constructor() { this.sheets = []; }
  getSheets() { return this.sheets; }
  getSheetByName(n) { return this.sheets.find(s => s.name === n) || null; }
  insertSheet(n) { const s = new Sheet(this, n); this.sheets.push(s); return s; }
  _num(v) { const f = parseFloat(v); return isNaN(f) ? 0 : f; }
  evalFormula(sheet, formula) {
    let e = formula.slice(1);
    const lejar = this.getSheetByName('Lejar'), tet = this.getSheetByName('Tetapan');
    e = e.replace(/SUMIFS\(Lejar!\$H:\$H,Lejar!\$D:\$D,\$D(\d+),Lejar!\$F:\$F,"([A-Z_]+)",Lejar!\$K:\$K,"([A-Z]+)",Lejar!\$O:\$O,Tetapan!\$B\$1\)/g, (m, row, jenis, status) => {
      if (!lejar || !tet) return '0';
      const noM = String(sheet.cell(+row, 4)), tahun = String(tet.cell(1, 2));
      let sum = 0;
      for (let i = 1; i < lejar.v.length; i++) {
        const r = lejar.v[i];
        if (String(r[3]) === noM && r[5] === jenis && r[10] === status && String(r[14]) === tahun) sum += this._num(r[7]);
      }
      return String(sum);
    });
    e = e.replace(/Tetapan!\$B\$(\d+)/g, (m, r) => String(this._num(tet.cell(+r, 2))));
    e = e.replace(/SUM\(([A-Z]+)(\d+):([A-Z]+)(\d+)\)/g, (m, c1, r1, c2, r2) => { let s = 0; for (let r = +r1; r <= +r2; r++) for (let c = colIdx(c1); c <= colIdx(c2); c++) s += this._num(sheet.cell(r, c)); return String(s); });
    e = e.replace(/\b([A-Z]{1,2})(\d+)\b/g, (m, c, r) => String(this._num(sheet.cell(+r, colIdx(c)))));
    e = e.replace(/MAX\(0,([^)]*)\)/g, (m, x) => { if (!/^[\d+\-*/().\s]+$/.test(x)) throw new Error('formula tidak disokong: ' + formula); return String(Math.max(0, Function('return (' + x + ')')())); });
    if (!/^[\d+\-*/().\s]+$/.test(e)) throw new Error('formula tidak disokong: ' + formula + ' => ' + e);
    return Function('return (' + e + ')')();
  }
}

function pad(n, l = 2) { return String(n).padStart(l, '0'); }
function fmtDate(d, p) {
  const M = ['Jan','Feb','Mac','Apr','Mei','Jun','Jul','Ogo','Sep','Okt','Nov','Dis'];
  return p.replace('yyyy', d.getFullYear()).replace('MMM', M[d.getMonth()]).replace('MM', pad(d.getMonth() + 1)).replace('dd', pad(d.getDate())).replace('HH', pad(d.getHours())).replace('mm', pad(d.getMinutes()));
}

function createEnv() {
  const ss = new Spreadsheet();
  const cache = new Map();
  const state = { lastHtml: '', backups: [], now: null };
  const g = {
    console, Logger: { log() {} }, Math, JSON, Date, parseInt, parseFloat, isNaN, Object, Array, String, Number, RegExp, Error,
    SpreadsheetApp: { openById: () => ss },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (a, s) => Array.from(crypto.createHash('sha256').update(s, 'utf8').digest()).map(b => b > 127 ? b - 256 : b),
      getUuid: () => crypto.randomUUID(), formatDate: (d, tz, p) => fmtDate(d, p),
      base64Encode: b => Buffer.from(b).toString('base64'),
      newBlob: (html) => { state.lastHtml = html; return { getAs: () => ({ setName() {}, getBytes: () => [37, 80, 68, 70] }) }; }
    },
    Session: { getScriptTimeZone: () => 'Asia/Kuala_Lumpur' },
    CacheService: { getScriptCache: () => ({ get: k => cache.has(k) ? cache.get(k) : null, put: (k, v) => cache.set(k, v), remove: k => cache.delete(k) }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    DriveApp: { getFileById: () => ({ makeCopy: n => { state.backups.push(n); return { getUrl: () => 'https://drive.test/' + encodeURIComponent(n) }; }, getThumbnail: () => null, getBlob: () => ({ getContentType: () => 'image/png', getBytes: () => [1, 2, 3] }) }) },
    HtmlService: {}
  };
  const ctx = vm.createContext(g);
  const dir = path.join(__dirname, '..');
  const files = ['Config', 'Data', 'Auth', 'Ledger', 'Pelajar', 'Naik', 'Setup', 'Kad', 'Import', 'Pdf', 'Code'];
  const src = files.map(f => fs.readFileSync(path.join(dir, f + '.gs'), 'utf8')).join('\n;\n');
  vm.runInContext(src, ctx, { filename: 'gabungan.gs' });
  const call = (fn, ...args) => vm.runInContext(fn, ctx)(...args);
  const reset = () => vm.runInContext('ss_.c=null', ctx);
  return { ss, ctx, call, state, cache, reset };
}

module.exports = { createEnv, Sheet, Spreadsheet, penapisNama };
