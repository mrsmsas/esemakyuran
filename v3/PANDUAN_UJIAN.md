# Panduan ujian pada sheet UJIAN_ (jangan sentuh sheet sebenar)

## A. Pasang (sekali)
1. Buka sheet **UJIAN_ full pelajar yuran caruman** → Sambungan (Extensions) → Apps Script. Ini projek BAHARU, bukan projek lama.
2. Salin fail daripada folder `v3/`: `Config.gs`, `Util.gs`, `Pelajar.gs`, `Kewangan.gs`, `Bayaran.gs`, `Surat.gs`, `Laporan.gs`, `Pengurusan.gs`, `Naik.gs`, `Pelancaran.gs`, `Auth.gs`, `Code.gs`, `Login.html`, `Staf.html`, `Staf2.html`, `Stylesheet.html`, dan isi `appsscript.json` (Project Settings → tunjuk manifest).
3. Pastikan `SS_ID` dalam `Config.gs` = `16syAfyIy_bHGs6VXDVybkd3sMG_4XyqiIwfB-Poyi-E`.
4. Dalam sheet, tab `Admin`: baris header `Nama | Username | Kata laluan | Peranan`. Tambah satu baris Admin ujian (peranan `Admin`), cth. kata laluan sementara; ia ditukar ke hash selepas log masuk pertama.
5. Deploy → New deployment → Web app → Execute as: Me → Who has access: Anyone. Benarkan kebenaran (Sheets, Drive).

## B. Semak setiap peringkat (tandakan ✓)
| # | Langkah | Jangkaan |
|---|---------|----------|
| 1 | Log masuk staf sebagai Admin | Tab: Senarai, Muat naik, Laporan, Pelajar baharu, Pengguna, Tetapan, Naik tingkatan, Import, Semak pelancaran, Akaun |
| 2 | Tab **Pengguna**: tambah Kerani dan Bendahari ujian | Berjaya; log masuk setiap satu, tab mengikut peranan |
| 3 | **Tetapan**: semak tarikh asas 14/12/2026, bulan 11, tarikh akhir bayar | Nilai betul |
| 4 | **Senarai**: tetapkan K seorang pelajar (60/80/100) | Tunggakan caruman berubah |
| 5 | **Muat naik**: CSV contoh dengan data REKAAN (bukan data sebenar), pratonton, simpan | Tunggakan Y ditolak; bayaran selepas 14/12/2026 sahaja dikira |
| 6 | Rekod satu bayaran manual, kemudian batalkannya | Status pulih |
| 7 | Cetak **kad** dan **surat** (terpilih) | Susun atur A4 kemas, logo keluar |
| 8 | **Akses ibu bapa** BUKA; log masuk ibu bapa (tingkatan + No. Maktab + No. KP) | Hanya anak sendiri; jadual bulan betul; cetak surat |
| 9 | Akses ibu bapa TUTUP; cuba log masuk ibu bapa | Ditolak |
| 10 | **Laporan** (sebagai Bendahari) | Jumlah sepadan dengan senarai |
| 11 | **Import pelajar**: CSV 2–3 baris rekaan, satu dengan KP salah | Pratonton tunjuk masalah; fail betul disimpan, disisip sebelum baris JUMLAH |
| 12 | **Pelajar baharu**: tambah seorang | Muncul dalam senarai |
| 13 | **Semak pelancaran** | Senarai semak; baca yang gagal |
| 14 | **Naik tingkatan** hanya selepas buat **salinan sheet UJIAN_** (Fail → Buat salinan): pratonton, taip pengesahan | Sandaran Drive dibuat, `Arkib_<tahun>` ada, pelajar naik satu tingkatan, F5 kosong, tarikh asas = hari ini |
| 15 | Buka pada telefon | Jadual boleh dibaca |

## C. Laporkan kepada saya
Untuk setiap ✗: nombor langkah, tangkapan skrin dan mesej ralat (tiada data pelajar sebenar). Jika naik tingkatan gagal, pulihkan daripada fail "Sandaran sebelum naik tingkatan…" di Drive.

## D. Sebelum pelancaran sebenar
Hanya selepas semua ✓: buat salinan sheet sebenar, tukar `SS_ID`, jalankan Semak pelancaran, biarkan akses ibu bapa DITUTUP sehingga yakin.
