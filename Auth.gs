/************************************************************
 * Auth.gs — Log masuk, sesi, peranan, pengurusan pengguna
 ************************************************************/

const SESSION_TTL_ADMIN = 6 * 60 * 60;   // 6 jam (had CacheService)
const SESSION_TTL_PARENT = 2 * 60 * 60;
const LOGIN_MAX_FAIL = 5;
const LOGIN_LOCK_SEC = 600;

// ---------- Hash kata laluan ----------
function sha256Hex_(s) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8);
  return bytes.map(b => (b < 0 ? b + 256 : b).toString(16).padStart(2, '0')).join('');
}
function makeHash_(pw) {
  const salt = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  return 's1$' + salt + '$' + sha256Hex_(salt + pw);
}
function isHashed_(s) { return String(s).indexOf('s1$') === 0; }
function checkPassword_(stored, pw) {
  stored = String(stored);
  if (isHashed_(stored)) { const p = stored.split('$'); return p.length === 3 && sha256Hex_(p[1] + pw) === p[2]; }
  return stored === pw;   // kata laluan lama (teks biasa) — dinaik taraf kepada hash selepas log masuk berjaya
}

// ---------- Sesi ----------
function createSession_(prefix, obj, ttl) {
  const token = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put(prefix + token, JSON.stringify(obj), ttl);
  return token;
}
function getSession_(prefix, token) {
  const raw = token ? CacheService.getScriptCache().get(prefix + String(token)) : null;
  return raw ? JSON.parse(raw) : null;
}
function requireRole_(token, roles) {
  const s = getSession_('adm_', token);
  if (!s) throw new Error('Sesi tamat atau tidak sah. Sila log masuk semula.');
  if (roles && roles.indexOf(s.peranan) < 0) throw new Error('Anda tiada kebenaran untuk tindakan ini.');
  return s;
}
function logout(token) { if (token) CacheService.getScriptCache().remove('adm_' + token); return true; }

// ---------- Baca pengguna (lembaran Admin; baris pertama boleh tajuk atau data) ----------
function normRole_(v) { return String(v || '').trim().toLowerCase() === 'admin' ? ROLE_ADMIN : ROLE_KERANI; }
function readAdmins_() {
  const sheet = ss_().getSheetByName(SHEET_ADMIN);
  if (!sheet) return null;
  const v = sheet.getDataRange().getValues();
  const list = [];
  for (let i = 0; i < v.length; i++) {
    const r = v[i];
    const u = String(r[1] || '').trim();
    if (!u || u.toLowerCase() === 'username') continue;
    list.push({ rowIndex:i + 1, nama:String(r[0] || '').trim(), username:u, hash:String(r[2] || ''), peranan:normRole_(r[3]) });
  }
  return { sheet, list };
}

// ---------- Log masuk admin / kerani ----------
function loginAdmin(username, password) {
  username = String(username || '').trim();
  password = String(password || '');
  if (!username || !password) return fail_('Sila lengkapkan username & kata laluan.');
  const cache = CacheService.getScriptCache();
  const fk = 'fail_' + username.toLowerCase();
  const fails = parseInt(cache.get(fk) || '0', 10);
  if (fails >= LOGIN_MAX_FAIL) return fail_('Terlalu banyak percubaan gagal. Cuba lagi selepas 10 minit.');

  const a = readAdmins_();
  if (!a) return fail_('Tab "Admin" tidak dijumpai.');
  const u = a.list.find(x => x.username.toLowerCase() === username.toLowerCase());
  if (u && checkPassword_(u.hash, password)) {
    cache.remove(fk);
    if (!isHashed_(u.hash)) a.sheet.getRange(u.rowIndex, 3).setValue(makeHash_(password));   // naik taraf teks biasa -> hash
    const sess = { nama:u.nama, username:u.username, peranan:u.peranan };
    return { success:true, role:'admin', token:createSession_('adm_', sess, SESSION_TTL_ADMIN), admin:sess };
  }
  cache.put(fk, String(fails + 1), LOGIN_LOCK_SEC);
  return fail_('Username atau kata laluan salah.');
}

function tukarKataLaluan(token, lama, baru) {
  const s = requireRole_(token, null);
  baru = String(baru || '');
  if (baru.length < 8) return fail_('Kata laluan baharu mesti sekurang-kurangnya 8 aksara.');
  const a = readAdmins_();
  const u = a.list.find(x => x.username === s.username);
  if (!u || !checkPassword_(u.hash, String(lama || ''))) return fail_('Kata laluan semasa salah.');
  a.sheet.getRange(u.rowIndex, 3).setValue(makeHash_(baru));
  audit_(s.username, 'TUKAR_KATA_LALUAN', s.username, '', '');
  return { success:true, message:'Kata laluan telah ditukar.' };
}

// ---------- Pengurusan pengguna (Admin sahaja) ----------
function senaraiPengguna(token) {
  requireRole_(token, [ROLE_ADMIN]);
  return readAdmins_().list.map(u => ({ nama:u.nama, username:u.username, peranan:u.peranan }));
}

function simpanPengguna(token, p) {
  const s = requireRole_(token, [ROLE_ADMIN]);
  const nama = String(p.nama || '').trim(), username = String(p.username || '').trim();
  const peranan = normRole_(p.peranan), pw = String(p.kataLaluan || '');
  if (!nama) return fail_('Nama diperlukan.');
  if (!/^[A-Za-z0-9._-]{3,30}$/.test(username)) return fail_('Username 3–30 aksara (huruf, nombor, . _ -).');
  if (pw && pw.length < 8) return fail_('Kata laluan mesti sekurang-kurangnya 8 aksara.');
  const a = readAdmins_();
  const ex = a.list.find(x => x.username.toLowerCase() === username.toLowerCase());
  if (!ex) {
    if (!pw) return fail_('Kata laluan diperlukan bagi pengguna baharu.');
    a.sheet.appendRow([nama, username, makeHash_(pw), peranan]);
    audit_(s.username, 'TAMBAH_PENGGUNA', username, '', { nama, peranan });
    return { success:true, message:'Pengguna ditambah.' };
  }
  if (ex.peranan === ROLE_ADMIN && peranan !== ROLE_ADMIN && a.list.filter(x => x.peranan === ROLE_ADMIN).length <= 1) {
    return fail_('Mesti ada sekurang-kurangnya seorang Admin.');
  }
  a.sheet.getRange(ex.rowIndex, 1).setValue(nama);
  a.sheet.getRange(ex.rowIndex, 4).setValue(peranan);
  if (pw) a.sheet.getRange(ex.rowIndex, 3).setValue(makeHash_(pw));
  audit_(s.username, 'KEMASKINI_PENGGUNA', username, { nama:ex.nama, peranan:ex.peranan }, { nama, peranan, kataLaluanDitukar:!!pw });
  return { success:true, message:'Pengguna dikemas kini.' };
}

function padamPengguna(token, username) {
  const s = requireRole_(token, [ROLE_ADMIN]);
  if (username === s.username) return fail_('Anda tidak boleh memadam akaun sendiri.');
  const a = readAdmins_();
  const ex = a.list.find(x => x.username === username);
  if (!ex) return fail_('Pengguna tidak dijumpai.');
  if (ex.peranan === ROLE_ADMIN && a.list.filter(x => x.peranan === ROLE_ADMIN).length <= 1) return fail_('Mesti ada sekurang-kurangnya seorang Admin.');
  a.sheet.deleteRow(ex.rowIndex);
  audit_(s.username, 'PADAM_PENGGUNA', username, { nama:ex.nama, peranan:ex.peranan }, '');
  return { success:true, message:'Pengguna dipadam.' };
}
