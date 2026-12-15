/************************************************************
 * Pelajar.gs — Baca tab pelajar (F1–F5). Peringkat 1: pengenalan sahaja.
 ************************************************************/

function senaraiTab_() {
  const names = ss_().getSheets().map(s => s.getName());
  return ACTIVE_TABS.filter(t => names.indexOf(t) > -1);
}

// Baca tab; baris pelajar berhenti pada baris pertama tanpa nama (baris jumlah/petunjuk di bawah diabaikan).
function bacaTab_(tab) {
  const sheet = ss_().getSheetByName(tab);
  if (!sheet) return null;
  const all = sheet.getDataRange().getValues();
  let akhir = all.length;
  for (let i = 1; i < all.length; i++) { const x = all[i][COL.NAMA - 1]; if (x === '' || x == null) { akhir = i; break; } }
  return { tab, sheet, values: all.slice(0, akhir) };
}

// Cari pelajar mengikut tab + No. Maktab. Pulangkan { rowIndex, row } atau null.
function cariPelajar_(tab, noMaktab) {
  const id = normMaktab_(noMaktab);
  const t = id ? bacaTab_(tab) : null;
  if (!t) return null;
  for (let i = 1; i < t.values.length; i++) {
    if (normMaktab_(t.values[i][COL.NO_MAKTAB - 1]) === id) return { rowIndex:i + 1, row:t.values[i] };
  }
  return null;
}

// Pengenalan sahaja (tiada maklumat kewangan pada peringkat ini)
function pengenalanPelajar_(tab, rowIndex, row) {
  return {
    tab, rowIndex,
    nama: String(row[COL.NAMA - 1] || ''),
    noMaktab: normMaktab_(row[COL.NO_MAKTAB - 1]),
    kelas: String(row[COL.KELAS - 1] || '')
  };
}
