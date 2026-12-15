const assert = require('assert');
const { bina, penapisNama } = require('./gas-mock');
let lulus = 0, gagal = 0;
function test(nama, fn) { try { fn(); lulus++; console.log('  ✓ ' + nama); } catch (e) { gagal++; console.log('  ✗ ' + nama + '\n      ' + (e.message || e).split('\n')[0]); } }
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 0.0001, (m || '') + ' dijangka ' + b + ' dapat ' + a);

function sedia() {
  const e = bina({ akses: 'ON' });
  const f1 = e.ss.getSheetByName('F1'), f2 = e.ss.getSheetByName('F2');
  f1.v[1][10] = 80; f1.v[1][24] = 200; f1.v[1][16] = 20; f1.v[1][8] = '1 A'; f1.v[1][9] = 'GURU A';       // ALI
  f1.v[2][10] = 60; f1.v[2][24] = 0;   f1.v[2][8] = '1 B'; f1.v[2][9] = 'GURU B';                           // SITI: tiada tunggakan
  const r = new Array(26).fill(''); r[0] = 'ADAM BIN ALI'; r[2] = '110303030303'; r[3] = 'M0201'; r[8] = '2 A'; r[9] = 'GURU A'; r[24] = 500; f2.appendRow(r);   // ADAM: K tiada, Y 500
  e.ss.getSheetByName('Tetapan').appendRow(['PILIHAN_KADAR', '0,60,80,100']);   // baris ke-3 dalam Tetapan (indeks 2)
  const tok = (u, p) => e.call('loginStaf', u, p).token;
  e.tA = tok('admin1', 'kataLamaTeksBiasa'); e.tK = tok('kerani1', 'kerani-pass-1'); e.tB = tok('bendahari1', 'bendahari-pass-1');
  return e;
}

console.log('\n[Senarai pelajar & penapis]');
{
  const e = sedia(), S = (p, t) => e.call('senaraiPelajar', t === undefined ? e.tK : t, p);
  test('Semua pelajar; baris tidak mengandungi No. KP penuh', () => { const r = S({}); assert.strictEqual(r.ringkasan.bil, 3); assert.ok(JSON.stringify(r).indexOf('100101010101') < 0 && JSON.stringify(r).indexOf('110303030303') < 0); });
  test('Penapis tunggakan: ada / tiada / jenis / minimum', () => {
    assert.deepStrictEqual(S({ tunggakan: 'ada' }).baris.map(x => x.noMaktab).sort(), ['M0101', 'M0201']);
    assert.deepStrictEqual(S({ tunggakan: 'tiada' }).baris.map(x => x.noMaktab), ['M0102']);
    assert.deepStrictEqual(S({ jenis: 'yuran' }).baris.map(x => x.noMaktab), ['M0101']);
    assert.deepStrictEqual(S({ minimum: 300 }).baris.map(x => x.noMaktab), ['M0201']);
  });
  test('Penapis tingkatan, kelas, homeroom, carian dan K tiada', () => {
    assert.strictEqual(S({ tab: 'F2' }).ringkasan.bil, 1); assert.deepStrictEqual(S({ kelas: '1 b' }).baris.map(x => x.noMaktab), ['M0102']);
    assert.deepStrictEqual(S({ homeroom: 'guru a' }).baris.map(x => x.noMaktab).sort(), ['M0101', 'M0201']); assert.deepStrictEqual(S({ kata: 'siti' }).baris.map(x => x.noMaktab), ['M0102']);
    assert.deepStrictEqual(S({ kata: '110303-03-0303' }).baris.map(x => x.noMaktab), ['M0201']); assert.deepStrictEqual(S({ jenis: 'tiadaKadar' }).baris.map(x => x.noMaktab), ['M0201']);
    assert.strictEqual(S({ tab: 'F9' }).success, false);
  });
  test('Susunan: tunggakan menurun (lalai) dan nama; ringkasan jumlah mengikut penapis', () => {
    assert.deepStrictEqual(S({ susun: 'tunggakan' }).baris.map(x => x.noMaktab), ['M0201', 'M0101', 'M0102']);
    assert.deepStrictEqual(S({ susun: 'nama' }).baris.map(x => x.nama), ['ADAM BIN ALI', 'ALI BIN ABU', 'SITI BINTI HASSAN']);
    near(S({ tunggakan: 'ada' }).ringkasan.jumlahTunggakan, 720); near(S({ tunggakan: 'ada' }).ringkasan.jumlahCaruman, 700); near(S({ tunggakan: 'ada' }).ringkasan.jumlahYuran, 20);
  });
  test('Halaman: saiz minimum 10, halaman dihadkan; semuaItems & eksport', () => {
    const r = S({ saiz: 1 }); assert.strictEqual(r.baris.length, 3); assert.strictEqual(r.jumlahHalaman, 1);
    assert.strictEqual(S({ semuaItems: true }).items.length, 3); assert.strictEqual(S({ eksport: true }).baris.length, 3); assert.strictEqual(S({ halaman: 99 }).halaman, 1);
  });
  test('Pilihan dropdown (kelas, homeroom, kadar) dipulangkan', () => { const r = S({}); assert.deepStrictEqual(r.pilihan.kelas, ['1 A', '1 B', '2 A']); assert.deepStrictEqual(r.pilihan.kadar, [0, 60, 80, 100]); });
  test('Bendahari boleh baca; ibu bapa dan tanpa token tidak boleh', () => {
    assert.strictEqual(S({}, e.tB).success, true); assert.strictEqual(S({}, e.call('loginIbuBapa', 'F1', 'M0101', '100101010101').token).success, false); assert.strictEqual(S({}, '').success, false);
  });
}

console.log('\n[Tetapkan kadar (K)]');
{
  const e = sedia(), kadarSheet = () => e.ss.getSheetByName('F1').v[1][10];
  test('Kerani menetapkan kadar dalam senarai: disimpan, status dikira semula, diaudit', () => {
    const r = e.call('tetapKadar', e.tK, 'F1', 'M0101', 100); assert.strictEqual(r.success, true); assert.strictEqual(kadarSheet(), 100);
    const a = e.ss.getSheetByName('Audit').v.filter(x => x[2] === 'TETAP_KADAR'); assert.strictEqual(a.length, 1); assert.strictEqual(a[0][4], '80'); assert.strictEqual(a[0][5], '100');
  });
  test('Kadar luar senarai, bukan nombor, negatif, >1000 dan tidak berubah ditolak', () => {
    for (const k of [75, 'abc', -1, 5000]) assert.strictEqual(e.call('tetapKadar', e.tK, 'F1', 'M0101', k).success, false, String(k));
    assert.strictEqual(e.call('tetapKadar', e.tK, 'F1', 'M0101', 100).success, false); assert.strictEqual(kadarSheet(), 100);
  });
  test('Senarai pilihan kosong: sebarang nilai 0–1000 dibenarkan', () => { e.ss.getSheetByName('Tetapan').v[2][1] = ''; assert.strictEqual(e.call('tetapKadar', e.tK, 'F1', 'M0101', 75.5).success, true); });
  test('Bendahari, ibu bapa dan tanpa token tidak boleh; pelajar tiada ditolak', () => {
    assert.strictEqual(e.call('tetapKadar', e.tB, 'F1', 'M0101', 60).success, false); assert.strictEqual(e.call('tetapKadar', '', 'F1', 'M0101', 60).success, false);
    assert.strictEqual(e.call('tetapKadar', e.tK, 'F1', 'TIADA', 60).success, false);
  });
  test('Baris tersembunyi oleh penapis: tulisan tetap berjaya dan kriteria penapis dipulihkan', () => {
    const f1 = e.ss.getSheetByName('F1'); const fl = penapisNama(f1, ['SITI BINTI HASSAN', 'ALI BIN ABU']);
    const r = e.call('tetapKadar', e.tK, 'F1', 'M0102', 100); assert.strictEqual(r.success, true); assert.strictEqual(f1.v[2][10], 100);
    assert.ok(fl.getColumnFilterCriteria(1), 'penapis dipulihkan'); assert.deepStrictEqual(fl.k[1].getHiddenValues(), ['SITI BINTI HASSAN', 'ALI BIN ABU']);
  });
}

console.log('\n[Tambah pelajar]');
{
  const e = sedia(), f1 = e.ss.getSheetByName('F1');
  f1.v[3] = new Array(26).fill(''); f1.v[4] = new Array(26).fill(''); f1.v[4][0] = 'JUMLAH PELAJAR = 2';   // baris kosong + baris jumlah (hanya lajur A, seperti sheet sebenar)
  f1.v.splice(3, 2, f1.v[4]);    // buang baris kosong: jumlah terus di bawah pelajar terakhir (kes paling berisiko)
  const P = o => Object.assign({ tab: 'F1', nama: 'budi bin ahmad', noKp: '120404-04-0404', noMaktab: 'm0103', kelas: '1 C', guru: 'guru c', kadar: 80, yuranPendaftaran: 150, noAkaun: 'ACC-9' }, o);
  const r = e.call('tambahPelajar', e.tA, P());
  test('Admin menambah pelajar: disisip selepas pelajar terakhir, baris jumlah di bawah tidak tertimpa', () => {
    assert.strictEqual(r.success, true); assert.strictEqual(f1.v[3][0], 'BUDI BIN AHMAD'); assert.strictEqual(f1.v[3][3], 'M0103'); assert.strictEqual(f1.v[3][2], '120404040404');
    assert.strictEqual(f1.v[4][0], 'JUMLAH PELAJAR = 2'); assert.strictEqual(f1.v[3][7], 'F1'); assert.strictEqual(f1.v[3][8], '1 C'); assert.strictEqual(f1.v[3][9], 'GURU C'); assert.strictEqual(f1.v[3][10], 80);
  });
  test('Pelajar baharu: Q = yuran awal, Y = 0 — nampak dalam senarai dengan tunggakan yuran 150', () => {
    const x = e.call('senaraiPelajar', e.tK, { kata: 'budi' }).baris[0]; near(x.tunggakanYuran, 150); near(x.tunggakanCaruman, 0); assert.strictEqual(x.noMaktab, 'M0103');
  });
  test('Boleh log masuk sebagai ibu bapa dengan KP yang ditaip bersempang (No. KP disimpan 12 digit)', () => assert.strictEqual(e.call('loginIbuBapa', 'F1', 'M0103', '120404040404').success, true));
  test('Direkod dalam Audit; No. Maktab dan No. KP pendua (merentasi tab) ditolak', () => {
    assert.ok(e.ss.getSheetByName('Audit').v.some(x => x[2] === 'TAMBAH_PELAJAR'));
    assert.ok(/sudah wujud/.test(e.call('tambahPelajar', e.tA, P({ noKp: '999999999999' })).message)); assert.ok(/sudah wujud/.test(e.call('tambahPelajar', e.tA, P({ noMaktab: 'M0201', noKp: '999999999999' })).message));
    assert.ok(/sudah wujud/.test(e.call('tambahPelajar', e.tA, P({ noMaktab: 'MBARU', noKp: '110303030303' })).message));
  });
  test('Pengesahan input: tab, nama, KP, No. Maktab, kadar luar senarai, yuran negatif', () => {
    for (const o of [{ tab: 'F9' }, { nama: '' }, { noKp: '123' }, { noMaktab: '!!' }, { noMaktab: 'MX1', noKp: '130505050505', kadar: 70 }, { noMaktab: 'MX2', noKp: '130606060606', yuranPendaftaran: -5 }]) assert.strictEqual(e.call('tambahPelajar', e.tA, P(o)).success, false, JSON.stringify(o));
  });
  test('Hanya Admin: Kerani, Bendahari dan tanpa token ditolak', () => {
    assert.strictEqual(e.call('tambahPelajar', e.tK, P({ noMaktab: 'MY1', noKp: '140707070707' })).success, false); assert.strictEqual(e.call('tambahPelajar', e.tB, P({ noMaktab: 'MY1', noKp: '140707070707' })).success, false); assert.strictEqual(e.call('tambahPelajar', '', P()).success, false);
  });
  test('Dengan penapis aktif yang menyembunyikan baris: tetap berjaya (penapis dibuang sementara dan dipulihkan)', () => {
    const fl = penapisNama(f1, ['ALI BIN ABU']); const x = e.call('tambahPelajar', e.tA, P({ noMaktab: 'M0104', noKp: '150808080808', nama: 'CIK ZARA' })); assert.strictEqual(x.success, true); assert.ok(fl.k[1]);
  });
}

console.log('\n[Laporan Bendahari]');
{
  const e = sedia();
  e.call('rekodBayaranManual', e.tK, { tab: 'F1', noMaktab: 'M0101', jenis: 'CARUMAN', jumlah: '100', tarikh: '16/12/2026', rujukan: 'L1' });
  e.call('simpanMuatNaik', e.tK, [{ trx_ref: 'U1', trx_time: '17/12/2026 9:00:00 PG', kod_bayaran: 'Wang Caruman', student_id: '110303030303', sum_val: '50.00' }], 'f.csv');
  const r = e.call('laporanRingkas', e.tB);
  test('Jumlah keseluruhan dan mengikut tingkatan', () => {
    assert.strictEqual(r.success, true); assert.strictEqual(r.jumlah.bil, 3); assert.strictEqual(r.tab.length, 2);
    near(r.jumlah.caruman, 100 + 450); near(r.jumlah.yuran, 20); near(r.jumlah.jumlah, 570); assert.strictEqual(r.jumlah.bertunggakan, 2); assert.strictEqual(r.jumlah.tiadaKadar, 1);
    assert.strictEqual(r.tab.find(x => x.tab === 'F2').bil, 1);
  });
  test('Kutipan bulanan (Dis 2026): 150 caruman dalam 2 transaksi; muat naik terkini disenaraikan', () => {
    assert.strictEqual(r.kutipan.length, 1); assert.strictEqual(r.kutipan[0].bulan, '2026-12'); near(r.kutipan[0].caruman, 150); assert.strictEqual(r.kutipan[0].bil, 2);
    assert.strictEqual(r.muatNaik.length, 1); assert.strictEqual(r.muatNaik[0].aktif, 1); near(r.muatNaik[0].jumlah, 50); assert.strictEqual(r.muatNaik[0].oleh, 'kerani1');
  });
  test('Bilangan batal dikira', () => { const id = e.call('bayaranPelajarStaf', e.tK, 'F1', 'M0101').bayaran[0].id; e.call('batalBayaran', e.tK, id, 'sebab batal sah'); assert.strictEqual(e.call('laporanRingkas', e.tA).bilBatal, 1); });
  test('Admin boleh; Kerani, ibu bapa dan tanpa token tidak boleh', () => {
    assert.strictEqual(e.call('laporanRingkas', e.tA).success, true); assert.strictEqual(e.call('laporanRingkas', e.tK).success, false);
    assert.strictEqual(e.call('laporanRingkas', e.call('loginIbuBapa', 'F1', 'M0101', '100101010101').token).success, false); assert.strictEqual(e.call('laporanRingkas', '').success, false);
  });
}

console.log('\n[Pengguna]');
{
  const e = sedia(), adm = () => e.ss.getSheetByName('Admin').v.map(r => r[1]);
  test('Hanya Admin boleh senarai/tambah/padam pengguna', () => {
    assert.strictEqual(e.call('senaraiPengguna', e.tA).pengguna.length, 4);
    for (const t of [e.tK, e.tB, '']) { assert.strictEqual(e.call('senaraiPengguna', t).success, false); assert.strictEqual(e.call('simpanPengguna', t, { nama: 'X', username: 'xyz', peranan: 'Kerani', kataLaluan: 'abcdefgh' }).success, false); assert.strictEqual(e.call('padamPengguna', t, 'kerani1').success, false); }
  });
  test('Senarai pengguna tidak mendedahkan kata laluan/hash', () => assert.ok(!/kataLama|s1\$|kerani-pass/.test(JSON.stringify(e.call('senaraiPengguna', e.tA)))));
  test('Tambah pengguna: kata laluan disimpan sebagai hash; boleh log masuk; direkod', () => {
    assert.strictEqual(e.call('simpanPengguna', e.tA, { nama: 'Puan Baru', username: 'baru.1', peranan: 'Bendahari', kataLaluan: 'katalaluan-baru' }).success, true);
    assert.ok(/^s1\$/.test(e.ss.getSheetByName('Admin').v.find(r => r[1] === 'baru.1')[2])); assert.strictEqual(e.call('loginStaf', 'baru.1', 'katalaluan-baru').pengguna.peranan, 'Bendahari');
    assert.ok(e.ss.getSheetByName('Audit').v.some(x => x[2] === 'TAMBAH_PENGGUNA' && x[3] === 'baru.1'));
  });
  test('Pengesahan: username/peranan/kata laluan pendek/pendua tanpa kata laluan', () => {
    const P = o => Object.assign({ nama: 'X', username: 'orang1', peranan: 'Kerani', kataLaluan: 'abcdefgh' }, o);
    for (const o of [{ username: 'a b' }, { username: 'ab' }, { peranan: 'Superadmin' }, { kataLaluan: 'pendek' }, { nama: '' }]) assert.strictEqual(e.call('simpanPengguna', e.tA, P(o)).success, false, JSON.stringify(o));
    assert.strictEqual(e.call('simpanPengguna', e.tA, P({ kataLaluan: '' })).success, false);
  });
  test('Mesti ada sekurang-kurangnya seorang Admin: tak boleh turunkan peranan atau padam Admin terakhir', () => {
    assert.strictEqual(e.call('simpanPengguna', e.tA, { nama: 'Pn Admin', username: 'admin1', peranan: 'Kerani' }).success, false);
    assert.strictEqual(e.call('padamPengguna', e.tA, 'admin1').success, false);   // diri sendiri
  });
  test('Tukar kata laluan pengguna lain menamatkan sesi lamanya serta-merta; kata laluan lama tidak sah', () => {
    const lama = e.call('loginStaf', 'kerani1', 'kerani-pass-1').token; assert.strictEqual(e.call('cariPelajarStaf', lama, 'ali bin').success, true);
    assert.strictEqual(e.call('simpanPengguna', e.tA, { nama: 'En Kerani', username: 'kerani1', peranan: 'Kerani', kataLaluan: 'kata-laluan-2' }).success, true);
    assert.strictEqual(e.call('cariPelajarStaf', lama, 'ali bin').success, false); assert.strictEqual(e.call('loginStaf', 'kerani1', 'kerani-pass-1').success, false); assert.strictEqual(e.call('loginStaf', 'kerani1', 'kata-laluan-2').success, true);
  });
  test('Tukar peranan menamatkan sesi lama; padam pengguna menamatkan sesi dan memadam baris', () => {
    const t = e.call('loginStaf', 'bendahari1', 'bendahari-pass-1').token; e.call('simpanPengguna', e.tA, { nama: 'En Bendahari', username: 'bendahari1', peranan: 'Kerani' });
    assert.strictEqual(e.call('senaraiPelajar', t, {}).success, false);
    const t2 = e.call('loginStaf', 'pelik1', 'pelik-pass-1').token; assert.strictEqual(e.call('padamPengguna', e.tA, 'pelik1').success, true); assert.strictEqual(e.call('semakSesi', t2).success, false); assert.ok(adm().indexOf('pelik1') < 0);
    assert.strictEqual(e.call('padamPengguna', e.tA, 'tiadaorang').success, false);
  });
  test('Boleh tambah Admin kedua, kemudian Admin pertama boleh diturunkan', () => {
    e.call('simpanPengguna', e.tA, { nama: 'Admin Dua', username: 'admin2', peranan: 'Admin', kataLaluan: 'admin-dua-pw' });
    assert.strictEqual(e.call('simpanPengguna', e.tA, { nama: 'Pn Admin', username: 'admin1', peranan: 'Kerani' }).success, true);
  });
  test('Tukar kata laluan sendiri: sesi lama tamat, token baharu dikeluarkan dan berfungsi', () => {
    const t = e.call('loginStaf', 'admin2', 'admin-dua-pw').token, r = e.call('tukarKataLaluan', t, 'admin-dua-pw', 'admin-dua-baru');
    assert.strictEqual(r.success, true); assert.strictEqual(e.call('semakSesi', t).success, false); assert.strictEqual(e.call('semakSesi', r.token).success, true); assert.strictEqual(e.call('loginStaf', 'admin2', 'admin-dua-baru').success, true);
  });
}

console.log('\n[Tetapan]');
{
  const e = sedia();
  test('Admin sahaja: baca dan simpan', () => { assert.strictEqual(e.call('getTetapan', e.tA).success, true); for (const t of [e.tK, e.tB, '']) { assert.strictEqual(e.call('getTetapan', t).success, false); assert.strictEqual(e.call('simpanTetapan', t, { bilBulan: 12 }).success, false); } });
  test('Nilai semasa dipulangkan (tarikh asas, bulan, tarikh akhir bayar, akses, kadar)', () => {
    const t = e.call('getTetapan', e.tA); assert.strictEqual(t.tarikhAsas, '14/12/2026'); assert.strictEqual(t.bilBulan, 11); assert.strictEqual(t.tarikhAkhirBayar, '1 Januari 2027'); assert.strictEqual(t.aksesIbuBapa, true); assert.strictEqual(t.pilihanKadar, '0, 60, 80, 100');
  });
  test('Simpan: bilangan bulan, tarikh akhir bayar, senarai kadar; diaudit sebelum/selepas', () => {
    const r = e.call('simpanTetapan', e.tA, { bilBulan: 12, tarikhAkhirBayar: '31 Januari 2027', pilihanKadar: '50, 80, 120' }); assert.strictEqual(r.success, true);
    assert.strictEqual(r.tetapan.bilBulan, 12); assert.strictEqual(r.tetapan.pilihanKadar, '50, 80, 120'); assert.ok(e.call('suratStaf', e.tK, [{ tab: 'F1', noMaktab: 'M0101' }]).html.includes('sebelum 31 Januari 2027'));
    const a = e.ss.getSheetByName('Audit').v.filter(x => x[2] === 'UBAH_TETAPAN'); assert.strictEqual(a.length, 1); assert.strictEqual(JSON.parse(a[0][4]).bilBulan, 11);
  });
  test('Nilai tidak sah ditolak; tiada perubahan ditolak', () => {
    for (const t of [{ bilBulan: 0 }, { bilBulan: 13 }, { bilBulan: 'abc' }, { tarikhAkhirBayar: '' }, { pilihanKadar: 'abc' }, { tarikhAsas: '31/02/2026' }, { tarikhAsas: 'esok' }]) assert.strictEqual(e.call('simpanTetapan', e.tA, t).success, false, JSON.stringify(t));
    assert.strictEqual(e.call('simpanTetapan', e.tA, { bilBulan: 12 }).success, false);
  });
  test('Menukar tarikh asas WAJIB pengesahan eksplisit (menjejaskan semua pelajar)', () => {
    const tanpa = e.call('simpanTetapan', e.tA, { tarikhAsas: '20/12/2026' }); assert.strictEqual(tanpa.success, false); assert.ok(/SEMUA pelajar/.test(tanpa.message)); assert.strictEqual(e.call('getTetapan', e.tA).tarikhAsas, '14/12/2026');
    assert.strictEqual(e.call('simpanTetapan', e.tA, { tarikhAsas: '20/12/2026', sahkanTarikhAsas: true }).success, true); assert.strictEqual(e.call('getTetapan', e.tA).tarikhAsas, '20/12/2026');
  });
}

console.log('\n' + lulus + ' lulus, ' + gagal + ' gagal');
process.exit(gagal ? 1 : 0);
