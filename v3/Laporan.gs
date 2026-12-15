/************************************************************
 * Laporan.gs — Laporan ringkas untuk Bendahari/Admin (baca sahaja)
 ************************************************************/

function laporanRingkas(token) {
  try {
    wajibStaf_(token, [ROLE_ADMIN, ROLE_BENDAHARI]);
    const semua = semuaPelajarStatus_(''), akhir = akhirTarikhAsas_(), peta = bacaBayaranMap_();
    const tab = {}, jumlah = { bil:0, bertunggakan:0, caruman:0, yuran:0, tiadaKadar:0, awal:0 };
    semua.forEach(x => {
      const t = tab[x.tab] = tab[x.tab] || { tab:x.tab, bil:0, bertunggakan:0, caruman:0, yuran:0, tiadaKadar:0, awal:0 };
      const j = Math.round(x.st.jumlahTunggakan * 100);
      [t, jumlah].forEach(o => { o.bil++; if (j > 0) o.bertunggakan++; o.caruman += Math.round(x.st.tunggakanCaruman * 100); o.yuran += Math.round(x.st.tunggakanYuran * 100); if (x.st.kadarTiada) o.tiadaKadar++; o.awal += Math.round(x.st.bayaranAwal * 100); });
    });
    const rm = o => Object.assign({}, o, { caruman:rm_(o.caruman), yuran:rm_(o.yuran), jumlah:rm_(o.caruman + o.yuran), awal:rm_(o.awal) });
    // Kutipan: bayaran aktif selepas tarikh asas, mengikut bulan bayaran dan jenis
    const bulan = {}; let batal = 0;
    peta.baris.forEach(b => {
      if (b.status !== STATUS_AKTIF) { if (b.status === STATUS_BATAL) batal++; return; }
      if (!b.tarikh || b.tarikh.getTime() <= akhir.getTime()) return;
      const k = b.tarikh.getFullYear() + '-' + ('0' + (b.tarikh.getMonth() + 1)).slice(-2), m = bulan[k] = bulan[k] || { bulan:k, caruman:0, yuran:0, bil:0 };
      if (b.jenis === JENIS_YURAN) m.yuran += b.sen; else m.caruman += b.sen; m.bil++;
    });
    const kutipan = Object.keys(bulan).sort().map(k => ({ bulan:k, caruman:rm_(bulan[k].caruman), yuran:rm_(bulan[k].yuran), jumlah:rm_(bulan[k].caruman + bulan[k].yuran), bil:bulan[k].bil }));
    // Muat naik terkini (untuk semakan / batal kumpulan oleh Admin)
    const kump = {};
    peta.baris.forEach(b => { if (b.sumber !== 'MUAT_NAIK' || !b.kumpulan) return; const g = kump[b.kumpulan] = kump[b.kumpulan] || { kumpulan:b.kumpulan, oleh:b.oleh, tarikh:b.rekod, aktif:0, batal:0, sen:0 }; if (b.status === STATUS_AKTIF) { g.aktif++; g.sen += b.sen; } else g.batal++; });
    const muatNaik = Object.keys(kump).map(k => kump[k]).sort((a, b) => (b.tarikh ? b.tarikh.getTime() : 0) - (a.tarikh ? a.tarikh.getTime() : 0)).slice(0, 10)
      .map(g => ({ kumpulan:g.kumpulan, oleh:g.oleh, tarikh:g.tarikh ? fmtTarikh_(g.tarikh) : '', aktif:g.aktif, batal:g.batal, jumlah:rm_(g.sen) }));
    return { success:true, tarikhAsas:fmtTarikh_(akhir), tarikhLaporan:fmtTarikh_(sekarang_()), tab:Object.keys(tab).sort().map(k => rm(tab[k])), jumlah:rm(jumlah), kutipan, bilBatal:batal, muatNaik };
  } catch (err) { return fail_(String(err.message || 'Ralat sistem.')); }
}
