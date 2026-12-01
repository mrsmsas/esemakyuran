/************************************************************
 * Ledger.gs — Lejar bayaran (Cara A)
 *
 * Bayaran caruman TAHUN SEMASA dicatat sebagai baris dalam tab "Lejar".
 * Lajur X (Bayaran) dalam F1–F5 ialah formula SUMIFS atas Lejar, jadi tiada
 * formula ditimpa dan setiap bayaran boleh dijejak/dibatalkan.
 * Bayaran TUNGGAKAN tahun lepas mengurangkan sel tunggakan (input) dan dicatat
 * juga dalam Lejar supaya boleh dibatalkan (jumlah dikembalikan).
 ************************************************************/

function ensureLejar_() {
  const ss = ss_();
  let sh = ss.getSheetByName(SHEET_LEJAR);
  if (!sh) { sh = ss.insertSheet(SHEET_LEJAR); sh.appendRow(LEJAR_HEAD); }
  else if (String(sh.getRange(1, LJ.TARIKH_BAYAR).getValue()) === '') {          // naik taraf Lejar lama (tambah 2 lajur)
    sh.getRange(1, LJ.TARIKH_BAYAR, 1, 2).setValues([[LEJAR_HEAD[LJ.TARIKH_BAYAR - 1], LEJAR_HEAD[LJ.NO_RESIT - 1]]]);
  }
  return sh;
}

// Formula bayaran semasa: baki awal (bayaran sebelum sistem ini) + jumlah AKTIF dalam Lejar untuk tahun semasa
function formulaBayaran_(r, asas) {
  const sumifs = 'SUMIFS(Lejar!$H:$H,Lejar!$D:$D,$D' + r + ',Lejar!$F:$F,"' + JENIS.SEMASA + '",Lejar!$K:$K,"AKTIF",Lejar!$O:$O,Tetapan!$B$1)';
  return '=' + (asas ? (rnd2_(asas) + '+') : '') + sumifs;
}

// 'yyyy-MM-dd' -> Date (tengah hari, elak masalah zon masa). Kosong = hari ini.
function parseTarikh_(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '').trim());
  if (!m) return null;
  const d = new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10), 12, 0, 0);
  return isNaN(d.getTime()) ? null : d;
}

function rekodBayaran(token, tab, noMaktab, jenis, slot, jumlah, catatan, sahkanLebih, tarikhBayaran, noResit) {
  const sess = requireRole_(token, [ROLE_ADMIN, ROLE_KERANI]);
  jumlah = rnd2_(jumlah);
  if (!(jumlah > 0)) return fail_('Jumlah bayaran tidak sah.');
  let tBayar = new Date();
  if (tarikhBayaran) {
    tBayar = parseTarikh_(tarikhBayaran);
    if (!tBayar) return fail_('Tarikh bayaran tidak sah.');
    if (tBayar.getTime() > Date.now() + 36 * 3600000) return fail_('Tarikh bayaran tidak boleh pada masa hadapan.');
  }
  noResit = String(noResit == null ? '' : noResit).trim().slice(0, 40);
  if ([JENIS.SEMASA, JENIS.TGR_YURAN, JENIS.TGR_CARUMAN].indexOf(jenis) < 0) return fail_('Jenis bayaran tidak dikenali.');

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const f = cariPelajar_(noMaktab, tab);
    if (!f) return fail_('Pelajar tidak dijumpai. Sila muat semula senarai.');
    let slotOut = '';

    if (jenis === JENIS.SEMASA) {
      if (!isActiveTab_(f.tab)) return fail_('Caruman semasa hanya untuk pelajar aktif (F1–F5). Pelajar tamat: bayar melalui tunggakan.');
      const baki = n(f.row[COL.BAKI - 1]);
      if (jumlah > baki + 0.001 && !sahkanLebih) {
        return fail_('Jumlah RM ' + jumlah.toFixed(2) + ' melebihi baki semasa RM ' + baki.toFixed(2) + '. Teruskan sebagai lebihan bayaran?', { perluSahkan:true });
      }
    } else {
      slot = parseInt(slot, 10);
      if (!(slot >= 0 && slot <= 4)) return fail_('Tempoh tahun tidak sah.');
      if (jenis === JENIS.TGR_CARUMAN && slot === slotSemasa_(f.tab)) return fail_('Tahun semasa dibayar melalui "Caruman Semasa", bukan tunggakan.');
      const col = (jenis === JENIS.TGR_YURAN ? TYR : TCR)[slot];
      const sem = n(f.row[col - 1]);
      if (jumlah > sem + 0.001) return fail_('Jumlah melebihi tunggakan tempoh itu (RM ' + sem.toFixed(2) + ').');
      f.sheet.getRange(f.rowIndex, col).setValue(rnd2_(sem - jumlah));
      slotOut = slot;
    }

    ensureLejar_().appendRow([
      Utilities.getUuid(), new Date(), f.row[COL.NAMA - 1], f.row[COL.NO_MAKTAB - 1], f.tab,
      jenis, slotOut, jumlah, catatan || '', sess.username, 'AKTIF', '', '', '', tahunSemasa_(), tBayar, noResit
    ]);

    const again = cariPelajar_(noMaktab, f.tab);
    return { success:true, message:'Bayaran berjaya direkod.', student:mapRow(again.row, again.rowIndex, again.tab, again.headers) };
  } catch (err) {
    return fail_('Ralat: ' + err.message);
  } finally {
    lock.releaseLock();
  }
}

function batalBayaran(token, id, sebab) {
  const sess = requireRole_(token, [ROLE_ADMIN, ROLE_KERANI]);
  sebab = String(sebab || '').trim();
  if (!sebab) return fail_('Sila nyatakan sebab pembatalan.');

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const lj = ensureLejar_();
    const v = lj.getDataRange().getValues();
    let ri = -1;
    for (let i = 1; i < v.length; i++) if (String(v[i][LJ.ID - 1]) === String(id)) { ri = i; break; }
    if (ri < 0) return fail_('Rekod lejar tidak dijumpai.');
    const r = v[ri];
    if (r[LJ.STATUS - 1] !== 'AKTIF') return fail_('Bayaran ini sudah dibatalkan.');

    if (sess.peranan !== ROLE_ADMIN) {
      if (String(r[LJ.OLEH - 1]) !== sess.username) return fail_('Anda hanya boleh membatalkan bayaran yang anda rekodkan sendiri.');
      const umur = (new Date().getTime() - new Date(r[LJ.TARIKH - 1]).getTime()) / 3600000;
      if (umur > KERANI_BATAL_JAM) return fail_('Bayaran lebih ' + KERANI_BATAL_JAM + ' jam tidak boleh dibatalkan oleh Kerani. Sila hubungi Admin.');
    }

    const jenis = r[LJ.JENIS - 1], jumlah = n(r[LJ.JUMLAH - 1]);
    if (jenis === JENIS.SEMASA) {
      if (parseInt(r[LJ.TAHUN - 1], 10) !== tahunSemasa_()) return fail_('Bayaran tahun lepas tidak boleh dibatalkan. Sila hubungi Admin untuk pelarasan.');
    } else {
      const f = cariPelajar_(r[LJ.NO_MAKTAB - 1], r[LJ.TAB - 1]);
      if (!f) return fail_('Pelajar tidak ditemui; tunggakan tidak dapat dipulihkan.');
      const col = (jenis === JENIS.TGR_YURAN ? TYR : TCR)[parseInt(r[LJ.SLOT - 1], 10)];
      f.sheet.getRange(f.rowIndex, col).setValue(rnd2_(n(f.row[col - 1]) + jumlah));
    }

    const row = ri + 1;
    lj.getRange(row, LJ.STATUS).setValue('BATAL');
    lj.getRange(row, LJ.TARIKH_BATAL).setValue(new Date());
    lj.getRange(row, LJ.OLEH_BATAL).setValue(sess.username);
    lj.getRange(row, LJ.SEBAB_BATAL).setValue(sebab);
    return { success:true, message:'Bayaran dibatalkan.' };
  } catch (err) {
    return fail_('Ralat: ' + err.message);
  } finally {
    lock.releaseLock();
  }
}

// Penapis: { noMaktab, status, oleh, tahun } — paling baharu dahulu, maksimum 500 baris
function getLejar(token, f) {
  requireRole_(token, [ROLE_ADMIN, ROLE_KERANI]);
  f = f || {};
  const lj = ss_().getSheetByName(SHEET_LEJAR);
  if (!lj) return [];
  const v = lj.getDataRange().getValues();
  const q = normMaktab_(f.noMaktab);
  const out = [];
  for (let i = v.length - 1; i >= 1 && out.length < 500; i--) {
    const r = v[i];
    if (!r[LJ.ID - 1]) continue;
    if (q && normMaktab_(r[LJ.NO_MAKTAB - 1]).indexOf(q) < 0 && String(r[LJ.NAMA - 1]).toUpperCase().indexOf(q) < 0) continue;
    if (f.status && r[LJ.STATUS - 1] !== f.status) continue;
    if (f.oleh && String(r[LJ.OLEH - 1]) !== f.oleh) continue;
    if (f.tahun && String(r[LJ.TAHUN - 1]) !== String(f.tahun)) continue;
    const d = r[LJ.TARIKH - 1];
    out.push({
      id:r[LJ.ID - 1], tarikh:(d instanceof Date) ? Utilities.formatDate(d, Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm') : String(d),
      nama:r[LJ.NAMA - 1], noMaktab:r[LJ.NO_MAKTAB - 1], tab:r[LJ.TAB - 1], jenis:r[LJ.JENIS - 1], slot:r[LJ.SLOT - 1],
      jumlah:n(r[LJ.JUMLAH - 1]), catatan:r[LJ.CATATAN - 1], oleh:r[LJ.OLEH - 1], status:r[LJ.STATUS - 1],
      sebabBatal:r[LJ.SEBAB_BATAL - 1], tahun:r[LJ.TAHUN - 1],
      tarikhBayaran:(r[LJ.TARIKH_BAYAR - 1] instanceof Date) ? Utilities.formatDate(r[LJ.TARIKH_BAYAR - 1], Session.getScriptTimeZone(), 'dd/MM/yyyy') : (r[LJ.TARIKH_BAYAR - 1] || ''),
      noResit:r[LJ.NO_RESIT - 1] || ''
    });
  }
  return out;
}
