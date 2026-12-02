/************************************************************
 * Data.gs — Capaian sheet, tab, tetapan, pelajar
 ************************************************************/

function ss_() { if (!ss_.c) ss_.c = SpreadsheetApp.openById(SS_ID); return ss_.c; }

function n(v)  { const f = parseFloat(v); return isNaN(f) ? 0 : f; }
function rnd2_(v) { return Math.round(n(v) * 100) / 100; }
function fmtTarikh(v) {
  if (!v) return '';
  try { return (v instanceof Date) ? Utilities.formatDate(v, Session.getScriptTimeZone(), 'dd/MM/yyyy') : String(v); }
  catch (e) { return String(v); }
}
function normMaktab_(v) { return String(v == null ? '' : v).trim().toUpperCase(); }
// No. KP: digit sahaja; 11 digit (sifar hadapan hilang kerana sel nombor, cth. lahir 2009) dipulihkan kepada 12
function normKp_(v) { const d = String(v == null ? '' : v).replace(/\D/g, ''); return d.length === 11 ? '0' + d : d; }
function fail_(msg, extra) { return Object.assign({ success:false, message:msg }, extra || {}); }

// ---------- Tab ----------
function listTabs_() {
  const names = ss_().getSheets().map(s => s.getName());
  const act = ACTIVE_TABS.filter(t => names.indexOf(t) > -1);
  const arc = names.filter(x => TAMAT_RE.test(x)).sort().reverse();
  return act.concat(arc);
}
function tabLabel_(t) {
  const m = /^F([1-5])$/.exec(t);
  if (m) return 'Tingkatan ' + m[1];
  const a = TAMAT_RE.exec(t);
  return a ? ('Tamat F5 ' + a[1]) : t;
}
function isActiveTab_(t) { return ACTIVE_TABS.indexOf(t) > -1; }
// Indeks slot (0-4) tahun semasa bagi tab aktif F_j  =>  j-1. Tab arkib => -1
function slotSemasa_(t) { const m = /^F([1-5])$/.exec(t); return m ? (parseInt(m[1], 10) - 1) : -1; }

// Senarai tab untuk dropdown ibu bapa (label sahaja, tiada data)
function getTabListPublic() {
  return listTabs_().map(t => ({ key:t, label:tabLabel_(t) }));
}

// ---------- Tetapan ----------
function getSetting_(key, def) {
  const sh = ss_().getSheetByName(SHEET_TETAPAN);
  if (!sh) return def;
  const v = sh.getDataRange().getValues();
  for (let i = 0; i < v.length; i++) if (String(v[i][0]).trim() === key) return (v[i][1] === '' ? def : v[i][1]);
  return def;
}
function setSetting_(key, value) {
  const sh = ss_().getSheetByName(SHEET_TETAPAN);
  const v = sh.getDataRange().getValues();
  for (let i = 0; i < v.length; i++) if (String(v[i][0]).trim() === key) { sh.getRange(i + 1, 2).setValue(value); return; }
  sh.appendRow([key, value]);
}
// Senarai pilihan kadar caruman sebulan (Tetapan PILIHAN_KADAR, cth. "80,100"); staf pilih kadar setiap pelajar daripada senarai ini
function parsePilihanKadar_(v) {
  const a = (Array.isArray(v) ? v : String(v == null ? '' : v).split(/[,;\s]+/)).map(x => String(x).trim()).filter(x => x !== '');
  const out = [];
  a.forEach(x => { const f = Number(x); if (!isFinite(f) || f < 0) throw new Error('Pilihan kadar tidak sah: ' + x); const r = rnd2_(f); if (out.indexOf(r) < 0) out.push(r); });
  return out.sort((x, y) => x - y);
}
function pilihanKadar_() { try { return parsePilihanKadar_(getSetting_('PILIHAN_KADAR', '')); } catch (e) { return []; } }
// Pulang kadar (nombor) atau lontar ralat jika tiada dalam senarai pilihan
function semakKadar_(v) {
  if (v === '' || v == null) throw new Error('Kadar caruman belum dipilih');
  const k = rnd2_(v), senarai = pilihanKadar_();
  if (!(Number(v) >= 0) || isNaN(Number(v))) throw new Error('Kadar caruman tidak sah');
  if (!senarai.length) throw new Error('Senarai pilihan kadar belum diisi di Tetapan');
  if (senarai.indexOf(k) < 0) throw new Error('Kadar RM' + k.toFixed(2) + ' tiada dalam senarai pilihan (Tetapan)');
  return k;
}
// Yuran pendaftaran tetap setahun (Tetapan YURAN_PENDAFTARAN): dikenakan semasa naik tingkatan & import pelajar baharu
function yuranPendaftaran_() { const v = rnd2_(n(getSetting_('YURAN_PENDAFTARAN', 0))); return v > 0 ? v : 0; }
function bulanMula_() { const m = parseInt(getSetting_('BULAN_MULA', 1), 10); return (m >= 1 && m <= 12) ? m : 1; }
function tahunSemasa_() { return parseInt(getSetting_('TAHUN_SEMASA', new Date().getFullYear()), 10); }
function bulanCaruman_() { return n(getSetting_('BULAN_CARUMAN', 11)); }

// ---------- Penapis (filter) pada tab pelajar ----------
// Google Sheets TIDAK menulis ke baris yang disembunyikan oleh penapis (filter). Sheet sebenar ada penapis
// pada lajur NAMA yang menyembunyikan hampir semua pelajar, jadi semua tulisan ke F1–F5 hilang senyap.
// Penyelesaian: buang kriteria penapis sementara, jalankan kerja, kemudian pulihkan kriteria asal.
function tanpaPenapis_(fn) {
  const simpan = [];
  try {
    listTabs_().forEach(t => {
      const sh = ss_().getSheetByName(t), fl = sh && sh.getFilter();
      if (!fl) return;
      const c0 = fl.getRange().getColumn(), nc = fl.getRange().getNumColumns(), k = [];
      for (let c = c0; c < c0 + nc; c++) { const cr = fl.getColumnFilterCriteria(c); if (cr) { k.push([c, cr]); fl.removeColumnFilterCriteria(c); } }
      if (k.length) simpan.push([fl, k]);
    });
    return fn();
  } finally {
    simpan.forEach(([fl, k]) => k.forEach(([c, cr]) => { try { fl.setColumnFilterCriteria(c, cr); } catch (e) { /* kekalkan tanpa penapis jika gagal */ } }));
  }
}

// ---------- Baca tab / cari pelajar ----------
// Blok pelajar = baris 2 hingga sebelum baris pertama yang NAMA kosong.
// Apa-apa di bawah (cth. "JUMLAH PELAJAR T5 = 138", petunjuk warna) bukan pelajar dan tidak disentuh.
function akhirBlok_(values) {
  for (let i = 1; i < values.length; i++) { const x = values[i][COL.NAMA - 1]; if (x === '' || x == null) return i; }
  return values.length;
}
function readTab_(tab) {
  const sheet = ss_().getSheetByName(tab);
  if (!sheet) return null;
  const all = sheet.getDataRange().getValues();
  const values = all.slice(0, akhirBlok_(all));
  return { tab, sheet, values, headers: (values[0] || []).slice(0, LAST_COL) };
}

function cariPelajar_(noMaktab, tabHint) {
  const key = normMaktab_(noMaktab);
  if (!key) return null;
  const tabs = listTabs_();
  const order = (tabHint && tabs.indexOf(tabHint) > -1) ? [tabHint].concat(tabs.filter(t => t !== tabHint)) : tabs;
  for (let k = 0; k < order.length; k++) {
    const t = readTab_(order[k]);
    if (!t) continue;
    for (let i = 1; i < t.values.length; i++) {
      const r = t.values[i];
      if (r[COL.NAMA - 1] && normMaktab_(r[COL.NO_MAKTAB - 1]) === key) {
        return { tab:t.tab, sheet:t.sheet, rowIndex:i + 1, row:r.slice(0, LAST_COL), headers:t.headers };
      }
    }
  }
  return null;
}

// Semua No. Maktab sedia ada (semua tab) — untuk semakan pendua
function semuaNoMaktab_() {
  const set = {};
  listTabs_().forEach(tab => {
    const t = readTab_(tab);
    for (let i = 1; i < t.values.length; i++) {
      const k = normMaktab_(t.values[i][COL.NO_MAKTAB - 1]);
      if (k && t.values[i][COL.NAMA - 1]) set[k] = tab;
    }
  });
  return set;
}

// ---------- Peta data ----------
function mapRow(row, rowIndex, tab, headers) {
  const lab = cols => cols.map(c => headers[c - 1]);
  return {
    rowIndex, tab, tabLabel: tabLabel_(tab), aktif: isActiveTab_(tab),
    sheetName: tab,
    tingkatan: row[COL.TINGKATAN_COL - 1] || (isActiveTab_(tab) ? tab.slice(1) : '5'),
    labelTahunYuran: lab(TYR),
    labelTahunCaruman: lab(TCR),
    slotSemasa: slotSemasa_(tab),
    maklumatDiri: {
      nama: row[COL.NAMA - 1], bantuanPend: row[COL.BANTUAN - 1], noKp: row[COL.NO_KP - 1],
      noMaktab: row[COL.NO_MAKTAB - 1], noAkaun: row[COL.NO_AKAUN - 1], kategori: row[COL.KATEGORI - 1],
      tarikhDaftar: fmtTarikh(row[COL.TARIKH_DAFTAR - 1]), kelas: row[COL.KELAS - 1], guru: row[COL.GURU - 1]
    },
    yuran: {
      kadarCaruman: n(row[COL.KADAR - 1]),
      kadarCaruman2026: n(row[COL.KADAR - 1]),
      tgrYuran: TYR.map(c => n(row[c - 1])),
      jmlTgrYuran: n(row[COL.JML_TGK_YUR - 1]),
      tgrCaruman: TCR.map(c => n(row[c - 1])),
      jmlCarumanPatut: n(row[COL.JML_CARUMAN_PATUT - 1]),
      bayaranSemasa: n(row[COL.BAYARAN_SEMASA - 1]),
      bayaran2026: n(row[COL.BAYARAN_SEMASA - 1]),
      jmlTgrCaruman: n(row[COL.JML_TGK_CARUMAN - 1]),
      baki: n(row[COL.BAKI - 1])
    }
  };
}

// ---------- Tambahan (alamat & telefon) — tab pilihan, tidak mengubah susun atur F1–F5 ----------
function tambahanMap_() {
  const sh = ss_().getSheetByName(SHEET_TAMBAHAN);
  const map = {};
  if (!sh) return map;
  const v = sh.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) { const k = normMaktab_(v[i][0]); if (k) map[k] = { alamat:String(v[i][1] || ''), telefon:String(v[i][2] || '') }; }
  return map;
}
function setTambahan_(noMaktab, alamat, telefon) {
  const key = normMaktab_(noMaktab);
  if (!key || (!alamat && !telefon)) return;
  const ss = ss_();
  let sh = ss.getSheetByName(SHEET_TAMBAHAN);
  if (!sh) { sh = ss.insertSheet(SHEET_TAMBAHAN); sh.appendRow(['No. Maktab', 'Alamat tetap', 'No. telefon']); }
  sh.getRange(1, 1, 1, 1).setNumberFormat('@');
  const v = sh.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) {
    if (normMaktab_(v[i][0]) === key) {
      if (alamat != null) sh.getRange(i + 1, 2).setValue(alamat);
      if (telefon != null) sh.getRange(i + 1, 3).setValue(telefon);
      return;
    }
  }
  sh.appendRow([key, alamat || '', telefon || '']);
}

// ---------- Audit ----------
function audit_(oleh, tindakan, rujukan, sebelum, selepas) {
  const ss = ss_();
  let sh = ss.getSheetByName(SHEET_AUDIT);
  if (!sh) { sh = ss.insertSheet(SHEET_AUDIT); sh.appendRow(['Tarikh','Oleh','Tindakan','Rujukan','Sebelum','Selepas']); }
  const j = v => (v == null || v === '') ? '' : (typeof v === 'string' ? v : JSON.stringify(v));
  sh.appendRow([new Date(), oleh, tindakan, rujukan, j(sebelum), j(selepas)]);
}

// ---------- Senarai pelajar (admin) ----------
// tabFilter: '' = semua tab aktif, 'TAMAT' = semua arkib, atau nama tab tertentu
function getAllStudents(token, tabFilter) {
  requireRole_(token, [ROLE_ADMIN, ROLE_KERANI]);
  const tabs = listTabs_();
  let keys;
  if (!tabFilter) keys = tabs.filter(isActiveTab_);
  else if (tabFilter === 'TAMAT') keys = tabs.filter(t => !isActiveTab_(t));
  else keys = tabs.indexOf(tabFilter) > -1 ? [tabFilter] : [];
  const list = [];
  const tam = tambahanMap_();
  keys.forEach(tab => {
    const t = readTab_(tab);
    for (let i = 1; i < t.values.length; i++) {
      if (!t.values[i][COL.NAMA - 1]) continue;
      const st = mapRow(t.values[i].slice(0, LAST_COL), i + 1, tab, t.headers);
      const x = tam[normMaktab_(st.maklumatDiri.noMaktab)];
      st.maklumatDiri.alamat = x ? x.alamat : ''; st.maklumatDiri.telefon = x ? x.telefon : '';
      list.push(st);
    }
  });
  return list;
}

function getTabListAdmin(token) {
  requireRole_(token, [ROLE_ADMIN, ROLE_KERANI]);
  return getTabListPublic();
}

function getTahunSemasa(token) {
  requireRole_(token, [ROLE_ADMIN, ROLE_KERANI]);
  return { tahun:tahunSemasa_(), bulan:bulanCaruman_(), mula:bulanMula_() };
}
