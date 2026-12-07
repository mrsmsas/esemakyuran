/************************************************************
 * Import.gs — Muat naik transaksi bayaran (fail eksport "BAYARAN WC-Tx")
 *
 * Fail dibaca dalam pelayar (xlsx/csv) dan dihantar sebagai baris ringkas:
 *   { ref, masa, ic, nama, ting, nilai, nominal, kod, jenis }
 *
 * Dua mod:
 *   SEJARAH — transaksi yang SUDAH termasuk dalam lajur X (cth. 2026, sebelum sistem ini).
 *             Disimpan dalam tab "Sejarah Bayaran" dan hanya dibaca oleh kad untuk
 *             memaparkan tarikh & no. rujukan. Baki dan lajur X TIDAK berubah.
 *   LEJAR   — transaksi tahun semasa. Setiap transaksi direkod sebagai bayaran CARUMAN
 *             (tunggakan lama dahulu, baki ke tahun semasa) dan mengurangkan baki.
 *
 * No. Rujukan Transaksi = No. Resit = kunci pendua (merentas Lejar & Sejarah).
 * Pelajar dipadankan melalui No. IC dalam SEMUA tab (tingkatan dalam fail hanya amaran).
 * Tiada apa ditulis semasa pratonton (semakMuatNaik). Setiap muat naik ada ID kumpulan
 * yang boleh dibatalkan sekali gus oleh Admin (batalMuatNaik).
 ************************************************************/

const SHEET_SEJARAH = 'Sejarah Bayaran';
const SEJARAH_HEAD = ['No. Rujukan', 'Tarikh Bayaran', 'Tahun', 'No. Maktab', 'Nama', 'Tab', 'No. IC (fail)', 'Nama (fail)', 'Tingkatan (fail)', 'Jumlah (RM)', 'ID Muat Naik', 'Status'];
const SJ = { REF: 1, TARIKH: 2, TAHUN: 3, NO_MAKTAB: 4, NAMA: 5, TAB: 6, IC: 7, NAMA_FAIL: 8, TING: 9, JUMLAH: 10, MUATNAIK: 11, STATUS: 12 };
const SHEET_MUATNAIK = 'Muat Naik';
const MUATNAIK_HEAD = ['ID', 'Tarikh', 'Oleh', 'Mod', 'Fail', 'Baris Dimasukkan', 'Jumlah (RM)', 'Status', 'Tarikh Batal', 'Oleh Batal', 'Sebab Batal'];
const MN = { ID: 1, TARIKH: 2, OLEH: 3, MOD: 4, FAIL: 5, BARIS: 6, JUMLAH: 7, STATUS: 8, TARIKH_BATAL: 9, OLEH_BATAL: 10, SEBAB_BATAL: 11 };
const MUATNAIK_MAX = 5000;          // baris maksimum satu muat naik
const KOD_PUSAT = '178';            // kod pusat maktab dalam fail eksport
const MOD_MUATNAIK = ['SEJARAH', 'LEJAR'];

function ensureSheet_(nama, head) {
  const ss = ss_();
  let sh = ss.getSheetByName(nama);
  if (!sh) { sh = ss.insertSheet(nama); sh.appendRow(head); }
  return sh;
}

// "1/01/2026 9:15:02 PG" | "13/02/2026 3:01:00 PTG" | "2026-01-01" | Date | nombor siri Excel -> Date (atau null)
function parseMasaTransaksi_(v) {
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
  if (typeof v === 'number' && v > 20000 && v < 80000) {           // nombor siri Excel (hari sejak 30/12/1899, waktu tempatan)
    const ms = Math.round((v - 25569) * 864e5), d = new Date(ms);
    return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds());
  }
  const s = String(v == null ? '' : v).trim().toUpperCase();
  let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(PG|PTG|AM|PM)?)?$/.exec(s);
  if (m) {
    let h = m[4] ? parseInt(m[4], 10) : 12;
    const ap = m[7];
    if (ap === 'PTG' || ap === 'PM') { if (h < 12) h += 12; } else if ((ap === 'PG' || ap === 'AM') && h === 12) h = 0;
    const d = new Date(parseInt(m[3], 10), parseInt(m[2], 10) - 1, parseInt(m[1], 10), h, m[5] ? parseInt(m[5], 10) : 0, m[6] ? parseInt(m[6], 10) : 0);
    return (d.getMonth() === parseInt(m[2], 10) - 1 && h < 24) ? d : null;
  }
  m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(s);
  if (m) {
    const d = new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10), m[4] ? parseInt(m[4], 10) : 12, m[5] ? parseInt(m[5], 10) : 0, m[6] ? parseInt(m[6], 10) : 0);
    return d.getMonth() === parseInt(m[2], 10) - 1 ? d : null;
  }
  return null;
}

// ---------- Padanan nama (untuk IC yang tidak dijumpai) ----------
const NAMA_ABAI_ = ['BIN', 'BINTI', 'BT', 'BN', 'B', 'A/L', 'A/P', 'AL', 'AP'];
const NAMA_LAZIM_ = ['MUHAMMAD', 'MUHAMAD', 'MOHAMAD', 'MOHAMMAD', 'MOHD', 'MUHD', 'NUR', 'NURUL', 'NOR', 'SITI', 'AHMAD', 'ABDUL', 'WAN', 'NIK', 'MEGAT', 'TENGKU', 'RAJA'];
function tokenNama_(s) {
  return String(s || '').toUpperCase().replace(/[^A-Z'\/ ]/g, ' ').split(/\s+/).map(x => x.replace(/'/g, '')).filter(x => x && NAMA_ABAI_.indexOf(x) < 0);
}
// Skor 0..1: berapa banyak perkataan nama dalam fail ada dalam nama Sheet (perkataan terakhir boleh terpotong)
function skorNama_(fail, sheet) {
  const a = tokenNama_(fail), b = tokenNama_(sheet);
  if (!a.length || !b.length) return 0;
  let padan = 0, khas = 0;
  a.forEach((t, i) => {
    const ok = b.indexOf(t) > -1 || (i === a.length - 1 && t.length >= 3 && b.some(x => x.indexOf(t) === 0));
    if (ok) { padan++; if (NAMA_LAZIM_.indexOf(t) < 0) khas++; }
  });
  return khas ? padan / a.length : 0;
}

// Indeks semua pelajar (semua tab): ikut IC & senarai penuh
function indeksPelajar_() {
  const ic = {}, semua = [], tabs = {};
  listTabs_().forEach(tab => {
    const d = readTab_(tab);
    if (!d) return;
    tabs[tab] = d;
    for (let i = 1; i < d.values.length; i++) {
      const r = d.values[i];
      if (!r[COL.NAMA - 1]) continue;
      const p = { tab, rowIndex: i + 1, noMaktab: String(r[COL.NO_MAKTAB - 1] || '').trim(), nama: String(r[COL.NAMA - 1]), kp: normKp_(r[COL.NO_KP - 1]) };
      semua.push(p);
      if (p.kp.length >= 6) (ic[p.kp] = ic[p.kp] || []).push(p);
    }
  });
  return { ic, semua, tabs };
}
const kunciPelajar_ = p => p.tab + '|' + p.noMaktab;
const ringkasPelajar_ = p => ({ tab: p.tab, noMaktab: p.noMaktab, nama: p.nama, kunci: kunciPelajar_(p) });

// No. rujukan yang sudah direkod (AKTIF) dalam Lejar & Sejarah
function rujukanSedia_() {
  const s = {};
  const lj = ss_().getSheetByName(SHEET_LEJAR);
  if (lj) lj.getDataRange().getValues().slice(1).forEach(r => { if (r[LJ.STATUS - 1] === 'AKTIF' && String(r[LJ.NO_RESIT - 1] || '').trim()) s[String(r[LJ.NO_RESIT - 1]).trim()] = 'Lejar'; });
  const sj = ss_().getSheetByName(SHEET_SEJARAH);
  if (sj) sj.getDataRange().getValues().slice(1).forEach(r => { if (r[SJ.STATUS - 1] === 'AKTIF' && String(r[SJ.REF - 1] || '').trim()) s[String(r[SJ.REF - 1]).trim()] = 'Sejarah'; });
  return s;
}

// Analisis tanpa menulis. Status: PADAN | PILIH (staf perlu pilih pelajar) | PENDUA (dilangkau) | TOLAK
function analisisMuatNaik_(mod, rows) {
  if (MOD_MUATNAIK.indexOf(mod) < 0) throw new Error('Mod muat naik tidak sah.');
  if (!Array.isArray(rows) || !rows.length) throw new Error('Tiada baris transaksi dalam fail.');
  if (rows.length > MUATNAIK_MAX) throw new Error('Maksimum ' + MUATNAIK_MAX + ' baris bagi satu muat naik.');
  const tahun = tahunSemasa_(), idx = indeksPelajar_(), sedia = rujukanSedia_(), dalamFail = {};
  const out = rows.map((x, i) => {
    x = x || {};
    const ref = String(x.ref == null ? '' : x.ref).trim().slice(0, 40);
    const o = { i, ref, tarikh: '', tahun: 0, jumlah: 0, namaFail: String(x.nama || '').trim(), icFail: normKp_(x.ic), tingFail: String(x.ting == null ? '' : x.ting).trim(),
                status: 'TOLAK', sebab: '', amaran: '', pelajar: null, calon: [] };
    const tolak = s => { o.sebab = s; return o; };
    if (!ref) return tolak('Tiada No. Rujukan Transaksi');
    if (dalamFail[ref]) { o.status = 'PENDUA'; o.sebab = 'Berulang dalam fail (baris ' + (dalamFail[ref]) + ')'; return o; }
    dalamFail[ref] = i + 2;
    if (sedia[ref]) { o.status = 'PENDUA'; o.sebab = 'Sudah dimasukkan (' + sedia[ref] + ')'; return o; }
    if (x.kod != null && String(x.kod).trim() !== '' && String(x.kod).trim() !== KOD_PUSAT) return tolak('Kod Pusat ' + x.kod + ' bukan maktab ini');
    if (x.jenis != null && String(x.jenis).trim() !== '' && !/CARUMAN/i.test(String(x.jenis))) return tolak('Jenis bayaran "' + x.jenis + '" bukan Wang Caruman');
    o.jumlah = rnd2_(x.nilai);
    if (!(o.jumlah > 0) || isNaN(Number(x.nilai))) return tolak('Nilai bayaran tidak sah');
    if (x.nominal != null && String(x.nominal).trim() !== '' && Math.abs(rnd2_(x.nominal) - o.jumlah) > 0.004) o.amaran = 'Nilai nominal RM' + rnd2_(x.nominal).toFixed(2) + ' berbeza';
    const t = parseMasaTransaksi_(x.masa);
    if (!t) return tolak('Masa transaksi tidak sah');
    if (t.getTime() > Date.now() + 36 * 3600000) return tolak('Tarikh pada masa hadapan');
    o.tarikhObj = t; o.tarikh = fmtTgl_(t); o.tahun = t.getFullYear();
    if (mod === 'LEJAR' && o.tahun !== tahun) return tolak('Tahun ' + o.tahun + ' bukan tahun semasa (' + tahun + '). Guna mod Sejarah untuk tahun lepas.');
    if (mod === 'SEJARAH' && o.tahun > tahun) return tolak('Tahun ' + o.tahun + ' belum bermula dalam sistem');
    if (!o.icFail) return tolak('Tiada No. IC');

    const c = idx.ic[o.icFail] || [];
    const amaranTing = p => { const a = /([1-5])/.exec(o.tingFail), b = /^F([1-5])$/.exec(p.tab); return (a && b && a[1] !== b[1]) ? 'Fail: Tingkatan ' + a[1] + ', Sheet: ' + p.tab : ''; };
    if (c.length === 1) {
      o.status = 'PADAN'; o.pelajar = ringkasPelajar_(c[0]);
      const a = amaranTing(c[0]); if (a) o.amaran = o.amaran ? o.amaran + '; ' + a : a;
      return o;
    }
    if (c.length > 1) { o.status = 'PILIH'; o.sebab = 'No. IC dikongsi ' + c.length + ' pelajar dalam Sheet'; o.calon = c.map(ringkasPelajar_); return o; }
    const ikutNama = idx.semua.map(p => ({ p, s: skorNama_(o.namaFail, p.nama) })).filter(z => z.s >= 0.6).sort((a, b) => b.s - a.s).slice(0, 3);
    if (ikutNama.length) { o.status = 'PILIH'; o.sebab = 'No. IC tiada dalam Sheet; nama hampir sama'; o.calon = ikutNama.map(z => Object.assign(ringkasPelajar_(z.p), { kp: z.p.kp })); return o; }
    return tolak('Pelajar tidak dijumpai (No. IC & nama)');
  });
  return { out, idx, tahun };
}

function ringkasanMuatNaik_(out) {
  const r = { baris: out.length, padan: 0, pilih: 0, pendua: 0, tolak: 0, amaran: 0, jumlahPadan: 0, jumlahSemua: 0 };
  out.forEach(o => {
    r[o.status.toLowerCase()]++;
    if (o.amaran) r.amaran++;
    if (o.status === 'PADAN') r.jumlahPadan = rnd2_(r.jumlahPadan + o.jumlah);
    r.jumlahSemua = rnd2_(r.jumlahSemua + (o.jumlah || 0));
  });
  return r;
}
const awamBaris_ = o => ({ i: o.i, ref: o.ref, tarikh: o.tarikh, jumlah: o.jumlah, namaFail: o.namaFail, icFail: o.icFail, tingFail: o.tingFail, status: o.status, sebab: o.sebab, amaran: o.amaran, pelajar: o.pelajar, calon: o.calon });

// Pratonton: tiada apa ditulis
function semakMuatNaik(token, mod, rows) {
  requireRole_(token, [ROLE_ADMIN, ROLE_KERANI]);
  try {
    const a = analisisMuatNaik_(mod, rows);
    return { success: true, mod, tahunSemasa: a.tahun, ringkasan: ringkasanMuatNaik_(a.out), baris: a.out.map(awamBaris_) };
  } catch (e) { return fail_(e.message); }
}

// pilihan: { "<indeks baris>": "<tab>|<no. maktab>" } bagi baris berstatus PILIH
function simpanMuatNaik() { const a = arguments; return tanpaPenapis_(() => simpanMuatNaikAsal_.apply(null, a)); }
function simpanMuatNaikAsal_(token, mod, rows, pilihan, namaFail) {
  const sess = requireRole_(token, [ROLE_ADMIN, ROLE_KERANI]);
  namaFail = String(namaFail || '').trim().slice(0, 200);
  pilihan = pilihan || {};
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    let a;
    try { a = analisisMuatNaik_(mod, rows); } catch (e) { return fail_(e.message); }
    // pilihan staf hanya diterima jika ia salah satu calon
    a.out.forEach(o => {
      if (o.status !== 'PILIH') return;
      const k = pilihan[o.i] != null ? String(pilihan[o.i]) : '';
      const c = o.calon.find(z => z.kunci === k);
      if (c) { o.status = 'PADAN'; o.pelajar = { tab: c.tab, noMaktab: c.noMaktab, nama: c.nama, kunci: c.kunci }; o.dipilih = true; }
      else { o.status = 'TOLAK'; o.sebab = o.sebab + ' — tiada pelajar dipilih'; }
    });
    const masuk = a.out.filter(o => o.status === 'PADAN').sort((x, y) => x.tarikhObj - y.tarikhObj);
    const id = 'MN-' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd-HHmm') + '-' + Utilities.getUuid().slice(0, 4).toUpperCase();
    const catatan = 'Muat naik ' + id + (namaFail ? ' · ' + namaFail : '');
    let jumlah = 0, ditulis = 0;

    if (mod === 'SEJARAH') {
      const data = masuk.map(o => [o.ref, o.tarikhObj, o.tahun, o.pelajar.noMaktab, o.pelajar.nama, o.pelajar.tab, o.icFail, o.namaFail, o.tingFail, o.jumlah, id, 'AKTIF']);
      if (data.length) { const sh = ensureSheet_(SHEET_SEJARAH, SEJARAH_HEAD); sh.getRange(sh.getLastRow() + 1, 1, data.length, SEJARAH_HEAD.length).setValues(data); }
      ditulis = data.length; jumlah = data.reduce((s, r) => s + r[SJ.JUMLAH - 1], 0);
    } else {
      // LEJAR: simulasi berurutan (ikut tarikh) atas baris maya, kemudian tulis sekali gus
      const maya = {}, ubah = {}, lejar = [], kini = new Date();
      masuk.forEach(o => {
        const p = o.pelajar, d = a.idx.tabs[p.tab];
        const k = p.tab + '|' + normMaktab_(p.noMaktab);
        if (!maya[k]) {
          let ri = -1;
          for (let i = 1; i < d.values.length; i++) if (d.values[i][COL.NAMA - 1] && normMaktab_(d.values[i][COL.NO_MAKTAB - 1]) === normMaktab_(p.noMaktab)) { ri = i; break; }
          if (ri < 0) { o.status = 'TOLAK'; o.sebab = 'Pelajar tidak dijumpai semasa menyimpan'; return; }
          maya[k] = { row: d.values[ri].slice(0, LAST_COL), rowIndex: ri + 1, sheet: d.sheet, baki: n(d.values[ri][COL.BAKI - 1]) };
        }
        const m = maya[k];
        const pl = rancangCaruman_(p.tab, m.row, o.jumlah);
        if (pl.ralat) { o.status = 'TOLAK'; o.sebab = pl.ralat; return; }
        if (pl.semasa > m.baki + 0.001) o.amaran = (o.amaran ? o.amaran + '; ' : '') + 'Lebihan bayaran RM' + rnd2_(pl.semasa - Math.max(0, m.baki)).toFixed(2);
        m.baki = rnd2_(m.baki - pl.semasa);
        const kump = Utilities.getUuid();
        pl.bahagian.forEach(b => {
          if (b.jenis !== JENIS.SEMASA) { const col = TCR[b.slot]; m.row[col - 1] = rnd2_(n(m.row[col - 1]) - b.jumlah); ubah[k + '|' + col] = { m, col }; }
          lejar.push([Utilities.getUuid(), kini, m.row[COL.NAMA - 1], m.row[COL.NO_MAKTAB - 1], p.tab, b.jenis, b.slot, b.jumlah, catatan, sess.username, 'AKTIF', '', '', '', a.tahun, o.tarikhObj, o.ref, kump]);
        });
        ditulis++; jumlah += o.jumlah;
      });
      Object.keys(ubah).forEach(key => { const u = ubah[key]; u.m.sheet.getRange(u.m.rowIndex, u.col).setValue(u.m.row[u.col - 1]); });
      if (lejar.length) { const lj = ensureLejar_(); lj.getRange(lj.getLastRow() + 1, 1, lejar.length, LEJAR_HEAD.length).setValues(lejar); }
    }
    jumlah = rnd2_(jumlah);
    if (ditulis) {
      ensureSheet_(SHEET_MUATNAIK, MUATNAIK_HEAD).appendRow([id, new Date(), sess.username, mod, namaFail, ditulis, jumlah, 'AKTIF', '', '', '']);
      audit_(sess.username, 'MUAT_NAIK', id, '', { mod, fail: namaFail, baris: ditulis, jumlah, dipilihStaf: a.out.filter(o => o.dipilih).length });
    }
    const r = ringkasanMuatNaik_(a.out);
    const bermasalah = a.out.filter(o => o.status !== 'PADAN' || o.amaran).map(awamBaris_);
    return { success: true, id: ditulis ? id : '', mod, dimasukkan: ditulis, jumlah, dilangkau: r.pendua, ditolak: r.tolak, amaran: r.amaran, baris: bermasalah,
             message: ditulis ? (ditulis + ' transaksi (RM ' + jumlah.toFixed(2) + ') dimasukkan' + (mod === 'SEJARAH' ? ' sebagai sejarah' : ' ke Lejar') + '. ID: ' + id) : 'Tiada transaksi baharu dimasukkan.' };
  } catch (err) {
    return fail_('Ralat: ' + err.message);
  } finally { lock.releaseLock(); }
}

function senaraiMuatNaik(token) {
  requireRole_(token, [ROLE_ADMIN, ROLE_KERANI]);
  const sh = ss_().getSheetByName(SHEET_MUATNAIK);
  if (!sh) return [];
  return sh.getDataRange().getValues().slice(1).filter(r => r[MN.ID - 1]).reverse().slice(0, 50).map(r => ({
    id: String(r[MN.ID - 1]), tarikh: r[MN.TARIKH - 1] instanceof Date ? Utilities.formatDate(r[MN.TARIKH - 1], Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm') : String(r[MN.TARIKH - 1]),
    oleh: r[MN.OLEH - 1], mod: r[MN.MOD - 1], fail: r[MN.FAIL - 1], baris: n(r[MN.BARIS - 1]), jumlah: n(r[MN.JUMLAH - 1]), status: r[MN.STATUS - 1], sebabBatal: r[MN.SEBAB_BATAL - 1] || ''
  }));
}

// Batal SATU muat naik sepenuhnya (Admin). Lejar: tunggakan lama dipulihkan, baris ditanda BATAL.
function batalMuatNaik() { const a = arguments; return tanpaPenapis_(() => batalMuatNaikAsal_.apply(null, a)); }
function batalMuatNaikAsal_(token, id, sebab) {
  const sess = requireRole_(token, [ROLE_ADMIN]);
  id = String(id || '').trim(); sebab = String(sebab || '').trim();
  if (!sebab) return fail_('Sila nyatakan sebab pembatalan.');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const log = ss_().getSheetByName(SHEET_MUATNAIK);
    const lv = log ? log.getDataRange().getValues() : [];
    let li = -1;
    for (let i = 1; i < lv.length; i++) if (String(lv[i][MN.ID - 1]) === id) { li = i; break; }
    if (li < 0) return fail_('Muat naik tidak dijumpai.');
    if (lv[li][MN.STATUS - 1] !== 'AKTIF') return fail_('Muat naik ini sudah dibatalkan.');
    const mod = lv[li][MN.MOD - 1], kini = new Date();
    let bil = 0;
    if (mod === 'SEJARAH') {
      const sh = ss_().getSheetByName(SHEET_SEJARAH);
      const v = sh ? sh.getDataRange().getValues() : [];
      const st = v.slice(1).map(r => [String(r[SJ.MUATNAIK - 1]) === id && r[SJ.STATUS - 1] === 'AKTIF' ? (bil++, 'BATAL') : r[SJ.STATUS - 1]]);
      if (st.length) sh.getRange(2, SJ.STATUS, st.length, 1).setValues(st);
    } else {
      const lj = ensureLejar_(), v = lj.getDataRange().getValues(), awal = 'Muat naik ' + id;
      const baris = [];
      for (let i = 1; i < v.length; i++) if (v[i][LJ.STATUS - 1] === 'AKTIF' && String(v[i][LJ.CATATAN - 1]).indexOf(awal) === 0) baris.push(i);
      if (baris.some(i => v[i][LJ.JENIS - 1] === JENIS.SEMASA && parseInt(v[i][LJ.TAHUN - 1], 10) !== tahunSemasa_())) return fail_('Muat naik tahun lepas tidak boleh dibatalkan.');
      // pulihkan tunggakan lama (pelajar mesti masih di tab yang sama)
      const tabs = {};
      for (let k = 0; k < baris.length; k++) {
        const r = v[baris[k]];
        if (r[LJ.JENIS - 1] === JENIS.SEMASA) continue;
        const tab = String(r[LJ.TAB - 1]);
        if (!tabs[tab]) { tabs[tab] = readTab_(tab); if (!tabs[tab]) return fail_('Tab ' + tab + ' tidak dijumpai; tunggakan tidak dapat dipulihkan.'); }
        const d = tabs[tab];
        let ri = -1;
        for (let i = 1; i < d.values.length; i++) if (d.values[i][COL.NAMA - 1] && normMaktab_(d.values[i][COL.NO_MAKTAB - 1]) === normMaktab_(r[LJ.NO_MAKTAB - 1])) { ri = i; break; }
        if (ri < 0) return fail_('Pelajar ' + r[LJ.NO_MAKTAB - 1] + ' tiada lagi dalam ' + tab + '; batalkan bayaran satu persatu.');
        const col = TCR[parseInt(r[LJ.SLOT - 1], 10)];
        d.values[ri][col - 1] = rnd2_(n(d.values[ri][col - 1]) + n(r[LJ.JUMLAH - 1]));
        (d.ubah = d.ubah || {})[ri + '|' + col] = [ri + 1, col, d.values[ri][col - 1]];
      }
      Object.keys(tabs).forEach(t => Object.keys(tabs[t].ubah || {}).forEach(k => { const u = tabs[t].ubah[k]; tabs[t].sheet.getRange(u[0], u[1]).setValue(u[2]); }));
      baris.forEach(i => { lj.getRange(i + 1, LJ.STATUS, 1, 4).setValues([['BATAL', kini, sess.username, sebab]]); });
      bil = baris.length;
    }
    log.getRange(li + 1, MN.STATUS, 1, 4).setValues([['BATAL', kini, sess.username, sebab]]);
    audit_(sess.username, 'BATAL_MUAT_NAIK', id, { mod, baris: n(lv[li][MN.BARIS - 1]), jumlah: n(lv[li][MN.JUMLAH - 1]) }, { sebab, barisDibatal: bil });
    return { success: true, message: 'Muat naik ' + id + ' dibatalkan.' };
  } catch (err) {
    return fail_('Ralat: ' + err.message);
  } finally { lock.releaseLock(); }
}

// Transaksi sejarah AKTIF mengikut No. Maktab (dibaca oleh kad)
function sejarahMengikutPelajar_() {
  const out = {};
  const sh = ss_().getSheetByName(SHEET_SEJARAH);
  if (!sh) return out;
  sh.getDataRange().getValues().slice(1).forEach(r => {
    if (r[SJ.STATUS - 1] !== 'AKTIF' || !r[SJ.NO_MAKTAB - 1]) return;
    const t = r[SJ.TARIKH - 1] instanceof Date ? r[SJ.TARIKH - 1] : parseMasaTransaksi_(r[SJ.TARIKH - 1]);
    const k = normMaktab_(r[SJ.NO_MAKTAB - 1]);
    (out[k] = out[k] || []).push({ tarikh: t, tahun: parseInt(r[SJ.TAHUN - 1], 10) || (t ? t.getFullYear() : 0), ref: String(r[SJ.REF - 1]), jumlah: n(r[SJ.JUMLAH - 1]) });
  });
  return out;
}
