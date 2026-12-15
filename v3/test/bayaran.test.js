const assert = require('assert');
const { bina } = require('./gas-mock');

let lulus = 0, gagal = 0;
function test(nama, fn) { try { fn(); lulus++; console.log('  ✓ ' + nama); } catch (e) { gagal++; console.log('  ✗ ' + nama + '\n      ' + (e.message || e).split('\n')[0]); } }
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 0.0001, (m || '') + ' dijangka ' + b + ' dapat ' + a);

// Persekitaran: ALI (M0101, KP 100101010101, Y=900, Q=20), SITI (M0102, KP 090202020202, Y=123); F2: ADAM (M0201, KP 110303030303, Y=60)
function sedia() {
  const e = bina({ akses: 'ON' });
  const f1 = e.ss.getSheetByName('F1'), f2 = e.ss.getSheetByName('F2');
  f1.v[1][16] = 20; f1.v[1][24] = 900; f1.v[2][24] = 123;
  const r = new Array(26).fill(''); r[0] = 'ADAM BIN ALI'; r[2] = '110303030303'; r[3] = 'M0201'; r[8] = '2 A'; r[24] = 60; f2.appendRow(r);
  const tok = (u, p) => e.call('loginStaf', u, p).token;
  e.tA = tok('admin1', 'kataLamaTeksBiasa'); e.tK = tok('kerani1', 'kerani-pass-1'); e.tB = tok('bendahari1', 'bendahari-pass-1');
  return e;
}
const R = (o) => Object.assign({ trx_ref: '9000000000001', trx_time: '15/12/2026 2:55:42 PTG', kod_bayaran: 'Wang Caruman', student_id: '100101010101', sum_val: '800.00', caruman_val: '800.00', student_name: 'ALI BIN ABU' }, o);
const ADA = (e) => e.ss.getSheetByName('Bayaran');
const bilBaris = e => ADA(e) ? ADA(e).v.length - 1 : 0;

console.log('\n[Tarikh & masa fail transaksi]');
{
  const e = sedia(), p = s => { const d = e.callRaw('parseTarikhMasa_', s); return d ? [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()].join(',') : null; };
  test('"15/12/2026 2:55:42 PTG" = 14:55:42', () => assert.strictEqual(p('15/12/2026 2:55:42 PTG'), '2026,12,15,14,55,42'));
  test('PG pagi; 12:xx PG = 00:xx; 12:xx PTG kekal 12', () => { assert.strictEqual(p('01/01/2027 9:05:00 PG'), '2027,1,1,9,5,0'); assert.strictEqual(p('01/01/2027 12:05:00 PG'), '2027,1,1,0,5,0'); assert.strictEqual(p('01/01/2027 12:30:00 PTG'), '2027,1,1,12,30,0'); });
  test('Tanpa masa / 24 jam diterima', () => { assert.strictEqual(p('15/12/2026'), '2026,12,15,0,0,0'); assert.strictEqual(p('15/12/2026 18:30'), '2026,12,15,18,30,0'); });
  test('Tarikh mustahil ditolak (31/02, bulan 13, teks)', () => { assert.strictEqual(p('31/02/2026'), null); assert.strictEqual(p('01/13/2026'), null); assert.strictEqual(p('bukan tarikh'), null); assert.strictEqual(p(''), null); });
}

console.log('\n[Pratonton muat naik]');
{
  const e = sedia();
  const fail = [
    R({ trx_ref: 'A1' }),
    R({ trx_ref: 'A2', student_id: '090202020202', sum_val: '23.00', caruman_val: '23.00', student_name: 'SITI BINTI HASSAN' }),
    R({ trx_ref: 'A3', student_id: '110303030303', kod_bayaran: 'Tunggakan Pendaftaran', sum_val: '10.00', caruman_val: '', student_name: 'ADAM BIN ALI' }),
    R({ trx_ref: 'A4', trx_time: '14/12/2026 11:59:59 PTG' }),
    R({ trx_ref: 'A1' }),
    R({ trx_ref: 'A6', kod_bayaran: 'Yuran Koperasi' }),
    R({ trx_ref: 'A7', student_id: '999999999999' }),
    R({ trx_ref: 'A8', trx_time: 'rosak' }),
    R({ trx_ref: 'A9', sum_val: '0.00', caruman_val: '0.00' }),
    R({ trx_ref: 'B1', sum_val: '800.00', caruman_val: '700.00' }),
    R({ trx_ref: 'B2', student_name: 'NAMA LAIN' })
  ];
  const r = e.call('pratontonMuatNaik', e.tK, fail);
  test('Setiap baris diklasifikasi dengan betul', () => {
    assert.strictEqual(r.success, true);
    const k = r.ringkas.kira;
    assert.deepStrictEqual([k.BARU, k.SEBELUM_ASAS, k.PENDUA, k.KOD_TAK_DIKENALI, k.TIADA_PADANAN, k.TARIKH_TAK_SAH, k.JUMLAH_TAK_SAH, k.JUMLAH_TAK_SEPADAN], [4, 1, 1, 1, 1, 1, 1, 1]);
    near(r.ringkas.jumlahCaruman, 1623); near(r.ringkas.jumlahYuran, 10); assert.strictEqual(r.ringkas.bilAmaran, 1);
  });
  test('Pratonton tidak menyimpan apa-apa', () => assert.strictEqual(bilBaris(e), 0));
  test('Respons menyorok No. KP penuh', () => { const j = JSON.stringify(r); ['100101010101', '090202020202', '110303030303'].forEach(k => assert.ok(j.indexOf(k) < 0, k)); });
  test('Baris bermasalah dilaporkan dengan sebab dan nombor baris', () => {
    const k = r.bermasalah.find(x => x.rujukan === 'A6'); assert.ok(/Yuran Koperasi/.test(k.sebab)); assert.strictEqual(k.no, 7);
  });
  test('Lajur wajib tiada: ditolak dengan nama lajur', () => {
    const x = e.call('pratontonMuatNaik', e.tK, [{ trx_ref: 'x', sum_val: '1' }]); assert.strictEqual(x.success, false); assert.ok(/trx_time/.test(x.message) && /kod_bayaran/.test(x.message));
  });
  test('Fail kosong dan terlalu besar ditolak', () => {
    assert.strictEqual(e.call('pratontonMuatNaik', e.tK, []).success, false);
    assert.strictEqual(e.call('pratontonMuatNaik', e.tK, new Array(5001).fill(R({}))).success, false);
  });
  test('Nama lajur tidak peka huruf besar/kecil atau ruang', () => {
    const x = e.call('pratontonMuatNaik', e.tK, [{ ' TRX_REF ': 'Z1', 'Trx_Time': '15/12/2026 1:00:00 PTG', 'KOD_BAYARAN': 'Wang Caruman', 'Student_ID': '100101010101', 'SUM_VAL': '5.00' }]);
    assert.strictEqual(x.success, true); assert.strictEqual(x.ringkas.bilBaru, 1);
  });
  test('Bendahari, ibu bapa dan tanpa token tidak boleh muat naik', () => {
    assert.strictEqual(e.call('pratontonMuatNaik', e.tB, fail).success, false);
    const ib = e.call('loginIbuBapa', 'F1', 'M0101', '100101010101').token;
    assert.strictEqual(e.call('pratontonMuatNaik', ib, fail).success, false); assert.strictEqual(e.call('simpanMuatNaik', ib, fail, 'x').success, false);
    assert.strictEqual(e.call('simpanMuatNaik', '', fail, 'x').success, false); assert.strictEqual(bilBaris(e), 0);
  });
}

console.log('\n[Simpan muat naik]');
{
  const e = sedia();
  const fail = [R({ trx_ref: '179731774235847' }), R({ trx_ref: 'S2', kod_bayaran: 'Yuran Koperasi' }), R({ trx_ref: 'S3', trx_time: '10/12/2026 9:00:00 PG' }),
    R({ trx_ref: 'S4', student_id: '110303030303', sum_val: '60.00', caruman_val: '60.00', student_name: 'ADAM BIN ALI' })];
  const r = e.call('simpanMuatNaik', e.tK, fail, 'Pecahan_Bayaran_MRSM.csv');
  test('Hanya baris BARU disimpan (2 daripada 4); yang lain dilangkau', () => {
    assert.strictEqual(r.success, true); assert.strictEqual(r.disimpan, 2); assert.strictEqual(bilBaris(e), 2);
  });
  test('Baris disimpan lengkap: rujukan teks, KP/Maktab ternormal, jenis, jumlah, oleh, status, kumpulan', () => {
    const v = ADA(e).v[1]; assert.strictEqual(v[1], '179731774235847'); assert.strictEqual(typeof v[1], 'string'); assert.strictEqual(v[4], '100101010101'); assert.strictEqual(v[5], 'M0101');
    assert.strictEqual(v[6], 'F1'); assert.strictEqual(v[8], 'CARUMAN'); assert.strictEqual(v[9], 800); assert.strictEqual(v[10], 'MUAT_NAIK'); assert.strictEqual(v[11], 'kerani1'); assert.strictEqual(v[12], 'AKTIF'); assert.ok(v[13]);
    assert.strictEqual(ADA(e).v[2][6], 'F2');
  });
  test('Tab Bayaran dicipta dengan pengepala 18 lajur', () => { assert.strictEqual(ADA(e).v[0].length, 18); assert.strictEqual(ADA(e).v[0][1], 'Rujukan'); assert.strictEqual(ADA(e).v[0][12], 'Status'); });
  test('Audit merekod muat naik (siapa, fail, bilangan, jumlah)', () => {
    const a = e.ss.getSheetByName('Audit').v.filter(x => x[2] === 'MUAT_NAIK_BAYARAN'); assert.strictEqual(a.length, 1); assert.strictEqual(a[0][1], 'kerani1');
    const d = JSON.parse(a[0][5]); assert.strictEqual(d.disimpan, 2); assert.strictEqual(d.fail, 'Pecahan_Bayaran_MRSM.csv'); assert.strictEqual(d.jumlahCaruman, 860);
  });
  test('Tunggakan ALI: Y 900 ditolak RM800 = RM100 (selepas muat naik)', () => {
    const c = e.call('cariPelajarStaf', e.tK, 'ALI BIN'); near(c.hasil[0].status.tunggakanCaruman, 100);
  });
  test('Muat naik fail sama sekali lagi: semua PENDUA, tiada baris baharu, tiada bayaran berganda', () => {
    const lagi = e.call('simpanMuatNaik', e.tK, fail, 'sama.csv'); assert.strictEqual(lagi.success, false); assert.strictEqual(bilBaris(e), 2);
    near(e.call('cariPelajarStaf', e.tK, 'ALI BIN').hasil[0].status.tunggakanCaruman, 100);
  });
  test('Pelayar tidak boleh memaksa baris tidak sah disimpan (disemak semula di pelayan)', () => {
    const e2 = sedia(); const x = e2.call('simpanMuatNaik', e2.tK, [R({ trx_ref: 'T1', kod_bayaran: 'Yuran Koperasi' }), R({ trx_ref: 'T2', trx_time: '01/01/2020 1:00:00 PG' })], 't.csv');
    assert.strictEqual(x.success, false); assert.strictEqual(bilBaris(e2), 0);
  });
  test('Baris amaran nama: tetap disimpan (KP padan), dilaporkan dalam pratonton', () => {
    const e3 = sedia(); const x = e3.call('simpanMuatNaik', e3.tK, [R({ trx_ref: 'N1', student_name: 'NAMA LAIN' })], 'n.csv'); assert.strictEqual(x.disimpan, 1);
  });
}

console.log('\n[Rekod manual]');
{
  const e = sedia(); const P = o => Object.assign({ tab: 'F1', noMaktab: 'M0101', jenis: 'CARUMAN', jumlah: '100', tarikh: '16/12/2026', rujukan: 'RES001', catatan: 'tunai' }, o);
  test('Berjaya: status dikemas kini (Y 900 - 100)', () => {
    const r = e.call('rekodBayaranManual', e.tK, P()); assert.strictEqual(r.success, true); near(r.status.tunggakanCaruman, 800); assert.strictEqual(ADA(e).v[1][10], 'MANUAL');
  });
  test('No. resit berulang ditolak', () => assert.strictEqual(e.call('rekodBayaranManual', e.tK, P()).success, false));
  test('Tarikh pada/sebelum 14 Dis ditolak dengan sebab jelas (tidak akan dikira)', () => {
    const r = e.call('rekodBayaranManual', e.tK, P({ rujukan: 'R2', tarikh: '14/12/2026' })); assert.strictEqual(r.success, false); assert.ok(/selepas 14\/12\/2026/.test(r.message));
  });
  test('Tarikh masa hadapan, jumlah tidak sah, jenis tidak sah, pelajar tiada ditolak', () => {
    assert.strictEqual(e.call('rekodBayaranManual', e.tK, P({ rujukan: 'R3', tarikh: '01/01/2099' })).success, false);
    for (const j of ['0', '-5', 'abc', '', '99999999']) assert.strictEqual(e.call('rekodBayaranManual', e.tK, P({ rujukan: 'R4' + j, jumlah: j })).success, false, j);
    assert.strictEqual(e.call('rekodBayaranManual', e.tK, P({ rujukan: 'R5', jenis: 'LAIN' })).success, false);
    assert.strictEqual(e.call('rekodBayaranManual', e.tK, P({ rujukan: 'R6', noMaktab: 'TIADA' })).success, false);
  });
  test('Bendahari dan ibu bapa tidak boleh merekod', () => {
    assert.strictEqual(e.call('rekodBayaranManual', e.tB, P({ rujukan: 'R7' })).success, false);
    assert.strictEqual(e.call('rekodBayaranManual', e.call('loginIbuBapa', 'F1', 'M0101', '100101010101').token, P({ rujukan: 'R8' })).success, false);
  });
  test('Bayaran yuran menolak Q', () => { const r = e.call('rekodBayaranManual', e.tA, P({ jenis: 'YURAN', jumlah: '5', rujukan: 'Y1' })); near(r.status.tunggakanYuran, 15); });
}

console.log('\n[Batal]');
{
  const e = sedia(); const fail = [R({ trx_ref: 'C1' }), R({ trx_ref: 'C2', student_id: '090202020202', sum_val: '23.00', caruman_val: '23.00' })];
  const s = e.call('simpanMuatNaik', e.tK, fail, 'c.csv');
  const sen = () => e.call('cariPelajarStaf', e.tK, 'M0101').hasil[0].status.tunggakanCaruman;
  const id = () => e.call('bayaranPelajarStaf', e.tK, 'F1', 'M0101').bayaran[0].id;
  test('Sebab batal wajib', () => { assert.strictEqual(e.call('batalBayaran', e.tK, id(), '').success, false); assert.strictEqual(e.call('batalBayaran', e.tK, id(), 'ab').success, false); near(sen(), 100); });
  test('Batal berjaya: tunggakan pulih, baris ditanda BATAL dengan siapa/bila/sebab, direkod dalam Audit', () => {
    const i = id(); assert.strictEqual(e.call('batalBayaran', e.tK, i, 'Bayaran dibuat dua kali').success, true); near(sen(), 900);
    const v = ADA(e).v[1]; assert.strictEqual(v[12], 'BATAL'); assert.strictEqual(v[16], 'kerani1'); assert.strictEqual(v[17], 'Bayaran dibuat dua kali');
    assert.ok(e.ss.getSheetByName('Audit').v.some(x => x[2] === 'BATAL_BAYARAN' && x[3] === i));
  });
  test('Batal dua kali ditolak; id palsu ditolak; baris tidak dipadam (jejak kekal)', () => {
    assert.strictEqual(e.call('batalBayaran', e.tK, 'palsu', 'sebab sah').success, false); assert.strictEqual(bilBaris(e), 2);
    assert.strictEqual(e.call('bayaranPelajarStaf', e.tK, 'F1', 'M0101').bayaran.length, 1);
  });
  test('Selepas dibatal, trx_ref yang sama boleh dimuat naik semula', () => {
    const r = e.call('simpanMuatNaik', e.tK, [R({ trx_ref: 'C1' })], 'c2.csv'); assert.strictEqual(r.disimpan, 1); near(sen(), 100);
  });
  test('Bendahari tidak boleh batal; batal satu kumpulan = Admin sahaja', () => {
    assert.strictEqual(e.call('batalBayaran', e.tB, e.call('bayaranPelajarStaf', e.tK, 'F1', 'M0101').bayaran.find(b => b.status === 'AKTIF').id, 'cubaan sebab').success, false);
    assert.strictEqual(e.call('batalMuatNaik', e.tK, s.kumpulan, 'sebab panjang').success, false);
    const r = e.call('batalMuatNaik', e.tA, s.kumpulan, 'Fail salah dimuat naik'); assert.strictEqual(r.success, true); assert.strictEqual(r.dibatalkan, 1);
    near(e.call('cariPelajarStaf', e.tK, 'M0102').hasil[0].status.tunggakanCaruman, 123);
  });
}

console.log('\n[Carian staf]');
{
  const e = sedia();
  test('Carian < 3 aksara ditolak; carian nama, No. Maktab dan No. KP berfungsi; KP disorok', () => {
    assert.strictEqual(e.call('cariPelajarStaf', e.tK, 'al').success, false);
    assert.strictEqual(e.call('cariPelajarStaf', e.tK, 'siti').hasil[0].noMaktab, 'M0102');
    assert.strictEqual(e.call('cariPelajarStaf', e.tK, 'm0201').hasil[0].nama, 'ADAM BIN ALI');
    const r = e.call('cariPelajarStaf', e.tK, '090202-02-0202'); assert.strictEqual(r.hasil[0].noMaktab, 'M0102'); assert.ok(JSON.stringify(r).indexOf('090202020202') < 0);
  });
  test('Bendahari boleh baca; ibu bapa dan tanpa token tidak boleh', () => {
    assert.strictEqual(e.call('cariPelajarStaf', e.tB, 'siti').success, true);
    assert.strictEqual(e.call('cariPelajarStaf', e.call('loginIbuBapa', 'F1', 'M0101', '100101010101').token, 'siti').success, false);
    assert.strictEqual(e.call('cariPelajarStaf', '', 'siti').success, false); assert.strictEqual(e.call('bayaranPelajarStaf', '', 'F1', 'M0101').success, false);
  });
  test('Ibu bapa nampak bayaran yang dimuat naik dalam status mereka', () => {
    e.call('simpanMuatNaik', e.tK, [R({ trx_ref: 'P1', sum_val: '300.00', caruman_val: '300.00' })], 'p.csv');
    const r = e.call('statusSaya', e.call('loginIbuBapa', 'F1', 'M0101', '100101010101').token); near(r.status.tunggakanCaruman, 600); assert.strictEqual(r.bayaran.length, 1);
  });
}

console.log('\n' + lulus + ' lulus, ' + gagal + ' gagal');
process.exit(gagal ? 1 : 0);
