/************************************************************
 * Surat.gs — Surat notis tunggakan dan Kad Rekod Bayaran (HTML untuk cetak/simpan PDF di pelayar)
 * Pelayan hanya menghasilkan HTML (data sheet di-escape). Pelayar memaparkan dalam iframe dan mencetak.
 ************************************************************/

const BULAN_PENUH_ = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
function tarikhMalay_(d) { return d.getDate() + ' ' + BULAN_PENUH_[d.getMonth()] + ' ' + d.getFullYear(); }
function h_(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
const fmtRm_ = v => Number(v || 0).toFixed(2);

// Logo: thumbnail kecil (diulang dalam setiap surat). Gagal senyap jika fail tak dapat dicapai.
function imejB64_(fileId) {
  if (!fileId) return '';
  const cache = CacheService.getScriptCache(), ck = 'img_' + fileId;
  try { const hit = cache.get(ck); if (hit) return hit; } catch (e) {}
  try {
    const file = DriveApp.getFileById(fileId);
    const blob = file.getThumbnail() || file.getBlob();
    const out = 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes());
    if (out.length < 90000) { try { cache.put(ck, out, 21600); } catch (e) {} }
    return out;
  } catch (e) { return ''; }
}

// ---------- Maklumat satu pelajar untuk surat/kad ----------
function maklumatCetak_(tab, noMaktab, peta) {
  const f = cariPelajar_(tab, noMaktab);
  if (!f) return null;
  const mk = normMaktab_(f.row[COL.NO_MAKTAB - 1]);
  const bayaran = peta ? (peta.aktif[mk] || []) : bayaranAktif_(mk);
  return { tab, rowIndex:f.rowIndex, nama:String(f.row[COL.NAMA - 1] || ''), noMaktab:mk, kp:normKp_(f.row[COL.NO_KP - 1]), noAkaun:String(f.row[COL.NO_AKAUN - 1] || ''),
           kelas:String(f.row[COL.KELAS - 1] || ''), homeroom:String(f.row[COL.GURU - 1] || ''), kategori:String(f.row[COL.KATEGORI - 1] || ''), tarikhDaftar:f.row[COL.TARIKH_DAFTAR - 1], status:kiraStatus_(f.row, bayaran, akhirTarikhAsas_()), bayaran };
}

// ---------- CSS ----------
function cssSurat_() {
  return `
  @page { size:A4 portrait; margin:1.2cm 1.8cm 1.2cm 1.8cm; }
  html, body { margin:0; padding:0; font-family:Arial,sans-serif; font-size:9.5pt; color:#000; }
  .surat { page-break-after:always; break-after:page; page-break-inside:avoid; break-inside:avoid; height:262mm; overflow:hidden; }
  .surat.akhir { page-break-after:auto; break-after:auto; }
  table.kop { width:100%; border-collapse:collapse; border-bottom:2.5px solid #000; margin-bottom:4px; }
  td.kop-jata { width:75px; vertical-align:middle; text-align:center; }
  td.kop-teks { vertical-align:middle; text-align:left; padding:0 8px; }
  td.kop-teks .nm { font-size:11.5pt; font-weight:bold; margin:0 0 1px; } td.kop-teks .caw { font-size:10pt; font-weight:bold; margin:0 0 2px; } td.kop-teks .alm { font-size:8.5pt; line-height:1.45; }
  td.kop-kanan { width:195px; vertical-align:top; text-align:right; }
  .tel-tbl { margin-left:auto; font-size:8pt; line-height:1.6; border-collapse:collapse; } .tel-tbl td { padding:0 1px; vertical-align:top; }
  .ruj { text-align:right; font-size:9pt; line-height:1.7; margin:6px 0 8px; }
  .tuan { font-size:9.5pt; margin:0 0 4px; } .tajuk { font-weight:bold; text-decoration:underline; font-size:10pt; display:block; margin:6px 0; }
  table.info { border:none; border-collapse:collapse; margin-bottom:6px; } table.info td { padding:1.5px 0; font-size:9.5pt; vertical-align:top; }
  table.info td:nth-child(1) { width:140px; } table.info td:nth-child(2) { width:14px; }
  p.isi { font-size:9.5pt; text-align:justify; margin:4px 0; line-height:1.6; }
  table.jadual { width:100%; border-collapse:collapse; margin:6px 0 8px; font-size:9pt; }
  table.jadual th { border:1px solid #000; padding:4px 6px; text-align:center; background:#d9d9d9; font-size:8.5pt; }
  table.jadual td { border:1px solid #000; padding:4px 6px; text-align:center; font-size:9pt; } table.jadual td:first-child { text-align:left; } td.jumlah { font-weight:bold; }
  .slogan { margin:6px 0 3px; font-size:9.5pt; line-height:1.7; } .ttd { margin-top:10px; font-size:9.5pt; line-height:1.6; } .ruang-ttd { height:38px; } .nama-pengetua { font-weight:bold; }
  .footer { margin-top:14px; border-top:1px solid #bbb; padding-top:4px; text-align:center; font-size:7pt; color:#555; font-style:italic; line-height:1.6; }`;
}
function cssKad_() {
  return `
  @page { size:A4 landscape; margin:7mm 8mm; }
  html, body { margin:0; padding:0; font-family:Arial,Helvetica,sans-serif; font-size:7.6pt; color:#000; }
  .kad { page-break-after:always; break-after:page; page-break-inside:avoid; height:194mm; overflow:hidden; position:relative; }
  .kad.akhir { page-break-after:auto; break-after:auto; }
  table { border-collapse:collapse; }
  .kepala { width:100%; margin-bottom:4mm; } .kepala td { vertical-align:middle; }
  .kepala .logo { width:50mm; } .kepala .logo img { height:15mm; width:auto; }
  .kepala .tajuk { text-align:center; font-weight:bold; font-size:9pt; line-height:1.45; padding-right:50mm; }
  table.id2 { width:100%; margin-bottom:3mm; } table.id2>tbody>tr>td { vertical-align:top; } td.kiri { width:49.2%; } td.jarak2 { width:1.6%; } td.kanan { width:49.2%; }
  table.in { width:100%; } table.in td { padding:1.4mm 0; font-size:7.6pt; vertical-align:middle; } table.in td.l { width:36mm; border-bottom:1px dotted #000; } table.in td.v { border-bottom:1px dotted #000; }
  table.in td.n, table.in td.l.n { border-bottom:0; padding:0.8mm 0; }
  .kotak { display:inline-block; width:5mm; height:5mm; border:1px solid #000; text-align:center; line-height:5mm; font-size:8.5pt; font-weight:bold; margin-right:0.3mm; }
  table.kat { margin:5mm 0 0; } table.kat td { padding:0.4mm 4mm 0.4mm 0; font-size:7.6pt; white-space:nowrap; }
  .cb { display:inline-block; width:3.2mm; height:3.2mm; border:1px solid #000; vertical-align:middle; margin-right:1.4mm; font-size:8pt; line-height:3mm; text-align:center; }
  .dua { width:100%; } .dua>tbody>tr>td { vertical-align:top; width:49.2%; } .dua>tbody>tr>td.jarak { width:1.6%; }
  table.tahun { width:100%; table-layout:fixed; border:1px solid #000; } table.tahun td, table.tahun th { border:1px solid #000; padding:0 1.4mm; text-align:center; height:8mm; font-size:7.4pt; overflow:hidden; }
  table.tahun th { font-size:6.6pt; line-height:1.15; height:8mm; } table.tahun td.bul { text-align:left; font-weight:bold; font-size:6.8pt; } table.tahun td.k { text-align:right; }
  table.tahun td.atas { text-align:left; height:8mm; border-bottom:1px solid #000; font-size:7.6pt; }
  .col1 { width:21%; } .col2 { width:17%; } .col3 { width:26%; } .col4 { width:18%; } .col5 { width:18%; }
  .resit { font-size:6.2pt; line-height:1.1; word-break:break-all; }
  .nota-kad { font-size:6.2pt; margin-top:2mm; color:#222; }`;
}
const bungkus_ = (css, badan) => '<!DOCTYPE html><html><head><meta charset="utf-8"><title>eYuran</title><style>' + css + '</style></head><body>' + badan + '</body></html>';

// ---------- Surat notis ----------
function badanSurat_(m, imej, tarikh, tarikhAkhirBayar, akhir) {
  const st = m.status;
  const jata = imej.jata ? `<img src="${imej.jata}" style="height:65px;width:auto">` : '', mrsm = imej.mrsm ? `<img src="${imej.mrsm}" style="height:38px;width:auto">` : '';
  return `<div class="surat${akhir ? ' akhir' : ''}">
<table class="kop"><tr>
  <td class="kop-jata">${jata}</td>
  <td class="kop-teks"><div class="nm">MAKTAB RENDAH SAINS MARA</div><div class="caw">Sultan Azlan Shah</div><div class="alm">KM 13, Jalan Kuala Kangsar &ndash; Gerik<br>33020 Kuala Kangsar, Perak</div></td>
  <td class="kop-kanan"><div style="margin-bottom:4px">${mrsm}</div><table class="tel-tbl"><tr><td>Tel</td><td>: ${h_(SCHOOL_TEL)}</td></tr><tr><td>Faks</td><td>: ${h_(SCHOOL_FAKS)}</td></tr><tr><td>Laman Web</td><td>: ${h_(SCHOOL_WEB)}</td></tr></table></td>
</tr></table>
<div class="ruj">Ruj. No &nbsp;: MRSMSAS.700-4/3/10 ( )<br>Tarikh &nbsp;&nbsp;&nbsp;: ${h_(tarikh)}</div>
<p class="tuan">Tuan / Puan,</p>
<span class="tajuk">NOTIS TUNGGAKAN BAYARAN YURAN PELAJAR</span>
<table class="info">
  <tr><td>NAMA PELAJAR</td><td>:</td><td><b>${h_(m.nama) || '-'}</b></td></tr>
  <tr><td>HOMEROOM</td><td>:</td><td>${h_(m.homeroom) || '-'}</td></tr>
  <tr><td>NO. AKAUN</td><td>:</td><td>${h_(m.noAkaun) || '-'}</td></tr>
</table>
<p class="isi">Perkara di atas dengan segala hormatnya adalah dirujuk.</p>
<p class="isi">2.&nbsp;&nbsp;&nbsp;&nbsp;Adalah dimaklumkan bahawa yuran anak tuan / puan mempunyai tunggakan seperti berikut:</p>
<table class="jadual">
  <thead><tr><th>JENIS YURAN</th><th>JUMLAH TUNGGAKAN (RM)</th></tr></thead>
  <tbody>
    <tr><td>Wang Caruman</td><td class="jumlah">${fmtRm_(st.tunggakanCaruman)}</td></tr>
    <tr><td>Pendaftaran</td><td class="jumlah">${fmtRm_(st.tunggakanYuran)}</td></tr>
    <tr><td><b>JUMLAH</b></td><td class="jumlah">${fmtRm_(st.jumlahTunggakan)}</td></tr>
  </tbody>
</table>
<p class="isi">3.&nbsp;&nbsp;&nbsp;&nbsp;Pihak kami memohon jasa baik tuan / puan untuk membuat pembayaran seperti jumlah yang dinyatakan di atas menggunakan aplikasi MARAeps atau laman sesawang <b>www.bayar.maraeps.my</b> atau tunai di mana-mana kaunter MARA yang berhampiran <b>sebelum ${h_(tarikhAkhirBayar)}</b>.</p>
<p class="isi">4.&nbsp;&nbsp;&nbsp;&nbsp;Sekiranya tuan/puan telah membuat pembayaran tersebut, sila serahkan bukti pembayaran / salinan resit dan emel ke: <b>${h_(EMEL_CARUMAN)}</b> beserta nama dan tingkatan untuk direkodkan. Sila hubungi <b>${h_(PIC_NAMA)}</b> di talian ${h_(PIC_TEL)}, sekiranya tuan / puan memerlukan penerangan lanjut.</p>
<p class="isi">Sekian, terima kasih.</p>
<div class="slogan"><b>&ldquo;MALAYSIA MADANI&rdquo;</b><br><b>&ldquo;BERKHIDMAT UNTUK NEGARA&rdquo;</b><br><b>&ldquo;LUAR BANDAR SEJAHTERA&rdquo;</b></div>
<div class="ttd">Saya yang menjalankan amanah,<br><div class="ruang-ttd"></div><div class="nama-pengetua">${h_(PENGETUA_NAMA)}</div>Pengetua<br>Maktab Rendah Sains MARA<br>Sultan Azlan Shah</div>
<div class="footer">NOTIS INI ADALAH CETAKAN KOMPUTER DAN TIDAK MEMERLUKAN TANDATANGAN<br>SILA ABAIKAN NOTIS INI JIKA TELAH MEMBUAT PEMBAYARAN<br>NOTIS INI TIDAK TERMASUK TUNGGAKAN BAYARAN YURAN KOPERASI DAN MUAFAKAT (SEKIRANYA ADA)</div>
</div>`;
}
function htmlSurat_(senarai) {
  const imej = { jata:imejB64_(LOGO_JATA_FILE_ID), mrsm:imejB64_(LOGO_FILE_ID) };
  const tarikh = tarikhMalay_(sekarang_()), akhirBayar = String(getSetting_('TARIKH_AKHIR_BAYAR', TARIKH_AKHIR_BAYAR_LALAI));
  return bungkus_(cssSurat_(), senarai.map((m, i) => badanSurat_(m, imej, tarikh, akhirBayar, i === senarai.length - 1)).join(''));
}

// ---------- Kad Rekod Bayaran (A4 landskap, satu helaian setiap pelajar) ----------
const BULAN_KAD_ = ['JANUARI', 'FEBRUARI', 'MAC', 'APRIL', 'MEI', 'JUN', 'JULAI', 'OGOS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DISEMBER'];
function fmtKpKad_(kp) { const d = String(kp || '').replace(/\D/g, ''); return d.length === 12 ? d.slice(0, 6) + '-' + d.slice(6, 8) + '-' + d.slice(8) : String(kp || ''); }
function tarikhPendek_(d) { return d instanceof Date ? fmtTarikh_(d) : String(d == null ? '' : d); }
const kotakHuruf_ = v => String(v || '').split('').map(c => '<span class="kotak">' + h_(c) + '</span>').join('');
const tanda_ = (nama, ya) => '<td><span class="cb">' + (ya ? '&#10003;' : '') + '</span>' + nama + '</td>';

function jadualTahunKad_(m, t, penuh, isi) {   // penuh=false: jadual kosong (tahun sebelum sistem)
  const st = m.status, N = bilBulanCaruman_(), asas = akhirTarikhAsas_(), mulaPos = awalBulan_(asas, N), berlalu = st.bulanDikenakan;
  const rekod = {}; st.rekodBulan.forEach(r => { rekod[r.tahun + '-' + r.bulan] = r; });
  const kadar = (isi && !st.kadarTiada && !st.dikecualikan) ? st.kadar : '';
  let baris = '';
  const yb = isi ? m.bayaran.filter(b => b.jenis === JENIS_YURAN && b.tarikh && b.tarikh.getTime() > asas.getTime()) : [];
  const yTgl = yb.length ? fmtTarikh_(yb.map(b => b.tarikh).sort((a, b) => b - a)[0]) : '', yRes = yb.map(b => b.rujukan).filter((x, i, a) => x && a.indexOf(x) === i).join(', '), yJml = yb.reduce((j, b) => j + b.sen, 0) / 100;
  baris += `<tr><td class="bul">YURAN PENDAFTARAN</td><td>${h_(yTgl)}</td><td class="resit">${h_(yRes)}</td><td class="k">${yb.length ? fmtRm_(yJml) : ''}</td><td class="k">${isi ? fmtRm_(st.tunggakanYuran) : ''}</td></tr>`;
  for (let b = 1; b <= 12; b++) {
    const bil = b <= N && isi, pos = t * N + (b - 1), r = bil ? rekod[t + '-' + b] : null, sudah = bil && pos >= mulaPos && pos < mulaPos + berlalu;
    const dibayar = r ? r.dibayar : 0, baki = sudah ? Math.max(0, st.kadar - dibayar) : '';
    baris += `<tr><td class="bul">${BULAN_KAD_[b - 1]}</td><td>${r ? h_(r.tarikh) : ''}</td><td class="resit">${r ? h_(r.rujukan) : ''}</td><td class="k">${r ? fmtRm_(dibayar) : ''}</td><td class="k">${sudah ? fmtRm_(baki) : ''}</td></tr>`;
  }
  return `<table class="tahun"><tr><td colspan="2" class="atas">TAHUN : <b>${t}</b></td><td colspan="3" class="atas">KADAR CARUMAN : RM <b>${kadar === '' ? '' : fmtRm_(kadar)}</b></td></tr>
<tr><th class="col1">BULAN</th><th class="col2">TARIKH<br>BAYARAN</th><th class="col3">NO. RESIT<br>BAYARAN</th><th class="col4">JUMLAH<br>BAYARAN</th><th class="col5">JUMLAH<br>TUNGGAKAN</th></tr>${baris}</table>`;
}

// Kad Rekod Bayaran: A4 landskap, satu helaian setiap pelajar; dua jadual tahun (kiri: tahun sebelumnya, kanan: tahun semasa)
function badanKad_(m, akhir, imej) {
  const st = m.status, N = bilBulanCaruman_(), asas = akhirTarikhAsas_(), mulaPos = awalBulan_(asas, N), berlalu = st.bulanDikenakan;
  const akhirPos = mulaPos + Math.max(berlalu, st.rekodBulan.length) - 1, tahunAwal = Math.floor(mulaPos / N), tahunKanan = Math.max(tahunAwal, Math.floor(Math.max(akhirPos, mulaPos) / N));
  const kat = String(m.kategori || '').toUpperCase(), kecuali = st.dikecualikan;
  const logo = imej && imej.mrsm ? `<img src="${imej.mrsm}">` : '';
  const kiriIsi = (tahunKanan - 1) >= tahunAwal;
  return `<div class="kad${akhir ? ' akhir' : ''}">
<table class="kepala"><tr><td class="logo">${logo}</td><td class="tajuk">REKOD BAYARAN YURAN PERSEKOLAHAN<br>MAKTAB RENDAH SAINS MARA SULTAN AZLAN SHAH</td></tr></table>
<table class="id2"><tr><td class="kiri">
  <table class="in"><tr><td class="l">NAMA PELAJAR</td><td class="v">: <b>${h_(m.nama)}</b></td></tr>
  <tr><td class="l">NO. KAD PENGENALAN</td><td class="v">: <b>${h_(fmtKpKad_(m.kp))}</b></td></tr>
  <tr><td class="l">ALAMAT TETAP</td><td class="v">:</td></tr></table>
  <table class="kat"><tr>${tanda_('AWAM', /AWAM/.test(kat))}${tanda_('BUDI', /BUDI/.test(kat))}${tanda_('PETRONAS', /PETRONAS/.test(kat))}${tanda_('WANG CARUMAN', !kecuali)}</tr><tr>${tanda_('ANAK MARA', /ANAK MARA/.test(kat))}${tanda_('TUNAS GELIGA', /TUNAS/.test(kat))}${tanda_('LAIN-LAIN', /LAIN/.test(kat))}${tanda_('WANG SAKU', /WANG SAKU/.test(kat))}</tr></table>
</td><td class="jarak2"></td><td class="kanan">
  <table class="in"><tr><td class="l n">NO. AKAUN</td><td class="n">${kotakHuruf_(m.noAkaun)}</td></tr>
  <tr><td class="l n">NO. MAKTAB</td><td class="n">${kotakHuruf_(m.noMaktab)}</td></tr>
  <tr><td class="l">NO. TELEFON</td><td class="v">:</td></tr>
  <tr><td class="l">TARIKH DAFTAR</td><td class="v">: <b>${h_(tarikhPendek_(m.tarikhDaftar))}</b></td></tr>
  <tr><td class="l">HOMEROOM</td><td class="v">: <b>${h_(m.homeroom)}</b></td></tr></table>
</td></tr></table>
<table class="dua"><tr><td>${jadualTahunKad_(m, tahunKanan - 1, true, kiriIsi)}</td><td class="jarak"></td><td>${jadualTahunKad_(m, tahunKanan, true, true)}</td></tr></table>
<div class="nota-kad">${kecuali ? 'Pelajar dikecualikan daripada caruman bulanan. ' : st.kadarTiada ? 'Kadar caruman sebulan belum ditetapkan. ' : ''}Jumlah tunggakan caruman: <b>RM ${fmtRm_(st.tunggakanCaruman)}</b> &nbsp;|&nbsp; Yuran pendaftaran: <b>RM ${fmtRm_(st.tunggakanYuran)}</b> &nbsp;|&nbsp; Termasuk tunggakan terdahulu pada ${h_(fmtTarikh_(asas))}: caruman RM ${fmtRm_(st.asasCaruman)}, yuran RM ${fmtRm_(st.asasYuran)} (tarikh/resit tiada dalam sistem)${st.dibayarSehingga ? ' &nbsp;|&nbsp; Caruman dibayar sehingga: <b>' + h_(st.dibayarSehingga) + '</b>' : ''}. Dicetak ${h_(tarikhMalay_(sekarang_()))}.</div>
</div>`;
}
function htmlKad_(senarai) { const imej = { mrsm:imejB64_(LOGO_FILE_ID) }; return bungkus_(cssKad_(), senarai.map((m, i) => badanKad_(m, i === senarai.length - 1, imej)).join('')); }

// ---------- API ----------
function suratSaya(token) {
  try {
    const s = wajibIbuBapa_(token), m = maklumatCetak_(s.tab, s.noMaktab);
    if (!m) return fail_('Rekod pelajar tidak dijumpai.');
    return { success:true, bil:1, html:htmlSurat_([m]) };
  } catch (err) { return fail_(String(err.message || 'Ralat sistem.')); }
}
function kumpulCetak_(items) {
  if (!Array.isArray(items) || !items.length) throw new Error('Pilih sekurang-kurangnya seorang pelajar.');
  if (items.length > SURAT_MAKS) throw new Error('Terlalu banyak pelajar (maksimum ' + SURAT_MAKS + ' setiap cetakan).');
  const peta = bacaBayaranMap_(), senarai = [], tidakJumpa = [], dilihat = {};
  items.forEach(x => {
    const k = String(x && x.tab) + '|' + normMaktab_(x && x.noMaktab);
    if (dilihat[k]) return; dilihat[k] = true;
    const m = maklumatCetak_(String(x && x.tab || ''), x && x.noMaktab, peta);
    if (m) senarai.push(m); else tidakJumpa.push(normMaktab_(x && x.noMaktab));
  });
  if (!senarai.length) throw new Error('Tiada pelajar yang sah dijumpai.');
  return { senarai, tidakJumpa };
}
function suratStaf(token, items) {
  try {
    const sesi = wajibStaf_(token, [ROLE_ADMIN, ROLE_KERANI]), k = kumpulCetak_(items);
    audit_(sesi.username, 'CETAK_SURAT', '', '', { bil:k.senarai.length });
    return { success:true, bil:k.senarai.length, tidakJumpa:k.tidakJumpa, html:htmlSurat_(k.senarai) };
  } catch (err) { return fail_(String(err.message || 'Ralat sistem.')); }
}
function kadStaf(token, items) {
  try {
    const sesi = wajibStaf_(token, [ROLE_ADMIN, ROLE_KERANI, ROLE_BENDAHARI]), k = kumpulCetak_(items);
    audit_(sesi.username, 'CETAK_KAD', '', '', { bil:k.senarai.length });
    return { success:true, bil:k.senarai.length, tidakJumpa:k.tidakJumpa, html:htmlKad_(k.senarai) };
  } catch (err) { return fail_(String(err.message || 'Ralat sistem.')); }
}
