/************************************************************
 * Pdf.gs — Surat notis tunggakan (tunggal & berkelompok)
 ************************************************************/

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

  const getTahun = lab => { const m=String(lab||'').match(/\d{4}/); return m?m[0]:String(lab||''); };
  const labCR = student.labelTahunCaruman.map(getTahun);

  const thTahun   = labCR.map(l=>`<th>${h_(l)}</th>`).join('');
  const tdCaruman = y.tgrCaruman.map(v=>`<td>${fmt(v)}</td>`).join('');
  const tdYuran   = y.tgrYuran.map(v=>`<td>${fmt(v)}</td>`).join('');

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
      <th rowspan="2">JENIS YURAN</th>
      <th colspan="${labCR.length}">TUNGGAKAN BAYARAN UNTUK TAHUN BERIKUT (RM)</th>
      <th rowspan="2">JUMLAH TUNGGAKAN (RM)</th>
    </tr>
    <tr>${thTahun}</tr>
  </thead>
  <tbody>
    <tr>
      <td>Wang Caruman</td>${tdCaruman}
      <td class="jumlah">${fmt(y.jmlTgrCaruman)}</td>
    </tr>
    <tr>
      <td>Pendaftaran</td>${tdYuran}
      <td class="jumlah">${fmt(y.jmlTgrYuran)}</td>
    </tr>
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


// ============ PDF: SURAT TUNGGAL (ibu bapa / admin / kerani) ============
function generateStatementPDF(token, tab, noMaktab) {
  try {
    let t = tab, m = noMaktab;
    if (!getSession_('adm_', token)) {                       // bukan staf => mesti sesi ibu bapa, dan hanya anak sendiri
      const p = getSession_('par_', token);
      if (!p) return fail_('Sesi tamat. Sila log masuk semula.');
      t = p.tab; m = p.noMaktab;
    }
    const f = cariPelajar_(m, t);
    if (!f) return fail_('Rekod tidak dijumpai.');
    const student = mapRow(f.row, f.rowIndex, f.tab, f.headers);
    const html = buildPDF(student, getLogoB64(), getJataB64(), getMaraB64());
    const pdfBlob = Utilities.newBlob(html, 'text/html').getAs('application/pdf');
    const filename = 'Notis_Tunggakan_' + String(student.maklumatDiri.noMaktab).replace(/[^A-Za-z0-9_-]/g, '_') + '.pdf';
    pdfBlob.setName(filename);
    return { success:true, filename, base64:Utilities.base64Encode(pdfBlob.getBytes()) };
  } catch (err) {
    return fail_('Ralat PDF: ' + err.message);
  }
}

// ============ PDF: CETAK BERKELOMPOK (satu PDF, satu helaian setiap pelajar) ============
// items: [{ tab, noMaktab }]
function generateBulkNoticePDF(token, items, label) {
  requireRole_(token, [ROLE_ADMIN, ROLE_KERANI]);   // di luar try: sesi tamat dilontar supaya pelayar minta log masuk semula
  try {
    if (!items || !items.length) return fail_('Tiada pelajar dipilih.');
    if (items.length > BULK_MAX) return fail_('Maksimum ' + BULK_MAX + ' pelajar bagi satu fail PDF.');

    const cache = {};
    const students = [], skipped = [];
    items.forEach(it => {
      const tab = String(it.tab || '');
      if (listTabs_().indexOf(tab) < 0) { skipped.push(it.noMaktab || '?'); return; }
      if (!cache[tab]) cache[tab] = readTab_(tab);
      const d = cache[tab], key = normMaktab_(it.noMaktab);
      for (let i = 1; i < d.values.length; i++) {
        const r = d.values[i];
        if (r[COL.NAMA - 1] && normMaktab_(r[COL.NO_MAKTAB - 1]) === key) {
          students.push(mapRow(r.slice(0, LAST_COL), i + 1, tab, d.headers));
          return;
        }
      }
      skipped.push(it.noMaktab || '?');
    });
    if (!students.length) return fail_('Tiada rekod sah untuk dicetak. Sila muat semula senarai.');

    const imgs = { mrsm:getLogoB64(), jata:getJataB64(), mara:getMaraB64() };
    const tarikh = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd MMM yyyy');
    const body = students.map((s, i) => buildLetterBody_(s, imgs, tarikh, i === students.length - 1)).join('');
    const pdfBlob = Utilities.newBlob(wrapLetters_(body), 'text/html').getAs('application/pdf');
    const safe = String(label || 'Notis').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 60);
    const filename = 'Notis_Tunggakan_' + safe + '.pdf';
    pdfBlob.setName(filename);
    return { success:true, filename, count:students.length, skipped, base64:Utilities.base64Encode(pdfBlob.getBytes()) };
  } catch (err) {
    return fail_('Ralat PDF: ' + err.message);
  }
}
