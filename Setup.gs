/************************************************************
 * Setup.gs — Sediakan sistem pada sheet (jalankan SEKALI pada salinan ujian dahulu)
 *
 * Selamat dijalankan berulang kali (idempotent). Tidak mengubah nilai sedia ada:
 *  - mencipta tab Tetapan, Lejar, Audit
 *  - lajur X (Bayaran): nilai semasa dikekalkan sebagai "baki awal" + SUMIFS(Lejar)
 *  - slot tunggakan caruman tahun semasa dijadikan formula HANYA jika nilainya
 *    sama dengan baki; yang berbeza disenaraikan dalam tab "Semakan" untuk disemak
 ************************************************************/

function sediakanSistem() { const r = sediakanSistem_(); Logger.log(JSON.stringify(r, null, 1)); return r; }
function sediakanSistemAdmin(token) { requireRole_(token, [ROLE_ADMIN]); return sediakanSistem_(); }

function tahunDariPengepala_() {
  const sh = ss_().getSheetByName('F5');
  if (!sh) return new Date().getFullYear();
  const h = sh.getRange(1, 1, 1, LAST_COL).getValues()[0];
  for (let i = COL.KADAR - 1; i < h.length; i++) {
    const m = /\b(20\d{2})\b/.exec(String(h[i]));
    if (m && i >= COL.JML_CARUMAN_PATUT - 1) return parseInt(m[1], 10);   // "BAYARAN 2026" / "BAKI ... 2026"
  }
  return new Date().getFullYear();
}

// Dibalut: penapis (filter) dibuang sementara supaya tulisan ke F1–F5 tidak hilang (lihat tanpaPenapis_)
function sediakanSistem_() { const a = arguments; return tanpaPenapis_(() => sediakanSistemAsal_.apply(null, a)); }
function sediakanSistemAsal_() {
  const ss = ss_();
  const lapor = { tab:{}, tabBaharu:[], semakan:0 };

  if (!ss.getSheetByName(SHEET_TETAPAN)) {
    const t = ss.insertSheet(SHEET_TETAPAN);
    t.getRange(1, 1, 5, 2).setValues([
      ['TAHUN_SEMASA', tahunDariPengepala_()], ['BULAN_CARUMAN', 11],
      ['PILIHAN_KADAR', ''], ['BULAN_MULA', 1], ['YURAN_PENDAFTARAN', 0]
    ]);
    lapor.tabBaharu.push(SHEET_TETAPAN);
  }
  if (!ss.getSheetByName(SHEET_LEJAR)) { ensureLejar_(); lapor.tabBaharu.push(SHEET_LEJAR); }
  if (!ss.getSheetByName(SHEET_AUDIT)) { audit_('sistem', 'SEDIAKAN_SISTEM', '', '', ''); lapor.tabBaharu.push(SHEET_AUDIT); }

  const mismatch = [], kadarWujud = [], idTiada = [];
  ACTIVE_TABS.forEach(tab => {
    const sh = ss.getSheetByName(tab);
    if (!sh) return;
    const nr = akhirBlok_(sh.getDataRange().getValues()) - 1;   // blok pelajar sahaja; baris jumlah/petunjuk di bawah tidak disentuh
    if (nr < 1) { lapor.tab[tab] = { baris:0 }; return; }
    const vals = sh.getRange(2, 1, nr, LAST_COL).getValues();
    const forms = sh.getRange(2, 1, nr, LAST_COL).getFormulas();
    const s = slotSemasa_(tab);
    const slotCol = TCR[s];

    const xOut = [], slotOut = [], qOut = [], yOut = [];
    let xBaru = 0, slotBaru = 0, qyBaru = 0;

    for (let i = 0; i < nr; i++) {
      const r = i + 2, v = vals[i], f = forms[i];
      if (!v[COL.NAMA - 1]) { xOut.push([f[COL.BAYARAN_SEMASA - 1] || v[COL.BAYARAN_SEMASA - 1]]); slotOut.push([f[slotCol - 1] || v[slotCol - 1]]); qOut.push([f[COL.JML_TGK_YUR - 1] || v[COL.JML_TGK_YUR - 1]]); yOut.push([f[COL.JML_TGK_CARUMAN - 1] || v[COL.JML_TGK_CARUMAN - 1]]); continue; }

      // Log masuk ibu bapa memerlukan No. Maktab + No. KP (12 digit)
      const kpD = String(v[COL.NO_KP - 1] == null ? '' : v[COL.NO_KP - 1]).replace(/\D/g, '');
      if (!String(v[COL.NO_MAKTAB - 1] || '').trim()) idTiada.push([tab, '', v[COL.NAMA - 1], '', '', 'No. Maktab kosong: ibu bapa tidak boleh log masuk']);
      else if (kpD.length !== 12) idTiada.push([tab, v[COL.NO_MAKTAB - 1], v[COL.NAMA - 1], String(v[COL.NO_KP - 1] || ''), '', kpD ? 'No. KP bukan 12 digit: semak sebelum ibu bapa log masuk' : 'No. KP kosong: ibu bapa tidak boleh log masuk']);
      kadarWujud.push(n(v[COL.KADAR - 1]));      // teks (cth. PENGECUALIAN) dikira 0
      // X: bayaran
      const xF = f[COL.BAYARAN_SEMASA - 1];
      let asas = n(v[COL.BAYARAN_SEMASA - 1]);
      if (xF && xF.indexOf('SUMIFS') > -1) { xOut.push([xF]); }
      else { xOut.push([formulaBayaran_(r, asas)]); xBaru++; }

      // Slot tahun semasa
      const sF = f[slotCol - 1];
      const W = n(v[COL.JML_CARUMAN_PATUT - 1]);
      const jangka = Math.max(0, rnd2_(W - asas));
      const cur = n(v[slotCol - 1]);
      if (sF && sF.charAt(0) === '=') { slotOut.push([sF]); }
      else if (Math.abs(cur - jangka) < 0.005) { slotOut.push(['=MAX(0,W' + r + '-X' + r + ')']); slotBaru++; }
      else {
        slotOut.push([v[slotCol - 1]]);
        mismatch.push([tab, v[COL.NO_MAKTAB - 1], v[COL.NAMA - 1], cur, jangka, 'Nilai tunggakan tahun semasa tidak sama dengan (Kadar × Bulan − Bayaran)']);
      }

      // Q & Y: seragamkan hanya jika sedia ada formula
      const qF = f[COL.JML_TGK_YUR - 1], yF = f[COL.JML_TGK_CARUMAN - 1];
      let qn = qF || v[COL.JML_TGK_YUR - 1], yn = yF || v[COL.JML_TGK_CARUMAN - 1];
      if (qF) { const std = '=SUM(L' + r + ':P' + r + ')'; if (qF !== std) { qn = std; qyBaru++; } }
      if (yF) { const std = '=SUM(R' + r + ':V' + r + ')'; if (yF !== std) { yn = std; qyBaru++; } }
      qOut.push([qn]); yOut.push([yn]);
    }
    sh.getRange(2, COL.BAYARAN_SEMASA, nr, 1).setValues(xOut);
    sh.getRange(2, slotCol, nr, 1).setValues(slotOut);
    sh.getRange(2, COL.JML_TGK_YUR, nr, 1).setValues(qOut);
    sh.getRange(2, COL.JML_TGK_CARUMAN, nr, 1).setValues(yOut);
    lapor.tab[tab] = { baris:nr, formulaBayaranDipasang:xBaru, slotSemasaFormula:slotBaru, jumlahDiseragamkan:qyBaru };
  });

  // Senarai pilihan kadar: jika belum ada, isi daripada kadar sedia ada dalam F1–F5
  if (getSetting_('PILIHAN_KADAR', '') === '' && kadarWujud.length) { setSetting_('PILIHAN_KADAR', parsePilihanKadar_(kadarWujud).join(',')); lapor.pilihanKadar = pilihanKadar_(); }

  let sem = ss.getSheetByName(SHEET_SEMAKAN);
  if (!sem) sem = ss.insertSheet(SHEET_SEMAKAN);
  const lastS = sem.getLastRow();
  if (lastS >= 1) sem.getRange(1, 1, lastS, 6).clearContent();
  sem.getRange(1, 1, 1, 6).setValues([['Tab', 'No. Maktab', 'Nama', 'Nilai semasa (tunggakan tahun ini)', 'Dijangka (W − X)', 'Catatan']]);
  const semua = mismatch.concat(idTiada).slice(0, 1000);
  if (semua.length) sem.getRange(2, 1, semua.length, 6).setValues(semua);
  lapor.semakan = mismatch.length; lapor.idTidakLengkap = idTiada.length;
  lapor.nota = mismatch.length ? 'Semak tab "Semakan": ' + mismatch.length + ' pelajar nilainya tidak sama dengan baki; ia dibiarkan sebagai nilai manual.' : 'Semua data konsisten.';
  if (idTiada.length) lapor.nota += ' ' + idTiada.length + ' pelajar tiada No. Maktab / No. KP yang sah (lihat tab "Semakan").';
  return lapor;
}
