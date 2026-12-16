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

// Bayaran AKTIF seorang pelajar (No. Maktab). Baris batal diabaikan. Bacaan penuh tab dibuat dalam Bayaran.gs.
function bayaranAktif_(noMaktab) {
  const id = normMaktab_(noMaktab);
  return id ? (bacaBayaranMap_().aktif[id] || []) : [];
}

// ---------- Bulan caruman ----------
// Caruman dikenakan bagi bulan 1..N setiap tahun (N = Tetapan BULAN_CARUMAN, lalai 11 = Jan–Nov).
const NAMA_BULAN_ = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'];
function sekarang_() { return new Date(); }
function bilBulanCaruman_() { const v = parseInt(getSetting_('BULAN_CARUMAN', 11), 10); return (v >= 1 && v <= 12) ? v : 11; }
// Bilangan bulan berbil (billable) dari awal masa hingga dan termasuk (tahun, bulan)
function kiraBulan_(tahun, bulan, N) { return tahun * N + Math.min(bulan, N); }
// Indeks mutlak bulan berbil PERTAMA selepas bulan tarikh asas (cth. asas 14 Dis 2026, N=11 -> Jan 2027)
function awalBulan_(akhirAsas, N) { return kiraBulan_(akhirAsas.getFullYear(), akhirAsas.getMonth() + 1, N); }
function labelBulan_(pos, N) { const tahun = Math.floor(pos / N), bulan = (pos % N); return { tahun, bulan:bulan + 1, label:NAMA_BULAN_[bulan] + ' ' + tahun }; }

// Peruntukan bayaran caruman (susunan tarikh):
//  1. Setiap bayaran menolak baki Y dahulu (tunggakan lama).
//  2. Bakinya mengisi bulan secara berturutan bermula bulan berbil pertama selepas tarikh asas, K sebulan; bulan belum penuh diisi dahulu.
//  3. Baki lebihan lama (Z/Y negatif) dibawa sebagai kredit awal untuk bulan (bukan untuk Y).
function peruntukBulan_(bayaran, asasY, kadar, kreditAwal, N, pos0) {
  const bulan = [];         // { pos, sen, urus:[{tarikh, rujukan, sen}] }
  let bakiY = asasY, tunggak = 0, kolam = 0, m = 0, isi = 0;
  const isiBulan = (urus) => {
    let baki = urus.sen;
    while (baki > 0 && kadar > 0 && bulan.length < 400) {
      const ruang = kadar - isi, ambil = Math.min(baki, ruang);
      let b = bulan[m]; if (!b) { b = bulan[m] = { pos:pos0 + m, sen:0, urus:[] }; }
      b.sen += ambil; b.urus.push({ tarikh:urus.tarikh, rujukan:urus.rujukan, sen:ambil });
      isi += ambil; baki -= ambil; if (isi >= kadar) { m++; isi = 0; }
    }
    kolam += urus.sen;   // jumlah yang masuk kolam bulan (termasuk yang tak dapat diperuntuk jika K tiada)
  };
  if (kreditAwal > 0) isiBulan({ tarikh:null, rujukan:'Lebihan dibawa', sen:kreditAwal });
  bayaran.forEach(p => {
    const keY = Math.min(p.sen, bakiY); bakiY -= keY; tunggak += keY;
    if (p.sen - keY > 0) isiBulan({ tarikh:p.tarikh, rujukan:p.rujukan, sen:p.sen - keY });
  });
  return { bulan, kolam, bakiY, keY:tunggak };
}

// Kolum F (KATEGORI) bermula "PENGECUALIAN WANG CARUMAN" (termasuk (MARA), DAN TERIMA WANG SAKU, dll.) = dikecualikan caruman bulanan
function dikecualikan_(row) { return /^PENGECUALIAN WANG CARUMAN/.test(String(row[COL.KATEGORI - 1] == null ? '' : row[COL.KATEGORI - 1]).replace(/\s+/g, ' ').trim().toUpperCase()); }

// Kira status kewangan seorang pelajar daripada baris F1–F5 dan senarai bayaran aktif.
//  Y = tunggakan caruman sehingga tarikh asas; K = caruman sebulan; bulan baharu dikenakan K setiap bulan berbil
//  (termasuk bulan semasa). Hanya bayaran SELEPAS tarikh asas dikira. Semua jumlah keluar dalam RM.
function kiraStatus_(row, bayaran, akhirAsas, opsyen) {
  opsyen = opsyen || {};
  const N = opsyen.bilBulan || bilBulanCaruman_(), kini = opsyen.sekarang || sekarang_();
  const kecuali = dikecualikan_(row);
  const asasY = sen_(row[COL.JML_TGK_CARUMAN - 1]), asasQ = sen_(row[COL.JML_TGK_YUR - 1]), z = sen_(row[COL.BAKI - 1]), kadar = kecuali ? 0 : Math.max(0, sen_(row[COL.KADAR - 1]));
  const kreditAwal = Math.max(0, -z) + Math.max(0, -asasY);          // Z negatif = lebihan; Y negatif juga lebihan
  const tgrAsas = Math.max(0, asasY), yuranAsas = Math.max(0, asasQ);

  const car = [];
  let byrYuran = 0, diabaikan = 0;
  (bayaran || []).forEach(b => {
    if (!b.tarikh || b.tarikh.getTime() <= akhirAsas.getTime()) { diabaikan++; return; }   // sudah dalam Y/Q (atau tarikh tak sah)
    if (b.jenis === JENIS_CARUMAN) car.push(b); else if (b.jenis === JENIS_YURAN) byrYuran += b.sen;
  });
  car.sort((a, b) => (a.tarikh - b.tarikh) || String(a.rujukan).localeCompare(String(b.rujukan)));
  const byrCaruman = car.reduce((t, b) => t + b.sen, 0);

  const pos0 = awalBulan_(akhirAsas, N);
  const alok = peruntukBulan_(car, tgrAsas, kadar, kreditAwal, N, pos0);
  const berlalu = Math.max(0, kiraBulan_(kini.getFullYear(), kini.getMonth() + 1, N) - pos0);   // bulan berbil sehingga bulan semasa
  const dikenakan = kadar * berlalu;
  const kolam = Math.max(0, byrCaruman - tgrAsas) + kreditAwal;       // wang yang tinggal selepas Y untuk bulan
  const tunggakanLama = Math.max(0, tgrAsas - byrCaruman);
  const tunggakanSemasa = Math.max(0, dikenakan - kolam);
  const awal = Math.max(0, kolam - dikenakan);                        // dibayar lebih awal daripada bulan yang sudah berlalu
  const penuh = kadar > 0 ? Math.floor(kolam / kadar) : 0, separa = kadar > 0 ? kolam - penuh * kadar : 0;
  const tgrYuran = Math.max(0, yuranAsas - byrYuran);

  const rekodBulan = alok.bulan.map(b => {
    const l = labelBulan_(b.pos, N), tk = b.urus.filter(u => u.tarikh).map(u => u.tarikh).sort((x, y) => y - x)[0];
    return { tahun:l.tahun, bulan:l.bulan, label:l.label, dibayar:rm_(b.sen), penuh:b.sen >= kadar, kadar:rm_(kadar),
             tarikh:tk ? fmtTarikh_(tk) : '', rujukan:b.urus.map(u => u.rujukan).filter((x, i, a) => x && a.indexOf(x) === i).join(', ') };
  });
  return {
    tunggakanLama: rm_(tunggakanLama), tunggakanSemasa: rm_(tunggakanSemasa), tunggakanCaruman: rm_(tunggakanLama + tunggakanSemasa),
    tunggakanYuran: rm_(tgrYuran), jumlahTunggakan: rm_(tunggakanLama + tunggakanSemasa + tgrYuran),
    kadar: rm_(kadar), kadarTiada: kadar <= 0 && !kecuali, dikecualikan: kecuali, bulanDikenakan: berlalu, dikenakanSemasa: rm_(dikenakan),
    dibayarSehingga: penuh > 0 ? labelBulan_(pos0 + penuh - 1, N).label : '', bilBulanPenuh: penuh, bayaranSeparaBulan: rm_(separa),
    bayaranAwal: rm_(awal), kreditAwal: rm_(kreditAwal), lebihanYuran: rm_(Math.max(0, byrYuran - yuranAsas)),
    asasCaruman: rm_(tgrAsas), asasYuran: rm_(yuranAsas), rekodBulan,
    bayaranSelepasAsas: rm_(byrCaruman + byrYuran), bilBayaranSelepasAsas: car.length + (byrYuran > 0 ? 1 : 0), bilDiabaikan: diabaikan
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
