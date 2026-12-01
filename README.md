# eYuran — MRSM Sultan Azlan Shah

Sistem semakan status yuran dan caruman pelajar (Google Apps Script web app + Google Sheets).

## Struktur

| Fail | Fungsi |
|------|--------|
| `Code.gs` | Backend: log masuk, data pelajar, rekod bayaran, jana notis PDF |
| `Login.html` | UI: log masuk, dashboard ibu bapa, panel admin |
| `Stylesheet.html` | CSS (di-include oleh `Login.html`) — **belum ditambah, lihat nota di bawah** |
| `appsscript.json` | Manifest projek Apps Script |

Data disimpan dalam Google Sheet (tab `F1`–`F5`, `Admin`, `Log Transaksi`). ID sheet ada dalam `Code.gs` (`SS_ID`).

## Nota

- `Stylesheet.html` perlu disalin dari projek Apps Script asal ke repo ini.
- Jangan commit kata laluan, token atau data pelajar ke repo.

## Penggunaan dengan clasp

```bash
npm i -g @google/clasp
clasp login
clasp clone <SCRIPT_ID>   # atau: clasp push dari repo ini
```

## Isu keselamatan yang diketahui (untuk dibaiki)

1. Fungsi server (`getAllStudents`, `rekodBayaran`, `generateStatementPDF`) tiada semakan kebenaran.
2. Kata laluan admin disimpan sebagai teks biasa dalam tab `Admin`.
3. Data sheet dimasukkan ke `innerHTML` tanpa escape (risiko XSS).
4. `rowIndex` dan `namaAdmin` dipercayai terus daripada pelayar.
