/************************************************************
 * Naik.gs — Peringkat 5: naik tingkatan akhir tahun dan import pelajar baharu (CSV)
 * Hanya Admin. Naik tingkatan: pratonton -> pengesahan bertaip -> sandaran Drive -> arkib -> pindah.
 ************************************************************/

const SAH_NAIK = 'NAIK TINGKATAN';
const KOLUM_BAWA = [COL.NAMA, COL.BANTUAN, COL.NO_KP, COL.NO_MAKTAB, COL.NO_AKAUN, COL.KATEGORI, COL.TARIKH_DAFTAR, COL.KADAR];   // lajur yang dibawa; selebihnya (kelas, homeroom, bayaran tahunan, formula) dikosongkan
const tutupHari_ = d => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

function tabBerikut_(tab) { const s = senaraiTab_(), i = s.indexOf(tab); return i >= 0 && i < s.length - 1 ? s[i + 1] : null; }   // null = tamat
function namaArkib_() { return 'Arkib_' + sekarang_().getFullYear(); }

// Rancangan: setiap pelajar dengan Y dan Q baharu (Y baharu negatif = bayaran lebih awal dibawa sebagai kredit)
function rancangNaik_() {
  const semua = semuaPelajarStatus_(), asasBaru = fmtTarikh_(sekarang_()), ranc = [];
  semua.forEach(p => {
    const t = bacaTab_(p.tab), row = t.values[p.rowIndex - 1], st = p.st;
    const y = Math.round((st.tunggakanCaruman - st.bayaranAwal) * 100) / 100, q = Math.round((st.tunggakanYuran - st.lebihanYuran) * 100) / 100;
    ranc.push({ tab:p.tab, ke:tabBerikut_(p.tab), rowIndex:p.rowIndex, row, noMaktab:p.noMaktab, nama:p.nama, y, q, kadarTiada:st.kadarTiada });
  });
  return { asasBaru, ranc };
}

function pratontonNaik(token) {
  try { wajibStaf_(token, [ROLE_ADMIN]); } catch (err) { return fail_(String(err.message)); }
  try {
    const { asasBaru, ranc } = rancangNaik_(), tab = {}, amaran = [];
    ranc.forEach(r => { const a = tab[r.tab] = tab[r.tab] || { tab:r.tab, ke:r.ke || 'TAMAT (arkib)', bil:0, y:0, q:0 }; a.bil++; a.y += r.y; a.q += r.q; });
    Object.keys(tab).forEach(k => { tab[k].y = Math.round(tab[k].y * 100) / 100; tab[k].q = Math.round(tab[k].q * 100) / 100; });
    const lastTab = senaraiTab_().slice(-1)[0], tamat = ranc.filter(r => !r.ke), tamatBertunggak = tamat.filter(r => r.y > 0 || r.q > 0);
    const tiadaKadar = ranc.filter(r => r.ke && r.kadarTiada).length;
    if (ss_().getSheetByName(namaArkib_())) amaran.push('Sheet ' + namaArkib_() + ' sudah wujud: naik tingkatan tahun ini kelihatan sudah dibuat. Pelaksanaan akan ditolak.');
    if (parseTarikh_(asasBaru).getTime() <= akhirTarikhAsas_().getTime()) amaran.push('Tarikh hari ini tidak selepas tarikh asas semasa (' + fmtTarikh_(akhirTarikhAsas_()) + '). Pelaksanaan akan ditolak.');
    if (sekarang_().getMonth() + 1 <= bilBulanCaruman_()) amaran.push('Bulan caruman tahun ini belum tamat. Biasanya naik tingkatan dibuat selepas bulan caruman terakhir dan semua bayaran sudah dimuat naik.');
    if (tiadaKadar) amaran.push(tiadaKadar + ' pelajar yang naik belum ada kadar (K).');
    if (tamatBertunggak.length) amaran.push(tamatBertunggak.length + ' pelajar tamat masih bertunggakan; mereka dikeluarkan daripada sistem (rekod kekal dalam ' + namaArkib_() + '). Pelaksanaan memerlukan pengakuan.');
    return { success:true, asasBaru, arkib:namaArkib_(), tab:Object.keys(tab).sort().map(k => tab[k]), bilTamat:tamat.length, bilTamatBertunggak:tamatBertunggak.length,
             jumlahPelajar:ranc.length, amaran, tanpaF1:'Tingkatan 1 baharu ditambah selepas ini melalui Import pelajar.', lastTab };
  } catch (err) { return fail_('Gagal: ' + String(err.message || 'ralat sistem')); }
}

function tambahBaris_(sheet, mula, nilai) {   // sisip selepas baris `mula`; pulangkan kedudukan baris pertama
  sheet.insertRowsAfter(mula, nilai.length);
  [COL.NO_KP, COL.NO_MAKTAB, COL.NO_AKAUN].forEach(c => sheet.getRange(mula + 1, c, nilai.length, 1).setNumberFormat('@'));   // teks dahulu supaya sifar hadapan kekal
  sheet.getRange(mula + 1, 1, nilai.length, nilai[0].length).setValues(nilai);
  return mula + 1;
}
function barisPelajar_(tab) { const t = bacaTab_(tab); return t ? t.values.length - 1 : 0; }

function naikTingkatan(token, p) {
  let sesi;
  try { sesi = wajibStaf_(token, [ROLE_ADMIN]); } catch (err) { return fail_(String(err.message)); }
  p = p || {};
  if (p.pengesahan !== SAH_NAIK) return fail_('Taip "' + SAH_NAIK + '" untuk mengesahkan.');
  const kunci = LockService.getScriptLock();
  try {
    kunci.waitLock(15000);
    const pra = pratontonNaik(token);
    if (!pra.success) return pra;
    if (pra.amaran.some(a => /akan ditolak/.test(a))) return fail_(pra.amaran.filter(a => /akan ditolak/.test(a)).join(' '));
    if (pra.bilTamatBertunggak > 0 && p.akuiTamatBertunggak !== true) return fail_('Terdapat ' + pra.bilTamatBertunggak + ' pelajar tamat yang masih bertunggakan. Tandakan pengakuan untuk meneruskan.');
    if (!pra.jumlahPelajar) return fail_('Tiada pelajar.');
    const { ranc, asasBaru } = rancangNaik_(), tabs = senaraiTab_();
    // 1) sandaran penuh fail sebelum apa-apa diubah; jika gagal, berhenti
    let sandaran;
    try { sandaran = DriveApp.getFileById(SS_ID).makeCopy('Sandaran sebelum naik tingkatan ' + fmtTarikh_(sekarang_()).replace(/\//g, '-') + ' (' + sesi.username + ')'); }
    catch (e) { return fail_('Sandaran Drive gagal, tiada apa diubah: ' + String(e.message || 'ralat')); }
    audit_(sesi.username, 'NAIK_TINGKATAN_MULA', pra.arkib, '', { pelajar:ranc.length, sandaran:sandaran.getId ? sandaran.getId() : '' });
    return tanpaPenapis_(() => {
      // 2) arkib: salinan penuh semua baris + tindakan + Y/Q akhir
      const ark = ss_().insertSheet(pra.arkib);
      const kepala = ['Tab', 'Tindakan', 'Y akhir (RM)', 'Q akhir (RM)'].concat(Array.from({ length:LAST_COL }, (_, i) => 'Lajur ' + (i + 1)));
      ark.appendRow(kepala);
      const baris = ranc.map(r => [r.tab, r.ke ? 'NAIK KE ' + r.ke : 'TAMAT', r.y, r.q].concat(r.row.slice(0, LAST_COL).map((v, i) => (i + 1 === COL.NO_KP) ? normKp_(v) : v)));
      ark.getRange(2, COL.NO_KP + 4, baris.length, 1).setNumberFormat('@');
      ark.getRange(2, 1, baris.length, baris[0].length).setValues(baris);
      if (ark.getLastRow() !== baris.length + 1) return fail_('Arkib tidak lengkap; berhenti sebelum memindahkan. Sandaran: ' + sandaran.getUrl());
      // 3) pindah dari tingkatan tertinggi ke terendah supaya tab sasaran sudah kosong
      for (let k = tabs.length - 1; k >= 0; k--) {
        const tab = tabs[k], sumber = ranc.filter(r => r.tab === tab), sh = ss_().getSheetByName(tab), ke = tabBerikut_(tab);
        if (!sumber.length) continue;
        if (ke) {
          if (barisPelajar_(ke) !== 0) return fail_('Tab ' + ke + ' masih ada pelajar; berhenti. Sandaran: ' + sandaran.getUrl());
          const nilai = sumber.map(r => { const o = new Array(LAST_COL).fill(''); KOLUM_BAWA.forEach(c => { o[c - 1] = r.row[c - 1]; }); o[COL.NO_KP - 1] = normKp_(r.row[COL.NO_KP - 1]); o[COL.NO_MAKTAB - 1] = normMaktab_(r.row[COL.NO_MAKTAB - 1]); o[COL.NO_AKAUN - 1] = String(r.row[COL.NO_AKAUN - 1] == null ? '' : r.row[COL.NO_AKAUN - 1]);
            o[COL.TINGKATAN_COL - 1] = ke; o[COL.JML_TGK_YUR - 1] = r.q; o[COL.JML_TGK_CARUMAN - 1] = r.y; return o; });
          const dh = ss_().getSheetByName(ke);
          tambahBaris_(dh, 1, nilai);
          if (barisPelajar_(ke) !== sumber.length) return fail_('Penulisan ke ' + ke + ' tidak lengkap; ' + tab + ' belum dipadam. Sandaran: ' + sandaran.getUrl());
        }
        sh.deleteRows(2, sumber.length);
        if (barisPelajar_(tab) !== 0) return fail_('Pemadaman ' + tab + ' tidak lengkap. Sandaran: ' + sandaran.getUrl());
      }
      setSetting_('TARIKH_ASAS', asasBaru);
      audit_(sesi.username, 'NAIK_TINGKATAN', pra.arkib, '', { pelajar:ranc.length, tamat:pra.bilTamat, asasBaru });
      return { success:true, message:'Naik tingkatan selesai. ' + (ranc.length - pra.bilTamat) + ' pelajar dinaikkan, ' + pra.bilTamat + ' diarkibkan. Tarikh asas baharu: ' + asasBaru + '.', arkib:pra.arkib, sandaran:sandaran.getUrl ? sandaran.getUrl() : '' };
    });
  } catch (err) { return fail_('Gagal di tengah proses: ' + String(err.message || 'ralat sistem') + '. Semak sheet dan pulihkan daripada sandaran Drive jika perlu.'); }
  finally { try { kunci.releaseLock(); } catch (e) {} }
}

// ---------- Import pelajar baharu (CSV) ----------
// Lajur: nama, no_kp, no_maktab, no_akaun, tingkatan, kelas, homeroom, kadar, yuran_pendaftaran
const IMPORT_MAKS = 400;
function semakImport_(rows) {
  const pil = pilihanKadar_(), ada = {}, adaKp = {}, tabs = senaraiTab_(), masalah = [], betul = [];
  tabs.forEach(t => { const d = bacaTab_(t); for (let i = 1; d && i < d.values.length; i++) { ada[normMaktab_(d.values[i][COL.NO_MAKTAB - 1])] = t; adaKp[normKp_(d.values[i][COL.NO_KP - 1])] = t; } });
  const failMk = {}, failKp = {};
  rows.forEach((x, i) => {
    const n = i + 1, e = [];
    const nama = norm_(x.nama), kp = String(x.noKp || '').replace(/[\s-]/g, ''), mk = normMaktab_(x.noMaktab), tab = String(x.tingkatan || '').trim().toUpperCase();
    const kadar = (x.kadar === '' || x.kadar == null) ? '' : parseFloat(x.kadar), q = (x.yuran === '' || x.yuran == null) ? 0 : parseFloat(x.yuran);
    if (!nama || nama.length > 120) e.push('nama');
    if (!/^\d{12}$/.test(kp)) e.push('No. KP mesti 12 digit');
    if (!/^[A-Z0-9-]{3,20}$/.test(mk)) e.push('No. Maktab tidak sah');
    if (tabs.indexOf(tab) < 0) e.push('tingkatan tidak sah');
    if (kadar !== '' && (isNaN(kadar) || kadar < 0 || kadar > 1000 || (pil.length && pil.indexOf(Math.round(kadar * 100) / 100) < 0))) e.push('kadar tidak sah');
    if (isNaN(q) || q < 0 || q > 100000) e.push('yuran tidak sah');
    if (mk && ada[mk]) e.push('No. Maktab sudah wujud (' + ada[mk] + ')'); if (kp && adaKp[normKp_(kp)]) e.push('No. KP sudah wujud (' + adaKp[normKp_(kp)] + ')');
    if (mk) { if (failMk[mk]) e.push('No. Maktab berganda dalam fail (baris ' + failMk[mk] + ')'); else failMk[mk] = n; }
    if (kp) { if (failKp[kp]) e.push('No. KP berganda dalam fail (baris ' + failKp[kp] + ')'); else failKp[kp] = n; }
    if (e.length) masalah.push({ baris:n, nama:String(x.nama || '').slice(0, 60), sebab:e.join('; ') });
    else betul.push({ tab, nama, kp, mk, noAkaun:String(x.noAkaun || '').trim().slice(0, 40), kelas:String(x.kelas || '').trim().slice(0, 30), guru:norm_(x.guru).slice(0, 80), kadar:kadar === '' ? '' : Math.round(kadar * 100) / 100, q });
  });
  return { masalah, betul };
}
function importPelajar(token, rows, sahkan) {
  let sesi;
  try { sesi = wajibStaf_(token, [ROLE_ADMIN]); } catch (err) { return fail_(String(err.message)); }
  if (!Array.isArray(rows) || !rows.length) return fail_('Fail kosong.');
  if (rows.length > IMPORT_MAKS) return fail_('Maksimum ' + IMPORT_MAKS + ' pelajar setiap import.');
  const kunci = LockService.getScriptLock();
  try {
    kunci.waitLock(15000);
    const { masalah, betul } = semakImport_(rows);
    const ringkas = { jumlah:rows.length, sah:betul.length, masalah:masalah.slice(0, 50), bilMasalah:masalah.length };
    if (sahkan !== true) return Object.assign({ success:true, pratonton:true }, ringkas);
    if (masalah.length) return fail_('Betulkan semua masalah dahulu; tiada apa disimpan.', ringkas);
    return tanpaPenapis_(() => {
      const kira = {};
      const mengikut = {}; betul.forEach(b => { (mengikut[b.tab] = mengikut[b.tab] || []).push(b); });
      Object.keys(mengikut).forEach(tab => {
        const sh = ss_().getSheetByName(tab), sebelum = barisPelajar_(tab), senarai = mengikut[tab];
        const nilai = senarai.map(b => { const o = new Array(LAST_COL).fill(''); o[COL.NAMA - 1] = b.nama; o[COL.NO_KP - 1] = b.kp; o[COL.NO_MAKTAB - 1] = b.mk; o[COL.NO_AKAUN - 1] = b.noAkaun; o[COL.TINGKATAN_COL - 1] = tab; o[COL.KELAS - 1] = b.kelas; o[COL.GURU - 1] = b.guru; o[COL.KADAR - 1] = b.kadar; o[COL.JML_TGK_YUR - 1] = b.q; o[COL.JML_TGK_CARUMAN - 1] = 0; return o; });
        tambahBaris_(sh, sebelum + 1, nilai);
        if (barisPelajar_(tab) !== sebelum + senarai.length) throw new Error('Penulisan ke ' + tab + ' tidak lengkap (semak penapis/perlindungan). Semak sheet sebelum mengulang.');
        kira[tab] = senarai.length;
      });
      audit_(sesi.username, 'IMPORT_PELAJAR', String(betul.length), '', kira);
      return Object.assign({ success:true, pratonton:false, message:betul.length + ' pelajar ditambah.', kira }, ringkas);
    });
  } catch (err) { return fail_('Gagal: ' + String(err.message || 'ralat sistem')); }
  finally { try { kunci.releaseLock(); } catch (e) {} }
}
