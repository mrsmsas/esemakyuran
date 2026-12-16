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
           kelas:String(f.row[COL.KELAS - 1] || ''), homeroom:String(f.row[COL.GURU - 1] || ''), status:kiraStatus_(f.row, bayaran, akhirTarikhAsas_()), bayaran };
}

// ---------- CSS ----------
function cssSurat_() {
  return `
  @page { size:A4 portrait; margin:1.2cm 1.8cm 1.2cm 1.8cm; }
  html, body { margin:0; padding:0; font-family:Arial,sans-serif; font-size:9.5pt; color:#000; }
  .surat { page-break-after:always; }
  .surat.akhir { page-break-after:auto; }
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
  @page { size:A4 landscape; margin:1cm 1.2cm; }
  html, body { margin:0; padding:0; font-family:Arial,sans-serif; font-size:9pt; color:#000; }
  .kad { page-break-after:always; } .kad.akhir { page-break-after:auto; }
  .kad h1 { font-size:13pt; text-align:center; margin:0 0 2px; } .kad h2 { font-size:10.5pt; text-align:center; margin:0 0 8px; }
  table.id { border-collapse:collapse; width:100%; margin-bottom:8px; } table.id td { padding:2px 6px; font-size:9pt; vertical-align:top; } table.id td.l { width:110px; color:#333; }
  .tahun { font-weight:bold; margin:8px 0 3px; }
  table.rekod { width:100%; border-collapse:collapse; font-size:8.5pt; margin-bottom:6px; }
  table.rekod th { border:1px solid #000; padding:3px 5px; background:#d9d9d9; text-align:center; } table.rekod td { border:1px solid #000; padding:3px 5px; text-align:center; }
  table.rekod td:first-child { text-align:left; } table.rekod td.k { text-align:right; } .sep { background:#fff6d6; }
  .ringkas { margin-top:8px; font-size:9pt; } .ringkas b { font-size:9.5pt; }
  .nota { font-size:7.5pt; color:#444; margin-top:6px; font-style:italic; }`;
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
function badanKad_(m, akhir) {
  const st = m.status, N = bilBulanCaruman_(), kini = sekarang_();
  const mulaPos = awalBulan_(akhirTarikhAsas_(), N), berlalu = st.bulanDikenakan;
  // Tahun yang dipaparkan: dari tahun bulan pertama hingga tahun bulan terakhir (berbayar atau sudah berlalu)
  const rekod = {}; st.rekodBulan.forEach(r => { rekod[r.tahun + '-' + r.bulan] = r; });
  const akhirPos = mulaPos + Math.max(berlalu, st.rekodBulan.length) - 1, tahunAwal = Math.floor(mulaPos / N), tahunAkhir = Math.max(tahunAwal, Math.floor(Math.max(akhirPos, mulaPos) / N));
  let jadual = '';
  for (let t = tahunAwal; t <= tahunAkhir; t++) {
    let baris = '';
    for (let b = 1; b <= N; b++) {
      const pos = t * N + (b - 1), r = rekod[t + '-' + b], sudahBerlalu = pos < mulaPos + berlalu;
      const dibayar = r ? r.dibayar : 0, baki = sudahBerlalu ? Math.max(0, st.kadar - dibayar) : 0;
      baris += `<tr${r && !r.penuh ? ' class="sep"' : ''}><td>${h_(NAMA_BULAN_[b - 1])} ${t}</td><td>${r ? h_(r.tarikh) : ''}</td><td>${r ? h_(r.rujukan) : ''}</td>` +
               `<td class="k">${r ? fmtRm_(dibayar) : ''}${r && !r.penuh ? ' (separa)' : ''}</td><td class="k">${sudahBerlalu ? fmtRm_(baki) : ''}</td></tr>`;
    }
    jadual += `<div class="tahun">Caruman ${t} (RM ${fmtRm_(st.kadar)} sebulan)</div><table class="rekod"><thead><tr><th>Bulan</th><th>Tarikh Bayaran</th><th>No. Resit</th><th>Jumlah Bayaran (RM)</th><th>Baki Bulan (RM)</th></tr></thead><tbody>${baris}</tbody></table>`;
  }
  return `<div class="kad${akhir ? ' akhir' : ''}">
<h1>KAD REKOD BAYARAN YURAN PERSEKOLAHAN</h1><h2>MRSM SULTAN AZLAN SHAH</h2>
<table class="id">
  <tr><td class="l">Nama</td><td><b>${h_(m.nama)}</b></td><td class="l">No. Maktab</td><td>${h_(m.noMaktab)}</td></tr>
  <tr><td class="l">No. KP</td><td>${h_(m.kp)}</td><td class="l">No. Akaun</td><td>${h_(m.noAkaun)}</td></tr>
  <tr><td class="l">Kelas</td><td>${h_(m.tab)} ${h_(m.kelas)}</td><td class="l">Homeroom</td><td>${h_(m.homeroom)}</td></tr>
</table>
<table class="rekod" style="width:auto;margin-bottom:6px"><tbody>
  <tr><td>Tunggakan caruman terdahulu pada ${h_(fmtTarikh_(akhirTarikhAsas_()))} (Y)</td><td class="k">${fmtRm_(st.asasCaruman)}</td></tr>
  <tr><td>Tunggakan yuran pendaftaran pada ${h_(fmtTarikh_(akhirTarikhAsas_()))} (Q)</td><td class="k">${fmtRm_(st.asasYuran)}</td></tr>
</tbody></table>
${st.dikecualikan ? '<div class="nota">Pelajar dikecualikan daripada caruman bulanan.</div>' : st.kadarTiada ? '<div class="nota">Kadar caruman sebulan belum ditetapkan.</div>' : jadual}
<div class="ringkas">Tunggakan caruman: <b>RM ${fmtRm_(st.tunggakanCaruman)}</b> &nbsp;|&nbsp; Tunggakan yuran pendaftaran: <b>RM ${fmtRm_(st.tunggakanYuran)}</b> &nbsp;|&nbsp; Jumlah tunggakan: <b>RM ${fmtRm_(st.jumlahTunggakan)}</b>${st.dibayarSehingga ? ' &nbsp;|&nbsp; Caruman dibayar sehingga: <b>' + h_(st.dibayarSehingga) + '</b>' : ''}</div>
<div class="nota">Dicetak pada ${h_(tarikhMalay_(kini))}. Bayaran sebelum atau pada ${h_(fmtTarikh_(akhirTarikhAsas_()))} sudah termasuk dalam tunggakan terdahulu. Cetakan komputer.</div>
</div>`;
}
function htmlKad_(senarai) { return bungkus_(cssKad_(), senarai.map((m, i) => badanKad_(m, i === senarai.length - 1)).join('')); }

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
