/* Catatan model yang dipakai pada dialog rumus PLTS. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PLTSContent = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MODEL_NOTE = 'Angka pada simulasi ini adalah model pembelajaran, bukan hasil pengukuran lapangan. ' +
    'Model 2D menganggap matahari selalu sejajar bidang panel sepanjang hari. ' +
    'Nilai efisiensi, suhu, dan faktor cuaca dibuat tetap agar hubungan antarbesaran mudah dibandingkan.';

  return Object.freeze({ MODEL_NOTE: MODEL_NOTE });
});
