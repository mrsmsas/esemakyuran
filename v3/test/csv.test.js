const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'Staf.html'), 'utf8');
const fn = src.slice(src.indexOf('function parseCsv'), src.indexOf('(function () {'));
const parseCsv = new Function(fn + '; return parseCsv;')();
let l = 0, g = 0; const t = (n, f) => { try { f(); l++; console.log('  ✓ ' + n); } catch (e) { g++; console.log('  ✗ ' + n + '\n      ' + e.message.split('\n')[0]); } };
console.log('\n[Penghurai CSV]');
t('Format fail sebenar (semua medan bertanda petik, CRLF, BOM)', () => {
  const r = parseCsv('﻿"trx_ref","trx_time","student_name"\r\n"1","15/12/2026 2:55:42 PTG","AHMAD BIN X"\r\n');
  assert.deepStrictEqual(r, [{ trx_ref: '1', trx_time: '15/12/2026 2:55:42 PTG', student_name: 'AHMAD BIN X' }]);
});
t('Koma dan petikan berganda dalam medan', () => assert.strictEqual(parseCsv('a,b\n"x, y","say ""hi"""\n')[0].b, 'say "hi"'));
t('Baris kosong diabaikan; baris pendek diisi kosong; pengepala dinormalkan', () => {
  const r = parseCsv(' A ,B\n\n1\n'); assert.deepStrictEqual(r, [{ a: '1', b: '' }]);
});
t('Nombor panjang kekal sebagai teks (tiada pembundaran)', () => assert.strictEqual(parseCsv('r\n179731774235847\n')[0].r, '179731774235847'));
t('Fail kosong', () => assert.deepStrictEqual(parseCsv(''), []));
console.log('\n' + l + ' lulus, ' + g + ' gagal'); process.exit(g ? 1 : 0);
