/************************************************************
 * Naik.gs — Naik tingkatan akhir tahun (Admin sahaja)
 *
 * Susun atur Excel tidak berubah. Setiap tab F1–F5 mempunyai tetingkap 5 tahun
 * (slot 1..5 = tahun pelajar di Tingkatan 1..5), jadi baris dipindah TANPA mengubah
 * angka, dan pengepala tahun setiap tab dianjak +1 tahun:
 *
 *   F5 (tahun T)  -> disalin sebagai tab arkib "F5 T" (nilai dibekukan)
 *   F4 -> F5,  F3 -> F4,  F2 -> F3,  F1 -> F2,  F1 dikosongkan untuk kemasukan baharu
 *   Tunggakan tahun T (slot tahun semasa) setiap pelajar dibekukan menjadi nilai tetap
 *   Yuran pendaftaran tahun T+1 = Tetapan YURAN_PENDAFTARAN (dikenakan pada slot tahun baharu)
 *   Tetapan: TAHUN_SEMASA = T+1;  kadar setiap pelajar DIKEKALKAN (staf tukar melalui dropdown kadar)
 ************************************************************/

function pratonton_() {
  const tahun = tahunSemasa_(), baru = tahun + 1, arkib = 'F5 ' + tahun;
  const names = ss_().getSheets().map(s => s.getName());
  const isu = [];
  const ralat = m => isu.push({ tahap:'RALAT', mesej:m });
  const amaran = m => isu.push({ tahap:'AMARAN', mesej:m });

  if (names.indexOf(arkib) > -1) ralat('Tab arkib "' + arkib + '" sudah wujud. Naik tingkatan tahun ' + tahun + ' mungkin sudah dijalankan.');
  ACTIVE_TABS.forEach(t => { if (names.indexOf(t) < 0) ralat('Tab ' + t + ' tiada.'); });
  [SHEET_TETAPAN, SHEET_LEJAR].forEach(t => { if (names.indexOf(t) < 0) ralat('Tab "' + t + '" tiada. Jalankan Sediakan Sistem dahulu.'); });
  amaran('Kadar caruman setiap pelajar dibawa ke ' + baru + ' tanpa perubahan. Staf perlu memilih kadar ' + baru + ' bagi setiap pelajar (dropdown Kadar) selepas naik tingkatan.');

  const ringkasan = [];
  let negatif = 0, beza = 0;
  ACTIVE_TABS.forEach((t, i) => {
    const d = readTab_(t);
    if (!d) return;
    let bil = 0, bawa = 0;
    for (let k = 1; k < d.values.length; k++) {
      const r = d.values[k];
      if (!r[COL.NAMA - 1]) continue;
      bil++;
      const z = n(r[COL.BAKI - 1]);
      const slot = n(r[TCR[i] - 1]);              // tunggakan tahun semasa seperti dipaparkan dalam sistem
      bawa += TCR.reduce((a, c) => a + Math.max(0, n(r[c - 1])), 0);   // jumlah semua tahun (digabung)
      if (z < 0) negatif++;
      if (Math.abs(slot - Math.max(0, z)) > 0.005) beza++;
    }
    ringkasan.push({ dari:t, ke:(i < 4 ? ACTIVE_TABS[i + 1] : arkib), bil, tunggakanBawa:rnd2_(bawa) });
  });
  if (beza) amaran(beza + ' pelajar: nilai tunggakan tahun semasa tidak sama dengan baki (W − X). Nilai yang DIPAPARKAN dalam sistem (slot tahun semasa) yang akan dibawa ke hadapan. Lihat tab "Semakan".');
  if (negatif) amaran(negatif + ' pelajar mempunyai lebihan bayaran (baki negatif). Lebihan TIDAK dibawa ke tahun depan; semak secara manual.');
  amaran('Cetak KAD REKOD BAYARAN tahun ' + tahun + ' (salinan fail) SEBELUM meneruskan. Gambar kewangan tahun ini turut disimpan dalam tab "Rekod Tahunan" supaya kad tahun lepas boleh dicetak semula.');
  amaran('Semua tunggakan (semua tahun) digabung menjadi SATU jumlah pada lajur tahun ' + tahun + '; lajur tahun lama dikosongkan. Pecahan asal disimpan dalam tab "Rekod Tahunan". Sistem seterusnya hanya membaca jumlah ini.');
  const yr = yuranPendaftaran_();
  amaran(yr > 0 ? 'Yuran pendaftaran ' + baru + ' sebanyak RM' + yr.toFixed(2) + ' (Tetapan) akan dikenakan kepada setiap pelajar F2–F5 ' + baru + '.'
              : 'Yuran pendaftaran dalam Tetapan ialah RM0: TIADA yuran pendaftaran ' + baru + ' akan dikenakan. Isi jumlahnya di Tetapan dahulu jika perlu.');
  amaran('Kelas dan guru homeroom tidak berubah secara automatik. Kemas kini melalui "Kelas pukal" selepas ini.');
  return { success:true, tahun, tahunBaru:baru, arkib, ringkasan, isu, boleh:isu.filter(x => x.tahap === 'RALAT').length === 0 };
}

function semakNaikTingkatan(token) {
  requireRole_(token, [ROLE_ADMIN]);
  return pratonton_();
}

// "2023:50; 2024:0; ..." — tahun slot berdasarkan tab & tahun semasa
function pecahan_(r, cols, j, tab) {
  const base = tahunSemasa_() - j;
  return cols.map((c, k) => (base + k) + ':' + rnd2_(n(r[c - 1]))).join('; ');
}

function anjakTahunPengepala_(v) {
  return v.map((x, i) => (i >= COL.KADAR - 1 && typeof x === 'string') ? x.replace(/\b(20\d{2})\b/g, (m) => String(parseInt(m, 10) + 1)) : x);
}

// Dibalut: penapis (filter) dibuang sementara supaya tulisan ke F1–F5 tidak hilang (lihat tanpaPenapis_)
function jalankanNaikTingkatan() { const a = arguments; return tanpaPenapis_(() => jalankanNaikTingkatanAsal_.apply(null, a)); }
function jalankanNaikTingkatanAsal_(token, sahkan) {
  const sess = requireRole_(token, [ROLE_ADMIN]);
  const p = pratonton_();
  if (String(sahkan || '').trim() !== 'NAIK ' + p.tahunBaru) return fail_('Pengesahan tidak sepadan. Taip: NAIK ' + p.tahunBaru);
  if (!p.boleh) return fail_('Tidak boleh diteruskan. Selesaikan ralat dalam semakan dahulu.', { isu:p.isu });

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  let backupUrl = '';
  try {
    const ss = ss_();
    const tahun = p.tahun, baru = p.tahunBaru;

    // 1. Sandaran penuh dahulu
    const bk = DriveApp.getFileById(SS_ID).makeCopy('SANDARAN sebelum naik tingkatan ' + baru + ' — ' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HHmm'));
    backupUrl = bk.getUrl();

    // 2. Baca semua data aktif ke memori
    const data = {};
    ACTIVE_TABS.forEach(t => {
      const d = readTab_(t);
      data[t] = d.values.slice(1).filter(r => r[COL.NAMA - 1]).map(r => r.slice(0, LAST_COL));
    });

    // 2b. Simpan gambar kewangan hujung tahun (untuk cetak semula kad rekod tahun lepas)
    let snap = ss.getSheetByName(SHEET_REKOD_TAHUNAN);
    if (!snap) { snap = ss.insertSheet(SHEET_REKOD_TAHUNAN); snap.appendRow(['Tahun', 'No. Maktab', 'Nama', 'Tab', 'Kadar', 'Bulan', 'Bulan Mula', 'Patut (W)', 'Bayaran (X)', 'Tunggakan akhir (slot)', 'Pecahan caruman (sebelum gabung)', 'Pecahan pendaftaran (sebelum gabung)']); }
    const mulaB = bulanMula_(), bulanB = bulanCaruman_(), yuranBaru = yuranPendaftaran_();
    ACTIVE_TABS.forEach(t => data[t].forEach(r => snap.appendRow([tahun, r[COL.NO_MAKTAB - 1], r[COL.NAMA - 1], t, n(r[COL.KADAR - 1]), bulanB, mulaB, n(r[COL.JML_CARUMAN_PATUT - 1]), n(r[COL.BAYARAN_SEMASA - 1]), n(r[TCR[ACTIVE_TABS.indexOf(t)] - 1]),
      pecahan_(r, TCR, ACTIVE_TABS.indexOf(t), t), pecahan_(r, TYR, ACTIVE_TABS.indexOf(t), t)])));

    // 3. Arkib F5 (bekukan formula kepada nilai supaya angka tidak berubah apabila tahun bertukar)
    const f5 = ss.getSheetByName('F5');
    const arc = f5.copyTo(ss);
    arc.setName(p.arkib);
    const rng = arc.getDataRange();
    rng.setValues(rng.getValues());

    // 4. Bina baris baharu bagi setiap tab (F1 kosong; F_j <- F_{j-1})
    const moved = { F1: [] };
    for (let j = 1; j <= 4; j++) {
      const from = 'F' + j, to = 'F' + (j + 1);
      moved[to] = data[from].map(r => {
        const o = r.slice();
        // GABUNG: semua tunggakan (semua tahun, termasuk tahun semasa) menjadi SATU jumlah pada slot tahun T; slot lain dikosongkan
        const jmlCar = TCR.reduce((a, c) => a + Math.max(0, n(r[c - 1])), 0), jmlYur = TYR.reduce((a, c) => a + Math.max(0, n(r[c - 1])), 0);
        TCR.forEach((c, k) => { o[c - 1] = (k === j - 1) ? rnd2_(jmlCar) : 0; });
        TYR.forEach((c, k) => { o[c - 1] = (k === j - 1) ? rnd2_(jmlYur) : (k === j ? yuranBaru : 0); });   // slot tahun baharu = yuran pendaftaran tetap
        o[COL.TINGKATAN_COL - 1] = j + 1;
        return o;
      });
    }

    // 5. Tulis semula tab aktif
    ACTIVE_TABS.forEach(t => {
      const sh = ss.getSheetByName(t);
      // Hanya blok pelajar dikosongkan; baris jumlah/petunjuk di bawah blok dikekalkan
      const lama = akhirBlok_(sh.getDataRange().getValues()) - 1, baruN = moved[t].length;
      if (baruN > lama && sh.getLastRow() > lama + 1) sh.insertRowsAfter(lama + 1, baruN - lama);
      if (lama >= 1) sh.getRange(2, 1, lama, LAST_COL).clearContent();
      sh.getRange(1, 1, 1, LAST_COL).setValues([anjakTahunPengepala_(sh.getRange(1, 1, 1, LAST_COL).getValues()[0])]);
      const rows = moved[t];
      if (!rows.length) return;
      const nr = rows.length;
      sh.getRange(2, 3, nr, 3).setNumberFormat('@');
      sh.getRange(2, COL.NAMA, nr, 11).setValues(rows.map(r => r.slice(0, 11)));
      sh.getRange(2, COL.TYR_1, nr, 5).setValues(rows.map(r => TYR.map(c => r[c - 1] === '' ? 0 : r[c - 1])));
      sh.getRange(2, COL.TCR_1, nr, 5).setValues(rows.map(r => TCR.map(c => r[c - 1] === '' ? 0 : r[c - 1])));
      const rowNo = i => i + 2;
      sh.getRange(2, COL.JML_TGK_YUR, nr, 1).setFormulas(rows.map((_, i) => ['=SUM(L' + rowNo(i) + ':P' + rowNo(i) + ')']));
      sh.getRange(2, COL.JML_CARUMAN_PATUT, nr, 4).setFormulas(rows.map((_, i) => {
        const r = rowNo(i);
        return ['=K' + r + '*Tetapan!$B$2', formulaBayaran_(r, 0), '=SUM(R' + r + ':V' + r + ')', '=W' + r + '-X' + r];
      }));
      const s = slotSemasa_(t);
      sh.getRange(2, TCR[s], nr, 1).setFormulas(rows.map((_, i) => ['=MAX(0,W' + rowNo(i) + '-X' + rowNo(i) + ')']));
    });

    // 6. Tahun semasa baharu
    ss.getSheetByName(SHEET_TETAPAN).getRange(1, 2).setValue(baru);

    const ringkas = {};
    ACTIVE_TABS.forEach(t => ringkas[t] = moved[t].length);
    ringkas[p.arkib] = data.F5.length;
    audit_(sess.username, 'NAIK_TINGKATAN', tahun + ' -> ' + baru, { sandaran:backupUrl }, ringkas);
    return { success:true, message:'Naik tingkatan ' + tahun + ' → ' + baru + ' selesai.', arkib:p.arkib, ringkasan:ringkas, sandaran:backupUrl };

  } catch (err) {
    return fail_('RALAT semasa naik tingkatan: ' + err.message + (backupUrl ? '. Pulihkan dari salinan sandaran: ' + backupUrl : ''), { sandaran:backupUrl });
  } finally {
    lock.releaseLock();
  }
}
