// Tiruan ringkas Apps Script + Sheets untuk menguji logik v3
const vm = require('vm'), fs = require('fs'), path = require('path'), crypto = require('crypto');

class Range {
  constructor(sh, r, c, nr, nc) { Object.assign(this, { sh, r, c, nr, nc }); }
  getValues() { const o = []; for (let i = 0; i < this.nr; i++) { const row = []; for (let j = 0; j < this.nc; j++) { const v = (this.sh.v[this.r - 1 + i] || [])[this.c - 1 + j]; row.push(v === undefined ? '' : v); } o.push(row); } return o; }
  getValue() { return this.getValues()[0][0]; }
  getColumn() { return this.c; } getNumColumns() { return this.nc; } getRow() { return this.r; }
  setValues(a) { a.forEach((row, i) => row.forEach((x, j) => new Range(this.sh, this.r + i, this.c + j, 1, 1).setValue(x))); return this; }
  setNumberFormat() { return this; }
  setValue(x) { const R = this.r - 1, C = this.c - 1; if (this.sh._tersembunyi && this.sh._tersembunyi(R)) return this;   // baris tersembunyi oleh penapis: tulisan hilang senyap (seperti Sheets sebenar)
    while (this.sh.v.length <= R) this.sh.v.push([]); const row = this.sh.v[R]; while (row.length < C) row.push(''); row[C] = x; return this; }
}
class Sheet {
  constructor(name) { this.name = name; this.v = []; }
  getName() { return this.name; }
  getLastRow() { return this.v.length; }
  getMaxRows() { return 1000; }
  getDataRange() { const w = Math.max(1, ...this.v.map(r => r.length)); return new Range(this, 1, 1, Math.max(1, this.v.length), w); }
  getRange(r, c, nr = 1, nc = 1) { return new Range(this, r, c, nr, nc); }
  appendRow(a) { this.v.push(a.slice()); }
  insertRowsAfter(r, k) { for (let i = 0; i < k; i++) this.v.splice(r, 0, []); return this; }
  deleteRow(r) { this.v.splice(r - 1, 1); }
  deleteRows(r, k) { this.v.splice(r - 1, k); }
  getFilter() { return this.filter || null; }
  _tersembunyi(R) { if (!this.filter || R < 1) return false; const row = this.v[R] || []; return Object.keys(this.filter.k).some(c => this.filter.k[c].getHiddenValues().indexOf(String(row[c - 1])) > -1); }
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
  getName() { return 'UJIAN'; }
  getSheets() { return this.sheets; }
  getSheetByName(n) { return this.sheets.find(s => s.name === n) || null; }
  insertSheet(n) { const s = new Sheet(n); this.sheets.push(s); return s; }
}

function createEnv() {
  const ss = new Spreadsheet(), cache = new Map();
  const g = { __salinan: [],
    console, Math, JSON, Date, parseInt, parseFloat, isNaN, Object, Array, String, Number, RegExp, Error,
    SpreadsheetApp: { openById: () => ss },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (a, s) => Array.from(crypto.createHash('sha256').update(s, 'utf8').digest()).map(b => b > 127 ? b - 256 : b),
      getUuid: () => crypto.randomUUID()
    },
    DriveApp: { getFileById: () => { if (g.__driveGagal) throw new Error('Tiada akses Drive'); return { getBlob: () => { throw new Error('tiada'); }, makeCopy: n => { g.__salinan.push(n); return { getId: () => 'salinan1', getUrl: () => 'http://salinan' }; } }; } },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    CacheService: { getScriptCache: () => ({ get: k => cache.has(k) ? cache.get(k) : null, put: (k, v) => cache.set(k, v), remove: k => cache.delete(k) }) }
  };
  const ctx = vm.createContext(g);
  const dir = path.join(__dirname, '..');
  const src = ['Config', 'Util', 'Pelajar', 'Kewangan', 'Bayaran', 'Surat', 'Laporan', 'Pengurusan', 'Naik', 'Pelancaran', 'Auth', 'Code'].map(f => fs.readFileSync(path.join(dir, f + '.gs'), 'utf8')).join('\n;\n');
  vm.runInContext(src, ctx, { filename: 'v3.gs' });
  const kini = new Date(2026, 11, 20, 10, 0, 0);   // masa sistem ujian (boleh diubah: env.setMasa(new Date(...)))
  g.__kini = kini; vm.runInContext('var __masa = new Date(2026, 11, 20, 10, 0, 0); sekarang_ = function () { return __masa; };', ctx);
  const setMasa = d => { g.__masaBaru = d; vm.runInContext('__masa = __masaBaru', ctx); };
  const call = (fn, ...args) => JSON.parse(JSON.stringify(vm.runInContext(fn, ctx)(...args)));  // elak beza 'realm' vm
  const callRaw = (fn, ...args) => vm.runInContext(fn, ctx)(...args);
  return { ss, call, callRaw, cache, ctx, setMasa, g };
}

// Data ujian: dua pelajar rekaan (bukan data sebenar)
function bina(opts = {}) {
  const env = createEnv(), ss = env.ss;
  const head = new Array(26).fill(''); head[0] = 'NAMA'; head[2] = 'NO KP'; head[3] = 'NO MAKTAB';
  const baris = (nama, kp, maktab, kelas) => { const r = new Array(26).fill(''); r[0] = nama; r[2] = kp; r[3] = maktab; r[8] = kelas; return r; };
  const f1 = ss.insertSheet('F1'); f1.appendRow(head);
  f1.appendRow(baris('ALI BIN ABU', 100101010101, 'M0101', '1 A'));    // KP nombor 12 digit
  f1.appendRow(baris('SITI BINTI HASSAN', '09-0202-02-0202', 'M0102', '1 B'));
  f1.appendRow(new Array(26).fill(''));                                 // baris kosong = akhir blok
  f1.appendRow(baris('JUMLAH PELAJAR = 2', '', 'M9999', ''));           // di bawah blok: mesti diabaikan
  const f2 = ss.insertSheet('F2'); f2.appendRow(head);
  const adm = ss.insertSheet('Admin');
  adm.appendRow(['Nama', 'Username', 'Kata laluan', 'Peranan']);
  adm.appendRow(['Pn Admin', 'admin1', 'kataLamaTeksBiasa', 'Admin']);
  adm.appendRow(['En Kerani', 'kerani1', 'kerani-pass-1', 'Kerani']);
  adm.appendRow(['En Bendahari', 'bendahari1', 'bendahari-pass-1', 'Bendahari']);
  adm.appendRow(['Peranan Pelik', 'pelik1', 'pelik-pass-1', 'superuser']);
  if (opts.akses !== undefined) { const t = ss.insertSheet('Tetapan'); t.appendRow(['TAHUN_SEMASA', 2026]); t.appendRow(['AKSES_IBUBAPA', opts.akses]); }
  return env;
}

module.exports = { createEnv, bina, penapisNama };
