const assert = require('assert');
const { bina } = require('./gas-mock');

let lulus = 0, gagal = 0;
function test(nama, fn) { try { fn(); lulus++; console.log('  ✓ ' + nama); } catch (e) { gagal++; console.log('  ✗ ' + nama + '\n      ' + (e.message || e).split('\n')[0]); } }
const ralat = (fn, teks) => assert.throws(fn, e => (teks ? String(e.message).indexOf(teks) > -1 : true));

console.log('\n[Suis akses ibu bapa: tertutup secara lalai]');
for (const [label, akses] of [['tiada tab Tetapan', undefined], ['OFF', 'OFF'], ['kosong', ''], ['nilai tak difahami', 'mungkin'], ['false', false]]) {
  test('log masuk ibu bapa ditolak bila akses ' + label, () => {
    const env = bina({ akses });
    const r = env.call('loginIbuBapa', 'F1', 'M0101', '100101010101');
    assert.strictEqual(r.success, false); assert.ok(/ditutup sementara/.test(r.message));
  });
}
for (const akses of ['ON', 'on', true, 'TRUE', 'ya', 1]) {
  test('log masuk ibu bapa dibenarkan bila akses = ' + JSON.stringify(akses), () => {
    assert.strictEqual(bina({ akses }).call('loginIbuBapa', 'F1', 'M0101', '100101010101').success, true);
  });
}

console.log('\n[Log masuk ibu bapa]');
{
  const env = bina({ akses: 'ON' });
  test('No. Maktab (huruf kecil/ruang) + No. KP (nombor atau bersempang) berjaya', () => {
    const a = env.call('loginIbuBapa', 'F1', ' m0101 ', '100101-01-0101');
    assert.strictEqual(a.success, true); assert.strictEqual(a.pelajar.nama, 'ALI BIN ABU'); assert.strictEqual(a.pelajar.kelas, '1 A');
    const b = env.call('loginIbuBapa', 'F1', 'M0102', '090202020202'); assert.strictEqual(b.success, true);
  });
  test('Respons tidak mengandungi No. KP atau data kewangan', () => {
    const j = JSON.stringify(env.call('loginIbuBapa', 'F1', 'M0101', '100101010101'));
    assert.ok(j.indexOf('100101010101') < 0 && j.indexOf('"kp"') < 0);
  });
  test('KP salah dan No. Maktab tidak wujud memberi mesej yang sama', () => {
    const a = env.call('loginIbuBapa', 'F1', 'M0101', '999999999999'), b = env.call('loginIbuBapa', 'F1', 'TIADA', '100101010101');
    assert.strictEqual(a.success, false); assert.strictEqual(a.message, b.message);
  });
  test('Baris jumlah di bawah senarai tidak boleh dilog masuk', () => assert.strictEqual(env.call('loginIbuBapa', 'F1', 'M9999', '').success, false));
  test('Tingkatan tidak sah ditolak', () => assert.strictEqual(env.call('loginIbuBapa', 'F9', 'M0101', '100101010101').success, false));
  test('Medan kosong ditolak', () => { assert.strictEqual(env.call('loginIbuBapa', 'F1', '', '1').success, false); assert.strictEqual(env.call('loginIbuBapa', 'F1', 'M0101', '').success, false); });
}
{
  const env = bina({ akses: 'ON' });
  test('5 percubaan gagal mengunci No. Maktab; KP betul pun ditolak semasa kunci', () => {
    for (let i = 0; i < 5; i++) assert.strictEqual(env.call('loginIbuBapa', 'F1', 'M0101', '000000000000').success, false);
    const r = env.call('loginIbuBapa', 'F1', 'M0101', '100101010101');
    assert.strictEqual(r.success, false); assert.ok(/Terlalu banyak/.test(r.message));
  });
  test('Kunci satu No. Maktab tidak menjejaskan pelajar lain', () => assert.strictEqual(env.call('loginIbuBapa', 'F1', 'M0102', '090202020202').success, true));
}

console.log('\n[Log masuk staf]');
{
  const env = bina();
  test('Kata laluan teks biasa lama diterima sekali dan dinaik taraf kepada hash', () => {
    const adm = env.ss.getSheetByName('Admin');
    const r = env.call('loginStaf', 'admin1', 'kataLamaTeksBiasa');
    assert.strictEqual(r.success, true); assert.strictEqual(r.pengguna.peranan, 'Admin');
    const simpanan = adm.v[1][2]; assert.ok(/^s1\$[0-9a-f]{16}\$[0-9a-f]{64}$/.test(simpanan)); assert.ok(simpanan.indexOf('kataLamaTeksBiasa') < 0);
    assert.strictEqual(env.call('loginStaf', 'admin1', 'kataLamaTeksBiasa').success, true);   // hash kini disemak
  });
  test('Username tidak peka huruf; kata laluan peka huruf', () => {
    assert.strictEqual(env.call('loginStaf', 'KERANI1', 'kerani-pass-1').success, true);
    assert.strictEqual(env.call('loginStaf', 'kerani1', 'KERANI-PASS-1').success, false);
  });
  test('Peranan dipetakan: Bendahari dikenali; peranan tak dikenali jadi Kerani', () => {
    assert.strictEqual(env.call('loginStaf', 'bendahari1', 'bendahari-pass-1').pengguna.peranan, 'Bendahari');
    assert.strictEqual(env.call('loginStaf', 'pelik1', 'pelik-pass-1').pengguna.peranan, 'Kerani');
  });
  test('Kata laluan salah dan username tak wujud memberi mesej sama', () => {
    assert.strictEqual(env.call('loginStaf', 'kerani1', 'salah').message, env.call('loginStaf', 'tiadaorang', 'x').message);
  });
  test('Kata laluan kosong dalam sheet tidak boleh dimasuki dengan kata laluan kosong', () => {
    env.ss.getSheetByName('Admin').appendRow(['Kosong', 'kosong1', '', 'Admin']);
    assert.strictEqual(env.call('loginStaf', 'kosong1', '').success, false);
  });
  test('5 percubaan gagal mengunci akaun', () => {
    for (let i = 0; i < 5; i++) env.call('loginStaf', 'kerani1', 'salah');
    const r = env.call('loginStaf', 'kerani1', 'kerani-pass-1'); assert.strictEqual(r.success, false); assert.ok(/Terlalu banyak/.test(r.message));
  });
  test('Token sesi tidak mengandungi kata laluan atau hash', () => {
    const e2 = bina(); const r = e2.call('loginStaf', 'admin1', 'kataLamaTeksBiasa');
    const simpan = JSON.stringify([...e2.cache.values()]); assert.ok(simpan.indexOf('kataLama') < 0 && simpan.indexOf('s1$') < 0);
  });
}

console.log('\n[Peranan dikuatkuasakan di pelayan]');
{
  const env = bina({ akses: 'ON' });
  const tok = u => env.call('loginStaf', u, { admin1: 'kataLamaTeksBiasa', kerani1: 'kerani-pass-1', bendahari1: 'bendahari-pass-1' }[u]).token;
  const [tA, tK, tB] = [tok('admin1'), tok('kerani1'), tok('bendahari1')];
  test('Hanya Admin boleh tukar suis akses ibu bapa', () => {
    assert.strictEqual(env.call('tetapAksesIbuBapa', tA, false).aktif, false);
    ralat(() => env.callRaw('tetapAksesIbuBapa', tK, true), 'tiada kebenaran');
    ralat(() => env.callRaw('tetapAksesIbuBapa', tB, true), 'tiada kebenaran');
    ralat(() => env.callRaw('tetapAksesIbuBapa', 'token-palsu', true), 'Sesi tamat');
    ralat(() => env.callRaw('tetapAksesIbuBapa', '', true), 'Sesi tamat');
  });
  test('Suis akses OFF terus menutup log masuk ibu bapa; ON membukanya semula', () => {
    assert.strictEqual(env.call('loginIbuBapa', 'F1', 'M0101', '100101010101').success, false);
    env.call('tetapAksesIbuBapa', tA, true);
    assert.strictEqual(env.call('loginIbuBapa', 'F1', 'M0101', '100101010101').success, true);
  });
  test('Perubahan suis direkod dalam Audit (siapa, sebelum, selepas)', () => {
    const a = env.ss.getSheetByName('Audit').v.filter(r => r[2] === 'AKSES_IBUBAPA');
    assert.strictEqual(a.length, 2); assert.strictEqual(a[0][1], 'admin1'); assert.strictEqual(a[0][4], 'ON'); assert.strictEqual(a[0][5], 'OFF');
  });
  test('Token ibu bapa tidak boleh digunakan sebagai token staf', () => {
    const p = env.call('loginIbuBapa', 'F1', 'M0101', '100101010101').token;
    ralat(() => env.callRaw('tetapAksesIbuBapa', p, true), 'Sesi tamat');
  });
  test('Sesi ibu bapa terhenti serta-merta bila akses ditutup', () => {
    const p = env.call('loginIbuBapa', 'F1', 'M0101', '100101010101').token;
    assert.strictEqual(env.call('semakSesi', p).success, true);
    env.callRaw('wajibIbuBapa_', p);
    env.call('tetapAksesIbuBapa', tA, false);
    assert.strictEqual(env.call('semakSesi', p).success, false);
    ralat(() => env.callRaw('wajibIbuBapa_', p), 'ditutup sementara');
  });
  test('Logout memadam sesi', () => { env.call('logout', tK); assert.strictEqual(env.call('semakSesi', tK).success, false); });
}

console.log('\n[Tukar kata laluan]');
{
  const env = bina();
  const t = env.call('loginStaf', 'kerani1', 'kerani-pass-1').token;
  test('Kata laluan pendek ditolak; kata laluan semasa salah ditolak', () => {
    assert.strictEqual(env.call('tukarKataLaluan', t, 'kerani-pass-1', 'pendek').success, false);
    assert.strictEqual(env.call('tukarKataLaluan', t, 'salah-lama', 'baharu-12345').success, false);
  });
  test('Tukar berjaya: kata laluan lama tidak lagi sah, yang baharu sah', () => {
    assert.strictEqual(env.call('tukarKataLaluan', t, 'kerani-pass-1', 'baharu-12345').success, true);
    assert.strictEqual(env.call('loginStaf', 'kerani1', 'kerani-pass-1').success, false);
    assert.strictEqual(env.call('loginStaf', 'kerani1', 'baharu-12345').success, true);
  });
}

console.log('\n[Pelayar tidak boleh memanggil fungsi dalaman]');
test('Semua fungsi pembantu berakhir dengan "_" (tidak didedahkan kepada google.script.run)', () => {
  const fs = require('fs'), path = require('path');
  const awam = [];
  ['Config', 'Util', 'Pelajar', 'Kewangan', 'Bayaran', 'Surat', 'Laporan', 'Pengurusan', 'Naik', 'Pelancaran', 'Auth', 'Code'].forEach(f => { (fs.readFileSync(path.join(__dirname, '..', f + '.gs'), 'utf8').match(/^function\s+(\w+)/gm) || []).forEach(m => awam.push(m.replace(/^function\s+/, ''))); });
  const dibenar = ['doGet', 'include', 'senaraiTingkatan', 'loginStaf', 'loginIbuBapa', 'semakSesi', 'logout', 'tukarKataLaluan', 'tetapAksesIbuBapa', 'statusSaya', 'pratontonMuatNaik', 'simpanMuatNaik', 'rekodBayaranManual', 'batalBayaran', 'batalMuatNaik', 'cariPelajarStaf', 'bayaranPelajarStaf', 'suratSaya', 'suratStaf', 'kadStaf', 'senaraiPelajar', 'tetapKadar', 'tambahPelajar', 'laporanRingkas', 'senaraiPengguna', 'simpanPengguna', 'padamPengguna', 'getTetapan', 'simpanTetapan', 'pratontonNaik', 'naikTingkatan', 'importPelajar', 'semakPelancaran'];
  const lebih = awam.filter(x => !/_$/.test(x) && dibenar.indexOf(x) < 0);
  assert.deepStrictEqual(lebih, [], 'fungsi awam tidak dijangka: ' + lebih.join(', '));
});

console.log('\n' + lulus + ' lulus, ' + gagal + ' gagal');
process.exit(gagal ? 1 : 0);
