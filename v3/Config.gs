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
const SHEET_BAYARAN = "Bayaran";   // satu baris bagi satu transaksi bayaran (tab "Lejar" lama tidak digunakan oleh v3)

// Tab Bayaran: lajur (1-berasaskan)
const BAYARAN_HEAD = ['ID','Rujukan','Tarikh Bayaran','Tarikh Rekod','No. KP','No. Maktab','Tab','Nama','Jenis','Jumlah (RM)','Sumber','Oleh','Status','Kumpulan','Catatan','Tarikh Batal','Oleh Batal','Sebab Batal'];
const BYR = { ID:1, RUJUKAN:2, TARIKH_BAYAR:3, TARIKH_REKOD:4, NO_KP:5, NO_MAKTAB:6, TAB:7, NAMA:8, JENIS:9, JUMLAH:10, SUMBER:11, OLEH:12, STATUS:13, KUMPULAN:14, CATATAN:15, TARIKH_BATAL:16, OLEH_BATAL:17, SEBAB_BATAL:18 };
const JENIS_CARUMAN = 'CARUMAN';   // ditolak daripada kolum Y
const JENIS_YURAN   = 'YURAN';     // ditolak daripada kolum Q (tunggakan yuran pendaftaran)
const STATUS_AKTIF  = 'AKTIF';
const STATUS_BATAL  = 'BATAL';

// Kolum Y (tunggakan caruman) dan Q (tunggakan yuran pendaftaran) dalam F1–F5 ialah angka ASAS sehingga tarikh ini.
// Hanya bayaran BERTARIKH SELEPAS tarikh ini ditolak daripadanya. Boleh diubah melalui Tetapan TARIKH_ASAS (dd/mm/yyyy).
const TARIKH_ASAS_LALAI = '14/12/2026';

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

// ---- Kop surat & kad (maklumat awam maktab) ----
const LOGO_FILE_ID      = "1RJziSnp4Q7htfunUumpgFV0ofKL9e6Y3"; // Logo MARA+MRSM (kanan atas)
const LOGO_JATA_FILE_ID = "1G-g26VFAdyItRQ-ZJXh5d_PBscj8KtFV"; // Jata Negara (kiri)
const SCHOOL_TEL     = "05-7524900";
const SCHOOL_FAKS    = "05-7524901";
const SCHOOL_WEB     = "www.mara.gov.my";
const PENGETUA_NAMA  = "KHAIRIL AZRI BIN MOHD HABIBOLLAH";
const EMEL_CARUMAN   = "caruman@mrsmsultanazlanshah.edu.my";
const PIC_NAMA       = "Pn. Siti Zuraidah";
const PIC_TEL        = "05-752 4900";
const TARIKH_AKHIR_BAYAR_LALAI = "1 Januari 2027";   // boleh diubah dalam Tetapan: TARIKH_AKHIR_BAYAR (teks)
const SURAT_MAKS = 200;                              // bilangan surat/kad maksimum bagi satu cetakan
