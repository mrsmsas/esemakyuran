# Pasang paparan resit pada kad (5 langkah)

1. **Fail baharu** dalam projek Apps Script bernama `Resit` — tampal seluruh `Resit.gs`.
2. **Code.gs**, dalam `loginParent`, gantikan baris `return { success:true, role:'parent', student: mapRow(...) };` dengan:
   ```js
   const student = mapRow(row, rowIndex, sheetName, headers);
   try { student.resit = getResitByKp_(student.maklumatDiri.noKp); } catch (e) { student.resit = []; }
   return { success:true, role:'parent', student: student };
   ```
3. **Login.html**: tambah kad `jadualResit` dan fungsi `renderResit` (lihat commit), dan panggil `renderResit(res.student.resit)` selepas `renderParent(res.student)`.
4. **Services (+)** → tambah **Drive API v3**.
5. Jalankan `importResitDariFolder` sekali (beri kebenaran) — jangkaan: **1390 ditambah, RM 337544.00**. Kemudian **Deploy → New version**.

Import selamat dijalankan berulang kali (rujukan sedia ada dilangkau).
