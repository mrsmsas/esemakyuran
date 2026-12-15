const assert = require('assert');
const { bina } = require('./gas-mock');
let lulus = 0, gagal = 0;
function test(nama, fn) { try { fn(); lulus++; console.log('  ✓ ' + nama); } catch (e) { gagal++; console.log('  ✗ ' + nama + '\n      ' + (e.message || e).split('\n').slice(0,4).join(' | ')); } }
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 0.0001, (m || '') + ' dijangka ' + b + ' dapat ' + a);
const SAH = 'NAIK TINGKATAN';

function sedia() {
  const e = bina({ akses: 'ON' }), ss = e.ss;
  ['F3', 'F4', 'F5'].forEach(n => { const s = ss.insertSheet(n); s.appendRow(ss.getSheetByName('F1').v[0].slice()); });
  const tambah = (tab, nama, kp, mk, k, y, q) => { const r = new Array(26).fill(''); r[0] = nama; r[2] = kp; r[3] = mk; r[4] = 'AK' + mk; r[7] = tab; r[8] = '1 A'; r[9] = 'GURU'; r[10] = k; r[16] = q; r[24] = y; r[11] = 99; ss.getSheetByName(tab).appendRow(r); };
  const f1 = ss.getSheetByName('F1'); f1.v[1][10] = 80; f1.v[1][24] = 200; f1.v[1][16] = 20; f1.v[2][10] = 60;
  tambah('F5', 'TAMAT SATU', '050505050505', 'M0501', 100, 300, 0);
  tambah('F5', 'TAMAT DUA', '050606060606', 'M0502', 0, 0, 0);
  tambah('F4', 'EMPAT SATU', '060707070707', 'M0401', 80, 0, 0);
  e.setMasa(new Date(2027, 11, 20, 10, 0, 0));   // Disember 2027: selepas 11 bulan caruman
  e.tA = e.call('loginStaf', 'admin1', 'kataLamaTeksBiasa').token; e.tK = e.call('loginStaf', 'kerani1', 'kerani-pass-1').token;
  return e;
}
const tabNama = (e, t) => { const o = []; for (const r of e.ss.getSheetByName(t).v.slice(1)) { if (!r[0]) break; o.push(r[0]); } return o; };

console.log('\n[Naik tingkatan]');
{
  const e = sedia();
  test('Hanya Admin; tanpa pengesahan ditolak', () => {
    assert.strictEqual(e.call('pratontonNaik', e.tK).success, false); assert.strictEqual(e.call('naikTingkatan', e.tK, { pengesahan: SAH }).success, false);
    assert.strictEqual(e.call('naikTingkatan', e.tA, {}).success, false); assert.strictEqual(e.call('naikTingkatan', e.tA, { pengesahan: 'ya' }).success, false);
  });
  test('Pratonton tidak mengubah apa-apa dan melaporkan tamat bertunggak', () => {
    const r = e.call('pratontonNaik', e.tA); assert.ok(r.success); assert.strictEqual(r.jumlahPelajar, 5); assert.strictEqual(r.bilTamat, 2); assert.strictEqual(r.bilTamatBertunggak, 1);
    assert.strictEqual(r.asasBaru, '20/12/2027'); assert.strictEqual(r.arkib, 'Arkib_2027'); assert.strictEqual(e.ss.getSheetByName('Arkib_2027'), null); assert.deepStrictEqual(tabNama(e, 'F5'), ['TAMAT SATU', 'TAMAT DUA']);
  });
  test('Tamat bertunggak memerlukan pengakuan; tiada apa berubah jika ditolak', () => {
    assert.strictEqual(e.call('naikTingkatan', e.tA, { pengesahan: SAH }).success, false); assert.strictEqual(e.ss.getSheetByName('Arkib_2027'), null); assert.strictEqual(e.g.__salinan.length, 0);
  });
  test('Sandaran Drive gagal: berhenti, tiada apa diubah', () => {
    e.g.__driveGagal = true; const r = e.call('naikTingkatan', e.tA, { pengesahan: SAH, akuiTamatBertunggak: true }); e.g.__driveGagal = false;
    assert.strictEqual(r.success, false); assert.ok(/Sandaran/.test(r.message)); assert.strictEqual(e.ss.getSheetByName('Arkib_2027'), null); assert.deepStrictEqual(tabNama(e, 'F1'), ['ALI BIN ABU', 'SITI BINTI HASSAN']);
  });
  let jangka;
  test('Laksana: pelajar berpindah satu tingkatan, F5 diarkibkan, Y/Q baharu, tarikh asas baharu', () => {
    // jangkaan sebelum: ALI Y200 + 11 bulan x80 = 1080 caruman, Q 20
    const sebelum = e.call('senaraiPelajar', e.tA, { tunggakan: 'semua', saiz: 100 }).baris.reduce((o, b) => { o[b.noMaktab] = b; return o; }, {}); jangka = sebelum;
    const r = e.call('naikTingkatan', e.tA, { pengesahan: SAH, akuiTamatBertunggak: true }); assert.ok(r.success, r.message);
    assert.deepStrictEqual(tabNama(e, 'F1'), []); assert.deepStrictEqual(tabNama(e, 'F2'), ['ALI BIN ABU', 'SITI BINTI HASSAN']); assert.deepStrictEqual(tabNama(e, 'F5'), ['EMPAT SATU']); assert.deepStrictEqual(tabNama(e, 'F4'), []);
    const f2 = e.ss.getSheetByName('F2').v; const ali = f2.find(r => r[3] === 'M0101');
    assert.strictEqual(ali[7], 'F2'); assert.strictEqual(ali[24], 1080); assert.strictEqual(ali[16], 20); assert.strictEqual(ali[10], 80); assert.strictEqual(ali[8], ''); assert.strictEqual(ali[9], ''); assert.strictEqual(ali[11], '');
    assert.strictEqual(ali[2], '100101010101'); assert.strictEqual(typeof ali[2], 'string');
    assert.strictEqual(e.call('getTetapan', e.tA).tarikhAsas, '20/12/2027'); assert.strictEqual(e.g.__salinan.length, 1);
  });
  test('Arkib mengandungi semua pelajar, tindakan dan Y akhir tamat bertunggak', () => {
    const a = e.ss.getSheetByName('Arkib_2027').v; assert.strictEqual(a.length, 6);
    const t1 = a.find(r => r[0] === 'F5' && r[4] === 'TAMAT SATU'); assert.strictEqual(t1[1], 'TAMAT'); assert.strictEqual(t1[2], 1400); assert.strictEqual(t1[3], 0);
    assert.ok(a.some(r => r[1] === 'NAIK KE F2')); assert.ok(!a.some(r => /TAMAT \(arkib\)/.test(r[1])));
  });
  test('Selepas naik, status baharu: tunggakan = Y baharu (tiada bayaran selepas asas baharu)', () => {
    const s = e.call('senaraiPelajar', e.tA, { tunggakan: 'semua', saiz: 100 }).baris; const ali = s.find(b => b.noMaktab === 'M0101');
    near(ali.tunggakanCaruman, 1080); near(ali.tunggakanYuran, 20);
  });
  test('Ulang naik tingkatan pada tahun yang sama ditolak (arkib sudah wujud)', () => {
    const r = e.call('naikTingkatan', e.tA, { pengesahan: SAH, akuiTamatBertunggak: true }); assert.strictEqual(r.success, false); assert.deepStrictEqual(tabNama(e, 'F2'), ['ALI BIN ABU', 'SITI BINTI HASSAN']);
  });
  test('Baris bukan pelajar (jumlah) di bawah blok tidak disentuh', () => {
    const f1 = e.ss.getSheetByName('F1').v; assert.ok(f1.some(r => /JUMLAH PELAJAR/.test(r[0])));
  });
}

console.log('\n[Bayaran awal dibawa sebagai kredit]');
{
  const e = bina({ akses: 'ON' }), ss = e.ss; ['F3', 'F4', 'F5'].forEach(n => { const s = ss.insertSheet(n); s.appendRow(ss.getSheetByName('F1').v[0].slice()); });
  const f1 = ss.getSheetByName('F1'); f1.v[1][10] = 100; f1.v[1][24] = 0; f1.v[2][10] = 100;
  ss.insertSheet('Bayaran'); e.setMasa(new Date(2027, 11, 20));
  e.tA = e.call('loginStaf', 'admin1', 'kataLamaTeksBiasa').token;
  // satu pelajar bayar 1300 (11 bulan = 1100 + 200 lebih): Y baharu = -200
  const kerani = e.call('loginStaf', 'kerani1', 'kerani-pass-1').token;
  test('Bayaran melebihi bulan berbil menjadi Y negatif', () => {
    const r = e.call('rekodBayaranManual', kerani, { tab: 'F1', noMaktab: 'M0101', jenis: 'CARUMAN', jumlah: 1300, tarikh: '10/03/2027', sebab: 'ujian', catatan: 'ujian' });
    if (!r.success) throw new Error(r.message);
    e.call('naikTingkatan', e.tA, { pengesahan: SAH }); const ali = ss.getSheetByName('F2').v.find(x => x[3] === 'M0101');
    assert.strictEqual(ali[24], -200);
  });
}

console.log('\n[Import pelajar]');
{
  const e = sedia(); const I = (rows, s) => e.call('importPelajar', e.tA, rows, s);
  const baris = (n, kp, mk, tab, o) => Object.assign({ nama: n, noKp: kp, noMaktab: mk, tingkatan: tab, kelas: '1 C', guru: 'Guru B', kadar: 80, yuran: 150 }, o || {});
  test('Hanya Admin', () => assert.strictEqual(e.call('importPelajar', e.tK, [baris('A', '120101010101', 'M7001', 'F1')], false).success, false));
  test('Pratonton menyenaraikan masalah; sahkan ditolak jika ada masalah dan tiada apa ditulis', () => {
    const rows = [baris('Baik Satu', '120101010101', 'M7001', 'F1'), baris('Kp Salah', '123', 'M7002', 'F1'), baris('Dup Maktab', '120202020202', 'M0101', 'F1'), baris('Dup Dalam Fail', '120101010101', 'M7003', 'F1'), baris('Tab Salah', '120303030303', 'M7004', 'F9', {}), baris('Kadar', '120404040404', 'M7005', 'F1', { kadar: 5000 })];
    const p = I(rows, false); assert.ok(p.success && p.pratonton); assert.strictEqual(p.sah, 1); assert.strictEqual(p.bilMasalah, 5);
    const s = I(rows, true); assert.strictEqual(s.success, false); assert.deepStrictEqual(tabNama(e, 'F1'), ['ALI BIN ABU', 'SITI BINTI HASSAN']);
  });
  test('Import sah: baris disisip sebelum baris jumlah; KP kekal teks; Y=0; Q=yuran', () => {
    const r = I([baris('Murid Baharu', '120101010101', 'M7001', 'F1'), baris('Murid Dua', '120202020202', 'M7002', 'F2', { kadar: '' })], true); assert.ok(r.success, r.message);
    assert.deepStrictEqual(tabNama(e, 'F1'), ['ALI BIN ABU', 'SITI BINTI HASSAN', 'MURID BAHARU']);
    const f1 = e.ss.getSheetByName('F1').v; const m = f1.find(x => x[3] === 'M7001'); assert.strictEqual(m[2], '120101010101'); assert.strictEqual(m[24], 0); assert.strictEqual(m[16], 150); assert.strictEqual(m[10], 80); assert.strictEqual(m[7], 'F1');
    assert.ok(f1.some(x => /JUMLAH PELAJAR/.test(x[0]))); assert.ok(f1.findIndex(x => x[3] === 'M7001') < f1.findIndex(x => /JUMLAH PELAJAR/.test(x[0])));
    assert.strictEqual(e.call('senaraiPelajar', e.tA, { kata: 'M7002' }).baris.length, 1);
  });
  test('Import kali kedua dengan data sama ditolak (sudah wujud)', () => assert.strictEqual(I([baris('Murid Baharu', '120101010101', 'M7001', 'F1')], true).success, false));
  test('Had bilangan baris dan fail kosong', () => { assert.strictEqual(I([], true).success, false); assert.strictEqual(I(new Array(401).fill(baris('X', '120101010101', 'M1', 'F1')), false).success, false); });
}

console.log('\n[Semak pelancaran]');
{
  const e = sedia();
  test('Admin sahaja; senarai semak dengan lulus/gagal', () => {
    assert.strictEqual(e.call('semakPelancaran', e.tK).success, false);
    const r = e.call('semakPelancaran', e.tA); assert.ok(r.success); assert.ok(r.semakan.length >= 10);
    const per = n => r.semakan.find(s => s.nama.indexOf(n) === 0); assert.strictEqual(per('Ada sekurang-kurangnya').lulus, true); assert.strictEqual(per('Semua pelajar ada kadar').lulus, false); assert.strictEqual(per('Tarikh akhir bayar').lulus, false);
    assert.strictEqual(r.lulusSemua, false);
  });
  test('Tidak mendedahkan data peribadi dalam butiran', () => assert.ok(!/100101010101|kataLama/.test(JSON.stringify(e.call('semakPelancaran', e.tA)))));
}
console.log('\n' + lulus + ' lulus, ' + gagal + ' gagal'); process.exit(gagal ? 1 : 0);
