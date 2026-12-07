// Ujian hujung-ke-hujung: pelayar sebenar (Playwright) -> kod pelayan sebenar (*.gs) -> Sheets tiruan
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), assert = require('assert');
const { build, PW, Z, X } = require('./fixtures');

const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const html = rd('Login.html').replace("<?!= include('Stylesheet'); ?>", rd('Stylesheet.html')).replace("<?!= include('Admin'); ?>", rd('Admin.html'));
const out = process.argv[2] || '/tmp';
fs.writeFileSync(path.join(out, 'eyuran-e2e.html'), html);

let pass = 0, bad = 0;
const ok = (n) => { pass++; console.log('  ✓ ' + n); };
const ko = (n, e) => { bad++; console.log('  ✗ ' + n + '\n      ' + String(e.message || e).split('\n')[0]); };
async function step(n, fn) { try { await fn(); ok(n); } catch (e) { ko(n, e); } }

(async () => {
  const env = build(); env.call('sediakanSistem');
  const browser = await chromium.launch();
  const jsErrors = [];
  async function newPage() {
    const p = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    p.on('pageerror', e => jsErrors.push(e.message));
    p.on('dialog', d => { p.lastDialog = d.message(); return d.type() === 'prompt' ? d.accept('silap taip') : d.accept(); });
    await p.exposeFunction('__srv', async (fn, args) => {
      try { const r = env.call(fn, ...args); return { ok: true, v: r === undefined ? null : JSON.parse(JSON.stringify(r)) }; }
      catch (e) { return { ok: false, m: e.message }; }
    });
    await p.addInitScript(() => {
      window.__dl = []; window.__print = 0; window.print = () => { window.__print++; };
      const mk = (okF, failF) => new Proxy({}, { get: (_, fn) => {
        if (fn === 'withSuccessHandler') return f => mk(f, failF);
        if (fn === 'withFailureHandler') return f => mk(okF, f);
        return (...a) => { window.__srv(fn, a).then(r => r.ok ? okF(r.v) : failF({ message: r.m })); };
      } });
      window.google = { script: { run: mk(() => {}, () => {}) } };
      URL.createObjectURL = () => 'blob:x'; URL.revokeObjectURL = () => {};
      HTMLAnchorElement.prototype.click = function () { if (this.download) window.__dl.push(this.download); };
    });
    await p.goto('file://' + path.join(out, 'eyuran-e2e.html'));
    return p;
  }
  const rows = p => p.$$eval('#tableWrap tr', r => r.length - 1);
  const find = (env, tab, m) => { const v = env.ss.getSheetByName(tab).getDataRange().getValues(); for (let i = 1; i < v.length; i++) if (v[i][3] === m) return i + 1; return -1; };
  const loginStaff = async (p, u) => {
    await p.click('#tabAdmin'); await p.fill('#adminUser', u); await p.fill('#adminPass', PW); await p.click('#adminLoginForm button');
    await p.waitForSelector('#adminDashboard:not(.hidden)'); await p.waitForSelector('#tableWrap table');
  };

  // ---------------- IBU BAPA ----------------
  console.log('\n[Ibu bapa]');
  let p = await newPage();
  await step('Senarai tingkatan dimuat dinamik (F1–F5)', async () => { await p.waitForFunction(() => document.querySelectorAll('#tingkatanSelect option').length === 6); });
  await step('Log masuk ibu bapa: maklumat & jadual tunggakan mengikut tahun pengepala', async () => {
    await p.selectOption('#tingkatanSelect', 'F5'); await p.fill('#idInput', 'M0502'); await p.fill('#kpInput', '100000-00-0002'); await p.click('#parentLoginForm button');
    await p.waitForSelector('#parentDashboard:not(.hidden)');
    const t = await p.textContent('#parentDashboard');
    assert.ok(t.includes('BAKAR BIN ALI') && t.includes('2022') && t.includes('2026') && t.includes('RM 880.00') && t.includes('RM 120.00'));
  });
  await step('Ibu bapa muat turun notis PDF', async () => { await p.click('text=Jana Notis PDF'); await p.waitForFunction(() => window.__dl.length === 1); });
  await step('Maklumat salah ditolak dengan mesej', async () => {
    await p.reload(); await p.waitForFunction(() => document.querySelectorAll('#tingkatanSelect option').length === 6);
    await p.selectOption('#tingkatanSelect', 'F5'); await p.fill('#idInput', 'M0502'); await p.click('#parentLoginForm button');
    await p.waitForSelector('#loginMsg.error'); assert.ok((await p.textContent('#loginMsg')).includes('No. Kad Pengenalan'), 'KP wajib');
    await p.fill('#kpInput', '999999999999'); await p.click('#parentLoginForm button');
    await p.waitForFunction(() => /tidak sepadan/.test(document.getElementById('loginMsg').textContent));
    assert.strictEqual(await p.$eval('#kpInput', e => e.type), 'password');
  });
  await p.close();

  // ---------------- KERANI ----------------
  console.log('\n[Kerani — key-in bayaran & cetak]');
  p = await newPage();
  await loginStaff(p, 'kerani1');
  await step('Tab Admin-sahaja & butang Sunting disembunyikan untuk Kerani', async () => {
    for (const v of ['pelajar', 'naik', 'tetapan']) assert.strictEqual(await p.$eval(`.navtab[data-v=${v}]`, e => getComputedStyle(e).display), 'none', v);
    assert.strictEqual(await p.$eval('.navtab[data-v=lejar]', e => getComputedStyle(e).display !== 'none'), true);
    assert.strictEqual(await p.$$eval('#tableWrap .admin-only', els => els.filter(e => getComputedStyle(e).display !== 'none').length), 0);
  });
  await step('Penapis lalai "ada tunggakan" memaparkan 5 pelajar; status/kelas/jenis/minimum menapis', async () => {
    assert.strictEqual(await rows(p), 5);
    await p.selectOption('#statusFilter', ''); assert.strictEqual(await rows(p), 7);
    await p.selectOption('#statusFilter', 'ada'); await p.selectOption('#jenisFilter', 'kedua'); assert.strictEqual(await rows(p), 1);   // hanya CHE ada caruman + pendaftaran
    await p.selectOption('#jenisFilter', ''); await p.fill('#minFilter', '800'); assert.strictEqual(await rows(p), 2);
    await p.fill('#minFilter', ''); await p.selectOption('#kelasFilter', '4 NILAM'); assert.strictEqual(await rows(p), 2);
    await p.click('text=Set Semula Penapis'); assert.strictEqual(await rows(p), 5);
  });
  await step('Rekod bayaran: pelan peruntukan dipaparkan (tunggakan lama dahulu) & jadual dikemas kini serta-merta', async () => {
    await p.fill('#searchInput', 'M0502'); assert.strictEqual(await rows(p), 1);
    await p.click('#tableWrap >> text=Rekod'); await p.fill('#jumlahBayaran', '100');
    assert.ok((await p.textContent('#payPlan')).includes('RM 100.00 ke tunggakan lama'), await p.textContent('#payPlan'));
    await p.fill('#noResit', 'R100'); await p.fill('#tarikhBayaran', '2026-11-20'); await p.click('#btnPay');
    await p.waitForFunction(() => !document.getElementById('paymentModal').classList.contains('show'));
    const t = await p.textContent('#tableWrap'); assert.ok(t.includes('RM 880.00') && t.includes('RM 900.00'), t);   // baki semasa kekal 880; tunggakan caruman 1000 -> 900
  });
  await step('Bayaran besar: sebahagian ke tunggakan lama, selebihnya ke tahun semasa; lebihan minta pengesahan', async () => {
    await p.click('#tableWrap >> text=Rekod'); await p.fill('#jumlahBayaran', '1000');
    assert.ok((await p.textContent('#payPlan')).includes('RM 20.00') && (await p.textContent('#payPlan')).includes('RM 980.00'));
    await p.click('#btnPay');   // dialog confirm (lebihan) auto-diterima
    await p.waitForFunction(() => !document.getElementById('paymentModal').classList.contains('show'));
    assert.ok((await p.textContent('#tableWrap')).includes('Tiada pelajar sepadan'), 'tiada tunggakan lagi: hilang daripada penapis lalai');
    await p.selectOption('#statusFilter', ''); assert.ok((await p.textContent('#tableWrap')).includes('RM -100.00'));
  });
  await step('Lejar: satu bayaran = satu baris; Kerani menyunting jumlah (dikira semula) & membatal', async () => {
    await p.click('.navtab[data-v=lejar]'); await p.waitForSelector('#lejarWrap table');
    assert.strictEqual(await p.$$eval('#lejarWrap tr', r => r.length - 1), 2);
    assert.ok((await p.textContent('#lejarWrap')).includes('Tunggakan lama RM 20.00 + Semasa RM 980.00'));
    // sunting bayaran terkini (RM1000) -> RM500: 20 lama + 480 semasa
    await p.click('#lejarWrap >> text=Sunting >> nth=0'); await p.fill('#le_jumlah', '500'); await p.fill('#le_resit', 'R500'); await p.click('#lejarEditModal >> text=Simpan');
    await p.waitForFunction(() => !document.getElementById('lejarEditModal').classList.contains('show'));
    await p.waitForFunction(() => document.getElementById('lejarWrap').textContent.includes('Semasa RM 480.00'));
    assert.ok((await p.textContent('#lejarWrap')).includes('R500'));
    await p.click('#lejarWrap >> text=Batal >> nth=0');       // batal bayaran RM500 (prompt auto-diisi)
    await p.waitForFunction(() => document.querySelectorAll('#lejarWrap tr').length === 2);
    await p.click('.navtab[data-v=senarai]'); await p.waitForFunction(() => document.getElementById('tableWrap').textContent.includes('RM 900.00'));
    assert.ok((await p.textContent('#tableWrap')).includes('RM 880.00'));
    await p.selectOption('#statusFilter', 'ada');
  });
  await step('Lejar: pilih semua / kosongkan, tapis ikut jenis & status dibatalkan', async () => {
    await p.click('.navtab[data-v=lejar]'); await p.waitForSelector('#lejarWrap table'); await p.click('#view-lejar button:has-text("Pilih Semua")'); assert.ok((await p.textContent('#lejarInfo')).includes('Dipilih: 1'));
    await p.click('#view-lejar button:has-text("Kosongkan")'); assert.ok((await p.textContent('#lejarInfo')).includes('Dipilih: 0'));
    await p.selectOption('#lejarStatus', 'BATAL'); await p.waitForFunction(() => document.querySelectorAll('#lejarWrap .badge-owe').length === 2);
    await p.selectOption('#lejarJenis', 'YURAN'); await p.waitForFunction(() => /Tiada rekod/.test(document.getElementById('lejarWrap').textContent));
    await p.selectOption('#lejarJenis', ''); await p.selectOption('#lejarStatus', 'AKTIF'); await p.click('.navtab[data-v=senarai]');
  });
  await step('Lejar: cari pelajar yang belum ada bayaran -> butang Rekod Bayaran -> bayaran terus muncul dalam Lejar', async () => {
    await p.click('.navtab[data-v=lejar]'); await p.fill('#lejarQ', 'M0402');
    await p.waitForFunction(() => /Tiada bayaran direkod lagi/.test(document.getElementById('lejarWrap').textContent));
    assert.ok((await p.textContent('#lejarWrap')).includes('MISMATCH BIN X'));
    await p.click('#lejarWrap >> text=Rekod Bayaran'); await p.waitForSelector('#paymentModal.show');
    await p.fill('#jumlahBayaran', '50'); await p.fill('#noResit', 'R402'); await p.click('#btnPay');
    await p.waitForFunction(() => !document.getElementById('paymentModal').classList.contains('show'));
    await p.waitForFunction(() => document.getElementById('lejarWrap').textContent.includes('R402'));
    await p.fill('#lejarQ', ''); await p.click('.navtab[data-v=senarai]');
  });
  await step('Yuran pendaftaran dibayar dari modal (senarai tempoh menunjukkan baki)', async () => {
    await p.fill('#searchInput', 'M0401'); await p.click('#tableWrap >> text=Rekod'); await p.selectOption('#jenisBayaran', 'TGR_YURAN');
    assert.ok((await p.textContent('#tahunTunggakan')).includes('2026 — baki RM 60.00'));
    await p.fill('#jumlahBayaran', '20'); await p.click('#btnPay'); await p.waitForFunction(() => !document.getElementById('paymentModal').classList.contains('show'));
    assert.ok((await p.textContent('#tableWrap')).includes('RM 40.00'));
    await p.fill('#searchInput', '');
  });
  await step('Cetak surat berkelompok: pilih yang ada tunggakan -> 1 fail PDF, 5 surat', async () => {
    await p.fill('#searchInput', ''); await p.click('text=Pilih Yang Ada Tunggakan'); assert.ok((await p.textContent('#btnBulk')).includes('(5)'), await p.textContent('#btnBulk'));
    await p.click('#btnBulk'); await p.waitForFunction(() => /^Selesai/.test(document.getElementById('bulkProgress').textContent), null, { timeout: 15000 });
    assert.ok((await p.textContent('#bulkProgress')).includes('5 surat dijana dalam 1 fail'));
    assert.strictEqual(((env.state.lastHtml.match(/class="surat/g)) || []).length, 5);
    assert.ok(await p.evaluate(() => window.__dl.some(n => /^Notis_Tunggakan_.*\.pdf$/.test(n))));
  });
  await step('Cetak Kad Rekod: PRATONTON dahulu; cetak hanya bila ditekan; kandungan kad betul', async () => {
    const t2 = env.call('loginAdmin', 'kerani2', PW).token;
    assert.ok(env.call('rekodBayaran', t2, 'F1', 'M0101', 'CARUMAN', '', 80, '', true, '2026-11-20', 'R100').success);
    assert.strictEqual(await p.inputValue('#kadKiri'), '2025'); assert.strictEqual(await p.inputValue('#kadKanan'), '2026');
    await p.click('text=Kosongkan Pilihan'); await p.fill('#searchInput', 'M0101'); await p.click('text=Pilih Semua Dipaparkan'); assert.ok((await p.textContent('#btnKad')).includes('(1)'));
    await p.click('#btnKad'); await p.waitForSelector('#kadPreview.show');
    assert.strictEqual(await p.evaluate(() => window.__print), 0, 'belum dicetak: hanya pratonton');
    assert.strictEqual(await p.$$eval('#kadPrevBody .kad', e => e.length), 1);
    const pv = await p.textContent('#kadPrevBody');
    for (const x of ['REKOD BAYARAN YURAN PERSEKOLAHAN', 'FARID BIN HAMID', '100000-00-0007', 'TAHUN : 2025', 'TAHUN : 2026', 'DISEMBER', '20/11/2026', 'R100', 'WANG CARUMAN']) assert.ok(pv.includes(x), 'tiada: ' + x);
    assert.strictEqual(await p.$$eval('#kadPrevBody .kt', e => e.length), 2); assert.strictEqual(await p.$$eval('#kadPrevBody .kt tr', e => e.length), 30);
    await p.screenshot({ path: path.join(out, 'kad-preview.png') });
    await p.click('#kadPreview >> text=Cetak / Simpan PDF'); await p.waitForFunction(() => window.__print === 1);
    assert.strictEqual(await p.$$eval('#printArea .kad', e => e.length), 1);
    await p.emulateMedia({ media: 'print' });
    assert.strictEqual(await p.$eval('#adminDashboard', e => getComputedStyle(e).display), 'none', 'panel disembunyi semasa cetak');
    assert.strictEqual(await p.$eval('#kadPreview', e => getComputedStyle(e).display), 'none', 'pratonton disembunyi semasa cetak');
    assert.strictEqual(await p.$eval('#printArea', e => getComputedStyle(e).display), 'block');
    await p.pdf({ path: path.join(out, 'kad.pdf'), preferCSSPageSize: true });
    await p.emulateMedia({ media: 'screen' });
    await p.click('#kadPreview >> text=Tutup'); assert.strictEqual(await p.$eval('#kadPrevBody', e => e.innerHTML), '');
    await p.fill('#searchInput', '');
  });
  await step('Kad dari Lejar: pilih bayaran -> kad pelajar berkenaan dipratonton', async () => {
    await p.click('.navtab[data-v=lejar]'); await p.waitForSelector('#lejarWrap table'); await p.click('#view-lejar button:has-text("Pilih Semua")');
    assert.ok(Number((await p.textContent('#btnLejarKad')).match(/\((\d+)\)/)[1]) >= 2);
    await p.click('#btnLejarKad'); await p.waitForSelector('#kadPreview.show'); assert.ok((await p.$$eval('#kadPrevBody .kad', e => e.length)) >= 2);
    await p.click('#kadPreview >> text=Tutup'); await p.click('.navtab[data-v=senarai]');
  });
  await step('Tukar kata laluan sendiri berfungsi', async () => {
    await p.click('#adminDashboard .header-bar >> text=Kata Laluan'); await p.fill('#pw_lama', PW); await p.fill('#pw_baru', 'KataBaruKerani9'); await p.click('#pwModal >> text=Simpan');
    await p.waitForSelector('#pwMsg.success'); assert.ok(env.call('loginAdmin', 'kerani1', 'KataBaruKerani9').success);
  });
  await p.close();

  // ---------------- ADMIN ----------------
  console.log('\n[Admin — pelajar, import, naik tingkatan]');
  p = await newPage();
  await loginStaff(p, 'admin1');
  await step('Admin nampak semua tab & butang Sunting', async () => {
    for (const v of ['pelajar', 'naik', 'tetapan']) assert.strictEqual(await p.$eval(`.navtab[data-v=${v}]`, e => getComputedStyle(e).display !== 'none'), true, v);
    assert.ok((await p.$$eval('#tableWrap .admin-only', els => els.filter(e => getComputedStyle(e).display !== 'none').length)) > 0);
    await p.screenshot({ path: path.join(out, 'ui-sisi-desktop.png') });
    await p.click('#adminNav .grp-h >> nth=1'); await p.screenshot({ path: path.join(out, 'ui-sisi-lipat.png') }); await p.click('#adminNav .grp-h >> nth=1');
    await p.fill('#navCari', 'naik'); assert.strictEqual(await p.$$eval('#adminNav .navtab', els => els.filter(e => e.offsetParent).length), 1); await p.fill('#navCari', '');
    await p.setViewportSize({ width: 390, height: 800 }); await p.screenshot({ path: path.join(out, 'ui-sisi-telefon.png') });
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'tiada tatal mendatar pada telefon');
    await p.click('.menu-btn'); await p.waitForTimeout(300); await p.screenshot({ path: path.join(out, 'ui-sisi-telefon-menu.png') });
    await p.click('#adminNav .navtab[data-v=lejar]'); assert.strictEqual(await p.$eval('#adminDashboard', e => e.classList.contains('side-open')), false);
    assert.strictEqual(await p.$eval('#viewTitle', e => e.textContent), 'Lejar Bayaran'); await p.evaluate(() => nav('senarai'));
    await p.setViewportSize({ width: 1300, height: 900 });
  });
  await step('Sunting pelajar: kelas & guru berubah dan penapis kelas dikemas kini', async () => {
    await p.fill('#searchInput', 'M0101'); await p.click('#tableWrap >> text=Sunting'); await p.fill('#e_kelas', '2 BERLIAN'); await p.fill('#e_guru', 'cikgu baru');
    await p.click('#editModal >> text=Simpan'); await p.waitForFunction(() => !document.getElementById('editModal').classList.contains('show'));
    assert.ok((await p.textContent('#tableWrap')).includes('2 BERLIAN')); assert.ok((await p.$$eval('#kelasFilter option', o => o.map(x => x.value))).includes('2 BERLIAN'));
    await p.fill('#searchInput', '');
  });
  await step('Tetapan: senarai pilihan kadar (dari data sedia ada) boleh ditambah', async () => {
    await p.click('.navtab[data-v=tetapan]'); await p.waitForFunction(() => document.getElementById('t_bulan').value === '11');
    assert.strictEqual(await p.inputValue('#t_pilihan'), '60, 80, 100');
    await p.fill('#t_pilihan', '60, 70, 80, 100');
    await p.click('text=Simpan Tetapan'); await p.waitForSelector('#tetMsg.success');
    assert.strictEqual(JSON.stringify(env.call('getPilihanKadar', env.call('loginAdmin', 'admin1', PW).token)), '[60,70,80,100]');
    await p.waitForFunction(() => [...document.querySelectorAll('#a_kadar option')].some(o => o.value === '70'));
  });
  await step('Tetapan: yuran pendaftaran tetap boleh disimpan', async () => {
    assert.strictEqual(await p.inputValue('#t_yuran'), '0');
    await p.fill('#t_yuran', '120'); await p.click('text=Simpan Tetapan'); await p.waitForSelector('#tetMsg.success');
    assert.strictEqual(env.call('getTetapan', env.call('loginAdmin', 'admin1', PW).token).yuranPendaftaran, 120);
    await p.fill('#t_yuran', '0'); await p.click('text=Simpan Tetapan'); await p.waitForSelector('#tetMsg.success');
    assert.strictEqual(env.call('getTetapan', env.call('loginAdmin', 'admin1', PW).token).yuranPendaftaran, 0);
  });
  await step('Pengguna: senarai, tambah Kerani baharu, log masuk berjaya', async () => {
    await p.waitForSelector('#userWrap table'); assert.ok((await p.$$eval('#userWrap tr', r => r.length - 1)) >= 4);
    await p.fill('#u_nama', 'Kerani Tiga'); await p.fill('#u_user', 'kerani3'); await p.fill('#u_pw', 'RahsiaKerani3'); await p.click('text=Simpan Pengguna');
    await p.waitForSelector('#userMsg.success'); assert.ok(env.call('loginAdmin', 'kerani3', 'RahsiaKerani3').success);
  });
  await step('Import: templat dimuat turun; baris bermasalah dilapor & butang Import dikunci', async () => {
    await p.click('.navtab[data-v=pelajar]'); await p.click('text=Muat turun templat CSV'); await p.waitForFunction(() => window.__dl.some(n => /templat/.test(n)));
    const csv = 'NAMA,NO. KP,NO. MAKTAB,NO. AKAUN,TINGKATAN,KELAS,GURU HOMEROOM\nBudi Baru,200101010101,AK270001,111,1,1 NILAM,cikgu x\nSalah KP,123,AK270002,222,1,1 NILAM,cikgu x\nPendua,200101010103,M0501,333,1,1 NILAM,cikgu x\n';
    await p.fill('#impText', csv); await p.click('#view-pelajar button:has-text("Semak")');
    await p.waitForSelector('#impResult table'); const t = await p.textContent('#impResult');
    assert.ok(t.includes('12 digit') && t.includes('sudah wujud')); assert.ok(await p.$eval('#btnImport', b => b.disabled));
  });
  await step('Import sah (tampal dari Excel, pemisah tab): berjaya & pelajar baharu muncul dengan kadar dipilih', async () => {
    const tsv = 'NAMA\tNO. KP\tNO. MAKTAB\tNO. AKAUN\tTINGKATAN\tKELAS\tGURU HOMEROOM\tKADAR CARUMAN SEBULAN\tYURAN PENDAFTARAN\nBudi Baru\t200101010101\tAK270001\t111\t1\t1 NILAM\tcikgu x\t70\t100\nSiti Baru\t200101010102\tAK270002\t222\t1\t1 NILAM\tcikgu x\t70\t100\n';
    await p.fill('#impText', tsv); await p.click('#view-pelajar button:has-text("Semak")'); await p.waitForFunction(() => !document.getElementById('btnImport').disabled);
    await p.click('#btnImport'); await p.waitForFunction(() => document.getElementById('impResult').textContent.includes('berjaya diimport'));
    assert.strictEqual(env.ss.getSheetByName('F1').getLastRow(), 4);
    assert.strictEqual(env.ss.getSheetByName('F1').cell(3, 11), 70); assert.strictEqual(env.ss.getSheetByName('F1').cell(3, Z), 770);
  });
  await step('Muat naik transaksi: mod wajib dipilih; pratonton padan/pilih/tolak; pilih pelajar; simpan SEJARAH; baki tidak berubah', async () => {
    await p.click('.navtab[data-v=lejar]'); await p.waitForSelector('#mnSejarah');
    const csv = 'No Rujukan Transaksi,Masa Transaksi,Kod Pusat,Jenis Bayaran,No IC Pelajar,Tingkatan Pelajar,Kategori Pelajar,Nilai Bayaran (RM),Nama Pelajar,MRSM,Nilai Nominal Wang Caruman (RM)\n' +
      'E1,5/01/2026 9:00:00 PG,178,Wang Caruman,100000000005,3,,100,DAUD BIN OMAR,MRSM SAS,100\nE2,6/01/2026 9:00:00 PG,178,Wang Caruman,100000009999,3,,50,DAUD BIN OMA,MRSM SAS,50\nE3,7/01/2026 9:00:00 PG,178,Wang Caruman,999999999999,3,,70,ZULKIFLI ZZZ,MRSM SAS,70\n';
    await p.setInputFiles('#mnFail', { name: 'BAYARAN WC-T3.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
    await p.click('#btnMnSemak'); await p.waitForFunction(() => /pilih jenis/.test(document.getElementById('mnResult').textContent));
    await p.check('input[name=mnMod][value=SEJARAH]'); await p.click('#btnMnSemak');
    await p.waitForSelector('#mnResult .mnPilih'); const t = await p.textContent('#mnResult');
    const tt = t.replace(/\s+/g, ' '); assert.ok(tt.includes('3 transaksi dibaca') && tt.includes('1 padan') && tt.includes('1 perlu pilih') && tt.includes('1 ditolak'), tt);
    assert.ok(t.includes('tidak dijumpai'));
    await p.selectOption('#mnResult .mnPilih', 'F3|M0301'); await p.click('#btnMnSimpan');
    await p.waitForFunction(() => /dimasukkan sebagai sejarah/.test(document.getElementById('mnResult').textContent));
    await p.waitForSelector('#mnSejarah table'); assert.ok((await p.textContent('#mnSejarah')).includes('Sejarah'));
    assert.strictEqual(env.ss.getSheetByName('Sejarah Bayaran').getLastRow(), 3);
    const r = find(env, 'F3', 'M0301'); assert.strictEqual(env.ss.getSheetByName('F3').cell(r, X), 1000);
    await p.click('text=Senarai Masalah (CSV)'); await p.waitForFunction(() => window.__dl.includes('muat_naik_masalah.csv'));
  });
  await step('Naik tingkatan: semakan dipaparkan, butang dikunci sehingga teks pengesahan betul', async () => {
    await p.click('.navtab[data-v=naik]'); await p.click('text=1. Semak'); await p.waitForSelector('#naikPreview table');
    const t = await p.textContent('#naikPreview'); assert.ok(t.includes('F5 2026') && t.includes('AMARAN'));
    assert.ok(await p.$eval('#btnNaik', b => b.disabled)); await p.fill('#naikSahkan', 'NAIK 2026'); assert.ok(await p.$eval('#btnNaik', b => b.disabled));
    await p.fill('#naikSahkan', 'NAIK 2027'); assert.ok(await p.$eval('#btnNaik', b => b.disabled), 'kotak pengesahan cetak kad wajib');
    await p.check('#naikKad'); assert.ok(!(await p.$eval('#btnNaik', b => b.disabled)));
  });
  await step('Naik tingkatan dijalankan: arkib F5 2026, F1 dikosongkan, "Pelajar Tamat" boleh ditapis', async () => {
    await p.click('#btnNaik'); await p.waitForSelector('#naikMsg.success:has-text("selesai")', { timeout: 15000 });
    assert.ok(env.ss.getSheetByName('F5 2026')); assert.strictEqual(env.ss.getSheetByName('Tetapan').cell(1, 2), 2027); assert.strictEqual(env.state.backups.length, 1);
    await p.click('.navtab[data-v=senarai]'); await p.waitForFunction(() => [...document.querySelectorAll('#tingkatanFilter option')].some(o => o.value === 'TAMAT'));
    await p.selectOption('#tingkatanFilter', 'TAMAT'); await p.selectOption('#statusFilter', ''); await p.waitForFunction(() => document.querySelectorAll('#tableWrap tr').length === 3);
    assert.ok((await p.textContent('#tableWrap')).includes('Tamat F5 2026'));
  });
  await step('Pelajar tamat masih dicapai: bayaran menolak tunggakan lama dahulu', async () => {
    await p.fill('#searchInput', 'M0502'); await p.click('#tableWrap >> text=Rekod');
    assert.deepStrictEqual(await p.$$eval('#jenisBayaran option', o => o.map(x => x.value)), ['CARUMAN', 'TGR_YURAN']);
    await p.fill('#jumlahBayaran', '30'); assert.ok((await p.textContent('#payPlan')).includes('RM 30.00'));
    await p.click('#btnPay'); await p.waitForFunction(() => !document.getElementById('paymentModal').classList.contains('show'));
    assert.strictEqual(env.ss.getSheetByName('F5 2026').cell(3, 20), 0); assert.strictEqual(env.ss.getSheetByName('F5 2026').cell(3, 22), 870);   // 20 (2024) habis dahulu, 10 ke tahun 2026
  });
  await step('Selepas naik tingkatan: staf pilih kadar 2027 melalui dropdown; tunggakan 2026 beku + 2027 baharu', async () => {
    await p.selectOption('#tingkatanFilter', 'F5'); await p.fill('#searchInput', 'M0401'); await p.waitForFunction(() => document.getElementById('tableWrap').textContent.includes('CHE'));
    assert.strictEqual(await p.$eval('#tableWrap select.sel-kadar', e => e.value), '80', 'kadar dibawa');
    await p.selectOption('#tableWrap select.sel-kadar', '100');
    await p.waitForFunction(() => document.getElementById('tableWrap').textContent.includes('1,100.00'));
    assert.strictEqual(env.ss.getSheetByName('F5').cell(2, 11), 100);
    const t = await p.textContent('#tableWrap'); assert.ok(t.includes('RM 1,100.00'), t);     // baki 2027 = 100 x 11
    assert.ok(t.includes('RM 1,980.00'));                                                    // 880 (2026) + 1100 (2027)
  });
  await p.close();

  // ---------------- SESI TAMAT ----------------
  console.log('\n[Keselamatan klien]');
  p = await newPage(); await loginStaff(p, 'admin2');
  await step('Sesi tamat/dipadam: tindakan seterusnya meminta log masuk semula (bukan paparan kosong)', async () => {
    env.cache.clear(); p.lastDialog = '';
    await p.click('text=Muat Semula Data');
    await p.waitForFunction(() => !document.getElementById('loginScreen').classList.contains('hidden'), null, { timeout: 8000 });
    assert.ok(/Sesi/.test(p.lastDialog), 'mesej: ' + p.lastDialog);
  });
  await step('Tiada ralat JavaScript dalam pelayar sepanjang ujian', async () => assert.deepStrictEqual(jsErrors, []));
  await browser.close();

  console.log('\n' + pass + ' lulus, ' + bad + ' gagal\n');
  process.exit(bad ? 1 : 0);
})();
