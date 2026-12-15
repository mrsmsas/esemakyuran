# eYuran v3 — dibina semula dari kosong

Web app Google Apps Script + Google Sheet untuk semakan dan pengurusan yuran/caruman pelajar MRSM Sultan Azlan Shah.
Data kekal dalam Google Sheet (tab `F1`–`F5` susun atur sedia ada, `Admin`, `Tetapan`, `Audit`).

> `SS_ID` dalam `Config.gs` menunjuk ke **sheet ujian** (`UJIAN_ full pelajar yuran caruman`). Jangan tukar ke sheet sebenar tanpa kebenaran pemilik sistem.

## Peringkat

| # | Skop | Status |
|---|------|--------|
| 1 | Asas: sambungan sheet, log masuk (staf & ibu bapa), peranan, suis akses ibu bapa, audit, ujian | **siap (draf untuk semakan)** |
| 2 | Ibu bapa: semak status anak sendiri (surat PDF menyusul) | **siap (draf untuk semakan)** |
| 3 | Kerani: rekod bayaran, muat naik fail transaksi (CSV), batal, carian; skrin staf | **siap (draf untuk semakan)** — cetak surat/kad menyusul |
| 4 | Bendahari: laporan; Admin: pelajar, tetapan, pengguna | belum |
| 5 | Naik tingkatan dan pelancaran | belum |

## Peringkat 1 — apa yang ada

- **Log masuk staf**: tab `Admin` (Nama | Username | Kata laluan | Peranan). Kata laluan di-hash (SHA-256 + salt). Kata laluan teks biasa lama diterima sekali dan terus dinaik taraf. 5 percubaan gagal = kunci 10 minit.
- **Log masuk ibu bapa**: No. Maktab + No. KP pelajar. Mesej ralat sama untuk ID/KP salah. Had percubaan setiap No. Maktab. Respons hanya memulangkan nama, No. Maktab dan kelas.
- **Peranan** (`Admin`, `Kerani`, `Bendahari`) disemak **di pelayan** (`wajibStaf_`). Peranan tak dikenali dianggap `Kerani`.
- **Suis `AKSES_IBUBAPA`** (tab `Tetapan`, kunci di A, nilai di B): **tertutup secara lalai** — jika tiada atau tidak difahami, ibu bapa ditolak. Sesi ibu bapa yang sedang aktif turut terhenti bila suis ditutup. Hanya Admin boleh menukarnya (`tetapAksesIbuBapa`), dan ia direkod dalam `Audit`.
- Fungsi pembantu berakhir dengan `_` supaya tidak boleh dipanggil dari pelayar; ujian memeriksa ini.

## Peringkat 2 — peraturan kewangan (`Kewangan.gs`)

- Caruman sebulan berbeza bagi setiap pelajar (60/80/100); yang digunakan ialah **kolum Y** (tunggakan caruman), angka asas **sehingga 14 Dis 2026**.
- **Bayaran ditolak daripada Y** (tunggakan lama dahulu — Y sudah jumlah keseluruhan). Hanya bayaran **bertarikh selepas 14 Dis** dikira; yang pada/sebelumnya sudah ada dalam Y dan **diabaikan**. Tarikh asas boleh ditukar dalam `Tetapan` (`TARIKH_ASAS`, dd/mm/yyyy).
- **Kolum Z** diabaikan, kecuali jika negatif = **lebihan bayaran**.
- **Kolum Q** (tunggakan yuran pendaftaran) ditolak oleh bayaran yuran, berasingan daripada caruman. Lebihan yuran dipaparkan berasingan.
- Kod bayaran dalam fail transaksi: `Wang Caruman` → Y; `Pendaftaran (Baru) Tingkatan 1/4 (2026)`, `Pendaftaran Tingkatan 2–5 (2026)`, `Tunggakan Pendaftaran` → Q. Kod lain **tidak dikira senyap**; ia akan dilaporkan semasa pratonton muat naik (peringkat 3).
- Bayaran disimpan dalam tab baharu **`Bayaran`** (satu baris satu transaksi; status AKTIF/BATAL). Tab `Lejar` lama tidak digunakan oleh v3.
- Wang dikira dalam sen (tiada ralat titik terapung). Ibu bapa hanya boleh melihat anak sendiri; fungsi `statusSaya(token)` tidak menerima ID pelajar daripada pelayar.

> **Perlu dipastikan sebelum pelancaran:** kolum Y dan Q dalam F1–F5 mesti **nilai tetap** (bukan formula yang menjumlahkan Lejar/Bayaran), jika tidak bayaran akan ditolak dua kali. Pemeriksaan ini akan ditambah pada peringkat 3.

## Peringkat 3 — bayaran

- **Muat naik CSV** (`Pecahan_Bayaran_MRSM.csv`): lajur wajib `trx_ref, trx_time, kod_bayaran, student_id, sum_val`. Dipadankan melalui **No. KP** (`student_id`). Pratonton dahulu (tiada apa disimpan); pelayan **menyemak semula** semasa menyimpan dan hanya baris `BARU` disimpan.
- Baris dilangkau dan dilaporkan: **sebelum/pada tarikh asas**, **pendua** (`trx_ref` sudah ada atau berulang), **tiada padanan KP**, **KP berganda**, **kod bayaran tidak dikenali**, **tarikh/jumlah tidak sah**, dan **caruman_val ≠ sum_val**. Nama berbeza = amaran (baris tetap dipadankan melalui KP).
- **Rekod manual** satu bayaran (Kerani/Admin): tarikh mesti selepas tarikh asas (jika tidak, bayaran tidak akan dikira, jadi ditolak dengan sebab).
- **Batal**: sebab wajib; baris tidak dipadam (status `BATAL` + siapa/bila/sebab); semua dalam `Audit`. Batal satu kumpulan muat naik = Admin sahaja. `trx_ref` yang dibatalkan boleh dimuat naik semula.
- Peranan: Kerani/Admin tulis; **Bendahari hanya baca** (cari + lihat bayaran); ibu bapa tiada capaian staf.
- Fail **Excel (.xlsx)**: belum disokong terus. Simpan/eksport sebagai **CSV** dahulu.
- Had: 5,000 baris setiap muat naik. `LockService` digunakan untuk mengelak dua muat naik serentak menulis pendua.
- Tidak diuji dalam Apps Script sebenar: `LockService`, had masa pelaksanaan untuk fail besar, dan paparan pada telefon.

## Ujian

```bash
node v3/test/auth.test.js       # 35 ujian log masuk, peranan, suis akses
node v3/test/kewangan.test.js   # 37 ujian peraturan kewangan dan status ibu bapa
node v3/test/bayaran.test.js    # 34 ujian muat naik, rekod manual, batal, carian
node v3/test/csv.test.js        # penghurai CSV
node v3/test/e2e.js             # 14 ujian pelayar (Playwright): Login.html + Staf.html sebenar
```

Yang **tidak** diuji secara automatik: paparan sebenar dalam pelayar, `HtmlService`, kebenaran OAuth dan penempatan (deploy) — semak sendiri pada sheet ujian.

## Pasang (sheet ujian sahaja)

1. Buka projek Apps Script **baharu** yang terikat pada salinan ujian (jangan guna projek yang menunjuk ke sheet sebenar).
2. Salin `Config.gs`, `Util.gs`, `Pelajar.gs`, `Kewangan.gs`, `Bayaran.gs`, `Auth.gs`, `Code.gs`, `Login.html`, `Staf.html`, `Stylesheet.html` dan `appsscript.json` (daripada folder `v3/`).
3. Dalam `Tetapan`, pastikan baris `AKSES_IBUBAPA` ada nilai `ON` untuk menguji ibu bapa; `OFF` untuk menutup.
4. Deploy sebagai Web app (Execute as: Me).
