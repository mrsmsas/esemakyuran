/************************************************************
 * eYuran v3 — Code.gs — Titik masuk web app
 ************************************************************/

function doGet() {
  return HtmlService.createTemplateFromFile('Login')
    .evaluate()
    .setTitle('eYuran — MRSM Sultan Azlan Shah')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
function include(filename) { return HtmlService.createHtmlOutputFromFile(filename).getContent(); }

// Papar tingkatan yang boleh dipilih pada skrin log masuk ibu bapa (tiada data pelajar)
function senaraiTingkatan() { return senaraiTab_(); }
