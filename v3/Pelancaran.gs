/************************************************************
 * Pelancaran.gs — Senarai semak sebelum sistem dibuka kepada ibu bapa (Admin; baca sahaja)
 ************************************************************/
function semakPelancaran(token) {
  try { wajibStaf_(token, [ROLE_ADMIN]); } catch (err) { return fail_(String(err.message)); }
  try {
    const semua = semuaPelajarStatus_(), sem = [];
    const tambah = (nama, lulus, butir) => sem.push({ nama, lulus:!!lulus, butir:butir || '' });
    const pg = ss_().getSheetByName(SHEET_ADMIN), pengguna = pg ? pg.getDataRange().getValues().slice(1).filter(r => String(r[1] || '').trim()) : [];
    const biasa = pengguna.filter(r => !/^s1\$/.test(String(r[2] || '')));
    tambah('Ada sekurang-kurangnya seorang Admin', pengguna.some(r => String(r[3]).trim() === ROLE_ADMIN), pengguna.length + ' pengguna');
    tambah('Semua kata laluan sudah di-hash', biasa.length === 0, biasa.length ? biasa.length + ' pengguna masih kata laluan biasa (akan ditukar ke hash apabila log masuk pertama; atau kemas kini melalui tab Pengguna)' : '');
    tambah('Pelajar ada dalam tab F1–F5', semua.length > 0, semua.length + ' pelajar');
    const tiadaKadar = semua.filter(p => p.st.kadarTiada).length;
    tambah('Semua pelajar ada kadar (K)', tiadaKadar === 0, tiadaKadar ? tiadaKadar + ' belum ada kadar; tiada caruman bulanan dikira untuk mereka' : '');
    const kp = {}, ganda = []; semua.forEach(p => { if (!/^\d{12}$/.test(p.kp)) ganda.push(p.noMaktab + ' (KP tidak sah)'); else if (kp[p.kp]) ganda.push(p.noMaktab + ' (KP berganda)'); kp[p.kp] = 1; });
    tambah('No. KP semua 12 digit dan unik', !ganda.length, ganda.slice(0, 10).join(', '));
    const mk = {}, gandaMk = []; semua.forEach(p => { if (mk[p.noMaktab]) gandaMk.push(p.noMaktab); mk[p.noMaktab] = 1; });
    tambah('No. Maktab unik', !gandaMk.length, gandaMk.slice(0, 10).join(', '));
    const peta = bacaBayaranMap_(), tanpaPelajar = peta.baris.filter(b => b.status === STATUS_AKTIF && !mk[b.noMaktab]).length;
    tambah('Semua bayaran aktif ada pelajar', tanpaPelajar === 0, tanpaPelajar ? tanpaPelajar + ' bayaran untuk No. Maktab yang tiada dalam F1–F5' : '');
    const akhir = String(getSetting_('TARIKH_AKHIR_BAYAR', TARIKH_AKHIR_BAYAR_LALAI));
    const m = /^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/.exec(akhir.trim()), bi = m ? BULAN_PENUH_.findIndex(b => b.toLowerCase() === m[2].toLowerCase()) : -1;
    const tAk = bi >= 0 ? new Date(+m[3], bi, +m[1], 23, 59, 59) : parseTarikh_(akhir);
    tambah('Tarikh akhir bayar pada surat boleh difahami dan belum lepas', !!tAk && tAk.getTime() > sekarang_().getTime(), 'Nilai: ' + akhir);
    tambah('Tarikh asas ialah tarikh yang sah', !!parseTarikh_(getSetting_('TARIKH_ASAS', TARIKH_ASAS_LALAI)), fmtTarikh_(akhirTarikhAsas_()));
    let logo = true; try { DriveApp.getFileById(LOGO_FILE_ID); DriveApp.getFileById(LOGO_JATA_FILE_ID); } catch (e) { logo = false; }
    tambah('Logo dapat dicapai (surat dan kad)', logo, logo ? '' : 'Surat dicetak tanpa logo');
    tambah('Sheet disasarkan (SS_ID) ialah sheet yang dimaksudkan', true, 'Sheet: ' + ss_().getName() + ' — semak sendiri nama ini sebelum pelancaran');
    tambah('Akses ibu bapa ialah ' + (aksesIbubapaAktif_() ? 'DIBUKA' : 'DITUTUP'), true, 'Buka hanya selepas semua semakan lulus (tab Akses ibu bapa)');
    return { success:true, semakan:sem, lulusSemua:sem.every(s => s.lulus) };
  } catch (err) { return fail_('Gagal: ' + String(err.message || 'ralat sistem')); }
}
