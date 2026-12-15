/************************************************************
 * eYuran — MRSM Sultan Azlan Shah
 * Code.gs — Backend utama
 ************************************************************/

// ============ KONFIGURASI ============
const SS_ID       = "10qOiqPFwkYkHk60zYb_wRv2Bo79HEEKz7iTGIcBf_1k";
const SHEET_ADMIN = "Admin";
const SHEET_LOG   = "Log Transaksi";
const SHEET_LEJAR = "Lejar";   // rekod bayaran (ID, Tarikh, Nama, No. Maktab, Tab, Jenis, Slot, Jumlah, Catatan, Oleh, Status, Tarikh Batal)

const SHEET_TINGKATAN = {
  F1: 'f1', F2: 'f2', F3: 'f3', F4: 'f4', F5: 'f5'
};
const SHEET_NAMES = Object.keys(SHEET_TINGKATAN);

// ---- Letterhead PDF ----
const LOGO_FILE_ID      = "1RJziSnp4Q7htfunUumpgFV0ofKL9e6Y3"; // Logo MRSM (kanan atas)
const LOGO_JATA_FILE_ID = "1G-g26VFAdyItRQ-ZJXh5d_PBscj8KtFV"; // Jata Negara (kiri)
const LOGO_MARA_FILE_ID = "P1NeEwsx_7EuwPG82ynbduzyi0BV33hT36"; // Logo MARA (kanan atas)
const SCHOOL_NAME    = "MRSM SULTAN AZLAN SHAH";
const SCHOOL_ADDRESS = "KM 13, Jalan Kuala Kangsar - Gerik, 33020 Kuala Kangsar, Perak";
const SCHOOL_TEL     = "05-7524900";
const SCHOOL_FAKS    = "05-7524901";
const SCHOOL_WEB     = "www.mara.gov.my";
const PENGETUA_NAMA  = "KHAIRIL AZRI BIN MOHD HABIBOLLAH";
const PENGETUA_JAWATAN = "Pengetua\nMaktab Rendah Sains MARA\nSultan Azlan Shah";
const EMEL_CARUMAN   = "caruman@mrsmsultanazlanshah.edu.my";
const PIC_NAMA       = "Pn. Siti Zuraidah";
const PIC_TEL        = "05-752 4900";

// ---- Peta lajur tetap (A–Z) ----
const COL = {
  NAMA:1, BANTUAN:2, NO_KP:3, NO_MAKTAB:4, NO_AKAUN:5,
  KATEGORI:6, TARIKH_DAFTAR:7, TINGKATAN_COL:8, KELAS:9, GURU:10,
  YURAN_2026:11,                 // K
  TYR_1:12, TYR_2:13, TYR_3:14, TYR_4:15, TYR_5:16,  // L–P (Tunggakan Yuran Pendaftaran per tahun)
  JML_TGK_YUR:17,                // Q — Jumlah Tunggakan Yuran Pendaftaran
  TCR_1:18, TCR_2:19, TCR_3:20, TCR_4:21, TCR_5:22,  // R–V (Tunggakan Caruman per tahun)
  JML_CARUMAN_PATUT:23,          // W — Jumlah Bayaran Caruman (Jan-Nov) 2026
  BAYARAN_2026:24,               // X
  JML_TGK_CARUMAN:25,            // Y — Jumlah Tunggakan Caruman
  BAKI:26                        // Z ✅
};
const LAST_COL = 26;
const ROW_START = 2;

// ============ ENTRY POINT ============
function doGet(e) {
  return HtmlService.createTemplateFromFile('Login')
    .evaluate()
    .setTitle('eYuran — MRSM Sultan Azlan Shah')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

// ============ AUTH: IBU BAPA ============
function loginParent(sheetName, idInput) {
  idInput = String(idInput || '').trim();
  if (!idInput) return { success:false, message:'Sila masukkan No. Maktab.' };
  if (!SHEET_TINGKATAN[sheetName]) return { success:false, message:'Sila pilih tingkatan yang sah.' };

  try {
    const ss    = SpreadsheetApp.openById(SS_ID);
    const sheet = ss.getSheetByName(SHEET_TINGKATAN[sheetName]);
    if (!sheet) return { success:false, message:'Tab "'+SHEET_TINGKATAN[sheetName]+'" tidak dijumpai.' };

    // Baca header baris 1 untuk dapatkan label tahun lajur L–P dan R–V
    const headers = sheet.getRange(1, 1, 1, LAST_COL).getValues()[0];

    let rowIndex = findRowByCol(sheet, COL.NO_MAKTAB, idInput);
    if (!rowIndex) rowIndex = findRowByCol(sheet, COL.NO_KP, idInput);
    if (!rowIndex) return {
      success:false,
      message:'Maklumat tidak dijumpai dalam '+SHEET_TINGKATAN[sheetName]+'. Sila semak No. Maktab / Tingkatan.'
    };

    const row = sheet.getRange(rowIndex, 1, 1, LAST_COL).getValues()[0];
    const student = mapRow(row, rowIndex, sheetName, headers);
    student.rekod = getRekodBayaran_(student.maklumatDiri.noMaktab);
    return { success:true, role:'parent', student: student };

  } catch(err) {
    return { success:false, message:'Ralat sistem: '+err.message };
  }
}

// ============ REKOD BAYARAN (LEJAR) ============
const JENIS_LABEL = {
  CARUMAN_SEMASA:'Wang Caruman', CARUMAN_2026:'Wang Caruman',
  TGR_CARUMAN:'Tunggakan Wang Caruman', TGR_YURAN:'Tunggakan Yuran Pendaftaran'
};
function parseTarikh_(v) {
  if (v instanceof Date) return v;
  const m = String(v||'').match(/(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})/);
  return m ? new Date(Number(m[3]), Number(m[2])-1, Number(m[1])) : null;
}
// Rekod bayaran aktif seorang pelajar (baru dahulu). Catatan dalaman tidak didedahkan.
function getRekodBayaran_(noMaktab) {
  noMaktab = String(noMaktab||'').trim().toUpperCase();
  const sh = SpreadsheetApp.openById(SS_ID).getSheetByName(SHEET_LEJAR);
  if (!noMaktab || !sh || sh.getLastRow() < 2) return [];
  const rows = sh.getRange(2, 1, sh.getLastRow()-1, 12).getValues();
  const out = [];
  rows.forEach(r => {
    if (String(r[3]).trim().toUpperCase() !== noMaktab) return;
    if (String(r[10]).trim().toUpperCase() !== 'AKTIF') return;
    const d = parseTarikh_(r[1]);
    out.push({
      ts: d ? d.getTime() : 0,
      tarikh: d ? Utilities.formatDate(d, Session.getScriptTimeZone(), 'dd/MM/yyyy') : String(r[1]||''),
      tahun: d ? d.getFullYear() : '',
      jenis: JENIS_LABEL[r[5]] || String(r[5]||''),
      jumlah: n(r[7])
    });
  });
  out.sort((a,b) => b.ts - a.ts);
  return out;
}
function logLejar_(nama, noMaktab, tab, jenis, jumlah, catatan, admin) {
  const ss = SpreadsheetApp.openById(SS_ID);
  const sh = ss.getSheetByName(SHEET_LEJAR);
  if (!sh) return;
  const jenisLejar = (jenis === 'CARUMAN_2026') ? 'CARUMAN_SEMASA' : jenis;
  sh.appendRow([Utilities.getUuid(),
    Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy'),
    nama, noMaktab, tab, jenisLejar, '', jumlah, catatan||'', admin||'Admin', 'AKTIF', '']);
}

// ============ AUTH: ADMIN ============
function loginAdmin(username, password) {
  username = String(username||'').trim();
  const sheet = SpreadsheetApp.openById(SS_ID).getSheetByName(SHEET_ADMIN);
  if (!sheet) return { success:false, message:'Tab "Admin" tidak dijumpai.' };
  const data = sheet.getDataRange().getValues();
  for (let i=1; i<data.length; i++) {
    const r = data[i];
    if (String(r[1]).trim()===username && String(r[2]).trim()===String(password).trim()) {
      const admin = { nama:r[0], username:r[1], peranan:r[3]||'Admin' };
      return { success:true, role:'admin', token:createAdminSession_(admin), admin:admin };
    }
  }
  return { success:false, message:'Username atau kata laluan salah.' };
}

// ============ HELPER CARIAN ============
function findRowByCol(sheet, colIndex, value) {
  const letter = colToLetter(colIndex);
  const found  = sheet.getRange(letter+'2:'+letter)
    .createTextFinder(value).matchEntireCell(true).matchCase(false).findNext();
  return found ? found.getRow() : null;
}
function colToLetter(col) {
  let l=''; while(col>0){ l=String.fromCharCode(65+(col-1)%26)+l; col=Math.floor((col-1)/26); } return l;
}

// ============ MAP DATA ============
function mapRow(row, rowIndex, sheetName, headers) {
  // Label tahun untuk lajur L–P (Tunggakan Yuran Pendaftaran) & R–V (Tunggakan Caruman)
  const labTYR = [
    headers[COL.TYR_1-1], headers[COL.TYR_2-1], headers[COL.TYR_3-1],
    headers[COL.TYR_4-1], headers[COL.TYR_5-1]
  ];
  const labTCR = [
    headers[COL.TCR_1-1], headers[COL.TCR_2-1], headers[COL.TCR_3-1],
    headers[COL.TCR_4-1], headers[COL.TCR_5-1]
  ];

  const idx2026 = labTCR.findIndex(l => String(l).indexOf('2026') > -1);
  const semasa  = idx2026 > -1 ? n(row[COL.TCR_1-1+idx2026]) : 0;

  return {
    rowIndex, sheetName,
    tingkatan: row[COL.TINGKATAN_COL-1] || SHEET_TINGKATAN[sheetName],
    labelTahunYuran:  labTYR,   // e.g. ['2022','2023','2024','2025','2026']
    labelTahunCaruman: labTCR,
    maklumatDiri: {
      nama:         row[COL.NAMA-1],
      bantuanPend:  row[COL.BANTUAN-1],
      noKp:         row[COL.NO_KP-1],
      noMaktab:     row[COL.NO_MAKTAB-1],
      noAkaun:      row[COL.NO_AKAUN-1],
      kategori:     row[COL.KATEGORI-1],
      tarikhDaftar: fmtTarikh(row[COL.TARIKH_DAFTAR-1]),
      kelas:        row[COL.KELAS-1],
      guru:         row[COL.GURU-1]
    },
    yuran: {
      kadarCaruman2026: n(row[COL.YURAN_2026-1]),
      // Tunggakan Yuran Pendaftaran per tahun (L–P)
      tgrYuran: [
        n(row[COL.TYR_1-1]), n(row[COL.TYR_2-1]), n(row[COL.TYR_3-1]),
        n(row[COL.TYR_4-1]), n(row[COL.TYR_5-1])
      ],
      jmlTgrYuran: n(row[COL.JML_TGK_YUR-1]),     // Q
      // Tunggakan Caruman per tahun (R–V)
      tgrCaruman: [
        n(row[COL.TCR_1-1]), n(row[COL.TCR_2-1]), n(row[COL.TCR_3-1]),
        n(row[COL.TCR_4-1]), n(row[COL.TCR_5-1])
      ],
      jmlCarumanPatut: n(row[COL.JML_CARUMAN_PATUT-1]),  // W
      bayaran2026:     n(row[COL.BAYARAN_2026-1]),        // X
      // Y = jumlah keseluruhan termasuk tahun lalu. Tunggakan tahun lalu = Y tolak lajur tahun 2026.
      jmlTgrCaruman:   n(row[COL.JML_TGK_CARUMAN-1]),
      tgrSemasa:       semasa,
      tgrTahunLalu:    Math.max(0, n(row[COL.JML_TGK_CARUMAN-1]) - semasa),
      // Z: hanya bermakna jika negatif (lebihan bayaran); selainnya diabaikan.
      lebihan:         Math.max(0, -n(row[COL.BAKI-1])),
      baki:            n(row[COL.BAKI-1])                 // Z ✅
    }
  };
}
function n(v)  { const f=parseFloat(v); return isNaN(f)?0:f; }
function fmtTarikh(v) {
  if (!v) return '';
  try { return (v instanceof Date) ? Utilities.formatDate(v, Session.getScriptTimeZone(),'dd/MM/yyyy') : String(v); }
  catch(e){ return String(v); }
}

// ============ ADMIN: SEMUA PELAJAR ============
function getAllStudents(token, sheetFilter) {
  requireAdmin_(token);
  if (sheetFilter && !SHEET_TINGKATAN[sheetFilter]) return [];
  const ss   = SpreadsheetApp.openById(SS_ID);
  const keys = sheetFilter ? [sheetFilter] : SHEET_NAMES;
  const list = [];
  keys.forEach(key => {
    const sheet = ss.getSheetByName(SHEET_TINGKATAN[key]);
    if (!sheet) return;
    const all     = sheet.getDataRange().getValues();
    const headers = all[0];
    for (let i=1; i<all.length; i++) {
      if (!all[i][COL.NAMA-1]) continue;
      // Langkau baris footer/ringkasan (cth. "JUMLAH PELAJAR T1 = 115"): hanya lajur A berisi.
      if (!all[i][COL.NO_AKAUN-1] && !all[i][COL.KELAS-1] && !all[i][COL.TINGKATAN_COL-1]) continue;
      list.push(mapRow(all[i], i+1, key, headers));
    }
  });
  return list;
}

// ============ ADMIN: REKOD BAYARAN ============
function rekodBayaran(token, sheetName, rowIndex, jenis, tahunIdx, jumlah, catatan) {
  const admin = requireAdmin_(token);
  const namaAdmin = admin.nama;   // diambil dari sesi server, bukan dari pelayar
  jumlah = n(jumlah);
  if (jumlah<=0) return { success:false, message:'Jumlah bayaran tidak sah.' };
  if (!SHEET_TINGKATAN[sheetName]) return { success:false, message:'Tingkatan tidak sah.' };
  rowIndex = parseInt(rowIndex, 10);
  if (!(rowIndex >= ROW_START)) return { success:false, message:'Rekod tidak sah.' };
  tahunIdx = parseInt(tahunIdx, 10);
  if (jenis !== 'CARUMAN_2026' && !(tahunIdx >= 0 && tahunIdx <= 4)) {
    return { success:false, message:'Tempoh tahun tidak sah.' };
  }

  const sheet = SpreadsheetApp.openById(SS_ID).getSheetByName(SHEET_TINGKATAN[sheetName]);
  if (!sheet) return { success:false, message:'Tab tidak dijumpai.' };

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    if (jenis==='CARUMAN_2026') {
      const semasa = n(sheet.getRange(rowIndex, COL.BAYARAN_2026).getValue());
      const baru   = semasa + jumlah;
      sheet.getRange(rowIndex, COL.BAYARAN_2026).setValue(baru);
      const w = n(sheet.getRange(rowIndex, COL.JML_CARUMAN_PATUT).getValue());
      sheet.getRange(rowIndex, COL.BAKI).setValue(w - baru);

      // Kemas kini tunggakan caruman tahun semasa (lajur R–V yang tajuknya mengandungi "2026")
      // dan jumlah tunggakan (Y), supaya surat notis & penapis tunggakan turut berkurang.
      const tcr  = [COL.TCR_1,COL.TCR_2,COL.TCR_3,COL.TCR_4,COL.TCR_5];
      const hdr  = sheet.getRange(1, 1, 1, LAST_COL).getValues()[0];
      const col2026 = tcr.filter(c => String(hdr[c-1]).indexOf('2026') > -1)[0];
      if (col2026) {
        sheet.getRange(rowIndex, col2026).setValue(Math.max(0, w - baru));
        let jml = 0;
        tcr.forEach(c => { jml += n(sheet.getRange(rowIndex, c).getValue()); });
        sheet.getRange(rowIndex, COL.JML_TGK_CARUMAN).setValue(jml);
      }

    } else if (jenis==='TGR_YURAN') {
      // tahunIdx 0–4 → lajur TYR_1..TYR_5
      const colTarget = [COL.TYR_1,COL.TYR_2,COL.TYR_3,COL.TYR_4,COL.TYR_5][tahunIdx];
      const allCols   = [COL.TYR_1,COL.TYR_2,COL.TYR_3,COL.TYR_4,COL.TYR_5];
      kurang(sheet, rowIndex, colTarget, COL.JML_TGK_YUR, allCols, jumlah);

    } else if (jenis==='TGR_CARUMAN') {
      const colTarget = [COL.TCR_1,COL.TCR_2,COL.TCR_3,COL.TCR_4,COL.TCR_5][tahunIdx];
      const allCols   = [COL.TCR_1,COL.TCR_2,COL.TCR_3,COL.TCR_4,COL.TCR_5];
      kurang(sheet, rowIndex, colTarget, COL.JML_TGK_CARUMAN, allCols, jumlah);

    } else {
      return { success:false, message:'Jenis bayaran tidak dikenali.' };
    }

    logBayaran(sheet.getRange(rowIndex,COL.NAMA).getValue(),
      sheet.getRange(rowIndex,COL.NO_MAKTAB).getValue(),
      SHEET_TINGKATAN[sheetName], jenis, tahunIdx, jumlah, catatan, namaAdmin);
    logLejar_(sheet.getRange(rowIndex,COL.NAMA).getValue(), sheet.getRange(rowIndex,COL.NO_MAKTAB).getValue(),
      sheetName, jenis, jumlah, catatan, namaAdmin);

    const headers = sheet.getRange(1,1,1,LAST_COL).getValues()[0];
    const rowBaru = sheet.getRange(rowIndex,1,1,LAST_COL).getValues()[0];
    return { success:true, message:'Bayaran berjaya direkod.', student: mapRow(rowBaru, rowIndex, sheetName, headers) };

  } catch(err) {
    return { success:false, message:'Ralat: '+err.message };
  } finally {
    lock.releaseLock();
  }
}

function kurang(sheet, rowIndex, colTarget, colJumlah, allCols, bayar) {
  const semasa = n(sheet.getRange(rowIndex, colTarget).getValue());
  const baru   = Math.max(0, semasa - bayar);
  sheet.getRange(rowIndex, colTarget).setValue(baru);
  let jumlah = 0;
  allCols.forEach(c => {
    jumlah += (c===colTarget) ? baru : n(sheet.getRange(rowIndex,c).getValue());
  });
  sheet.getRange(rowIndex, colJumlah).setValue(jumlah);
}

function logBayaran(nama, noMaktab, tingkatan, jenis, tahunIdx, jumlah, catatan, admin) {
  const ss = SpreadsheetApp.openById(SS_ID);
  let log = ss.getSheetByName(SHEET_LOG);
  if (!log) {
    log = ss.insertSheet(SHEET_LOG);
    log.appendRow(['Tarikh','Nama','No. Maktab','Tingkatan','Jenis','Indeks Tahun','Jumlah (RM)','Catatan','Oleh']);
  }
  log.appendRow([new Date(), nama, noMaktab, tingkatan, jenis, tahunIdx, jumlah, catatan||'', admin||'Admin']);
}

// ============ PDF ============
function generateStatementPDF(sheetName, rowIndex) {
  try {
    const sheet = SpreadsheetApp.openById(SS_ID).getSheetByName(SHEET_TINGKATAN[sheetName]);
    if (!sheet) return { success:false, message:'Tab tidak dijumpai.' };
    const headers = sheet.getRange(1,1,1,LAST_COL).getValues()[0];
    const row     = sheet.getRange(rowIndex,1,1,LAST_COL).getValues()[0];
    if (!row[COL.NAMA-1]) return { success:false, message:'Rekod tidak dijumpai.' };

    const student  = mapRow(row, rowIndex, sheetName, headers);
    const logoMrsm = getLogoB64();
    const logoJata = getJataB64();
    const logoMara = getMaraB64();
    const html     = buildPDF(student, logoMrsm, logoJata, logoMara);
    const pdfBlob  = Utilities.newBlob(html,'text/html').getAs('application/pdf');
    const filename = 'Notis_Tunggakan_'+student.maklumatDiri.noMaktab+'.pdf';
    pdfBlob.setName(filename);
    return { success:true, filename, base64: Utilities.base64Encode(pdfBlob.getBytes()) };
  } catch(err) {
    return { success:false, message:'Ralat PDF: '+err.message };
  }
}

// Logo dibenamkan sebagai thumbnail kecil (bukan fail asal ~1 MB) kerana ia diulang dalam setiap surat.
// Fail asal 874 KB + 270 KB menjadikan PDF berkelompok terlalu besar untuk penukar HTML->PDF Google.
function getImageB64_(fileId) {
  if (!fileId) return '';
  const cache = CacheService.getScriptCache();
  const ck = 'img_' + fileId;
  try {
    const hit = cache.get(ck);
    if (hit) return hit;
  } catch (e) {}
  try {
    const file = DriveApp.getFileById(fileId);
    let blob = file.getThumbnail();          // ~220px, ringan dan cukup untuk kop surat
    if (!blob) blob = file.getBlob();        // jika tiada thumbnail, guna fail asal
    const out = 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes());
    if (out.length < 90000) { try { cache.put(ck, out, 21600); } catch (e) {} }   // had CacheService 100 KB
    return out;
  } catch (e) { return ''; }
}
function getLogoB64() { return getImageB64_(LOGO_FILE_ID); }       // Logo MRSM (kanan atas)
function getJataB64() { return getImageB64_(LOGO_JATA_FILE_ID); }  // Jata Negara (kiri)
function getMaraB64() { return getImageB64_(LOGO_MARA_FILE_ID); }  // Logo MARA (ID semasa tidak sah, dilangkau senyap)

// Escape HTML untuk data dari sheet sebelum dimasukkan ke dalam surat
function h_(v) {
  return String(v == null ? '' : v)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// CSS surat. Surat berbilang halaman: setiap .surat dipisahkan dengan page-break.
function buildPDFCss_() {
  return `
  @page { size:A4 portrait; margin:1.2cm 1.8cm 1.2cm 1.8cm; }
  html, body { margin:0; padding:0; font-family:Arial,sans-serif; font-size:9.5pt; color:#000; }
  .surat { page-break-after:always; }
  .surat.akhir { page-break-after:auto; }

  /* KOP SURAT */
  table.kop { width:100%; border-collapse:collapse; border-bottom:2.5px solid #000; padding-bottom:6px; margin-bottom:4px; }
  td.kop-jata  { width:75px; vertical-align:middle; text-align:center; }
  td.kop-teks  { vertical-align:middle; text-align:left; padding:0 8px; }
  td.kop-teks .nm  { font-size:11.5pt; font-weight:bold; margin:0 0 1px; }
  td.kop-teks .caw { font-size:10pt; font-weight:bold; margin:0 0 2px; }
  td.kop-teks .alm { font-size:8.5pt; line-height:1.45; }
  td.kop-kanan { width:195px; vertical-align:top; text-align:right; }
  .logo-kanan  { text-align:right; margin-bottom:4px; }
  .tel-tbl     { margin-left:auto; font-size:8pt; line-height:1.6; border-collapse:collapse; }
  .tel-tbl td  { padding:0 1px; vertical-align:top; }
  .tel-tbl td:first-child { white-space:nowrap; min-width:64px; }

  /* RUJ & TARIKH */
  .ruj { text-align:right; font-size:9pt; line-height:1.7; margin:6px 0 8px; }

  /* BADAN */
  .tuan   { font-size:9.5pt; margin:0 0 4px; }
  .tajuk  { font-weight:bold; text-decoration:underline; font-size:10pt; display:block; margin:6px 0 6px; }
  table.info { border:none; border-collapse:collapse; margin-bottom:6px; }
  table.info td { padding:1.5px 0; font-size:9.5pt; vertical-align:top; }
  table.info td:nth-child(1) { width:140px; }
  table.info td:nth-child(2) { width:14px; }
  p.isi { font-size:9.5pt; text-align:justify; margin:4px 0; line-height:1.6; }

  /* JADUAL TUNGGAKAN */
  table.jadual { width:100%; border-collapse:collapse; margin:6px 0 8px; font-size:9pt; }
  table.jadual th { border:1px solid #000; padding:4px 6px; text-align:center; background:#d9d9d9; font-weight:bold; font-size:8.5pt; }
  table.jadual td { border:1px solid #000; padding:4px 6px; text-align:center; font-size:9pt; }
  table.jadual td:first-child { text-align:left; }
  td.jumlah { font-weight:bold; }

  /* SLOGAN & TTD */
  .slogan { margin:6px 0 3px; font-size:9.5pt; line-height:1.7; }
  .ttd    { margin-top:10px; font-size:9.5pt; line-height:1.6; }
  .ruang-ttd { height:38px; }
  .nama-pengetua { font-weight:bold; }

  /* FOOTER — di hujung setiap surat (bukan fixed, supaya muncul pada setiap halaman) */
  .footer {
    margin-top:14px; border-top:1px solid #bbb; padding-top:4px;
    text-align:center; font-size:7pt; color:#555; font-style:italic; line-height:1.6;
  }`;
}

// Satu surat (satu pelajar). akhir=true untuk surat terakhir (tiada page-break selepasnya).
function buildLetterBody_(student, imgs, tarikh, akhir) {
  const md = student.maklumatDiri;
  const y  = student.yuran;
  const fmt = v => Number(v||0).toFixed(2);

  const imgJata = imgs.jata ? `<img src="${imgs.jata}" style="height:65px;width:auto">` : '';
  const imgMrsm = imgs.mrsm ? `<img src="${imgs.mrsm}" style="height:38px;width:auto;margin-left:5px">` : '';
  const imgMara = imgs.mara ? `<img src="${imgs.mara}" style="height:38px;width:auto;margin-left:5px">` : '';

  return `<div class="surat${akhir ? ' akhir' : ''}">

<table class="kop">
  <tr>
    <td class="kop-jata">${imgJata}</td>
    <td class="kop-teks">
      <div class="nm">MAKTAB RENDAH SAINS MARA</div>
      <div class="caw">Sultan Azlan Shah</div>
      <div class="alm">KM 13, Jalan Kuala Kangsar &ndash; Gerik<br>33020 Kuala Kangsar, Perak</div>
    </td>
    <td class="kop-kanan">
      <div class="logo-kanan">${imgMrsm}${imgMara}</div>
      <table class="tel-tbl">
        <tr><td>Tel</td><td>: ${SCHOOL_TEL}</td></tr>
        <tr><td>Faks</td><td>: ${SCHOOL_FAKS}</td></tr>
        <tr><td>Laman Web</td><td>: ${SCHOOL_WEB}</td></tr>
      </table>
    </td>
  </tr>
</table>

<div class="ruj">
  Ruj. No &nbsp;: MRSMSAS.700-4/3/10 ( )<br>
  Tarikh &nbsp;&nbsp;&nbsp;: ${tarikh}
</div>

<p class="tuan">Tuan / Puan,</p>

<span class="tajuk">NOTIS TUNGGAKAN BAYARAN YURAN PELAJAR</span>

<table class="info">
  <tr><td>NAMA PELAJAR</td><td>:</td><td><b>${h_(md.nama)||'-'}</b></td></tr>
  <tr><td>HOMEROOM</td><td>:</td><td>${h_(md.guru)||'-'}</td></tr>
  <tr><td>NO. AKAUN</td><td>:</td><td>${h_(md.noAkaun)||'-'}</td></tr>
</table>

<p class="isi">Perkara di atas dengan segala hormatnya adalah dirujuk.</p>

<p class="isi">2.&nbsp;&nbsp;&nbsp;&nbsp;Adalah dimaklumkan bahawa yuran anak tuan / puan mempunyai tunggakan seperti berikut:;</p>

<table class="jadual">
  <thead>
    <tr>
      <th>JENIS YURAN</th>
      <th>JUMLAH TUNGGAKAN (RM)</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Wang Caruman</td>
      <td class="jumlah">${fmt(y.jmlTgrCaruman)}</td>
    </tr>
    <tr>
      <td>Pendaftaran</td>
      <td class="jumlah">${fmt(y.jmlTgrYuran)}</td>
    </tr>${y.lebihan > 0 ? `
    <tr>
      <td>Lebihan Bayaran</td>
      <td class="jumlah">${fmt(y.lebihan)}</td>
    </tr>` : ''}
  </tbody>
</table>

<p class="isi">3.&nbsp;&nbsp;&nbsp;&nbsp;Pihak kami memohon jasa baik tuan / puan untuk membuat pembayaran seperti jumlah yang dinyatakan di atas menggunakan aplikasi MARAeps atau laman sesawang <b>www.bayar.maraeps.my</b> atau tunai di mana-mana kaunter MARA yang berhampiran <b>sebelum 1 Januari 2027</b>.</p>

<p class="isi">4.&nbsp;&nbsp;&nbsp;&nbsp;Sekiranya tuan/puan telah membuat pembayaran tersebut, sila serahkan bukti pembayaran / salinan resit dan emel ke: <b>${EMEL_CARUMAN}</b> beserta nama dan tingkatan untuk direkodkan. Sila hubungi <b>${PIC_NAMA}</b> di talian ${PIC_TEL}, sekiranya tuan / puan memerlukan penerangan lanjut.</p>

<p class="isi">Sekian, terima kasih.</p>

<div class="slogan">
  <b>&ldquo;MALAYSIA MADANI&rdquo;</b><br>
  <b>&ldquo;BERKHIDMAT UNTUK NEGARA&rdquo;</b><br>
  <b>&ldquo;LUAR BANDAR SEJAHTERA&rdquo;</b>
</div>

<div class="ttd">
  Saya yang menjalankan amanah,<br>
  <div class="ruang-ttd"></div>
  <div class="nama-pengetua">${PENGETUA_NAMA}</div>
  Pengetua<br>
  Maktab Rendah Sains MARA<br>
  Sultan Azlan Shah
</div>

<div class="footer">
  NOTIS INI ADALAH CETAKAN KOMPUTER DAN TIDAK MEMERLUKAN TANDATANGAN<br>
  SILA ABAIKAN NOTIS INI JIKA TELAH MEMBUAT PEMBAYARAN<br>
  NOTIS INI TIDAK TERMASUK TUNGGAKAN BAYARAN YURAN KOPERASI DAN MUAFAKAT (SEKIRANYA ADA)
</div>

</div>`;
}

function wrapLetters_(bodyHtml) {
  return '<!DOCTYPE html><html><head><meta charset="utf-8"><style>' + buildPDFCss_() + '</style></head><body>' + bodyHtml + '</body></html>';
}

// Surat tunggal (digunakan oleh ibu bapa dan butang "PDF" per pelajar)
function buildPDF(student, logoMrsm, logoJata, logoMara) {
  const tarikh = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd MMM yyyy');
  const imgs = { mrsm:logoMrsm, jata:logoJata, mara:logoMara };
  return wrapLetters_(buildLetterBody_(student, imgs, tarikh, true));
}

// ============ ADMIN: CETAK SURAT BERKELOMPOK ============
// Satu PDF, satu helaian setiap pelajar. Had setiap panggilan supaya tidak melebihi had masa/saiz.
const BULK_MAX = 40;

function generateBulkNoticePDF(token, items, label) {
  try {
    requireAdmin_(token);
    if (!items || !items.length) return { success:false, message:'Tiada pelajar dipilih.' };
    if (items.length > BULK_MAX) return { success:false, message:'Maksimum '+BULK_MAX+' pelajar bagi satu fail PDF.' };

    const ss = SpreadsheetApp.openById(SS_ID);
    const cache = {};           // data setiap tab dibaca sekali sahaja
    const students = [];
    const skipped  = [];

    items.forEach(it => {
      const key = String(it.sheetName||'');
      if (!SHEET_TINGKATAN[key]) { skipped.push(it.noMaktab||'?'); return; }
      if (!cache[key]) {
        const sh = ss.getSheetByName(SHEET_TINGKATAN[key]);
        if (!sh) { cache[key] = null; }
        else {
          const all = sh.getDataRange().getValues();
          cache[key] = { values: all, headers: all[0] };
        }
      }
      const c = cache[key];
      const ri = parseInt(it.rowIndex, 10);
      if (!c || !(ri >= ROW_START) || ri > c.values.length) { skipped.push(it.noMaktab||'?'); return; }
      const row = c.values[ri-1];
      // Pastikan baris masih milik pelajar yang sama (data mungkin telah disusun semula)
      if (!row[COL.NAMA-1] || String(row[COL.NO_MAKTAB-1]).trim() !== String(it.noMaktab||'').trim()) {
        skipped.push(it.noMaktab||'?'); return;
      }
      students.push(mapRow(row.slice(0, LAST_COL), ri, key, c.headers.slice(0, LAST_COL)));
    });

    if (!students.length) return { success:false, message:'Tiada rekod sah untuk dicetak. Sila muat semula senarai.' };

    const imgs   = { mrsm:getLogoB64(), jata:getJataB64(), mara:getMaraB64() };
    const tarikh = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd MMM yyyy');
    const body   = students.map((s, i) => buildLetterBody_(s, imgs, tarikh, i === students.length-1)).join('');

    const pdfBlob = Utilities.newBlob(wrapLetters_(body), 'text/html').getAs('application/pdf');
    const safe    = String(label||'Notis').replace(/[^A-Za-z0-9_-]/g,'_').slice(0,60);
    const filename = 'Notis_Tunggakan_'+safe+'.pdf';
    pdfBlob.setName(filename);
    return { success:true, filename, count:students.length, skipped, base64: Utilities.base64Encode(pdfBlob.getBytes()) };

  } catch(err) {
    return { success:false, message:'Ralat PDF: '+err.message };
  }
}

// ============ SESI ADMIN (semakan di server) ============
const SESSION_TTL_SEC = 6 * 60 * 60;   // 6 jam (had maksimum CacheService)

function createAdminSession_(admin) {
  const token = Utilities.getUuid() + Utilities.getUuid().replace(/-/g,'');
  CacheService.getScriptCache().put('adm_'+token, JSON.stringify(admin), SESSION_TTL_SEC);
  return token;
}

function requireAdmin_(token) {
  const raw = token ? CacheService.getScriptCache().get('adm_'+String(token)) : null;
  if (!raw) throw new Error('Sesi tamat atau tidak sah. Sila log masuk semula.');
  return JSON.parse(raw);
}
