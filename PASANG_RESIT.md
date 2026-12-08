# Pasang resit pada kad — untuk eYuran v2 (projek berfail banyak)

`Resit.gs` berdiri sendiri (nama fungsi berawalan `resit`, ID sheet sendiri) — tiada pertembungan dengan fail sedia ada.

## 1. Fail baharu `Resit` — tampal seluruh `Resit.gs`

## 2. Code.gs — dalam `loginParent`, selepas baris `const student = mapRow(row, found + 1, tab, t.headers);` tambah:
```js
    try { student.resit = getResitByKp_(row[COL.NO_KP - 1]); } catch (e) { student.resit = []; }
```

## 3. Login.html
a) Selepas kad "Ringkasan Tunggakan Bayaran" (sebelum `</div>` penutup `.container`) tambah:
```html
    <div class="card">
      <h2>Rekod Bayaran Wang Caruman</h2>
      <div style="overflow-x:auto"><table id="jadualResit" class="tbl-tunggakan"></table></div>
    </div>
```
b) Dalam `<script>`, sebelum `// ---- PDF tunggal` tambah:
```js
  function renderResit(list) {
    list = list || [];
    if (!list.length) { $('jadualResit').innerHTML = '<tbody><tr><td colspan="5" style="font-weight:400">Tiada rekod bayaran.</td></tr></tbody>'; return; }
    let jum = 0;
    const rows = list.map(r => { jum += Number(r.jumlah)||0;
      return `<tr><td>${esc(r.tarikh)}<br><span style="font-weight:400;color:#667">${esc(r.masa)}</span></td><td>${esc(r.noRujukan)}</td><td>${esc(r.jenis)}</td><td>T${esc(r.tingkatan)}</td><td class="jumlah">${RM(r.jumlah)}</td></tr>`; }).join('');
    $('jadualResit').innerHTML = `<thead><tr><th>Tarikh Bayaran</th><th>No. Rujukan / Resit</th><th>Jenis</th><th>Tingkatan</th><th>Jumlah</th></tr></thead>
      <tbody>${rows}<tr><td colspan="4" style="text-align:right">Jumlah dibayar (${list.length} transaksi)</td><td class="jumlah">${RM(jum)}</td></tr></tbody>`;
  }
```
c) Dalam `doLoginParent`, tukar `renderParent(res.student);` kepada `renderParent(res.student); renderResit(res.student.resit);`

## 4. Services (+) → Drive API v3
## 5. Jalankan `importResitDariFolder` sekali → jangkaan "Ditambah: 1390 ... RM 337544.00". Kemudian Deploy → New version.
