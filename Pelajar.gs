/************************************************************
 * Pelajar.gs — Tambah / edit / import pelajar, tetapan (Admin sahaja)
 ************************************************************/

const TEMPLATE_HEAD = ['NAMA','NO. KP','NO. MAKTAB','NO. AKAUN','BANTUAN PENDIDIKAN','KATEGORI','TARIKH DAFTAR','TINGKATAN','KELAS','GURU HOMEROOM','KADAR CARUMAN SEBULAN','YURAN PENDAFTARAN','ALAMAT TETAP','NO. TELEFON'];

function getTemplateCsv(token) {
  requireRole_(token, [ROLE_ADMIN]);
  return TEMPLATE_HEAD.join(',') + '\n' +
    'CONTOH NAMA BIN CONTOH,100101010101,AK270001,331700000000,TIADA,-,05/01/2027,1,1 BERLIAN,CIKGU CONTOH,80,,"NO 1 JALAN CONTOH, 33000 KUALA KANGSAR",0191234567\n';
}

// ---------- Tetapan ----------
function getTetapan(token) {
  requireRole_(token, [ROLE_ADMIN]);
  return { tahun:tahunSemasa_(), bulan:bulanCaruman_(), mula:bulanMula_(), pilihanKadar:pilihanKadar_(), yuranPendaftaran:yuranPendaftaran_() };
}
// Admin & Kerani: senarai pilihan kadar untuk dropdown
function getPilihanKadar(token) { requireRole_(token, [ROLE_ADMIN, ROLE_KERANI]); return pilihanKadar_(); }

function simpanTetapan(token, t) {
  const s = requireRole_(token, [ROLE_ADMIN]);
  const sh = ss_().getSheetByName(SHEET_TETAPAN);
  if (!sh) return fail_('Tab "Tetapan" tiada. Jalankan Sediakan Sistem dahulu.');
  const bulan = n(t.bulan);
  if (!(bulan >= 1 && bulan <= 12)) return fail_('Bilangan bulan caruman mesti antara 1 dan 12.');
  const sebelum = getTetapan(token);
  const mula = (t.mula === '' || t.mula == null) ? bulanMula_() : parseInt(t.mula, 10);
  if (!(mula >= 1 && mula <= 12)) return fail_('Bulan mula caruman mesti antara 1 dan 12.');
  let pilihan = null;
  if (t.pilihanKadar != null) {
    try { pilihan = parsePilihanKadar_(t.pilihanKadar); } catch (e) { return fail_(e.message); }
    if (!pilihan.length) return fail_('Senarai pilihan kadar tidak boleh kosong.');
  }
  let yuran = null;
  if (t.yuranPendaftaran != null && String(t.yuranPendaftaran).trim() !== '') {
    yuran = Number(t.yuranPendaftaran);
    if (isNaN(yuran) || yuran < 0) return fail_('Yuran pendaftaran mesti nombor 0 atau lebih.');
    yuran = rnd2_(yuran);
  }
  sh.getRange(2, 2).setValue(bulan);
  setSetting_('BULAN_MULA', mula);
  if (pilihan) setSetting_('PILIHAN_KADAR', pilihan.join(','));
  if (yuran !== null) setSetting_('YURAN_PENDAFTARAN', yuran);
  audit_(s.username, 'TETAPAN', 'Tetapan', sebelum, getTetapan(token));
  return { success:true, message:'Tetapan disimpan.' };
}

// ---------- Pengesahan ----------
const EDIT_FIELDS = { nama:COL.NAMA, bantuan:COL.BANTUAN, noKp:COL.NO_KP, noAkaun:COL.NO_AKAUN, kategori:COL.KATEGORI, tarikhDaftar:COL.TARIKH_DAFTAR, kelas:COL.KELAS, guru:COL.GURU, kadar:COL.KADAR };

function cleanStr_(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); }

// Pulang { ok:true, data } atau { ok:false, errors:[..] }
function validateRow_(r, existing, seen) {
  const e = [];
  const d = {
    nama: cleanStr_(r.nama).toUpperCase(), noKp: String(r.noKp == null ? '' : r.noKp).replace(/[\s-]/g, ''),
    noMaktab: normMaktab_(r.noMaktab), noAkaun: cleanStr_(r.noAkaun), bantuan: cleanStr_(r.bantuan) || 'TIADA',
    kategori: cleanStr_(r.kategori) || '-', tarikhDaftar: cleanStr_(r.tarikhDaftar),
    tingkatan: parseInt(r.tingkatan, 10) || 1, kelas: cleanStr_(r.kelas), guru: cleanStr_(r.guru).toUpperCase(),
    kadar: (r.kadar === '' || r.kadar == null) ? '' : n(r.kadar), yuranDaftar: (r.yuranDaftar === '' || r.yuranDaftar == null) ? yuranPendaftaran_() : n(r.yuranDaftar),
    alamat: cleanStr_(r.alamat), telefon: cleanStr_(r.telefon)
  };
  if (!d.nama) e.push('Nama kosong');
  if (!d.noMaktab) e.push('No. Maktab kosong');
  else if (!/^[A-Z0-9]{4,12}$/.test(d.noMaktab)) e.push('No. Maktab tidak sah (' + d.noMaktab + ')');
  if (!/^\d{12}$/.test(d.noKp)) e.push('No. KP mesti 12 digit');
  if (!(d.tingkatan >= 1 && d.tingkatan <= 5)) e.push('Tingkatan mesti 1–5');
  if (d.kadar === '') e.push('Kadar caruman kosong (pilih daripada senarai kadar)');
  else { try { d.kadar = semakKadar_(d.kadar); } catch (err) { e.push(err.message); } }
  if (d.yuranDaftar < 0) e.push('Yuran pendaftaran tidak sah');
  if (d.noMaktab) {
    if (existing && existing[d.noMaktab]) e.push('No. Maktab sudah wujud (tab ' + existing[d.noMaktab] + ')');
    if (seen[d.noMaktab]) e.push('No. Maktab berulang dalam fail (baris ' + seen[d.noMaktab] + ')');
  }
  return e.length ? { ok:false, errors:e } : { ok:true, data:d };
}

function semakImport_(rows) {
  const existing = semuaNoMaktab_();
  const seen = {}, ok = [], errors = [];
  rows.forEach((r, i) => {
    const res = validateRow_(r, existing, seen);
    const baris = i + 1;
    if (res.ok) {
      seen[res.data.noMaktab] = baris;
      ok.push(res.data);
    } else {
      errors.push({ baris, nama:cleanStr_(r.nama), mesej:res.errors.join('; ') });
      const k = normMaktab_(r.noMaktab); if (k && !seen[k]) seen[k] = baris;
    }
  });
  return { ok, errors };
}

// Dry-run: tiada apa ditulis
function semakImport(token, rows) {
  requireRole_(token, [ROLE_ADMIN]);
  if (!rows || !rows.length) return fail_('Tiada data untuk disemak.');
  if (rows.length > 600) return fail_('Maksimum 600 baris sekali import.');
  const r = semakImport_(rows);
  return { success:true, jumlah:rows.length, sah:r.ok.length, ralat:r.errors, bolehImport:r.errors.length === 0 };
}

// Baris seterusnya selepas blok pelajar. Jika ada kandungan di bawah blok (jumlah/petunjuk),
// satu baris disisip supaya kandungan itu ditolak ke bawah dan jarak kosong dikekalkan.
function nextRow_(sheet) {
  const v = sheet.getDataRange().getValues();
  const last = akhirBlok_(v);                 // bil. baris (termasuk tajuk) dalam blok = baris terakhir pelajar
  if (sheet.getLastRow() > last) sheet.insertRowsAfter(last, 1);
  return last + 1;
}

// Formula baris (Q, W, X, Y, Z) + formula slot tahun semasa
function setRowFormulas_(sheet, r, tab, asasBayaran) {
  sheet.getRange(r, COL.JML_TGK_YUR).setFormula('=SUM(L' + r + ':P' + r + ')');
  sheet.getRange(r, COL.JML_CARUMAN_PATUT).setFormula('=K' + r + '*Tetapan!$B$2');
  sheet.getRange(r, COL.BAYARAN_SEMASA).setFormula(formulaBayaran_(r, asasBayaran));
  sheet.getRange(r, COL.JML_TGK_CARUMAN).setFormula('=SUM(R' + r + ':V' + r + ')');
  sheet.getRange(r, COL.BAKI).setFormula('=W' + r + '-X' + r);
  const s = slotSemasa_(tab);
  if (s >= 0) sheet.getRange(r, TCR[s]).setFormula('=MAX(0,W' + r + '-X' + r + ')');
}

function tulisPelajar_(d) {
  const tab = 'F' + d.tingkatan;
  const sheet = ss_().getSheetByName(tab);
  if (!sheet) throw new Error('Tab ' + tab + ' tiada.');
  const r = nextRow_(sheet);
  sheet.getRange(r, 3, 1, 3).setNumberFormat('@');                       // No. KP, No. Maktab, No. Akaun sebagai teks
  sheet.getRange(r, COL.NAMA, 1, 10).setValues([[d.nama, d.bantuan, d.noKp, d.noMaktab, d.noAkaun, d.kategori, d.tarikhDaftar, d.tingkatan, d.kelas, d.guru]]);
  sheet.getRange(r, COL.KADAR).setValue(d.kadar);
  sheet.getRange(r, COL.TYR_1, 1, 5).setValues([[0, 0, 0, 0, 0]]);
  sheet.getRange(r, COL.TCR_1, 1, 5).setValues([[0, 0, 0, 0, 0]]);
  const s = slotSemasa_(tab);
  if (d.yuranDaftar > 0) sheet.getRange(r, TYR[s]).setValue(d.yuranDaftar);
  setRowFormulas_(sheet, r, tab, 0);
  setTambahan_(d.noMaktab, d.alamat, d.telefon);
  return { tab, rowIndex:r };
}

// Dibalut: penapis (filter) dibuang sementara supaya tulisan ke F1–F5 tidak hilang (lihat tanpaPenapis_)
function importPelajar() { const a = arguments; return tanpaPenapis_(() => importPelajarAsal_.apply(null, a)); }
function importPelajarAsal_(token, rows) {
  const s = requireRole_(token, [ROLE_ADMIN]);
  if (!rows || !rows.length) return fail_('Tiada data untuk diimport.');
  if (rows.length > 600) return fail_('Maksimum 600 baris sekali import.');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const r = semakImport_(rows);                 // semak semula di server (jangan percaya pelayar)
    if (r.errors.length) return fail_('Import dibatalkan: ' + r.errors.length + ' baris bermasalah. Tiada data ditulis.', { ralat:r.errors });
    const kiraan = {};
    r.ok.forEach(d => { const w = tulisPelajar_(d); kiraan[w.tab] = (kiraan[w.tab] || 0) + 1; });
    audit_(s.username, 'IMPORT_PELAJAR', r.ok.length + ' pelajar', '', kiraan);
    return { success:true, message:r.ok.length + ' pelajar berjaya diimport.', kiraan };
  } catch (err) {
    return fail_('Ralat: ' + err.message);
  } finally { lock.releaseLock(); }
}

function tambahPelajar(token, obj) { return importPelajar(token, [obj]); }

// Dibalut: penapis (filter) dibuang sementara supaya tulisan ke F1–F5 tidak hilang (lihat tanpaPenapis_)
function kemasKiniPelajar() { const a = arguments; return tanpaPenapis_(() => kemasKiniPelajarAsal_.apply(null, a)); }
function kemasKiniPelajarAsal_(token, tab, noMaktab, perubahan) {
  const s = requireRole_(token, [ROLE_ADMIN]);
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const f = cariPelajar_(noMaktab, tab);
    if (!f) return fail_('Pelajar tidak dijumpai.');
    const sebelum = {}, selepas = {};
    Object.keys(perubahan || {}).forEach(k => {
      if (!EDIT_FIELDS[k]) return;
      let v = perubahan[k];
      if (k === 'noKp') { v = String(v).replace(/[\s-]/g, ''); if (!/^\d{12}$/.test(v)) throw new Error('No. KP mesti 12 digit'); }
      else if (k === 'kadar') { if (rnd2_(v) === rnd2_(f.row[COL.KADAR - 1])) return; v = semakKadar_(v); }
      else if (k === 'nama' || k === 'guru') { v = cleanStr_(v).toUpperCase(); if (k === 'nama' && !v) throw new Error('Nama kosong'); }
      else v = cleanStr_(v);
      const col = EDIT_FIELDS[k];
      sebelum[k] = f.row[col - 1]; selepas[k] = v;
      if (col === COL.NO_KP || col === COL.NO_AKAUN) f.sheet.getRange(f.rowIndex, col).setNumberFormat('@');
      f.sheet.getRange(f.rowIndex, col).setValue(v);
    });
    if (perubahan && (perubahan.alamat != null || perubahan.telefon != null)) {
      const al = perubahan.alamat != null ? cleanStr_(perubahan.alamat) : null, te = perubahan.telefon != null ? cleanStr_(perubahan.telefon) : null;
      const tm = tambahanMap_()[normMaktab_(noMaktab)] || { alamat:'', telefon:'' };
      sebelum.alamat = tm.alamat; sebelum.telefon = tm.telefon; selepas.alamat = al != null ? al : tm.alamat; selepas.telefon = te != null ? te : tm.telefon;
      setTambahan_(noMaktab, al, te);
    }
    if (!Object.keys(selepas).length) return fail_('Tiada perubahan.');
    audit_(s.username, 'EDIT_PELAJAR', f.tab + ' ' + normMaktab_(noMaktab), sebelum, selepas);
    const again = cariPelajar_(noMaktab, f.tab);
    const stu = mapRow(again.row, again.rowIndex, again.tab, again.headers);
    const tx = tambahanMap_()[normMaktab_(noMaktab)];
    stu.maklumatDiri.alamat = tx ? tx.alamat : ''; stu.maklumatDiri.telefon = tx ? tx.telefon : '';
    return { success:true, message:'Maklumat dikemas kini.', student:stu };
  } catch (err) {
    return fail_('Ralat: ' + err.message);
  } finally { lock.releaseLock(); }
}

// Admin & Kerani: tetapkan kadar caruman sebulan seorang pelajar (dropdown; mesti dalam senarai pilihan Tetapan)
// Dibalut: penapis (filter) dibuang sementara supaya tulisan ke F1–F5 tidak hilang (lihat tanpaPenapis_)
function tetapkanKadar() { const a = arguments; return tanpaPenapis_(() => tetapkanKadarAsal_.apply(null, a)); }
function tetapkanKadarAsal_(token, tab, noMaktab, kadar) {
  const s = requireRole_(token, [ROLE_ADMIN, ROLE_KERANI]);
  if (!isActiveTab_(String(tab))) return fail_('Kadar hanya boleh ditukar bagi pelajar aktif (F1–F5).');
  let k;
  try { k = semakKadar_(kadar); } catch (e) { return fail_(e.message); }
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const f = cariPelajar_(noMaktab, tab);
    if (!f || f.tab !== tab) return fail_('Pelajar tidak dijumpai.');
    const lama = n(f.row[COL.KADAR - 1]);
    if (rnd2_(lama) !== k) {
      f.sheet.getRange(f.rowIndex, COL.KADAR).setValue(k);
      audit_(s.username, 'KADAR_PELAJAR', tab + ' ' + normMaktab_(noMaktab), { kadar:lama }, { kadar:k });
    }
    const again = cariPelajar_(noMaktab, tab);
    const stu = mapRow(again.row, again.rowIndex, again.tab, again.headers);
    const tx = tambahanMap_()[normMaktab_(noMaktab)];
    stu.maklumatDiri.alamat = tx ? tx.alamat : ''; stu.maklumatDiri.telefon = tx ? tx.telefon : '';
    return { success:true, message:'Kadar ' + normMaktab_(noMaktab) + ' ditetapkan RM' + k.toFixed(2) + ' sebulan.', student:stu };
  } catch (err) {
    return fail_('Ralat: ' + err.message);
  } finally { lock.releaseLock(); }
}

// Kemas kini kelas & homeroom secara pukal selepas naik tingkatan: [{noMaktab, kelas, guru}]
// Dibalut: penapis (filter) dibuang sementara supaya tulisan ke F1–F5 tidak hilang (lihat tanpaPenapis_)
function kemasKiniKelasPukal() { const a = arguments; return tanpaPenapis_(() => kemasKiniKelasPukalAsal_.apply(null, a)); }
function kemasKiniKelasPukalAsal_(token, rows) {
  const s = requireRole_(token, [ROLE_ADMIN]);
  if (!rows || !rows.length) return fail_('Tiada data.');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const tidak = [];
    let ok = 0;
    rows.forEach(r => {
      const f = cariPelajar_(r.noMaktab, null);
      if (!f || !isActiveTab_(f.tab)) { tidak.push(String(r.noMaktab)); return; }
      if (r.kelas != null && cleanStr_(r.kelas) !== '') f.sheet.getRange(f.rowIndex, COL.KELAS).setValue(cleanStr_(r.kelas));
      if (r.guru != null && cleanStr_(r.guru) !== '') f.sheet.getRange(f.rowIndex, COL.GURU).setValue(cleanStr_(r.guru).toUpperCase());
      ok++;
    });
    audit_(s.username, 'KELAS_PUKAL', ok + ' pelajar', '', { tidakDijumpai:tidak.length });
    return { success:true, message:ok + ' pelajar dikemas kini.' + (tidak.length ? ' Tidak dijumpai/bukan aktif: ' + tidak.join(', ') : ''), tidakDijumpai:tidak };
  } catch (err) {
    return fail_('Ralat: ' + err.message);
  } finally { lock.releaseLock(); }
}
