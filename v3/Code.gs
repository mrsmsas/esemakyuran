/************************************************************
 * eYuran v3 — Code.gs — Titik masuk web app
 ************************************************************/

function doGet() {
  return HtmlService.createTemplateFromFile('Login')
    .evaluate()
    .setTitle('eYuran — MRSM Sultan Azlan Shah')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)   // benarkan dibuka dalam halaman GitHub Pages (iframe)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
// Logo MRSM untuk skrin log masuk (fail awam; kosong jika tak dapat dicapai)
function logoLogin() { return imejB64_(LOGO_FILE_ID); }
function include(filename) { return HtmlService.createHtmlOutputFromFile(filename).getContent(); }

// Papar tingkatan yang boleh dipilih pada skrin log masuk ibu bapa (tiada data pelajar)
function senaraiTingkatan() { return senaraiTab_(); }
