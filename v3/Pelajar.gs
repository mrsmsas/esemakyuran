/************************************************************
 * Pelajar.gs — Baca tab pelajar (F1–F5). Peringkat 1: pengenalan sahaja.
 ************************************************************/

function senaraiTab_() {
  const names = ss_().getSheets().map(s => s.getName());
  return ACTIVE_TABS.filter(t => names.indexOf(t) > -1);
}

// Baca tab; blok pelajar berhenti pada baris pertama tanpa nama ATAU baris yang bukan pelajar (nama sahaja tanpa
// No. Maktab, No. KP dan kelas, cth. "JUMLAH PELAJAR T1 = 115"). Apa-apa di bawahnya tidak disentuh.
function bukanPelajar_(r) {
  const kosong = v => v === '' || v == null;
  return kosong(r[COL.NAMA - 1]) || (kosong(r[COL.NO_MAKTAB - 1]) && kosong(r[COL.NO_KP - 1]) && kosong(r[COL.KELAS - 1]));
}
function bacaTab_(tab) {
  const sheet = ss_().getSheetByName(tab);
  if (!sheet) return null;
  const all = sheet.getDataRange().getValues();
  let akhir = all.length;
  for (let i = 1; i < all.length; i++) { if (bukanPelajar_(all[i])) { akhir = i; break; } }
  return { tab, sheet, values: all.slice(0, akhir) };
}

// Cari pelajar mengikut tab + No. Maktab. Pulangkan { rowIndex, row } atau null.
function cariPelajar_(tab, noMaktab) {
  const id = normMaktab_(noMaktab);
  const t = id ? bacaTab_(tab) : null;
  if (!t) return null;
  for (let i = 1; i < t.values.length; i++) {
    if (normMaktab_(t.values[i][COL.NO_MAKTAB - 1]) === id) return { rowIndex:i + 1, row:t.values[i] };
  }
  return null;
}

// Pengenalan sahaja (tiada maklumat kewangan pada peringkat ini)
function pengenalanPelajar_(tab, rowIndex, row) {
  return {
    tab, rowIndex,
    nama: String(row[COL.NAMA - 1] || ''),
    noMaktab: normMaktab_(row[COL.NO_MAKTAB - 1]),
    kelas: String(row[COL.KELAS - 1] || '')
  };
}

// ---------- Senarai pelajar dengan penapis (Admin, Kerani, Bendahari: baca sahaja) ----------
function opsyenKira_() { return { sekarang:sekarang_(), bilBulan:bilBulanCaruman_() }; }
const norm_ = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().toUpperCase();

// Semua pelajar dengan status dikira sekali (digunakan oleh senarai & laporan)
function semuaPelajarStatus_(tabTerpilih) {
  const peta = bacaBayaranMap_(), akhir = akhirTarikhAsas_(), ops = opsyenKira_(), out = [];
  (tabTerpilih ? [tabTerpilih] : senaraiTab_()).forEach(tab => {
    const t = bacaTab_(tab);
    for (let i = 1; t && i < t.values.length; i++) {
      const r = t.values[i], mk = normMaktab_(r[COL.NO_MAKTAB - 1]);
      out.push({ tab, rowIndex:i + 1, noMaktab:mk, nama:String(r[COL.NAMA - 1] || ''), kelas:String(r[COL.KELAS - 1] || ''), homeroom:String(r[COL.GURU - 1] || ''),
                 kp:normKp_(r[COL.NO_KP - 1]), kadar:n_(r[COL.KADAR - 1]), st:kiraStatus_(r, peta.aktif[mk] || [], akhir, ops) });
    }
  });
  return out;
}
function n_(v) { const f = parseFloat(v); return isNaN(f) ? 0 : f; }

function senaraiPelajar(token, p) {
  try {
    wajibStaf_(token, [ROLE_ADMIN, ROLE_KERANI, ROLE_BENDAHARI]);
    p = p || {};
    if (p.tab && senaraiTab_().indexOf(String(p.tab)) < 0) return fail_('Tingkatan tidak sah.');
    const semua = semuaPelajarStatus_(p.tab ? String(p.tab) : '');
    const kelasSet = {}, homeSet = {};
    semua.forEach(x => { if (x.kelas) kelasSet[x.kelas] = 1; if (x.homeroom) homeSet[x.homeroom] = 1; });
    const kata = String(p.kata || '').trim(), kataU = kata.toUpperCase(), kataKp = normKp_(kata), min = Math.max(0, n_(p.minimum));
    let s = semua.filter(x => {
      if (p.kelas && norm_(x.kelas) !== norm_(p.kelas)) return false;
      if (p.homeroom && norm_(x.homeroom) !== norm_(p.homeroom)) return false;
      const j = x.st.jumlahTunggakan;
      if (p.tunggakan === 'ada' && !(j > 0)) return false;
      if (p.tunggakan === 'tiada' && j > 0) return false;
      if (p.tunggakan === 'lebihan' && !(x.st.bayaranAwal > 0 || x.st.kreditAwal > 0)) return false;
      if (p.jenis === 'caruman' && !(x.st.tunggakanCaruman > 0)) return false;
      if (p.jenis === 'yuran' && !(x.st.tunggakanYuran > 0)) return false;
      if (p.jenis === 'tiadaKadar' && !x.st.kadarTiada) return false;
      if (min > 0 && j < min) return false;
      if (kata.length >= 3 && !(x.nama.toUpperCase().indexOf(kataU) > -1 || x.noMaktab === kataU || (kataKp.length >= 6 && x.kp === kataKp))) return false;
      return true;
    });
    const arah = p.arah === 'turun' ? -1 : 1, kunci = p.susun || 'nama';
    const nilai = x => kunci === 'tunggakan' ? x.st.jumlahTunggakan : kunci === 'kelas' ? norm_(x.tab + ' ' + x.kelas) : kunci === 'maktab' ? x.noMaktab : norm_(x.nama);
    s.sort((a, b) => { const x = nilai(a), y = nilai(b); return (x < y ? -1 : x > y ? 1 : 0) * (kunci === 'tunggakan' && !p.arah ? -1 : arah); });
    const ringkasan = { bil:s.length, jumlahTunggakan:rm_(s.reduce((t, x) => t + Math.round(x.st.jumlahTunggakan * 100), 0)),
      jumlahCaruman:rm_(s.reduce((t, x) => t + Math.round(x.st.tunggakanCaruman * 100), 0)), jumlahYuran:rm_(s.reduce((t, x) => t + Math.round(x.st.tunggakanYuran * 100), 0)) };
    const baris = x => ({ tab:x.tab, noMaktab:x.noMaktab, nama:x.nama, kelas:x.kelas, homeroom:x.homeroom, kp:topengKp_(x.kp), kadar:x.kadar, tunggakanCaruman:x.st.tunggakanCaruman,
      tunggakanYuran:x.st.tunggakanYuran, jumlahTunggakan:x.st.jumlahTunggakan, dibayarSehingga:x.st.dibayarSehingga, kadarTiada:x.st.kadarTiada, dikecualikan:x.st.dikecualikan,
      baki:Math.round((x.st.jumlahTunggakan - x.st.bayaranAwal - x.st.lebihanYuran) * 100) / 100 });   // + = berhutang, 0 = lunas, - = lebihan
    const res = { success:true, ringkasan, pilihan:{ kelas:Object.keys(kelasSet).sort(), homeroom:Object.keys(homeSet).sort(), kadar:pilihanKadar_() } };
    if (p.eksport) { if (s.length > 3000) return fail_('Terlalu banyak baris untuk dieksport (maksimum 3000). Perincikan penapis.'); res.baris = s.map(baris); return res; }
    if (p.semuaItems) res.items = s.slice(0, 3000).map(x => ({ tab:x.tab, noMaktab:x.noMaktab }));
    const saiz = Math.min(100, Math.max(10, parseInt(p.saiz, 10) || 50)), jumlahHalaman = Math.max(1, Math.ceil(s.length / saiz)), halaman = Math.min(jumlahHalaman, Math.max(1, parseInt(p.halaman, 10) || 1));
    res.halaman = halaman; res.jumlahHalaman = jumlahHalaman; res.baris = s.slice((halaman - 1) * saiz, halaman * saiz).map(baris);
    return res;
  } catch (err) { return fail_(String(err.message || 'Ralat sistem.')); }
}

// ---------- Tetapkan kadar caruman sebulan (K) — Admin & Kerani ----------
function tetapKadar(token, tab, noMaktab, kadar) {
  let sesi;
  try { sesi = wajibStaf_(token, [ROLE_ADMIN, ROLE_KERANI]); } catch (err) { return fail_(String(err.message)); }
  const nilai = parseFloat(String(kadar).replace(',', '.'));
  if (isNaN(nilai) || nilai < 0 || nilai > 1000) return fail_('Kadar mesti nombor antara 0 dan 1000.');
  const k = Math.round(nilai * 100) / 100, pil = pilihanKadar_();
  if (pil.length && pil.indexOf(k) < 0) return fail_('Kadar mesti dalam senarai pilihan: ' + pil.join(', ') + '.');
  const kunci = LockService.getScriptLock();
  try {
    kunci.waitLock(15000);
    return tanpaPenapis_(() => {
      const f = cariPelajar_(String(tab || ''), noMaktab);
      if (!f) return fail_('Pelajar tidak dijumpai.');
      const sebelum = n_(f.row[COL.KADAR - 1]);
      if (sebelum === k) return fail_('Kadar tidak berubah.');
      const sh = ss_().getSheetByName(String(tab));
      sh.getRange(f.rowIndex, COL.KADAR).setValue(k);
      if (n_(sh.getRange(f.rowIndex, COL.KADAR).getValue()) !== k) return fail_('Penulisan ke sheet tidak berjaya (baris mungkin tersembunyi oleh penapis). Tiada perubahan dibuat.');
      audit_(sesi.username, 'TETAP_KADAR', String(tab) + ' ' + normMaktab_(noMaktab), sebelum, k);
      const baru = cariPelajar_(String(tab), noMaktab);
      return { success:true, kadar:k, status:kiraStatus_(baru.row, bayaranAktif_(normMaktab_(noMaktab)), akhirTarikhAsas_(), opsyenKira_()) };
    });
  } catch (err) { return fail_('Gagal: ' + String(err.message || 'ralat sistem')); }
  finally { try { kunci.releaseLock(); } catch (e) {} }
}

// ---------- Tambah pelajar baharu (Admin) ----------
// Menyisip satu baris selepas pelajar terakhir dalam tab (jadi baris jumlah/ringkasan di bawah tidak tertimpa).
// Hanya lajur data ditulis; Y = 0 dan Q = yuran pendaftaran awal (nilai tetap). Lajur lain (L–P, R–Z) tidak disentuh.
function tambahPelajar(token, p) {
  let sesi;
  try { sesi = wajibStaf_(token, [ROLE_ADMIN]); } catch (err) { return fail_(String(err.message)); }
  p = p || {};
  const tab = String(p.tab || ''), nama = norm_(p.nama), kp = String(p.noKp || '').replace(/[\s-]/g, ''), mk = normMaktab_(p.noMaktab);
  const kadar = (p.kadar === '' || p.kadar == null) ? '' : parseFloat(p.kadar), q = (p.yuranPendaftaran === '' || p.yuranPendaftaran == null) ? 0 : parseFloat(p.yuranPendaftaran);
  if (senaraiTab_().indexOf(tab) < 0) return fail_('Tingkatan tidak sah.');
  if (!nama || nama.length > 120) return fail_('Nama diperlukan (maksimum 120 aksara).');
  if (!/^\d{12}$/.test(kp)) return fail_('No. KP mesti 12 digit.');
  if (!/^[A-Z0-9-]{3,20}$/.test(mk)) return fail_('No. Maktab tidak sah (3–20 huruf besar/nombor).');
  if (kadar !== '' && (isNaN(kadar) || kadar < 0 || kadar > 1000)) return fail_('Kadar mesti antara 0 dan 1000.');
  const pil = pilihanKadar_(); if (kadar !== '' && pil.length && pil.indexOf(Math.round(kadar * 100) / 100) < 0) return fail_('Kadar mesti dalam senarai pilihan: ' + pil.join(', ') + '.');
  if (isNaN(q) || q < 0 || q > 100000) return fail_('Yuran pendaftaran tidak sah.');
  const kunci = LockService.getScriptLock();
  try {
    kunci.waitLock(15000);
    for (const t of senaraiTab_()) {   // No. Maktab dan No. KP mesti unik merentasi semua tab
      const d = bacaTab_(t);
      for (let i = 1; d && i < d.values.length; i++) {
        if (normMaktab_(d.values[i][COL.NO_MAKTAB - 1]) === mk) return fail_('No. Maktab ' + mk + ' sudah wujud (' + t + ').');
        if (normKp_(d.values[i][COL.NO_KP - 1]) === normKp_(kp)) return fail_('No. KP ini sudah wujud (' + t + ').');
      }
    }
    return tanpaPenapis_(() => {
      const sh = ss_().getSheetByName(tab), d = bacaTab_(tab), akhir = d.values.length;   // baris terakhir pelajar (1-berasaskan)
      sh.insertRowsAfter(akhir, 1);
      const r = akhir + 1;
      [COL.NO_KP, COL.NO_MAKTAB, COL.NO_AKAUN].forEach(c => sh.getRange(r, c).setNumberFormat('@'));
      const tulis = (c, v) => sh.getRange(r, c).setValue(v);
      tulis(COL.NAMA, nama); tulis(COL.NO_KP, kp); tulis(COL.NO_MAKTAB, mk);
      if (p.noAkaun) tulis(COL.NO_AKAUN, String(p.noAkaun).trim().slice(0, 40));
      if (p.kategori) tulis(COL.KATEGORI, String(p.kategori).trim().slice(0, 40));
      tulis(COL.TINGKATAN_COL, tab); if (p.kelas) tulis(COL.KELAS, String(p.kelas).trim().slice(0, 30)); if (p.guru) tulis(COL.GURU, norm_(p.guru).slice(0, 80));
      if (kadar !== '') tulis(COL.KADAR, Math.round(kadar * 100) / 100);
      tulis(COL.JML_TGK_YUR, q); tulis(COL.JML_TGK_CARUMAN, 0);   // Q = yuran pendaftaran awal; Y = 0 (pelajar baharu). Kedua-duanya nilai tetap
      const sahkan = cariPelajar_(tab, mk);
      if (!sahkan || normKp_(sahkan.row[COL.NO_KP - 1]) !== normKp_(kp)) return fail_('Penulisan ke sheet tidak berjaya. Semak tab ' + tab + ' (penapis/perlindungan).');
      audit_(sesi.username, 'TAMBAH_PELAJAR', tab + ' ' + mk, '', { nama, kelas:p.kelas || '', kadar, yuranPendaftaran:q });
      return { success:true, tab, noMaktab:mk, baris:sahkan.rowIndex };
    });
  } catch (err) { return fail_('Gagal: ' + String(err.message || 'ralat sistem')); }
  finally { try { kunci.releaseLock(); } catch (e) {} }
}
