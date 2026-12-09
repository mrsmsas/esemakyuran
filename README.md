# eYuran — MRSM Sultan Azlan Shah

Sistem semakan status yuran dan caruman pelajar (Google Apps Script web app + Google Sheets).

## Struktur

| Fail | Fungsi |
|------|--------|
| `Code.gs` | Backend: log masuk, data pelajar, rekod bayaran, jana notis PDF |
| `Login.html` | UI: log masuk, dashboard ibu bapa, panel admin |
| `Stylesheet.html` | CSS (di-include oleh `Login.html`) |
| `appsscript.json` | Manifest projek Apps Script |

Data disimpan dalam Google Sheet (tab `F1`–`F5`, `Admin`, `Log Transaksi`). ID sheet ada dalam `Code.gs` (`SS_ID`), kini menunjuk ke "SANDARAN sebelum v2 - 7 Dis 2026 - full pelajar yuran caruman".

## Nota

- Jangan commit kata laluan, token atau data pelajar ke repo.

## Penggunaan dengan clasp

```bash
npm i -g @google/clasp
clasp login
clasp clone <SCRIPT_ID>   # atau: clasp push dari repo ini
```

## Ciri admin

- Penapis: tingkatan, kelas, guru homeroom, status tunggakan (lalai: ada tunggakan sahaja), jenis tunggakan, jumlah minimum, susunan, carian.
- Pilih pelajar (satu-satu, semua dipaparkan, atau semua yang ada tunggakan) dan **cetak surat notis berkelompok**: satu PDF, satu helaian setiap pelajar. Maksimum 40 helaian setiap fail (`BULK_MAX`); jika lebih, dijana beberapa fail.
- "Ada tunggakan" bermaksud jumlah Tunggakan Caruman + Tunggakan Pendaftaran > 0 (apa yang tertera dalam surat).

## Keselamatan

- Fungsi admin (`getAllStudents`, `rekodBayaran`, `generateBulkNoticePDF`) memerlukan token sesi yang disemak di server (`CacheService`, 6 jam). Nama dalam Log Transaksi diambil dari sesi, bukan dari pelayar.
- Data sheet di-escape sebelum dipaparkan.

## Isu diketahui (belum dibaiki)

1. Kata laluan admin masih teks biasa dalam tab `Admin` (patut di-hash).
2. `generateStatementPDF(sheetName, rowIndex)` (surat tunggal, digunakan oleh ibu bapa) belum disekat: pengguna boleh menukar `rowIndex` untuk mendapatkan surat pelajar lain.
3. Log masuk ibu bapa (No. Maktab / No. KP) tiada had percubaan.
4. Bayaran melebihi tunggakan dihadkan kepada 0 tetapi log mencatat jumlah penuh.
