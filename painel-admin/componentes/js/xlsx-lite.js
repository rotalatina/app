/* ============================================================
   XLSX LITE — Gerador .xlsx (OOXML) em JavaScript puro (zero CDN)
   Compatível com Microsoft Excel, Google Sheets e LibreOffice.
   Preserva todas as células de texto como inlineStr (zeros à esquerda,
   sinais + e proteção contra interpretação de fórmulas).
   ============================================================ */
(function (global) {
  'use strict';

  var CRC_TABLE = (function () {
    var table = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    var crc = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function utf8Bytes(str) {
    return new TextEncoder().encode(String(str));
  }

  function xmlEscape(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;')
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
  }

  function colLetters(colIdx) {
    var n = colIdx + 1;
    var s = '';
    while (n > 0) {
      var rem = (n - 1) % 26;
      s = String.fromCharCode(65 + rem) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  function buildZip(entries) {
    var localParts = [];
    var centralParts = [];
    var offset = 0;

    entries.forEach(function (entry) {
      var nameBytes = utf8Bytes(entry.name);
      var dataBytes = utf8Bytes(entry.content);
      var crc = crc32(dataBytes);
      var size = dataBytes.length;

      var localHeader = new Uint8Array(30 + nameBytes.length);
      var lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      localHeader.set(nameBytes, 30);

      localParts.push(localHeader, dataBytes);

      var centralHeader = new Uint8Array(46 + nameBytes.length);
      var cv = new DataView(centralHeader.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      centralHeader.set(nameBytes, 46);

      centralParts.push(centralHeader);
      offset += localHeader.length + dataBytes.length;
    });

    var centralSize = centralParts.reduce(function (acc, b) { return acc + b.length; }, 0);
    var eocd = new Uint8Array(22);
    var ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    var totalLen = offset + centralSize + eocd.length;
    var out = new Uint8Array(totalLen);
    var pos = 0;
    localParts.forEach(function (p) { out.set(p, pos); pos += p.length; });
    centralParts.forEach(function (p) { out.set(p, pos); pos += p.length; });
    out.set(eocd, pos);
    return out;
  }

  function sanitizeFormula(val) {
    var s = String(val == null ? '' : val);
    if (!s) return '';
    if (/^[=+\-@\t\r\n]/.test(s) && !/^\+\d/.test(s)) {
      return "'" + s;
    }
    return s;
  }

  function buildWorksheetXml(columns, rows) {
    var widths = columns.map(function (col) {
      return Math.min(42, Math.max(14, String(col.label || '').length + 4));
    });

    var sheetRows = [];

    // Header row (style 1: bold dark navy header with light text)
    var headerCells = columns.map(function (col, cIdx) {
      var ref = colLetters(cIdx) + '1';
      return '<c r="' + ref + '" t="inlineStr" s="1"><is><t xml:space="preserve">' + xmlEscape(col.label) + '</t></is></c>';
    }).join('');
    sheetRows.push('<row r="1" ht="24" customHeight="1">' + headerCells + '</row>');

    // Data rows (style 2: text format '@' preserving leading zeros & '+')
    rows.forEach(function (row, rIdx) {
      var rowNum = rIdx + 2;
      var cells = columns.map(function (col, cIdx) {
        var raw = typeof col.value === 'function' ? col.value(row) : row[col.key];
        var str = col.preserveLeadingPlus ? String(raw == null ? '' : raw) : sanitizeFormula(raw);
        if (str.length + 3 > widths[cIdx]) {
          widths[cIdx] = Math.min(46, str.length + 3);
        }
        var ref = colLetters(cIdx) + rowNum;
        return '<c r="' + ref + '" t="inlineStr" s="2"><is><t xml:space="preserve">' + xmlEscape(str) + '</t></is></c>';
      }).join('');
      sheetRows.push('<row r="' + rowNum + '">' + cells + '</row>');
    });

    var colsXml = '<cols>' + widths.map(function (w, idx) {
      var c = idx + 1;
      return '<col min="' + c + '" max="' + c + '" width="' + w + '" customWidth="1"/>';
    }).join('') + '</cols>';

    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
        colsXml +
        '<sheetData>' + sheetRows.join('') + '</sheetData>' +
      '</worksheet>';
  }

  function createXlsxUint8Array(sheetName, columns, rows) {
    var safeSheetName = xmlEscape(String(sheetName || 'Fichas').replace(/[\\/?*\[\]:]/g, '').slice(0, 31) || 'Fichas');
    var entries = [
      {
        name: '[Content_Types].xml',
        content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
            '<Default Extension="xml" ContentType="application/xml"/>' +
            '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
            '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
            '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
          '</Types>'
      },
      {
        name: '_rels/.rels',
        content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
          '</Relationships>'
      },
      {
        name: 'xl/workbook.xml',
        content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
            '<sheets><sheet name="' + safeSheetName + '" sheetId="1" r:id="rId1"/></sheets>' +
          '</workbook>'
      },
      {
        name: 'xl/_rels/workbook.xml.rels',
        content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
            '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
          '</Relationships>'
      },
      {
        name: 'xl/styles.xml',
        content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
            '<fonts count="2">' +
              '<font><sz val="11"/><name val="Calibri"/></font>' +
              '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>' +
            '</fonts>' +
            '<fills count="3">' +
              '<fill><patternFill patternType="none"/></fill>' +
              '<fill><patternFill patternType="gray125"/></fill>' +
              '<fill><patternFill patternType="solid"><fgColor rgb="FF0B1B4F"/><bgColor indexed="64"/></patternFill></fill>' +
            '</fills>' +
            '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
            '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
            '<cellXfs count="3">' +
              '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
              '<xf numFmtId="49" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
              '<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
            '</cellXfs>' +
          '</styleSheet>'
      },
      {
        name: 'xl/worksheets/sheet1.xml',
        content: buildWorksheetXml(columns, rows)
      }
    ];
    return buildZip(entries);
  }

  function downloadXlsx(filename, sheetName, columns, rows) {
    var bytes = createXlsxUint8Array(sheetName, columns, rows);
    var blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename || 'exportacao.xlsx';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      if (a.parentNode) a.parentNode.removeChild(a);
      URL.revokeObjectURL(url);
    }, 1000);
    return bytes;
  }

  global.BC_XLSX_LITE = {
    createXlsxUint8Array: createXlsxUint8Array,
    downloadXlsx: downloadXlsx
  };
})(window);