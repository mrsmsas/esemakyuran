const assert = require('assert');
const { bina } = require('./gas-mock');
let lulus = 0, gagal = 0;
function test(nama, fn) { try { fn(); lulus++; console.log('  ✓ ' + nama); } catch (e) { gagal++; console.log('  ✗ ' + nama + '\n      ' + (e.message || e).split('\n')[0]); } }
const kira = (h, re) => (h.match(re) || []).length;

function sedia() {
  const e = bina({ akses: 'ON' });
  const f1 = e.ss.getSheetByName('F1'); f1.v[1][10] = 80; f1.v[1][16] = 20; f1.v[1][24] = 200; f1.v[1][4] = 'ACC-1'; f1.v[1][9] = 'EN. GURU A';   // ALI: K 80, Q 20, Y 200
  f1.v[2][24] = 50;                                                                                                                                  // SITI: Y 50, K kosong
  const tok = (u, p) => e.call('loginStaf', u, p).token;
  e.tA = tok('admin1', 'kataLamaTeksBiasa'); e.tK = tok('kerani1', 'kerani-pass-1'); e.tB = tok('bendahari1', 'bendahari-pass-1');
  e.items = [{ tab: 'F1', noMaktab: 'M0101' }, { tab: 'F1', noMaktab: 'M0102' }];
  return e;
}

console.log('\n[Surat notis]');
{
  const e = sedia(), ib = e.call('loginIbuBapa', 'F1', 'M0101', '100101010101').token;
  const r = e.call('suratSaya', ib);
  test('Ibu bapa mendapat surat anak sendiri sahaja: nama, homeroom, no. akaun, jumlah', () => {
    assert.strictEqual(r.success, true); assert.strictEqual(r.bil, 1);
    assert.ok(r.html.includes('ALI BIN ABU') && r.html.includes('EN. GURU A') && r.html.includes('ACC-1'));
    assert.ok(r.html.includes('200.00') && r.html.includes('20.00') && r.html.includes('220.00'));
    assert.ok(!r.html.includes('SITI') && !r.html.includes('M0102'));
  });
  test('Wording surat dikekalkan; tarikh akhir bayar boleh diubah dalam Tetapan', () => {
    assert.ok(r.html.includes('NOTIS TUNGGAKAN BAYARAN YURAN PELAJAR') && r.html.includes('<b>sebelum 1 Januari 2027</b>') && r.html.includes('www.bayar.maraeps.my'));
    e.ss.getSheetByName('Tetapan').appendRow(['TARIKH_AKHIR_BAYAR', '31 Januari 2027']);
    assert.ok(e.call('suratSaya', ib).html.includes('<b>sebelum 31 Januari 2027</b>'));
  });
  test('Tarikh surat dalam bahasa Melayu penuh (20 Disember 2026)', () => assert.ok(r.html.includes('20 Disember 2026')));
  test('Satu surat = satu blok, ditanda akhir; A4 portrait', () => { assert.strictEqual(kira(r.html, /class="surat/g), 1); assert.ok(r.html.includes('class="surat akhir"') && r.html.includes('size:A4 portrait')); });
  test('Surat tidak mengandungi No. KP', () => assert.ok(!r.html.includes('100101010101')));
  test('Token palsu / token staf / akses ditutup ditolak', () => {
    assert.strictEqual(e.call('suratSaya', 'palsu').success, false); assert.strictEqual(e.call('suratSaya', e.tK).success, false);
    e.call('tetapAksesIbuBapa', e.tA, false); const x = e.call('suratSaya', ib); assert.strictEqual(x.success, false); assert.ok(/ditutup sementara/.test(x.message));
  });
  test('Nama berniat jahat di-escape (tiada tag HTML disuntik)', () => {
    const e2 = sedia(); e2.ss.getSheetByName('F1').v[1][0] = '<script>alert(1)</script>&"X'; const h = e2.call('suratStaf', e2.tK, [e2.items[0]]).html;
    assert.ok(!h.includes('<script>alert') && h.includes('&lt;script&gt;alert(1)&lt;/script&gt;&amp;&quot;X'));
  });
}

console.log('\n[Surat berkelompok]');
{
  const e = sedia();
  test('Dua pelajar = dua surat; hanya yang terakhir bertanda akhir; pendua dibuang; tidak dijumpai dilaporkan', () => {
    const r = e.call('suratStaf', e.tK, e.items.concat([e.items[0], { tab: 'F1', noMaktab: 'TIADA' }, { tab: 'F9', noMaktab: 'M0101' }]));
    assert.strictEqual(r.success, true); assert.strictEqual(r.bil, 2); assert.strictEqual(kira(r.html, /<div class="surat/g), 2); assert.strictEqual(kira(r.html, /class="surat akhir"/g), 1);
    assert.deepStrictEqual(r.tidakJumpa, ['TIADA', 'M0101']);
    assert.ok(r.html.includes('ALI BIN ABU') && r.html.includes('SITI BINTI HASSAN'));
  });
  test('Kosong, terlalu banyak (>200) dan semua tak sah ditolak', () => {
    assert.strictEqual(e.call('suratStaf', e.tK, []).success, false);
    assert.strictEqual(e.call('suratStaf', e.tK, new Array(201).fill(e.items[0])).success, false);
    assert.strictEqual(e.call('suratStaf', e.tK, [{ tab: 'F1', noMaktab: 'TIADA' }]).success, false);
    assert.strictEqual(e.call('suratStaf', e.tK, 'bukan senarai').success, false);
  });
  test('Admin dan Kerani boleh; Bendahari, ibu bapa dan tanpa token tidak boleh cetak surat', () => {
    assert.strictEqual(e.call('suratStaf', e.tA, e.items).success, true);
    assert.strictEqual(e.call('suratStaf', e.tB, e.items).success, false);
    assert.strictEqual(e.call('suratStaf', e.call('loginIbuBapa', 'F1', 'M0101', '100101010101').token, e.items).success, false);
    assert.strictEqual(e.call('suratStaf', '', e.items).success, false);
  });
  test('Cetakan direkod dalam Audit', () => assert.ok(e.ss.getSheetByName('Audit').v.some(x => x[2] === 'CETAK_SURAT' && x[1] === 'kerani1')));
  test('Jumlah dalam surat mengikut peraturan bulanan (Jan 2027: Y 200 + K 80 = 280)', () => {
    e.setMasa(new Date(2027, 0, 20, 10)); const h = e.call('suratStaf', e.tK, [e.items[0]]).html; assert.ok(h.includes('280.00') && h.includes('300.00'));
  });
}

console.log('\n[Kad rekod bayaran]');
{
  const e = sedia(); e.setMasa(new Date(2027, 0, 20, 10));
  e.ss.getSheetByName('F1').v[1][24] = 0; e.ss.getSheetByName('F1').v[1][16] = 0;
  const bayar = e.call('rekodBayaranManual', e.tK, { tab: 'F1', noMaktab: 'M0101', jenis: 'CARUMAN', jumlah: '480', tarikh: '10/01/2027', rujukan: 'RES-480' });
  const k = e.call('kadStaf', e.tK, [e.items[0]]);
  test('Contoh pemilik: RM480, K=80 -> baris Jan–Jun 2027 dengan tarikh, resit dan RM80', () => {
    assert.strictEqual(bayar.success, true); assert.strictEqual(k.success, true);
    ['Jan 2027', 'Feb 2027', 'Mac 2027', 'Apr 2027', 'Mei 2027', 'Jun 2027'].forEach(b => assert.ok(k.html.includes('<td>' + b + '</td>'), b));
    assert.strictEqual(kira(k.html, /10\/01\/2027/g), 6); assert.strictEqual(kira(k.html, /RES-480/g), 6); assert.ok(k.html.includes('Caruman dibayar sehingga: <b>Jun 2027</b>'));
  });
  test('Satu tahun = 11 baris bulan (Jan–Nov); bulan belum bayar kosong; A4 landskap', () => {
    assert.strictEqual(kira(k.html, /<td>(Jan|Feb|Mac|Apr|Mei|Jun|Jul|Ogo|Sep|Okt|Nov) 2027<\/td>/g), 11); assert.ok(!k.html.includes('<td>Dis 2027</td>')); assert.ok(k.html.includes('size:A4 landscape'));
  });
  test('Maklumat pelajar dan angka asas (Y, Q pada 14/12/2026) dipaparkan; baki tunggakan 0', () => {
    assert.ok(k.html.includes('ALI BIN ABU') && k.html.includes('M0101') && k.html.includes('100101010101') && k.html.includes('(Y)') && k.html.includes('(Q)') && k.html.includes('14/12/2026'));
    assert.ok(k.html.includes('Tunggakan caruman: <b>RM 0.00</b>'));
  });
  test('Bayaran separa ditanda; kad pelajar tanpa K menunjukkan nota, bukan jadual', () => {
    e.call('rekodBayaranManual', e.tK, { tab: 'F1', noMaktab: 'M0101', jenis: 'CARUMAN', jumlah: '20', tarikh: '12/01/2027', rujukan: 'RES-20' });
    assert.ok(e.call('kadStaf', e.tK, [e.items[0]]).html.includes('(separa)'));
    assert.ok(e.call('kadStaf', e.tK, [e.items[1]]).html.includes('Kadar caruman sebulan belum ditetapkan'));
  });
  test('Bendahari boleh papar kad (baca sahaja); ibu bapa/tanpa token tidak', () => {
    assert.strictEqual(e.call('kadStaf', e.tB, e.items).success, true);
    assert.strictEqual(e.call('kadStaf', e.call('loginIbuBapa', 'F1', 'M0101', '100101010101').token, e.items).success, false); assert.strictEqual(e.call('kadStaf', '', e.items).success, false);
  });
  test('Dua kad = dua blok, satu bertanda akhir', () => { const h = e.call('kadStaf', e.tK, e.items).html; assert.strictEqual(kira(h, /<div class="kad/g), 2); assert.strictEqual(kira(h, /class="kad akhir"/g), 1); });
  test('Nama di-escape pada kad', () => { e.ss.getSheetByName('F1').v[1][0] = '<b onmouseover=x>N'; assert.ok(!e.call('kadStaf', e.tK, [e.items[0]]).html.includes('<b onmouseover')); });
}

console.log('\n' + lulus + ' lulus, ' + gagal + ' gagal');
process.exit(gagal ? 1 : 0);
