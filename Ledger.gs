/************************************************************
 * Ledger.gs — Lejar bayaran (Cara A)
 *
 * Staf memasukkan SATU bayaran (jumlah, tarikh, no. resit). Sistem menolak
 * tunggakan lama dahulu (slot tertua dahulu), kemudian baki ke tahun semasa:
 *   - bahagian tunggakan lama  -> mengurangkan sel tunggakan + baris lejar TGR_CARUMAN
 *   - bahagian tahun semasa    -> baris lejar CARUMAN_SEMASA (formula X mengira SUMIFS)
 * Baris-baris satu bayaran berkongsi "Kumpulan" supaya disunting / dibatalkan bersama.
 * Yuran pendaftaran dibayar berasingan (TGR_YURAN).
 ************************************************************/

function ensureLejar_() {
  const ss = ss_();
  let sh = ss.getSheetByName(SHEET_LEJAR);
  if (!sh) { sh = ss.insertSheet(SHEET_LEJAR); sh.appendRow(LEJAR_HEAD); }
  else if (String(sh.getRange(1, LJ.TARIKH_BAYAR).getValue()) === '' || String(sh.getRange(1, LJ.KUMPULAN).getValue()) === '') {
    sh.getRange(1, LJ.TARIKH_BAYAR, 1, 3).setValues([LEJAR_HEAD.slice(LJ.TARIKH_BAYAR - 1, LJ.KUMPULAN)]);   // naik taraf Lejar lama
  }
  return sh;
}

// Formula bayaran semasa: baki awal (bayaran sebelum sistem ini) + jumlah AKTIF dalam Lejar untuk tahun semasa
function formulaBayaran_(r, asas) {
  const sumifs = 'SUMIFS(Lejar!$H:$H,Lejar!$D:$D,$D' + r + ',Lejar!$F:$F,"' + JENIS.SEMASA + '",Lejar!$K:$K,"AKTIF",Lejar!$O:$O,Tetapan!$B$1)';
  return '=' + (asas ? (rnd2_(asas) + '+') : '') + sumifs;
}

// 'yyyy-MM-dd' -> Date (tengah hari, elak masalah zon masa)
function parseTarikh_(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '').trim());
  if (!m) return null;
  const d = new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10), 12, 0, 0);
  return isNaN(d.getTime()) ? null : d;
}
function semakTarikh_(tarikhBayaran) {          // pulang { tarikh } atau { ralat }
  if (!tarikhBayaran) return { tarikh: new Date() };
  const t = parseTarikh_(tarikhBayaran);
  if (!t) return { ralat: 'Tarikh bayaran tidak sah.' };
  if (t.getTime() > Date.now() + 36 * 3600000) return { ralat: 'Tarikh bayaran tidak boleh pada masa hadapan.' };
  return { tarikh: t };
}

// ---------- Perancangan bayaran caruman ----------
// 'row' = baris pelajar (boleh baris maya untuk simulasi). Pulang { bahagian:[{jenis,slot,jumlah}], semasa, ralat }
function rancangCaruman_(tab, row, jumlah) {
  const aktif = isActiveTab_(tab), sem = slotSemasa_(tab);
  let baki = rnd2_(jumlah);
  const bahagian = [];
  let tgrJumlah = 0;
  for (let i = 0; i < 5; i++) {
    if (i === sem) continue;
    const amt = n(row[TCR[i] - 1]);
    if (amt > 0.004) tgrJumlah += amt;
    if (baki <= 0.004 || amt <= 0.004) continue;
    const ambil = Math.min(amt, baki);
    bahagian.push({ jenis: JENIS.TGR_CARUMAN, slot: i, jumlah: rnd2_(ambil) });
    baki = rnd2_(baki - ambil);
  }
  if (baki > 0.004) {
    if (!aktif) return { ralat: 'Jumlah melebihi jumlah tunggakan pelajar tamat (RM ' + rnd2_(tgrJumlah).toFixed(2) + ').' };
    bahagian.push({ jenis: JENIS.SEMASA, slot: '', jumlah: baki });
  }
  return { bahagian, tgrJumlah: rnd2_(tgrJumlah), semasa: baki };
}

function ringkasBahagian_(bahagian) {
  const tgr = bahagian.filter(b => b.jenis === JENIS.TGR_CARUMAN).reduce((s, b) => s + b.jumlah, 0);
  const sem = bahagian.filter(b => b.jenis === JENIS.SEMASA).reduce((s, b) => s + b.jumlah, 0);
  return (tgr > 0 ? 'RM ' + rnd2_(tgr).toFixed(2) + ' tunggakan lama' : '') + (tgr > 0 && sem > 0 ? ' + ' : '') + (sem > 0 ? 'RM ' + rnd2_(sem).toFixed(2) + ' tahun semasa' : '');
}

function tulisBaris_(lj, f, b, kumpulan, tarikh, noResit, catatan, oleh) {
  lj.appendRow([Utilities.getUuid(), new Date(), f.row[COL.NAMA - 1], f.row[COL.NO_MAKTAB - 1], f.tab, b.jenis, b.slot, b.jumlah, catatan || '',
                oleh, 'AKTIF', '', '', '', tahunSemasa_(), tarikh, noResit, kumpulan]);
}

// jenis: CARUMAN (disyorkan) | TGR_YURAN | (lanjutan) CARUMAN_SEMASA / TGR_CARUMAN
// Dibalut: penapis (filter) dibuang sementara supaya tulisan ke F1–F5 tidak hilang (lihat tanpaPenapis_)
function rekodBayaran() { const a = arguments; return tanpaPenapis_(() => rekodBayaranAsal_.apply(null, a)); }
function rekodBayaranAsal_(token, tab, noMaktab, jenis, slot, jumlah, catatan, sahkanLebih, tarikhBayaran, noResit) {
  const sess = requireRole_(token, [ROLE_ADMIN, ROLE_KERANI]);
  jumlah = rnd2_(jumlah);
  if (!(jumlah > 0)) return fail_('Jumlah bayaran tidak sah.');
  const tg = semakTarikh_(tarikhBayaran);
  if (tg.ralat) return fail_(tg.ralat);
  noResit = String(noResit == null ? '' : noResit).trim().slice(0, 40);
  if ([JENIS.CARUMAN, JENIS.SEMASA, JENIS.TGR_YURAN, JENIS.TGR_CARUMAN].indexOf(jenis) < 0) return fail_('Jenis bayaran tidak dikenali.');

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const f = cariPelajar_(noMaktab, tab);
    if (!f) return fail_('Pelajar tidak dijumpai. Sila muat semula senarai.');
    let bahagian = [];

    if (jenis === JENIS.CARUMAN) {
      const p = rancangCaruman_(f.tab, f.row, jumlah);
      if (p.ralat) return fail_(p.ralat);
      const baki = n(f.row[COL.BAKI - 1]);
      if (p.semasa > baki + 0.001 && !sahkanLebih) {
        return fail_('Selepas tunggakan lama, RM ' + p.semasa.toFixed(2) + ' untuk tahun semasa melebihi baki RM ' + baki.toFixed(2) + '. Teruskan sebagai lebihan bayaran?', { perluSahkan: true });
      }
      bahagian = p.bahagian;
    } else if (jenis === JENIS.SEMASA) {
      if (!isActiveTab_(f.tab)) return fail_('Caruman semasa hanya untuk pelajar aktif (F1–F5).');
      const baki = n(f.row[COL.BAKI - 1]);
      if (jumlah > baki + 0.001 && !sahkanLebih) return fail_('Jumlah RM ' + jumlah.toFixed(2) + ' melebihi baki semasa RM ' + baki.toFixed(2) + '. Teruskan sebagai lebihan bayaran?', { perluSahkan: true });
      bahagian = [{ jenis: JENIS.SEMASA, slot: '', jumlah }];
    } else {
      slot = parseInt(slot, 10);
      if (!(slot >= 0 && slot <= 4)) return fail_('Tempoh tahun tidak sah.');
      if (jenis === JENIS.TGR_CARUMAN && slot === slotSemasa_(f.tab)) return fail_('Tahun semasa dibayar melalui bayaran caruman biasa.');
      const col = (jenis === JENIS.TGR_YURAN ? TYR : TCR)[slot];
      const sem = n(f.row[col - 1]);
      if (jumlah > sem + 0.001) return fail_('Jumlah melebihi tunggakan tempoh itu (RM ' + sem.toFixed(2) + ').');
      bahagian = [{ jenis, slot, jumlah }];
    }

    // tulis: kurangkan sel tunggakan, kemudian catat dalam lejar
    bahagian.forEach(b => {
      if (b.jenis === JENIS.SEMASA) return;
      const col = (b.jenis === JENIS.TGR_YURAN ? TYR : TCR)[b.slot];
      f.sheet.getRange(f.rowIndex, col).setValue(rnd2_(n(f.row[col - 1]) - b.jumlah));
    });
    const lj = ensureLejar_(), kump = Utilities.getUuid();
    bahagian.forEach(b => tulisBaris_(lj, f, b, kump, tg.tarikh, noResit, catatan, sess.username));

    const again = cariPelajar_(noMaktab, f.tab);
    return { success: true, message: 'Bayaran berjaya direkod' + (jenis === JENIS.CARUMAN ? ': ' + ringkasBahagian_(bahagian) : '') + '.', id: kump, student: mapRow(again.row, again.rowIndex, again.tab, again.headers) };
  } catch (err) {
    return fail_('Ralat: ' + err.message);
  } finally {
    lock.releaseLock();
  }
}

// ---------- Baris dalam satu kumpulan ----------
function barisKumpulan_(v, id) {
  const out = [];
  for (let i = 1; i < v.length; i++) {
    const r = v[i];
    const key = String(r[LJ.KUMPULAN - 1] || r[LJ.ID - 1]);
    if (key === String(id) || String(r[LJ.ID - 1]) === String(id)) out.push({ idx: i, row: r });
  }
  return out;
}

// Pulihkan bahagian tunggakan pada baris maya (untuk simulasi) — tidak menulis ke sheet
function pulihMaya_(rowMaya, rows) {
  rows.forEach(x => {
    const j = x.row[LJ.JENIS - 1];
    if (j === JENIS.SEMASA) return;
    const col = (j === JENIS.TGR_YURAN ? TYR : TCR)[parseInt(x.row[LJ.SLOT - 1], 10)];
    rowMaya[col - 1] = rnd2_(n(rowMaya[col - 1]) + n(x.row[LJ.JUMLAH - 1]));
  });
}

// Dibalut: penapis (filter) dibuang sementara supaya tulisan ke F1–F5 tidak hilang (lihat tanpaPenapis_)
function batalBayaran() { const a = arguments; return tanpaPenapis_(() => batalBayaranAsal_.apply(null, a)); }
function batalBayaranAsal_(token, id, sebab) {
  const sess = requireRole_(token, [ROLE_ADMIN, ROLE_KERANI]);
  sebab = String(sebab || '').trim();
  if (!sebab) return fail_('Sila nyatakan sebab pembatalan.');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const lj = ensureLejar_();
    const v = lj.getDataRange().getValues();
    const rows = barisKumpulan_(v, id).filter(x => x.row[LJ.STATUS - 1] === 'AKTIF');
    if (!rows.length) return fail_('Rekod lejar tidak dijumpai atau sudah dibatalkan.');
    if (rows.some(x => x.row[LJ.JENIS - 1] === JENIS.SEMASA && parseInt(x.row[LJ.TAHUN - 1], 10) !== tahunSemasa_())) {
      return fail_('Bayaran tahun lepas tidak boleh dibatalkan. Gunakan pelarasan oleh Admin.');
    }
    const f = cariPelajar_(rows[0].row[LJ.NO_MAKTAB - 1], rows[0].row[LJ.TAB - 1]);
    if (!f) return fail_('Pelajar tidak ditemui; tunggakan tidak dapat dipulihkan.');

    const maya = f.row.slice();
    pulihMaya_(maya, rows);
    [TYR, TCR].forEach(cols => cols.forEach(c => { if (maya[c - 1] !== f.row[c - 1]) f.sheet.getRange(f.rowIndex, c).setValue(maya[c - 1]); }));
    const kini = new Date();
    rows.forEach(x => {
      const rr = x.idx + 1;
      lj.getRange(rr, LJ.STATUS).setValue('BATAL'); lj.getRange(rr, LJ.TARIKH_BATAL).setValue(kini);
      lj.getRange(rr, LJ.OLEH_BATAL).setValue(sess.username); lj.getRange(rr, LJ.SEBAB_BATAL).setValue(sebab);
    });
    const jml = rows.reduce((s, x) => s + n(x.row[LJ.JUMLAH - 1]), 0);
    audit_(sess.username, 'BATAL_BAYARAN', normMaktab_(rows[0].row[LJ.NO_MAKTAB - 1]) + ' ' + id, { jumlah: rnd2_(jml), noResit: rows[0].row[LJ.NO_RESIT - 1] }, { sebab });
    return { success: true, message: 'Bayaran dibatalkan.' };
  } catch (err) {
    return fail_('Ralat: ' + err.message);
  } finally { lock.releaseLock(); }
}

// p: { tarikhBayaran, noResit, catatan, jumlah } — medan tidak diberi dikekalkan
// Dibalut: penapis (filter) dibuang sementara supaya tulisan ke F1–F5 tidak hilang (lihat tanpaPenapis_)
function kemaskiniBayaran() { const a = arguments; return tanpaPenapis_(() => kemaskiniBayaranAsal_.apply(null, a)); }
function kemaskiniBayaranAsal_(token, id, p, sahkanLebih) {
  const sess = requireRole_(token, [ROLE_ADMIN, ROLE_KERANI]);
  p = p || {};
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const lj = ensureLejar_();
    const v = lj.getDataRange().getValues();
    const rows = barisKumpulan_(v, id).filter(x => x.row[LJ.STATUS - 1] === 'AKTIF');
    if (!rows.length) return fail_('Rekod lejar tidak dijumpai atau sudah dibatalkan.');
    if (rows.some(x => parseInt(x.row[LJ.TAHUN - 1], 10) !== tahunSemasa_())) return fail_('Bayaran tahun lepas tidak boleh disunting. Gunakan pelarasan oleh Admin.');

    const r0 = rows[0].row;
    const lama = { jumlah: rnd2_(rows.reduce((s, x) => s + n(x.row[LJ.JUMLAH - 1]), 0)), noResit: r0[LJ.NO_RESIT - 1], catatan: r0[LJ.CATATAN - 1], tarikh: fmtTgl_(r0[LJ.TARIKH_BAYAR - 1] || r0[LJ.TARIKH - 1]) };
    let tarikh = r0[LJ.TARIKH_BAYAR - 1] || r0[LJ.TARIKH - 1];
    if (p.tarikhBayaran) { const tg = semakTarikh_(p.tarikhBayaran); if (tg.ralat) return fail_(tg.ralat); tarikh = tg.tarikh; }
    const noResit = p.noResit != null ? String(p.noResit).trim().slice(0, 40) : String(r0[LJ.NO_RESIT - 1] || '');
    const catatan = p.catatan != null ? String(p.catatan) : String(r0[LJ.CATATAN - 1] || '');
    const jumlahBaru = p.jumlah != null && p.jumlah !== '' ? rnd2_(p.jumlah) : lama.jumlah;
    if (!(jumlahBaru > 0)) return fail_('Jumlah bayaran tidak sah.');

    // 1) hanya metadata berubah: kemas kini di tempat
    if (Math.abs(jumlahBaru - lama.jumlah) < 0.005) {
      if (noResit === String(lama.noResit || '') && catatan === String(lama.catatan || '') && fmtTgl_(tarikh) === lama.tarikh) return { success: true, message: 'Tiada perubahan.' };
      rows.forEach(x => { const rr = x.idx + 1; lj.getRange(rr, LJ.TARIKH_BAYAR).setValue(tarikh); lj.getRange(rr, LJ.NO_RESIT).setValue(noResit); lj.getRange(rr, LJ.CATATAN).setValue(catatan); });
      audit_(sess.username, 'EDIT_BAYARAN', normMaktab_(r0[LJ.NO_MAKTAB - 1]) + ' ' + id, lama, { jumlah: jumlahBaru, noResit, catatan, tarikh: fmtTgl_(tarikh) });
      return { success: true, message: 'Bayaran dikemas kini.' };
    }

    // 2) jumlah berubah: pulihkan, kemudian peruntuk semula (disahkan dahulu sebelum menulis)
    const f = cariPelajar_(r0[LJ.NO_MAKTAB - 1], r0[LJ.TAB - 1]);
    if (!f) return fail_('Pelajar tidak ditemui.');
    const maya = f.row.slice();
    pulihMaya_(maya, rows);
    const jenisAsal = rows.map(x => x.row[LJ.JENIS - 1]);
    let bahagian;
    if (jenisAsal.length === 1 && jenisAsal[0] === JENIS.TGR_YURAN) {
      const slot = parseInt(r0[LJ.SLOT - 1], 10), sem = n(maya[TYR[slot] - 1]);
      if (jumlahBaru > sem + 0.001) return fail_('Jumlah melebihi tunggakan tempoh itu (RM ' + sem.toFixed(2) + ').');
      bahagian = [{ jenis: JENIS.TGR_YURAN, slot, jumlah: jumlahBaru }];
    } else {
      const pl = rancangCaruman_(f.tab, maya, jumlahBaru);
      if (pl.ralat) return fail_(pl.ralat);
      const bakiMaya = rnd2_(n(maya[COL.JML_CARUMAN_PATUT - 1]) - (n(f.row[COL.BAYARAN_SEMASA - 1]) - rows.filter(x => x.row[LJ.JENIS - 1] === JENIS.SEMASA).reduce((s, x) => s + n(x.row[LJ.JUMLAH - 1]), 0)));
      if (pl.semasa > bakiMaya + 0.001 && !sahkanLebih) return fail_('Selepas tunggakan lama, RM ' + pl.semasa.toFixed(2) + ' untuk tahun semasa melebihi baki RM ' + bakiMaya.toFixed(2) + '. Teruskan sebagai lebihan bayaran?', { perluSahkan: true });
      bahagian = pl.bahagian;
    }
    // tulis sel tunggakan: nilai maya (selepas pulih) ditolak bahagian baharu
    const akhir = maya.slice();
    bahagian.forEach(b => { if (b.jenis === JENIS.SEMASA) return; const c = (b.jenis === JENIS.TGR_YURAN ? TYR : TCR)[b.slot]; akhir[c - 1] = rnd2_(n(akhir[c - 1]) - b.jumlah); });
    [TYR, TCR].forEach(cols => cols.forEach(c => { if (akhir[c - 1] !== f.row[c - 1]) f.sheet.getRange(f.rowIndex, c).setValue(akhir[c - 1]); }));
    const kini = new Date();
    rows.forEach(x => { const rr = x.idx + 1; lj.getRange(rr, LJ.STATUS).setValue('BATAL'); lj.getRange(rr, LJ.TARIKH_BATAL).setValue(kini); lj.getRange(rr, LJ.OLEH_BATAL).setValue(sess.username); lj.getRange(rr, LJ.SEBAB_BATAL).setValue('Disunting (jumlah diubah)'); });
    const kump = Utilities.getUuid();
    bahagian.forEach(b => tulisBaris_(lj, f, b, kump, tarikh, noResit, catatan, sess.username));
    audit_(sess.username, 'EDIT_BAYARAN', normMaktab_(r0[LJ.NO_MAKTAB - 1]) + ' ' + id, lama, { jumlah: jumlahBaru, noResit, catatan, tarikh: fmtTgl_(tarikh), kumpulanBaharu: kump });
    return { success: true, message: 'Bayaran dikemas kini: ' + ringkasBahagian_(bahagian) + '.', id: kump };
  } catch (err) {
    return fail_('Ralat: ' + err.message);
  } finally { lock.releaseLock(); }
}

// Penapis: { noMaktab (nama/no. maktab), status, tahun, dari, hingga (yyyy-MM-dd, tarikh bayaran), oleh, jenis: 'CARUMAN'|'YURAN' }
// Satu baris paparan = satu bayaran (kumpulan). Paling baharu dahulu, maksimum 500.
function getLejar(token, f) {
  requireRole_(token, [ROLE_ADMIN, ROLE_KERANI]);
  f = f || {};
  const lj = ss_().getSheetByName(SHEET_LEJAR);
  if (!lj) return [];
  const v = lj.getDataRange().getValues();
  const q = normMaktab_(f.noMaktab);
  const dari = f.dari ? parseTarikh_(f.dari) : null, hingga = f.hingga ? parseTarikh_(f.hingga) : null;
  const order = [], map = {};
  for (let i = 1; i < v.length; i++) {
    const r = v[i];
    if (!r[LJ.ID - 1]) continue;
    const key = String(r[LJ.KUMPULAN - 1] || r[LJ.ID - 1]);
    if (!map[key]) { map[key] = { id: key, rows: [] }; order.push(key); }
    map[key].rows.push(r);
  }
  const out = [];
  for (let k = order.length - 1; k >= 0 && out.length < 500; k--) {
    const g = map[order[k]], r = g.rows[0];
    const tg = r[LJ.TARIKH_BAYAR - 1] instanceof Date ? r[LJ.TARIKH_BAYAR - 1] : (r[LJ.TARIKH - 1] instanceof Date ? r[LJ.TARIKH - 1] : null);
    const yuran = g.rows.every(x => x[LJ.JENIS - 1] === JENIS.TGR_YURAN);
    if (q && normMaktab_(r[LJ.NO_MAKTAB - 1]).indexOf(q) < 0 && String(r[LJ.NAMA - 1]).toUpperCase().indexOf(q) < 0) continue;
    if (f.status && r[LJ.STATUS - 1] !== f.status) continue;
    if (f.oleh && String(r[LJ.OLEH - 1]) !== f.oleh) continue;
    if (f.tahun && String(r[LJ.TAHUN - 1]) !== String(f.tahun)) continue;
    if (f.jenis === 'YURAN' && !yuran) continue;
    if (f.jenis === 'CARUMAN' && yuran) continue;
    if (dari && tg && tg.getTime() < dari.getTime() - 43200000) continue;
    if (hingga && tg && tg.getTime() > hingga.getTime() + 43200000) continue;
    out.push({
      id: g.id, tarikhBayaran: fmtTgl_(tg), tarikhIso: tg ? tg.getFullYear() + '-' + ('0' + (tg.getMonth() + 1)).slice(-2) + '-' + ('0' + tg.getDate()).slice(-2) : '',
      noResit: r[LJ.NO_RESIT - 1] || '', nama: r[LJ.NAMA - 1], noMaktab: r[LJ.NO_MAKTAB - 1], tab: r[LJ.TAB - 1], jenis: yuran ? 'YURAN' : 'CARUMAN',
      jumlah: rnd2_(g.rows.reduce((s, x) => s + n(x[LJ.JUMLAH - 1]), 0)),
      tunggakanLama: rnd2_(g.rows.filter(x => x[LJ.JENIS - 1] === JENIS.TGR_CARUMAN).reduce((s, x) => s + n(x[LJ.JUMLAH - 1]), 0)),
      semasa: rnd2_(g.rows.filter(x => x[LJ.JENIS - 1] === JENIS.SEMASA).reduce((s, x) => s + n(x[LJ.JUMLAH - 1]), 0)),
      catatan: r[LJ.CATATAN - 1] || '', oleh: r[LJ.OLEH - 1], status: r[LJ.STATUS - 1], sebabBatal: r[LJ.SEBAB_BATAL - 1] || '', tahun: r[LJ.TAHUN - 1]
    });
  }
  return out;
}
