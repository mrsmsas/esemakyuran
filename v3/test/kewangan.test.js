const assert = require('assert');
const { bina } = require('./gas-mock');

let lulus = 0, gagal = 0;
function test(nama, fn) { try { fn(); lulus++; console.log('  ✓ ' + nama); } catch (e) { gagal++; console.log('  ✗ ' + nama + '\n      ' + (e.message || e).split('\n')[0]); } }
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 0.0001, (m || '') + ' dijangka ' + b + ' dapat ' + a);

// Baris F1–F5 rekaan: Q=17, Y=25, Z=26
const baris = (q, y, z) => { const r = new Array(26).fill(''); r[16] = q; r[24] = y; r[25] = z; return r; };
const ASAS = new Date(2026, 11, 14, 23, 59, 59, 999);
const b = (tarikh, jenis, rm) => ({ tarikh, jenis, sen: Math.round(rm * 100) });
const D = (d, m, y = 2026) => new Date(y, m - 1, d, 14, 0, 0);
const env = bina({ akses: 'ON' });
const kira = (row, byr) => JSON.parse(JSON.stringify(env.callRaw('kiraStatus_', row, byr.map(x => Object.assign({}, x, { tarikh: x.tarikh })), ASAS)));

console.log('\n[Kod bayaran -> jenis]');
for (const [kod, dijangka] of [
  ['Wang Caruman', 'CARUMAN'], ['  wang   caruman ', 'CARUMAN'], ['Tunggakan Pendaftaran', 'YURAN'],
  ['Pendaftaran (Baru) Tingkatan 1 (2026)', 'YURAN'], ['Pendaftaran (Baru) Tingkatan 4 (2026)', 'YURAN'],
  ['Pendaftaran Tingkatan 2 (2026)', 'YURAN'], ['Pendaftaran Tingkatan 3 (2026)', 'YURAN'], ['Pendaftaran Tingkatan 4 (2026)', 'YURAN'], ['Pendaftaran Tingkatan 5 (2026)', 'YURAN'],
  ['Pendaftaran Tingkatan 2 (2027)', 'YURAN'],       // tahun berikutnya: corak sama
  ['Yuran Koperasi', null], ['Pendaftaran Tingkatan 9 (2026)', null], ['', null]
]) test('"' + kod + '" -> ' + dijangka, () => assert.strictEqual(env.callRaw('jenisDariKod_', kod) || null, dijangka));

console.log('\n[Pengiraan: Y tolak bayaran selepas tarikh asas]');
test('Tiada bayaran: tunggakan = Y dan Q', () => { const s = kira(baris(50, 800, 123), []); near(s.tunggakanCaruman, 800); near(s.tunggakanYuran, 50); near(s.jumlahTunggakan, 850); });
test('Bayaran selepas 14 Dis ditolak daripada Y (bayaran contoh RM800 pada 15 Dis)', () => { const s = kira(baris(0, 800, 800), [b(D(15, 12), 'CARUMAN', 800)]); near(s.tunggakanCaruman, 0); near(s.lebihanCaruman, 0); });
test('Bayaran separa', () => near(kira(baris(0, 800, 0), [b(D(15, 12), 'CARUMAN', 300)]).tunggakanCaruman, 500));
test('Bayaran pada 14 Dis (hari asas) dan sebelumnya DIABAIKAN (sudah dalam Y)', () => {
  const s = kira(baris(0, 800, 0), [b(D(14, 12), 'CARUMAN', 800), b(D(1, 12), 'CARUMAN', 100)]);
  near(s.tunggakanCaruman, 800); assert.strictEqual(s.bilDiabaikan, 2); assert.strictEqual(s.bilBayaranSelepasAsas, 0);
});
test('Bayaran pada 15 Dis 00:00 dikira (selepas hari asas)', () => near(kira(baris(0, 100, 0), [b(new Date(2026, 11, 15, 0, 0, 0), 'CARUMAN', 40)]).tunggakanCaruman, 60));
test('Beberapa bayaran dijumlahkan', () => near(kira(baris(0, 1000, 0), [b(D(15, 12), 'CARUMAN', 100), b(D(20, 12), 'CARUMAN', 250), b(D(5, 1, 2027), 'CARUMAN', 50)]).tunggakanCaruman, 600));
test('Bayaran melebihi Y: tunggakan 0 dan lebihan direkod', () => { const s = kira(baris(0, 200, 0), [b(D(16, 12), 'CARUMAN', 320)]); near(s.tunggakanCaruman, 0); near(s.lebihanCaruman, 120); });
test('Tarikh tidak sah atau tiada: diabaikan (tidak ditolak senyap)', () => { const s = kira(baris(0, 500, 0), [{ tarikh: null, jenis: 'CARUMAN', sen: 10000 }]); near(s.tunggakanCaruman, 500); assert.strictEqual(s.bilDiabaikan, 1); });

console.log('\n[Kolum Z: diabaikan kecuali negatif]');
test('Z positif diabaikan (tidak menambah tunggakan)', () => { const s = kira(baris(0, 300, 9999), []); near(s.tunggakanCaruman, 300); near(s.lebihanCaruman, 0); });
test('Z negatif = lebihan bayaran', () => near(kira(baris(0, 0, -80), []).lebihanCaruman, 80));
test('Z negatif + bayaran baharu melebihi Y: lebihan bertambah', () => near(kira(baris(0, 50, -80), [b(D(16, 12), 'CARUMAN', 100)]).lebihanCaruman, 130));
test('Y negatif dianggap lebihan, tunggakan tidak negatif', () => { const s = kira(baris(0, -40, 0), []); near(s.tunggakanCaruman, 0); near(s.lebihanCaruman, 40); });

console.log('\n[Yuran pendaftaran (kolum Q) berasingan]');
test('Bayaran yuran menolak Q, bukan Y', () => { const s = kira(baris(100, 500, 0), [b(D(16, 12), 'YURAN', 60)]); near(s.tunggakanYuran, 40); near(s.tunggakanCaruman, 500); near(s.jumlahTunggakan, 540); });
test('Bayaran caruman tidak menolak Q', () => { const s = kira(baris(100, 500, 0), [b(D(16, 12), 'CARUMAN', 500)]); near(s.tunggakanYuran, 100); near(s.tunggakanCaruman, 0); });
test('Bayaran yuran melebihi Q: lebihan yuran berasingan, tidak menjadi lebihan caruman', () => { const s = kira(baris(30, 0, 0), [b(D(16, 12), 'YURAN', 50)]); near(s.tunggakanYuran, 0); near(s.lebihanYuran, 20); near(s.lebihanCaruman, 0); });
test('Jenis tidak dikenali tidak mengubah apa-apa', () => near(kira(baris(10, 10, 0), [b(D(16, 12), 'LAIN', 999)]).jumlahTunggakan, 20));

console.log('\n[Ketepatan wang (sen)]');
test('0.1 + 0.2 tidak menghasilkan ralat titik terapung', () => { const s = kira(baris(0, 0.3, 0), [b(D(16, 12), 'CARUMAN', 0.1), b(D(17, 12), 'CARUMAN', 0.2)]); assert.strictEqual(s.tunggakanCaruman, 0); assert.strictEqual(s.lebihanCaruman, 0); });
test('Jumlah dengan sen dikekalkan', () => assert.strictEqual(kira(baris(0, 100.55, 0), [b(D(16, 12), 'CARUMAN', 40.2)]).tunggakanCaruman, 60.35));

console.log('\n[statusSaya: ibu bapa nampak anak sendiri sahaja]');
{
  const e = bina({ akses: 'ON' }), f1 = e.ss.getSheetByName('F1');
  f1.v[1][16] = 20; f1.v[1][24] = 900; f1.v[1][25] = 10;   // ALI: Q=20, Y=900
  f1.v[2][24] = 123;                                          // SITI: Y=123
  const byr = e.ss.insertSheet('Bayaran'); byr.appendRow(['ID','Rujukan','Tarikh Bayaran','Tarikh Rekod','No. KP','No. Maktab','Tab','Nama','Jenis','Jumlah (RM)','Sumber','Oleh','Status','Kumpulan','Catatan']);
  const tambah = (maktab, tarikh, jenis, jumlah, status) => byr.appendRow(['i', 'r' + Math.random(), tarikh, '', '', maktab, 'F1', '', jenis, jumlah, 'MUAT_NAIK', 'k', status || 'AKTIF', '', '']);
  tambah('M0101', new Date(2026, 11, 15, 14, 55), 'CARUMAN', 800);
  tambah('M0101', new Date(2026, 11, 10, 9, 0), 'CARUMAN', 500);         // sebelum asas: diabaikan
  tambah('M0101', new Date(2026, 11, 16, 9, 0), 'CARUMAN', 999, 'BATAL'); // batal: diabaikan
  tambah('M0101', new Date(2026, 11, 17, 9, 0), 'YURAN', 5);
  tambah('M0102', new Date(2026, 11, 15, 9, 0), 'CARUMAN', 23);
  const tok = e.call('loginIbuBapa', 'F1', 'M0101', '100101010101').token;
  test('Status betul: Y 900 - 800 = 100; Q 20 - 5 = 15; bayaran batal & sebelum asas diabaikan', () => {
    const r = e.call('statusSaya', tok);
    assert.strictEqual(r.success, true); assert.strictEqual(r.pelajar.noMaktab, 'M0101');
    near(r.status.tunggakanCaruman, 100); near(r.status.tunggakanYuran, 15); near(r.status.jumlahTunggakan, 115);
    assert.strictEqual(r.bayaran.length, 2); assert.strictEqual(r.tarikhAsas, '14/12/2026');
  });
  test('Respons tidak mengandungi pelajar lain atau No. KP', () => {
    const j = JSON.stringify(e.call('statusSaya', tok)); assert.ok(j.indexOf('M0102') < 0 && j.indexOf('SITI') < 0 && j.indexOf('100101010101') < 0);
  });
  test('Token palsu, token staf dan token kosong ditolak', () => {
    assert.strictEqual(e.call('statusSaya', 'palsu').success, false); assert.strictEqual(e.call('statusSaya', '').success, false);
    const st = e.call('loginStaf', 'admin1', 'kataLamaTeksBiasa').token; assert.strictEqual(e.call('statusSaya', st).success, false);
  });
  test('Fungsi tidak menerima pelajar daripada pelayar (hanya token)', () => {
    const r = e.call('statusSaya', tok, 'F1', 'M0102'); assert.strictEqual(r.pelajar.noMaktab, 'M0101');
  });
  test('Akses ditutup: status tidak boleh dilihat walaupun sesi masih ada', () => {
    const ad = e.call('loginStaf', 'admin1', 'kataLamaTeksBiasa').token; e.call('tetapAksesIbuBapa', ad, false);
    const r = e.call('statusSaya', tok); assert.strictEqual(r.success, false); assert.ok(/ditutup sementara/.test(r.message));
  });
  test('Tarikh asas boleh diubah melalui Tetapan TARIKH_ASAS', () => {
    const e2 = bina({ akses: 'ON' }); e2.ss.getSheetByName('Tetapan').appendRow(['TARIKH_ASAS', '20/12/2026']);
    const ya = e2.callRaw('akhirTarikhAsas_'); assert.strictEqual(ya.getDate(), 20);
  });
}

console.log('\n' + lulus + ' lulus, ' + gagal + ' gagal');
process.exit(gagal ? 1 : 0);
