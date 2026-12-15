/************************************************************
 * Pengurusan.gs — Pengguna staf dan tetapan sistem (Admin sahaja)
 ************************************************************/

// ---------- Pengguna ----------
function senaraiPengguna(token) {
  try { wajibStaf_(token, [ROLE_ADMIN]); } catch (err) { return fail_(String(err.message)); }
  const p = bacaPengguna_();
  return { success:true, pengguna:(p ? p.list : []).map(u => ({ nama:u.nama, username:u.username, peranan:u.peranan })) };
}
function simpanPengguna(token, d) {
  let sesi;
  try { sesi = wajibStaf_(token, [ROLE_ADMIN]); } catch (err) { return fail_(String(err.message)); }
  d = d || {};
  const nama = String(d.nama || '').trim(), username = String(d.username || '').trim(), pw = String(d.kataLaluan || '');
  const peranan = String(d.peranan || '').trim();
  if (!nama || nama.length > 80) return fail_('Nama diperlukan.');
  if (!/^[A-Za-z0-9._-]{3,30}$/.test(username)) return fail_('Username 3–30 aksara (huruf, nombor, . _ -).');
  if ([ROLE_ADMIN, ROLE_KERANI, ROLE_BENDAHARI].indexOf(peranan) < 0) return fail_('Peranan tidak sah.');
  if (pw && pw.length < PASSWORD_MIN) return fail_('Kata laluan mesti sekurang-kurangnya ' + PASSWORD_MIN + ' aksara.');
  const kunci = LockService.getScriptLock();
  try {
    kunci.waitLock(15000);
    const a = bacaPengguna_() || { sheet:ss_().insertSheet(SHEET_ADMIN), list:[] };
    const ada = a.list.find(x => x.username.toLowerCase() === username.toLowerCase());
    if (!ada) {
      if (!pw) return fail_('Kata laluan diperlukan bagi pengguna baharu.');
      a.sheet.appendRow([nama, username, buatHash_(pw), peranan]);
      audit_(sesi.username, 'TAMBAH_PENGGUNA', username, '', { nama, peranan });
      return { success:true, message:'Pengguna ditambah.' };
    }
    const bilAdmin = a.list.filter(x => x.peranan === ROLE_ADMIN).length;
    if (ada.peranan === ROLE_ADMIN && peranan !== ROLE_ADMIN && bilAdmin <= 1) return fail_('Mesti ada sekurang-kurangnya seorang Admin.');
    a.sheet.getRange(ada.rowIndex, 1).setValue(nama);
    a.sheet.getRange(ada.rowIndex, 4).setValue(peranan);
    if (pw) a.sheet.getRange(ada.rowIndex, 3).setValue(buatHash_(pw));
    if (pw || peranan !== ada.peranan) tamatSesiPengguna_(ada.username);   // sesi lama tidak boleh mengekalkan kebenaran/kata laluan lama
    audit_(sesi.username, 'KEMASKINI_PENGGUNA', username, { nama:ada.nama, peranan:ada.peranan }, { nama, peranan, kataLaluanDitukar:!!pw });
    return { success:true, message:'Pengguna dikemas kini.', sesiAndaTamat:(pw || peranan !== ada.peranan) && ada.username.toLowerCase() === sesi.username.toLowerCase() };
  } catch (err) { return fail_('Gagal: ' + String(err.message || 'ralat sistem')); }
  finally { try { kunci.releaseLock(); } catch (e) {} }
}
function padamPengguna(token, username) {
  let sesi;
  try { sesi = wajibStaf_(token, [ROLE_ADMIN]); } catch (err) { return fail_(String(err.message)); }
  username = String(username || '').trim();
  if (username.toLowerCase() === sesi.username.toLowerCase()) return fail_('Anda tidak boleh memadam akaun sendiri.');
  const kunci = LockService.getScriptLock();
  try {
    kunci.waitLock(15000);
    const a = bacaPengguna_(), ada = a && a.list.find(x => x.username.toLowerCase() === username.toLowerCase());
    if (!ada) return fail_('Pengguna tidak dijumpai.');
    if (ada.peranan === ROLE_ADMIN && a.list.filter(x => x.peranan === ROLE_ADMIN).length <= 1) return fail_('Mesti ada sekurang-kurangnya seorang Admin.');
    a.sheet.deleteRow(ada.rowIndex);
    tamatSesiPengguna_(ada.username);
    audit_(sesi.username, 'PADAM_PENGGUNA', username, { nama:ada.nama, peranan:ada.peranan }, '');
    return { success:true, message:'Pengguna dipadam.' };
  } catch (err) { return fail_('Gagal: ' + String(err.message || 'ralat sistem')); }
  finally { try { kunci.releaseLock(); } catch (e) {} }
}

// ---------- Tetapan sistem ----------
function getTetapan(token) {
  try { wajibStaf_(token, [ROLE_ADMIN]); } catch (err) { return fail_(String(err.message)); }
  return { success:true, tarikhAsas:fmtTarikh_(akhirTarikhAsas_()), bilBulan:bilBulanCaruman_(), tarikhAkhirBayar:String(getSetting_('TARIKH_AKHIR_BAYAR', TARIKH_AKHIR_BAYAR_LALAI)),
           aksesIbuBapa:aksesIbubapaAktif_(), pilihanKadar:pilihanKadar_().join(', ') };
}
function simpanTetapan(token, t) {
  let sesi;
  try { sesi = wajibStaf_(token, [ROLE_ADMIN]); } catch (err) { return fail_(String(err.message)); }
  t = t || {};
  const sebelum = getTetapan(token), selepas = {}, ubah = [];
  if (t.bilBulan != null) { const v = parseInt(t.bilBulan, 10); if (!(v >= 1 && v <= 12)) return fail_('Bilangan bulan caruman mesti antara 1 dan 12.'); if (v !== sebelum.bilBulan) { selepas.BULAN_CARUMAN = v; } }
  if (t.tarikhAkhirBayar != null) { const v = String(t.tarikhAkhirBayar).trim(); if (!v || v.length > 40) return fail_('Tarikh akhir bayar diperlukan (maksimum 40 aksara).'); if (v !== sebelum.tarikhAkhirBayar) selepas.TARIKH_AKHIR_BAYAR = v; }
  if (t.pilihanKadar != null) { const s = String(t.pilihanKadar).trim(), l = parsePilihanKadar_(s); if (s && !l.length) return fail_('Senarai kadar tidak sah (cth. 0, 60, 80, 100).'); if (l.join(', ') !== sebelum.pilihanKadar) selepas.PILIHAN_KADAR = l.join(','); }
  if (t.tarikhAsas != null) {
    const d = parseTarikh_(t.tarikhAsas);
    if (!d || !/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(String(t.tarikhAsas).trim())) return fail_('Tarikh asas mesti dd/mm/yyyy.');
    const baru = fmtTarikh_(d);
    if (baru !== sebelum.tarikhAsas) {
      if (t.sahkanTarikhAsas !== true) return fail_('Menukar tarikh asas mengubah tunggakan SEMUA pelajar (Y dan Q diandaikan tepat pada tarikh itu). Tandakan pengesahan untuk meneruskan.');
      selepas.TARIKH_ASAS = baru;
    }
  }
  if (!Object.keys(selepas).length) return fail_('Tiada perubahan.');
  Object.keys(selepas).forEach(k => setSetting_(k, selepas[k]));
  audit_(sesi.username, 'UBAH_TETAPAN', Object.keys(selepas).join(','), { tarikhAsas:sebelum.tarikhAsas, bilBulan:sebelum.bilBulan, tarikhAkhirBayar:sebelum.tarikhAkhirBayar, pilihanKadar:sebelum.pilihanKadar }, selepas);
  return { success:true, message:'Tetapan disimpan.', tetapan:getTetapan(token) };
}
