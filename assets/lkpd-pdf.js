/* Pembuat PDF LKPD untuk PLTB & PLTS — tata letak rapi, tema warna sesuai modul,
   header tabel berulang otomatis, dan proteksi orphan pada bagian/kotak jawaban.
   Memakai window.PDFLib, window.fontkit, dan window.PLTA_PDF_ASSETS (font TTF base64). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./pdf-lib.min.js'), require('./fontkit.umd.min.js'), root);
  } else {
    root.EnergyPdf = factory(root.PDFLib, root.fontkit, root);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (PDFLib, fontkit, root) {
  'use strict';

  function clean(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/\r\n?/g, '\n')
      .replace(/\t/g, '    ')
      .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
  }

  function b64bytes(text) {
    if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(text, 'base64'));
    var binary = atob(text);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  function resolvePalette(payload) {
    var key = String((payload && (payload.key || payload.brand)) || '').toLowerCase();
    if (key.indexOf('pltb') >= 0) {
      return {
        accent: PDFLib.rgb(0.13, 0.39, 0.80),
        ink: PDFLib.rgb(0.13, 0.24, 0.39),
        muted: PDFLib.rgb(0.39, 0.49, 0.60),
        line: PDFLib.rgb(0.81, 0.87, 0.94),
        cream: PDFLib.rgb(0.96, 0.98, 1.00),
        pale: PDFLib.rgb(0.91, 0.95, 0.99),
        zebra: PDFLib.rgb(0.985, 0.992, 1.00),
        white: PDFLib.rgb(1, 1, 1)
      };
    }
    if (key.indexOf('plts') >= 0) {
      return {
        accent: PDFLib.rgb(0.71, 0.34, 0.08),
        ink: PDFLib.rgb(0.28, 0.20, 0.12),
        muted: PDFLib.rgb(0.53, 0.45, 0.34),
        line: PDFLib.rgb(0.91, 0.85, 0.74),
        cream: PDFLib.rgb(1.00, 0.98, 0.93),
        pale: PDFLib.rgb(0.99, 0.94, 0.84),
        zebra: PDFLib.rgb(1.00, 0.992, 0.97),
        white: PDFLib.rgb(1, 1, 1)
      };
    }
    return {
      accent: PDFLib.rgb(0.04, 0.38, 0.34),
      ink: PDFLib.rgb(0.09, 0.24, 0.22),
      muted: PDFLib.rgb(0.40, 0.48, 0.43),
      line: PDFLib.rgb(0.85, 0.89, 0.83),
      cream: PDFLib.rgb(0.97, 0.98, 0.95),
      pale: PDFLib.rgb(0.93, 0.96, 0.89),
      zebra: PDFLib.rgb(0.985, 0.992, 0.98),
      white: PDFLib.rgb(1, 1, 1)
    };
  }

  function resolveAssignmentLabel(payload) {
    if (payload && payload.assignmentLabel) return payload.assignmentLabel;
    var mode = String((payload && payload.assignment) || 'both');
    if (mode === 'both') return 'Tabel 1 & Tabel 2 (Keduanya)';
    var answers = (payload && payload.answers) || [];
    for (var i = 0; i < answers.length; i += 1) {
      if (answers[i] && answers[i].id === mode) {
        return answers[i].heading || answers[i].analysisLabel || mode;
      }
    }
    return 'Tabel 1 & Tabel 2 (Keduanya)';
  }

  async function build(payload, options) {
    options = options || {};
    var assets = options.assets || root.PLTA_PDF_ASSETS;
    if (!assets || !assets.font) throw new Error('Font PDF belum tersedia.');
    if (!PDFLib) throw new Error('Pustaka PDF belum dimuat.');

    var doc = await PDFLib.PDFDocument.create();
    doc.registerFontkit(fontkit);
    var font = await doc.embedFont(b64bytes(assets.font), { subset: true });
    var theme = resolvePalette(payload);

    var PAGE_W = 595.28;
    var PAGE_H = 841.89;
    var MARGIN_X = 42;
    var CONTENT_W = PAGE_W - MARGIN_X * 2; // 511.28
    var BOTTOM_Y = 64;

    var page = null;
    var y = 0;

    function draw(text, x, top, size, color) {
      if (!page) return;
      page.drawText(clean(text), {
        x: x,
        y: top,
        size: size || 10,
        font: font,
        color: color || theme.ink
      });
    }

    function wrap(text, size, width) {
      var lines = [];
      String(clean(text) || '')
        .split('\n')
        .forEach(function (paragraph) {
          var words = paragraph.split(/\s+/).filter(Boolean);
          if (!words.length) {
            lines.push('');
            return;
          }
          var current = '';
          words.forEach(function (word) {
            var candidate = current ? current + ' ' + word : word;
            if (font.widthOfTextAtSize(candidate, size) <= width) {
              current = candidate;
              return;
            }
            if (current) lines.push(current);
            if (font.widthOfTextAtSize(word, size) <= width) {
              current = word;
              return;
            }
            var piece = '';
            Array.prototype.forEach.call(word, function (character) {
              if (piece && font.widthOfTextAtSize(piece + character, size) > width) {
                lines.push(piece);
                piece = character;
              } else {
                piece += character;
              }
            });
            current = piece;
          });
          if (current) lines.push(current);
        });
      return lines;
    }

    function fresh() {
      page = doc.addPage([PAGE_W, PAGE_H]);
      page.drawRectangle({ x: 0, y: 0, width: PAGE_W, height: PAGE_H, color: theme.white });
      draw(payload.brand || 'LKPD', MARGIN_X, 800, 20, theme.accent);
      draw((payload.subtitle || 'LABORATORIUM ENERGI TERBARUKAN') + '  /  LKPD DIGITAL', 124, 804, 8, theme.muted);
      page.drawLine({
        start: { x: MARGIN_X, y: 784 },
        end: { x: PAGE_W - MARGIN_X, y: 784 },
        color: theme.line,
        thickness: 1
      });
      y = 762;
    }

    function room(height) {
      if (!page || y - height < BOTTOM_Y) fresh();
    }

    function heading(number, title, minFollowing) {
      room(44 + (minFollowing || 50));
      draw(number, MARGIN_X, y, 8, theme.muted);
      y -= 20;
      draw(title, MARGIN_X, y, 16, theme.accent);
      y -= 22;
    }

    function answerBox(label, value, opts) {
      opts = opts || {};
      var fontSize = opts.size || 9.8;
      var lineHeight = opts.lineHeight || 15;
      var lines = wrap(value && String(value).trim() ? value : 'Belum diisi.', fontSize, CONTENT_W - 28);
      var hasLabel = Boolean(label);
      var labelGap = hasLabel ? 16 : 0;
      var minBoxHeight = Math.min(lines.length, 3) * lineHeight + 20;

      // Jangan tinggalkan label atau 1 baris sendirian di ujung halaman.
      room(labelGap + minBoxHeight);
      if (hasLabel) {
        draw(label, MARGIN_X + 2, y, 9.5, theme.accent);
        y -= 16;
      }

      var index = 0;
      while (index < lines.length) {
        var availLines = Math.floor((y - BOTTOM_Y - 22) / lineHeight);
        if (availLines < 1) {
          fresh();
          if (hasLabel) {
            draw(label + ' (lanjutan)', MARGIN_X + 2, y, 9.5, theme.accent);
            y -= 16;
          }
          availLines = Math.floor((y - BOTTOM_Y - 22) / lineHeight);
        }
        var count = Math.min(lines.length - index, Math.max(1, availLines));
        var boxHeight = count * lineHeight + 20;
        var boxBottom = y - boxHeight + 10;
        page.drawRectangle({
          x: MARGIN_X,
          y: boxBottom,
          width: CONTENT_W,
          height: boxHeight,
          color: opts.fill || theme.white,
          borderColor: theme.line,
          borderWidth: 0.75
        });
        for (var i = 0; i < count; i += 1) {
          draw(lines[index + i], MARGIN_X + 14, y - 4 - i * lineHeight, fontSize, theme.ink);
        }
        index += count;
        y = boxBottom - 14;
        if (index < lines.length) {
          fresh();
          if (hasLabel) {
            draw(label + ' (lanjutan)', MARGIN_X + 2, y, 9.5, theme.accent);
            y -= 16;
          }
        }
      }
    }

    /* ---------- tabel pengamatan penuh 511 pt ---------- */

    var COL_WIDTHS = [34, 108, 108, 92, 89, 80]; // total = 511 pt

    function drawTableHeader(headers, continuedTitle) {
      if (continuedTitle) {
        draw(continuedTitle + ' (lanjutan)', MARGIN_X, y, 10.5, theme.accent);
        y -= 16;
      }
      var height = 34;
      var x = MARGIN_X;
      headers.forEach(function (title, index) {
        var width = COL_WIDTHS[index];
        page.drawRectangle({
          x: x,
          y: y - height,
          width: width,
          height: height,
          color: theme.pale,
          borderColor: theme.line,
          borderWidth: 0.7
        });
        var lines = wrap(title, 8, width - 10).slice(0, 2);
        var lh = 10.5;
        var startY = y - height / 2 + ((lines.length - 1) * lh) / 2 - 2.8;
        lines.forEach(function (text, lineIndex) {
          var tw = font.widthOfTextAtSize(text, 8);
          draw(text, x + (width - tw) / 2, startY - lineIndex * lh, 8, theme.accent);
        });
        x += width;
      });
      y -= height;
    }

    function drawTableRow(values, headers, tableTitle, rowIndex) {
      var lh = 11.5;
      var height = Math.max(26, Math.max.apply(null, values.map(function (value, index) {
        return wrap(value, 8.8, COL_WIDTHS[index] - 10).length * lh + 14;
      })));
      if (y - height < BOTTOM_Y) {
        fresh();
        drawTableHeader(headers, tableTitle);
      }
      var x = MARGIN_X;
      var fill = rowIndex % 2 === 1 ? theme.zebra : theme.white;
      values.forEach(function (value, index) {
        var width = COL_WIDTHS[index];
        page.drawRectangle({
          x: x,
          y: y - height,
          width: width,
          height: height,
          color: fill,
          borderColor: theme.line,
          borderWidth: 0.65
        });
        var lines = wrap(value, 8.8, width - 10);
        var startY = y - height / 2 + ((lines.length - 1) * lh) / 2 - 3;
        lines.forEach(function (text, lineIndex) {
          var tw = font.widthOfTextAtSize(text, 8.8);
          draw(text, x + (width - tw) / 2, startY - lineIndex * lh, 8.8, theme.ink);
        });
        x += width;
      });
      y -= height;
    }

    function observation(block) {
      var rows = block.rows || [];
      // Pastikan judul + header + minimal 3 baris (atau seluruh tabel kecil) tidak terpecah tanggung.
      var minBlock = 36 + 34 + Math.min(Math.max(rows.length, 1), 3) * 28;
      room(minBlock);
      draw(block.heading, MARGIN_X, y, 11.5, theme.accent);
      y -= 15;
      draw(block.controlLabel + '  ·  ' + block.variableLabel, MARGIN_X, y, 8.2, theme.muted);
      y -= 14;

      var headers = ['No.', block.controlLabel, block.variableLabel, 'Daya (MW)', 'LED', 'Waktu (s)'];
      drawTableHeader(headers, '');
      if (!rows.length) {
        drawTableRow(['–', 'Belum ada pengamatan', '–', '–', '–', '–'], headers, block.heading, 0);
      } else {
        rows.forEach(function (row, index) {
          drawTableRow([
            String(index + 1),
            row.control || '–',
            row.variable || '–',
            row.power || '–',
            row.led || '–',
            row.time || '–'
          ], headers, block.heading, index);
        });
      }
      y -= 16;
    }

    /* ---------- isi dokumen ---------- */

    fresh();
    draw('Amati. Catat. Jelaskan.', MARGIN_X, y, 22, theme.accent);
    y -= 24;
    draw('LKPD DIGITAL  ·  ' + (payload.brand || 'ENERGI TERBARUKAN'), MARGIN_X, y, 8.8, theme.muted);
    y -= 28;

    heading('01 / IDENTITAS KELOMPOK', 'Identitas peserta didik', 120);

    var cards = [
      { label: 'Kelas', value: payload.kelas },
      { label: 'Kelompok', value: payload.kelompok },
      { label: 'Tanggal percobaan', value: payload.tanggal },
      { label: 'Percobaan dikumpulkan', value: resolveAssignmentLabel(payload) }
    ];
    var cardWidth = (CONTENT_W - 14) / 2;
    var cardHeight = 48;
    cards.forEach(function (card, index) {
      var col = index % 2;
      var row = Math.floor(index / 2);
      var x = MARGIN_X + col * (cardWidth + 14);
      var top = y - row * (cardHeight + 10);
      page.drawRectangle({
        x: x,
        y: top - cardHeight,
        width: cardWidth,
        height: cardHeight,
        color: theme.cream,
        borderColor: theme.line,
        borderWidth: 0.65
      });
      draw(card.label, x + 12, top - 15, 7.6, theme.muted);
      var valText = wrap(card.value || 'Belum diisi', 9.8, cardWidth - 24)[0] || 'Belum diisi';
      draw(valText, x + 12, top - 32, 9.8, theme.ink);
    });
    y -= 2 * (cardHeight + 10) + 8;

    answerBox('Nama anggota kelompok', payload.anggota);

    heading('02 / HIPOTESIS', 'Dugaan awal', 70);
    answerBox('', payload.hipotesis);

    heading('03 / HASIL PENGAMATAN & ANALISIS', 'Data percobaan', 150);
    (payload.answers || []).forEach(function (block) {
      observation(block);
      answerBox('Analisis · ' + (block.analysisLabel || block.heading), block.analysis);
    });

    heading('04 / KESIMPULAN', 'Kesimpulan akhir', 90);
    answerBox('', payload.kesimpulan, { fill: theme.cream });

    var pages = doc.getPages();
    pages.forEach(function (item, index) {
      item.drawLine({
        start: { x: MARGIN_X, y: 46 },
        end: { x: PAGE_W - MARGIN_X, y: 46 },
        color: theme.line,
        thickness: 0.7
      });
      item.drawText(clean(options.draft ? 'DRAF - isian belum lengkap' : (payload.brand || 'LKPD') + ' - LKPD digital'), {
        x: MARGIN_X,
        y: 30,
        size: 8,
        font: font,
        color: theme.muted
      });
      var pageNum = (index + 1) + ' / ' + pages.length;
      var numW = font.widthOfTextAtSize(pageNum, 8);
      item.drawText(clean(pageNum), {
        x: PAGE_W - MARGIN_X - numW,
        y: 30,
        size: 8,
        font: font,
        color: theme.muted
      });
    });

    doc.setTitle('LKPD ' + (payload.title || '') + ' - ' + (payload.kelompok || 'Draf'));
    doc.setAuthor((payload.brand || 'Energi') + ' - Laboratorium Energi Terbarukan');
    return doc.save();
  }

  return Object.freeze({ build: build });
});
