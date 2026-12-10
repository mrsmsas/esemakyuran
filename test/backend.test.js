const assert = require('assert');
const { createEnv } = require('./gas-mock');

const { build, PW, K, Q, W, X, Y, Z, TYR, TCR } = require('./fixtures');

const find = (env, tab, m) => { const sh = env.ss.getSheetByName(tab); const v = sh.getDataRange().getValues(); for (let i = 1; i < v.length; i++) if (v[i][3] === m) return i + 1; return -1; };
const cell = (env, tab, m, col) => { const r = find(env, tab, m); return r < 0 ? undefined : env.ss.getSheetByName(tab).cell(r, col); };
const login = (env, u) => env.call('loginAdmin', u, PW).token;
const J = x => JSON.parse(JSON.stringify(x));   // elak perbandingan antara 'realm' vm
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 0.005, (msg || '') + ' dijangka ' + b + ' dapat ' + a);

let pass = 0, failN = 0;
function test(name, fn) { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { failN++; console.log('  ✗ ' + name + '\n      ' + (e.message || e).split('\n')[0]); } }

console.log('\n[Setup sistem]');
{
  const env = build();
  const r = env.call('sediakanSistem');
  test('Tetapan: tahun dikesan dari pengepala = 2026', () => assert.strictEqual(env.ss.getSheetByName('Tetapan').cell(1, 2), 2026));
  test('Tab Tetapan/Lejar/Audit dicipta', () => ['Tetapan', 'Lejar', 'Audit'].forEach(t => assert.ok(env.ss.getSheetByName(t), t)));
  test('Nilai kewangan TIDAK berubah selepas setup (ALI baki 0, BAKAR baki 880)', () => {
    near(cell(env, 'F5', 'M0501', X), 660); near(cell(env, 'F5', 'M0501', Z), 0); near(cell(env, 'F5', 'M0502', Z), 880);
  });
  test('Formula X ialah baki awal + SUMIFS Lejar', () => assert.ok(/^=660\+SUMIFS\(/.test(env.ss.getSheetByName('F5').f[find(env, 'F5', 'M0501') - 1][X - 1])));
  test('Slot tahun semasa jadi formula bila konsisten; yang tidak konsisten dibiar & dilaporkan', () => {
    assert.ok(env.ss.getSheetByName('F5').f[2][TCR[4] - 1].startsWith('=MAX'));
    assert.strictEqual(env.ss.getSheetByName('F4').f[2][TCR[3] - 1], '');
    assert.strictEqual(r.semakan, 1); assert.strictEqual(env.ss.getSheetByName('Semakan').cell(2, 2), 'M0402');
  });
  test('Setup boleh diulang tanpa perubahan (idempotent)', () => {
    const r2 = env.call('sediakanSistem');
    assert.strictEqual(r2.tab.F5.formulaBayaranDipasang, 0); near(cell(env, 'F5', 'M0502', Z), 880);
  });
  global.__env = env;
}

console.log('\n[Setup: bayaran dalam Lejar tidak dikira dua kali; pratonton]');
{
  const env = build();
  const tet = env.ss.insertSheet('Tetapan'); tet.appendRow(['TAHUN_SEMASA', 2026]); tet.appendRow(['BULAN_CARUMAN', 11]);
  const lj = env.ss.insertSheet('Lejar');
  lj.appendRow(['ID','Tarikh','Nama','No. Maktab','Tab','Jenis','Slot','Jumlah (RM)','Catatan','Oleh','Status','Tarikh Batal','Oleh Batal','Sebab Batal','Tahun','Tarikh Bayaran','No. Resit','Kumpulan']);
  lj.appendRow(['a', '', 'ALI', 'M0501', 'F5', 'CARUMAN_SEMASA', '', 660, '', 'x', 'AKTIF', '', '', '', 2026, '', 'R1', 'k']);   // sudah termasuk dalam X lama (660)
  lj.appendRow(['b', '', 'BAKAR', 'M0502', 'F5', 'CARUMAN_SEMASA', '', 80, '', 'x', 'AKTIF', '', '', '', 2026, '', 'R2', 'k']);  // bayaran baharu, belum dalam X
  const x0 = env.ss.getSheetByName('F5').f[find(env, 'F5', 'M0501') - 1][X - 1];
  const pr = env.call('pratontonSediakanSistem');
  test('Pratonton: F5 tidak diubah, tab Pratonton Setup dicipta, hanya baki yang berubah disenaraikan', () => {
    assert.strictEqual(env.ss.getSheetByName('F5').f[find(env, 'F5', 'M0501') - 1][X - 1], x0);
    assert.ok(!env.ss.getSheetByName('Semakan'));
    const pt = env.ss.getSheetByName('Pratonton Setup');
    assert.strictEqual(pr.pelajarBakiBerubah, 1); assert.strictEqual(pt.cell(2, 2), 'M0502'); near(pt.cell(2, 4), 880); near(pt.cell(2, 5), 800);
  });
  env.call('sediakanSistem');
  test('Setup: bayaran yang sudah ada dalam Lejar dikira sekali sahaja', () => {
    near(cell(env, 'F5', 'M0501', X), 660); near(cell(env, 'F5', 'M0501', Z), 0);      // bukan 1320
    near(cell(env, 'F5', 'M0502', X), 80); near(cell(env, 'F5', 'M0502', Z), 800);
    assert.ok(/^=SUMIFS\(/.test(env.ss.getSheetByName('F5').f[find(env, 'F5', 'M0501') - 1][X - 1]));
  });
}

console.log('\n[Log masuk & peranan]');
{
  const env = build(); env.call('sediakanSistem');
  test('Log masuk berjaya; kata laluan teks biasa dinaik taraf kepada hash', () => {
    const r = env.call('loginAdmin', 'admin1', PW);
    assert.ok(r.success && r.token); assert.strictEqual(r.admin.peranan, 'Admin');
    assert.ok(String(env.ss.getSheetByName('Admin').cell(1, 3)).startsWith('s1$'));
    assert.ok(env.call('loginAdmin', 'admin1', PW).success, 'log masuk dengan hash');
  });
  test('Kata laluan salah ditolak; kunci selepas 5 percubaan', () => {
    for (let i = 0; i < 5; i++) assert.ok(!env.call('loginAdmin', 'admin2', 'salah').success);
    const r = env.call('loginAdmin', 'admin2', PW);
    assert.ok(!r.success && /Terlalu banyak/.test(r.message));
  });
  test('Tanpa token / token palsu ditolak', () => {
    assert.throws(() => env.call('getAllStudents', '', ''), /Sesi tamat/);
    assert.throws(() => env.call('getAllStudents', 'palsu', ''), /Sesi tamat/);
  });
  test('Kerani boleh lihat senarai tetapi TIDAK boleh import/edit/naik tingkatan/urus pengguna', () => {
    const t = login(env, 'kerani1');
    assert.ok(env.call('getAllStudents', t, '').length >= 5);
    ['importPelajar', 'semakNaikTingkatan', 'senaraiPengguna', 'getTetapan'].forEach(fn => assert.throws(() => env.call(fn, t, []), /tiada kebenaran/, fn));
    assert.throws(() => env.call('kemasKiniPelajar', t, 'F5', 'M0501', { kelas: 'X' }), /tiada kebenaran/);
    assert.throws(() => env.call('jalankanNaikTingkatan', t, 'NAIK 2027'), /tiada kebenaran/);
  });
  test('Admin boleh tambah Kerani, tukar kata laluan; tidak boleh padam diri/Admin terakhir', () => {
    const t = login(env, 'admin1');
    assert.ok(env.call('simpanPengguna', t, { nama: 'Baru', username: 'baru1', peranan: 'Kerani', kataLaluan: 'katalaluan9' }).success);
    assert.ok(env.call('loginAdmin', 'baru1', 'katalaluan9').success);
    assert.ok(!env.call('simpanPengguna', t, { nama: 'X', username: 'x1', peranan: 'Kerani', kataLaluan: 'pendek' }).success);
    assert.ok(!env.call('padamPengguna', t, 'admin1').success);
    assert.ok(env.call('tukarKataLaluan', t, PW, 'kataBaru12345').success);
    assert.ok(env.call('loginAdmin', 'admin1', 'kataBaru12345').success);
  });
}

console.log('\n[Lejar bayaran — Cara A: satu bayaran, tunggakan dahulu]');
{
  const env = build(); env.call('sediakanSistem');
  const kr = login(env, 'kerani1'), kr2 = login(env, 'kerani2'), ad = login(env, 'admin2');
  const bayar = (t, m, jml, extra = {}) => env.call('rekodBayaran', t, extra.tab || 'F5', m, extra.jenis || 'CARUMAN', extra.slot == null ? '' : extra.slot, jml, extra.catatan || '', !!extra.sahkan, extra.tarikh || '', extra.resit || '');
  let id1;
  test('Bayaran semasa biasa (tiada tunggakan lama): X, baki, slot tahun semasa & jumlah tunggakan dikira daripada Lejar', () => {
    const r = bayar(kr, 'M0402', 100);   // MISMATCH: tiada tunggakan lama
    assert.ok(r.success, r.message); near(cell(env, 'F4', 'M0402', X), 100); near(cell(env, 'F4', 'M0402', Z), 780);
  });
  test('Formula TIDAK ditimpa oleh bayaran (X, Z kekal formula)', () => {
    const f = env.ss.getSheetByName('F4').f[find(env, 'F4', 'M0402') - 1];
    assert.ok(f[X - 1].includes('SUMIFS')); assert.strictEqual(f[Z - 1], '=W3-X3');
  });
  test('TUNGGAKAN DAHULU: bayaran RM200, tunggakan lama RM120 ditolak dahulu, baki RM80 ke tahun semasa', () => {
    const r = bayar(kr, 'M0502', 200, { tarikh: '2026-11-20', resit: 'R200' }); id1 = r.id;
    assert.ok(r.success, r.message); assert.ok(/RM 120\.00 tunggakan lama \+ RM 80\.00 tahun semasa/.test(r.message), r.message);
    near(cell(env, 'F5', 'M0502', TCR[2]), 0); near(cell(env, 'F5', 'M0502', X), 80); near(cell(env, 'F5', 'M0502', Z), 800);
    near(cell(env, 'F5', 'M0502', TCR[4]), 800); near(cell(env, 'F5', 'M0502', Y), 800);
    const l = env.call('getLejar', kr, { noMaktab: 'M0502' });
    assert.strictEqual(l.length, 1, 'satu bayaran = satu baris paparan'); assert.deepStrictEqual([l[0].jumlah, l[0].tunggakanLama, l[0].semasa, l[0].noResit, l[0].tarikhBayaran], [200, 120, 80, 'R200', '20/11/2026']);
  });
  test('Bayaran seterusnya (tunggakan lama sudah habis) terus ke tahun semasa', () => {
    const r = bayar(kr, 'M0502', 50);
    assert.ok(r.success); near(cell(env, 'F5', 'M0502', X), 130); near(cell(env, 'F5', 'M0502', Z), 750);
  });
  test('Lebihan: minta pengesahan dahulu, tiada apa dicatat sebelum disahkan', () => {
    const before = env.ss.getSheetByName('Lejar').getLastRow();
    const r = bayar(kr, 'M0502', 9999); assert.ok(!r.success && r.perluSahkan); assert.strictEqual(env.ss.getSheetByName('Lejar').getLastRow(), before);
    assert.ok(bayar(kr, 'M0502', 800, { sahkan: true }).success); near(cell(env, 'F5', 'M0502', Z), -50); near(cell(env, 'F5', 'M0502', TCR[4]), 0);
  });
  test('Kerani DAN Admin boleh membatal mana-mana bayaran; sebab wajib; tunggakan lama pulih; tidak boleh batal dua kali', () => {
    assert.ok(!env.call('batalBayaran', kr2, id1, '').success, 'sebab wajib');
    assert.ok(env.call('batalBayaran', kr2, id1, 'salah taip').success, 'kerani lain boleh');
    near(cell(env, 'F5', 'M0502', TCR[2]), 120, 'tunggakan 2024 dipulihkan'); near(cell(env, 'F5', 'M0502', X), 80 - 80 + 0 + (50 + 800), 'X kini baki bayaran lain');
    assert.ok(!env.call('batalBayaran', ad, id1, 'lagi').success);
    const lj = env.call('getLejar', ad, { status: 'BATAL' }); assert.strictEqual(lj.length, 1); assert.strictEqual(lj[0].sebabBatal, 'salah taip');
    assert.ok(env.ss.getSheetByName('Audit').getDataRange().getValues().some(a => a[2] === 'BATAL_BAYARAN' && a[1] === 'kerani2'));
  });
  test('Sunting metadata (tarikh/resit/catatan) di tempat; jumlah tidak berubah', () => {
    const id = env.call('getLejar', kr, { status: 'AKTIF', noMaktab: 'M0502' }).find(x => x.jumlah === 50).id;
    const r = env.call('kemaskiniBayaran', kr, id, { tarikhBayaran: '2026-10-05', noResit: 'R-BARU', catatan: 'dibetulkan' }, false); assert.ok(r.success, r.message);
    const l = env.call('getLejar', kr, { noMaktab: 'M0502' }).find(x => x.id === id);
    assert.deepStrictEqual([l.tarikhBayaran, l.noResit, l.catatan, l.jumlah], ['05/10/2026', 'R-BARU', 'dibetulkan', 50]);
    assert.ok(!env.call('kemaskiniBayaran', kr, id, { tarikhBayaran: '2999-01-01' }, false).success);
    const a = env.ss.getSheetByName('Audit').getDataRange().getValues().filter(x => x[2] === 'EDIT_BAYARAN'); assert.ok(a.length >= 1);
  });
  test('Sunting JUMLAH: peruntukan dikira semula (tunggakan lama dahulu) & sel dipulihkan/ditolak betul', () => {
    // pasang semula keadaan: batal semua bayaran M0502 lalu bayar RM200 (120 lama + 80 semasa)
    env.call('getLejar', kr, { status: 'AKTIF', noMaktab: 'M0502' }).forEach(x => env.call('batalBayaran', kr, x.id, 'reset'));
    near(cell(env, 'F5', 'M0502', TCR[2]), 120); near(cell(env, 'F5', 'M0502', X), 0);
    const id = bayar(kr, 'M0502', 200).id;
    near(cell(env, 'F5', 'M0502', TCR[2]), 0); near(cell(env, 'F5', 'M0502', Z), 800);
    const r = env.call('kemaskiniBayaran', ad, id, { jumlah: 100 }, false); assert.ok(r.success, r.message);   // 100 semua ke tunggakan lama
    near(cell(env, 'F5', 'M0502', TCR[2]), 20); near(cell(env, 'F5', 'M0502', X), 0); near(cell(env, 'F5', 'M0502', Z), 880);
    const r2 = env.call('kemaskiniBayaran', ad, r.id, { jumlah: 300 }, false); assert.ok(r2.success, r2.message);   // 120 lama + 180 semasa
    near(cell(env, 'F5', 'M0502', TCR[2]), 0); near(cell(env, 'F5', 'M0502', X), 180); near(cell(env, 'F5', 'M0502', Z), 700);
    const l = env.call('getLejar', ad, { noMaktab: 'M0502', status: 'AKTIF' }); assert.strictEqual(l.length, 1); assert.deepStrictEqual([l[0].tunggakanLama, l[0].semasa], [120, 180]);
    const rl = env.call('kemaskiniBayaran', ad, r2.id, { jumlah: 99999 }, false); assert.ok(!rl.success && rl.perluSahkan, 'lebihan perlu pengesahan'); near(cell(env, 'F5', 'M0502', TCR[2]), 0, 'tiada perubahan semasa ditolak');
    assert.ok(env.call('kemaskiniBayaran', ad, r2.id, { jumlah: 99999 }, true).success); near(cell(env, 'F5', 'M0502', Z), 880 - 99999 + 120);
  });
  test('Penapis lejar: jenis, tarikh dari/hingga, carian', () => {
    bayar(kr, 'M0401', 20, { tab: 'F4', jenis: 'TGR_YURAN', slot: 3, tarikh: '2026-05-05', resit: 'R9' });
    assert.strictEqual(env.call('getLejar', kr, { jenis: 'YURAN' }).length, 1); assert.ok(env.call('getLejar', kr, { jenis: 'CARUMAN' }).every(x => x.jenis === 'CARUMAN'));
    assert.strictEqual(env.call('getLejar', kr, { dari: '2026-05-01', hingga: '2026-05-31' }).length, 1);
    assert.strictEqual(env.call('getLejar', kr, { dari: '2026-06-01', hingga: '2026-06-30', jenis: 'YURAN' }).length, 0);
    assert.ok(env.call('getLejar', kr, { noMaktab: 'bakar' }).length >= 1);
  });
  test('Yuran pendaftaran: kurang, tidak boleh lebih, sunting jumlah menyesuaikan baki; batal memulihkan', () => {
    near(cell(env, 'F4', 'M0401', TYR[3]), 40); const id = env.call('getLejar', kr, { jenis: 'YURAN' })[0].id;
    assert.ok(!bayar(kr, 'M0401', 500, { tab: 'F4', jenis: 'TGR_YURAN', slot: 3 }).success);
    assert.ok(env.call('kemaskiniBayaran', kr, id, { jumlah: 35 }, false).success); near(cell(env, 'F4', 'M0401', TYR[3]), 25);
    assert.ok(!env.call('kemaskiniBayaran', kr, env.call('getLejar', kr, { jenis: 'YURAN' })[0].id, { jumlah: 500 }, false).success);
    assert.ok(env.call('batalBayaran', kr, env.call('getLejar', kr, { jenis: 'YURAN', status: 'AKTIF' })[0].id, 'x').success); near(cell(env, 'F4', 'M0401', TYR[3]), 60);
  });
  test('Tahun semasa tidak dibayar sebagai tunggakan; input tidak sah ditolak', () => {
    const r = bayar(kr, 'M0502', 10, { jenis: 'TGR_CARUMAN', slot: 4 }); assert.ok(!r.success && /caruman biasa/.test(r.message));
    assert.ok(!bayar(kr, 'M0502', -5, { sahkan: true }).success); assert.ok(!env.call('rekodBayaran', kr, 'F5', 'M0502', 'LAIN', '', 5, '', true, '', '').success);
    assert.ok(!bayar(kr, 'TIADA', 5, { sahkan: true }).success);
  });
}

console.log('\n[Pelajar: tambah / import / edit]');
{
  const env = build(); env.call('sediakanSistem');
  const ad = login(env, 'admin1');
  const baik = (m, kp, extra) => Object.assign({ nama: 'Pelajar ' + m, noKp: kp, noMaktab: m, noAkaun: '1234', tingkatan: 1, kelas: '1 BERLIAN', guru: 'cikgu a', kadar: 80 }, extra);
  test('Semak import: pendua dalam sistem/fail, KP salah, kadar tiada — dilapor tanpa tulis apa-apa', () => {
    const rows = [baik('AK270001', '100000000011'), baik('M0501', '100000000012'), baik('AK270003', '123'), baik('AK270001', '100000000014'), baik('AK270005', '100000000015', { kadar: '' })];
    const before = env.ss.getSheetByName('F1').getLastRow();
    const r = env.call('semakImport', ad, rows);
    assert.strictEqual(r.sah, 1); assert.strictEqual(r.ralat.length, 4); assert.ok(!r.bolehImport);
    assert.ok(r.ralat.some(x => /sudah wujud/.test(x.mesej)) && r.ralat.some(x => /12 digit/.test(x.mesej)) && r.ralat.some(x => /berulang/.test(x.mesej)) && r.ralat.some(x => /Kadar caruman kosong/.test(x.mesej)));
    assert.strictEqual(env.ss.getSheetByName('F1').getLastRow(), before);
  });
  test('Import dengan ralat: BATAL SEMUA (atomik)', () => {
    const before = env.ss.getSheetByName('F1').getLastRow();
    const r = env.call('importPelajar', ad, [baik('AK270001', '100000000011'), baik('M0501', '100000000012')]);
    assert.ok(!r.success); assert.strictEqual(env.ss.getSheetByName('F1').getLastRow(), before);
  });
  test('Sediakan Sistem: senarai pilihan kadar diisi daripada kadar sedia ada (60, 80, 100)', () => {
    assert.deepStrictEqual(J(env.call('getPilihanKadar', login(env, 'kerani1'))), [60, 80, 100]);
    assert.deepStrictEqual(J(env.call('getTetapan', ad).pilihanKadar), [60, 80, 100]);
  });
  test('Tetapan: senarai pilihan kadar disimpan (disusun, pendua dibuang); tidak sah/kosong ditolak; Kerani tidak boleh ubah', () => {
    assert.ok(env.call('simpanTetapan', ad, { bulan: 11, pilihanKadar: '100, 60,80 ,90,80' }).success);
    assert.deepStrictEqual(J(env.call('getTetapan', ad).pilihanKadar), [60, 80, 90, 100]);
    assert.ok(!env.call('simpanTetapan', ad, { bulan: 11, pilihanKadar: '80, abc' }).success);
    assert.ok(!env.call('simpanTetapan', ad, { bulan: 11, pilihanKadar: ' ' }).success);
    assert.deepStrictEqual(J(env.call('getTetapan', ad).pilihanKadar), [60, 80, 90, 100]);
    assert.throws(() => env.call('simpanTetapan', login(env, 'kerani1'), { bulan: 11, pilihanKadar: '1' }), /kebenaran/);
  });
  test('Import: kadar mesti daripada senarai pilihan', () => {
    const r = env.call('semakImport', ad, [baik('AK270009', '100000000019', { kadar: 75 })]);
    assert.ok(!r.bolehImport && /tiada dalam senarai/.test(r.ralat[0].mesej));
  });
  test('Import sah: baris + formula betul; baki = kadar × bulan', () => {
    const r = env.call('importPelajar', ad, [baik('AK270001', '100000000011', { kadar: 90, yuranDaftar: 100 }), baik('AK270002', '100000000012', { tingkatan: 3 })]);
    assert.ok(r.success, r.message); assert.deepStrictEqual(J(r.kiraan), { F1: 1, F3: 1 });
    near(cell(env, 'F1', 'AK270001', K), 90); near(cell(env, 'F1', 'AK270001', W), 990); near(cell(env, 'F1', 'AK270001', Z), 990);
    near(cell(env, 'F1', 'AK270001', TCR[0]), 990, 'slot tahun semasa F1'); near(cell(env, 'F1', 'AK270001', TYR[0]), 100); near(cell(env, 'F1', 'AK270001', 17), 100);
    near(cell(env, 'F3', 'AK270002', TCR[2]), 880, 'slot tahun semasa F3');
    assert.strictEqual(cell(env, 'F1', 'AK270001', 1), 'PELAJAR AK270001');
    near(cell(env, 'F1', 'M0101', Z), 240, 'pelajar lama tidak terjejas');
  });
  test('Pelajar baharu boleh terus dibayar melalui lejar', () => {
    assert.ok(env.call('rekodBayaran', login(env, 'kerani1'), 'F1', 'AK270001', 'CARUMAN_SEMASA', '', 90, '', false).success);
    near(cell(env, 'F1', 'AK270001', Z), 900);
  });
  test('Edit pelajar: kelas/guru; KP salah ditolak; no. maktab tak boleh diubah; audit direkod', () => {
    const r = env.call('kemasKiniPelajar', ad, 'F5', 'M0501', { kelas: '5 DELIMA', guru: 'cikgu baru', noMaktab: 'LAIN' });
    assert.ok(r.success); assert.strictEqual(cell(env, 'F5', 'M0501', 9), '5 DELIMA'); assert.strictEqual(cell(env, 'F5', 'M0501', 10), 'CIKGU BARU');
    assert.ok(find(env, 'F5', 'M0501') > 0 && find(env, 'F5', 'LAIN') < 0);
    assert.ok(!env.call('kemasKiniPelajar', ad, 'F5', 'M0501', { noKp: '12' }).success);
    const aud = env.ss.getSheetByName('Audit').getDataRange().getValues();
    assert.ok(aud.some(a => a[2] === 'EDIT_PELAJAR' && a[3] === 'F5 M0501'));
  });
  test('Kadar setiap pelajar (dropdown): Kerani boleh tetapkan; baki dikira semula; audit direkod', () => {
    const kr = login(env, 'kerani1');
    const r = env.call('tetapkanKadar', kr, 'F1', 'M0101', 100);
    assert.ok(r.success, r.message); near(cell(env, 'F1', 'M0101', K), 100); near(cell(env, 'F1', 'M0101', W), 1100); near(r.student.yuran.kadarCaruman, 100);
    const aud = env.ss.getSheetByName('Audit').getDataRange().getValues();
    assert.ok(aud.some(a => a[2] === 'KADAR_PELAJAR' && a[3] === 'F1 M0101'));
    assert.ok(!env.call('tetapkanKadar', kr, 'F1', 'M0101', 75).success, 'tiada dalam senarai');
    assert.ok(!env.call('tetapkanKadar', kr, 'F1', 'M0101', '').success, 'kosong');
    assert.ok(!env.call('tetapkanKadar', kr, 'F1', 'TIADA', 80).success, 'pelajar tiada');
    near(cell(env, 'F1', 'M0101', K), 100);
    const p = env.call('loginParent', 'F1', 'M0101', '100000000007');
    assert.throws(() => env.call('tetapkanKadar', p.token, 'F1', 'M0101', 80), /Sesi tamat/);
    assert.ok(env.call('kemasKiniPelajar', ad, 'F1', 'M0101', { kadar: 80 }).success); near(cell(env, 'F1', 'M0101', K), 80);
    assert.ok(!env.call('kemasKiniPelajar', ad, 'F1', 'M0101', { kadar: 85 }).success);
  });
  test('Templat CSV mengandungi semua lajur', () => assert.ok(env.call('getTemplateCsv', ad).startsWith('NAMA,NO. KP,NO. MAKTAB')));
}

console.log('\n[Naik tingkatan]');
{
  const env = build(); env.call('sediakanSistem');
  const ad = login(env, 'admin1'), kr = login(env, 'kerani1');
  const idLalu = env.call('rekodBayaran', kr, 'F5', 'M0502', 'CARUMAN_SEMASA', '', 100, '', false).id;   // BAKAR: baki 780 sebelum tamat
  // DAUD (F3) mempunyai tunggakan lama tersebar: caruman 2024=30, yuran 2024=10 & 2026=5 (untuk uji penggabungan)
  env.ss.getSheetByName('F3').getRange(2, TCR[0]).setValue(30); env.ss.getSheetByName('F3').getRange(2, TYR[0]).setValue(10); env.ss.getSheetByName('F3').getRange(2, TYR[2]).setValue(5);
  const snap = {};
  ['F5:M0501', 'F5:M0502', 'F4:M0401', 'F4:M0402', 'F3:M0301', 'F2:M0201', 'F1:M0101'].forEach(k => { const [t, m] = k.split(':'); snap[m] = { baki: cell(env, t, m, Z), y: cell(env, t, m, Y), q: cell(env, t, m, 17), slot: cell(env, t, m, TCR[+t[1] - 1]) }; });

  test('Semakan: amaran bahawa kadar setiap pelajar dibawa tanpa perubahan (tidak menghalang)', () => {
    const p = env.call('semakNaikTingkatan', ad);
    assert.ok(p.boleh && p.isu.some(i => i.tahap === 'AMARAN' && /dibawa ke 2027 tanpa perubahan/.test(i.mesej)));
  });
  test('Semakan: ringkasan & amaran betul (mismatch dikesan)', () => {
    const p = env.call('semakNaikTingkatan', ad);
    assert.ok(p.boleh); assert.strictEqual(p.arkib, 'F5 2026'); assert.strictEqual(p.tahunBaru, 2027);
    assert.deepStrictEqual(J(p.ringkasan).map(r => r.dari + '>' + r.ke + ':' + r.bil), ['F1>F2:1', 'F2>F3:1', 'F3>F4:1', 'F4>F5:2', 'F5>F5 2026:2']);
    assert.ok(p.isu.some(i => /tidak sama dengan baki/.test(i.mesej)));
  });
  test('Pengesahan teks mesti tepat', () => {
    assert.ok(!env.call('jalankanNaikTingkatan', ad, 'ya').success); assert.ok(!env.call('jalankanNaikTingkatan', ad, '').success);
    assert.strictEqual(env.ss.getSheetByName('F5 2026'), null);
  });
  const r = env.call('jalankanNaikTingkatan', ad, 'NAIK 2027');
  test('Berjaya + sandaran dibuat dahulu', () => { assert.ok(r.success, r.message); assert.strictEqual(env.state.backups.length, 1); assert.ok(r.sandaran); });
  test('Arkib "F5 2026": pelajar tamat, angka dibekukan (tidak berubah walaupun tahun bertukar)', () => {
    const a = env.ss.getSheetByName('F5 2026'); assert.ok(a);
    assert.strictEqual(a.f.flat().filter(Boolean).length, 0, 'tiada formula dalam arkib');
    near(cell(env, 'F5 2026', 'M0502', Z), snap.M0502.baki); near(cell(env, 'F5 2026', 'M0502', Y), snap.M0502.y);
    near(cell(env, 'F5 2026', 'M0501', Z), 0);
    assert.strictEqual(env.ss.getSheetByName('Tetapan').cell(1, 2), 2027);
  });
  test('F4 -> F5: tunggakan 2026 yang belum dijelas dibekukan pada lajur 2026; kadar pelajar dikekalkan, staf tukar melalui dropdown', () => {
    assert.ok(find(env, 'F5', 'M0401') > 0 && find(env, 'F5', 'M0501') < 0);
    near(cell(env, 'F5', 'M0401', TCR[3]), 880, 'tunggakan 2026 (slot F4)');
    assert.strictEqual(env.ss.getSheetByName('F5').f[find(env, 'F5', 'M0401') - 1][TCR[3] - 1], '', 'nilai tetap, bukan formula');
    near(cell(env, 'F5', 'M0401', K), 80, 'kadar dikekalkan'); near(cell(env, 'F5', 'M0401', W), 880);
    assert.ok(env.call('tetapkanKadar', kr, 'F5', 'M0401', 100).success);
    near(cell(env, 'F5', 'M0401', K), 100); near(cell(env, 'F5', 'M0401', W), 1100); near(cell(env, 'F5', 'M0401', X), 0);
    near(cell(env, 'F5', 'M0401', TCR[4]), 1100, 'slot 2027'); near(cell(env, 'F5', 'M0401', Y), 880 + 1100);
    near(cell(env, 'F5', 'M0401', TYR[3]), 60, 'yuran pendaftaran 2026 dibawa'); near(cell(env, 'F5', 'M0401', 17), 60);
    assert.strictEqual(cell(env, 'F5', 'M0401', 8), 5);
  });
  test('PENGGABUNGAN: semua tunggakan jadi SATU jumlah pada lajur 2026; lajur tahun lama dikosongkan; pecahan disimpan', () => {
    near(cell(env, 'F4', 'M0301', TCR[2]), 130); [0, 1, 3, 4].forEach(k => near(cell(env, 'F4', 'M0301', TCR[k]), k === 3 ? 100 * 11 : 0, 'slot caruman ' + k));
    near(cell(env, 'F4', 'M0301', TYR[2]), 15); near(cell(env, 'F4', 'M0301', TYR[0]), 0); near(cell(env, 'F4', 'M0301', 17), 15, 'jumlah yuran = 15');
    near(cell(env, 'F4', 'M0301', Y), 130 + 1100, 'jumlah tunggakan caruman = 130 (hingga 2026) + 1100 (2027, kadar dikekalkan), tiada pengiraan berganda');
    const snapRows = env.ss.getSheetByName('Rekod Tahunan').getDataRange().getValues(); const d = snapRows.find(r => r[1] === 'M0301');
    assert.ok(String(d[10]).includes('2024:30') && String(d[10]).includes('2026:100'), d[10]); assert.ok(String(d[11]).includes('2024:10') && String(d[11]).includes('2026:5'), d[11]);
    assert.ok(J(env.call('semakNaikTingkatan', ad)).arkib === 'F5 2027');
  });
  test('Paparan ibu bapa kekal sama: jadual tunggakan masih mengikut tahun; 2026 = jumlah hingga 2026', () => {
    const p = env.call('loginParent', 'F4', 'M0301', '100000000005'); assert.ok(p.success);
    assert.deepStrictEqual(J(p.student.yuran.tgrCaruman), [0, 0, 130, 1100, 0]); assert.strictEqual(p.student.yuran.jmlTgrCaruman, 1230);
    assert.deepStrictEqual(J(p.student.labelTahunCaruman).map(x => (String(x).match(/\d{4}/) || [])[0]), ['2024', '2025', '2026', '2027', '2028']);
  });
  test('Bayaran tahun lepas tidak boleh dibatal / disunting selepas naik tingkatan', () => {
    const a = env.call('batalBayaran', ad, idLalu, 'x'); assert.ok(!a.success && /tahun lepas/.test(a.message));
    const b = env.call('kemaskiniBayaran', ad, idLalu, { noResit: 'X' }, false); assert.ok(!b.success && /tahun lepas/.test(b.message));
  });
  test('Nilai mismatch (500) dibawa seperti dipaparkan, bukan dipaksa jadi 880', () => near(cell(env, 'F5', 'M0402', TCR[3]), 500));
  test('Semua tab aktif anjak +1: pelajar lama kekal pada tahun yang betul, pengepala sepadan', () => {
    near(cell(env, 'F4', 'M0301', TCR[2]), snap.M0301.slot + 30, 'DAUD slot 2026 (F3->F4) = 100 + 30 digabung');
    near(cell(env, 'F4', 'M0301', TCR[3]), 100 * 11 - 0, 'DAUD slot 2027');
    near(cell(env, 'F2', 'M0101', TCR[0]), snap.M0101.slot, 'FARID slot 2026 (F1->F2)');
    assert.strictEqual(env.ss.getSheetByName('F1').getLastRow(), 1, 'F1 dikosongkan');
    const h5 = env.ss.getSheetByName('F5').getRange(1, 1, 1, 26).getValues()[0];
    assert.strictEqual(h5[TYR[0] - 1], 'TUNGGAKAN YURAN 2023'); assert.strictEqual(h5[TCR[4] - 1], 'TUNGGAKAN CARUMAN (JAN-NOV) 2027'); assert.strictEqual(h5[K - 1], 'YURAN WANG CARUMAN PELAJAR TAHUN 2027');
    const h4n = env.ss.getSheetByName('F5').getRange(1, 11, 1, 16).getValues()[0];
    assert.strictEqual(env.ss.getSheetByName('F1').getRange(1, TYR[0], 1, 1).getValue(), 'TUNGGAKAN YURAN 2027');
    assert.strictEqual(env.ss.getSheetByName('F2').getRange(1, TYR[0], 1, 1).getValue(), 'TUNGGAKAN YURAN 2026');
  });
  test('Bayaran 2027 tidak bercampur dengan bayaran 2026 (Lejar ditapis ikut tahun)', () => {
    near(cell(env, 'F5', 'M0401', X), 0);
    assert.ok(env.call('rekodBayaran', kr, 'F5', 'M0401', 'CARUMAN_SEMASA', '', 200, '', false).success);
    near(cell(env, 'F5', 'M0401', X), 200); near(cell(env, 'F5', 'M0401', TCR[4]), 900); near(cell(env, 'F5', 'M0401', TCR[3]), 880);
  });
  test('Pelajar tamat masih boleh dicapai: senarai arkib, bayar tunggakan, surat; bukan caruman semasa', () => {
    const tamat = env.call('getAllStudents', ad, 'TAMAT'); assert.deepStrictEqual(J(tamat).map(s => s.maklumatDiri.noMaktab).sort(), ['M0501', 'M0502']);
    assert.strictEqual(tamat[0].tabLabel, 'Tamat F5 2026');
    assert.ok(env.call('rekodBayaran', kr, 'F5 2026', 'M0502', 'TGR_CARUMAN', 2, 20, '', false).success); near(cell(env, 'F5 2026', 'M0502', TCR[2]), 100);
    const r2 = env.call('rekodBayaran', kr, 'F5 2026', 'M0502', 'CARUMAN_SEMASA', '', 5, '', true); assert.ok(!r2.success && /aktif/.test(r2.message));
    assert.ok(env.call('generateStatementPDF', ad, 'F5 2026', 'M0502').success);
    assert.ok(env.call('getTabListPublic').some(t => t.key === 'F5 2026' && t.label === 'Tamat F5 2026'));
    const p = env.call('loginParent', 'F5 2026', 'M0502', '100000000002'); assert.ok(p.success && p.student.aktif === false);
  });
  test('Aktif sahaja: senarai lalai tidak memasukkan pelajar tamat', () => assert.ok(!env.call('getAllStudents', ad, '').some(s => s.tab === 'F5 2026')));
  test('Naik tingkatan kali kedua pada tahun sama tidak merosakkan (arkib baharu F5 2027 diminta semula)', () => {
    const p = env.call('semakNaikTingkatan', ad); assert.strictEqual(p.arkib, 'F5 2027');
  });
}

console.log('\n[Yuran pendaftaran tetap (Tetapan YURAN_PENDAFTARAN)]');
{
  const env = build(); env.call('sediakanSistem');
  const ad = login(env, 'admin1'), kr = login(env, 'kerani1');
  test('Tetapan: yuran pendaftaran lalai 0; disimpan; negatif/bukan nombor ditolak; kosong = tidak diubah', () => {
    assert.strictEqual(env.call('getTetapan', ad).yuranPendaftaran, 0);
    assert.ok(env.call('simpanTetapan', ad, { bulan: 11, yuranPendaftaran: '150' }).success);
    assert.strictEqual(env.call('getTetapan', ad).yuranPendaftaran, 150);
    assert.ok(!env.call('simpanTetapan', ad, { bulan: 11, yuranPendaftaran: '-5' }).success);
    assert.ok(!env.call('simpanTetapan', ad, { bulan: 11, yuranPendaftaran: 'abc' }).success);
    assert.ok(env.call('simpanTetapan', ad, { bulan: 11, yuranPendaftaran: '' }).success);
    assert.strictEqual(env.call('getTetapan', ad).yuranPendaftaran, 150);
  });
  test('Import: yuran kosong ikut Tetapan (150); nilai diisi (termasuk 0) dihormati', () => {
    const b = (m, kp, x) => Object.assign({ nama: 'P ' + m, noKp: kp, noMaktab: m, noAkaun: '1', tingkatan: 1, kelas: '1 A', guru: 'c', kadar: 80 }, x);
    assert.ok(env.call('importPelajar', ad, [b('AK270011', '100000000021'), b('AK270012', '100000000022', { yuranDaftar: 0 }), b('AK270013', '100000000023', { yuranDaftar: 90 })]).success);
    near(cell(env, 'F1', 'AK270011', TYR[0]), 150); near(cell(env, 'F1', 'AK270012', TYR[0]), 0); near(cell(env, 'F1', 'AK270013', TYR[0]), 90);
  });
  test('Semakan naik tingkatan memaklumkan yuran pendaftaran 2027 yang akan dikenakan', () => {
    assert.ok(env.call('semakNaikTingkatan', ad).isu.some(i => /Yuran pendaftaran 2027 sebanyak RM150\.00/.test(i.mesej)));
  });
  test('Naik tingkatan: yuran 2027 = RM150 pada lajur tahun baharu; tunggakan yuran lama kekal digabung', () => {
    const lama = cell(env, 'F4', 'M0401', TYR[3]);
    assert.ok(env.call('jalankanNaikTingkatan', ad, 'NAIK 2027').success);
    near(cell(env, 'F5', 'M0401', TYR[4]), 150, 'yuran 2027'); near(cell(env, 'F5', 'M0401', TYR[3]), lama, 'tunggakan yuran 2026');
    near(cell(env, 'F5', 'M0401', 17), lama + 150, 'jumlah tunggakan yuran');
    near(cell(env, 'F2', 'AK270011', TYR[1]), 150); near(cell(env, 'F2', 'AK270011', TYR[0]), 150, 'yuran 2026 belum bayar kekal');
  });
  test('Staf boleh terima bayaran yuran pendaftaran 2027 (separa, kemudian penuh)', () => {
    const p = env.call('loginParent', 'F5', 'M0401', '100000000003').student; assert.strictEqual(p.yuran.tgrYuran[4], 150);
    assert.ok(env.call('rekodBayaran', kr, 'F5', 'M0401', 'TGR_YURAN', 4, 100, '', false, '', 'R1').success); near(cell(env, 'F5', 'M0401', TYR[4]), 50);
    assert.ok(!env.call('rekodBayaran', kr, 'F5', 'M0401', 'TGR_YURAN', 4, 60, '', false, '', 'R2').success, 'tidak boleh lebih');
    assert.ok(env.call('rekodBayaran', kr, 'F5', 'M0401', 'TGR_YURAN', 4, 50, '', false, '', 'R2').success); near(cell(env, 'F5', 'M0401', TYR[4]), 0);
  });
}

console.log('\n[Baris jumlah / petunjuk di bawah senarai pelajar (seperti Sheet sebenar)]');
{
  const env = build();
  // Seperti Sheet sebenar: 2 baris kosong, kemudian jumlah & petunjuk warna dalam lajur A
  const leg = (tab, r0) => { const sh = env.ss.getSheetByName(tab); sh.getRange(r0, 1).setValue('JUMLAH PELAJAR ' + tab + ' = 2'); sh.getRange(r0 + 1, 1).setValue('BERHENTI = 0 (YANG BERTANDA HITAM)'); sh.getRange(r0 + 3, 1).setValue('TUNGGAKAN'); };
  leg('F5', 6); leg('F1', 5);
  const lajurA = tab => env.ss.getSheetByName(tab).getDataRange().getValues().map(r => r[0]);
  const sed = env.call('sediakanSistem');
  const ad = login(env, 'admin1'), kr = login(env, 'kerani1');
  test('Sediakan Sistem: hanya blok pelajar diproses; baris jumlah tidak diberi formula', () => {
    assert.strictEqual(sed.tab.F5.baris, 2); assert.strictEqual(sed.tab.F1.baris, 1);
    const f = env.ss.getSheetByName('F5').f;
    [5, 6, 7, 8, 9].forEach(r => assert.ok(!(f[r - 1] || []).some(Boolean), 'baris ' + r + ' tiada formula'));
    assert.strictEqual(lajurA('F5')[5], 'JUMLAH PELAJAR F5 = 2');
  });
  test('Senarai pelajar & log masuk tidak memasukkan baris jumlah/petunjuk', () => {
    const l = J(env.call('getAllStudents', ad, 'F5'));
    assert.deepStrictEqual(l.map(s => s.maklumatDiri.noMaktab), ['M0501', 'M0502']);
    assert.ok(!J(env.call('getAllStudents', ad, '')).some(s => /JUMLAH|TUNGGAKAN|BERHENTI/.test(s.maklumatDiri.nama)));
  });
  test('Pelajar baharu ditambah terus selepas blok; baris jumlah ditolak ke bawah dengan jarak kekal', () => {
    for (let i = 1; i <= 3; i++) assert.ok(env.call('importPelajar', ad, [{ nama: 'Baru ' + i, noKp: '20010101010' + i, noMaktab: 'AK27000' + i, tingkatan: 1, kadar: 80, kelas: '1 A', guru: 'x' }]).success);
    const a = lajurA('F1');
    assert.deepStrictEqual(a.slice(1, 5), ['FARID BIN HAMID', 'BARU 1', 'BARU 2', 'BARU 3']);
    assert.strictEqual(a[4 + 3], 'JUMLAH PELAJAR F1 = 2', 'jarak 3 baris kosong kekal');
    near(cell(env, 'F1', 'AK270003', Z), 880);
    assert.strictEqual(J(env.call('getAllStudents', ad, 'F1')).length, 4);
  });
  test('Naik tingkatan: baris jumlah/petunjuk kekal; blok pelajar sahaja ditulis semula', () => {
    const r = env.call('jalankanNaikTingkatan', ad, 'NAIK 2027'); assert.ok(r.success, r.message);
    assert.strictEqual(J(env.call('getAllStudents', ad, 'F2')).length, 4, 'F1 (4) -> F2');
    assert.ok(lajurA('F1').includes('JUMLAH PELAJAR F1 = 2') && lajurA('F1').slice(1).every(x => !/BARU|FARID/.test(x)), 'F1 kosong tetapi petunjuk kekal');
    assert.ok(lajurA('F5').includes('TUNGGAKAN'));
    assert.deepStrictEqual(J(env.call('getAllStudents', ad, 'F5')).map(s => s.maklumatDiri.noMaktab).sort(), ['M0401', 'M0402']);
    assert.strictEqual(J(env.call('getAllStudents', ad, 'TAMAT')).length, 2, 'arkib: 2 pelajar sahaja');
  });
}

console.log('\n[Penapis (filter) menyembunyikan pelajar — seperti Sheet ujian sebenar]');
{
  const { penapisNama } = require('./gas-mock');
  const env = build();
  const semua = tab => env.ss.getSheetByName(tab).getDataRange().getValues().slice(1).map(r => String(r[0])).filter(Boolean);
  const pen = {}; ['F1', 'F2', 'F3', 'F4', 'F5'].forEach(t => { pen[t] = penapisNama(env.ss.getSheetByName(t), semua(t)); });
  test('Tiruan: tanpa pembaikan, tulisan ke baris tersembunyi memang hilang', () => {
    env.ss.getSheetByName('F4').getRange(2, X).setFormula('=5'); assert.notStrictEqual(env.ss.getSheetByName('F4').f[1][X - 1], '=5');
  });
  env.call('sediakanSistem');
  const ad = login(env, 'admin1'), kr = login(env, 'kerani1');
  test('Sediakan Sistem: formula bayaran (X) dipasang walaupun penapis aktif; kriteria penapis dipulihkan', () => {
    assert.ok(/SUMIFS/.test(env.ss.getSheetByName('F4').f[find(env, 'F4', 'M0401') - 1][X - 1]));
    assert.ok(/SUMIFS/.test(env.ss.getSheetByName('F1').f[find(env, 'F1', 'M0101') - 1][X - 1]));
    assert.deepStrictEqual(J(pen.F4.getColumnFilterCriteria(1).getHiddenValues()), J(semua('F4')));
  });
  test('Bayaran semasa mengurangkan baki; tunggakan lama ditulis; tukar kadar ditulis — semua dengan penapis aktif', () => {
    near(cell(env, 'F4', 'M0401', Z), 880);
    assert.ok(env.call('rekodBayaran', kr, 'F4', 'M0401', 'CARUMAN', '', 200, '', false, '', 'R1').success);
    near(cell(env, 'F4', 'M0401', Z), 680);
    assert.ok(env.call('rekodBayaran', kr, 'F5', 'M0502', 'CARUMAN', '', 50, '', false, '', 'R2').success);
    near(cell(env, 'F5', 'M0502', TCR[2]), 70, 'tunggakan lama 120 - 50');
    assert.ok(env.call('tetapkanKadar', kr, 'F1', 'M0101', 100).success); near(cell(env, 'F1', 'M0101', K), 100);
    assert.ok(pen.F5.getColumnFilterCriteria(1), 'penapis F5 kekal');
  });
  test('Naik tingkatan dengan penapis aktif: data dipindah, tiada yang hilang', () => {
    const r = env.call('jalankanNaikTingkatan', ad, 'NAIK 2027'); assert.ok(r.success, r.message);
    assert.ok(find(env, 'F5', 'M0401') > 0 && find(env, 'F2', 'M0101') > 0);
    near(cell(env, 'F5', 'M0401', TCR[3]), 680, 'baki 2026 selepas bayaran 200');
  });
}

console.log('\n[PDF & akses ibu bapa]');
{
  const env = build(); env.call('sediakanSistem');
  const ad = login(env, 'admin1');
  const p = env.call('loginParent', 'F5', 'M0502', '100000000002');
  test('Ibu bapa: ID = No. Maktab, kata laluan = No. KP (sempang diabaikan); salah/kosong/tab tidak sah ditolak', () => {
    assert.ok(p.success && p.token); assert.strictEqual(p.student.maklumatDiri.noMaktab, 'M0502');
    assert.ok(env.call('loginParent', 'F5', 'm0501', '100000-00-0001').success, 'huruf kecil & sempang');
    const salah = env.call('loginParent', 'F5', 'M0501', '100000000002'); assert.ok(!salah.success && /tidak sepadan/.test(salah.message));
    const tiada = env.call('loginParent', 'F5', 'M9999', '100000000001'); assert.strictEqual(tiada.message, salah.message, 'mesej sama: tidak dedahkan No. Maktab wujud');
    assert.ok(!env.call('loginParent', 'F5', 'M0502', '').success, 'KP kosong'); assert.ok(!env.call('loginParent', 'F5', '100000000002', '100000000002').success, 'No. KP sebagai ID tidak lagi diterima');
    assert.ok(!env.call('loginParent', 'F9', 'M0502', '100000000002').success);
  });
  test('Ibu bapa: 5 kali KP salah -> No. Maktab itu dikunci walaupun KP betul; No. Maktab lain tidak terjejas', () => {
    for (let i = 0; i < 5; i++) env.call('loginParent', 'F4', 'M0401', '999999999999');
    const r = env.call('loginParent', 'F4', 'M0401', '100000000003'); assert.ok(!r.success && /Terlalu banyak/.test(r.message));
    assert.ok(env.call('loginParent', 'F4', 'M0402', '100000000004').success);
    env.cache.delete('pfail_M0401'); assert.ok(env.call('loginParent', 'F4', 'M0401', '100000000003').success, 'selepas tempoh kunci');
  });
  test('Ibu bapa: pelajar tanpa No. KP diberi mesej hubungi pejabat; disenarai dalam Semakan', () => {
    env.ss.getSheetByName('F4').getRange(3, 3).setValue('');
    const r = env.call('loginParent', 'F4', 'M0402', ''); assert.ok(!r.success);
    const r2 = env.call('loginParent', 'F4', 'M0402', '100000000004'); assert.ok(!r2.success && /hubungi pejabat/.test(r2.message));
    const l = env.call('sediakanSistem'); assert.strictEqual(l.idTidakLengkap, 1);
    assert.ok(env.ss.getSheetByName('Semakan').getDataRange().getValues().some(x => x[1] === 'M0402' && /No\. KP kosong/.test(x[5])));
    env.ss.getSheetByName('F4').getRange(3, 3).setValue('100000000004');
  });
  test('Ibu bapa: No. KP disimpan sebagai nombor (sifar hadapan hilang, cth. lahir 2009) masih boleh log masuk', () => {
    env.ss.getSheetByName('F4').getRange(3, 3).setValue(90101080123);
    assert.ok(env.call('loginParent', 'F4', 'M0402', '090101-08-0123').success);
    assert.strictEqual(env.call('sediakanSistem').idTidakLengkap, 0);
    env.ss.getSheetByName('F4').getRange(3, 3).setValue('100000000004');
  });
  test('Ibu bapa tidak boleh memanggil fungsi admin', () => {
    assert.throws(() => env.call('getAllStudents', p.token, ''), /Sesi tamat/);
    assert.throws(() => env.call('rekodBayaran', p.token, 'F5', 'M0502', 'CARUMAN_SEMASA', '', 5, '', true), /Sesi tamat/);
  });
  test('Surat ibu bapa: HANYA anak sendiri (cubaan minta pelajar lain diabaikan)', () => {
    const r = env.call('generateStatementPDF', p.token, 'F5', 'M0501');
    assert.ok(r.success); assert.ok(/M0502/.test(r.filename) && !/M0501/.test(r.filename));
    assert.ok(env.state.lastHtml.includes('BAKAR BIN ALI') && !env.state.lastHtml.includes('ALI BIN ABU'));
    assert.ok(!env.call('generateStatementPDF', 'palsu', 'F5', 'M0501').success);
  });
  test('Cetak berkelompok: satu helaian setiap pelajar; HTML pelajar di-escape; item tidak sah dilangkau', () => {
    env.ss.getSheetByName('F5').getRange(2, 1).setValue('<script>alert(1)</script> X');
    const items = [{ tab: 'F5', noMaktab: 'M0501' }, { tab: 'F5', noMaktab: 'M0502' }, { tab: 'F4', noMaktab: 'M0401' }, { tab: 'F4', noMaktab: 'TIADA' }, { tab: 'ZZ', noMaktab: 'M1' }];
    const r = env.call('generateBulkNoticePDF', ad, items, 'F5 Ujian/../x');
    assert.ok(r.success); assert.strictEqual(r.count, 3); assert.strictEqual(r.skipped.length, 2);
    assert.strictEqual((env.state.lastHtml.match(/class="surat/g) || []).length, 3); assert.strictEqual((env.state.lastHtml.match(/surat akhir/g) || []).length, 1);
    assert.ok(!env.state.lastHtml.includes('<script>alert') && env.state.lastHtml.includes('&lt;script&gt;'));
    assert.ok(/^Notis_Tunggakan_[A-Za-z0-9_-]+\.pdf$/.test(r.filename));
    assert.ok(!env.call('generateBulkNoticePDF', ad, new Array(41).fill(items[0]), 'x').success, 'had 40');
    assert.throws(() => env.call('generateBulkNoticePDF', p.token, items, 'x'), /Sesi tamat/, 'token ibu bapa tidak boleh cetak pukal');
  });
}

console.log('\n[Kad rekod bayaran]');
{
  const env = build(); env.call('sediakanSistem');
  const ad = login(env, 'admin1'), kr = login(env, 'kerani1');
  const pay = (m, tab, jenis, slot, amt, tgl, resit) => { const r = env.call('rekodBayaran', kr, tab, m, jenis, slot, amt, '', true, tgl, resit); assert.ok(r.success, r.message); };
  pay('M0502', 'F5', 'CARUMAN_SEMASA', '', 80, '2026-02-03', 'R1');
  pay('M0502', 'F5', 'CARUMAN_SEMASA', '', 200, '2026-03-10', 'R2');
  pay('M0401', 'F4', 'TGR_YURAN', 3, 20, '2026-05-05', 'R9');
  const kad = (m, tab, a, b) => J(env.call('getKadRekod', ad, [{ tab, noMaktab: m }], a, b).kad[0]);

  test('Tarikh bayaran & no. resit direkod dalam Lejar; tarikh masa hadapan / tidak sah ditolak', () => {
    const l = env.call('getLejar', ad, { noMaktab: 'M0502' }).find(x => x.jumlah === 200);
    assert.strictEqual(l.tarikhBayaran, '10/03/2026'); assert.strictEqual(l.noResit, 'R2');
    assert.ok(!env.call('rekodBayaran', kr, 'F5', 'M0502', 'CARUMAN_SEMASA', '', 5, '', true, '2999-01-01', '').success);
    assert.ok(!env.call('rekodBayaran', kr, 'F5', 'M0502', 'CARUMAN_SEMASA', '', 5, '', true, 'bukan-tarikh', '').success);
  });
  test('Maklumat kad: nama, KP berformat, no. maktab/akaun, homeroom, tanda "Wang Caruman"', () => {
    const k = kad('M0502', 'F5', 2025, 2026);
    assert.strictEqual(k.nama, 'BAKAR BIN ALI'); assert.strictEqual(k.noKp, '100000-00-0002'); assert.strictEqual(k.noMaktab, 'M0502');
    assert.strictEqual(k.guru, 'CIKGU F5'); assert.strictEqual(k.tanda['WANG CARUMAN'], true);
  });
  test('Bayaran diperuntukkan ikut bulan (tertua dahulu): 80 + 200 = Jan–Mac penuh, April separuh', () => {
    const t = kad('M0502', 'F5', 2025, 2026).jadual[1], r = t.rows;
    assert.strictEqual(t.tahun, 2026); assert.strictEqual(t.kadar, 80);
    assert.deepStrictEqual([r[0].jumlah, r[0].tarikh, r[0].resit, r[0].tunggakan], [80, '03/02/2026', 'R1', 0]);
    assert.deepStrictEqual([r[1].jumlah, r[1].tarikh, r[1].resit, r[1].tunggakan], [80, '10/03/2026', 'R2', 0]);
    assert.deepStrictEqual([r[3].jumlah, r[3].tunggakan], [40, 40]);
    assert.deepStrictEqual([r[4].jumlah, r[4].tunggakan], ['', 80]);
    assert.strictEqual(r[10].tunggakan, 80); assert.strictEqual(r[11].luar, true, 'Disember di luar 11 bulan');
    assert.strictEqual(r.reduce((s, x) => s + (x.tunggakan || 0), 0), 600, 'jumlah tunggakan jadual = 880 - 280');
    assert.strictEqual(t.tunggakanTahun, 600);
  });
  test('Bayaran sebelum sistem (baki awal) diperuntukkan dahulu tanpa tarikh/resit; lebihan dikesan', () => {
    const r = kad('M0501', 'F5', 0, 2026).jadual[1];
    assert.strictEqual(r.asasLama, 660); assert.deepStrictEqual([r.rows[0].jumlah, r.rows[0].tarikh, r.rows[0].resit, r.rows[0].tunggakan], [60, '', '', 0]);
    assert.ok(r.rows.slice(0, 11).every(x => x.tunggakan === 0)); assert.strictEqual(r.lebihan, 0);
    assert.ok(env.call('rekodBayaran', kr, 'F5', 'M0501', 'CARUMAN_SEMASA', '', 100, '', true, '2026-06-01', 'R5').success);
    assert.strictEqual(kad('M0501', 'F5', 0, 2026).jadual[1].lebihan, 100);
  });
  test('Yuran pendaftaran: jumlah dibayar, tarikh, resit & baki', () => {
    const y = kad('M0401', 'F4', 0, 2026).jadual[1].yuran;
    assert.deepStrictEqual([y.jumlah, y.tarikh, y.resit, y.tunggakan], [20, '05/05/2026', 'R9', 40]);
  });
  test('Tahun tanpa data bulanan: jadual kosong untuk tulis tangan; tahun 0 = jadual kosong sepenuhnya', () => {
    const k = kad('M0502', 'F5', 2024, 0);
    assert.strictEqual(k.jadual[0].tahun, 2024); assert.ok(k.jadual[0].rows.every(r => r.jumlah === '' && r.tunggakan === ''));
    assert.strictEqual(k.jadual[1].tahun, ''); assert.strictEqual(k.jadual[1].tiadaData, true); assert.strictEqual(k.jadual[1].rows.length, 12);
    assert.strictEqual(k.jadual[0].tunggakanTahun, 120, 'tunggakan 2024 ditunjukkan sebagai jumlah');
  });
  test('Kerani boleh cetak; ibu bapa tidak; had 40; pelajar tidak sah dilangkau', () => {
    assert.ok(env.call('getKadRekod', kr, [{ tab: 'F5', noMaktab: 'M0501' }, { tab: 'F5', noMaktab: 'TIADA' }], 2026, 0).skipped.length === 1);
    const p = env.call('loginParent', 'F5', 'M0502', '100000000002');
    assert.throws(() => env.call('getKadRekod', p.token, [{ tab: 'F5', noMaktab: 'M0502' }], 2026, 0), /Sesi tamat/);
    assert.ok(!env.call('getKadRekod', kr, new Array(41).fill({ tab: 'F5', noMaktab: 'M0501' }), 2026, 0).success);
  });
  test('Alamat & telefon (tab Tambahan pilihan): disimpan bersama pelajar dan keluar pada kad', () => {
    const r = env.call('importPelajar', ad, [{ nama: 'Siti Baru', noKp: '200101010102', noMaktab: 'AK270002', tingkatan: 1, kadar: 80, alamat: 'NO 1 JALAN A, KUALA KANGSAR', telefon: '0191234567', kelas: '1 A', guru: 'x' }]);
    assert.ok(r.success, r.message);
    const k = kad('AK270002', 'F1', 2026, 0); assert.strictEqual(k.alamat, 'NO 1 JALAN A, KUALA KANGSAR'); assert.strictEqual(k.telefon, '0191234567');
    assert.ok(env.call('kemasKiniPelajar', ad, 'F1', 'AK270002', { telefon: '0107654321' }).success);
    assert.strictEqual(kad('AK270002', 'F1', 2026, 0).telefon, '0107654321');
    assert.strictEqual(J(env.call('getAllStudents', ad, 'F1')).find(s => s.maklumatDiri.noMaktab === 'AK270002').maklumatDiri.alamat, 'NO 1 JALAN A, KUALA KANGSAR');
    assert.ok(env.call('getTemplateCsv', ad).includes('ALAMAT TETAP'));
  });
  test('KAD TAHUN 2026 SAMA sebelum & selepas naik tingkatan (gambar tahunan + lejar)', () => {
    const rujukan = { M0502: kad('M0502', 'F5', 2026, 0).jadual[0], M0501: kad('M0501', 'F5', 2026, 0).jadual[0], M0401: kad('M0401', 'F4', 2026, 0).jadual[0], M0301: kad('M0301', 'F3', 2026, 0).jadual[0] };
    assert.ok(env.call('jalankanNaikTingkatan', ad, 'NAIK 2027').success);
    assert.ok(env.call('tetapkanKadar', kr, 'F5', 'M0401', 100).success);
    assert.ok(env.ss.getSheetByName('Rekod Tahunan').getLastRow() > 5);
    const tab = { M0502: 'F5 2026', M0501: 'F5 2026', M0401: 'F5', M0301: 'F4' };
    Object.keys(rujukan).forEach(m => assert.deepStrictEqual(kad(m, tab[m], 2026, 0).jadual[0], rujukan[m], 'kad ' + m));
    assert.strictEqual(kad('M0401', 'F5', 2027, 2026).jadual[0].kadar, 100, 'tahun baharu guna kadar baharu');
  });
  test('Bayaran tunggakan 2026 selepas tamat/naik mengurangkan tunggakan bulan pada kad 2026 (kronologi)', () => {
    const sebelum = kad('M0502', 'F5 2026', 2026, 0).jadual[0].rows;
    assert.deepStrictEqual([sebelum[3].jumlah, sebelum[3].tunggakan, sebelum[4].jumlah], [40, 40, '']);
    const hari = new Date(), iso = hari.getFullYear() + '-' + String(hari.getMonth() + 1).padStart(2, '0') + '-' + String(hari.getDate()).padStart(2, '0');
    const r = env.call('rekodBayaran', kr, 'F5 2026', 'M0502', 'TGR_CARUMAN', 4, 80, '', false, iso, 'R7'); assert.ok(r.success, r.message);
    const sel = kad('M0502', 'F5 2026', 2026, 0).jadual[0].rows;
    assert.deepStrictEqual([sel[3].jumlah, sel[3].tunggakan, sel[3].resit], [80, 0, 'R2, R7']); assert.strictEqual(sel[3].tarikh, String(hari.getDate()).padStart(2, '0') + '/' + String(hari.getMonth() + 1).padStart(2, '0') + '/' + hari.getFullYear());
    assert.deepStrictEqual([sel[4].jumlah, sel[4].tunggakan], [40, 40]);
  });
}

console.log('\n[Muat naik transaksi (fail eksport bayaran)]');
{
  const env = build(); env.call('sediakanSistem');
  const ad = login(env, 'admin1'), kr = login(env, 'kerani1');
  const kad = (m, tab, a, b) => J(env.call('getKadRekod', ad, [{ tab, noMaktab: m }], a, b).kad[0]);
  const fail2026 = [
    { ref: 'T1', masa: '5/01/2026 9:00:00 PG', kod: 178, jenis: 'Wang Caruman', ic: 100000000005, ting: '3', nilai: 100, nominal: 100, nama: 'DAUD BIN OMAR' },
    { ref: 'T2', masa: '5/02/2026 3:00:00 PTG', kod: 178, jenis: 'Wang Caruman', ic: 100000000005, ting: '2', nilai: 100, nominal: 100, nama: 'DAUD BIN OMAR' },
    { ref: 'T1', masa: '5/01/2026 9:00:00 PG', kod: 178, jenis: 'Wang Caruman', ic: 100000000005, ting: '3', nilai: 100, nama: 'DAUD BIN OMAR' },
    { ref: 'T3', masa: '10/03/2026 10:00:00 PG', kod: 178, jenis: 'Wang Caruman', ic: 100000009999, ting: '3', nilai: 50, nama: 'DAUD BIN OMA' },
    { ref: 'T4', masa: '10/03/2026 10:00:00 PG', kod: 178, jenis: 'Wang Caruman', ic: 999999999999, ting: '3', nilai: 70, nama: 'ZULKIFLI BIN ZZZ' },
    { ref: 'T5', masa: '10/03/2026 10:00:00 PG', kod: 178, jenis: 'Yuran Asrama', ic: 100000000005, ting: '3', nilai: 70, nama: 'DAUD BIN OMAR' },
    { ref: 'T6', masa: '1/01/2030 10:00:00 PG', kod: 178, jenis: 'Wang Caruman', ic: 100000000005, ting: '3', nilai: 70, nama: 'DAUD BIN OMAR' },
    { ref: 'T7', masa: '1/04/2026 10:00:00 PG', kod: 999, jenis: 'Wang Caruman', ic: 100000000005, ting: '3', nilai: 70, nama: 'DAUD BIN OMAR' }
  ];
  test('Masa transaksi: PG/PTG ditukar betul (12 PG = tengah malam, 12 PTG = tengah hari)', () => {
    const p = v => env.call('parseMasaTransaksi_', v);
    assert.strictEqual(p('12/03/2026 12:05:00 PG').getHours(), 0); assert.strictEqual(p('1/01/2026 12:30:00 PTG').getHours(), 12);
    assert.strictEqual(p('1/01/2026 3:30:00 PTG').getHours(), 15); assert.strictEqual(p('31/02/2026 1:00:00 PG'), null); assert.strictEqual(p('abc'), null);
  });
  test('Pratonton: padan IC (semua tab), amaran tingkatan lain, pendua dalam fail, pilih ikut nama, tolak; TIADA apa ditulis', () => {
    const r = env.call('semakMuatNaik', kr, 'SEJARAH', fail2026); assert.ok(r.success, r.message);
    const st = r.baris.map(x => x.status);
    assert.deepStrictEqual(J(st), ['PADAN', 'PADAN', 'PENDUA', 'PILIH', 'TOLAK', 'TOLAK', 'TOLAK', 'TOLAK']);
    assert.ok(/Tingkatan 2/.test(r.baris[1].amaran)); assert.strictEqual(r.baris[3].calon[0].kunci, 'F3|M0301');
    assert.ok(/Kod Pusat/.test(r.baris[7].sebab) && /Wang Caruman/.test(r.baris[5].sebab) && /masa hadapan/.test(r.baris[6].sebab));
    assert.strictEqual(env.ss.getSheetByName('Sejarah Bayaran'), null); assert.strictEqual(env.ss.getSheetByName('Muat Naik'), null);
  });
  test('Simpan SEJARAH: baris + pilihan staf disimpan; baki & lajur X TIDAK berubah', () => {
    const r = env.call('simpanMuatNaik', kr, 'SEJARAH', fail2026, { 3: 'F3|M0301', 4: 'F3|PALSU' }, 'BAYARAN WC-T3.xlsx'); assert.ok(r.success, r.message);
    assert.strictEqual(r.dimasukkan, 3); near(r.jumlah, 250); assert.strictEqual(r.ditolak, 4);
    near(cell(env, 'F3', 'M0301', X), 1000); assert.strictEqual(env.ss.getSheetByName('Sejarah Bayaran').getLastRow(), 4);
    assert.ok(env.ss.getSheetByName('Audit').getDataRange().getValues().some(a => a[2] === 'MUAT_NAIK'));
  });
  test('Kad 2026: transaksi sejarah dipapar ikut tarikh & no. rujukan; selebihnya tanpa tarikh', () => {
    const t = kad('M0301', 'F3', 2026, 0).jadual[0];
    assert.deepStrictEqual([t.rows[0].tarikh, t.rows[0].resit, t.rows[0].jumlah], ['05/01/2026', 'T1', 100]);
    assert.deepStrictEqual([t.rows[1].tarikh, t.rows[1].resit], ['05/02/2026', 'T2']);
    assert.deepStrictEqual([t.rows[2].resit, t.rows[2].jumlah], ['T3', 100]);
    near(t.asasLama, 750); near(t.sejarah, 250); near(t.rows[10].tunggakan, 100);
  });
  test('Muat naik semula fail yang sama: semua dilangkau (pendua)', () => {
    const r = env.call('simpanMuatNaik', kr, 'SEJARAH', fail2026, { 3: 'F3|M0301' }, 'ulang'); assert.ok(r.success);
    assert.strictEqual(r.dimasukkan, 0); assert.strictEqual(env.ss.getSheetByName('Sejarah Bayaran').getLastRow(), 4);
  });
  test('Batal muat naik: Admin sahaja, sebab wajib; kad kembali tanpa tarikh; boleh dimuat naik semula', () => {
    const id = J(env.call('senaraiMuatNaik', kr))[0].id;
    assert.throws(() => env.call('batalMuatNaik', kr, id, 'x'), /kebenaran/);
    assert.ok(!env.call('batalMuatNaik', ad, id, '').success);
    assert.ok(env.call('batalMuatNaik', ad, id, 'fail salah').success);
    assert.ok(!env.call('batalMuatNaik', ad, id, 'lagi').success);
    const t = kad('M0301', 'F3', 2026, 0).jadual[0]; assert.strictEqual(t.rows[0].tarikh, ''); near(t.asasLama, 1000);
    assert.strictEqual(env.call('simpanMuatNaik', kr, 'SEJARAH', fail2026, {}, 'semula').dimasukkan, 2);
  });
  test('Mod LEJAR: tunggakan lama dahulu, X & baki dikira; tahun lain ditolak; no. rujukan = no. resit', () => {
    const rows = [{ ref: 'L1', masa: '20/11/2026 10:00:00 PG', ic: '100000000002', nilai: 200, nama: 'BAKAR BIN ALI', ting: 5 },
                  { ref: 'L2', masa: '20/11/2025 10:00:00 PG', ic: '100000000002', nilai: 50, nama: 'BAKAR BIN ALI', ting: 5 }];
    const r = env.call('simpanMuatNaik', kr, 'LEJAR', rows, {}, 'BAYARAN WC-T5.xlsx'); assert.ok(r.success, r.message);
    assert.strictEqual(r.dimasukkan, 1); assert.ok(/bukan tahun semasa/.test(r.baris.find(x => x.ref === 'L2').sebab));
    near(cell(env, 'F5', 'M0502', TCR[2]), 0); near(cell(env, 'F5', 'M0502', X), 80); near(cell(env, 'F5', 'M0502', Z), 800);
    const l = J(env.call('getLejar', kr, { noMaktab: 'M0502' })); assert.strictEqual(l.length, 1); assert.deepStrictEqual([l[0].noResit, l[0].tunggakanLama, l[0].semasa], ['L1', 120, 80]);
    assert.strictEqual(env.call('semakMuatNaik', kr, 'SEJARAH', rows).baris[0].status, 'PENDUA', 'pendua merentas Lejar & Sejarah');
  });
  test('Batal muat naik LEJAR: tunggakan lama dipulihkan, X kembali', () => {
    const id = J(env.call('senaraiMuatNaik', ad)).find(m => m.mod === 'LEJAR').id;
    assert.ok(env.call('batalMuatNaik', ad, id, 'ujian').success);
    near(cell(env, 'F5', 'M0502', TCR[2]), 120); near(cell(env, 'F5', 'M0502', X), 0);
  });
}

console.log('\n' + pass + ' lulus, ' + failN + ' gagal\n');
process.exit(failN ? 1 : 0);
