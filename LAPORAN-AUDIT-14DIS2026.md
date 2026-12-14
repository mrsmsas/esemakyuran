# Ringkasan audit data eYuran (setakat 14 Dis 2026)

Versi ini tanpa maklumat pelajar. Senarai penuh (dengan No. Maktab) ada dalam `LAPORAN-AUDIT-14DIS2026.local.md`, diabaikan git (`*.local.md`).

## Kritikal
- **[SELESAI 14 Dis 2026 — 136 baris pendua dibuang, 151 pelajar kekal; sandaran Drive dibuat]** F2 mengandungi senarai pelajar dua kali: 287 baris, 151 No. Maktab unik (blok baris 2–149 dan 151–288). 27 pasangan nilai berbeza. Jumlah tunggakan (Y) F2 dikira dua kali (RM43,940 berbanding ~RM25,060). Kesan: log masuk membaca blok lapuk, senarai admin dan surat berkelompok berganda.
- **Tunggakan 2026 terlalu rendah** untuk 15 pelajar (F1 5, F2 2, F3 1, F4 7): lajur tunggakan tahun semasa dan Y tidak sepadan W − X.
- **`#VALUE!`** pada 2 baris (F1 1, F4 1): lajur kadar mengandungi teks.

## Tinggi
- Baki negatif (bayaran lebih): F1 3, F2 ~18, F3 5, F4 6, F5 9.
- Login: 2 No. Maktab ada baris baharu (F3); 1 pasangan No. Maktab/KP berganda (F3); 2 baris tanpa No. Maktab/KP (F4); 1 KP hilang sifar (F4); 3 pasang No. Akaun berganda (F4).

## Sederhana
- Pelajar berhenti hanya ditanda warna (F1 12, F2 4, F3 2, F4 8): masih dikira dan menerima notis.
- Footer sheet dibaca sebagai pelajar (dibaiki dalam `getAllStudents`).
- Format tidak konsisten: label kelas F5, format tarikh, nombor bertaip teks.
- Lajur tunggakan 2026 berbeza mengikut tab: F1=R, F2=S, F3=T, F4=U, F5=V.
