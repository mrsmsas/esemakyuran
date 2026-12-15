/************************************************************
 * Bayaran.gs — Tab "Bayaran": rekod manual, muat naik fail transaksi (CSV), batal
 * Semua fungsi awam disemak peranan di pelayan. Muat naik disemak semula di pelayan semasa disimpan
 * (pelayan tidak mempercayai pratonton daripada pelayar).
 ************************************************************/

const MUAT_NAIK_MAKS = 5000;
const SYARAT_LAJUR = ['trx_ref', 'trx_time', 'kod_bayaran', 'student_id', 'sum_val'];

// ---------- Tab Bayaran ----------
function tabBayaran_() {
  const ss = ss_();
  let sh = ss.getSheetByName(SHEET_BAYARAN);
  if (!sh) {
    sh = ss.insertSheet(SHEET_BAYARAN);
    sh.appendRow(BAYARAN_HEAD);
    // Rujukan, No. KP, No. Maktab = teks (elak nombor panjang jadi notasi saintifik / sifar hadapan hilang)
    [BYR.RUJUKAN, BYR.NO_KP, BYR.NO_MAKTAB].forEach(c => sh.getRange(2, c, Math.max(1, sh.getMaxRows() - 1), 1).setNumberFormat('@'));
  }
  return sh;
}

// Baca semua baris Bayaran sekali. aktif: { noMaktab: [bayaran] }; rujukan: { rujukan: [status,...] }
function bacaBayaranMap_() {
  const out = { aktif: {}, rujukan: {}, baris: [] };
  const sh = ss_().getSheetByName(SHEET_BAYARAN);
  if (!sh) return out;
  const v = sh.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) {
    const r = v[i];
    const status = String(r[BYR.STATUS - 1]).trim().toUpperCase(), ruj = String(r[BYR.RUJUKAN - 1] || '').trim(), mk = normMaktab_(r[BYR.NO_MAKTAB - 1]);
    const b = { id:String(r[BYR.ID - 1]), rowIndex:i + 1, rujukan:ruj, tarikh:parseTarikh_(r[BYR.TARIKH_BAYAR - 1]), jenis:String(r[BYR.JENIS - 1] || '').trim().toUpperCase(),
                sen:sen_(r[BYR.JUMLAH - 1]), status, noMaktab:mk, kumpulan:String(r[BYR.KUMPULAN - 1] || ''), sumber:String(r[BYR.SUMBER - 1] || ''), catatan:String(r[BYR.CATATAN - 1] || ''),
                oleh:String(r[BYR.OLEH - 1] || ''), rekod:parseTarikh_(r[BYR.TARIKH_REKOD - 1]) };
    out.baris.push(b);
    if (ruj) (out.rujukan[ruj] = out.rujukan[ruj] || []).push(status);
    if (status === STATUS_AKTIF && mk) (out.aktif[mk] = out.aktif[mk] || []).push(b);
  }
  return out;
}

// ---------- Padanan pelajar mengikut No. KP ----------
function indeksKp_() {
  const idx = {};
  senaraiTab_().forEach(tab => {
    const t = bacaTab_(tab);
    if (!t) return;
    for (let i = 1; i < t.values.length; i++) {
      const r = t.values[i], kp = normKp_(r[COL.NO_KP - 1]);
      if (kp.length < 6) continue;
      (idx[kp] = idx[kp] || []).push({ tab, rowIndex:i + 1, noMaktab:normMaktab_(r[COL.NO_MAKTAB - 1]), nama:String(r[COL.NAMA - 1] || '').trim(), kp });
    }
  });
  return idx;
}
const topengKp_ = kp => kp ? '••••••••' + String(kp).slice(-4) : '';
const normNama_ = v => String(v || '').replace(/\s+/g, ' ').trim().toUpperCase();

// ---------- Tarikh + masa dalam fail transaksi: "15/12/2026 2:55:42 PTG" ----------
function parseTarikhMasa_(v) {
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
  const m = String(v == null ? '' : v).trim().match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(PTG|PG|PM|AM)?)?$/i);
  if (!m) return null;
  let h = m[4] ? Number(m[4]) : 0; const mn = m[5] ? Number(m[5]) : 0, sc = m[6] ? Number(m[6]) : 0, ap = (m[7] || '').toUpperCase();
  if ((ap === 'PTG' || ap === 'PM') && h < 12) h += 12;
  if ((ap === 'PG' || ap === 'AM') && h === 12) h = 0;
  const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), h, mn, sc);
  // tolak tarikh mustahil (cth. 31/02 melimpah ke bulan lain)
  return (isNaN(d.getTime()) || d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[1]) || h > 23 || mn > 59 || sc > 59) ? null : d;
}
function nilaiLajur_(baris, kunci) {
  for (const k in baris) if (String(k).trim().toLowerCase() === kunci) return baris[k];
  return undefined;
}

// ---------- Semak baris fail transaksi (digunakan oleh pratonton DAN simpan) ----------
// Status: BARU | SEBELUM_ASAS | PENDUA | TIADA_PADANAN | KP_BERGANDA | KOD_TAK_DIKENALI | TARIKH_TAK_SAH | JUMLAH_TAK_SAH | JUMLAH_TAK_SEPADAN
function semakFail_(rows) {
  if (!Array.isArray(rows) || !rows.length) return { ralat:'Fail kosong.' };
  if (rows.length > MUAT_NAIK_MAKS) return { ralat:'Terlalu banyak baris (maksimum ' + MUAT_NAIK_MAKS + ' setiap muat naik). Pecahkan fail.' };
  const kunciAda = {}; Object.keys(rows[0] || {}).forEach(k => { kunciAda[String(k).trim().toLowerCase()] = true; });
  const hilang = SYARAT_LAJUR.filter(k => !kunciAda[k]);
  if (hilang.length) return { ralat:'Lajur wajib tiada dalam fail: ' + hilang.join(', ') + '.' };

  const akhirAsas = akhirTarikhAsas_(), idx = indeksKp_(), sedia = bacaBayaranMap_().rujukan, dalamFail = {};
  const hasil = rows.map((b, i) => {
    const ruj = String(nilaiLajur_(b, 'trx_ref') == null ? '' : nilaiLajur_(b, 'trx_ref')).trim();
    const kod = String(nilaiLajur_(b, 'kod_bayaran') || '').trim();
    const kp = normKp_(nilaiLajur_(b, 'student_id'));
    const tarikh = parseTarikhMasa_(nilaiLajur_(b, 'trx_time'));
    const sum = sen_(String(nilaiLajur_(b, 'sum_val') || '').replace(/,/g, ''));
    const jenis = jenisDariKod_(kod);
    const r = { no:i + 2, rujukan:ruj, kod, jenis, kp:topengKp_(kp), namaFail:String(nilaiLajur_(b, 'student_name') || '').trim(), tarikh, sen:sum, status:'BARU', sebab:'', _kp:kp };
    const gagal = (st, sebab) => { r.status = st; r.sebab = sebab; return r; };

    if (!ruj) return gagal('JUMLAH_TAK_SAH', 'trx_ref kosong');
    if (!tarikh) return gagal('TARIKH_TAK_SAH', 'trx_time tidak sah');
    if (!(sum > 0)) return gagal('JUMLAH_TAK_SAH', 'sum_val mesti lebih daripada 0');
    if (!jenis) return gagal('KOD_TAK_DIKENALI', 'kod_bayaran tidak dikenali: "' + kod + '"');
    if (jenis === JENIS_CARUMAN) {
      const cv = nilaiLajur_(b, 'caruman_val');
      if (cv !== undefined && String(cv).trim() !== '' && sen_(String(cv).replace(/,/g, '')) !== sum) return gagal('JUMLAH_TAK_SEPADAN', 'caruman_val tidak sama dengan sum_val');
    }
    if (dalamFail[ruj]) return gagal('PENDUA', 'trx_ref berulang dalam fail ini (baris ' + dalamFail[ruj] + ')');
    dalamFail[ruj] = r.no;
    const adaAktif = (sedia[ruj] || []).some(s => s === STATUS_AKTIF);
    if (adaAktif) return gagal('PENDUA', 'trx_ref sudah dimuat naik sebelum ini');
    const padan = idx[kp] || [];
    if (!padan.length) return gagal('TIADA_PADANAN', 'No. KP tiada dalam F1–F5');
    if (padan.length > 1) return gagal('KP_BERGANDA', 'No. KP wujud pada lebih daripada satu pelajar');
    r.tab = padan[0].tab; r.noMaktab = padan[0].noMaktab; r.namaSheet = padan[0].nama;
    if (tarikh.getTime() <= akhirAsas.getTime()) return gagal('SEBELUM_ASAS', 'bertarikh pada/sebelum ' + fmtTarikh_(akhirAsas) + ' (sudah dalam Y/Q)');
    if (r.namaFail && normNama_(r.namaFail) !== normNama_(padan[0].nama)) r.amaran = 'nama dalam fail berbeza daripada sheet';
    return r;
  });
  return { hasil };
}

function ringkasHasil_(hasil) {
  const kira = {}, jumlah = { CARUMAN:0, YURAN:0 }; let amaran = 0;
  hasil.forEach(r => { kira[r.status] = (kira[r.status] || 0) + 1; if (r.status === 'BARU') { jumlah[r.jenis] += r.sen; if (r.amaran) amaran++; } });
  return { jumlahBaris:hasil.length, kira, bilBaru:kira.BARU || 0, jumlahCaruman:rm_(jumlah.CARUMAN), jumlahYuran:rm_(jumlah.YURAN), bilAmaran:amaran };
}
const paparBaris_ = r => ({ no:r.no, rujukan:r.rujukan, kod:r.kod, kp:r.kp, nama:r.namaSheet || r.namaFail, tarikh:r.tarikh ? fmtTarikh_(r.tarikh) : '', jumlah:rm_(r.sen), status:r.status, sebab:r.sebab, amaran:r.amaran || '' });

// ---------- Muat naik: pratonton (tiada apa disimpan) ----------
function pratontonMuatNaik(token, rows) {
  try {
    wajibStaf_(token, [ROLE_ADMIN, ROLE_KERANI]);
    const s = semakFail_(rows);
    if (s.ralat) return fail_(s.ralat);
    return { success:true, ringkas:ringkasHasil_(s.hasil), tarikhAsas:fmtTarikh_(akhirTarikhAsas_()),
             bermasalah:s.hasil.filter(r => r.status !== 'BARU' || r.amaran).slice(0, 200).map(paparBaris_),
             contohBaru:s.hasil.filter(r => r.status === 'BARU').slice(0, 10).map(paparBaris_) };
  } catch (err) { return fail_(String(err.message || 'Ralat sistem.')); }
}

// ---------- Muat naik: simpan (semak semula di pelayan; hanya baris BARU disimpan) ----------
function simpanMuatNaik(token, rows, namaFail) {
  let sesi;
  try { sesi = wajibStaf_(token, [ROLE_ADMIN, ROLE_KERANI]); } catch (err) { return fail_(String(err.message)); }
  const kunci = LockService.getScriptLock();
  try {
    kunci.waitLock(30000);
    const s = semakFail_(rows);
    if (s.ralat) return fail_(s.ralat);
    const baru = s.hasil.filter(r => r.status === 'BARU');
    if (!baru.length) return fail_('Tiada baris baharu untuk disimpan.');
    const kumpulan = Utilities.getUuid(), sekarang = new Date(), sh = tabBayaran_();
    const nilai = baru.map(r => {
      const x = new Array(BAYARAN_HEAD.length).fill('');
      x[BYR.ID - 1] = Utilities.getUuid(); x[BYR.RUJUKAN - 1] = r.rujukan; x[BYR.TARIKH_BAYAR - 1] = r.tarikh; x[BYR.TARIKH_REKOD - 1] = sekarang;
      x[BYR.NO_KP - 1] = r._kp; x[BYR.NO_MAKTAB - 1] = r.noMaktab; x[BYR.TAB - 1] = r.tab; x[BYR.NAMA - 1] = r.namaSheet;
      x[BYR.JENIS - 1] = r.jenis; x[BYR.JUMLAH - 1] = rm_(r.sen); x[BYR.SUMBER - 1] = 'MUAT_NAIK'; x[BYR.OLEH - 1] = sesi.username;
      x[BYR.STATUS - 1] = STATUS_AKTIF; x[BYR.KUMPULAN - 1] = kumpulan; x[BYR.CATATAN - 1] = r.kod;
      return x;
    });
    const mula = Math.max(sh.getLastRow(), 1) + 1;
    sh.getRange(mula, 1, nilai.length, BAYARAN_HEAD.length).setValues(nilai);
    const ringkas = ringkasHasil_(s.hasil);
    audit_(sesi.username, 'MUAT_NAIK_BAYARAN', kumpulan, '', { fail:String(namaFail || '').slice(0, 120), disimpan:baru.length, jumlahCaruman:ringkas.jumlahCaruman, jumlahYuran:ringkas.jumlahYuran, dilangkau:ringkas.kira });
    return { success:true, kumpulan, disimpan:baru.length, ringkas };
  } catch (err) {
    return fail_('Muat naik gagal: ' + String(err.message || 'ralat sistem') + '. Semak tab Bayaran sebelum mencuba lagi.');
  } finally { try { kunci.releaseLock(); } catch (e) {} }
}

// ---------- Rekod manual satu bayaran ----------
function rekodBayaranManual(token, p) {
  let sesi;
  try { sesi = wajibStaf_(token, [ROLE_ADMIN, ROLE_KERANI]); } catch (err) { return fail_(String(err.message)); }
  p = p || {};
  const jenis = String(p.jenis || '').toUpperCase(), sen = sen_(String(p.jumlah || '').replace(/,/g, '')), rujukan = String(p.rujukan || '').trim();
  if (jenis !== JENIS_CARUMAN && jenis !== JENIS_YURAN) return fail_('Jenis bayaran tidak sah.');
  if (!(sen > 0) || sen > 10000000) return fail_('Jumlah mesti lebih daripada 0 dan tidak melebihi RM100,000.');
  const tarikh = parseTarikh_(p.tarikh);
  if (!tarikh) return fail_('Tarikh bayaran tidak sah (dd/mm/yyyy).');
  if (tarikh.getTime() > sekarang_().getTime() + 24 * 3600 * 1000) return fail_('Tarikh bayaran tidak boleh pada masa hadapan.');
  if (tarikh.getTime() <= akhirTarikhAsas_().getTime()) return fail_('Tarikh mesti selepas ' + fmtTarikh_(akhirTarikhAsas_()) + '. Bayaran sebelum itu sudah ada dalam Y/Q dan tidak akan dikira.');
  const f = cariPelajar_(String(p.tab || ''), p.noMaktab);
  if (!f) return fail_('Pelajar tidak dijumpai.');
  const kunci = LockService.getScriptLock();
  try {
    kunci.waitLock(30000);
    if (rujukan && (bacaBayaranMap_().rujukan[rujukan] || []).some(s => s === STATUS_AKTIF)) return fail_('No. rujukan/resit ini sudah direkodkan.');
    const x = new Array(BAYARAN_HEAD.length).fill(''), id = Utilities.getUuid(), sh = tabBayaran_();
    x[BYR.ID - 1] = id; x[BYR.RUJUKAN - 1] = rujukan; x[BYR.TARIKH_BAYAR - 1] = tarikh; x[BYR.TARIKH_REKOD - 1] = new Date();
    x[BYR.NO_KP - 1] = normKp_(f.row[COL.NO_KP - 1]); x[BYR.NO_MAKTAB - 1] = normMaktab_(p.noMaktab); x[BYR.TAB - 1] = String(p.tab);
    x[BYR.NAMA - 1] = String(f.row[COL.NAMA - 1] || ''); x[BYR.JENIS - 1] = jenis; x[BYR.JUMLAH - 1] = rm_(sen); x[BYR.SUMBER - 1] = 'MANUAL';
    x[BYR.OLEH - 1] = sesi.username; x[BYR.STATUS - 1] = STATUS_AKTIF; x[BYR.CATATAN - 1] = String(p.catatan || '').slice(0, 300);
    sh.getRange(Math.max(sh.getLastRow(), 1) + 1, 1, 1, BAYARAN_HEAD.length).setValues([x]);
    audit_(sesi.username, 'REKOD_BAYARAN', id, '', { noMaktab:normMaktab_(p.noMaktab), jenis, jumlah:rm_(sen), rujukan });
    return { success:true, id, status:statusUntukStaf_(String(p.tab), f) };
  } catch (err) { return fail_('Gagal merekod: ' + String(err.message || 'ralat sistem')); }
  finally { try { kunci.releaseLock(); } catch (e) {} }
}

// ---------- Batal ----------
function batalBayaran(token, id, sebab) {
  let sesi;
  try { sesi = wajibStaf_(token, [ROLE_ADMIN, ROLE_KERANI]); } catch (err) { return fail_(String(err.message)); }
  sebab = String(sebab || '').trim();
  if (sebab.length < 5) return fail_('Sebab batal wajib (sekurang-kurangnya 5 aksara).');
  const kunci = LockService.getScriptLock();
  try {
    kunci.waitLock(30000);
    const b = bacaBayaranMap_().baris.find(x => x.id === String(id));
    if (!b) return fail_('Bayaran tidak dijumpai.');
    if (b.status !== STATUS_AKTIF) return fail_('Bayaran ini sudah dibatalkan.');
    const sh = ss_().getSheetByName(SHEET_BAYARAN);
    sh.getRange(b.rowIndex, BYR.STATUS).setValue(STATUS_BATAL);
    sh.getRange(b.rowIndex, BYR.TARIKH_BATAL).setValue(new Date());
    sh.getRange(b.rowIndex, BYR.OLEH_BATAL).setValue(sesi.username);
    sh.getRange(b.rowIndex, BYR.SEBAB_BATAL).setValue(sebab);
    audit_(sesi.username, 'BATAL_BAYARAN', b.id, { noMaktab:b.noMaktab, jenis:b.jenis, jumlah:rm_(b.sen), rujukan:b.rujukan }, { sebab });
    return { success:true };
  } catch (err) { return fail_('Gagal membatalkan: ' + String(err.message || 'ralat sistem')); }
  finally { try { kunci.releaseLock(); } catch (e) {} }
}

// Batal satu kumpulan muat naik (Admin sahaja): semua baris AKTIF dalam kumpulan itu.
function batalMuatNaik(token, kumpulan, sebab) {
  let sesi;
  try { sesi = wajibStaf_(token, [ROLE_ADMIN]); } catch (err) { return fail_(String(err.message)); }
  sebab = String(sebab || '').trim();
  if (sebab.length < 5) return fail_('Sebab batal wajib (sekurang-kurangnya 5 aksara).');
  if (!kumpulan) return fail_('Kumpulan tidak sah.');
  const kunci = LockService.getScriptLock();
  try {
    kunci.waitLock(30000);
    const sasaran = bacaBayaranMap_().baris.filter(x => x.kumpulan === String(kumpulan) && x.status === STATUS_AKTIF);
    if (!sasaran.length) return fail_('Tiada bayaran aktif dalam kumpulan ini.');
    const sh = ss_().getSheetByName(SHEET_BAYARAN), sekarang = new Date();
    sasaran.forEach(b => {
      sh.getRange(b.rowIndex, BYR.STATUS).setValue(STATUS_BATAL); sh.getRange(b.rowIndex, BYR.TARIKH_BATAL).setValue(sekarang);
      sh.getRange(b.rowIndex, BYR.OLEH_BATAL).setValue(sesi.username); sh.getRange(b.rowIndex, BYR.SEBAB_BATAL).setValue(sebab);
    });
    audit_(sesi.username, 'BATAL_MUAT_NAIK', String(kumpulan), '', { bil:sasaran.length, sebab });
    return { success:true, dibatalkan:sasaran.length };
  } catch (err) { return fail_('Gagal membatalkan: ' + String(err.message || 'ralat sistem')); }
  finally { try { kunci.releaseLock(); } catch (e) {} }
}

// ---------- Carian & status untuk staf ----------
function statusUntukStaf_(tab, f, peta) {
  const mk = normMaktab_(f.row[COL.NO_MAKTAB - 1]);
  const byr = peta ? (peta.aktif[mk] || []) : bayaranAktif_(mk);
  return kiraStatus_(f.row, byr, akhirTarikhAsas_());
}
function cariPelajarStaf(token, kata) {
  try {
    wajibStaf_(token, [ROLE_ADMIN, ROLE_KERANI, ROLE_BENDAHARI]);
    kata = String(kata || '').trim();
    if (kata.length < 3) return fail_('Masukkan sekurang-kurangnya 3 aksara.');
    const huruf = kata.toUpperCase(), digit = normKp_(kata), peta = bacaBayaranMap_(), hasil = [];
    senaraiTab_().forEach(tab => {
      const t = bacaTab_(tab);
      for (let i = 1; t && i < t.values.length && hasil.length < 20; i++) {
        const r = t.values[i], nama = String(r[COL.NAMA - 1] || '').toUpperCase(), mk = normMaktab_(r[COL.NO_MAKTAB - 1]), kp = normKp_(r[COL.NO_KP - 1]);
        if (nama.indexOf(huruf) > -1 || mk === huruf || (digit.length >= 6 && kp === digit)) {
          const st = statusUntukStaf_(tab, { row:r }, peta);
          hasil.push({ tab, noMaktab:mk, nama:String(r[COL.NAMA - 1] || ''), kelas:String(r[COL.KELAS - 1] || ''), kp:topengKp_(kp), status:st });
        }
      }
    });
    return { success:true, hasil, terhad:hasil.length >= 20 };
  } catch (err) { return fail_(String(err.message || 'Ralat sistem.')); }
}
function bayaranPelajarStaf(token, tab, noMaktab) {
  try {
    wajibStaf_(token, [ROLE_ADMIN, ROLE_KERANI, ROLE_BENDAHARI]);
    const id = normMaktab_(noMaktab);
    const senarai = bacaBayaranMap_().baris.filter(b => b.noMaktab === id).sort((a, b) => (b.tarikh ? b.tarikh.getTime() : 0) - (a.tarikh ? a.tarikh.getTime() : 0))
      .map(b => ({ id:b.id, tarikh:b.tarikh ? fmtTarikh_(b.tarikh) : '', jenis:b.jenis, jumlah:rm_(b.sen), rujukan:b.rujukan, sumber:b.sumber, status:b.status, catatan:b.catatan }));
    return { success:true, bayaran:senarai };
  } catch (err) { return fail_(String(err.message || 'Ralat sistem.')); }
}
