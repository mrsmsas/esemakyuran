/************************************************************
 * Kewangan.gs — Peraturan pengiraan tunggakan (satu tempat sahaja)
 *
 * Peraturan (daripada pemilik sistem):
 *  - Caruman sebulan berbeza bagi setiap pelajar; angka sebenar ialah KOLUM Y (tunggakan caruman),
 *    terkini sehingga tarikh asas (14 Dis 2026).
 *  - Bayaran ditolak daripada Y. Bayaran bertarikh pada/sebelum tarikh asas sudah ada dalam Y: DIABAIKAN.
 *  - Kolum Z (tunggakan tahun semasa) diabaikan, kecuali jika negatif: itu lebihan bayaran.
 *  - Tunggakan yuran pendaftaran ialah KOLUM Q; bayaran yuran ditolak daripadanya (berasingan daripada caruman).
 * Semua jumlah dikira dalam sen (integer) untuk elak ralat titik terapung.
 ************************************************************/

function sen_(v) { const f = parseFloat(v); return isNaN(f) ? 0 : Math.round(f * 100); }
function rm_(sen) { return Math.round(sen) / 100; }

// Tarikh: Date, atau teks dd/mm/yyyy (masa pilihan). Pulangkan Date atau null.
function parseTarikh_(v) {
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
  const m = String(v == null ? '' : v).match(/(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})/);
  if (!m) return null;
  const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  return isNaN(d.getTime()) ? null : d;
}
// Akhir hari tarikh asas: bayaran sehingga 23:59:59 hari itu dianggap sudah termasuk dalam Y.
function akhirTarikhAsas_() {
  const d = parseTarikh_(getSetting_('TARIKH_ASAS', TARIKH_ASAS_LALAI)) || parseTarikh_(TARIKH_ASAS_LALAI);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

// Baca bayaran AKTIF seorang pelajar (No. Maktab). Baris batal diabaikan.
function bayaranAktif_(noMaktab) {
  const sh = ss_().getSheetByName(SHEET_BAYARAN);
  const id = normMaktab_(noMaktab);
  if (!sh || !id) return [];
  const v = sh.getDataRange().getValues();
  const out = [];
  for (let i = 1; i < v.length; i++) {
    const r = v[i];
    if (normMaktab_(r[BYR.NO_MAKTAB - 1]) !== id) continue;
    if (String(r[BYR.STATUS - 1]).trim().toUpperCase() !== STATUS_AKTIF) continue;
    out.push({
      rujukan: String(r[BYR.RUJUKAN - 1] || ''), tarikh: parseTarikh_(r[BYR.TARIKH_BAYAR - 1]),
      jenis: String(r[BYR.JENIS - 1] || '').trim().toUpperCase(), sen: sen_(r[BYR.JUMLAH - 1])
    });
  }
  return out;
}

// Kira status kewangan seorang pelajar daripada baris F1–F5 dan senarai bayaran aktif.
//  Pulangkan semua jumlah dalam RM. `bayaranDikira` ialah bayaran selepas tarikh asas sahaja.
function kiraStatus_(row, bayaran, akhirAsas) {
  const asasY = sen_(row[COL.JML_TGK_CARUMAN - 1]), asasQ = sen_(row[COL.JML_TGK_YUR - 1]), z = sen_(row[COL.BAKI - 1]);
  const lebihanAsas = Math.max(0, -z) + Math.max(0, -asasY);        // Z negatif = lebihan; Y negatif juga lebihan
  const tgrAsas = Math.max(0, asasY), yuranAsas = Math.max(0, asasQ);

  let byrCaruman = 0, byrYuran = 0, dikira = [], diabaikan = 0;
  (bayaran || []).forEach(b => {
    if (!b.tarikh || b.tarikh.getTime() <= akhirAsas.getTime()) { diabaikan++; return; }   // sudah dalam Y/Q (atau tarikh tak sah)
    if (b.jenis === JENIS_CARUMAN) byrCaruman += b.sen; else if (b.jenis === JENIS_YURAN) byrYuran += b.sen; else return;
    dikira.push(b);
  });

  const tgrCaruman = Math.max(0, tgrAsas - byrCaruman);
  const lebihanCaruman = lebihanAsas + Math.max(0, byrCaruman - tgrAsas);
  const tgrYuran = Math.max(0, yuranAsas - byrYuran);
  const lebihanYuran = Math.max(0, byrYuran - yuranAsas);
  return {
    tunggakanCaruman: rm_(tgrCaruman), tunggakanYuran: rm_(tgrYuran), jumlahTunggakan: rm_(tgrCaruman + tgrYuran),
    lebihanCaruman: rm_(lebihanCaruman), lebihanYuran: rm_(lebihanYuran),
    asasCaruman: rm_(tgrAsas), asasYuran: rm_(yuranAsas),
    bayaranSelepasAsas: rm_(byrCaruman + byrYuran), bilBayaranSelepasAsas: dikira.length, bilDiabaikan: diabaikan
  };
}

// Status pelajar yang sedang log masuk (ibu bapa). Hanya anak sendiri; tiada parameter pelajar daripada pelayar.
function statusSaya(token) {
  try {
    const s = wajibIbuBapa_(token);
    const f = cariPelajar_(s.tab, s.noMaktab);
    if (!f) return fail_('Rekod pelajar tidak dijumpai.');
    const st = kiraStatus_(f.row, bayaranAktif_(s.noMaktab), akhirTarikhAsas_());
    const bayaran = bayaranAktif_(s.noMaktab).filter(b => b.tarikh && b.tarikh.getTime() > akhirTarikhAsas_().getTime())
      .sort((a, b) => b.tarikh - a.tarikh).map(b => ({ tarikh: fmtTarikh_(b.tarikh), jenis: b.jenis === JENIS_YURAN ? 'Yuran Pendaftaran' : 'Wang Caruman', jumlah: rm_(b.sen) }));
    return { success:true, pelajar:pengenalanPelajar_(s.tab, f.rowIndex, f.row), status:st, bayaran, tarikhAsas:fmtTarikh_(akhirTarikhAsas_()) };
  } catch (err) {
    return fail_(String(err.message || 'Ralat sistem.'));
  }
}
function fmtTarikh_(d) { return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); }

// ---------- Kod bayaran dalam fail transaksi (lajur kod_bayaran) -> jenis dalaman ----------
// Dikenali (daripada senarai pemilik sistem):
//   "Wang Caruman"                                   -> CARUMAN (tolak daripada Y)
//   "Pendaftaran (Baru) Tingkatan 1 (2026)", "... 4 (2026)",
//   "Pendaftaran Tingkatan 2..5 (2026)", "Tunggakan Pendaftaran"  -> YURAN (tolak daripada Q)
// Kod lain/baharu TIDAK ditekan senyap: dipulangkan null supaya pratonton muat naik melaporkannya.
function jenisDariKod_(kod) {
  const k = String(kod == null ? '' : kod).replace(/\s+/g, ' ').trim().toLowerCase();
  if (!k) return null;
  if (k === 'wang caruman') return JENIS_CARUMAN;
  if (k === 'tunggakan pendaftaran' || /^pendaftaran( \(baru\))? tingkatan [1-5]( \(\d{4}\))?$/.test(k)) return JENIS_YURAN;
  return null;
}
