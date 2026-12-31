/* ============================================================
   BMN KN Ambon — Parser Teks OCR Surat Masuk
   ------------------------------------------------------------
   Modul murni (tanpa DOM) untuk mengekstrak data surat:
     - Nomor Surat   (contoh: B-1042/KP.01/2026)
     - Tanggal Surat (format Indonesia -> YYYY-MM-DD)
     - Perihal Surat (label "Perihal" maupun "Hal"; termasuk perihal yang terbungkus beberapa baris)
     - Tanggal Masuk (bila tertulis di surat)
     - Bidang Tujuan (dicocokkan dengan daftar bidang aplikasi)
     - Daftar Barang (nama, jumlah, satuan) — termasuk tabel/lampiran PDF
     - Keterangan    (bila ada label "Keterangan/Catatan")

   Dipakai oleh app.js setelah Tesseract.js / PDF.js membaca surat.
   Hasil selalu berupa usulan (draft) yang dapat diedit pengguna.
   ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BmnOcrParser = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // ------------------------------------------------------------
  // Normalisasi teks & angka hasil OCR
  // ------------------------------------------------------------
  function normalizeOcrText(text) {
    return String(text == null ? '' : text)
      .replace(/\r\n?/g, '\n')
      .replace(/[\u2018\u2019\u00B4`]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2013\u2014\u2212]/g, '-')
      .replace(/[\u2215\u2044]/g, '/')
      .replace(/\u00A0/g, ' ')
      // Spasi ganda hasil OCR / preserve_interword_spaces dipertahankan sebagai
      // pemisah kolom tabel (lihat parseItemCandidate).
      .replace(/\t+/g, ' ')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function normalizeMatchText(value) {
    var s = String(value == null ? '' : value);
    try {
      if (typeof s.normalize === 'function') s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    } catch (e) { /* abaikan */ }
    return s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function escapeRegex(s) {
    return String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // Perbaiki salah baca digit yang umum: O/o -> 0, I/l/| -> 1
  // hanya bila bersebelahan dengan angka (tidak mengubah huruf pada kode surat).
  function fixOcrDigits(value) {
    var s = String(value == null ? '' : value);
    for (var pass = 0; pass < 2; pass++) {
      s = s
        .replace(/([0-9])[Oo]/g, function (m, a) { return a + '0'; })
        .replace(/[Oo]([0-9])/g, function (m, a) { return '0' + a; })
        .replace(/([0-9])[Il|]/g, function (m, a) { return a + '1'; })
        .replace(/[Il|]([0-9])/g, function (m, a) { return '1' + a; });
    }
    return s;
  }

  function resolveOcrDigitsInNomor(value) {
    var s = String(value == null ? '' : value);
    for (var pass = 0; pass < 2; pass++) {
      s = s
        .replace(/([0-9])[Oo](?=[0-9.\/-]|$)/g, function (m, a) { return a + '0'; })
        .replace(/(^|[.\/-])[Oo](?=[0-9])/g, function (m, a) { return a + '0'; })
        .replace(/([0-9])[Il|](?=[0-9.\/-]|$)/g, function (m, a) { return a + '1'; })
        .replace(/(^|[.\/-])[Il|](?=[0-9])/g, function (m, a) { return a + '1'; });
    }
    return s;
  }

  // ------------------------------------------------------------
  // Nama bulan Indonesia + toleransi salah baca OCR
  // ------------------------------------------------------------
  var BULAN_ALIAS = [
    ['januari', 'jan', 'janu', 'january'],
    ['februari', 'feb', 'pebruari', 'peb', 'february'],
    ['maret', 'mar'],
    ['april', 'apr'],
    ['mei', 'may'],
    ['juni', 'jun', 'june'],
    ['juli', 'jul', 'july'],
    ['agustus', 'agu', 'agt', 'ags', 'august'],
    ['september', 'sep', 'sept'],
    ['oktober', 'okt', 'oct', 'october'],
    ['november', 'nov', 'nop', 'nopember'],
    ['desember', 'des', 'dec', 'december']
  ];

  function editDistance(a, b) {
    a = String(a || ''); b = String(b || '');
    var la = a.length, lb = b.length;
    if (!la) return lb;
    if (!lb) return la;
    var prev = [], cur = [], i, j;
    for (j = 0; j <= lb; j++) prev[j] = j;
    for (i = 1; i <= la; i++) {
      cur[0] = i;
      for (j = 1; j <= lb; j++) {
        var cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      }
      prev = cur.slice();
    }
    return prev[lb];
  }

  function matchBulan(token) {
    var w = String(token || '').toLowerCase().replace(/[^a-z]/g, '');
    if (w.length < 3) return -1;
    var i, k, names, name;
    for (i = 0; i < BULAN_ALIAS.length; i++) {
      names = BULAN_ALIAS[i];
      for (k = 0; k < names.length; k++) {
        name = names[k];
        if (w === name) return i;
        if (w.length >= 3 && name.indexOf(w) === 0) return i; // mis. "desemb" -> Desember
        if (name.length >= 4 && w.indexOf(name) === 0) return i; // mis. "desemberr" -> Desember
      }
    }
    // Toleransi salah baca ringan (mis. "Desembar", "Pebruari")
    var best = -1, bestDist = 99;
    for (i = 0; i < BULAN_ALIAS.length; i++) {
      names = BULAN_ALIAS[i];
      for (k = 0; k < names.length; k++) {
        name = names[k];
        if (Math.abs(name.length - w.length) > 2) continue;
        var d = editDistance(w, name);
        if (d < bestDist) { bestDist = d; best = i; }
      }
    }
    var limit = w.length <= 4 ? 1 : 2;
    return bestDist <= limit ? best : -1;
  }

  function makeIsoDate(year, month, day) {
    year = parseInt(year, 10);
    month = parseInt(month, 10);
    day = parseInt(day, 10);
    if (!isFinite(year) || !isFinite(month) || !isFinite(day)) return '';
    if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return '';
    var d = new Date(Date.UTC(year, month - 1, day));
    if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return '';
    return year + '-' + (month < 10 ? '0' : '') + month + '-' + (day < 10 ? '0' : '') + day;
  }

  // Cari tanggal dalam satu baris teks. Prioritas: nama bulan, lalu dd/mm/yyyy.
  function parseDateFromLine(line, preferNumeric) {
    var text = String(line || '');
    var m, day, month, year, iso;
    var nameRe = /\b([0-9OoIl|]{1,2})\s+([A-Za-z]{3,12})\.?,?\s+([0-9OoIl|]{4})\b/g;
    var numRe = /\b([0-9OoIl|]{1,2})\s*[\/\-.]\s*([0-9OoIl|]{1,2})\s*[\/\-.]\s*([0-9OoIl|]{4})\b/g;
    var isoRe = /\b((?:19|20)[0-9]{2})\s*[-\/.]\s*([0-9]{1,2})\s*[-\/.]\s*([0-9]{1,2})\b/g;

    function findNamed() {
      nameRe.lastIndex = 0;
      while ((m = nameRe.exec(text)) !== null) {
        month = matchBulan(m[2]);
        if (month === -1) continue;
        day = fixOcrDigits(m[1]);
        year = fixOcrDigits(m[3]);
        iso = makeIsoDate(year, month + 1, day);
        if (iso) return iso;
      }
      return '';
    }
    function findNumeric() {
      numRe.lastIndex = 0;
      while ((m = numRe.exec(text)) !== null) {
        day = fixOcrDigits(m[1]);
        month = fixOcrDigits(m[2]);
        year = fixOcrDigits(m[3]);
        iso = makeIsoDate(year, month, day);
        if (iso) return iso;
      }
      return '';
    }
    function findIso() {
      isoRe.lastIndex = 0;
      while ((m = isoRe.exec(text)) !== null) {
        iso = makeIsoDate(m[1], m[2], m[3]);
        if (iso) return iso;
      }
      return '';
    }

    if (preferNumeric) {
      return findNumeric() || findNamed() || findIso();
    }
    return findNamed() || findIso() || findNumeric();
  }

  function parseIndonesianDate(value) {
    return parseDateFromLine(value, false);
  }

  // ------------------------------------------------------------
  // Nomor surat
  // ------------------------------------------------------------
  var DOCNUM_SOURCE = '[A-Za-z0-9][A-Za-z0-9.]{0,9}(?:\\s*-\\s*[A-Za-z0-9.]+){0,2}(?:\\s*\\/\\s*[A-Za-z0-9.]+){2,6}';

  function cleanNomorCandidate(raw) {
    var s = String(raw || '').trim();
    s = s.replace(/\s+/g, '');
    s = s.replace(/^[^A-Za-z0-9]+/, '').replace(/[^A-Za-z0-9.]+$/, '');
    s = s.replace(/\.+$/, '');
    s = resolveOcrDigitsInNomor(s);
    return s.slice(0, 120);
  }

  function looksLikeNomorSurat(cand) {
    if (!cand || cand.length < 5 || cand.length > 120) return false;
    if (!/[A-Za-z]/.test(cand) || !/[0-9]/.test(cand)) return false;
    if (/^https?:/i.test(cand) || /www\./i.test(cand)) return false;
    if ((cand.match(/\//g) || []).length < 2) return false;
    if (/^\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}$/.test(cand)) return false;
    return true;
  }

  function findDocNumInText(text) {
    var re = new RegExp(DOCNUM_SOURCE, 'g');
    var m, cand;
    while ((m = re.exec(String(text || ''))) !== null) {
      // Jangan memotong kandidat yang menempel pada huruf/garis miring lain
      var before = m.index > 0 ? text.charAt(m.index - 1) : '';
      if (/[A-Za-z0-9\/]/.test(before)) continue;
      cand = cleanNomorCandidate(m[0]);
      if (looksLikeNomorSurat(cand)) return cand;
    }
    return '';
  }

  function extractNomor(lines) {
    var limit = Math.min(lines.length, 45);
    var labelRe = /(?:^|[\s(])(?:nomor|nomer|n[o0]m[o0]r|no)\s*[:;.]\s*/i;
    var startRe = /^(?:nomor|nomer|n[o0]m[o0]r|no)\s+/i;
    var i, line, m, rest, ctx, cand, clean;

    for (i = 0; i < limit; i++) {
      line = lines[i];
      if (!line) continue;
      m = labelRe.exec(line);
      if (!m) m = startRe.exec(line);
      if (!m) continue;
      rest = line.slice(m.index + m[0].length).trim();
      ctx = [rest, lines[i + 1] || '', lines[i + 2] || ''].join(' ');
      cand = findDocNumInText(ctx);
      if (cand) return cand;
      // Fallback: pakai nilai setelah label (dibersihkan) bila tampak seperti nomor
      clean = rest.replace(/\b(?:tanggal|tgl|perihal|prihal|hal|lampiran|sifat)\b[\s\S]*$/i, '').trim();
      clean = clean.replace(/\s*([\/\-])\s*/g, '$1').replace(/^[^A-Za-z0-9]+/, '').replace(/[.,;:]+$/, '');
      clean = resolveOcrDigitsInNomor(clean);
      if (clean && clean.length >= 4 && clean.length <= 80 && /[0-9]/.test(clean) && /[\/\-]/.test(clean)) return clean.slice(0, 120);
    }
    // Fallback: cari pola nomor surat di bagian atas teks
    for (i = 0; i < Math.min(lines.length, 20); i++) {
      if (!lines[i]) continue;
      cand = findDocNumInText(lines[i]);
      if (cand) return cand;
    }
    return '';
  }

  function extractPengirim(lines) {
    var limit = Math.min(lines.length, 60);
    var explicit = /(?:satker|instansi|pengirim|asal|dari)\s*[:\-]\s*(.+)$/i;
    var mainOrganization = /^(?:kejaksaan\b|kementerian\b|kementrian\b|jaksa agung\b|mahkamah\b|pengadilan\b|kepolisian\b|polri\b|badan\b|pemerintah\b|dinas\b|lembaga\b|instansi\b)/i;
    var unitOrganization = /^(?:(?:kepala|jaksa agung muda)\s+)?(?:biro|pusat|direktorat|inspektorat|satuan kerja|sekretariat|kantor|unit|jampidum|jampidsus|jamintel|jamdatun|jambin|jam\s+(?:pidum|pidsus|intel|datun|pembinaan))\b/i;
    var signerRole = /^(?:(?:a\.n\.|u\.b\.|plh\.?|plt\.?|pj\.?)\s+)?(?:kepala|wakil|direktur|sekretaris|ketua|inspektur|komandan|rektor|dekan|bupati|gubernur|wali(?:\s+kota)?|camat|lurah)\b/i;
    var closing = /^(?:demikian\b|hormat\s+(?:kami|saya)\b|atas\s+perhatian\b|terima\s+kasih\b)/i;
    var mainCandidates = [], unitCandidates = [], genericCandidates = [];
    var closingIndex = -1;
    for (var i = 0; i < limit; i++) {
      var line = String(lines[i] || '').replace(/\s+/g, ' ').replace(/^[,;:\-]+|[,;:]+$/g, '').trim();
      if (!line) continue;
      var labeled = explicit.exec(line);
      if (labeled && labeled[1].trim().length >= 4) return labeled[1].trim().slice(0, 200);
      if (/^(?:kejaksaan(?: republik indonesia)?|kejaksaan ri)$/i.test(line)) {
        genericCandidates.push(line);
      } else if (mainOrganization.test(line)) {
        mainCandidates.push(line);
      } else if (unitOrganization.test(line)) {
        unitCandidates.push(line);
      }
    }
    if (mainCandidates.length) return mainCandidates[mainCandidates.length - 1].slice(0, 200);
    if (unitCandidates.length) return unitCandidates[unitCandidates.length - 1].slice(0, 200);
    if (genericCandidates.length) return genericCandidates[genericCandidates.length - 1].slice(0, 200);

    for (var c = 0; c < lines.length; c++) {
      if (closing.test(String(lines[c] || '').trim())) closingIndex = c;
    }
    if (closingIndex >= 0) {
      for (var s = closingIndex + 1; s < Math.min(lines.length, closingIndex + 20); s++) {
        var signerLine = String(lines[s] || '').replace(/\s+/g, ' ').replace(/[,:;]+$/, '').trim();
        if (signerRole.test(signerLine)) return signerLine.slice(0, 200);
      }
    }
    return '';
  }

  // ------------------------------------------------------------
  // Tanggal surat
  // ------------------------------------------------------------
  function extractTanggal(lines) {
    var limit = Math.min(lines.length, 45);
    var i, m, rest, iso;
    var labelRe = /(?:^|\s)(?:tanggal|tgl|tangga[l1])\b(?!\s*(?:masuk|diterima|terima)\b)\s*[:;.\-]?\s*/i;
    var masukLineRe = /\b(?:tanggal|tgl\.?)\s+masuk\b|\b(?:tanggal|tgl\.?)\s+(?:diterima|terima)\b|\bditerima\s+(?:pada\s+)?tanggal\b/i;

    // 1) Baris berlabel "Tanggal" / "Tgl"
    for (i = 0; i < limit; i++) {
      if (!lines[i]) continue;
      m = labelRe.exec(lines[i]);
      if (!m) continue;
      rest = lines[i].slice(m.index + m[0].length).trim();
      iso = parseDateFromLine(rest, false);
      if (iso) return iso;
      // Nilai tanggal mungkin ada di baris berikutnya
      for (var n = i + 1; n < Math.min(lines.length, i + 3); n++) {
        if (!lines[n]) continue;
        iso = parseDateFromLine(lines[n], false);
        if (iso) return iso;
        break;
      }
    }
    // 2) Tanggal dengan nama bulan di bagian atas surat (mis. "Ambon, 20 Desember 2026")
    for (i = 0; i < Math.min(lines.length, 35); i++) {
      if (!lines[i] || masukLineRe.test(lines[i])) continue;
      iso = parseDateFromLine(lines[i], false);
      if (iso && /\b[0-9OoIl|]{1,2}\s+[A-Za-z]{3,12}/.test(lines[i])) return iso;
    }
    // 3) Tanggal angka (dd/mm/yyyy, dd-mm-yyyy, dd.mm.yyyy) di bagian atas
    for (i = 0; i < Math.min(lines.length, 20); i++) {
      if (!lines[i] || masukLineRe.test(lines[i])) continue;
      iso = parseDateFromLine(lines[i], true);
      if (iso) return iso;
    }
    return '';
  }

  function extractTanggalMasuk(lines) {
    var re = /(?:^|\s)(?:tanggal\s+masuk|tgl\.?\s+masuk|tanggal\s+diterima|diterima\s+(?:pada\s+)?tanggal|tanggal\s+terima)\s*[:;.\-]?\s*/i;
    var limit = Math.min(lines.length, 60);
    var i, n, m, rest, iso;
    for (i = 0; i < limit; i++) {
      if (!lines[i]) continue;
      m = re.exec(lines[i]);
      if (!m) continue;
      rest = lines[i].slice(m.index + m[0].length).trim();
      iso = parseDateFromLine(rest, false);
      if (iso) return iso;
      for (n = i + 1; n < Math.min(lines.length, i + 3); n++) {
        if (!lines[n]) continue;
        iso = parseDateFromLine(lines[n], false);
        if (iso) return iso;
        break;
      }
    }
    return '';
  }

  // ------------------------------------------------------------
  // Perihal surat
  // ------------------------------------------------------------
  var STOP_BODY_RE = /^(?:kepada|yth\.?\b|yang\s+terhormat\b|dengan\s+hormat\b|salam\b|assalamu|tembusan\b|dengan\s+ini\b|melalui\s+surat\s+ini\b|dengan\s+surat\s+ini\b|bersama\s+(?:surat|ini)\b|menindaklanjuti\b|menanggapi\b|sehubungan\b|berdasarkan\b|dalam\s+rangka\b|perkenankan(?:lah)?\b|yang\s+bertanda\s+tangan\b|hormat\s+(?:kami|saya)\b|terima\s+kasih\b|seperti\s+yang\s+(?:kita\s+)?ketahui\b|sebagaimana\s+(?:kita\s+)?ketahui\b|(?:kami|saya)\s+(?:sampaikan|menyampaikan|mengirimkan|mengundang|memohon|mengajukan|memberitahukan)\b|lampiran\s*[:.\-]?\s*$)/i;
  var PERIHAL_WORD = '(?:perihal|prihal|perih[a1][l1i]|periha[l1i])';
  var ANY_LABEL_RE = new RegExp('(?:^|\\s)(?:nomor|nomer|n[o0]m[o0]r|no|tanggal|tgl|tangga[l1]|' + PERIHAL_WORD + '|hal|ha[l1i]|lampiran|sifat|kepada|yth|tembusan)\\s*[:;.]', 'i');
  var LIST_LINE_RE = /^(?:\d{1,2}[.)]|[-•*–—])\s+\S/;
  // Kata pertama setelah "Hal" yang menandakan kalimat biasa (bukan label perihal).
  var HAL_NOT_LABEL_RE = /^(?:ini|itu|tersebut|yang|hal|lain|lainnya|serupa|penting|umum|khusus|keadaan|dimaksud|mengenai|tentang|agar|supaya|perlu|dapat|bisa|tidak|bukan|adalah|merupakan|sebagaimana|seperti|apa|mana|saja|inilah|itulah|telah|sudah|akan|masih|juga|pula|kah|pun)$/;

  // Mengembalikan { start, end } posisi label perihal/hal pada baris, atau null.
  function findPerihalLabel(line, allowBare) {
    var m = new RegExp('(?:^|\\s)' + PERIHAL_WORD + '\\s*[:;.\\-]\\s*', 'i').exec(line);
    if (m) return { start: m.index + (/^\s/.test(m[0]) ? 1 : 0), end: m.index + m[0].length };
    m = new RegExp('^\\s*' + PERIHAL_WORD + '\\s+', 'i').exec(line);
    if (m) return { start: m[0].length - m[0].replace(/^\s*/, '').length, end: m[0].length };
    // "Hal :", "Hal.", "Hal -", atau salah baca OCR "Hai :" / "Ha1 :"
    // (tanda hubung harus berspasi agar "Hal-hal ..." tidak dianggap label)
    m = /(?:^|\s)(?:hal|ha[l1i])(?:\s*[:;.]\s*|\s+[-–—]\s*)/i.exec(line);
    if (m) return { start: m.index + (/^\s/.test(m[0]) ? 1 : 0), end: m.index + m[0].length };
    // "Hal" berdiri sendiri di baris label -> nilainya di baris berikutnya
    m = /^\s*(?:hal|ha[l1i])\s*$/i.exec(line);
    if (m) return { start: m[0].length - m[0].replace(/^\s*/, '').length, end: m[0].length };
    // "Hal PENYERAHAN BMN" tanpa titik dua (hanya di bagian header surat)
    if (allowBare) {
      m = /^\s*(?:hal|ha[l1i])\s+(.+)$/i.exec(line);
      if (m) {
        var first = String(m[1]).trim().split(/\s+/)[0].toLowerCase().replace(/[^a-z0-9]/g, '');
        if (first && !HAL_NOT_LABEL_RE.test(first)) {
          var lead = m[0].length - m[0].replace(/^\s*/, '').length;
          return { start: lead, end: m.index + m[0].length - m[1].length };
        }
      }
    }
    return null;
  }

  function trimInlineLabel(text) {
    return String(text || '').replace(/\s+(?:nomor|nomer|tanggal|tgl|lampiran|sifat|kepada|yth|satker(?:\s+pengirim)?|satuan\s+kerja|instansi|pengirim|asal|dari)\b\s*[:.][\s\S]*$/i, '');
  }

  var PERIHAL_MAX_LEN = 2000;
  var PERIHAL_MAX_LINES = 40;
  var PERIHAL_LABEL_START_RE = new RegExp('^\\s*(?:nomor|nomer|n[o0]m[o0]r|no|tanggal|tgl|tangga[l1]|' + PERIHAL_WORD + '|hal|ha[l1i]|lampiran|sifat|kepada|yth|tembusan)\\s*[:;.]', 'i');
  var PERIHAL_EXTRA_LABEL_RE = /^\s*(?:bidang|keterangan|catatan|tanggal\s+masuk|tgl\.?\s+masuk|nomor\s+surat|status|penerima|pengirim|satker(?:\s+pengirim)?|satuan\s+kerja|instansi|asal|dari)\s*[:;.]/i;
  var PERIHAL_HEADING_RE = /^(?:(?:daftar|rincian|list)\b.*\b(?:barang|bmn|aset|perangkat|inventaris)\b|lampiran\s*[:.\-]?\s*$)/i;

  function looksLikePerihalTable(line) {
    if (line.indexOf('|') !== -1) return true;
    if (/^\s*(?:no|nomor|urut)\.?\s+.*\b(?:nama|uraian|barang)\b/i.test(line) && /\b(?:jumlah|qty|banyak|satuan|volume)\b/i.test(line)) return true;
    return false;
  }

  function isPerihalStopLine(line, hasValue) {
    if (!line) return false;
    if (PERIHAL_LABEL_START_RE.test(line)) return true;
    if (PERIHAL_EXTRA_LABEL_RE.test(line)) return true;
    if (STOP_BODY_RE.test(line)) return true;
    if (PERIHAL_HEADING_RE.test(line)) return true;
    if (looksLikePerihalTable(line)) return true;
    if (LIST_LINE_RE.test(line)) return true;
    if (/^(?:[-_=*•.]+)$/.test(line)) return true;
    if (hasValue && line.length <= 50 && parseDateFromLine(line, false)) return true;
    return false;
  }

  function extractPerihal(lines) {
    var limit = Math.min(lines.length, 45);
    var i, j, label, rest, parts, startNext, line, next, added, outLen;

    for (i = 0; i < limit; i++) {
      if (!lines[i]) continue;
      var byLabel = findPerihalLabel(lines[i], i < 30);
      if (!byLabel) continue;
      // Label tanpa nilai hanya sah bila berdiri di awal baris (mis. "Hal" lalu subjek di baris berikutnya).
      if (/\S/.test(lines[i].slice(0, byLabel.start)) && !lines[i].slice(byLabel.end).trim()) continue;
      rest = trimInlineLabel(lines[i].slice(byLabel.end).trim());
      parts = rest ? [rest] : [];
      startNext = i + 1;
      // Bila nilai kosong di baris label, ambil baris non-kosong berikutnya sebagai nilai awal.
      if (!rest) {
        while (startNext < lines.length && !String(lines[startNext] || '').trim()) startNext++;
        if (startNext < lines.length) {
          next = String(lines[startNext]).trim();
          if (!isPerihalStopLine(next, false)) {
            parts.push(trimInlineLabel(next));
            startNext++;
          }
        }
      }
      added = 0;
      // Lanjutkan seluruh isi perihal: baris terbungkus, baris panjang, maupun
      // beberapa paragraf yang dipisahkan baris kosong, sampai penanda bagian berikutnya.
      for (j = startNext; j < lines.length && added < PERIHAL_MAX_LINES; j++) {
        line = String(lines[j] || '').trim();
        if (!line) continue;
        if (isPerihalStopLine(line, parts.length > 0)) break;
        outLen = parts.join(' ').length;
        if (outLen >= PERIHAL_MAX_LEN) break;
        parts.push(trimInlineLabel(line));
        added++;
      }
      var out = parts.join(' ')
        .replace(/\s+/g, ' ')
        .replace(/^[\s:;,\-]+/, '')
        .replace(/[\s:;,]+$/, '')
        .trim();
      if (out) return out.slice(0, PERIHAL_MAX_LEN).trim();
    }
    return '';
  }

  // ------------------------------------------------------------
  // Bidang tujuan (cocokkan dengan daftar bidang aplikasi)
  // ------------------------------------------------------------
  function countRegexMatches(text, re) {
    var count = 0, first = -1, m;
    re.lastIndex = 0;
    while ((m = re.exec(text)) !== null) {
      if (m[0].length === 0) { re.lastIndex++; continue; }
      count++;
      var pos = m.index + (/^\s/.test(m[0]) ? m[0].indexOf(m[0].trim()) : 0);
      if (first < 0 || pos < first) first = pos;
    }
    return { count: count, first: first };
  }

  function extractBidang(lines, bidangList) {
    if (!bidangList || !bidangList.length) return '';
    var text = normalizeMatchText((lines || []).join('\n'));
    if (!text) return '';
    var best = '', bestScore = 0, bestPos = Infinity;
    var i, j, b, names, name, parts, re, info, kode, kodeInfo, score, firstPos, prefix;

    for (i = 0; i < bidangList.length; i++) {
      b = bidangList[i] || {};
      names = [];
      if (b.NamaBidang) names.push(String(b.NamaBidang));
      score = 0;
      firstPos = Infinity;
      for (j = 0; j < names.length; j++) {
        name = normalizeMatchText(names[j]);
        if (!name) continue;
        parts = name.split(' ').filter(Boolean);
        if (!parts.length) continue;
        re = new RegExp('(?:^|\\s)' + parts.map(escapeRegex).join('\\s+') + '(?=$|\\s)', 'g');
        info = countRegexMatches(text, re);
        if (info.count) {
          // Sebutan eksplisit "Bidang <nama>" bernilai lebih tinggi
          prefix = 'bidang ' + name;
          var explicit = 0, idx = text.indexOf(prefix);
          while (idx !== -1) { explicit++; idx = text.indexOf(prefix, idx + prefix.length); }
          score += info.count * 3 + explicit * 7;
          if (info.first >= 0 && info.first < firstPos) firstPos = info.first;
        }
      }
      kode = normalizeMatchText(b.Kode || '');
      if (kode.length >= 3) {
        re = new RegExp('(?:^|\\s)' + escapeRegex(kode) + '(?=$|\\s)', 'g');
        kodeInfo = countRegexMatches(text, re);
        if (kodeInfo.count) {
          score += kodeInfo.count * 5;
          if (kodeInfo.first >= 0 && kodeInfo.first < firstPos) firstPos = kodeInfo.first;
        }
      }
      if (score >= 3 && (score > bestScore || (score === bestScore && firstPos < bestPos))) {
        bestScore = score;
        bestPos = firstPos;
        best = String(b.Kode || b.NamaBidang || '');
      }
    }
    return best;
  }

  // ------------------------------------------------------------
  // Daftar barang (nama, jumlah, satuan)
  // ------------------------------------------------------------
  var SATUAN_ALIAS = {
    unit: 'Unit', units: 'Unit', unitnya: 'Unit',
    buah: 'Buah', bh: 'Buah', bauh: 'Buah', pcs: 'Buah', pc: 'Buah', biji: 'Buah',
    set: 'Set',
    lembar: 'Lembar', lbr: 'Lembar',
    paket: 'Paket', pak: 'Paket',
    rim: 'Rim',
    box: 'Box', boks: 'Box', kotak: 'Box', dus: 'Box',
    eksemplar: 'Eksemplar', eks: 'Eksemplar',
    roll: 'Roll', rol: 'Roll',
    pasang: 'Pasang',
    lusin: 'Lusin', kodi: 'Kodi', gross: 'Gross', gros: 'Gross',
    meter: 'Meter', m: 'Meter', kg: 'Kg', ton: 'Ton'
  };

  function normalizeSatuan(token) {
    var w = String(token || '').toLowerCase().replace(/[^a-z]/g, '');
    if (!w) return 'Unit';
    if (SATUAN_ALIAS[w]) return SATUAN_ALIAS[w];
    return w.charAt(0).toUpperCase() + w.slice(1);
  }

  function isKnownSatuan(token) {
    var w = String(token || '').toLowerCase().replace(/[^a-z]/g, '');
    return !!w && !!SATUAN_ALIAS[w];
  }

  function cleanItemName(raw) {
    return String(raw || '')
      .replace(/^[\s\-•*–—]+/, '')
      .replace(/^["'“”]+|["'“”]+$/g, '')
      .replace(/[\s:;,\-–—=]+$/, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Penanda sel/baris media atau nomor seri (S/N) pada lampiran bergambar.
  var SERIAL_MEDIA_RE = /^(?:s\s+n|sn|serial(?:\s+(?:no|number))?|nomor\s+seri|no\s+seri|seri|imei|mac\s+address|gambar|foto|photo|image|dokumentasi)(?:\b|(?=\d))/i;
  function isSerialOrMediaText(text) {
    var raw = String(text || '').trim();
    if (!raw) return false;
    var n = normalizeMatchText(raw);
    return !!n && SERIAL_MEDIA_RE.test(n);
  }

  // Sel kosong / placeholder kolom Gambar/Foto pada tabel.
  function isMediaPlaceholderCell(cell) {
    var t = String(cell || '').trim();
    if (!t) return true;
    if (/^(?:-|—|–|\/|x|✓|√|•)$/i.test(t)) return true;
    if (/^\[.*\]$/.test(t)) return true;
    if (/^(?:gambar|foto|photo|image|dokumentasi)(?:\s*[:.-].*)?$/i.test(t)) return true;
    if (/^(?:tidak\s+ada|n\/a|na)$/i.test(t)) return true;
    return false;
  }

  // Kode S/N yang berdiri sendiri sebagai satu sel (mis. "HW202600123").
  function looksLikeSerialCode(cell) {
    var t = String(cell || '').trim();
    if (!t || /\s/.test(t)) return false;
    return /^[A-Z0-9][A-Z0-9._\-\/]{5,}$/i.test(t) && /\d/.test(t) && /[A-Za-z]/.test(t);
  }

  // Buang sisipan S/N bila terbaca menyatu dengan nama barang.
  function stripSerialFromName(nama) {
    var s = String(nama || '');
    s = s.replace(/(?:\s*[\(\[\-–—:|]\s*|\s+)(?:S\s*\/\s*N|SN\b|Serial\s+(?:Number|No\.?)|No\.?\s*Seri|Nomor\s+Seri|IMEI\b)\s*[:#.\-]?\s*.*$/i, '');
    return s.replace(/\s+/g, ' ').trim();
  }

  function hasGoodsProductWord(n) {
    return /\b(?:laptop|notebook|komputer|pc|printer|scanner|monitor|layar|proyektor|projektor|projector|board|meeting|interactive|smart|tv|televisi|audio|speaker|mikrofon|microphone|meja|kursi|lemari|rak|brankas|kendaraan|mobil|motor|sepeda|genset|ups|server|switch|router|telepon|handphone|hp|tablet|kamera|cctv|faks|fax|mesin|perangkat|alat|barang|perabot|furniture|elektronik|software|aplikasi|papan|whiteboard|lampu|pendingin|ac|kabel|jaringan|lisensi|license|radio|gps|drone|tenda|gudang|timbangan)\b/.test(n);
  }

  // Nama satuan kerja / kantor / penerima (mis. "Kejaksaan Tinggi DKI Jakarta")
  // BUKAN nama barang, sehingga baris daftar penerima tidak boleh masuk daftar barang.
  function isOfficeRecipientName(nama) {
    var n = normalizeMatchText(nama);
    if (!n) return false;
    var officeStart = /^(?:kejaksaan|kejati|kejari|pengadilan|mahkamah|kementerian|kantor|direktorat|badan|lembaga|balai|inspektorat|pusat|sekretariat|satuan\s+kerja|satker|unit\s+kerja|biro|bagian|subbagian|bidang|seksi|cabang|komisi|ombudsman|rutan|lapas|bapas|upt|pemerintah|pemprov|pemkab|pemkot|polda|polres|polsek|kppn|bea\s+cukai|imigrasi|bpn|atr)\b/.test(n);
    if (officeStart && !hasGoodsProductWord(n)) return true;
    if (/\b(?:kejaksaan\s+(?:agung|tinggi|negeri|cabang)|pengadilan\s+(?:tinggi|negeri|agama|militer|tata\s+usaha)|kantor\s+wilayah|satuan\s+kerja|unit\s+kerja)\b/.test(n) && !hasGoodsProductWord(n)) return true;
    return false;
  }

  // Judul/header tabel daftar penerima atau satuan kerja (bukan tabel barang).
  function isRecipientHeaderLine(line) {
    var raw = String(line || '').trim();
    if (!raw || raw.length > 180) return false;
    var n = normalizeMatchText(raw);
    if (!n || n.split(' ').length > 22) return false;
    var headish = /^(?:daftar|rincian|list|lampiran|nama|no|nomor|urut)\b/.test(n) || raw.indexOf('|') !== -1 || /\S {2,}\S/.test(raw);
    if (!headish) return false;
    var hasRecipient = /\b(?:satuan\s+kerja|satker|unit\s+kerja|nama\s+kantor|kantor\s+penerima|nama\s+penerima|penerima|instansi|nama\s+instansi|provinsi|kabupaten|kota|wilayah|daerah)\b/.test(n);
    if (!hasRecipient) return false;
    if (/\b(?:nama\s+barang|nama\s+perangkat|nama\s+aset|jenis\s+barang|spesifikasi|gambar|foto|photo|s\s+n|sn|serial|merek|merk)\b/.test(n)) return false;
    return true;
  }

  function isStopItemName(nama) {
    var raw = String(nama || '').trim();
    var n = normalizeMatchText(raw);
    if (!n || n.length < 2 || raw.length > 180) return true;
    if (!/[a-z]/.test(n)) return true;
    if (SERIAL_MEDIA_RE.test(n)) return true;
    if (/^(?:jumlah|total|sub\s*total|subtotal|no|nomor|nama\s+barang|jumlah\s+barang|satuan|keterangan|halaman|lampiran|demikian|kepala|ttd|nip|tembusan|catatan|daftar|rincian)\b/.test(n)) return true;
    if (/^(?:nomor|tanggal|perihal|hal|kepada|yth|dengan\s+hormat|sehubungan|bersama\s+ini|menindaklanjuti|berdasarkan|dalam\s+rangka|barang\s+tersebut)\b/.test(n)) return true;
    return false;
  }

  function makeItem(nama, qtyRaw, satRaw) {
    var qty = parseInt(String(qtyRaw == null ? '' : qtyRaw).replace(/[^\d]/g, ''), 10);
    if (!isFinite(qty) || qty < 1 || qty > 100000) return null;
    var clean = stripSerialFromName(cleanItemName(nama));
    if (isStopItemName(clean) || isOfficeRecipientName(clean)) return null;
    return { nama: clean.slice(0, 180), jumlah: qty, satuan: normalizeSatuan(satRaw) };
  }

  var MAX_BARANG = 60;

  // Ubah baris bertabel hasil OCR (kolom dipisah spasi ganda/tab) menjadi sel bergaya pipe.
  function widenColumns(line) {
    if (String(line || '').indexOf('|') !== -1) return null;
    if (!/\S {2,}\S/.test(line)) return null;
    return line.replace(/ {2,}/g, ' | ');
  }

  function parsePipeItem(line, ctx) {
    var raw = String(line || '');
    if (raw.indexOf('|') === -1) return null;
    var cells = raw.split('|').map(function (c) { return c.trim(); });
    while (cells.length && !cells[0]) cells.shift();
    while (cells.length && !cells[cells.length - 1]) cells.pop();
    // Buang sel kosong dan kolom media (Gambar/Foto/S-N/Serial) dari baris tabel.
    var kept = [], ci, c;
    for (ci = 0; ci < cells.length; ci++) {
      c = cells[ci];
      if (!c) continue;
      if (isSerialOrMediaText(c) || isMediaPlaceholderCell(c)) continue;
      if (ctx && ctx.goodsHeader && looksLikeSerialCode(c)) continue;
      kept.push(c);
    }
    cells = kept;
    if (cells.length < 2) return null;
    // Buang kolom nomor urut (mis. "1" / "1.") bila masih ada kolom nama (+ jumlah).
    var start = 0;
    if (/^\d{1,3}[.)]?$/.test(cells[0]) && (cells.length >= 3 || (ctx && ctx.goodsHeader))) start = 1;
    var work = cells.slice(start);
    if (!work.length) return null;
    // Cari sel jumlah: angka murni (boleh diikuti satuan dalam sel yang sama, mis. "2 Unit")
    // yang diikuti sel satuan atau berada di kolom terakhir; tidak boleh sel pertama (nama).
    var qtyIdx = -1, inlineSat = '', i, next, cm;
    for (i = 0; i < work.length; i++) {
      if (i === 0) continue;
      cm = /^(\d{1,6})\s*([A-Za-z]{2,14})?$/.exec(work[i]);
      if (!cm) continue;
      if (cm[2]) { qtyIdx = i; inlineSat = cm[2]; break; }
      next = i + 1 < work.length ? work[i + 1] : '';
      if (next) {
        if (/^[A-Za-z][A-Za-z.\/ ]{0,19}$/.test(next)) { qtyIdx = i; break; }
      } else { qtyIdx = i; break; }
    }
    if (qtyIdx < 0) {
      // Tabel barang berkolom Gambar/S-N tanpa kolom jumlah: tiap baris = 1 Unit.
      if (ctx && ctx.goodsHeader && work.length) {
        var nmOnly = work.join(' ').replace(/^\d{1,3}[.)]?\s+(?=\S)/, '');
        if (nmOnly && !/^\d{1,6}(?:\s+[A-Za-z]{2,14})?$/.test(nmOnly) &&
            !/^(?:no|nomor|nama|uraian|jumlah|satuan|gambar|foto|s\s+n|sn|serial)\b/i.test(nmOnly)) {
          var autoItem = makeItem(nmOnly, '1', 'Unit');
          if (autoItem) return autoItem;
        }
      }
      return null;
    }
    var nameParts = work.slice(0, qtyIdx);
    if (!nameParts.length) return null;
    var name = nameParts.join(' ').replace(/^\d{1,3}[.)]?\s+(?=\S)/, '');
    var rawSat = inlineSat || (qtyIdx + 1 < work.length ? work[qtyIdx + 1] : 'Unit');
    var sat = rawSat;
    if (!isKnownSatuan(sat) && (!/^[A-Za-z]{2,12}$/.test(sat) || /^(?:baik|baru|aktif|kondisi|lengkap|normal|rusak|ringan|berat|sedang|tidak|ada|kosong|ya)$/i.test(sat))) sat = 'Unit';
    var qtyOnly = String(work[qtyIdx]).replace(/[^\d]/g, '');
    return makeItem(name, qtyOnly, sat);
  }

  function parseItemCandidate(rawLine, ctx) {
    var line = String(rawLine || '').trim();
    if (!line) return null;

    var pipe = parsePipeItem(line, ctx);
    if (!pipe) {
      var wide = widenColumns(line);
      if (wide) pipe = parsePipeItem(wide, ctx);
    }
    if (pipe) return pipe;

    var s = line;
    var numbered = false;
    var m = /^(\d{1,3})\s*[.)]\s+(.+)$/.exec(s);
    if (m) {
      numbered = true;
      s = m[2].trim();
    } else {
      m = /^[-•*–—]\s+(.+)$/.exec(s);
      if (m) {
        numbered = true;
        s = m[1].trim();
      } else if (ctx.tableContext || ctx.listContext) {
        m = /^(\d{1,3})\s+(\S.*)$/.exec(s);
        if (m) { numbered = true; s = m[2].trim(); }
      }
    }
    if (isStopItemName(s)) return null;
    var explicitContext = numbered || ctx.tableContext || ctx.listContext;
    var pm, name = '', qty = '', sat = '';

    // 1) "Nama Barang (2 Unit)"
    pm = /^(.+?)\s*[\(\[]\s*(\d{1,4})\s*([A-Za-z]{2,14})?\s*[\)\]]\s*$/.exec(s);
    if (pm) { name = pm[1]; qty = pm[2]; sat = pm[3] || 'Unit'; }

    // 2) "Nama Barang - 2 Unit" / "Nama Barang : 2 Buah"
    if (!name) {
      pm = /^(.+?)\s*[-–—=:]\s*(\d{1,4})\s*([A-Za-z]{2,14})?\s*$/.exec(s);
      if (pm) {
        var sepSat = String(pm[3] || '');
        if (sepSat && (explicitContext || isKnownSatuan(sepSat))) { name = pm[1]; qty = pm[2]; sat = sepSat; }
        else if (!sepSat && explicitContext) { name = pm[1]; qty = pm[2]; sat = 'Unit'; }
      }
    }

    // 3) "Nama Barang 2 Unit" (hanya dalam konteks daftar/tabel dengan satuan dikenal)
    if (!name && explicitContext) {
      pm = /^(.+?)\s+(\d{1,4})\s*([A-Za-z]{2,14})\s*$/.exec(s);
      if (pm && isKnownSatuan(pm[3])) { name = pm[1]; qty = pm[2]; sat = pm[3]; }
    }

    // 4) Baris tabel bergambar/S-N tanpa kolom jumlah: "1 Interactive Board Meeting Merk Huawei"
    //    Tolak sisa ukuran/satuan (mis. "86 inci" yang terpotong dari nama baris sebelumnya).
    if (!name && ctx.goodsHeader && numbered && !isSerialOrMediaText(s) &&
        !looksLikeMeasurementContinuation(s) && !isKnownSatuan(s)) {
      var only = cleanItemName(s);
      if (only && only.split(/\s+/).length <= 18) { name = only; qty = '1'; sat = 'Unit'; }
    }

    if (!name) return null;
    return makeItem(name, qty, sat);
  }

  function isTableHeaderLine(line) {
    var raw = String(line || '');
    if (!raw || raw.length > 140) return false;
    if (isRecipientHeaderLine(raw)) return false;
    var n = normalizeMatchText(raw);
    if (!n || n.split(' ').length > 18) return false;
    var hasName = /\b(?:nama\s+barang|nama\s+perangkat|nama\s+aset|jenis\s+barang|nama\s+produk|nama\s+item|uraian|spesifikasi|nama)\b/.test(n);
    var hasQty = /\b(?:jumlah|jml|jmlh|qty|banyak|banyaknya|volume|kuantitas|total)\b/.test(n);
    var hasSat = /\b(?:satuan|unit)\b/.test(n);
    var hasNo = /^(?:no|nomor|urut)\b/.test(n) || /\bno\s+(?:nama|uraian|barang)\b/.test(n);
    // Kolom foto/gambar, merek/model, atau nomor seri pada lampiran barang.
    var hasMedia = /\bs\s+n\b|\bsn\b|\bserial\b|\bnomor\s+seri\b|\bno\s+seri\b|\bimei\b|\bgambar\b|\bfoto\b|\bphoto\b|\bimage\b|\bmerek\b|\bmerk\b|\bmodel\b|\btipe\b|\bkode\s+barang\b/.test(n);
    if (hasName && (hasQty || hasSat || hasMedia)) return true;
    if (hasNo && hasQty && hasSat) return true;
    return false;
  }

  // Ambil potongan nama dari baris lanjutan; boleh mengandung pipa tabel asalkan
  // sel setelahnya hanya kolom media/S-N/kosong (mis. "Merk Huawei | [foto]").
  function continuationFragment(line) {
    var raw = String(line || '').trim();
    if (!raw) return '';
    if (raw.indexOf('|') === -1) return raw;
    var cells = raw.split('|').map(function (c) { return c.trim(); });
    while (cells.length && !cells[0]) cells.shift();
    while (cells.length && !cells[cells.length - 1]) cells.pop();
    if (!cells.length) return '';
    var first = cells[0], ci, cc;
    for (ci = 1; ci < cells.length; ci++) {
      cc = cells[ci];
      if (!cc) continue;
      if (isMediaPlaceholderCell(cc) || isSerialOrMediaText(cc) || looksLikeSerialCode(cc)) continue;
      return '';
    }
    return first;
  }

  // Potongan ukuran/satuan yang terbungkus ke baris berikutnya (mis. "86 inci").
  function looksLikeMeasurementContinuation(line) {
    var t = String(line || '').trim().replace(/\s+/g, ' ');
    if (!t) return false;
    return /^(?:\d{1,4}(?:[.,]\d+)?\s*)?(?:inci|inchi|inch|cm|mm|meter|m|kaki|ft|feet|watt|w|volt|v|hz|kg|gram|gr|liter|ltr|ml|unit|buah|pcs|set|lembar|pack|box|dus|roll)\.?$/i.test(t);
  }

  function looksLikeNameContinuation(line) {
    var s = String(line || '').trim();
    if (!s || s.length < 2 || s.length > 60) return false;
    if (!/[a-z]/i.test(s)) return false;
    if (s.indexOf('|') !== -1) return false;
    if (/[.:;!?]$/.test(s)) return false;
    if (isSerialOrMediaText(s)) return false;
    if (isMediaPlaceholderCell(s)) return false;
    if (ANY_LABEL_RE.test(s)) return false;
    if (STOP_BODY_RE.test(s)) return false;
    if (/^(?:demikian|barang\s+tersebut|adapun|keterangan|catatan|jumlah|total|sub\s*total|no\b|nama\s+barang|daftar|rincian|lampiran|nomor|tanggal|hal\b|perihal|kepada|yth|dengan\s+hormat|sehubungan|bersama\s+ini|berdasarkan|dalam\s+rangka|menindaklanjuti)\b/i.test(s)) return false;
    if (isStopItemName(s)) return false;
    if (/^(?:\d{1,3}[.)]|[-•*–—])\s+/.test(s)) return false;
    // Kalimat panjang dengan banyak kata (>9) kemungkinan prosa, bukan lanjutan nama.
    if (s.split(/\s+/).length > 9) return false;
    return true;
  }

  function extractBarang(lines) {
    var strongList = [], fallbackList = [], seenStrong = {}, seenFallback = {}, i;
    var ctx = { listContext: false, tableContext: false, goodsHeader: false, strong: false, recipientContext: false };
    var max = Math.min(lines.length, 1200);
    var lastItem = null, prevWasItem = false, pendingGoodsNo = false, lastItemConts = 0;

    function pushItem(item) {
      if (!item) return false;
      var list = ctx.strong ? strongList : fallbackList;
      var seen = ctx.strong ? seenStrong : seenFallback;
      if (list.length >= MAX_BARANG) return false;
      var key = normalizeMatchText(item.nama) + '|' + item.jumlah + '|' + item.satuan;
      if (seen[key]) return false;
      seen[key] = true;
      list.push(item);
      lastItem = item;
      lastItemConts = 0;
      return true;
    }

    function appendContinuation(line) {
      if (!(prevWasItem && lastItem && (ctx.listContext || ctx.tableContext) && lastItemConts < 2)) return false;
      var frag = continuationFragment(line);
      if (!frag || !looksLikeNameContinuation(frag)) return false;
      var merged = cleanItemName(lastItem.nama + ' ' + frag);
      if (!merged || merged.length > 180 || isOfficeRecipientName(merged)) return false;
      lastItem.nama = stripSerialFromName(merged);
      lastItemConts++;
      return true;
    }

    for (i = 0; i < max; i++) {
      var line = String(lines[i] || '').trim();
      if (!line) { prevWasItem = false; pendingGoodsNo = false; continue; }

      // Tabel/daftar penerima atau satuan kerja (mis. "DAFTAR PENERIMA BARANG MILIK NEGARA",
      // "No | Nama Satuan Kerja | Jumlah | Satuan") BUKAN daftar barang.
      if (isRecipientHeaderLine(line) ||
          /^(?:daftar|rincian|list)\b.*\b(?:penerima|satuan\s+kerja|satker|unit\s+kerja|instansi|kantor)\b/i.test(line)) {
        ctx.recipientContext = true;
        ctx.listContext = false;
        ctx.tableContext = false;
        ctx.goodsHeader = false;
        ctx.strong = false;
        prevWasItem = false; pendingGoodsNo = false; lastItem = null;
        continue;
      }
      // Header tabel barang (termasuk lampiran berkolom Gambar/Foto/S-N/Merk tanpa kolom jumlah).
      if (isTableHeaderLine(line)) {
        ctx.recipientContext = false;
        ctx.tableContext = true;
        ctx.listContext = true;
        ctx.goodsHeader = true;
        ctx.strong = true;
        prevWasItem = false; pendingGoodsNo = false; lastItem = null;
        continue;
      }
      // Judul daftar / halaman lampiran
      if (/^(?:daftar|rincian|list)\b.*\b(?:barang|bmn|aset|perangkat|inventaris)\b/i.test(line) ||
          /^(?:lampiran)(?:\s+(?:[ivxlcdm]{1,5}|\d{1,2}))?\s*$/i.test(line)) {
        ctx.recipientContext = false;
        ctx.listContext = true;
        ctx.goodsHeader = false;
        prevWasItem = false; pendingGoodsNo = false; lastItem = null;
        continue;
      }
      if (/^(?:demikian|kepada\s+yth|hormat\s+kami|ttd\.?|kepala\s+|nip\.?\b|tembusan\b|catatan\s*:|keterangan\s*:)/i.test(line)) {
        ctx.listContext = false;
        ctx.tableContext = false;
        ctx.goodsHeader = false;
        ctx.recipientContext = false;
        prevWasItem = false; pendingGoodsNo = false;
        continue;
      }
      if (/^(?:jumlah|total|sub\s*total)\b/i.test(line)) { prevWasItem = false; pendingGoodsNo = false; continue; }
      if (ctx.recipientContext) { prevWasItem = false; pendingGoodsNo = false; continue; }
      // Baris S/N atau keterangan foto bukan nama barang.
      if (isSerialOrMediaText(line)) { prevWasItem = false; pendingGoodsNo = false; continue; }

      // Nomor urut sendirian di tabel bergambar: baris berikutnya adalah nama barang (1 Unit).
      if (ctx.goodsHeader && /^\d{1,3}[.)]?$/.test(line)) {
        pendingGoodsNo = true; prevWasItem = false; continue;
      }
      if (pendingGoodsNo) {
        pendingGoodsNo = false;
        var pendName = cleanItemName(line);
        if (pendName && pendName.split(/\s+/).length <= 18 && !isSerialOrMediaText(pendName)) {
          var pendItem = makeItem(pendName, '1', 'Unit');
          if (pendItem) {
            prevWasItem = pushItem(pendItem);
            continue;
          }
        }
      }

      // Baris ukuran/satuan yang terpotong dari nama barang sebelumnya (mis. "86 inci").
      if (looksLikeMeasurementContinuation(line) && appendContinuation(line)) continue;

      var item = parseItemCandidate(line, ctx);
      if (!item) {
        // Gabungkan baris lanjutan nama barang yang terpotong (umum pada tabel PDF/lampiran).
        appendContinuation(line);
        prevWasItem = false;
        continue;
      }
      prevWasItem = pushItem(item);
    }
    // Bila dokumen memuat tabel barang eksplisit (header Nama Barang + Jumlah/Satuan/Gambar/S-N),
    // hanya hasil dari tabel itu yang dipakai; daftar penerima/satker/prosa diabaikan.
    return strongList.length ? strongList : fallbackList;
  }

  // ------------------------------------------------------------
  // Keterangan / catatan (bila ada di surat)
  // ------------------------------------------------------------
  function extractKeterangan(lines) {
    var limit = Math.min(lines.length, 80);
    var i, j, m, rest, line, next;
    for (i = 0; i < limit; i++) {
      line = lines[i];
      if (!line) continue;
      m = /(?:^|\s)(?:keterangan|catatan)\s*[:;\-]\s*/i.exec(line);
      if (!m) continue;
      rest = line.slice(m.index + m[0].length).trim();
      if (!rest) {
        for (j = i + 1; j < Math.min(lines.length, i + 3); j++) {
          next = String(lines[j] || '').trim();
          if (!next) continue;
          if (ANY_LABEL_RE.test(next) || /^(?:keterangan|catatan)\s*[:;\-]/i.test(next)) break;
          rest = next;
          break;
        }
      }
      rest = String(rest || '').replace(/\s+/g, ' ').replace(/^[\s:;,\-]+/, '').replace(/[\s:;,]+$/, '').trim();
      if (rest) return rest.slice(0, 500).trim();
    }
    return '';
  }

  function extractTembusan(lines) {
    var start = -1, firstValue = '';
    var limit = Math.min(lines.length, 160);
    for (var i = 0; i < limit; i++) {
      var match = /^\s*tembusan\b\s*(?:[:;.\-]\s*)?(.*)$/i.exec(String(lines[i] || ''));
      if (!match) continue;
      start = i;
      firstValue = String(match[1] || '').trim();
      break;
    }
    if (start < 0) return '';

    var entries = [], current = '';
    function pushCurrent() {
      var value = current.replace(/^\s*(?:\d{1,3}[.)]|[-•*])\s*/, '')
        .replace(/\s+/g, ' ').replace(/^[\s:;,\-]+|[\s:;,]+$/g, '').trim();
      if (value && entries.length < 12) entries.push(value);
      current = '';
    }
    function appendLine(rawLine) {
      var parts = String(rawLine || '').split(/\s+(?=(?:\d{1,3}[.)]|[-•*])\s+)/);
      for (var p = 0; p < parts.length; p++) {
        var part = parts[p].trim();
        if (!part) continue;
        if (/^(?:\d{1,3}[.)]|[-•*])\s+/.test(part)) {
          if (current) pushCurrent();
          current = part;
        } else if (current) {
          current += ' ' + part;
        } else {
          current = part;
        }
      }
    }
    if (firstValue) appendLine(firstValue);

    for (var j = start + 1; j < limit && entries.length < 12; j++) {
      var line = String(lines[j] || '').replace(/\s+/g, ' ').trim();
      if (!line) continue;
      if (/^(?:lampiran\b|daftar\s+barang\b|nomor\s*[:;.]|tanggal\s*[:;.]|hal\s*[:;.]|perihal\s*[:;.]|sifat\s*[:;.]|keterangan\s*[:;.]|catatan\s*[:;.]|_{3,})/i.test(line)) break;
      appendLine(line);
      if (entries.join('\n').length + current.length > 2000) break;
    }
    if (current) pushCurrent();
    return entries.join('\n').slice(0, 2000).trim();
  }

  // ------------------------------------------------------------
  // API utama
  // ------------------------------------------------------------
  function parseSuratText(text, options) {
    options = options || {};
    var clean = normalizeOcrText(text);
    var lines = clean ? clean.split('\n').map(function (l) { return l.trim(); }) : [];
    return {
      nomor: extractNomor(lines),
      pengirim: extractPengirim(lines),
      tanggal: extractTanggal(lines),
      perihal: extractPerihal(lines),
      tanggalMasuk: extractTanggalMasuk(lines),
      bidang: extractBidang(lines, options.bidang || []),
      keterangan: extractKeterangan(lines),
      tembusan: extractTembusan(lines),
      barang: extractBarang(lines)
    };
  }

  return {
    parseSuratText: parseSuratText,
    parseIndonesianDate: parseIndonesianDate,
    normalizeOcrText: normalizeOcrText
  };
});
