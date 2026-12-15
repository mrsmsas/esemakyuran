/************************************************************
 * Auth.gs — Hash kata laluan, sesi, peranan, log masuk
 * Fungsi yang berakhir dengan "_" tidak boleh dipanggil dari pelayar.
 ************************************************************/

// ---------- Hash kata laluan: s1$<salt>$<sha256(salt+kata laluan)> ----------
function sha256Hex_(s) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8);
  return bytes.map(b => (b < 0 ? b + 256 : b).toString(16).padStart(2, '0')).join('');
}
function buatHash_(pw) {
  const salt = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  return 's1$' + salt + '$' + sha256Hex_(salt + pw);
}
function sudahHash_(s) { return String(s).indexOf('s1$') === 0; }
// Kata laluan lama dalam teks biasa masih diterima SEKALI dan terus dinaik taraf kepada hash.
function semakKataLaluan_(simpanan, pw) {
  simpanan = String(simpanan);
  if (sudahHash_(simpanan)) { const p = simpanan.split('$'); return p.length === 3 && samaSelamat_(sha256Hex_(p[1] + pw), p[2]); }
  return simpanan !== '' && samaSelamat_(simpanan, pw);
}

// ---------- Sesi ----------
function buatSesi_(awalan, data, ttl) {
  const token = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put(awalan + token, JSON.stringify(data), ttl);
  return token;
}
function dapatSesi_(awalan, token) {
  const raw = token ? CacheService.getScriptCache().get(awalan + String(token)) : null;
  return raw ? JSON.parse(raw) : null;
}
// Staf: wajib sesi sah dan peranan dibenarkan. Dikuatkuasakan di pelayan.
function versiPengguna_(username) { return CacheService.getScriptCache().get('ver_' + String(username).toLowerCase()) || ''; }
// Tamatkan semua sesi sedia ada bagi pengguna ini (selepas padam / tukar peranan / tukar kata laluan)
function tamatSesiPengguna_(username) { CacheService.getScriptCache().put('ver_' + String(username).toLowerCase(), Utilities.getUuid(), 21600); }
function wajibStaf_(token, peranan) {
  const s = dapatSesi_('stf_', token);
  if (!s || (s.ver || '') !== versiPengguna_(s.username)) throw new Error('Sesi tamat atau tidak sah. Sila log masuk semula.');
  if (peranan && peranan.indexOf(s.peranan) < 0) throw new Error('Anda tiada kebenaran untuk tindakan ini.');
  return s;
}
// Ibu bapa: wajib sesi ibu bapa sah DAN akses ibu bapa sedang dibuka.
function wajibIbuBapa_(token) {
  const s = dapatSesi_('par_', token);
  if (!s) throw new Error('Sesi tamat atau tidak sah. Sila log masuk semula.');
  if (!aksesIbubapaAktif_()) throw new Error(MESEJ_IBUBAPA_TUTUP);
  return s;
}

function normPeranan_(v) {
  const x = String(v || '').trim().toLowerCase();
  if (x === 'admin') return ROLE_ADMIN;
  if (x === 'bendahari') return ROLE_BENDAHARI;
  return ROLE_KERANI;   // peranan tidak dikenali = keistimewaan paling rendah untuk staf yang menulis
}

// ---------- Pengguna staf (tab Admin: Nama | Username | Kata laluan | Peranan) ----------
function bacaPengguna_() {
  const sheet = ss_().getSheetByName(SHEET_ADMIN);
  if (!sheet) return null;
  const v = sheet.getDataRange().getValues();
  const list = [];
  for (let i = 0; i < v.length; i++) {
    const u = String(v[i][1] || '').trim();
    if (!u || u.toLowerCase() === 'username') continue;
    list.push({ rowIndex:i + 1, nama:String(v[i][0] || '').trim(), username:u, simpanan:String(v[i][2] || ''), peranan:normPeranan_(v[i][3]) });
  }
  return { sheet, list };
}

// Had percubaan gagal. Pulangkan mesej jika dikunci, selain itu null.
function semakKunci_(kunci) {
  const gagal = parseInt(CacheService.getScriptCache().get(kunci) || '0', 10);
  return gagal >= LOGIN_MAX_FAIL ? 'Terlalu banyak percubaan gagal. Cuba lagi selepas 10 minit.' : null;
}
function catatGagal_(kunci) {
  const c = CacheService.getScriptCache();
  c.put(kunci, String(parseInt(c.get(kunci) || '0', 10) + 1), LOGIN_LOCK_SEC);
}

// ---------- Log masuk staf ----------
function loginStaf(username, password) {
  username = String(username || '').trim(); password = String(password || '');
  if (!username || !password) return fail_('Sila lengkapkan username dan kata laluan.');
  const kunci = 'gagal_stf_' + username.toLowerCase();
  const kunciMsg = semakKunci_(kunci);
  if (kunciMsg) return fail_(kunciMsg);
  const p = bacaPengguna_();
  if (!p) return fail_('Tab "Admin" tidak dijumpai.');
  const u = p.list.find(x => x.username.toLowerCase() === username.toLowerCase());
  if (u && semakKataLaluan_(u.simpanan, password)) {
    CacheService.getScriptCache().remove(kunci);
    if (!sudahHash_(u.simpanan)) p.sheet.getRange(u.rowIndex, 3).setValue(buatHash_(password));
    const sesi = { nama:u.nama, username:u.username, peranan:u.peranan, ver:versiPengguna_(u.username) };
    audit_(u.username, 'LOG_MASUK_STAF', u.username, '', '');
    return { success:true, role:'staf', token:buatSesi_('stf_', sesi, SESSION_TTL_STAF), pengguna:sesi };
  }
  catatGagal_(kunci);
  return fail_('Username atau kata laluan salah.');
}

// ---------- Log masuk ibu bapa: No. Maktab + No. KP pelajar ----------
function loginIbuBapa(tab, noMaktab, noKp) {
  if (!aksesIbubapaAktif_()) return fail_(MESEJ_IBUBAPA_TUTUP);
  const id = normMaktab_(noMaktab), kp = normKp_(noKp);
  if (!id) return fail_('Sila masukkan No. Maktab.');
  if (!kp) return fail_('Sila masukkan No. Kad Pengenalan pelajar.');
  if (senaraiTab_().indexOf(String(tab)) < 0) return fail_('Sila pilih tingkatan yang sah.');
  const kunci = 'gagal_par_' + id;
  const kunciMsg = semakKunci_(kunci);
  if (kunciMsg) return fail_('Terlalu banyak percubaan gagal bagi No. Maktab ini. Cuba lagi selepas 10 minit.');
  const gagal = () => { catatGagal_(kunci); return fail_('No. Maktab atau No. Kad Pengenalan tidak sepadan. Sila semak tingkatan, No. Maktab dan No. KP.'); };
  try {
    const f = cariPelajar_(tab, id);
    if (!f) return gagal();
    const kpSebenar = normKp_(f.row[COL.NO_KP - 1]);
    if (kpSebenar.length < 6) return fail_('No. KP pelajar belum direkodkan dalam sistem. Sila hubungi pejabat maktab.');
    if (!samaSelamat_(kpSebenar, kp)) return gagal();
    CacheService.getScriptCache().remove(kunci);
    const token = buatSesi_('par_', { tab:String(tab), noMaktab:id }, SESSION_TTL_PARENT);
    return { success:true, role:'ibubapa', token, pelajar:pengenalanPelajar_(tab, f.rowIndex, f.row) };
  } catch (err) {
    return fail_('Ralat sistem. Sila cuba lagi.');
  }
}

// ---------- Sesi: semak & keluar ----------
function semakSesi(token) {
  const s = dapatSesi_('stf_', token);
  if (s && (s.ver || '') === versiPengguna_(s.username)) return { success:true, role:'staf', pengguna:s };
  const p = dapatSesi_('par_', token);
  if (p && aksesIbubapaAktif_()) return { success:true, role:'ibubapa' };
  return fail_('Sesi tamat. Sila log masuk semula.');
}
function logout(token) {
  if (token) { const c = CacheService.getScriptCache(); c.remove('stf_' + token); c.remove('par_' + token); }
  return { success:true };
}

function tukarKataLaluan(token, lama, baru) {
  const s = wajibStaf_(token);
  baru = String(baru || '');
  if (baru.length < PASSWORD_MIN) return fail_('Kata laluan baharu mesti sekurang-kurangnya ' + PASSWORD_MIN + ' aksara.');
  const p = bacaPengguna_();
  const u = p && p.list.find(x => x.username === s.username);
  if (!u || !semakKataLaluan_(u.simpanan, String(lama || ''))) return fail_('Kata laluan semasa salah.');
  p.sheet.getRange(u.rowIndex, 3).setValue(buatHash_(baru));
  tamatSesiPengguna_(s.username);   // semua sesi lama (termasuk peranti lain) tamat
  audit_(s.username, 'TUKAR_KATA_LALUAN', s.username, '', '');
  const sesi = { nama:u.nama, username:u.username, peranan:u.peranan, ver:versiPengguna_(u.username) };
  return { success:true, message:'Kata laluan telah ditukar.', token:buatSesi_('stf_', sesi, SESSION_TTL_STAF) };
}

// ---------- Suis akses ibu bapa (Admin sahaja) ----------
function tetapAksesIbuBapa(token, hidup) {
  const s = wajibStaf_(token, [ROLE_ADMIN]);
  const lama = aksesIbubapaAktif_(), baru = jadiBoolean_(hidup);
  setSetting_('AKSES_IBUBAPA', baru ? 'ON' : 'OFF');
  audit_(s.username, 'AKSES_IBUBAPA', 'AKSES_IBUBAPA', lama ? 'ON' : 'OFF', baru ? 'ON' : 'OFF');
  return { success:true, aktif:baru };
}
