# eYuran v2 — MRSM Sultan Azlan Shah (cabang `sistem-baru`)

Sistem semakan & pengurusan yuran/caruman pelajar. **Versi 2: semua data diisi dan diurus melalui web app**;
Google Sheet hanya pangkalan data dan **susun atur Excel asal (tab F1–F5, lajur A–Z) tidak berubah**.

> Cabang ini menyasar **SALINAN UJIAN** (`SS_ID` dalam `Config.gs`). Sheet sebenar tidak disentuh.
> Cabang `main` ialah versi lama yang sedang digunakan.

## Peranan

| | Kerani | Admin |
|---|:-:|:-:|
| Lihat senarai, tapis, cetak surat (seorang / pukal) | ✔ | ✔ |
| Rekod bayaran | ✔ | ✔ |
| Pilih kadar caruman setiap pelajar (dropdown) | ✔ | ✔ |
| Sunting / batal bayaran (semua diaudit) | ✔ | ✔ |
| Tambah / sunting / import pelajar | | ✔ |
| Naik tingkatan, Tetapan (senarai pilihan kadar), Urus pengguna | | ✔ |

Peranan dikuatkuasakan **di server** (`requireRole_`), bukan sekadar disembunyikan dalam skrin.

## Struktur kod

| Fail | Fungsi |
|---|---|
| `Config.gs` | ID sheet, pemalar, peta lajur, letterhead surat |
| `Data.gs` | Capaian tab/tetapan, cari pelajar, `mapRow`, audit, senarai pelajar |
| `Auth.gs` | Log masuk (hash + had percubaan), sesi, peranan, pengurusan pengguna |
| `Ledger.gs` | **Lejar bayaran (Cara A)**: rekod, batal, paparan |
| `Pelajar.gs` | Tambah / sunting / import pukal (dengan semakan dahulu), kelas pukal, tetapan |
| `Naik.gs` | Naik tingkatan akhir tahun (semakan, sandaran, arkib, anjak tahun) |
| `Setup.gs` | Sediakan sistem pada sheet (idempotent) |
| `Kad.gs` | Data **Kad Rekod Bayaran Yuran Persekolahan** (salinan fail akhir tahun) |
| `Pdf.gs` | Surat notis tunggal & berkelompok |
| `Code.gs` | `doGet` + log masuk ibu bapa |
| `Login.html`, `Admin.html`, `Stylesheet.html` | Antara muka |

## Cara A — lejar bayaran (satu bayaran, tunggakan dahulu)

- Staf memasukkan **satu bayaran** (jumlah, tarikh bayaran, no. resit). Sistem **menolak tunggakan lama dahulu** (tahun tertua dahulu),
  kemudian baki ke tahun semasa. Skrin menunjukkan pelan peruntukan sebelum disimpan; lebihan bayaran minta pengesahan.
- Setiap bayaran ialah satu "kumpulan" baris dalam tab **Lejar**. Bahagian tahun semasa dikira oleh formula
  `X = baki awal + SUMIFS(Lejar …)`; formula W, X, Y, Z dan slot tahun semasa **tidak pernah ditimpa**. Yuran pendaftaran dibayar berasingan.
- **Lejar** ialah skrin kerja: tapis (nama, tarikh, jenis, status, tahun, staf), **pilih**, **sunting** (tarikh, resit, catatan, jumlah —
  jika jumlah berubah, peruntukan dikira semula), **batal** (sebab wajib), CSV, dan cetak kad pelajar terpilih.
- Admin **dan** Kerani boleh sunting/batal; semuanya direkod dalam tab **Audit** (sebelum/selepas). Bayaran tahun lepas tidak boleh disunting/batal
  selepas naik tingkatan (pelarasan oleh Admin).

## Kad Rekod Bayaran (salinan fail akhir tahun)

Menyerupai kad kertas sedia ada: tajuk MRSM SAS, nama, no. KP, alamat, kategori, no. akaun / no. maktab (kotak), telefon, tarikh daftar, homeroom
dan **dua jadual tahun** (kiri/kanan): Yuran Pendaftaran + Januari–Disember dengan *Tarikh Bayaran, No. Resit, Jumlah Bayaran, Jumlah Tunggakan*.

- **Pratonton dahulu** (susun atur kad penuh di skrin), kemudian *Cetak / Simpan PDF* (`@page` **A4 landskap**, satu helaian setiap pelajar). Pilih pelajar di *Senarai & Cetak* atau di *Lejar*. Kad hanya dipaparkan semasa pratonton/cetak; skrin kerja ialah Lejar.
- Bayaran diperuntukkan kepada bulan secara kronologi (bulan tertua dahulu; kadar sebulan; bil. bulan & bulan mula dalam *Tetapan*);
  satu bulan boleh menerima beberapa bayaran (tarikh terakhir & semua resit dipaparkan). Bayaran sebelum sistem ini (baki awal) tiada tarikh/resit.
- Tahun lepas dicetak dari tab **Rekod Tahunan** (gambar kewangan yang ditulis semasa naik tingkatan) + Lejar.
  Kad tahun yang sama **tidak berubah** sebelum/selepas naik tingkatan (diuji).
- Alamat tetap & no. telefon (tiada dalam F1–F5) disimpan dalam tab pilihan **Tambahan** (No. Maktab | Alamat | Telefon) — susun atur F1–F5 tidak berubah.
- Cetak kad tahun semasa **sebelum** naik tingkatan (kotak pengesahan wajib dalam skrin Naik Tingkatan).

## Kadar caruman (setiap pelajar)

Kadar berbeza bagi setiap individu. Admin mengisi **senarai pilihan kadar** di *Tetapan* (cth. `0, 50, 80, 100`; kali pertama diisi
automatik daripada kadar sedia ada dalam F1–F5 oleh `sediakanSistem`). Staf (Kerani/Admin) memilih kadar setiap pelajar melalui dropdown
**Kadar Sebulan** di *Senarai & Cetak*; perubahan terus mengira semula baki (W = kadar × bulan) dan direkod dalam Audit.
Kadar di luar senarai ditolak di pelayan. Import pelajar mesti mengandungi lajur *KADAR CARUMAN SEBULAN* daripada senarai.

## Cetak draf

Kad rekod dan surat dipaparkan sebagai **pratonton (draf)** dahulu; cetak hanya selepas disemak.

## Naik tingkatan

Setiap tab mempunyai tetingkap 5 tahun (slot 1..5 = tahun pelajar di Tingkatan 1..5), jadi **baris dipindah tanpa mengubah angka**
dan pengepala tahun tab dianjak +1:

`F5` → arkib `F5 2026` (nilai dibekukan, masih boleh dicari & dibayar) · `F4→F5` · `F3→F4` · `F2→F3` · `F1→F2` · `F1` dikosongkan.
**Semua tunggakan (semua tahun) digabung menjadi SATU jumlah pada lajur tahun yang berakhir** (cth. "2026" = jumlah hingga 2026);
lajur tahun lama dikosongkan dan sistem seterusnya hanya membaca jumlah itu (pecahan asal disimpan dalam tab `Rekod Tahunan`).
Paparan ibu bapa kekal seperti dulu. **Kadar setiap pelajar dibawa tanpa perubahan**; staf memilih kadar tahun baharu melalui dropdown.
Sandaran penuh (salinan spreadsheet) dibuat dahulu secara automatik.

## Pasang pada salinan ujian

1. Cipta projek Apps Script baharu; salin semua `*.gs`, `*.html`, `appsscript.json`.
2. `SS_ID` dalam `Config.gs` mesti ID **salinan ujian**.
3. Jalankan `pratontonSediakanSistem` dahulu (tiada apa diubah; lihat tab **Pratonton Setup**: baki sekarang vs baki baharu). Jika betul, jalankan fungsi `sediakanSistem` sekali (beri kebenaran). Bayaran yang sudah ada dalam Lejar tidak dikira dua kali (baki awal = X lama − jumlah Lejar). Semak tab **Semakan** untuk pelajar yang nilainya tidak konsisten.
4. Di tab **Admin**: tukar peranan akaun kerani kepada `Kerani`. Kata laluan lama (teks biasa) dinaik taraf kepada hash pada log masuk pertama; **tukar kata laluan semua akaun**.
5. Deploy → Web app (Execute as: Me, Access: Anyone).

## Ujian

```bash
node test/backend.test.js        # 61 ujian logik pelayan (Sheets & Apps Script ditiru)
NODE_PATH=$(npm root -g) node test/e2e.js /tmp   # 27 ujian pelayar (Playwright) -> kod pelayan sebenar
```

Ujian menggunakan tiruan Google Sheets/Apps Script (`test/gas-mock.js`). **Penukaran HTML→PDF sebenar, thumbnail Drive,
`makeCopy` dan kebenaran OAuth hanya boleh diuji dalam Apps Script** — uji dengan 2–3 pelajar dahulu.

## Log masuk ibu bapa

ID = **No. Maktab**, kata laluan = **No. KP pelajar** (12 digit; sempang dan ruang diabaikan). Mesej ralat sama sama ada No. Maktab
atau No. KP yang salah. 5 percubaan gagal bagi satu No. Maktab menguncinya selama 10 minit. Pelajar tanpa No. KP yang sah diminta
menghubungi pejabat, dan disenaraikan dalam tab **Semakan** setiap kali `sediakanSistem` dijalankan.

## Belum dibuat / perlu dibincang

- Perlindungan sheet (hanya skrip boleh edit) — hidupkan semasa pelancaran.
- Lebihan bayaran (baki negatif) tidak dibawa ke tahun depan secara automatik (amaran dipaparkan).

## Status cabang (disatukan 15 Dis 2026)

Cabang ini = eYuran v2 (`sistem-baru` + kerja UI/ujian), ialah **satu-satunya versi yang diteruskan**.
Empat isu keselamatan lama sudah dibaiki dalam v2: kata laluan di-hash (`Auth.gs`), surat tunggal terikat pada sesi
(`generateStatementPDF(token, …)` — ibu bapa hanya boleh dapat surat anak sendiri), had percubaan log masuk ibu bapa,
dan bayaran melalui Lejar (lebihan dikesan, bukan dilog penuh).

Cabang lama yang digantikan (tidak perlu digabung): `jolly-mccarthy` (tampalan sistem lama), `wonderful-newton` (suis tutup capaian),
`kind-mendel` (nama tab huruf besar — sudah ada dalam v2), `laughing-pasteur` (Resit.gs — digantikan Lejar/Kad), `project-thread`, `jolly-franklin` (sudah termasuk di sini).
