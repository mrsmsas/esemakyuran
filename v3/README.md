# eYuran v3 — dibina semula dari kosong

Web app Google Apps Script + Google Sheet untuk semakan dan pengurusan yuran/caruman pelajar MRSM Sultan Azlan Shah.
Data kekal dalam Google Sheet (tab `F1`–`F5` susun atur sedia ada, `Admin`, `Tetapan`, `Audit`).

> `SS_ID` dalam `Config.gs` menunjuk ke **sheet ujian** (`UJIAN_ full pelajar yuran caruman`). Jangan tukar ke sheet sebenar tanpa kebenaran pemilik sistem.

## Peringkat

| # | Skop | Status |
|---|------|--------|
| 1 | Asas: sambungan sheet, log masuk (staf & ibu bapa), peranan, suis akses ibu bapa, audit, ujian | **siap (draf untuk semakan)** |
| 2 | Ibu bapa: semak status anak sendiri dan cetak surat notis | **siap (draf untuk semakan)** |
| 3 | Kerani: rekod bayaran, muat naik fail transaksi (CSV), batal, carian; skrin staf | **siap (draf untuk semakan)** |
| 3b | Surat notis (tunggal/berkelompok) dan Kad Rekod Bayaran (A4 landskap) | **siap (draf untuk semakan)** |
| 4 | Senarai pelajar (tapis/cetak/CSV), tetapkan K, laporan (Bendahari/Admin), pelajar baharu, pengguna, tetapan, tukar kata laluan | **siap (draf untuk semakan)** |
| 5 | Naik tingkatan (arkib + sandaran), import pelajar CSV, senarai semak pelancaran | **siap (draf untuk semakan)** |

## Peringkat 1 — apa yang ada

- **Log masuk staf**: tab `Admin` (Nama | Username | Kata laluan | Peranan). Kata laluan di-hash (SHA-256 + salt). Kata laluan teks biasa lama diterima sekali dan terus dinaik taraf. 5 percubaan gagal = kunci 10 minit.
- **Log masuk ibu bapa**: No. Maktab + No. KP pelajar. Mesej ralat sama untuk ID/KP salah. Had percubaan setiap No. Maktab. Respons hanya memulangkan nama, No. Maktab dan kelas.
- **Peranan** (`Admin`, `Kerani`, `Bendahari`) disemak **di pelayan** (`wajibStaf_`). Peranan tak dikenali dianggap `Kerani`.
- **Suis `AKSES_IBUBAPA`** (tab `Tetapan`, kunci di A, nilai di B): **tertutup secara lalai** — jika tiada atau tidak difahami, ibu bapa ditolak. Sesi ibu bapa yang sedang aktif turut terhenti bila suis ditutup. Hanya Admin boleh menukarnya (`tetapAksesIbuBapa`), dan ia direkod dalam `Audit`.
- Fungsi pembantu berakhir dengan `_` supaya tidak boleh dipanggil dari pelayar; ujian memeriksa ini.

## Peringkat 2 — peraturan kewangan (`Kewangan.gs`)

- **Kolum Y** = tunggakan caruman sehingga **14 Dis 2026** (tarikh asas; `Tetapan` → `TARIKH_ASAS`). **Kolum Q** = tunggakan yuran pendaftaran. Kedua-duanya mesti nilai tetap.
- Hanya bayaran **bertarikh selepas tarikh asas** dikira (yang lebih awal sudah ada dalam Y/Q dan diabaikan).
- **Kolum K** = caruman sebulan pelajar itu (60/80/100 dll.). Caruman dikenakan **Jan–Nov** setiap tahun (`Tetapan` → `BULAN_CARUMAN`, lalai 11).
- **Susunan peruntukan bayaran caruman** (mengikut tarikh bayaran):
  1. Tolak **Y** (tunggakan lama) dahulu.
  2. Baki mengisi **bulan secara berturutan** bermula bulan belum bayar yang paling awal (Jan 2027 untuk pelajar baharu), K sebulan. Bulan yang belum penuh diisi dahulu (bayaran separa).
  - Contoh: K=80, tiada tunggakan, bayar RM480 pada Jan 2027 → Jan–Jun 2027 (6 × RM80). Y=200, bayar RM480 → RM200 menjelaskan Y, baki RM280 = Jan–Mac + RM40 separa Apr.
- **Tunggakan tahun baharu bertambah setiap bulan**: setiap bulan berbil yang sudah berlalu (termasuk bulan semasa) menambah K; tunggakan = Y + K × bulan berlalu − bayaran. Wang melebihi itu = **bayaran awal** (dipaparkan sebagai "dibayar sehingga <bulan>").
- **Kolum Z** diabaikan, kecuali negatif (lebihan lama). Lebihan lama (Z/Y negatif) dibawa sebagai **kredit awal untuk bulan** (bukan untuk menolak Y) dan dipaparkan sebagai "Lebihan dibawa".
- K kosong/0 → tiada peruntukan bulan dan tiada caruman baharu dikenakan; ditanda untuk disemak.
- Kod bayaran dalam fail transaksi: `Wang Caruman` → caruman; `Pendaftaran (Baru) Tingkatan 1/4 (2026)`, `Pendaftaran Tingkatan 2–5 (2026)`, `Tunggakan Pendaftaran` → yuran (Q). Kod lain tidak dikira senyap; dilaporkan dalam pratonton.
- Bayaran disimpan dalam tab baharu **`Bayaran`**; tab `Lejar` lama tidak digunakan oleh v3. Wang dikira dalam sen. Ibu bapa hanya boleh melihat anak sendiri.

## Peringkat 3 — bayaran

- **Muat naik CSV** (`Pecahan_Bayaran_MRSM.csv`): lajur wajib `trx_ref, trx_time, kod_bayaran, student_id, sum_val`. Dipadankan melalui **No. KP** (`student_id`). Pratonton dahulu (tiada apa disimpan); pelayan **menyemak semula** semasa menyimpan dan hanya baris `BARU` disimpan.
- Baris dilangkau dan dilaporkan: **sebelum/pada tarikh asas**, **pendua** (`trx_ref` sudah ada atau berulang), **tiada padanan KP**, **KP berganda**, **kod bayaran tidak dikenali**, **tarikh/jumlah tidak sah**, dan **caruman_val ≠ sum_val**. Nama berbeza = amaran (baris tetap dipadankan melalui KP).
- **Rekod manual** satu bayaran (Kerani/Admin): tarikh mesti selepas tarikh asas (jika tidak, bayaran tidak akan dikira, jadi ditolak dengan sebab).
- **Batal**: sebab wajib; baris tidak dipadam (status `BATAL` + siapa/bila/sebab); semua dalam `Audit`. Batal satu kumpulan muat naik = Admin sahaja. `trx_ref` yang dibatalkan boleh dimuat naik semula.
- Peranan: Kerani/Admin tulis; **Bendahari hanya baca** (cari + lihat bayaran); ibu bapa tiada capaian staf.
- Fail **Excel (.xlsx)**: belum disokong terus. Simpan/eksport sebagai **CSV** dahulu.
- Had: 5,000 baris setiap muat naik. `LockService` digunakan untuk mengelak dua muat naik serentak menulis pendua.
- Tidak diuji dalam Apps Script sebenar: `LockService`, had masa pelaksanaan untuk fail besar, dan paparan pada telefon.

## Surat notis dan kad (`Surat.gs`)

- Pelayan menghasilkan **HTML** (semua data sheet di-escape); pelayar memaparkannya dalam iframe dan **Cetak / Simpan PDF** melalui pelayar. Tiada penukar PDF Google, jadi tiada had saiz untuk cetakan berkelompok (maksimum 200 setiap cetakan).
- **Surat**: wording kop surat v2 dikekalkan; jadual ringkas: Wang Caruman, Pendaftaran, Jumlah. Tarikh surat = hari ini; "sebelum …" boleh diubah dalam `Tetapan` → `TARIKH_AKHIR_BAYAR` (teks, lalai "1 Januari 2027"). Ibu bapa boleh cetak surat **anak sendiri sahaja** (`suratSaya`); Kerani/Admin boleh cetak surat terpilih (`suratStaf`).
- **Kad**: A4 landskap, satu helaian setiap pelajar: maklumat pelajar, Y dan Q pada 14/12/2026, jadual Jan–Nov setiap tahun (bulan, tarikh bayaran, no. resit, jumlah, baki bulan), bayaran separa ditanda. Kerani/Admin/Bendahari boleh papar (`kadStaf`).
- Logo dibaca dari Drive (`LOGO_FILE_ID`, `LOGO_JATA_FILE_ID` dalam `Config.gs`); jika tak dapat dicapai, surat keluar tanpa logo.
- Belum diuji: pratonton cetakan dalam pelayar sebenar (susun atur halaman) dan logo dari Drive.

## Peringkat 4 — pengurusan (`Pelajar.gs`, `Laporan.gs`, `Pengurusan.gs`, `Staf2.html`)

- **Senarai pelajar**: tapis tingkatan/kelas/homeroom/tunggakan/jenis/minimum/carian, susun, halaman; cetak kad (semua peranan staf) dan surat (Admin/Kerani, termasuk "semua yang sepadan", maksimum 200); muat turun CSV (sel dilindungi daripada formula injection).
- **Kadar K**: Admin/Kerani tetapkan melalui senarai pilihan (`Tetapan` → `PILIHAN_KADAR`, kosong = 0–1000). Sel sheet ditulis dan disemak semula; penapis sheet dibuka sementara dan dipulihkan.
- **Laporan** (Admin/Bendahari): tunggakan setiap tingkatan, kutipan mengikut bulan selepas tarikh asas, bilangan dibatalkan, muat naik terkini (Admin boleh batal kumpulan).
- **Pelajar baharu** (Admin): disisip selepas pelajar terakhir tab; Y=0, Q=yuran awal; No. Maktab/KP mesti unik.
- **Pengguna** (Admin): tambah/ubah/padam; tidak boleh padam diri sendiri atau Admin terakhir; tukar kata laluan/peranan menamatkan sesi pengguna itu.
- **Tetapan** (Admin): bilangan bulan, tarikh akhir bayar, pilihan K; tarikh asas hanya boleh diubah dengan kotak pengesahan.
- **Akaun**: tukar kata laluan sendiri (sesi lain ditamatkan).
- Belum diuji: `insertRowsAfter` pada sheet sebenar, masa pelaksanaan Apps Script untuk sheet besar.

## Peringkat 5 — naik tingkatan, import, pelancaran (`Naik.gs`, `Pelancaran.gs`)

- **Naik tingkatan** (Admin, sekali setahun, selepas bulan caruman terakhir dan semua bayaran dimuat naik): pratonton → taip `NAIK TINGKATAN` → **sandaran penuh fail di Drive** (jika gagal, tiada apa diubah) → sheet `Arkib_<tahun>` (semua baris + tindakan + Y/Q akhir) → F4→F5 … F1→F2, F5 dikeluarkan (tamat) → tarikh asas = hari ini. Y baharu = tunggakan caruman semasa (negatif jika bayar lebih awal); Q baharu = tunggakan yuran. Dibawa: nama, KP, No. Maktab, akaun, kategori, K; **kelas, homeroom dan lajur bayaran tahunan dikosongkan**. Pelajar tamat yang bertunggak memerlukan pengakuan. Tidak boleh diulang pada tahun yang sama.
- Bayaran dalam tab `Bayaran` kekal (dipadan melalui No. Maktab; ditolak automatik kerana sebelum tarikh asas baharu).
- **Import pelajar** (Admin, CSV: nama, no_kp, no_maktab, no_akaun, tingkatan, kelas, homeroom, kadar, yuran): pratonton, semua-atau-tiada; semak No. KP/Maktab unik; disisip sebelum baris jumlah.
- **Semak pelancaran**: senarai semak (Admin, kata laluan hash, kadar K, KP/Maktab unik, bayaran tanpa pelajar, tarikh akhir bayar, logo).
- **Pelancaran sebenar**: tukar `SS_ID` dalam `Config.gs` kepada sheet sebenar hanya selepas semakan lulus dan dengan kebenaran pemilik; buat salinan sheet dahulu; kekalkan Akses ibu bapa DITUTUP sehingga yakin.
- Belum diuji: sandaran Drive, `deleteRows` dan masa pelaksanaan pada Apps Script/sheet sebenar. Cuba naik tingkatan pada salinan sheet ujian dahulu.

## Ujian

```bash
node v3/test/auth.test.js       # 35 ujian log masuk, peranan, suis akses
node v3/test/kewangan.test.js   # 51 ujian peraturan kewangan, peruntukan bulanan dan status ibu bapa
node v3/test/bayaran.test.js    # 34 ujian muat naik, rekod manual, batal, carian
node v3/test/surat.test.js      # 19 ujian surat dan kad
node v3/test/csv.test.js        # penghurai CSV
node v3/test/pengurusan.test.js # 37 ujian senarai, K, pelajar baharu, laporan, pengguna, tetapan
node v3/test/naik.test.js       # 17 ujian naik tingkatan, import, semakan pelancaran
node v3/test/e2e.js             # 30 ujian pelayar (Playwright): Login.html + Staf.html + Staf2.html sebenar
```

Yang **tidak** diuji secara automatik: paparan sebenar dalam pelayar, `HtmlService`, kebenaran OAuth dan penempatan (deploy) — semak sendiri pada sheet ujian.

## Pasang (sheet ujian sahaja)

1. Buka projek Apps Script **baharu** yang terikat pada salinan ujian (jangan guna projek yang menunjuk ke sheet sebenar).
2. Salin `Config.gs`, `Util.gs`, `Pelajar.gs`, `Kewangan.gs`, `Bayaran.gs`, `Surat.gs`, `Laporan.gs`, `Pengurusan.gs`, `Naik.gs`, `Pelancaran.gs`, `Auth.gs`, `Code.gs`, `Login.html`, `Staf.html`, `Staf2.html`, `Stylesheet.html` dan `appsscript.json` (daripada folder `v3/`).
3. Dalam `Tetapan`, pastikan baris `AKSES_IBUBAPA` ada nilai `ON` untuk menguji ibu bapa; `OFF` untuk menutup.
4. Deploy sebagai Web app (Execute as: Me).
