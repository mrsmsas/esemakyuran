/************************************************************
 * Util.gs — Fungsi bantu, audit, tetapan
 ************************************************************/

function ss_() { if (!ss_.c) ss_.c = SpreadsheetApp.openById(SS_ID); return ss_.c; }

function normMaktab_(v) { return String(v == null ? '' : v).trim().toUpperCase(); }
// No. KP: digit sahaja. 11 digit (sifar hadapan hilang kerana sel nombor) dipulihkan kepada 12.
function normKp_(v) { const d = String(v == null ? '' : v).replace(/\D/g, ''); return d.length === 11 ? '0' + d : d; }
function fail_(msg, extra) { return Object.assign({ success:false, message:msg }, extra || {}); }

// Perbandingan masa tetap (elak bocor maklumat melalui masa tindak balas)
function samaSelamat_(a, b) {
  a = String(a); b = String(b);
  let d = a.length ^ b.length;
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}

// ---------- Tetapan (tab Tetapan: kunci di A, nilai di B) ----------
function getSetting_(key, def) {
  const sh = ss_().getSheetByName(SHEET_TETAPAN);
  if (!sh) return def;
  const v = sh.getDataRange().getValues();
  for (let i = 0; i < v.length; i++) if (String(v[i][0]).trim() === key) return (v[i][1] === '' ? def : v[i][1]);
  return def;
}
function setSetting_(key, value) {
  const ss = ss_();
  const sh = ss.getSheetByName(SHEET_TETAPAN) || ss.insertSheet(SHEET_TETAPAN);
  const v = sh.getDataRange().getValues();
  for (let i = 0; i < v.length; i++) if (String(v[i][0]).trim() === key) { sh.getRange(i + 1, 2).setValue(value); return; }
  sh.appendRow([key, value]);
}
function jadiBoolean_(v) { return v === true || /^(true|on|ya|1)$/i.test(String(v).trim()); }

// Suis akses ibu bapa. TERTUTUP secara lalai: jika tetapan tiada atau tidak difahami, akses ditolak.
function aksesIbubapaAktif_() { return jadiBoolean_(getSetting_('AKSES_IBUBAPA', false)); }

// ---------- Audit ----------
function audit_(oleh, tindakan, rujukan, sebelum, selepas) {
  const ss = ss_();
  let sh = ss.getSheetByName(SHEET_AUDIT);
  if (!sh) { sh = ss.insertSheet(SHEET_AUDIT); sh.appendRow(['Tarikh','Oleh','Tindakan','Rujukan','Sebelum','Selepas']); }
  const j = v => (v == null || v === '') ? '' : (typeof v === 'string' ? v : JSON.stringify(v));
  sh.appendRow([new Date(), oleh, tindakan, rujukan, j(sebelum), j(selepas)]);
}

// ---------- Penapis (filter) pada tab pelajar ----------
// Google Sheets TIDAK menulis ke baris yang disembunyikan oleh penapis. Sheet sebenar ada penapis pada lajur NAMA
// yang menyembunyikan ramai pelajar, jadi tulisan boleh hilang senyap. Buang kriteria sementara, jalankan kerja, pulihkan.
function tanpaPenapis_(fn) {
  const simpan = [];
  try {
    ACTIVE_TABS.forEach(t => {
      const sh = ss_().getSheetByName(t), fl = sh && sh.getFilter && sh.getFilter();
      if (!fl) return;
      const c0 = fl.getRange().getColumn(), nc = fl.getRange().getNumColumns(), k = [];
      for (let c = c0; c < c0 + nc; c++) { const cr = fl.getColumnFilterCriteria(c); if (cr) { k.push([c, cr]); fl.removeColumnFilterCriteria(c); } }
      if (k.length) simpan.push([fl, k]);
    });
    return fn();
  } finally {
    simpan.forEach(([fl, k]) => k.forEach(([c, cr]) => { try { fl.setColumnFilterCriteria(c, cr); } catch (e) { /* biar tanpa penapis jika gagal dipulihkan */ } }));
  }
}

// Senarai pilihan kadar caruman sebulan (Tetapan PILIHAN_KADAR, cth. "0,60,80,100"). Kosong = sebarang nilai 0–1000.
function parsePilihanKadar_(v) {
  const out = [];
  String(v == null ? '' : v).split(/[,;\s]+/).forEach(x => { if (x === '') return; const f = parseFloat(x); if (!isNaN(f) && f >= 0 && f <= 1000 && out.indexOf(Math.round(f * 100) / 100) < 0) out.push(Math.round(f * 100) / 100); });
  return out.sort((a, b) => a - b);
}
function pilihanKadar_() { return parsePilihanKadar_(getSetting_('PILIHAN_KADAR', '')); }
