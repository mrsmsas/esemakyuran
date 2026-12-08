/************************************************************
 * eYuran — Resit.gs
 * Rekod resit bayaran sebenar (No Rujukan Transaksi + tarikh/masa bayaran)
 * daripada eksport MARAeps (fail BAYARAN WC-T1..T4.xlsx), disimpan dalam tab "Resit"
 * dan dipaparkan pada kad pelajar (padanan mengikut No. KP).
 ************************************************************/

const SHEET_RESIT = "Resit";
const RESIT_HEADERS = [
  'No. Rujukan (Resit)', 'Tarikh Bayaran', 'Masa Bayaran', 'No. KP',
  'Tingkatan Semasa Bayaran', 'Jumlah (RM)', 'Nama', 'Jenis Bayaran', 'Fail Sumber'
];
const R = { REF:0, TARIKH:1, MASA:2, KP:3, TING:4, JUMLAH:5, NAMA:6, JENIS:7, FAIL:8 };

// dd/MM/yyyy + HH:mm:ss -> yyyy-MM-dd HH:mm:ss (kunci susunan)
function capMasa_(tarikh, masa) {
  const m = String(tarikh).match(/^(\d\d)\/(\d\d)\/(\d{4})$/);
  return m ? m[3]+'-'+m[2]+'-'+m[1]+' '+masa : '';
}

// ---------- Fungsi tulen (tiada kebergantungan Apps Script, boleh diuji di Node) ----------

// No. KP: buang bukan digit, pulihkan sifar pendahulu yang hilang apabila Excel menyimpannya sebagai nombor.
function normKp_(v) {
  let s = String(v == null ? '' : v).replace(/\D/g, '');
  if (!s) return '';
  while (s.length < 12) s = '0' + s;
  return s;
}

// "4/12/2026 10:50:11 PG" (d/m/yyyy, PG = pagi, PTG = petang) -> {tarikh:'04/12/2026', masa:'10:50:11', cap:'2026-12-04 10:50:11'}
function parseMasaTransaksi_(v) {
  if (v instanceof Date) {
    const tz = (typeof Session !== 'undefined') ? Session.getScriptTimeZone() : 'Asia/Kuala_Lumpur';
    const t = (typeof Utilities !== 'undefined') ? Utilities.formatDate(v, tz, 'dd/MM/yyyy HH:mm:ss') : '';
    const m = t.match(/^(\d\d)\/(\d\d)\/(\d{4}) (\d\d:\d\d:\d\d)$/);
    return m ? { tarikh: m[1]+'/'+m[2]+'/'+m[3], masa: m[4], cap: m[3]+'-'+m[2]+'-'+m[1]+' '+m[4] } : null;
  }
  const m = String(v == null ? '' : v).trim()
    .match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2}):(\d{2})\s*(PG|PTG|AM|PM)?$/i);
  if (!m) return null;
  let h = parseInt(m[4], 10);
  const ap = (m[7] || '').toUpperCase();
  if ((ap === 'PTG' || ap === 'PM') && h < 12) h += 12;
  if ((ap === 'PG'  || ap === 'AM') && h === 12) h = 0;
  const dd = n2_(m[1]), mm = n2_(m[2]), hh = n2_(h);
  return { tarikh: dd+'/'+mm+'/'+m[3], masa: hh+':'+m[5]+':'+m[6], cap: m[3]+'-'+mm+'-'+dd+' '+hh+':'+m[5]+':'+m[6] };
}
function n2_(x) { x = String(x); return x.length < 2 ? '0'+x : x; }

function parseNilai_(v) {
  if (typeof v === 'number') return v;
  const f = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, ''));
  return isNaN(f) ? 0 : f;
}

// Jadual eksport MARAeps (baris 1 = tajuk) -> senarai baris Resit. Baris tanpa rujukan/tarikh/KP dilangkau.
function parseResitRows_(values, namaFail) {
  const out = [], skipped = [];
  if (!values || values.length < 2) return { rows: out, skipped: skipped };
  const hd = values[0].map(x => String(x).trim().toLowerCase());
  const ix = name => hd.findIndex(h => h.indexOf(name) === 0);
  const cRef = ix('no rujukan'), cMasa = ix('masa transaksi'), cJenis = ix('jenis bayaran'),
        cKp = ix('no ic'), cTing = ix('tingkatan'), cNilai = ix('nilai bayaran'), cNama = ix('nama');
  if ([cRef, cMasa, cKp, cNilai].some(c => c < 0)) throw new Error('Format fail tidak dikenali: '+namaFail);

  for (let i = 1; i < values.length; i++) {
    const r = values[i];
    if (r[cRef] === '' || r[cRef] == null) continue;
    const ref = (typeof r[cRef] === 'number') ? String(Math.round(r[cRef])) : String(r[cRef]).trim();
    const t = parseMasaTransaksi_(r[cMasa]);
    const kp = normKp_(r[cKp]);
    if (!ref || !t || !kp) { skipped.push(ref || ('baris '+(i+1))); continue; }
    const row = [];
    row[R.REF] = ref; row[R.TARIKH] = t.tarikh; row[R.MASA] = t.masa; row[R.KP] = kp;
    row[R.NAMA] = cNama >= 0 ? String(r[cNama]).trim() : '';
    row[R.TING] = cTing >= 0 ? String(r[cTing]).trim() : '';
    row[R.JENIS] = cJenis >= 0 ? String(r[cJenis]).trim() : 'Wang Caruman';
    row[R.JUMLAH] = parseNilai_(r[cNilai]);
    row[R.FAIL] = namaFail || '';
    out.push(row);
  }
  return { rows: out, skipped: skipped };
}

// ---------- Import (dijalankan oleh admin dari editor Apps Script) ----------
// Perlu Advanced Service "Drive API" (v3) — sudah diisytiharkan dalam appsscript.json.
// Guna: importResitDariFolder() — folder lalai ialah folder eksport yang dikongsi; boleh tukar ID di bawah.
const RESIT_FOLDER_ID = "1YbAuZ4ODW_lWNm5OKzYx_e3QYLQxsbE0";

function importResitDariFolder(folderId) {
  const folder = DriveApp.getFolderById(folderId || RESIT_FOLDER_ID);
  const files = folder.getFiles();
  const semua = [], laporan = [];
  while (files.hasNext()) {
    const f = files.next();
    if (!/\.xlsx$/i.test(f.getName())) continue;
    // Tukar xlsx -> Google Sheet sementara untuk dibaca, kemudian padam.
    const tmp = Drive.Files.create(
      { name: '~tmp_resit_' + f.getName(), mimeType: 'application/vnd.google-apps.spreadsheet' },
      f.getBlob()
    );
    try {
      const values = SpreadsheetApp.openById(tmp.id).getSheets()[0].getDataRange().getValues();
      const p = parseResitRows_(values, f.getName());
      p.rows.forEach(r => semua.push(r));
      laporan.push(f.getName() + ': ' + p.rows.length + ' baris' + (p.skipped.length ? ', dilangkau ' + p.skipped.length : ''));
    } finally {
      DriveApp.getFileById(tmp.id).setTrashed(true);
    }
  }
  const hasil = simpanResit_(semua);
  laporan.push('Ditambah: ' + hasil.ditambah + ' · Sudah ada (dilangkau): ' + hasil.sudahAda +
               ' · Jumlah: RM ' + hasil.jumlah.toFixed(2));
  Logger.log(laporan.join('\n'));
  return laporan;
}

// Tulis ke tab Resit; rujukan yang sudah ada tidak digandakan (selamat dijalankan berulang kali).
function simpanResit_(rows) {
  const ss = SpreadsheetApp.openById(SS_ID);
  let sh = ss.getSheetByName(SHEET_RESIT);
  if (!sh) {
    sh = ss.insertSheet(SHEET_RESIT);
    sh.getRange(1, 1, 1, RESIT_HEADERS.length).setValues([RESIT_HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sedia = new Set();
    const last = sh.getLastRow();
    if (last > 1) sh.getRange(2, 1, last - 1, 1).getValues().forEach(r => sedia.add(String(r[0])));
    const baru = [], lihat = new Set();
    let jumlah = 0;
    rows.forEach(r => {
      if (sedia.has(r[R.REF]) || lihat.has(r[R.REF])) return;
      lihat.add(r[R.REF]); baru.push(r); jumlah += r[R.JUMLAH];
    });
    if (baru.length) {
      const start = sh.getLastRow() + 1;
      // Format teks pada No. Rujukan, tarikh, masa, No. KP, cap masa supaya tidak ditukar oleh Sheets
      [R.REF, R.TARIKH, R.MASA, R.KP].forEach(c =>
        sh.getRange(start, c + 1, baru.length, 1).setNumberFormat('@'));
      sh.getRange(start, 1, baru.length, RESIT_HEADERS.length).setValues(baru);
    }
    return { ditambah: baru.length, sudahAda: rows.length - baru.length, jumlah: jumlah };
  } finally {
    lock.releaseLock();
  }
}

// ---------- Paparan pada kad ----------
// Semua resit bagi satu No. KP, terkini dahulu.
function getResitByKp_(noKp) {
  const kp = normKp_(noKp);
  if (!kp) return [];
  const sh = SpreadsheetApp.openById(SS_ID).getSheetByName(SHEET_RESIT);
  if (!sh || sh.getLastRow() < 2) return [];
  const found = sh.getRange(2, R.KP + 1, sh.getLastRow() - 1, 1)
    .createTextFinder(kp).matchEntireCell(true).findAll();
  const list = found.map(c => sh.getRange(c.getRow(), 1, 1, RESIT_HEADERS.length).getValues()[0]);
  list.sort((a, b) => capMasa_(b[R.TARIKH], b[R.MASA]).localeCompare(capMasa_(a[R.TARIKH], a[R.MASA])));
  return list.map(r => ({
    noRujukan: String(r[R.REF]), tarikh: String(r[R.TARIKH]), masa: String(r[R.MASA]),
    jenis: String(r[R.JENIS] || 'Wang Caruman'), tingkatan: String(r[R.TING]), jumlah: n(r[R.JUMLAH])
  }));
}
