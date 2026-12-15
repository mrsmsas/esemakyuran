# eYuran v3 — dibina semula dari kosong

Web app Google Apps Script + Google Sheet untuk semakan dan pengurusan yuran/caruman pelajar MRSM Sultan Azlan Shah.
Data kekal dalam Google Sheet (tab `F1`–`F5` susun atur sedia ada, `Admin`, `Tetapan`, `Audit`).

> `SS_ID` dalam `Config.gs` menunjuk ke **sheet ujian** (`UJIAN_ full pelajar yuran caruman`). Jangan tukar ke sheet sebenar tanpa kebenaran pemilik sistem.

## Peringkat

| # | Skop | Status |
|---|------|--------|
| 1 | Asas: sambungan sheet, log masuk (staf & ibu bapa), peranan, suis akses ibu bapa, audit, ujian | **siap (draf untuk semakan)** |
| 2 | Ibu bapa: semak status dan surat anak sendiri | belum |
| 3 | Kerani: rekod bayaran (Lejar), cetak surat dan kad | belum |
| 4 | Bendahari: laporan; Admin: pelajar, tetapan, pengguna | belum |
| 5 | Naik tingkatan dan pelancaran | belum |

## Peringkat 1 — apa yang ada

- **Log masuk staf**: tab `Admin` (Nama | Username | Kata laluan | Peranan). Kata laluan di-hash (SHA-256 + salt). Kata laluan teks biasa lama diterima sekali dan terus dinaik taraf. 5 percubaan gagal = kunci 10 minit.
- **Log masuk ibu bapa**: No. Maktab + No. KP pelajar. Mesej ralat sama untuk ID/KP salah. Had percubaan setiap No. Maktab. Respons hanya memulangkan nama, No. Maktab dan kelas.
- **Peranan** (`Admin`, `Kerani`, `Bendahari`) disemak **di pelayan** (`wajibStaf_`). Peranan tak dikenali dianggap `Kerani`.
- **Suis `AKSES_IBUBAPA`** (tab `Tetapan`, kunci di A, nilai di B): **tertutup secara lalai** — jika tiada atau tidak difahami, ibu bapa ditolak. Sesi ibu bapa yang sedang aktif turut terhenti bila suis ditutup. Hanya Admin boleh menukarnya (`tetapAksesIbuBapa`), dan ia direkod dalam `Audit`.
- Fungsi pembantu berakhir dengan `_` supaya tidak boleh dipanggil dari pelayar; ujian memeriksa ini.

## Ujian

```bash
node v3/test/auth.test.js     # 35 ujian logik pelayan (Sheets & Apps Script ditiru)
```

Yang **tidak** diuji secara automatik: paparan sebenar dalam pelayar, `HtmlService`, kebenaran OAuth dan penempatan (deploy) — semak sendiri pada sheet ujian.

## Pasang (sheet ujian sahaja)

1. Buka projek Apps Script **baharu** yang terikat pada salinan ujian (jangan guna projek yang menunjuk ke sheet sebenar).
2. Salin `Config.gs`, `Util.gs`, `Pelajar.gs`, `Auth.gs`, `Code.gs`, `Login.html`, `Stylesheet.html` dan `appsscript.json` (daripada folder `v3/`).
3. Dalam `Tetapan`, pastikan baris `AKSES_IBUBAPA` ada nilai `ON` untuk menguji ibu bapa; `OFF` untuk menutup.
4. Deploy sebagai Web app (Execute as: Me).
