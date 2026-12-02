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

// Ibu bapa: ID = No. Maktab, kata laluan = No. KP pelajar (12 digit; sempang/ruang diabaikan).
// Had percubaan: 5 kali gagal bagi satu No. Maktab -> dikunci 10 minit. Mesej ralat tidak membezakan ID/KP salah.
function loginParent(tab, idInput, kpInput) {
  const id = normMaktab_(idInput), kp = String(kpInput == null ? '' : kpInput).replace(/\D/g, '');
  if (!id) return fail_('Sila masukkan No. Maktab.');
  if (!kp) return fail_('Sila masukkan No. Kad Pengenalan pelajar.');
  if (listTabs_().indexOf(String(tab)) < 0) return fail_('Sila pilih tingkatan yang sah.');
  const cache = CacheService.getScriptCache(), fk = 'pfail_' + id;
  const fails = parseInt(cache.get(fk) || '0', 10);
  if (fails >= LOGIN_MAX_FAIL) return fail_('Terlalu banyak percubaan gagal bagi No. Maktab ini. Cuba lagi selepas 10 minit.');
  const gagal = () => { cache.put(fk, String(fails + 1), LOGIN_LOCK_SEC); return fail_('No. Maktab atau No. Kad Pengenalan tidak sepadan. Sila semak tingkatan, No. Maktab dan No. KP.'); };
  try {
    const t = readTab_(tab);
    let found = -1;
    for (let i = 1; i < t.values.length; i++) {
      if (t.values[i][COL.NAMA - 1] && normMaktab_(t.values[i][COL.NO_MAKTAB - 1]) === id) { found = i; break; }
    }
    if (found < 0) return gagal();
    const kpSebenar = String(t.values[found][COL.NO_KP - 1] == null ? '' : t.values[found][COL.NO_KP - 1]).replace(/\D/g, '');
    if (kpSebenar.length < 6) return fail_('No. KP pelajar belum direkodkan dalam sistem. Sila hubungi pejabat maktab.');
    if (kpSebenar !== kp) return gagal();
    cache.remove(fk);
    const row = t.values[found].slice(0, LAST_COL);
    const student = mapRow(row, found + 1, tab, t.headers);
    const token = createSession_('par_', { tab, noMaktab:id }, SESSION_TTL_PARENT);
    return { success:true, role:'parent', token, student };
  } catch (err) {
    return fail_('Ralat sistem: ' + err.message);
  }
}
