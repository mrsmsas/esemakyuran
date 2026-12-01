const { createEnv } = require('./gas-mock');

// ---- lajur ----
const K = 11, Q = 17, W = 23, X = 24, Y = 25, Z = 26;
const TYR = [12, 13, 14, 15, 16], TCR = [18, 19, 20, 21, 22];
const PW = 'Ujian-Pwd-1';           // kata laluan fixture ujian (bukan data sebenar)

function header(y0) {
  const yr = i => y0 + i;
  return ['NAMA', 'BANTUAN PENDIDIKAN', 'NO. KP', 'NO. MAKTAB', 'NO. AKAUN', 'KATEGORI', 'TARIKH DAFTAR', 'TINGKATAN', 'KELAS', 'GURU HOMEROOM',
    'YURAN WANG CARUMAN PELAJAR TAHUN 2026',
    ...[0, 1, 2, 3, 4].map(i => 'TUNGGAKAN YURAN ' + yr(i)), 'Jumlah Tunggakan Yuran Pendaftaran (' + y0 + '-2026)',
    ...[0, 1, 2, 3, 4].map(i => 'TUNGGAKAN CARUMAN (JAN-NOV) ' + yr(i)),
    'JUMLAH BAYARAN CARUMAN (JAN-NOV) 2026', 'BAYARAN 2026', 'JUMLAH TUNGGAKAN CARUMAN (' + y0 + '-2026)', 'BAKI BAYARAN 2026'];
}
function addStudent(ss, tab, rowNo, o) {
  const sh = ss.getSheetByName(tab), r = rowNo;
  const row = new Array(26).fill('');
  row[0] = o.nama; row[1] = 'TIADA'; row[2] = o.kp; row[3] = o.m; row[4] = '3315' + o.m; row[5] = '-'; row[6] = '8/10/2024';
  row[7] = +tab.slice(1); row[8] = o.kelas || (tab.slice(1) + ' NILAM'); row[9] = 'CIKGU ' + tab; row[10] = o.k;
  for (let i = 0; i < 5; i++) { row[TYR[i] - 1] = (o.yuran && o.yuran[i]) || 0; row[TCR[i] - 1] = (o.arrears && o.arrears[i]) || 0; }
  row[Q - 1] = '=P' + r + '+O' + r + '+N' + r + '+M' + r + '+L' + r;
  row[W - 1] = '=K' + r + '*11';
  row[X - 1] = '=' + (o.x || 0);
  row[Y - 1] = '=R' + r + '+S' + r + '+T' + r + '+U' + r + '+V' + r;
  row[Z - 1] = '=W' + r + '-X' + r;
  if (o.slot != null) { const si = +tab.slice(1) - 1; row[TCR[si] - 1] = o.slot; }
  sh.getRange(r, 1, 1, 26).setValues([row]);
}

function build() {
  const env = createEnv(), ss = env.ss;
  [['F1', 2026], ['F2', 2025], ['F3', 2024], ['F4', 2023], ['F5', 2022]].forEach(([t, y0]) => {
    const sh = ss.insertSheet(t); sh.getRange(1, 1, 1, 26).setValues([header(y0)]);
  });
  addStudent(ss, 'F5', 2, { nama: 'ALI BIN ABU', kp: '100000000001', m: 'M0501', k: 60, x: 660, slot: 0 });
  addStudent(ss, 'F5', 3, { nama: 'BAKAR BIN ALI', kp: '100000000002', m: 'M0502', k: 80, x: 0, slot: 880, arrears: [0, 0, 120, 0, 0] });
  addStudent(ss, 'F4', 2, { nama: 'CHE BINTI SAID', kp: '100000000003', m: 'M0401', k: 80, x: 0, slot: 880, yuran: [0, 0, 0, 60, 0] });
  addStudent(ss, 'F4', 3, { nama: 'MISMATCH BIN X', kp: '100000000004', m: 'M0402', k: 80, x: 0, slot: 500 });
  addStudent(ss, 'F3', 2, { nama: 'DAUD BIN OMAR', kp: '100000000005', m: 'M0301', k: 100, x: 1000, slot: 100 });
  addStudent(ss, 'F2', 2, { nama: 'EMAN BIN ZAKI', kp: '100000000006', m: 'M0201', k: 100, x: 1100, slot: 0 });
  addStudent(ss, 'F1', 2, { nama: 'FARID BIN HAMID', kp: '100000000007', m: 'M0101', k: 80, x: 640, slot: 240 });
  const ad = ss.insertSheet('Admin');
  ad.appendRow(['Zura', 'admin1', PW, 'Admin']);
  ad.appendRow(['Akram', 'admin2', PW, 'Admin']);
  ad.appendRow(['Kerani Satu', 'kerani1', PW, 'Kerani']);
  ad.appendRow(['Kerani Dua', 'kerani2', PW, 'Kerani']);
  return env;
}

module.exports = { build, PW, K, Q, W, X, Y, Z, TYR, TCR };
