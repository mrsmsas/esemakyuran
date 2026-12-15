/************************************************************
 * eYuran v3 — MRSM Sultan Azlan Shah
 * Config.gs — Konfigurasi & pemalar
 ************************************************************/

// ID spreadsheet. SEMASA = SALINAN UJIAN ("UJIAN_ full pelajar yuran caruman").
// JANGAN tukar ke sheet sebenar sehingga pemilik sistem membenarkan (peringkat pelancaran).
const SS_ID = "16syAfyIy_bHGs6VXDVybkd3sMG_4XyqiIwfB-Poyi-E";

const SHEET_ADMIN   = "Admin";     // pengguna staf: Nama | Username | Kata laluan (hash) | Peranan
const SHEET_TETAPAN = "Tetapan";   // pasangan kunci (A) / nilai (B)
const SHEET_AUDIT   = "Audit";     // log tindakan: Tarikh | Oleh | Tindakan | Rujukan | Sebelum | Selepas

const ACTIVE_TABS = ['F1', 'F2', 'F3', 'F4', 'F5'];

// Peranan staf. Ibu bapa tiada peranan staf; mereka guna sesi berasingan (par_).
const ROLE_ADMIN     = 'Admin';
const ROLE_KERANI    = 'Kerani';
const ROLE_BENDAHARI = 'Bendahari';

// Sesi (CacheService; had maksimum 6 jam)
const SESSION_TTL_STAF   = 6 * 60 * 60;
const SESSION_TTL_PARENT = 2 * 60 * 60;
const LOGIN_MAX_FAIL = 5;
const LOGIN_LOCK_SEC = 600;
const PASSWORD_MIN   = 8;

// Peta lajur tetap tab F1–F5 (A–Z) — susun atur Excel sedia ada TIDAK berubah
const COL = {
  NAMA:1, BANTUAN:2, NO_KP:3, NO_MAKTAB:4, NO_AKAUN:5,
  KATEGORI:6, TARIKH_DAFTAR:7, TINGKATAN_COL:8, KELAS:9, GURU:10,
  KADAR:11,
  TYR_1:12, TYR_2:13, TYR_3:14, TYR_4:15, TYR_5:16,
  JML_TGK_YUR:17,
  TCR_1:18, TCR_2:19, TCR_3:20, TCR_4:21, TCR_5:22,
  JML_CARUMAN_PATUT:23, BAYARAN_SEMASA:24, JML_TGK_CARUMAN:25, BAKI:26
};
const LAST_COL = 26;

const MESEJ_IBUBAPA_TUTUP = "Semakan status yuran ditutup sementara. Sila cuba semula kemudian.";
