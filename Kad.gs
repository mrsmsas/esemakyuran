/************************************************************
 * Kad.gs — Data "Kad Rekod Bayaran Yuran Persekolahan"
 * (cetakan salinan fail akhir tahun; dicetak melalui pelayar, A4 landskap)
 *
 * Kad ada dua jadual tahun (kiri/kanan). Setiap jadual: Yuran Pendaftaran + Januari–Disember,
 * dengan Tarikh Bayaran, No. Resit, Jumlah Bayaran, Jumlah Tunggakan.
 *
 * Bayaran caruman diperuntukkan kepada bulan secara kronologi (bulan tertua dahulu):
 *   bulan dikenakan = kadar sebulan; bayaran diambil mengikut tarikh bayaran.
 * Bayaran sebelum sistem ini (baki awal) diperuntukkan dahulu. Jika transaksi sejarah dimuat naik
 * (Import.gs, mod SEJARAH), bahagian itu dipapar ikut tarikh & no. rujukan; selebihnya tanpa tarikh.
 ************************************************************/

const BULAN_NAMA = ['JANUARI', 'FEBRUARI', 'MAC', 'APRIL', 'MEI', 'JUN', 'JULAI', 'OGOS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DISEMBER'];

function tahunDariLabel_(v) { const m = /\b(20\d{2})\b/.exec(String(v || '')); return m ? parseInt(m[1], 10) : 0; }

// Tahun bagi slot (0-4) bagi pelajar di tab pada tahun 'tahunTab'
function tahunSlot_(tab, tahunTab, slot) {
  const m = /^F([1-5])$/.exec(tab);
  if (m) return tahunTab - (parseInt(m[1], 10) - 1) + slot;
  const a = TAMAT_RE.exec(tab);
  return a ? (parseInt(a[1], 10) - 4 + slot) : 0;
}

function fmtTgl_(d) {
  if (!d) return '';
  if (d instanceof Date) return Utilities.formatDate(d, Session.getScriptTimeZone(), 'dd/MM/yyyy');
  return String(d);
}
function fmtKp_(kp) { const s = String(kp || '').replace(/\D/g, ''); return s.length === 12 ? s.slice(0, 6) + '-' + s.slice(6, 8) + '-' + s.slice(8) : String(kp || ''); }

// Semua baris lejar AKTIF dikumpul mengikut No. Maktab
function lejarAktifMengikutPelajar_() {
  const out = {};
  const lj = ss_().getSheetByName(SHEET_LEJAR);
  if (!lj) return out;
  const v = lj.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) {
    const r = v[i];
    if (!r[LJ.ID - 1] || r[LJ.STATUS - 1] !== 'AKTIF') continue;
    const k = normMaktab_(r[LJ.NO_MAKTAB - 1]);
    const t = r[LJ.TARIKH_BAYAR - 1] instanceof Date ? r[LJ.TARIKH_BAYAR - 1] : (r[LJ.TARIKH - 1] instanceof Date ? r[LJ.TARIKH - 1] : null);
    (out[k] = out[k] || []).push({
      jenis: r[LJ.JENIS - 1], tab: String(r[LJ.TAB - 1]), slot: r[LJ.SLOT - 1] === '' ? -1 : parseInt(r[LJ.SLOT - 1], 10),
      tahun: parseInt(r[LJ.TAHUN - 1], 10) || 0, jumlah: n(r[LJ.JUMLAH - 1]), tarikh: t, noResit: String(r[LJ.NO_RESIT - 1] || '')
    });
  }
  return out;
}

function snapshotMengikutPelajar_() {
  const out = {};
  const sh = ss_().getSheetByName(SHEET_REKOD_TAHUNAN);
  if (!sh) return out;
  const v = sh.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) {
    const r = v[i];
    if (!r[1]) continue;
    out[parseInt(r[0], 10) + '|' + normMaktab_(r[1])] = { kadar: n(r[4]), bulan: n(r[5]), mula: n(r[6]) || 1, patut: n(r[7]), bayaran: n(r[8]), tunggakan: n(r[9]) };
  }
  return out;
}

// Jadual satu tahun. Pulang null jika tahun kosong (jadual kosong untuk tulis tangan).
// tp (pilihan): { tahun, bulan, mula } dari Tetapan — dibaca sekali oleh pemanggil supaya tidak membaca Tetapan bagi setiap kad
function binaJadualTahun_(y, f, entries, snaps, sejarah, tp) {
  const blank = () => BULAN_NAMA.map(b => ({ bulan: b, tarikh: '', resit: '', jumlah: '', tunggakan: '', luar: false }));
  const t = { tahun: y || '', kadar: '', rows: blank(), yuran: { bulan: 'YURAN PENDAFTARAN', tarikh: '', resit: '', jumlah: '', tunggakan: '' }, lebihan: 0, bawaanLebih: 0, asasLama: 0, sejarah: 0, sejarahLebih: 0, tunggakanTahun: '', tiadaData: true };
  if (!y) return t;

  const aktif = isActiveTab_(f.tab);
  tp = tp || { tahun: tahunSemasa_(), bulan: bulanCaruman_(), mula: bulanMula_() };
  const cur = tp.tahun;
  // indeks slot untuk tahun y berdasarkan pengepala tab semasa pelajar
  let si = -1;
  for (let i = 0; i < 5; i++) if (tahunDariLabel_(f.headers[TYR[i] - 1]) === y || tahunDariLabel_(f.headers[TCR[i] - 1]) === y) { si = i; break; }

  // --- yuran pendaftaran ---
  if (si >= 0) {
    const bayar = entries.filter(e => e.jenis === JENIS.TGR_YURAN && tahunSlot_(e.tab, e.tahun, e.slot) === y).sort((a, b) => (a.tarikh || 0) - (b.tarikh || 0));
    const jml = bayar.reduce((s, e) => s + e.jumlah, 0);
    const last = bayar.length ? bayar[bayar.length - 1].tarikh : '';
    t.yuran = { bulan: 'YURAN PENDAFTARAN', tarikh: fmtTgl_(last), resit: Array.from(new Set(bayar.map(e => e.noResit).filter(Boolean))).join(', '),
                jumlah: jml > 0 ? rnd2_(jml) : '', tunggakan: rnd2_(f.row[TYR[si] - 1]) };
    t.tunggakanTahun = rnd2_(f.row[TCR[si] - 1]);
    t.tiadaData = false;
  }

  // --- caruman bulanan: sumber kadar/bulan/jumlah bayaran ---
  const semasa = entries.filter(e => e.jenis === JENIS.SEMASA && e.tahun === y);
  const jmlSemasa = semasa.reduce((s, e) => s + e.jumlah, 0);
  let kadar = 0, bulan = 0, mula = 1, bayaranTotal = 0;
  const snap = snaps[y + '|' + normMaktab_(f.row[COL.NO_MAKTAB - 1])];
  if (y === cur && aktif) { kadar = n(f.row[COL.KADAR - 1]); bulan = tp.bulan; mula = tp.mula; bayaranTotal = n(f.row[COL.BAYARAN_SEMASA - 1]); }
  else if (snap) { kadar = snap.kadar; bulan = snap.bulan; mula = snap.mula; bayaranTotal = snap.bayaran; }
  t.kadar = kadar > 0 ? kadar : '';
  if (!(kadar > 0 && bulan > 0)) return t;                      // tahun tanpa data bulanan: jadual kosong, hanya jumlah tunggakan tahun

  t.tiadaData = false;
  const asas = Math.max(0, rnd2_(bayaranTotal - jmlSemasa));    // bayaran sebelum sistem (tiada tarikh/resit)
  const lewat = entries.filter(e => e.jenis === JENIS.TGR_CARUMAN && tahunSlot_(e.tab, e.tahun, e.slot) === y);
  const pool = [];
  // Transaksi sejarah (fail eksport yang dimuat naik, mod SEJARAH) memberi tarikh & no. rujukan kepada
  // bayaran sebelum sistem. Ia tidak menambah jumlah: dihadkan kepada 'asas'. Susunan: sejarah ikut tarikh,
  // kemudian baki tanpa tarikh, kemudian bayaran dalam Lejar.
  const sej = (sejarah || []).filter(e => e.tahun === y).sort((a, b) => (a.tarikh || 0) - (b.tarikh || 0));
  let sisa = asas;
  const poolSej = [];
  sej.forEach(e => { const amt = rnd2_(Math.min(e.jumlah, sisa)); if (amt > 0.004) { poolSej.push({ amt, tarikh: e.tarikh, resit: e.ref }); sisa = rnd2_(sisa - amt); } });
  const jmlSej = rnd2_(sej.reduce((s, e) => s + e.jumlah, 0));
  poolSej.forEach(x => pool.push(x));
  if (sisa > 0.004) pool.push({ amt: sisa, tarikh: '', resit: '' });
  semasa.map(e => ({ e, tgr: false })).concat(lewat.map(e => ({ e, tgr: true }))).sort((a, b) => (a.e.tarikh || 0) - (b.e.tarikh || 0))
    .forEach(x => pool.push({ amt: x.e.jumlah, tarikh: x.e.tarikh, resit: x.e.noResit, tgr: x.tgr }));

  let pi = 0, used = 0;
  const rows = [];
  for (let m = 1; m <= 12; m++) {
    const dikenakan = m >= mula && m < mula + bulan;
    if (!dikenakan) { rows.push({ bulan: BULAN_NAMA[m - 1], tarikh: '', resit: '', jumlah: '', tunggakan: '', luar: true }); continue; }
    let perlu = kadar, dapat = 0, tgl = '', resit = [];
    while (perlu > 0.004 && pi < pool.length) {
      const baki = pool[pi].amt - used, ambil = Math.min(baki, perlu);
      dapat += ambil; perlu -= ambil; used += ambil;
      if (pool[pi].tarikh) tgl = pool[pi].tarikh;
      if (pool[pi].resit && resit.indexOf(pool[pi].resit) < 0) resit.push(pool[pi].resit);
      if (pool[pi].amt - used < 0.004) { pi++; used = 0; }
    }
    rows.push({ bulan: BULAN_NAMA[m - 1], tarikh: fmtTgl_(tgl), resit: resit.join(', '), jumlah: dapat > 0.004 ? rnd2_(dapat) : '', tunggakan: rnd2_(Math.max(0, perlu)), luar: false });
  }
  let lebih = 0, bawaan = 0;
  for (let k = pi; k < pool.length; k++) { const sisa = pool[k].amt - (k === pi ? used : 0); if (pool[k].tgr) bawaan += sisa; else lebih += sisa; }
  t.rows = rows; t.lebihan = rnd2_(lebih); t.bawaanLebih = rnd2_(bawaan); t.asasLama = rnd2_(sisa); t.sejarah = jmlSej; t.sejarahLebih = rnd2_(Math.max(0, jmlSej - asas));
  return t;
}

// items: [{ tab, noMaktab }]; kiri/kanan: tahun (0 / kosong = jadual kosong)
function getKadRekod(token, items, kiri, kanan) {
  requireRole_(token, [ROLE_ADMIN, ROLE_KERANI]);
  if (!items || !items.length) return fail_('Tiada pelajar dipilih.');
  if (items.length > BULK_MAX) return fail_('Maksimum ' + BULK_MAX + ' kad bagi satu panggilan.');
  const yL = parseInt(kiri, 10) || 0, yR = parseInt(kanan, 10) || 0;

  const lejar = lejarAktifMengikutPelajar_(), snaps = snapshotMengikutPelajar_(), tam = tambahanMap_(), sejarah = sejarahMengikutPelajar_();
  const tp = { tahun: tahunSemasa_(), bulan: bulanCaruman_(), mula: bulanMula_() };
  const cache = {}, kad = [], skipped = [];
  items.forEach(it => {
    const tab = String(it.tab || '');
    if (listTabs_().indexOf(tab) < 0) { skipped.push(it.noMaktab || '?'); return; }
    if (!cache[tab]) cache[tab] = readTab_(tab);
    const d = cache[tab], key = normMaktab_(it.noMaktab);
    for (let i = 1; i < d.values.length; i++) {
      const r = d.values[i].slice(0, LAST_COL);
      if (!(r[COL.NAMA - 1] && normMaktab_(r[COL.NO_MAKTAB - 1]) === key)) continue;
      const f = { tab, row: r, headers: d.headers };
      const ent = lejar[key] || [];
      const kat = String(r[COL.KATEGORI - 1] || '').toUpperCase();
      const x = tam[key] || { alamat: '', telefon: '' };
      kad.push({
        nama: r[COL.NAMA - 1], noKp: fmtKp_(r[COL.NO_KP - 1]), noMaktab: r[COL.NO_MAKTAB - 1], noAkaun: String(r[COL.NO_AKAUN - 1] || ''),
        telefon: x.telefon, alamat: x.alamat, tarikhDaftar: fmtTgl_(r[COL.TARIKH_DAFTAR - 1]), guru: r[COL.GURU - 1], kategori: r[COL.KATEGORI - 1] || '',
        tanda: { 'AWAM': /AWAM/.test(kat), 'ANAK MARA': /ANAK/.test(kat), 'BUDI': /BUDI/.test(kat), 'TUNAS GELIGA': /TUNAS/.test(kat),
                 'PETRONAS': /PETRONAS/.test(kat), 'LAIN-LAIN': /LAIN/.test(kat), 'WANG CARUMAN': true, 'WANG SAKU': false },
        jadual: [binaJadualTahun_(yL, f, ent, snaps, sejarah[key], tp), binaJadualTahun_(yR, f, ent, snaps, sejarah[key], tp)]
      });
      return;
    }
    skipped.push(it.noMaktab || '?');
  });
  if (!kad.length) return fail_('Tiada rekod sah. Sila muat semula senarai.');
  return { success: true, logo: getLogoB64(), tahunSemasa: tp.tahun, kad, skipped };
}
