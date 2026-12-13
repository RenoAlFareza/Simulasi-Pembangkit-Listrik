/* PDF follows the HTML LKPD design and shared worksheet data. No worksheet image template.
   Exports both Basic & Operator sections whenever students recorded data in both modes,
   with compact structured operation cards and smart page breaks (no 75%-blank pages). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('../assets/pdf-lib.min.js'), require('../assets/fontkit.umd.min.js'), root);
  } else {
    root.PLTAPdf = factory(root.PDFLib, root.fontkit, root);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (PDFLib, fontkit, root) {
  'use strict';

  var PDFDocument = PDFLib.PDFDocument;
  var rgb = PDFLib.rgb;

  var number = function (n, d) {
    if (d === undefined) d = 2;
    return Number(n || 0).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
  };
  var clean = function (v) {
    return String(v === null || v === undefined ? '' : v)
      .replace(/\r\n?/g, '\n')
      .replace(/\t/g, '    ')
      .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
  };
  var b64bytes = function (s) {
    if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(s, 'base64'));
    var a = atob(s);
    return Uint8Array.from(a, function (c) { return c.charCodeAt(0); });
  };
  var clock = function (s) {
    var n = Math.max(0, Math.round(Number(s) || 0));
    return String(Math.floor(n / 3600)).padStart(2, '0') + ':' +
      String(Math.floor(n / 60) % 60).padStart(2, '0') + ':' +
      String(n % 60).padStart(2, '0');
  };

  function wrap(text, font, size, width) {
    var out = [];
    clean(text).split('\n').forEach(function (paragraph) {
      if (!paragraph.trim()) {
        out.push('');
        return;
      }
      var line = '';
      paragraph.trim().split(/\s+/).forEach(function (word) {
        if (font.widthOfTextAtSize(word, size) > width) {
          if (line) {
            out.push(line);
            line = '';
          }
          var part = '';
          Array.from(word).forEach(function (c) {
            if (part && font.widthOfTextAtSize(part + c, size) > width) {
              out.push(part);
              part = c;
            } else {
              part += c;
            }
          });
          line = part;
        } else if (line && font.widthOfTextAtSize(line + ' ' + word, size) > width) {
          out.push(line);
          line = word;
        } else {
          line += (line ? ' ' : '') + word;
        }
      });
      if (line) out.push(line);
    });
    return out;
  }

  function hasRowData(rows) {
    return Array.isArray(rows) && rows.some(function (r) {
      return r && ['h', 'q', 'p', 'led'].some(function (k) {
        return r[k] !== '' && r[k] !== null && r[k] !== undefined;
      });
    });
  }

  async function build(payload, options) {
    options = options || {};
    var assets = options.assets || root.PLTA_PDF_ASSETS;
    if (!assets || !assets.font) throw new Error('Font PDF belum tersedia.');

    var doc = await PDFDocument.create();
    doc.registerFontkit(fontkit);
    var font = await doc.embedFont(b64bytes(assets.font), { subset: true });

    var green = rgb(0.04, 0.38, 0.34);
    var cream = rgb(0.97, 0.98, 0.95);
    var line = rgb(0.85, 0.89, 0.83);
    var muted = rgb(0.40, 0.48, 0.43);
    var pale = rgb(0.93, 0.96, 0.89);
    var zebra = rgb(0.985, 0.992, 0.98);
    var ink = rgb(0.09, 0.24, 0.22);
    var white = rgb(1, 1, 1);

    var PAGE_W = 595.28;
    var PAGE_H = 841.89;
    var MARGIN_X = 42;
    var CONTENT_W = PAGE_W - MARGIN_X * 2; // 511.28
    var BOTTOM_Y = 64;

    var f = payload.fields || {};
    var activeOperator = payload.model === 'operator';
    var ops = Array.isArray(payload.operatorRows) ? payload.operatorRows : [];
    var basicHeight = (payload.rows && payload.rows.height) || [];
    var basicFlow = (payload.rows && payload.rows.flow) || [];
    var hasBasic = hasRowData(basicHeight) || hasRowData(basicFlow) || Boolean((f.analisis1 || '').trim()) || Boolean((f.analisis2 || '').trim());
    var hasOps = ops.length > 0 || Boolean((f.analisisOperator || '').trim());

    var showBasic = !activeOperator || hasBasic;
    var showOps = activeOperator || hasOps;
    var modeLabel = showBasic && showOps
      ? 'Percobaan dasar & Operasi waduk'
      : showOps ? 'Operasi waduk' : 'Percobaan dasar';

    var page = null;
    var y = 0;

    function draw(str, x, yy, size, color) {
      page.drawText(clean(str), { x: x, y: yy, size: size || 10, font: font, color: color || ink });
    }

    function fresh() {
      page = doc.addPage([PAGE_W, PAGE_H]);
      page.drawRectangle({ x: 0, y: 0, width: PAGE_W, height: PAGE_H, color: white });
      draw('PLTA', MARGIN_X, 800, 20, green);
      draw('LABORATORIUM PLTA  /  LKPD DIGITAL', 112, 804, 8, muted);
      page.drawLine({ start: { x: MARGIN_X, y: 784 }, end: { x: PAGE_W - MARGIN_X, y: 784 }, color: line, thickness: 1 });
      y = 762;
    }

    function room(height) {
      if (!page || y - height < BOTTOM_Y) fresh();
    }

    function heading(n, title, minFollowing) {
      room(44 + (minFollowing || 55));
      draw(n, MARGIN_X, y, 8, muted);
      y -= 20;
      draw(title, MARGIN_X, y, 16, green);
      y -= 22;
    }

    function paragraph(value, size) {
      size = size || 9.8;
      wrap(value || 'Belum diisi.', font, size, CONTENT_W - 12).forEach(function (l) {
        room(16);
        draw(l, MARGIN_X + 2, y, size, ink);
        y -= 14.5;
      });
      y -= 6;
    }

    function answer(label, value, opts) {
      opts = opts || {};
      var fontSize = opts.size || 9.8;
      var lh = 15;
      var lines = wrap(value && String(value).trim() ? value : 'Belum diisi.', font, fontSize, CONTENT_W - 28);
      var hasLabel = Boolean(label);
      var labelGap = hasLabel ? 16 : 0;
      var minBox = Math.min(lines.length, 3) * lh + 20;
      room(labelGap + minBox);
      if (hasLabel) {
        draw(label, MARGIN_X + 2, y, 9.5, green);
        y -= 16;
      }
      var idx = 0;
      while (idx < lines.length) {
        var availLines = Math.floor((y - BOTTOM_Y - 22) / lh);
        if (availLines < 1) {
          fresh();
          if (hasLabel) {
            draw(label + ' (lanjutan)', MARGIN_X + 2, y, 9.5, green);
            y -= 16;
          }
          availLines = Math.floor((y - BOTTOM_Y - 22) / lh);
        }
        var count = Math.min(lines.length - idx, Math.max(1, availLines));
        var height = count * lh + 20;
        var boxBottom = y - height + 10;
        page.drawRectangle({
          x: MARGIN_X,
          y: boxBottom,
          width: CONTENT_W,
          height: height,
          color: opts.fill || white,
          borderColor: line,
          borderWidth: 0.75
        });
        for (var i = 0; i < count; i += 1) {
          draw(lines[idx + i], MARGIN_X + 14, y - 4 - i * lh, fontSize, ink);
        }
        idx += count;
        y = boxBottom - 14;
        if (idx < lines.length) {
          fresh();
          if (hasLabel) {
            draw(label + ' (lanjutan)', MARGIN_X + 2, y, 9.5, green);
            y -= 16;
          }
        }
      }
    }

    function drawOperationCard(r, index) {
      var season = { dry: 'Kemarau', wet: 'Musim hujan', transition: 'Pancaroba', manual: 'Manual' };
      var pairs = [
        ['Kondisi & pintu', (season[r.season] || 'Manual') + '  ·  Pintu ' + r.initialGate + '% → ' + r.finalGate + '%'],
        ['Tinggi air (H)', number(r.initialH) + ' → ' + number(r.finalH) + ' m'],
        ['Daya rata-rata / akhir', number(r.averagePower) + ' MW  /  ' + number(r.finalPower) + ' MW'],
        ['Energi terkumpul', number(r.energy, 3) + ' MWh'],
        ['Durasi & skala', r.duration + ' detik  ·  ' + r.scale + '×  (' + clock(r.seconds) + ')'],
        ['Volume turbin / masuk', number(r.volume, 0) + ' m³  /  ' + number(r.inflowVolume, 0) + ' m³'],
        ['Pasokan sungai', number(r.initialInflow) + ' → ' + number(r.finalInflow) + ' m³/s  ·  Beban ' + r.demand + ' MW'],
        ['Pelepasan lain / pelimpah', number(r.otherVolume, 0) + ' m³  /  ' + number(r.spillVolume, 0) + ' m³']
      ];
      var rowsCount = Math.ceil(pairs.length / 2);
      var rowH = 30;
      var cardH = 28 + rowsCount * rowH + 8;
      room(cardH + 14);

      var cardTop = y;
      var cardBottom = cardTop - cardH;
      page.drawRectangle({
        x: MARGIN_X,
        y: cardBottom,
        width: CONTENT_W,
        height: cardH,
        color: cream,
        borderColor: line,
        borderWidth: 0.75
      });
      page.drawRectangle({
        x: MARGIN_X,
        y: cardTop - 24,
        width: CONTENT_W,
        height: 24,
        color: pale,
        borderColor: line,
        borderWidth: 0.65
      });
      draw('Percobaan operasi ' + (index + 1), MARGIN_X + 12, cardTop - 15.5, 9.5, green);

      var colW = CONTENT_W / 2;
      pairs.forEach(function (pair, i) {
        var col = i % 2;
        var row = Math.floor(i / 2);
        var px = MARGIN_X + 12 + col * colW;
        var py = cardTop - 37 - row * rowH;
        draw(pair[0], px, py, 7.5, muted);
        draw(pair[1], px, py - 12, 9, ink);
      });
      y = cardBottom - 14;

      if (r.changes && r.changes.length) {
        paragraph('Perubahan kendali saat berjalan: ' + r.changes.map(function (c) {
          return clock(c.seconds) + ' (' + c.variable + '=' + c.value + ')';
        }).join(', '), 8.5);
      }
    }

    function drawBasicTables() {
      ['height', 'flow'].forEach(function (type) {
        var title = type === 'height' ? 'Tabel 1 · Pengaruh ketinggian air' : 'Tabel 2 · Pengaruh debit air';
        var control = type === 'height' ? 'Debit air (m³/s)  ·  Ketinggian (m)' : 'Ketinggian (m)  ·  Debit air (m³/s)';
        var widths = [30, 78, 78, 84, 102, 139]; // total = 511 pt
        var headers = type === 'height'
          ? ['No.', 'Debit air\n(m³/s)', 'Ketinggian\n(m)', 'Daya listrik\n(MW)', 'Pasokan beban', 'Waktu teramati\n/ durasi']
          : ['No.', 'Ketinggian\n(m)', 'Debit air\n(m³/s)', 'Daya listrik\n(MW)', 'Pasokan beban', 'Waktu teramati\n/ durasi'];

        function cells(values, height, isHeader, rowIdx) {
          var x = MARGIN_X;
          var fill = isHeader ? pale : (rowIdx % 2 === 1 ? zebra : white);
          values.forEach(function (val, j) {
            page.drawRectangle({
              x: x,
              y: y - height,
              width: widths[j],
              height: height,
              color: fill,
              borderColor: line,
              borderWidth: 0.65
            });
            var fz = isHeader ? 8 : 8.8;
            var ls = wrap(String(val), font, fz, widths[j] - 10);
            var lh = 11.2;
            var top = y - height / 2 + ((ls.length - 1) * lh) / 2 - 3;
            ls.forEach(function (l, i) {
              draw(l, x + (widths[j] - font.widthOfTextAtSize(l, fz)) / 2, top - i * lh, fz, isHeader ? green : ink);
            });
            x += widths[j];
          });
          y -= height;
        }

        function tableHead(continued) {
          draw(title + (continued ? ' (lanjutan)' : ''), MARGIN_X, y, 11.5, green);
          y -= 15;
          if (!continued) {
            draw(control, MARGIN_X, y, 8.2, muted);
            y -= 14;
          }
          cells(headers, 34, true, 0);
        }

        var rows = (payload.rows && payload.rows[type]) || [];
        var filledRows = rows.filter(function (r) {
          return r && ['h', 'q', 'p', 'led'].some(function (k) {
            return r[k] !== '' && r[k] !== null && r[k] !== undefined;
          });
        });
        var renderList = filledRows.length ? filledRows : rows;

        room(34 + 34 + Math.min(Math.max(renderList.length, 1), 3) * 28);
        tableHead(false);
        if (!renderList.length) {
          cells(['–', '–', '–', '–', '–', '–'], 28, false, 0);
        } else {
          renderList.forEach(function (r, i) {
            var val = function (k, d) { return r[k] === '' || r[k] === null || r[k] === undefined ? '–' : number(r[k], d); };
            var values = [
              String(i + 1),
              val(type === 'height' ? 'q' : 'h', 1),
              val(type === 'height' ? 'h' : 'q', 1),
              val('p', 2),
              r.led || '–',
              val('t', 1) + ' / ' + (r.duration || '–') + ' detik'
            ];
            var height = Math.max(26, Math.max.apply(null, values.map(function (v, j) {
              return wrap(v, font, 8.8, widths[j] - 10).length * 11.5 + 14;
            })));
            if (y - height < BOTTOM_Y) {
              fresh();
              tableHead(true);
            }
            cells(values, height, false, i);
          });
        }
        y -= 16;
      });
    }

    /* ---------- isi dokumen ---------- */

    fresh();
    draw('Amati. Catat. Jelaskan.', MARGIN_X, y, 22, green);
    y -= 24;
    draw('LKPD DIGITAL  ·  ' + modeLabel.toUpperCase(), MARGIN_X, y, 8.8, muted);
    y -= 28;

    heading('01 / IDENTITAS KELOMPOK', 'Identitas peserta didik', 120);

    var cards = [
      { label: 'Kelas', value: f.kelas },
      { label: 'Kelompok', value: f.kelompok },
      { label: 'Tanggal percobaan', value: f.tanggal },
      { label: 'Mode', value: modeLabel }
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
        color: cream,
        borderColor: line,
        borderWidth: 0.65
      });
      draw(card.label, x + 12, top - 15, 7.6, muted);
      var valText = wrap(card.value || '–', font, 9.8, cardWidth - 24)[0] || '–';
      draw(valText, x + 12, top - 32, 9.8, ink);
    });
    y -= 2 * (cardHeight + 10) + 8;

    answer('Nama anggota kelompok', f.anggota);

    heading('02 / SEBELUM MENYELIDIKI', 'Hipotesis', 70);
    answer('', f.hipotesis);

    heading('03 / HASIL PENGAMATAN', 'Data percobaan', 150);
    if (showBasic) drawBasicTables();
    if (showOps) {
      if (!ops.length) {
        paragraph('Belum ada percobaan operasi yang dicatat.', 9.5);
      } else {
        ops.forEach(drawOperationCard);
      }
    }

    heading('04 / MEMAKNAI HASIL', 'Analisis & kesimpulan', 110);
    if (showBasic) {
      answer('Analisis Tabel 1 · Ketinggian air', f.analisis1);
      answer('Analisis Tabel 2 · Debit air', f.analisis2);
    }
    if (showOps) {
      answer('Analisis Operasi waduk · Hubungan tampungan dan produksi', f.analisisOperator);
    }
    answer('Kesimpulan', f.kesimpulan, { fill: cream });

    if (showOps && Array.isArray(payload.charts)) {
      var data = payload.charts.filter(function (r) {
        return Number.isFinite(r.t) && Number.isFinite(r.h) && Number.isFinite(r.p);
      }).slice(0, 800);
      if (data.length > 1) {
        fresh();
        heading('LAMPIRAN / GRAFIK SESI TERAKHIR', 'Tinggi air & daya listrik', 180);
        [['h', 'Tinggi air (m)', green], ['p', 'Daya listrik (MW)', rgb(0.75, 0.48, 0.25)]].forEach(function (spec) {
          var key = spec[0], label = spec[1], color = spec[2];
          var top = y;
          draw(label, MARGIN_X + 10, top, 11, green);
          var x = 82, bottom = top - 180, w = 440, h = 150;
          var values = data.map(function (r) { return r[key]; });
          var lo = Math.max(0, Math.min.apply(null, values) - 0.25);
          var hi = Math.max(lo + 1, Math.max.apply(null, values) + 0.25);
          var end = Math.max(1, data[data.length - 1].t);
          for (var i = 0; i < 4; i += 1) {
            var yy = bottom + i * h / 3;
            page.drawLine({ start: { x: x, y: yy }, end: { x: x + w, y: yy }, color: line, thickness: 0.5 });
            draw(number(lo + (hi - lo) * i / 3, 1), MARGIN_X, yy - 3, 8, muted);
          }
          for (var j = 1; j < data.length; j += 1) {
            page.drawLine({
              start: { x: x + data[j - 1].t / end * w, y: bottom + (data[j - 1][key] - lo) / (hi - lo) * h },
              end: { x: x + data[j].t / end * w, y: bottom + (data[j][key] - lo) / (hi - lo) * h },
              color: color,
              thickness: 1.5
            });
          }
          draw('Waktu operasi: 0 → ' + clock(end), x, bottom - 20, 8.8, muted);
          y = bottom - 56;
        });
      }
    }

    var total = doc.getPageCount();
    doc.getPages().forEach(function (p, i) {
      page = p;
      page.drawLine({ start: { x: MARGIN_X, y: 46 }, end: { x: PAGE_W - MARGIN_X, y: 46 }, color: line, thickness: 0.7 });
      draw(options.draft ? 'DRAF - isian belum lengkap' : 'PLTA - LKPD digital', MARGIN_X, 30, 8, muted);
      var pageNum = (i + 1) + ' / ' + total;
      draw(pageNum, PAGE_W - MARGIN_X - font.widthOfTextAtSize(pageNum, 8), 30, 8, muted);
    });

    doc.setTitle('LKPD PLTA - ' + (f.kelompok || 'Draf'));
    doc.setAuthor('PLTA - Laboratorium Energi Terbarukan');
    return doc.save();
  }

  return Object.freeze({ build: build, wrap: wrap });
});
