/************************************************************
 * eYuran v2 — MRSM Sultan Azlan Shah
 * Code.gs — Titik masuk & log masuk ibu bapa
 * (Fail lain: Config, Data, Auth, Ledger, Pelajar, Naik, Setup, Pdf)
 ************************************************************/

function doGet(e) {
  return HtmlService.createTemplateFromFile('Login')
    .evaluate()
    .setTitle('eYuran — MRSM Sultan Azlan Shah')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

// Ibu bapa: tab (F1..F5 atau tab arkib) + No. Maktab / No. KP
function loginParent(tab, idInput) {
  idInput = normMaktab_(idInput);
  if (!idInput) return fail_('Sila masukkan No. Maktab.');
  if (listTabs_().indexOf(String(tab)) < 0) return fail_('Sila pilih tingkatan yang sah.');
  try {
    const t = readTab_(tab);
    let found = -1;
    for (let pass = 0; pass < 2 && found < 0; pass++) {
      const col = pass === 0 ? COL.NO_MAKTAB : COL.NO_KP;
      for (let i = 1; i < t.values.length; i++) {
        if (t.values[i][COL.NAMA - 1] && normMaktab_(t.values[i][col - 1]) === idInput) { found = i; break; }
      }
    }
    if (found < 0) return fail_('Maklumat tidak dijumpai dalam ' + tabLabel_(tab) + '. Sila semak No. Maktab / Tingkatan.');
    const row = t.values[found].slice(0, LAST_COL);
    const student = mapRow(row, found + 1, tab, t.headers);
    const token = createSession_('par_', { tab, noMaktab:normMaktab_(row[COL.NO_MAKTAB - 1]) }, SESSION_TTL_PARENT);
    return { success:true, role:'parent', token, student };
  } catch (err) {
    return fail_('Ralat sistem: ' + err.message);
  }
}
