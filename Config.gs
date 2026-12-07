/************************************************************
 * eYuran v2 — MRSM Sultan Azlan Shah
 * Config.gs — Konfigurasi & pemalar
 ************************************************************/

// ID spreadsheet. SEMASA = SALINAN UJIAN. Tukar ke ID sheet sebenar hanya semasa pelancaran.
const SS_ID = "1-qejiM2L0rSTmbFwXklc11KL-RK6yYxVlWMBE3RejHk";

const SHEET_ADMIN   = "Admin";          // pengguna sistem (nama, username, kata laluan [hash], peranan)
const SHEET_LEJAR   = "Lejar";          // lejar bayaran (sumber tunggal bayaran)
const SHEET_TETAPAN = "Tetapan";        // B1 = tahun semasa, B2 = bil. bulan caruman, PILIHAN_KADAR = senarai kadar untuk dropdown
const SHEET_AUDIT   = "Audit";          // log perubahan data (pelajar, tetapan, pengguna, naik tingkatan)
const SHEET_SEMAKAN = "Semakan";        // laporan semakan konsistensi data
const SHEET_TAMBAHAN = "Tambahan";      // pilihan: No. Maktab | Alamat tetap | No. telefon (untuk kad rekod)
const SHEET_REKOD_TAHUNAN = "Rekod Tahunan"; // gambar kewangan setiap pelajar pada hujung tahun (ditulis semasa naik tingkatan)

const ACTIVE_TABS = ['F1', 'F2', 'F3', 'F4', 'F5'];
const TAMAT_RE    = /^F5 (\d{4})$/;     // tab arkib: "F5 2026"

const ROLE_ADMIN  = 'Admin';            // kerani pentadbiran: semua
const ROLE_KERANI = 'Kerani';           // key-in bayaran & cetak surat sahaja

// ---- Letterhead PDF ----
const LOGO_FILE_ID      = "1RJziSnp4Q7htfunUumpgFV0ofKL9e6Y3"; // Logo MARA+MRSM (kanan atas)
const LOGO_JATA_FILE_ID = "1G-g26VFAdyItRQ-ZJXh5d_PBscj8KtFV"; // Jata Negara (kiri)
const LOGO_MARA_FILE_ID = "";                                   // tidak digunakan (logo gabungan di atas)
const SCHOOL_NAME    = "MRSM SULTAN AZLAN SHAH";
const SCHOOL_TEL     = "05-7524900";
const SCHOOL_FAKS    = "05-7524901";
const SCHOOL_WEB     = "www.mara.gov.my";
const PENGETUA_NAMA  = "KHAIRIL AZRI BIN MOHD HABIBOLLAH";
const EMEL_CARUMAN   = "caruman@mrsmsultanazlanshah.edu.my";
const PIC_NAMA       = "Pn. Siti Zuraidah";
const PIC_TEL        = "05-752 4900";

// ---- Peta lajur tetap (A–Z) — susun atur Excel TIDAK berubah ----
const COL = {
  NAMA:1, BANTUAN:2, NO_KP:3, NO_MAKTAB:4, NO_AKAUN:5,
  KATEGORI:6, TARIKH_DAFTAR:7, TINGKATAN_COL:8, KELAS:9, GURU:10,
  KADAR:11,                                          // K — kadar caruman sebulan
  TYR_1:12, TYR_2:13, TYR_3:14, TYR_4:15, TYR_5:16,  // L–P tunggakan yuran pendaftaran (slot = tahun Tingkatan 1..5)
  JML_TGK_YUR:17,                                    // Q (formula)
  TCR_1:18, TCR_2:19, TCR_3:20, TCR_4:21, TCR_5:22,  // R–V tunggakan caruman (slot = tahun Tingkatan 1..5)
  JML_CARUMAN_PATUT:23,                              // W (formula) = kadar x bulan
  BAYARAN_SEMASA:24,                                 // X (formula) = baki awal + SUMIFS(Lejar)
  JML_TGK_CARUMAN:25,                                // Y (formula)
  BAKI:26                                            // Z (formula) = W - X
};
const TYR = [COL.TYR_1, COL.TYR_2, COL.TYR_3, COL.TYR_4, COL.TYR_5];
const TCR = [COL.TCR_1, COL.TCR_2, COL.TCR_3, COL.TCR_4, COL.TCR_5];
const LAST_COL  = 26;
const ROW_START = 2;

// ---- Lejar ----
const LEJAR_HEAD = ['ID','Tarikh','Nama','No. Maktab','Tab','Jenis','Slot','Jumlah (RM)','Catatan','Oleh','Status','Tarikh Batal','Oleh Batal','Sebab Batal','Tahun','Tarikh Bayaran','No. Resit','Kumpulan'];
const LJ = { ID:1, TARIKH:2, NAMA:3, NO_MAKTAB:4, TAB:5, JENIS:6, SLOT:7, JUMLAH:8, CATATAN:9, OLEH:10, STATUS:11, TARIKH_BATAL:12, OLEH_BATAL:13, SEBAB_BATAL:14, TAHUN:15, TARIKH_BAYAR:16, NO_RESIT:17, KUMPULAN:18 };
// CARUMAN = bayaran biasa (tunggakan lama dahulu, baki ke tahun semasa); SEMASA/TGR_CARUMAN = baris pecahan dalam lejar
const JENIS = { CARUMAN:'CARUMAN', SEMASA:'CARUMAN_SEMASA', TGR_YURAN:'TGR_YURAN', TGR_CARUMAN:'TGR_CARUMAN' };

const BULK_MAX = 40;           // bil. surat maksimum bagi satu fail PDF
