// Ujian pelayar (Playwright): Login.html + Staf.html sebenar, dengan google.script.run disambungkan ke kod pelayan v3 (Sheets ditiru)
const fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const { bina } = require('./gas-mock');

const dir = path.join(__dirname, '..');
const baca = f => fs.readFileSync(path.join(dir, f), 'utf8');
const tmpl = h => h.replace(/<\?!= include\('(\w+)'\) \?>/g, (m, n) => baca(n + '.html'));
const HTML = tmpl(baca('Login.html'));
const shim = `window.google={script:{run:new Proxy({}, {get:(t,fn)=>{ if(fn==='withSuccessHandler'||fn==='withFailureHandler') return undefined;
  const mk=(ok,ko)=>new Proxy({}, {get:(t2,f)=>{ if(f==='withSuccessHandler') return h=>mk(h,ko); if(f==='withFailureHandler') return h=>mk(ok,h);
    return (...a)=>window.__rpc(f,JSON.stringify(a)).then(r=>ok&&ok(JSON.parse(r)),e=>ko&&ko(e)); }});
  return mk(null,null)[fn]; }})}};
window.google.script.run=(function(){const mk=(ok,ko)=>new Proxy({}, {get:(t,f)=>{ if(f==='withSuccessHandler') return h=>mk(h,ko); if(f==='withFailureHandler') return h=>mk(ok,h);
  return (...a)=>{ window.__rpc(f,JSON.stringify(a)).then(r=>{ok&&ok(JSON.parse(r))},e=>{ko&&ko(e)}); }; }}); return mk(null,null);})();`;

(async () => {
  const env = bina({ akses: 'ON' });
  const f1 = env.ss.getSheetByName('F1'); f1.v[1][16] = 20; f1.v[1][24] = 900;
  const browser = await chromium.launch();
  let lulus = 0, gagal = 0;
  const ok = async (nama, fn) => { try { await fn(); lulus++; console.log('  ✓ ' + nama); } catch (e) { gagal++; console.log('  ✗ ' + nama + '\n      ' + String(e.message).split('\n')[0]); } };
  const halaman = async () => {
    const page = await browser.newPage({ viewport: { width: 1000, height: 900 } }); page.setDefaultTimeout(5000);
    const ralatJs = []; page.on('pageerror', e => ralatJs.push(e.message)); page.on('dialog', d => d.accept('Bayaran dibuat dua kali'));
    await page.exposeFunction('__rpc', (fn, args) => { try { return JSON.stringify(env.callRaw(fn, ...JSON.parse(args))); } catch (e) { return JSON.stringify({ success: false, message: e.message }); } });
    await page.route('**/*', r => r.request().url().startsWith('http://app.test/') ? r.fulfill({ contentType: 'text/html', body: HTML.replace('<head>', '<head><script>' + shim + '</script>') }) : r.abort());
    await page.goto('http://app.test/');
    page.ralatJs = ralatJs; return page;
  };

  console.log('\n[Pelayar: ibu bapa]');
  {
    const p = await halaman();
    await ok('Senarai tingkatan dimuatkan dan borang ibu bapa dipaparkan', async () => { await p.waitForSelector('#tingkatan option', { state: 'attached' }); assert.ok((await p.locator('#tingkatan option').count()) >= 1); });
    await ok('No. KP salah: mesej ralat dipaparkan, tiada data bocor', async () => {
      await p.fill('#maktab', 'M0101'); await p.fill('#kp', '000000000000'); await p.click('#f-ibu button.utama');
      await p.waitForFunction(() => /tidak sepadan/.test(document.getElementById('m-ibu').textContent)); assert.ok(!(await p.content()).includes('ALI BIN ABU'));
    });
    await ok('Log masuk betul: status dipaparkan (RM 900.00 + 20.00 = 920.00)', async () => {
      await p.fill('#kp', '100101-01-0101'); await p.click('#f-ibu button.utama');
      await p.waitForFunction(() => /ALI BIN ABU/.test(document.getElementById('selamat').textContent));
      const t = await p.locator('#selamat').innerText(); assert.ok(/900\.00/.test(t) && /20\.00/.test(t) && /920\.00/.test(t), t);
    });
    await ok('Ibu bapa: butang Cetak surat notis memaparkan surat anak sendiri sahaja', async () => {
      await p.click('text=Cetak surat notis'); await p.waitForSelector('#lapisan-cetak iframe'); const h = await p.locator('#lapisan-cetak iframe').getAttribute('srcdoc');
      assert.ok(h.includes('ALI BIN ABU') && h.includes('NOTIS TUNGGAKAN') && !h.includes('SITI'));
    });
    await p.screenshot({ path: process.env.SS_DIR ? path.join(process.env.SS_DIR, 'ibubapa.png') : '/dev/null' }).catch(() => {});
    await ok('Tiada ralat JavaScript', async () => assert.deepStrictEqual(p.ralatJs, []));
    await p.close();
  }

  console.log('\n[Pelayar: kerani]');
  {
    const p = await halaman();
    await p.click('#t-staf'); await p.fill('#user', 'kerani1'); await p.fill('#pass', 'kerani-pass-1'); await p.click('#f-staf button.utama');
    await ok('Log masuk kerani: skrin staf dipaparkan; tab Akses ibu bapa tersembunyi', async () => {
      await p.waitForSelector('#staf', { state: 'visible' }); assert.ok(await p.locator('#s-tmuat').isVisible()); assert.ok(!(await p.locator('#s-takses').isVisible()));
    });
    await ok('Cari pelajar dan buka butiran', async () => {
      await p.fill('#s-kata', 'ali bin'); await p.click('#s-cari'); await p.waitForSelector('#s-hasil table'); await p.click('#s-hasil button'); await p.waitForSelector('#s-butir h3');
      assert.ok(/920\.00/.test(await p.locator('#s-butir').innerText()));
    });
    await ok('Rekod bayaran manual: status dikemas kini (900 - 100 = 800)', async () => {
      const b = p.locator('#s-butir .baris'); await b.locator('input').nth(0).fill('100'); await b.locator('input').nth(1).fill('16/12/2026'); await b.locator('input').nth(2).fill('RES-1');
      await p.click('#s-butir button.utama'); await p.waitForFunction(() => /Bayaran disimpan/.test(document.getElementById('m-cari').textContent));
      const t = await p.locator('#s-butir').innerText(); assert.ok(/820\.00/.test(t) && /RES-1/.test(t), t);
    });
    await ok('Batal bayaran dengan sebab: status pulih', async () => {
      await p.click('#s-butir button.merah'); await p.waitForFunction(() => /dibatalkan/.test(document.getElementById('m-cari').textContent));
      const t = await p.locator('#s-butir').innerText(); assert.ok(/920\.00/.test(t) && /BATAL/.test(t), t);
    });
    await ok('Muat naik CSV: pratonton, kemudian sahkan dan simpan', async () => {
      await p.click('#s-tmuat');
      const csv = '"trx_ref","trx_time","kod_bayaran","student_id","sum_val","caruman_val","student_name"\n"1797","15/12/2026 2:55:42 PTG","Wang Caruman","100101010101","800.00","800.00","ALI BIN ABU"\n"1798","15/12/2026 2:55:42 PTG","Yuran Koperasi","100101010101","5.00","","ALI"\n';
      await p.setInputFiles('#s-fail', { name: 'bayaran.csv', mimeType: 'text/csv', buffer: Buffer.from('﻿' + csv) });
      await p.waitForSelector('#s-pratonton table'); const pt = await p.locator('#s-pratonton').innerText();
      assert.ok(/Baharu/.test(pt) && /Kod bayaran tidak dikenali/.test(pt) && /Yuran Koperasi/.test(pt), pt);
      assert.ok(!pt.includes('100101010101'));
      await p.click('#s-pratonton button.utama'); await p.waitForFunction(() => /1 bayaran disimpan/.test(document.getElementById('m-muat').textContent));
    });
    await ok('Selepas muat naik, tunggakan ALI = 900 - 800 + 20 = 120', async () => {
      await p.click('#s-tab button[data-p=cari]'); await p.click('#s-cari'); await p.waitForSelector('#s-hasil table');
      assert.ok(/120\.00/.test(await p.locator('#s-hasil').innerText()));
    });
    await ok('Cetak kad dan surat terpilih dipaparkan dalam iframe', async () => {
      await p.fill('#s-kata', 'ali bin'); await p.click('#s-cari'); await p.waitForSelector('#s-hasil table'); await p.check('#s-hasil input[type=checkbox]');
      await p.click('text=Cetak kad terpilih'); await p.waitForSelector('#lapisan-cetak iframe');
      let h = await p.locator('#lapisan-cetak iframe').getAttribute('srcdoc'); assert.ok(h.includes('KAD REKOD BAYARAN') && h.includes('ALI BIN ABU'));
      await p.click('#lapisan-cetak button:has-text("Tutup")'); await p.click('text=Cetak surat terpilih'); await p.waitForSelector('#lapisan-cetak iframe');
      h = await p.locator('#lapisan-cetak iframe').getAttribute('srcdoc'); assert.ok(h.includes('NOTIS TUNGGAKAN') && h.includes('ALI BIN ABU')); await p.click('#lapisan-cetak button:has-text("Tutup")');
      assert.strictEqual(await p.locator('#lapisan-cetak').count(), 0);
    });
    await ok('Nama pelajar disuntik sebagai teks, bukan HTML (XSS)', async () => {
      env.ss.getSheetByName('F1').v[2][0] = '<img src=x onerror="window.__xss=1"> BUDI';
      await p.fill('#s-kata', 'budi'); await p.click('#s-cari'); await p.waitForSelector('#s-hasil table');
      assert.strictEqual(await p.evaluate(() => window.__xss), undefined); assert.ok((await p.locator('#s-hasil').innerText()).includes('<img'));
    });
    await p.screenshot({ path: process.env.SS_DIR ? path.join(process.env.SS_DIR, 'staf.png') : '/dev/null' }).catch(() => {});
    await ok('Tiada ralat JavaScript', async () => assert.deepStrictEqual(p.ralatJs, []));
    await p.close();
  }

  console.log('\n[Pelayar: admin]');
  {
    const p = await halaman();
    await p.click('#t-staf'); await p.fill('#user', 'admin1'); await p.fill('#pass', 'kataLamaTeksBiasa'); await p.click('#f-staf button.utama');
    await ok('Admin nampak tab Akses ibu bapa dan boleh menutupnya', async () => {
      await p.waitForSelector('#s-takses', { state: 'visible' }); await p.click('#s-takses'); await p.click('#s-akses-off');
      await p.waitForFunction(() => /DITUTUP/.test(document.getElementById('m-akses').textContent));
      assert.strictEqual(env.call('loginIbuBapa', 'F1', 'M0101', '100101010101').success, false);
    });
    await p.close();
  }
  console.log('\n[Pelayar: Bendahari]');
  {
    const p = await halaman();
    await p.click('#t-staf'); await p.fill('#user', 'bendahari1'); await p.fill('#pass', 'bendahari-pass-1'); await p.click('#f-staf button.utama');
    await ok('Bendahari: boleh cari, tetapi tiada muat naik, akses ibu bapa, atau borang rekod/batal', async () => {
      await p.waitForSelector('#staf', { state: 'visible' }); assert.ok(!(await p.locator('#s-tmuat').isVisible())); assert.ok(!(await p.locator('#s-takses').isVisible()));
      await p.fill('#s-kata', 'ali bin'); await p.click('#s-cari'); await p.waitForSelector('#s-hasil table'); await p.click('#s-hasil button'); await p.waitForSelector('#s-butir h3');
      assert.strictEqual(await p.locator('#s-butir button.utama').count(), 0); assert.strictEqual(await p.locator('#s-butir button.merah').count(), 0);
    });
    await p.close();
  }
  await browser.close();
  console.log('\n' + lulus + ' lulus, ' + gagal + ' gagal'); process.exit(gagal ? 1 : 0);
})();
