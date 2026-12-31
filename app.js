/* ============================================================
   BMN Ambon - Frontend Application (Vanilla JS, v1)
   Pengelolaan Barang Milik Negara Masuk — Kejaksaan Negeri Ambon
   ============================================================ */
(function () {
  'use strict';

  // ------------------------------------------------------------
  // Konstanta
  // ------------------------------------------------------------
  var APP_NAME = 'BMN Ambon';
  var DEFAULT_INSTANSI = 'Kejaksaan Negeri Ambon';
  var DEFAULT_BRAND_SUBTITLE = 'Inventaris Transfer Masuk BMN di Kejaksaan Negeri Ambon';
  var LS_INSTANSI = 'bmn_kn_ambon_instansi_v1';
  var LS_API_URL = 'bmn_kn_ambon_api_url';
  var SS_SESSION = 'bmn_kn_ambon_session';
  var LS_DEMO_DB = 'bmn_kn_ambon_demo_v2';
  var LS_ADD_FORM_DRAFT = 'bmn_kn_ambon_add_form_draft_v1';
  var LS_REPLY_FORM_DRAFTS = 'bmn_kn_ambon_reply_form_drafts_v1';
  var LS_KIRIM_FORM_DRAFTS = 'bmn_kn_ambon_kirim_form_drafts_v1';
  var LS_SORT_BMN = 'bmn_kn_ambon_sort_bmn_v1';
  var LS_SORT_ARSIP = 'bmn_kn_ambon_sort_arsip_v1';
  var SESSION_TTL_MS = 24 * 60 * 60 * 1000;
  var SESSION_TOUCH_MS = 10 * 60 * 1000;
  var DEFAULT_SORT = 'tanggal_masuk_desc';
  var SURAT_SORT_OPTIONS = [
    { value: 'tanggal_masuk_desc', label: 'Tanggal Masuk (Terbaru)' },
    { value: 'tanggal_masuk_asc', label: 'Tanggal Masuk (Terlama)' },
    { value: 'tanggal_surat_desc', label: 'Tanggal Surat (Terbaru)' },
    { value: 'tanggal_surat_asc', label: 'Tanggal Surat (Terlama)' },
    { value: 'nomor_surat_asc', label: 'Nomor Surat (A-Z)' },
    { value: 'nomor_surat_desc', label: 'Nomor Surat (Z-A)' },
    { value: 'updated_desc', label: 'Terakhir Diperbarui' }
  ];
  var PAGE_SIZE = 12;
  var MAX_FILE_BYTES = 6 * 1024 * 1024;
  var IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  var FILE_TYPES = IMAGE_TYPES.concat(['application/pdf']);
  var SATUAN_LIST = ['Unit', 'Buah', 'Set', 'Lembar', 'Paket', 'Rim', 'Box', 'Eksemplar'];
  var DEFAULT_SENDER_INSTITUTIONS = ['Kepala Biro Perlengkapan Kejaksaan Agung RI'];

  var BMN_FIELDS = [
    'ID', 'SuratId', 'TanggalMasuk', 'NamaBarang', 'MerkTipe', 'JumlahBarang', 'Satuan', 'BidangTujuan', 'Status',
    'NomorSuratMasuk', 'TanggalSurat', 'Perihal', 'KeteranganMasuk', 'SuratMasukUrl', 'SuratMasukId', 'SuratMasukNama',
    'FotoBMNUrl', 'FotoBMNId', 'FotoBMNNama', 'TanggalBAST', 'NomorBAST', 'PenerimaBidang',
    'CatatanSerahTerima', 'SuratBASTUrl', 'SuratBASTId', 'SuratBASTNama',
    'FotoSerahTerimaUrl', 'FotoSerahTerimaId', 'FotoSerahTerimaNama',
    'CreatedBy', 'CreatedAt', 'SentBy', 'SentAt', 'UpdatedAt',
    'PengirimSurat', 'TembusanSurat', 'KeteranganBAST', 'SuratBalasanNomor', 'SuratBalasanTanggal',
    'SuratBalasanUrl', 'SuratBalasanId', 'SuratBalasanNama',
    'SuratBalasanTtdUrl', 'SuratBalasanTtdId', 'SuratBalasanTtdNama',
    'SuratBASTDraftUrl', 'SuratBASTDraftId', 'SuratBASTDraftNama'
  ];

  var BULAN_NAMA = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  var BULAN_SINGKAT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  var HARI_NAMA = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

  // ------------------------------------------------------------
  // State aplikasi
  // ------------------------------------------------------------
  var state = {
    demo: false,
    token: '',
    user: null,
    items: [],
    bidang: [],
    fotoBMNFiles: [],
    settings: {},
    instansi: DEFAULT_INSTANSI,
    users: [],
    logs: [],
    chart: null,
    currentView: 'beranda',
    settingsTab: 'koneksi',
    bmnFilter: 'all',
    bmnSort: readStoredSort(LS_SORT_BMN),
    arsip: { q: '', bidang: '', status: '', dari: '', sampai: '', sort: readStoredSort(LS_SORT_ARSIP), limit: PAGE_SIZE },
    laporan: {
      periode: 'semua',
      bulan: String(new Date().getMonth() + 1),
      tahun: String(new Date().getFullYear()),
      bidang: '',
      status: ''
    },
    addFiles: { suratMasuk: null, fotoBMN: [], existingSurat: null, existingFoto: null },
    suratBalasan: { suratKey: '' },
    kirim: { suratKey: '', mode: 'single', singleBidang: '', items: [], allocations: {}, nextAllocationKey: 1, bast: {} },
    ocr: { runId: 0, busy: false, scriptPromise: null, pdfPromise: null, lastResult: null },
    confirmCb: null,
    chartResizeTimer: null
  };
  var replyDraftMemory = {};
  var kirimDraftMemory = {};
  var addDraftMemory = null;
  var formDraftStorageWarned = false;

  // ------------------------------------------------------------
  // Utilitas umum
  // ------------------------------------------------------------
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function cleanInstansi(value) {
    var s = String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, 100);
    return s || DEFAULT_INSTANSI;
  }
  function cleanBrandSubtitle(value) {
    var s = String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, 100);
    return !s || s === DEFAULT_INSTANSI ? DEFAULT_BRAND_SUBTITLE : s;
  }

  function normalizeSenderInstitutionList(values) {
    if (!Array.isArray(values)) throw makeErr('Daftar instansi pengirim tidak valid.', 'VALIDATION');
    if (values.length > 100) throw makeErr('Maksimal 100 instansi pengirim.', 'VALIDATION');
    var result = [];
    var seen = {};
    values.forEach(function (value) {
      var name = String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
      if (!name) return;
      if (name.length > 200) throw makeErr('Nama instansi pengirim maksimal 200 karakter.', 'VALIDATION');
      var key = name.toLowerCase();
      if (!seen[key]) {
        seen[key] = true;
        result.push(name);
      }
    });
    return result;
  }

  function getSenderInstitutionList() {
    var value = (state.settings || {}).INSTANSI_PENGIRIM_LIST;
    if (value === undefined || value === null || value === '') return DEFAULT_SENDER_INSTITUTIONS.slice();
    if (typeof value === 'string') {
      try { value = JSON.parse(value); } catch (e) {
        throw makeErr('Daftar instansi pengirim dari server tidak valid.', 'BAD_RESPONSE');
      }
    }
    return normalizeSenderInstitutionList(value);
  }
  function getStoredInstansi() {
    try { return cleanBrandSubtitle(localStorage.getItem(LS_INSTANSI) || ''); }
    catch (e) { return DEFAULT_BRAND_SUBTITLE; }
  }
  function saveStoredInstansi(value) {
    try { localStorage.setItem(LS_INSTANSI, cleanBrandSubtitle(value)); } catch (e) { /* abaikan */ }
  }
  function applyBranding(value) {
    var val = cleanBrandSubtitle(value || state.instansi);
    state.instansi = val;
    var el = $('#brandInstansi');
    if (el) el.textContent = val;
    $$('[data-brand-subtitle]').forEach(function (node) { node.textContent = val; });
  }
  function readDemoInstansi() {
    try {
      var raw = localStorage.getItem(LS_DEMO_DB);
      if (!raw) return '';
      var db = JSON.parse(raw);
      return (db && db.settings && db.settings.NAMA_INSTANSI) ? db.settings.NAMA_INSTANSI : '';
    } catch (e) { return ''; }
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
  function escapeAttr(value) { return escapeHtml(value); }

  function normalizeText(value) {
    return String(value == null ? '' : value)
      .normalize ? String(value == null ? '' : value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
      : String(value == null ? '' : value).toLowerCase().replace(/\s+/g, ' ').trim();
  }
  function escapeRegExp(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      try { window.lucide.createIcons(); } catch (e) { /* abaikan */ }
    }
  }
  function icon(name, cls) {
    return '<i data-lucide="' + name + '" class="' + (cls || 'w-4 h-4') + '"></i>';
  }
  function showEl(el) { if (typeof el === 'string') el = $(el); if (el) el.classList.remove('hidden'); }
  function hideEl(el) { if (typeof el === 'string') el = $(el); if (el) el.classList.add('hidden'); }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function ymdLocal(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function todayISO() { return ymdLocal(new Date()); }

  function formatDateId(iso) {
    var s = String(iso || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s || '-';
    var y = s.slice(0, 4), m = parseInt(s.slice(5, 7), 10), d = parseInt(s.slice(8, 10), 10);
    if (m < 1 || m > 12) return s;
    return d + ' ' + BULAN_SINGKAT[m - 1] + ' ' + y;
  }
  function formatDateTimeId(isoTs) {
    var s = String(isoTs || '');
    if (!s) return '-';
    var d = new Date(s);
    if (isNaN(d.getTime())) return s;
    return pad2(d.getDate()) + ' ' + BULAN_SINGKAT[d.getMonth()] + ' ' + d.getFullYear() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function formatNumber(n) {
    var num = Number(n || 0);
    if (!isFinite(num)) num = 0;
    try { return num.toLocaleString('id-ID'); } catch (e) { return String(num); }
  }
  function toNumber(v) {
    var n = parseInt(String(v == null ? '' : v).replace(/[^\d-]/g, ''), 10);
    return isFinite(n) ? n : 0;
  }
  function isTrue(v) {
    if (v === true || v === 1) return true;
    var s = String(v == null ? '' : v).trim().toLowerCase();
    return s === 'true' || s === 'ya' || s === '1' || s === 'aktif';
  }
  function delay(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }
  function debounce(fn, wait) {
    var timer = null;
    return function () {
      var args = arguments, ctx = this;
      clearTimeout(timer);
      timer = setTimeout(function () { fn.apply(ctx, args); }, wait);
    };
  }
  function makeErr(message, code) {
    var err = new Error(message);
    err.code = code || 'ERROR';
    return err;
  }
  function roleLabel(role) { return role === 'admin' ? 'Admin' : 'User'; }
  function statusLabel(status) { return status === 'Terkirim' ? 'Terkirim' : 'Menunggu Dikirim'; }
  function normalizeUsername(v) { return String(v == null ? '' : v).trim().toLowerCase(); }

  // ------------------------------------------------------------
  // Helper data
  // ------------------------------------------------------------
  function emptyItem() {
    var o = {};
    BMN_FIELDS.forEach(function (f) { o[f] = ''; });
    return o;
  }
  function normalizeItem(raw) {
    var o = emptyItem();
    var src = raw || {};
    BMN_FIELDS.forEach(function (f) {
      var v = src[f];
      o[f] = v === null || v === undefined ? '' : String(v);
    });
    if (!o.Status) o.Status = 'Menunggu';
    if (!o.BidangTujuan) o.BidangTujuan = '';
    return o;
  }
  function sortItems(items) {
    return (items || []).slice().sort(function (a, b) {
      var ta = String(a.TanggalMasuk || ''), tb = String(b.TanggalMasuk || '');
      if (ta !== tb) return ta < tb ? 1 : -1;
      var ca = String(a.CreatedAt || ''), cb = String(b.CreatedAt || '');
      if (ca !== cb) return ca < cb ? 1 : -1;
      var ia = String(a.ID || ''), ib = String(b.ID || '');
      return ia < ib ? 1 : (ia > ib ? -1 : 0);
    });
  }
  function getBidangByKode(kode) {
    var k = String(kode || '').toUpperCase();
    for (var i = 0; i < state.bidang.length; i++) {
      if (String(state.bidang[i].Kode || '').toUpperCase() === k) return state.bidang[i];
    }
    return null;
  }
  function bidangKodeOf(kode) {
    var b = getBidangByKode(kode);
    return b ? b.Kode : String(kode || '');
  }
  function bidangNamaOf(kode) {
    var b = getBidangByKode(kode);
    return b ? b.NamaBidang : String(kode || '');
  }
  function bidangLabel(kode) {
    var b = getBidangByKode(kode);
    if (b) return b.Kode + ' — ' + b.NamaBidang;
    return kode || '-';
  }
  function findItem(id) {
    for (var i = 0; i < state.items.length; i++) {
      if (String(state.items[i].ID) === String(id)) return state.items[i];
    }
    return null;
  }

  // ------------------------------------------------------------
  // Pengelompokan per surat masuk
  // ------------------------------------------------------------
  function deriveSuratIdFromItem(it) {
    var id = String(it && it.ID || '');
    var m = /^BMN-(\d{8})-([A-Z0-9]+)-\d+$/.exec(id);
    if (m) return 'SRT-' + m[1] + '-' + m[2];
    var fallback = [
      String(it && it.TanggalMasuk || '').slice(0, 10),
      String(it && it.TanggalSurat || '').slice(0, 10),
      String(it && it.NomorSuratMasuk || '').trim()
    ].join('|');
    return fallback === '||' ? 'SRT-' + id : 'SRT-X-' + fallback;
  }
  function suratKeyOf(it) {
    if (!it) return '';
    var sid = String(it.SuratId || '').trim();
    return sid || deriveSuratIdFromItem(it);
  }
  function sortSuratItems(items) {
    return (items || []).slice().sort(function (a, b) {
      var ia = String(a.ID || ''), ib = String(b.ID || '');
      if (ia !== ib) return ia < ib ? -1 : 1;
      var ca = String(a.CreatedAt || ''), cb = String(b.CreatedAt || '');
      return ca < cb ? -1 : (ca > cb ? 1 : 0);
    });
  }
  function isValidSortMode(mode) {
    for (var i = 0; i < SURAT_SORT_OPTIONS.length; i++) {
      if (SURAT_SORT_OPTIONS[i].value === mode) return true;
    }
    return false;
  }
  function normalizeSortMode(mode) {
    var m = String(mode || '');
    return isValidSortMode(m) ? m : DEFAULT_SORT;
  }
  function readStoredSort(key) {
    try { return normalizeSortMode(localStorage.getItem(key) || DEFAULT_SORT); }
    catch (e) { return DEFAULT_SORT; }
  }
  function saveStoredSort(key, mode) {
    try { localStorage.setItem(key, normalizeSortMode(mode)); } catch (e) { /* abaikan */ }
  }
  function readFormDraftMap(key) {
    function readFrom(storageName) {
      try {
        var storage = window[storageName];
        var parsed = JSON.parse(storage.getItem(key) || '{}');
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
      } catch (e) { return {}; }
    }
    var sessionDrafts = readFrom('sessionStorage');
    var localDrafts = readFrom('localStorage');
    var merged = {};
    Object.keys(sessionDrafts).forEach(function (draftKey) { merged[draftKey] = sessionDrafts[draftKey]; });
    Object.keys(localDrafts).forEach(function (draftKey) {
      var sessionUpdated = Number(merged[draftKey] && merged[draftKey].updatedAt) || 0;
      var localUpdated = Number(localDrafts[draftKey] && localDrafts[draftKey].updatedAt) || 0;
      if (!merged[draftKey] || localUpdated >= sessionUpdated) merged[draftKey] = localDrafts[draftKey];
    });
    Object.keys(merged).forEach(function (draftKey) {
      if (merged[draftKey] && merged[draftKey].deleted) delete merged[draftKey];
    });
    return merged;
  }
  function writeFormDraftMap(key, map) {
    var serialized = JSON.stringify(map || {});
    var persisted = false;
    ['localStorage', 'sessionStorage'].forEach(function (storageName) {
      try {
        var storage = window[storageName];
        if (Object.keys(map || {}).length) storage.setItem(key, serialized);
        else storage.removeItem(key);
        if (Object.keys(map || {}).length ? storage.getItem(key) === serialized : storage.getItem(key) === null) persisted = true;
      } catch (e) { /* Try the other browser storage. */ }
    });
    return persisted;
  }
  function persistFormDraftMap(key, map) {
    if (writeFormDraftMap(key, map)) return true;
    if (!formDraftStorageWarned) {
      formDraftStorageWarned = true;
      toast('Browser tidak mengizinkan penyimpanan draf. Isian hanya dapat dipulihkan selama tab ini tetap terbuka.', 'warning');
    }
    return false;
  }
  function compareSuratDate(av, bv, desc) {
    av = String(av || '').slice(0, 10);
    bv = String(bv || '').slice(0, 10);
    if (!av && !bv) return 0;
    if (!av) return 1;
    if (!bv) return -1;
    if (av === bv) return 0;
    return (av < bv ? -1 : 1) * (desc ? -1 : 1);
  }
  function compareSuratStamp(av, bv, desc) {
    av = String(av || '');
    bv = String(bv || '');
    if (!av && !bv) return 0;
    if (!av) return 1;
    if (!bv) return -1;
    if (av === bv) return 0;
    return (av < bv ? -1 : 1) * (desc ? -1 : 1);
  }
  function compareSuratText(av, bv, desc) {
    var a = normalizeText(av), b = normalizeText(bv);
    if (!a && !b) return 0;
    if (!a) return 1;
    if (!b) return -1;
    var c = 0;
    try { c = a.localeCompare(b, 'id', { numeric: true, sensitivity: 'base' }); }
    catch (e) { c = a < b ? -1 : (a > b ? 1 : 0); }
    if (c === 0) return 0;
    return c * (desc ? -1 : 1);
  }
  function sortSuratGroups(list, mode) {
    mode = normalizeSortMode(mode);
    function cmp(a, b) {
      var c = 0;
      if (mode === 'tanggal_masuk_asc') c = compareSuratDate(a.sortDate, b.sortDate, false);
      else if (mode === 'tanggal_surat_desc') c = compareSuratDate(a.tanggalSurat, b.tanggalSurat, true);
      else if (mode === 'tanggal_surat_asc') c = compareSuratDate(a.tanggalSurat, b.tanggalSurat, false);
      else if (mode === 'nomor_surat_asc') c = compareSuratText(a.nomorSurat, b.nomorSurat, false);
      else if (mode === 'nomor_surat_desc') c = compareSuratText(a.nomorSurat, b.nomorSurat, true);
      else if (mode === 'updated_desc') c = compareSuratStamp(a.latestUpdatedAt, b.latestUpdatedAt, true);
      else c = compareSuratDate(a.sortDate, b.sortDate, true);
      if (c !== 0) return c;
      // Tie-breaker konsisten: tanggal masuk terbaru, lalu dibuat terbaru, lalu kunci surat.
      var tt = compareSuratDate(a.sortDate, b.sortDate, true);
      if (tt !== 0) return tt;
      if (a.latestCreatedAt !== b.latestCreatedAt) return a.latestCreatedAt < b.latestCreatedAt ? 1 : -1;
      var ka = String(a.key || ''), kb = String(b.key || '');
      return ka < kb ? 1 : (ka > kb ? -1 : 0);
    }
    return (list || []).slice().sort(cmp);
  }
  function bastKeyOfItem(it) {
    return [
      bidangKodeOf(it.BidangTujuan),
      String(it.TanggalBAST || ''),
      String(it.NomorBAST || ''),
      String(it.PenerimaBidang || ''),
      String(it.SuratBASTId || it.SuratBASTUrl || ''),
      String(it.FotoSerahTerimaId || it.FotoSerahTerimaUrl || '')
    ].join('|');
  }
  function buildSuratGroups(items, sortMode) {
    var map = {}, list = [];
    (items || []).forEach(function (it) {
      var key = suratKeyOf(it);
      var g = map[key];
      if (!g) {
        g = map[key] = {
          key: key, items: [], pending: [], sent: [], bidangs: [], bastKeys: [], bastCount: 0,
          nomorSurat: String(it.NomorSuratMasuk || '').trim(),
          tanggalSurat: String(it.TanggalSurat || '').slice(0, 10),
          perihal: String(it.Perihal || ''),
          tanggalMasuk: String(it.TanggalMasuk || '').slice(0, 10),
          keterangan: String(it.KeteranganMasuk || ''),
          latestCreatedAt: '', sortDate: '', latestUpdatedAt: ''
        };
        list.push(g);
      }
      g.items.push(it);
      if (it.Status === 'Terkirim') g.sent.push(it); else g.pending.push(it);
    });
    list.forEach(function (g) {
      g.items = sortSuratItems(g.items);
      g.pending = sortSuratItems(g.pending);
      g.sent = sortSuratItems(g.sent);
      var first = g.items[0] || {};
      // Ambil metadata surat dari item pertama yang punya nilainya.
      var pick = function (field) {
        for (var i = 0; i < g.items.length; i++) {
          var v = String(g.items[i][field] == null ? '' : g.items[i][field]).trim();
          if (v) return v;
        }
        return '';
      };
      g.nomorSurat = pick('NomorSuratMasuk');
      g.tanggalSurat = pick('TanggalSurat').slice(0, 10);
      g.perihal = pick('Perihal');
      g.tanggalMasuk = pick('TanggalMasuk').slice(0, 10);
      g.keterangan = pick('KeteranganMasuk');
      g.jenis = g.items.length;
      g.totalUnit = 0;
      var seenBidang = {}, seenBast = {};
      g.items.forEach(function (it) {
        g.totalUnit += Math.max(0, toNumber(it.JumlahBarang));
        var bk = bidangKodeOf(it.BidangTujuan);
        if (bk && !seenBidang[bk]) { seenBidang[bk] = true; g.bidangs.push(bk); }
        var ca = String(it.CreatedAt || '');
        if (ca > g.latestCreatedAt) g.latestCreatedAt = ca;
        var ua = String(it.UpdatedAt || '');
        if (ua > g.latestUpdatedAt) g.latestUpdatedAt = ua;
        if (it.Status === 'Terkirim') {
          var bst = bastKeyOfItem(it);
          if (!seenBast[bst]) { seenBast[bst] = true; g.bastKeys.push(bst); }
        }
      });
      g.bastCount = g.bastKeys.length;
      if (!g.pending.length) { g.status = 'Terkirim'; g.statusLabel = 'Terkirim'; }
      else if (g.sent.length) { g.status = 'Sebagian'; g.statusLabel = 'Sebagian Terkirim'; }
      else { g.status = 'Menunggu'; g.statusLabel = 'Menunggu Dikirim'; }
      g.sortDate = g.tanggalMasuk || String(first.TanggalMasuk || '').slice(0, 10);
    });
    return sortSuratGroups(list, sortMode);
  }
  function findSuratGroup(key) {
    var groups = buildSuratGroups(state.items);
    for (var i = 0; i < groups.length; i++) {
      if (String(groups[i].key) === String(key)) return groups[i];
    }
    return null;
  }
  function suratGroupHaystack(g) {
    var parts = [g.key, g.nomorSurat, g.tanggalSurat, g.perihal, g.tanggalMasuk, g.keterangan, g.statusLabel, g.bidangs.join(' ')];
    g.bidangs.forEach(function (b) { parts.push(b, bidangNamaOf(b)); });
    g.items.forEach(function (it) {
      parts.push(
        it.ID, it.TanggalMasuk, it.TanggalBAST, it.NamaBarang, it.Satuan, it.JumlahBarang,
        it.BidangTujuan, bidangNamaOf(it.BidangTujuan), it.NomorSuratMasuk, it.TanggalSurat, it.Perihal, it.KeteranganMasuk,
        it.NomorBAST, it.PenerimaBidang, it.CatatanSerahTerima, it.PengirimSurat,
        it.SuratBalasanNomor, it.CreatedBy, it.SentBy,
        it.Status === 'Terkirim' ? 'terkirim sudah terkirim' : 'menunggu menunggu dikirim'
      );
    });
    return normalizeText(parts.join(' | '));
  }

  // ------------------------------------------------------------
  // Toast
  // ------------------------------------------------------------
  function toast(message, type) {
    var wrap = $('#toastWrap');
    if (!wrap) return;
    type = type || 'success';
    var colors = {
      success: 'bg-emerald-600',
      error: 'bg-red-600',
      info: 'bg-slate-800',
      warning: 'bg-amber-500'
    };
    var icons = {
      success: 'check-circle-2',
      error: 'alert-circle',
      info: 'info',
      warning: 'alert-triangle'
    };
    var el = document.createElement('div');
    el.className = 'toast-item pointer-events-auto flex items-start gap-2.5 rounded-2xl px-4 py-3 text-sm font-semibold text-white shadow-xl ' + (colors[type] || colors.info);
    el.innerHTML = icon(icons[type] || 'info', 'w-4 h-4 mt-0.5 shrink-0') + '<span class="leading-snug break-words">' + escapeHtml(message) + '</span>';
    wrap.appendChild(el);
    refreshIcons();
    setTimeout(function () {
      el.classList.add('toast-out');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 240);
    }, 3400);
  }

  // ------------------------------------------------------------
  // Modal helpers
  // ------------------------------------------------------------
  function openModal(id) {
    var m = $('#' + id);
    if (!m) return;
    m.classList.add('open');
    document.body.classList.add('modal-open');
  }
  function closeModal(id, keepDraft) {
    var m = $('#' + id);
    if (!m) return;
    if (id === 'modalAdd') {
      state.ocr.runId = (state.ocr.runId || 0) + 1;
      state.ocr.busy = false;
      if (keepDraft === false) {
        if (!$('#editBmnId').value) clearAddFormDraft();
      }
      else saveAddFormDraft();
    }
    if (id === 'modalSuratBalasan') saveReplyFormDraft();
    if (id === 'modalKirim') {
      if (keepDraft === false) clearKirimFormDraft(state.kirim.suratKey);
      else saveKirimFormDraft();
      state.kirim = { suratKey: '', mode: 'single', singleBidang: '', items: [], allocations: {}, nextAllocationKey: 1, bast: {} };
    }
    m.classList.remove('open');
    if (!document.querySelector('.modal-backdrop.open')) document.body.classList.remove('modal-open');
  }
  function closeAllModals() {
    if ($('#modalAdd') && $('#modalAdd').classList.contains('open')) saveAddFormDraft();
    if ($('#modalSuratBalasan') && $('#modalSuratBalasan').classList.contains('open')) saveReplyFormDraft();
    if ($('#modalKirim') && $('#modalKirim').classList.contains('open')) saveKirimFormDraft();
    $$('.modal-backdrop.open').forEach(function (m) { m.classList.remove('open'); });
    document.body.classList.remove('modal-open');
  }
  function askConfirm(opts) {
    opts = opts || {};
    state.confirmCb = typeof opts.onConfirm === 'function' ? opts.onConfirm : null;
    $('#confirmTitle').textContent = opts.title || 'Konfirmasi';
    $('#confirmText').textContent = opts.text || 'Apakah Anda yakin?';
    $('#confirmActionLabel').textContent = opts.confirmText || 'Ya, Lanjutkan';
    var btn = $('#btnConfirmAction');
    btn.className = 'btn ' + (opts.danger === false ? 'btn-primary' : 'btn-danger');
    var iconWrap = $('#confirmIconWrap');
    iconWrap.className = 'w-11 h-11 rounded-2xl grid place-items-center shrink-0 ' + (opts.danger === false ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600');
    iconWrap.innerHTML = icon(opts.icon || (opts.danger === false ? 'check-circle-2' : 'trash-2'), 'w-5 h-5');
    btn.disabled = false;
    openModal('modalConfirm');
    refreshIcons();
  }

  // ------------------------------------------------------------
  // URL server & sesi
  // ------------------------------------------------------------
  function isLegacyWorkerUrl(url) {
    try { return /\.workers\.dev$/i.test(new URL(String(url || '').trim()).hostname); } catch (e) { return false; }
  }
  function isDemoHost() {
    try {
      var h = String(location.hostname || '').toLowerCase();
      var q = String(location.search || '');
      return h === 'github.io' || h.slice(-10) === '.github.io' || /[?&]demo=1(?:&|$)/i.test(q);
    } catch (e) { return false; }
  }
  function getApiUrl() {
    var saved = '';
    try { saved = String(localStorage.getItem(LS_API_URL) || '').trim(); } catch (e) { saved = ''; }
    // Perangkat yang masih menyimpan URL backend Cloudflare Worker lama diarahkan
    // otomatis ke backend Apps Script dari config.js.
    if (saved && isLegacyWorkerUrl(saved)) { setSavedApiUrl(''); saved = ''; }
    if (saved) return saved;
    if (isDemoHost()) return '';
    var cfg = (window.BMN_CONFIG && typeof window.BMN_CONFIG.APPS_SCRIPT_URL === 'string') ? window.BMN_CONFIG.APPS_SCRIPT_URL.trim() : '';
    return cfg;
  }
  function getConfigApiUrl() {
    return (window.BMN_CONFIG && typeof window.BMN_CONFIG.APPS_SCRIPT_URL === 'string') ? window.BMN_CONFIG.APPS_SCRIPT_URL.trim() : '';
  }
  function getSavedApiUrl() {
    try { return String(localStorage.getItem(LS_API_URL) || '').trim(); } catch (e) { return ''; }
  }
  function setSavedApiUrl(url) {
    try {
      if (url) localStorage.setItem(LS_API_URL, url);
      else localStorage.removeItem(LS_API_URL);
    } catch (e) { /* abaikan */ }
  }
  function isValidHttpUrl(url) {
    return /^https?:\/\/[^\s]+$/i.test(String(url || '').trim());
  }
  function hostOf(url) {
    try { return new URL(url).host; } catch (e) { return 'URL kustom'; }
  }

  function saveSession() {
    var data = {
      demo: state.demo,
      token: state.token,
      user: state.user,
      expiresAt: state.demo ? 0 : (Date.now() + SESSION_TTL_MS)
    };
    var serialized = JSON.stringify(data);
    if (state.demo) {
      try {
        sessionStorage.setItem(SS_SESSION, serialized);
        localStorage.removeItem(SS_SESSION);
        return sessionStorage.getItem(SS_SESSION) === serialized;
      } catch (e) {
        return false;
      }
    }
    try {
      localStorage.setItem(SS_SESSION, serialized);
      if (localStorage.getItem(SS_SESSION) !== serialized) throw new Error('Session persistence verification failed.');
    } catch (e) {
      try { localStorage.removeItem(SS_SESSION); } catch (removeError) { /* continue with tab-only fallback */ }
      try { sessionStorage.setItem(SS_SESSION, serialized); } catch (fallbackError) { /* caller reports persistence failure */ }
      return false;
    }
    try { sessionStorage.removeItem(SS_SESSION); } catch (e) { /* persistent session is already verified */ }
    return true;
  }
  function touchSession() {
    if (!state.token || state.demo) return;
    var session = null;
    var storedInSession = false;
    try {
      var local = JSON.parse(localStorage.getItem(SS_SESSION) || 'null');
      if (local && local.token === state.token) session = local;
    } catch (e) { /* try tab storage */ }
    if (!session) {
      try {
        var tab = JSON.parse(sessionStorage.getItem(SS_SESSION) || 'null');
        if (tab && tab.token === state.token) {
          session = tab;
          storedInSession = true;
        }
      } catch (e) { return; }
    }
    if (!session) return;
    var newExp = Date.now() + SESSION_TTL_MS;
    if (!session.expiresAt || Number(session.expiresAt) <= newExp - SESSION_TOUCH_MS) {
      session.expiresAt = newExp;
      try {
        var serialized = JSON.stringify(session);
        if (storedInSession) sessionStorage.setItem(SS_SESSION, serialized);
        else localStorage.setItem(SS_SESSION, serialized);
      } catch (e) {
        try { sessionStorage.setItem(SS_SESSION, JSON.stringify(session)); } catch (fallbackError) { /* server TTL still applies */ }
      }
    }
  }
  function readStoredSessionRaw() {
    var raw = '';
    try { raw = localStorage.getItem(SS_SESSION) || ''; } catch (e) { raw = ''; }
    if (raw) return raw;
    try { raw = sessionStorage.getItem(SS_SESSION) || ''; } catch (e) { raw = ''; }
    return raw;
  }
  function clearSessionState() {
    state.demo = false;
    state.token = '';
    state.user = null;
    state.items = [];
    state.bidang = [];
    state.fotoBMNFiles = [];
    state.settings = {};
    state.users = [];
    state.logs = [];
    try { sessionStorage.removeItem(SS_SESSION); } catch (e) { /* abaikan */ }
    try { localStorage.removeItem(SS_SESSION); } catch (e) { /* abaikan */ }
    var retryButton = $('#btnRetrySession');
    if (retryButton) retryButton.classList.add('hidden');
  }

  // ------------------------------------------------------------
  // MODE DEMO — database lokal (localStorage)
  // ------------------------------------------------------------
  function demoPhotoDataUrl(label, c1, c2) {
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="560" viewBox="0 0 800 560">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient></defs>' +
      '<rect width="800" height="560" fill="url(#g)"/>' +
      '<circle cx="650" cy="100" r="150" fill="rgba(255,255,255,.12)"/>' +
      '<circle cx="120" cy="430" r="120" fill="rgba(245,158,11,.20)"/>' +
      '<rect x="0" y="420" width="800" height="140" fill="rgba(0,0,0,.22)"/>' +
      '<text x="40" y="482" font-family="Arial, sans-serif" font-size="32" font-weight="bold" fill="#ffffff">' + escapeHtml(label) + '</text>' +
      '<text x="40" y="520" font-family="Arial, sans-serif" font-size="19" fill="rgba(255,255,255,.85)">Demo Foto BMN &#183; BMN Ambon</text>' +
      '</svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  function demoDocDataUrl(title, subtitle) {
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1040" viewBox="0 0 800 1040">' +
      '<rect width="800" height="1040" fill="#f8faf9"/>' +
      '<rect x="0" y="0" width="800" height="150" fill="#292722"/>' +
      '<text x="50" y="70" font-family="Arial, sans-serif" font-size="26" font-weight="bold" fill="#fde68a">KEJAKSAAN NEGERI AMBON</text>' +
      '<text x="50" y="108" font-family="Arial, sans-serif" font-size="20" fill="#ffffff">BMN Ambon &#183; Dokumen Demo</text>' +
      '<text x="50" y="230" font-family="Arial, sans-serif" font-size="28" font-weight="bold" fill="#0f172a">' + escapeHtml(title) + '</text>' +
      '<text x="50" y="268" font-family="Arial, sans-serif" font-size="18" fill="#475569">' + escapeHtml(subtitle || '') + '</text>' +
      '<g stroke="#cbd5e1" stroke-width="8" stroke-linecap="round">' +
      '<line x1="50" y1="340" x2="730" y2="340"/><line x1="50" y1="392" x2="640" y2="392"/>' +
      '<line x1="50" y1="444" x2="700" y2="444"/><line x1="50" y1="496" x2="560" y2="496"/>' +
      '<line x1="50" y1="548" x2="690" y2="548"/><line x1="50" y1="640" x2="750" y2="640"/>' +
      '<line x1="50" y1="692" x2="700" y2="692"/><line x1="50" y1="744" x2="620" y2="744"/>' +
      '</g>' +
      '<rect x="470" y="820" width="260" height="120" rx="12" fill="none" stroke="#c9a227" stroke-width="4" stroke-dasharray="12 8"/>' +
      '<text x="520" y="890" font-family="Arial, sans-serif" font-size="18" fill="#b45309">Tanda Tangan</text>' +
      '</svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  function demoBastDraftFingerprint(suratId, bidang, date, assignments, field, firstPartyField) {
    return JSON.stringify({
      documentFormatVersion: 5,
      suratId: suratId,
      bidang: bidang,
      date: date,
      perihal: String(assignments[0].row.Perihal || ''),
      items: assignments.map(function (a) {
        return {
          id: a.id, jumlah: a.jumlah, nama: String(a.row.NamaBarang || ''),
          merkTipe: String(a.row.MerkTipe || ''), satuan: String(a.row.Satuan || ''),
          keteranganBarang: String(a.keteranganBarang || '')
        };
      }),
      signer: [
        state.settings.PIHAK_PERTAMA_BIDANG,
        firstPartyField.NamaKasi, firstPartyField.NipKasi,
        firstPartyField.NrpKasi, firstPartyField.PangkatKasi,
        state.settings.KAJARI_NAMA, state.settings.KAJARI_NIP, state.settings.KAJARI_PANGKAT,
        field.NamaKasi, field.NipKasi, field.NrpKasi, field.PangkatKasi, field.NamaBidang
      ]
    });
  }

  function createDemoDb() {
    var now = new Date();
    var today = ymdLocal(now);
    var nowIso = now.toISOString();
    function dateAgo(n) { return ymdLocal(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n)); }
    function stampAgo(n, h) { return new Date(now.getFullYear(), now.getMonth(), now.getDate() - n, h || 9, 15, 0).toISOString(); }

    var bidang = [
      {
        Kode: 'PEMB', NamaBidang: 'Pembinaan', Aktif: true,
        NamaKasi: 'Dr. Hadi Sucipto, S.H., M.H.',
        NipKasi: '19810929 200604 1 006', NrpKasi: '87687696', PangkatKasi: 'Jaksa Madya'
      },
      { Kode: 'INTL', NamaBidang: 'Intelijen', Aktif: true },
      { Kode: 'PIDUM', NamaBidang: 'Pidana Umum', Aktif: true },
      { Kode: 'PIDSUS', NamaBidang: 'Pidana Khusus', Aktif: true },
      { Kode: 'DATUN', NamaBidang: 'Perdata dan Tata Usaha Negara', Aktif: true },
      { Kode: 'PAPBB', NamaBidang: 'Pengelolaan Barang Bukti dan Barang Rampasan', Aktif: true }
    ];

    var users = [
      { Username: 'admin.demo', Password: '123456', Role: 'admin', NamaLengkap: 'Admin Demo', Aktif: true, CreatedAt: nowIso, LastLogin: '' },
      { Username: 'user.demo', Password: '123456', Role: 'user', NamaLengkap: 'User Demo (Lihat Saja)', Aktif: true, CreatedAt: nowIso, LastLogin: '' }
    ];

    var seeds = [
      { nama: 'Laptop Lenovo ThinkPad T14 Gen 4', jumlah: 2, satuan: 'Unit', bidang: 'INTL', masuk: 2, status: 'Menunggu', surat: 'B-1042/KP.01/2026', ket: 'Transfer BMN dari Kejagung RI', c1: '#292722', c2: '#514a35' },
      { nama: 'Epson Printer M15140 A3 Monochrome Wi-Fi Duplex All-In-One', jumlah: 3, satuan: 'Unit', bidang: 'PIDUM', masuk: 4, status: 'Menunggu', surat: 'B-1018/KP.01/2026', ket: 'Transfer BMN dari Kejagung RI', c1: '#1e3a8a', c2: '#2563eb' },
      { nama: 'Kursi Kerja Ergonomis Mesh', jumlah: 12, satuan: 'Unit', bidang: 'PEMB', masuk: 6, status: 'Terkirim', kirim: 3, surat: 'B-0995/KP.01/2026', ket: 'Transfer BMN dari Kejagung RI', c1: '#78350f', c2: '#b45309' },
      { nama: 'Lemari Arsip Besi 4 Pintu', jumlah: 4, satuan: 'Unit', bidang: 'DATUN', masuk: 9, status: 'Terkirim', kirim: 5, surat: 'B-0977/KP.01/2026', ket: 'Transfer BMN dari Kejagung RI', c1: '#334155', c2: '#64748b' },
      { nama: 'Meja Rapat Kayu Jati 12 Seater', jumlah: 1, satuan: 'Unit', bidang: 'PIDSUS', masuk: 12, status: 'Menunggu', surat: 'B-0950/KP.01/2026', ket: 'Transfer BMN dari Kejagung RI', c1: '#7c2d12', c2: '#c2410c' },
      { nama: 'AC Split 2 PK Daikin Inverter', jumlah: 5, satuan: 'Unit', bidang: 'PAPBB', masuk: 15, status: 'Terkirim', kirim: 10, surat: 'B-0931/KP.01/2026', ket: 'Transfer BMN dari Kejagung RI', c1: '#0e7490', c2: '#06b6d4' },
      { nama: 'Proyektor Epson EB-X51', jumlah: 2, satuan: 'Unit', bidang: 'PAPBB', masuk: 18, status: 'Terkirim', kirim: 14, surat: 'B-0908/KP.01/2026', ket: 'Transfer BMN dari Kejagung RI', c1: '#4c1d95', c2: '#7c3aed' },
      { nama: 'Scanner Fujitsu fi-8170', jumlah: 1, satuan: 'Unit', bidang: 'PIDUM', masuk: 22, status: 'Menunggu', surat: 'B-0887/KP.01/2026', ket: 'Transfer BMN dari Kejagung RI', c1: '#292722', c2: '#716849' },
      { nama: 'Lemari Brankas Tahan Api 2 Pintu', jumlah: 2, satuan: 'Unit', bidang: 'PAPBB', masuk: 27, status: 'Menunggu', surat: 'B-0852/KP.01/2026', ket: 'Transfer BMN dari Kejagung RI', c1: '#374151', c2: '#6b7280' },
      { nama: 'UPS APC Smart 1500VA', jumlah: 6, satuan: 'Unit', bidang: 'INTL', masuk: 33, status: 'Terkirim', kirim: 29, surat: 'B-0811/KP.01/2026', ket: 'Transfer BMN dari Kejagung RI', c1: '#155e75', c2: '#0284c7' },
      { nama: 'CPU Desktop Dell OptiPlex 7010', jumlah: 8, satuan: 'Unit', bidang: 'PEMB', masuk: 41, status: 'Terkirim', kirim: 36, surat: 'B-0764/KP.01/2026', ket: 'Transfer BMN dari Kejagung RI', c1: '#1f2937', c2: '#4b5563' },
      { nama: 'Whiteboard Kaca Interaktif 86 inci', jumlah: 1, satuan: 'Unit', bidang: 'DATUN', masuk: 55, status: 'Menunggu', surat: 'B-0702/KP.01/2026', ket: 'Transfer BMN dari Kejagung RI', c1: '#065f46', c2: '#10b981' }
    ];

    var items = seeds.map(function (s, idx) {
      var tgl = dateAgo(s.masuk);
      var tglCode = tgl.replace(/-/g, '');
      var id = 'BMN-' + tglCode + '-DEMO' + pad2(idx + 1) + '-01';
      var created = stampAgo(s.masuk, 9 + (idx % 6));
      var foto = {
        url: demoPhotoDataUrl(s.nama.length > 30 ? s.nama.slice(0, 28) + '…' : s.nama, s.c1, s.c2),
        id: 'demo-foto-' + pad2(idx + 1),
        nama: 'Foto_BMN_' + pad2(idx + 1) + '.svg'
      };
      var suratId = 'SRT-' + tglCode + '-DEMO' + pad2(idx + 1);
      var item = normalizeItem({
        ID: id,
        SuratId: suratId,
        TanggalMasuk: tgl,
        NamaBarang: s.nama,
        JumlahBarang: String(s.jumlah),
        Satuan: s.satuan,
        BidangTujuan: s.bidang,
        Status: s.status,
        NomorSuratMasuk: s.surat,
        TanggalSurat: dateAgo(s.masuk + 1),
        Perihal: 'Penyerahan Barang Milik Negara dari Kejagung RI',
        KeteranganMasuk: s.ket,
        FotoBMNUrl: foto.url,
        FotoBMNId: foto.id,
        FotoBMNNama: foto.nama,
        CreatedBy: 'admin',
        CreatedAt: created,
        UpdatedAt: created
      });
      if (s.status === 'Terkirim') {
        var tglBast = dateAgo(s.kirim);
        var sentAt = stampAgo(s.kirim, 14);
        item.TanggalBAST = tglBast;
        item.NomorBAST = 'BA-' + pad2(40 + idx) + '/KP.01/2026';
        item.PenerimaBidang = 'Kepala Sub Bagian ' + bidang.filter(function (b) { return b.Kode === s.bidang; })[0].NamaBidang;
        item.CatatanSerahTerima = 'Diserahkan dalam kondisi baik dan lengkap.';
        item.SuratBASTUrl = demoDocDataUrl('Berita Acara Serah Terima', 'Nomor: BA-' + pad2(40 + idx) + '/KP.01/2026 · ' + s.nama);
        item.SuratBASTId = 'demo-bast-' + pad2(idx + 1);
        item.SuratBASTNama = 'Surat_BAST_' + pad2(idx + 1) + '.svg';
        item.FotoSerahTerimaUrl = demoPhotoDataUrl('Serah Terima BAST', '#533f1c', '#c9a227');
        item.FotoSerahTerimaId = 'demo-serah-' + pad2(idx + 1);
        item.FotoSerahTerimaNama = 'Foto_Serah_Terima_' + pad2(idx + 1) + '.svg';
        item.SentBy = 'admin';
        item.SentAt = sentAt;
        item.UpdatedAt = sentAt;
      }
      return item;
    });

    return {
      items: items,
      bidang: bidang,
      users: users,
      logs: [
        { Timestamp: nowIso, Username: 'system', Role: 'system', Aksi: 'DEMO_DATA', Detail: 'Data contoh Mode Demo dibuat otomatis', RefID: '-' }
      ],
      fotoBMNFiles: [],
      bastDrafts: {},
      settings: {
        FILE_SHARING_MODE: 'ANYONE_WITH_LINK', NAMA_INSTANSI: DEFAULT_BRAND_SUBTITLE,
        KAJARI_NAMA: '', KAJARI_NIP: '', KAJARI_PANGKAT: '',
        INSTANSI_PENGIRIM_LIST: JSON.stringify(DEFAULT_SENDER_INSTITUTIONS),
        PIHAK_PERTAMA_BIDANG: 'PEMB',
        SEED_DATE: today
      },
      version: 1
    };
  }

  function getDemoDb() {
    try {
      var raw = localStorage.getItem(LS_DEMO_DB);
      if (raw) {
        var db = JSON.parse(raw);
        if (db && Array.isArray(db.items) && Array.isArray(db.users) && Array.isArray(db.bidang)) {
          // Lengkapi SuratId untuk data demo lama yang belum memilikinya.
          var changed = false;
          db.items.forEach(function (it) {
            if (it && !String(it.SuratId || '').trim()) {
              it.SuratId = deriveSuratIdFromItem(normalizeItem(it));
              changed = true;
            }
          });
          db.settings = db.settings || {};
          if (db.settings.INSTANSI_PENGIRIM_LIST === undefined) {
            db.settings.INSTANSI_PENGIRIM_LIST = JSON.stringify(DEFAULT_SENDER_INSTITUTIONS);
            changed = true;
          }
          db.fotoBMNFiles = Array.isArray(db.fotoBMNFiles) ? db.fotoBMNFiles : [];
          if (!Array.isArray(db.fotoBMNFiles)) { db.fotoBMNFiles = []; changed = true; }
          if (!db.bastDrafts || typeof db.bastDrafts !== 'object') { db.bastDrafts = {}; changed = true; }
          if (!String(db.settings.NAMA_INSTANSI || '').trim()) {
            db.settings.NAMA_INSTANSI = DEFAULT_BRAND_SUBTITLE;
            changed = true;
          } else if (String(db.settings.NAMA_INSTANSI).trim() === DEFAULT_INSTANSI) {
            db.settings.NAMA_INSTANSI = DEFAULT_BRAND_SUBTITLE;
            changed = true;
          }
          ['KAJARI_NAMA', 'KAJARI_NIP', 'KAJARI_PANGKAT'].forEach(function (key) {
            if (db.settings[key] === undefined) { db.settings[key] = ''; changed = true; }
          });
          var migrateDemoPihakPertama = !db.settings.PIHAK_PERTAMA_BIDANG;
          if (migrateDemoPihakPertama) {
            db.settings.PIHAK_PERTAMA_BIDANG = 'PEMB';
            changed = true;
          }
          var demoPihakPertamaField = db.bidang.filter(function (b) {
            return String(b.Kode || '').toUpperCase() === 'PEMB';
          })[0];
          if (migrateDemoPihakPertama && demoPihakPertamaField) {
            if (!demoPihakPertamaField.NamaKasi) {
              demoPihakPertamaField.NamaKasi = db.settings.PIHAK_PERTAMA_NAMA || 'Dr. Hadi Sucipto, S.H., M.H.';
              changed = true;
            }
            if (!demoPihakPertamaField.NipKasi) {
              demoPihakPertamaField.NipKasi = db.settings.PIHAK_PERTAMA_NIP || '19810929 200604 1 006';
              changed = true;
            }
            if (!demoPihakPertamaField.NrpKasi) {
              demoPihakPertamaField.NrpKasi = db.settings.PIHAK_PERTAMA_NRP || '87687696';
              changed = true;
            }
            if (!demoPihakPertamaField.PangkatKasi) {
              demoPihakPertamaField.PangkatKasi = 'Jaksa Madya';
              changed = true;
            }
          }
          if (changed) saveDemoDb(db);
          return db;
        }
      }
    } catch (e) { /* abaikan, buat ulang */ }
    var fresh = createDemoDb();
    saveDemoDb(fresh);
    try { localStorage.removeItem('bmn_kn_ambon_demo_v1'); } catch (e) { /* abaikan */ }
    return fresh;
  }
  function saveDemoDb(db) {
    try { localStorage.setItem(LS_DEMO_DB, JSON.stringify(db)); return true; }
    catch (e) { return false; }
  }
  function persistDemo(db) {
    if (!saveDemoDb(db)) throw makeErr('Penyimpanan lokal Mode Demo penuh. Hapus data demo atau gunakan server live.', 'QUOTA');
  }
  function demoAddLog(db, user, aksi, detail, refId) {
    db.logs.push({
      Timestamp: new Date().toISOString(),
      Username: user ? user.Username : 'system',
      Role: user ? user.Role : 'system',
      Aksi: aksi,
      Detail: detail || '',
      RefID: refId || ''
    });
    if (db.logs.length > 500) db.logs = db.logs.slice(-500);
  }
  function demoPublicUser(u) {
    return { username: u.Username, role: u.Role, namaLengkap: u.NamaLengkap || '', aktif: isTrue(u.Aktif), createdAt: u.CreatedAt || '', lastLogin: u.LastLogin || '' };
  }

  function makeDemoSplitIds(sourceId, count, items, reservedIds) {
    var match = /^(BMN-\d{8}-[A-Z0-9]+-)(\d+)$/.exec(String(sourceId || ''));
    if (!match) throw makeErr('ID BMN tidak dapat digunakan untuk membagi unit.', 'VALIDATION');
    var prefix = match[1], maxSequence = Number(match[2]) || 0, used = {};
    (items || []).forEach(function (item) {
      var id = String(item.ID || '');
      if (id.indexOf(prefix) !== 0) return;
      var suffix = id.slice(prefix.length);
      if (!/^\d+$/.test(suffix)) return;
      used[id] = true;
      maxSequence = Math.max(maxSequence, Number(suffix));
    });
    var ids = [];
    while (ids.length < count) {
      maxSequence++;
      var candidate = prefix + pad2(maxSequence);
      if (!used[candidate] && !(reservedIds && reservedIds[candidate])) {
        ids.push(candidate);
        used[candidate] = true;
        if (reservedIds) reservedIds[candidate] = true;
      }
    }
    return ids;
  }

  // ------------------------------------------------------------
  // Mode Demo — implementasi API tiruan (mirror Code.gs)
  // ------------------------------------------------------------
  async function demoApi(action, payload) {
    await delay(140);
    payload = payload || {};
    var db = getDemoDb();
    var token = String(payload.token || state.token || '');
    var currentUser = null;
    if (token.indexOf('demo.') === 0) {
      var uname = token.slice(5);
      currentUser = db.users.filter(function (u) { return normalizeUsername(u.Username) === normalizeUsername(uname); })[0] || null;
      if (currentUser && !isTrue(currentUser.Aktif)) currentUser = null;
    }

    function needAuth(adminOnly) {
      if (!currentUser) throw makeErr('Sesi demo sudah berakhir. Silakan login kembali.', 'AUTH');
      if (adminOnly && currentUser.Role !== 'admin') throw makeErr('Akses ditolak. Hanya Admin yang dapat melakukan aksi ini.', 'FORBIDDEN');
      return currentUser;
    }
    function requireDateStr(v, label) {
      var s = String(v == null ? '' : v).trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw makeErr(label + ' wajib diisi dengan tanggal yang valid.', 'VALIDATION');
      return s;
    }
    function optionalDateStr(v, label) {
      var s = String(v == null ? '' : v).trim();
      if (!s) return '';
      var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
      if (!m) throw makeErr(label + ' harus berupa tanggal yang valid.', 'VALIDATION');
      var y = parseInt(m[1], 10), mo = parseInt(m[2], 10), d = parseInt(m[3], 10);
      var dt = new Date(Date.UTC(y, mo - 1, d));
      if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) {
        throw makeErr(label + ' harus berupa tanggal yang valid.', 'VALIDATION');
      }
      return s;
    }
    function findBidang(kode) {
      var k = String(kode || '').trim().toUpperCase();
      return db.bidang.filter(function (b) { return String(b.Kode || '').toUpperCase() === k; })[0] || null;
    }
    function demoFile(file, prefix, idx) {
      if (!file) return null;
      return {
        id: 'demo-' + prefix + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '-' + (idx || 1),
        url: 'data:' + file.mimeType + ';base64,' + file.base64,
        nama: file.nama || (prefix + '.jpg')
      };
    }
    function cleanBarang(list) {
      if (!Array.isArray(list) || !list.length) throw makeErr('Minimal satu barang harus diisi.', 'VALIDATION');
      if (list.length > 100) throw makeErr('Maksimal 100 barang per transfer.', 'VALIDATION');
      return list.map(function (b, i) {
        var nama = String(b && b.nama != null ? b.nama : '').trim();
        if (!nama) throw makeErr('Nama barang ke-' + (i + 1) + ' wajib diisi.', 'VALIDATION');
        var jumlah = parseInt(b.jumlah, 10);
        if (!isFinite(jumlah) || jumlah < 1) throw makeErr('Jumlah barang "' + nama + '" harus angka bulat minimal 1.', 'VALIDATION');
        var merkTipe = String(b.merkTipe || '').trim();
        if (merkTipe.length > 180) throw makeErr('Merk/Tipe barang "' + nama + '" maksimal 180 karakter.', 'VALIDATION');
        var satuan = String(b.satuan || '').trim() || 'Unit';
        return { nama: nama, merkTipe: merkTipe, jumlah: jumlah, satuan: satuan };
      });
    }
    function activeAdmins() {
      return db.users.filter(function (u) { return u.Role === 'admin' && isTrue(u.Aktif); });
    }

    switch (action) {
      case 'ping':
        return { ok: true, app: APP_NAME, instansi: cleanInstansi((db.settings || {}).NAMA_INSTANSI), mode: 'demo', time: new Date().toISOString() };

      // Pintasan Mode Demo: tidak bergantung pada password akun demo yang mungkin sudah diubah pengguna.
      case 'demoLogin': {
        var wantAdmin = payload.role === 'admin';
        var demoUser = db.users.filter(function (u) {
          return isTrue(u.Aktif) && (wantAdmin ? u.Role === 'admin' : u.Role === 'user');
        })[0] || null;
        if (!demoUser) {
          throw makeErr(wantAdmin
            ? 'Tidak ada akun Admin aktif untuk Mode Demo. Hapus data demo di browser untuk mengembalikan akun contoh.'
            : 'Tidak ada akun User aktif untuk Mode Demo. Hapus data demo di browser untuk mengembalikan akun contoh.', 'LOGIN');
        }
        demoUser.LastLogin = new Date().toISOString();
        demoAddLog(db, demoUser, 'LOGIN', 'Berhasil masuk ke aplikasi (Mode Demo)', demoUser.Username);
        persistDemo(db);
        return { ok: true, token: 'demo.' + demoUser.Username, user: demoPublicUser(demoUser) };
      }

      case 'login': {
        var username = normalizeUsername(payload.username);
        var password = String(payload.password || '');
        if (!username || !password) throw makeErr('Username dan password wajib diisi.', 'VALIDATION');
        var user = db.users.filter(function (u) { return normalizeUsername(u.Username) === username; })[0];
        if (!user || !isTrue(user.Aktif) || user.Password !== password) throw makeErr('Username atau password salah.', 'LOGIN');
        user.LastLogin = new Date().toISOString();
        demoAddLog(db, user, 'LOGIN', 'Berhasil masuk ke aplikasi (Mode Demo)', user.Username);
        persistDemo(db);
        return { ok: true, token: 'demo.' + user.Username, user: demoPublicUser(user) };
      }

      case 'logout':
        return { ok: true };

      case 'me': {
        needAuth(false);
        return { ok: true, user: demoPublicUser(currentUser) };
      }

      case 'getAll': {
        needAuth(false);
        return {
          ok: true,
          items: db.items.map(normalizeItem),
          bidang: db.bidang.map(function (b) {
            return {
              Kode: b.Kode, NamaBidang: b.NamaBidang, Aktif: isTrue(b.Aktif),
              NamaKasi: b.NamaKasi || '', NipKasi: b.NipKasi || '',
              NrpKasi: b.NrpKasi || '', PangkatKasi: b.PangkatKasi || ''
            };
          }),
          fotoBMNFiles: db.fotoBMNFiles,
          instansi: cleanInstansi((db.settings || {}).NAMA_INSTANSI),
          settings: currentUser.Role === 'admin' ? (db.settings || {}) : {},
          user: demoPublicUser(currentUser)
        };
      }

      case 'changePassword': {
        needAuth(false);
        var oldPw = String(payload.oldPassword || '');
        var newPw = String(payload.newPassword || '');
        if (currentUser.Password !== oldPw) throw makeErr('Password saat ini tidak sesuai.', 'VALIDATION');
        if (newPw.length < 8) throw makeErr('Password baru minimal 8 karakter.', 'VALIDATION');
        currentUser.Password = newPw;
        demoAddLog(db, currentUser, 'GANTI_PASSWORD', 'Password akun diubah', currentUser.Username);
        persistDemo(db);
        return { ok: true, message: 'Password berhasil diubah.' };
      }

      case 'createBMNBatch': {
        needAuth(true);
        var tanggalMasuk = requireDateStr(payload.tanggalMasuk, 'Tanggal Masuk');
        var bidangTujuan = String(payload.bidangTujuan || '').trim().toUpperCase();
        if (!bidangTujuan) throw makeErr('Bidang tujuan wajib dipilih.', 'VALIDATION');
        if (!findBidang(bidangTujuan)) throw makeErr('Bidang tujuan tidak ditemukan.', 'VALIDATION');
        var barang = cleanBarang(payload.barang);
        var tanggalSurat = optionalDateStr(payload.tanggalSurat, 'Tanggal Surat');
        var perihal = String(payload.perihal == null ? '' : payload.perihal).trim().slice(0, 2000);
        if (!perihal) throw makeErr('Perihal surat wajib diisi.', 'VALIDATION');
        var pengirimSurat = String(payload.pengirimSurat || '').trim().slice(0, 200);
        var tembusanSurat = String(payload.tembusanSurat || '').trim();
        if (tembusanSurat.length > 2000) throw makeErr('Tembusan surat maksimal 2000 karakter.', 'VALIDATION');
        var nowIso = new Date().toISOString();
        var dateCode = tanggalMasuk.replace(/-/g, '');
        var batchCode = '';
        var suratId = '';
        for (var attempt = 0; attempt < 10; attempt++) {
          batchCode = Utilities_demoCode(6);
          suratId = 'SRT-' + dateCode + '-' + batchCode;
          var prefixDemo = 'BMN-' + dateCode + '-' + batchCode + '-';
          var collision = db.items.some(function (x) {
            return String(x.ID || '').indexOf(prefixDemo) === 0 || String(x.SuratId || '') === suratId;
          });
          if (!collision) break;
        }
        var suratF = demoFile(payload.suratMasuk, 'surat', 1);
        var photoInputs = Array.isArray(payload.fotoBMN) ? payload.fotoBMN : (payload.fotoBMN ? [payload.fotoBMN] : []);
        if (photoInputs.length > 10) throw makeErr('Pilih maksimal 10 foto sekaligus.', 'VALIDATION');
        var photoFiles = photoInputs.map(function (file, photoIndex) {
          var saved = demoFile(file, 'foto', photoIndex + 1);
          return {
            ID: saved.id, SuratId: suratId, Perihal: perihal,
            FileId: saved.id, Url: saved.url, Nama: saved.nama,
            CreatedAt: nowIso, CreatedBy: currentUser.Username
          };
        });
        var firstPhoto = photoFiles.length ? photoFiles[0] : null;
        var fotoF = firstPhoto ? { id: firstPhoto.FileId, url: firstPhoto.Url, nama: firstPhoto.Nama } : null;
        db.fotoBMNFiles = (db.fotoBMNFiles || []).concat(photoFiles);
        var created = barang.map(function (b, idx) {
          var item = normalizeItem({
            ID: 'BMN-' + dateCode + '-' + batchCode + '-' + pad2(idx + 1),
            SuratId: suratId,
            TanggalMasuk: tanggalMasuk,
            NamaBarang: b.nama,
            MerkTipe: b.merkTipe,
            JumlahBarang: String(b.jumlah),
            Satuan: b.satuan,
            BidangTujuan: bidangTujuan,
            Status: 'Menunggu',
            NomorSuratMasuk: String(payload.nomorSuratMasuk || '').trim(),
            TanggalSurat: tanggalSurat,
            Perihal: perihal,
            KeteranganMasuk: String(payload.keterangan || '').trim(),
            TembusanSurat: tembusanSurat,
            SuratMasukUrl: suratF ? suratF.url : '',
            SuratMasukId: suratF ? suratF.id : '',
            SuratMasukNama: suratF ? suratF.nama : '',
            FotoBMNUrl: fotoF ? fotoF.url : '',
            FotoBMNId: fotoF ? fotoF.id : '',
            FotoBMNNama: fotoF ? fotoF.nama : '',
            PengirimSurat: pengirimSurat,
            CreatedBy: currentUser.Username,
            CreatedAt: nowIso,
            UpdatedAt: nowIso
          });
          return item;
        });
        db.items = db.items.concat(created);
        demoAddLog(db, currentUser, 'TAMBAH_BMN_BATCH', created.length + ' barang ditambahkan untuk bidang ' + bidangTujuan + ' (' + suratId + ')', suratId);
        persistDemo(db);
        return { ok: true, items: created, suratId: suratId, message: created.length + ' barang berhasil disimpan.' };
      }

      case 'updateBMN': {
        needAuth(true);
        var editId = String(payload.id || '');
        var target = db.items.filter(function (it) { return String(it.ID) === editId; })[0];
        if (!target) throw makeErr('Data BMN tidak ditemukan.', 'NOT_FOUND');
        var tglEdit = requireDateStr(payload.tanggalMasuk, 'Tanggal Masuk');
        var bidEdit = String(payload.bidangTujuan || '').trim().toUpperCase();
        if (!bidEdit || !findBidang(bidEdit)) throw makeErr('Bidang tujuan tidak valid.', 'VALIDATION');
        var namaEdit = String(payload.namaBarang || '').trim();
        if (!namaEdit) throw makeErr('Nama barang wajib diisi.', 'VALIDATION');
        var jumlahEdit = parseInt(payload.jumlahBarang, 10);
        if (!isFinite(jumlahEdit) || jumlahEdit < 1) throw makeErr('Jumlah barang harus angka bulat minimal 1.', 'VALIDATION');
        target.TanggalMasuk = tglEdit;
        target.NamaBarang = namaEdit;
        target.MerkTipe = payload.merkTipe === undefined
          ? String(target.MerkTipe || '')
          : String(payload.merkTipe || '').trim().slice(0, 180);
        target.JumlahBarang = String(jumlahEdit);
        target.Satuan = String(payload.satuan || '').trim() || 'Unit';
        target.BidangTujuan = bidEdit;
        target.NomorSuratMasuk = String(payload.nomorSuratMasuk || '').trim();
        target.TanggalSurat = optionalDateStr(payload.tanggalSurat, 'Tanggal Surat');
        target.Perihal = String(payload.perihal == null ? '' : payload.perihal).trim().slice(0, 2000);
        if (!target.Perihal) throw makeErr('Perihal surat wajib diisi.', 'VALIDATION');
        target.PengirimSurat = String(payload.pengirimSurat || '').trim().slice(0, 200);
        var tembusanUpdateAt = new Date().toISOString();
        if (payload.tembusanSurat !== undefined) {
          var tembusanEdit = String(payload.tembusanSurat || '').trim();
          if (tembusanEdit.length > 2000) throw makeErr('Tembusan surat maksimal 2000 karakter.', 'VALIDATION');
          db.items.forEach(function (letterItem) {
            if (suratKeyOf(normalizeItem(letterItem)) === suratKeyOf(normalizeItem(target))) {
              letterItem.TembusanSurat = tembusanEdit;
              letterItem.UpdatedAt = tembusanUpdateAt;
            }
          });
        }
        target.KeteranganMasuk = String(payload.keterangan || '').trim();
        if (payload.suratMasuk) {
          var sF = demoFile(payload.suratMasuk, 'surat', 2);
          target.SuratMasukUrl = sF.url; target.SuratMasukId = sF.id; target.SuratMasukNama = sF.nama;
        }
        if (payload.fotoBMN) {
          var editPhotoInputs = Array.isArray(payload.fotoBMN) ? payload.fotoBMN : [payload.fotoBMN];
          if (editPhotoInputs.length > 10) throw makeErr('Pilih maksimal 10 foto sekaligus.', 'VALIDATION');
          var editPhotoRows = editPhotoInputs.map(function (photo, photoIndex) {
            var savedPhoto = demoFile(photo, 'foto', photoIndex + 1);
            return {
              ID: savedPhoto.id, SuratId: suratKeyOf(normalizeItem(target)), Perihal: target.Perihal,
              FileId: savedPhoto.id, Url: savedPhoto.url, Nama: savedPhoto.nama,
              CreatedAt: new Date().toISOString(), CreatedBy: currentUser.Username
            };
          });
          if (editPhotoRows.length) {
            target.FotoBMNUrl = editPhotoRows[0].Url;
            target.FotoBMNId = editPhotoRows[0].FileId;
            target.FotoBMNNama = editPhotoRows[0].Nama;
            db.fotoBMNFiles = (db.fotoBMNFiles || []).concat(editPhotoRows);
          }
        }
        target.UpdatedAt = tembusanUpdateAt;
        demoAddLog(db, currentUser, 'EDIT_BMN', 'Data BMN ' + target.ID + ' diperbarui', target.ID);
        persistDemo(db);
        return { ok: true, item: normalizeItem(target) };
      }

      case 'sendBMN': {
        needAuth(true);
        var sendId = String(payload.id || '');
        var itemSend = db.items.filter(function (it) { return String(it.ID) === sendId; })[0];
        if (!itemSend) throw makeErr('Data BMN tidak ditemukan.', 'NOT_FOUND');
        if (itemSend.Status === 'Terkirim') throw makeErr('BMN ini sudah dikirim ke bidang.', 'VALIDATION');
        var tglBast = requireDateStr(payload.tanggalBAST, 'Tanggal BAST');
        var nowSend = new Date().toISOString();
        itemSend.TanggalBAST = tglBast;
        itemSend.NomorBAST = String(payload.nomorBAST || '').trim();
        itemSend.PenerimaBidang = String(payload.penerimaBidang || '').trim();
        itemSend.CatatanSerahTerima = String(payload.catatanSerahTerima || '').trim();
        itemSend.KeteranganBAST = String(payload.keteranganBarang || '').trim();
        if (payload.suratBAST) {
          var bF = demoFile(payload.suratBAST, 'bast', 1);
          itemSend.SuratBASTUrl = bF.url; itemSend.SuratBASTId = bF.id; itemSend.SuratBASTNama = bF.nama;
        }
        if (payload.fotoSerahTerima) {
          var stF = demoFile(payload.fotoSerahTerima, 'serah', 1);
          itemSend.FotoSerahTerimaUrl = stF.url; itemSend.FotoSerahTerimaId = stF.id; itemSend.FotoSerahTerimaNama = stF.nama;
        }
        itemSend.Status = 'Terkirim';
        itemSend.SentBy = currentUser.Username;
        itemSend.SentAt = nowSend;
        itemSend.UpdatedAt = nowSend;
        demoAddLog(db, currentUser, 'KIRIM_BMN', 'BMN ' + itemSend.NamaBarang + ' dikirim ke bidang ' + itemSend.BidangTujuan, itemSend.ID);
        persistDemo(db);
        return { ok: true, item: normalizeItem(itemSend) };
      }

      case 'generateBastDraft': {
        needAuth(true);
        var draftSuratId = String(payload.suratId || '').trim();
        if (!draftSuratId) throw makeErr('ID surat masuk wajib dikirim.', 'VALIDATION');
        var draftGroup = db.items.filter(function (it) { return suratKeyOf(normalizeItem(it)) === draftSuratId; });
        var draftPending = draftGroup.filter(function (it) { return it.Status !== 'Terkirim'; });
        if (!draftPending.length) throw makeErr('Tidak ada BMN yang menunggu pengiriman pada surat ini.', 'VALIDATION');
        var draftPendingById = {};
        draftPending.forEach(function (it) { draftPendingById[String(it.ID)] = it; });
        var draftInputs = Array.isArray(payload.items) ? payload.items : [];
        if (!draftInputs.length) throw makeErr('Pilih barang dan bidang tujuan untuk membuat BAST.', 'VALIDATION');
        var targetDraftBidang = String(payload.draftBidang || '').trim().toUpperCase();
        var draftAssignments = [], draftTotals = {}, draftBidangsById = {};
        draftInputs.forEach(function (input) {
          input = input || {};
          var draftItemId = String(input.id || '').trim();
          var draftRow = draftPendingById[draftItemId];
          if (!draftRow) throw makeErr('BMN ' + draftItemId + ' bukan barang yang menunggu pada surat ini.', 'VALIDATION');
          var draftBidang = findBidang(input.bidangTujuan);
          if (!draftBidang) throw makeErr('Bidang tujuan tidak valid.', 'VALIDATION');
          var draftQty = Number(input.jumlah);
          if (!isFinite(draftQty) || Math.floor(draftQty) !== draftQty || draftQty < 1) {
            throw makeErr('Jumlah alokasi BMN ' + draftItemId + ' harus angka bulat minimal 1.', 'VALIDATION');
          }
          var draftDescription = String(input.keteranganBarang || '').trim();
          if (draftDescription.length > 1000) throw makeErr('Keterangan barang maksimal 1000 karakter.', 'VALIDATION');
          var draftCode = String(draftBidang.Kode).toUpperCase();
          if (targetDraftBidang && draftCode !== targetDraftBidang) {
            throw makeErr('Draf BAST hanya boleh berisi alokasi bidang ' + targetDraftBidang + '.', 'VALIDATION');
          }
          draftBidangsById[draftItemId] = draftBidangsById[draftItemId] || {};
          if (draftBidangsById[draftItemId][draftCode]) throw makeErr('Bidang ' + draftCode + ' tercantum lebih dari sekali untuk BMN ' + draftItemId + '.', 'VALIDATION');
          draftBidangsById[draftItemId][draftCode] = true;
          draftTotals[draftItemId] = (draftTotals[draftItemId] || 0) + draftQty;
          if (draftTotals[draftItemId] > Number(draftRow.JumlahBarang)) {
            throw makeErr('Total alokasi BMN ' + draftItemId + ' melebihi jumlah tersedia.', 'VALIDATION');
          }
          draftAssignments.push({
            id: draftItemId, bidang: draftCode, jumlah: draftQty, row: draftRow,
            keteranganBarang: draftDescription
          });
        });
        Object.keys(draftTotals).forEach(function (id) {
          if (!targetDraftBidang && draftTotals[id] !== Number(draftPendingById[id].JumlahBarang)) {
            throw makeErr('Total alokasi BMN ' + id + ' harus tepat ' + draftPendingById[id].JumlahBarang + ' unit.', 'VALIDATION');
          }
        });
        var draftBidangList = [];
        draftAssignments.forEach(function (a) {
          if (draftBidangList.indexOf(a.bidang) === -1) draftBidangList.push(a.bidang);
        });
        if (targetDraftBidang && (draftBidangList.length !== 1 || draftBidangList[0] !== targetDraftBidang)) {
          throw makeErr('Pilih alokasi barang untuk bidang ' + targetDraftBidang + ' saja.', 'VALIDATION');
        }
        var draftSettings = db.settings || {};
        if (!draftSettings.KAJARI_NAMA || !draftSettings.KAJARI_NIP || !draftSettings.KAJARI_PANGKAT) {
          throw makeErr('Lengkapi nama, NIP, dan pangkat Kepala Kejaksaan Negeri pada Pengaturan sebelum membuat BAST.', 'VALIDATION');
        }
        var draftPihakPertama = findBidang(draftSettings.PIHAK_PERTAMA_BIDANG);
        if (!draftPihakPertama || !draftPihakPertama.NamaKasi || !draftPihakPertama.NipKasi ||
            !draftPihakPertama.NrpKasi || !draftPihakPertama.PangkatKasi) {
          throw makeErr('Pilih bidang Pihak Pertama dengan identitas Kasi lengkap pada Pengaturan → Bidang.', 'VALIDATION');
        }
        var draftBastMap = payload.bast && typeof payload.bast === 'object' ? payload.bast : {};
        var generatedDrafts = [];
        var nextDraftMap = {};
        if (targetDraftBidang && db.bastDrafts[draftSuratId]) {
          Object.keys(db.bastDrafts[draftSuratId]).forEach(function (bid) {
            nextDraftMap[bid] = db.bastDrafts[draftSuratId][bid];
          });
        }
        draftBidangList.forEach(function (bid) {
          var field = findBidang(bid);
          if (!field || !field.NamaKasi || !field.NipKasi || !field.NrpKasi || !field.PangkatKasi) {
            throw makeErr('Lengkapi nama, NIP, NRP, dan pangkat Kepala Seksi bidang ' + bid + ' pada menu Pengaturan → Bidang sebelum membuat BAST.', 'VALIDATION');
          }
          var cfg = draftBastMap[bid] || {};
          var date = requireDateStr(cfg.tanggalBAST, 'Tanggal BAST bidang ' + bid);
          var fieldAssignments = draftAssignments.filter(function (a) { return a.bidang === bid; });
          var fingerprint = demoBastDraftFingerprint(draftSuratId, bid, date, fieldAssignments, field, draftPihakPertama);
          var previous = db.bastDrafts[draftSuratId] && db.bastDrafts[draftSuratId][bid];
          var doc = previous && previous.fingerprint === fingerprint ? previous : {
            id: 'demo-bast-draft-' + Date.now() + '-' + bid,
            url: demoDocDataUrl(draftGroup[0].Perihal || 'BAST', 'Bidang ' + bid + ' · ' + draftSuratId),
            nama: String(draftGroup[0].Perihal || 'BAST')
          };
          doc.fingerprint = fingerprint;
          nextDraftMap[bid] = doc;
          generatedDrafts.push({ bidang: bid, id: doc.id, url: doc.url, nama: doc.nama });
        });
        db.bastDrafts[draftSuratId] = nextDraftMap;
        demoAddLog(db, currentUser, 'BUAT_DRAF_BAST', draftBidangList.length + ' draf BAST dibuat untuk surat ' + draftSuratId, draftSuratId);
        persistDemo(db);
        return {
          ok: true,
          suratId: draftSuratId,
          drafts: generatedDrafts,
          message: generatedDrafts.length + ' draf BAST berhasil dibuat. Barang belum dikirim.'
        };
      }

      case 'sendBMNSurat': {
        needAuth(true);
        var sId = String(payload.suratId || '').trim();
        if (!sId) throw makeErr('ID surat masuk wajib dikirim.', 'VALIDATION');
        var allSurat = db.items.filter(function (it) { return suratKeyOf(normalizeItem(it)) === sId; });
        if (!allSurat.length) throw makeErr('Data surat masuk tidak ditemukan.', 'NOT_FOUND');
        var pending = allSurat.filter(function (it) { return it.Status !== 'Terkirim'; });
        if (!pending.length) throw makeErr('Semua BMN pada surat ini sudah dikirim ke bidang.', 'VALIDATION');
        var pendingMap = {};
        pending.forEach(function (it) { pendingMap[String(it.ID)] = it; });
        var inputs = (Array.isArray(payload.items) && payload.items.length)
          ? payload.items
          : pending.map(function (it) { return { id: it.ID, bidangTujuan: it.BidangTujuan }; });
        var seenSend = {}, assignedUnits = {}, assignedBidangs = {}, assigns = [];
        for (var si = 0; si < inputs.length; si++) {
          var inp = inputs[si] || {};
          var iid = String(inp.id || '').trim();
          if (!iid) throw makeErr('ID barang pada pengiriman tidak valid.', 'VALIDATION');
          var rowSend = pendingMap[iid];
          if (!rowSend) {
            if (allSurat.some(function (it) { return String(it.ID) === iid; })) throw makeErr('BMN ' + iid + ' sudah terkirim ke bidang.', 'VALIDATION');
            throw makeErr('BMN ' + iid + ' bukan bagian dari surat ini.', 'NOT_FOUND');
          }
          var bid = String(inp.bidangTujuan !== undefined ? inp.bidangTujuan : rowSend.BidangTujuan || '').trim().toUpperCase();
          var bObj = findBidang(bid);
          if (!bObj) throw makeErr('Bidang tujuan tidak valid.', 'VALIDATION');
          var originalUnits = Number(rowSend.JumlahBarang);
          var hasQuantity = inp.jumlah !== undefined && inp.jumlah !== null && String(inp.jumlah).trim() !== '';
          var jumlah = hasQuantity ? Number(inp.jumlah) : originalUnits;
          if (!isFinite(jumlah) || Math.floor(jumlah) !== jumlah || jumlah < 1 || jumlah > 1000000) {
            throw makeErr('Jumlah alokasi BMN ' + iid + ' harus angka bulat minimal 1.', 'VALIDATION');
          }
          var description = String(inp.keteranganBarang || '').trim();
          if (description.length > 1000) throw makeErr('Keterangan barang maksimal 1000 karakter.', 'VALIDATION');
          var normalizedBid = String(bObj.Kode).toUpperCase();
          if (seenSend[iid] && !hasQuantity) throw makeErr('Jumlah wajib disertakan jika BMN yang sama dialokasikan ke beberapa bidang.', 'VALIDATION');
          if (!assignedBidangs[iid]) assignedBidangs[iid] = {};
          if (assignedBidangs[iid][normalizedBid]) throw makeErr('Bidang ' + normalizedBid + ' tercantum lebih dari sekali untuk BMN ' + iid + '.', 'VALIDATION');
          var totalAssigned = (assignedUnits[iid] || 0) + jumlah;
          if (totalAssigned > originalUnits) throw makeErr('Total alokasi BMN ' + iid + ' melebihi jumlah tersedia (' + originalUnits + ' unit).', 'VALIDATION');
          seenSend[iid] = (seenSend[iid] || 0) + 1;
          assignedUnits[iid] = totalAssigned;
          assignedBidangs[iid][normalizedBid] = true;
          assigns.push({
            id: iid, bidang: normalizedBid, jumlah: jumlah, row: rowSend,
            keteranganBarang: description
          });
        }
        Object.keys(assignedUnits).forEach(function (iid) {
          var available = Number(pendingMap[iid].JumlahBarang);
          if (assignedUnits[iid] !== available) {
            throw makeErr('Total alokasi BMN ' + iid + ' harus tepat ' + available + ' unit.', 'VALIDATION');
          }
        });
        var splitIds = {}, reservedSplitIds = {};
        Object.keys(seenSend).forEach(function (iid) {
          if (seenSend[iid] > 1) splitIds[iid] = makeDemoSplitIds(iid, seenSend[iid] - 1, db.items, reservedSplitIds);
        });
        var bidangList = [];
        assigns.forEach(function (a) { if (bidangList.indexOf(a.bidang) === -1) bidangList.push(a.bidang); });
        var demoSettings = db.settings || {};
        if (!demoSettings.KAJARI_NAMA || !demoSettings.KAJARI_NIP || !demoSettings.KAJARI_PANGKAT) {
          throw makeErr('Lengkapi nama, NIP, dan pangkat Kepala Kejaksaan Negeri pada Pengaturan sebelum membuat BAST.', 'VALIDATION');
        }
        var demoPihakPertama = findBidang(demoSettings.PIHAK_PERTAMA_BIDANG);
        if (!demoPihakPertama || !demoPihakPertama.NamaKasi || !demoPihakPertama.NipKasi ||
            !demoPihakPertama.NrpKasi || !demoPihakPertama.PangkatKasi) {
          throw makeErr('Pilih bidang Pihak Pertama dengan identitas Kasi lengkap pada Pengaturan → Bidang.', 'VALIDATION');
        }
        bidangList.forEach(function (bid) {
          var bidangData = findBidang(bid);
          if (!bidangData || !bidangData.NamaKasi || !bidangData.NipKasi || !bidangData.NrpKasi || !bidangData.PangkatKasi) {
            throw makeErr('Lengkapi nama, NIP, NRP, dan pangkat Kepala Seksi bidang ' + bid + ' pada menu Pengaturan → Bidang sebelum mengirim BMN.', 'VALIDATION');
          }
        });
        var bastMapDemo = (payload.bast && typeof payload.bast === 'object' && !Array.isArray(payload.bast)) ? payload.bast : {};
        var configs = {};
        bidangList.forEach(function (bid) {
          var cfgD = bastMapDemo[bid] || {};
          var tglD = requireDateStr(cfgD.tanggalBAST, 'Tanggal BAST bidang ' + bid);
          var fieldAssignments = assigns.filter(function (a) { return a.bidang === bid; });
          var fingerprint = demoBastDraftFingerprint(sId, bid, tglD, fieldAssignments, findBidang(bid), demoPihakPertama);
          var savedDraft = db.bastDrafts[sId] && db.bastDrafts[sId][bid];
          configs[bid] = {
            tanggalBAST: tglD,
            nomorBAST: String(cfgD.nomorBAST || '').trim().slice(0, 120),
            penerimaBidang: String(cfgD.penerimaBidang || '').trim().slice(0, 120),
            catatanSerahTerima: String(cfgD.catatanSerahTerima || '').trim().slice(0, 1000),
            suratF: cfgD.suratBAST ? demoFile(cfgD.suratBAST, 'bast', 1) : null,
            fotoF: cfgD.fotoSerahTerima ? demoFile(cfgD.fotoSerahTerima, 'serah', 1) : null,
            docF: savedDraft && savedDraft.fingerprint === fingerprint ? savedDraft : {
              id: 'demo-bast-draft-' + Date.now() + '-' + bid,
              url: demoDocDataUrl(String(fieldAssignments[0].row.Perihal || 'BAST'), 'Bidang ' + bid + ' · ' + sId),
              nama: String(fieldAssignments[0].row.Perihal || 'BAST')
            }
          };
        });
        var nowSend2 = new Date().toISOString();
        var countByBidang = {}, unitCountByBidang = {}, sourceSnapshots = {}, sourceAssignmentCount = {};
        assigns.forEach(function (a) {
          if (!sourceSnapshots[a.id]) sourceSnapshots[a.id] = JSON.parse(JSON.stringify(a.row));
        });
        assigns.forEach(function (a) {
          var cfg = configs[a.bidang];
          var assignmentIndex = sourceAssignmentCount[a.id] || 0;
          sourceAssignmentCount[a.id] = assignmentIndex + 1;
          var row = a.row;
          if (assignmentIndex > 0) {
            row = JSON.parse(JSON.stringify(sourceSnapshots[a.id]));
            row.ID = splitIds[a.id].shift();
            db.items.push(row);
          }
          row.JumlahBarang = String(a.jumlah);
          row.BidangTujuan = a.bidang;
          row.TanggalBAST = cfg.tanggalBAST;
          row.NomorBAST = cfg.nomorBAST;
          row.PenerimaBidang = cfg.penerimaBidang;
          row.CatatanSerahTerima = cfg.catatanSerahTerima;
          row.KeteranganBAST = a.keteranganBarang;
          if (cfg.suratF) { row.SuratBASTUrl = cfg.suratF.url; row.SuratBASTId = cfg.suratF.id; row.SuratBASTNama = cfg.suratF.nama; }
          row.SuratBASTDraftUrl = cfg.docF.url;
          row.SuratBASTDraftId = cfg.docF.id;
          row.SuratBASTDraftNama = cfg.docF.nama;
          if (cfg.fotoF) { row.FotoSerahTerimaUrl = cfg.fotoF.url; row.FotoSerahTerimaId = cfg.fotoF.id; row.FotoSerahTerimaNama = cfg.fotoF.nama; }
          row.Status = 'Terkirim';
          row.SentBy = currentUser.Username;
          row.SentAt = nowSend2;
          row.UpdatedAt = nowSend2;
          a.resultRow = row;
          countByBidang[a.bidang] = (countByBidang[a.bidang] || 0) + 1;
          unitCountByBidang[a.bidang] = (unitCountByBidang[a.bidang] || 0) + a.jumlah;
        });
        bidangList.forEach(function (bid) {
          var cfg = configs[bid];
          demoAddLog(db, currentUser, 'KIRIM_BMN', countByBidang[bid] + ' alokasi barang (' + unitCountByBidang[bid] + ' unit) pada surat ' + sId + ' dikirim ke bidang ' + bid + (cfg.nomorBAST ? ' · BAST ' + cfg.nomorBAST : ''), sId);
        });
        delete db.bastDrafts[sId];
        persistDemo(db);
        var totalUnits = assigns.reduce(function (total, a) { return total + a.jumlah; }, 0);
        return {
          ok: true,
          items: assigns.map(function (a) { return normalizeItem(a.resultRow); }),
          suratId: sId,
          count: assigns.length,
          bastCount: bidangList.length,
          unitCount: totalUnits,
          message: assigns.length + ' alokasi barang (' + totalUnits + ' unit) berhasil dikirim dengan ' + bidangList.length + ' BAST.'
        };
      }

      case 'addFotoBMN': {
        needAuth(true);
        var photoSuratId = String(payload.suratId || '').trim();
        var photoGroup = db.items.filter(function (item) { return suratKeyOf(normalizeItem(item)) === photoSuratId; });
        if (!photoGroup.length) throw makeErr('Data surat masuk tidak ditemukan.', 'NOT_FOUND');
        var photoPerihal = String(photoGroup[0].Perihal || '').trim();
        if (!photoPerihal) throw makeErr('Perihal wajib diisi sebelum menyimpan foto BMN.', 'VALIDATION');
        var newPhotoInputs = Array.isArray(payload.files) ? payload.files : [];
        if (!newPhotoInputs.length || newPhotoInputs.length > 10) throw makeErr('Pilih 1–10 foto BMN.', 'VALIDATION');
        var photoNow = new Date().toISOString();
        var newPhotos = newPhotoInputs.map(function (file, photoIndex) {
          var savedPhoto = demoFile(file, 'foto', photoIndex + 1);
          return {
            ID: savedPhoto.id, SuratId: photoSuratId, Perihal: photoPerihal,
            FileId: savedPhoto.id, Url: savedPhoto.url, Nama: savedPhoto.nama,
            CreatedAt: photoNow, CreatedBy: currentUser.Username
          };
        });
        db.fotoBMNFiles = (db.fotoBMNFiles || []).concat(newPhotos);
        demoAddLog(db, currentUser, 'TAMBAH_FOTO_BMN', newPhotos.length + ' foto BMN ditambahkan untuk surat ' + photoSuratId, photoSuratId);
        persistDemo(db);
        return { ok: true, files: db.fotoBMNFiles.filter(function (photo) { return photo.SuratId === photoSuratId; }) };
      }

      case 'generateSuratBalasan': {
        needAuth(true);
        var replySuratId = String(payload.suratId || '').trim();
        var replyRows = db.items.filter(function (item) { return suratKeyOf(normalizeItem(item)) === replySuratId; });
        if (!replyRows.length) throw makeErr('Data surat masuk tidak ditemukan.', 'NOT_FOUND');
        var replyNumber = String(payload.nomorSuratBalasan || '').trim();
        var replyDate = requireDateStr(payload.tanggalSuratBalasan, 'Tanggal Surat Balasan');
        var replySender = String(payload.pengirimSurat || '').trim().slice(0, 200);
        if (!replyNumber) throw makeErr('Nomor Surat Balasan resmi wajib diisi.', 'VALIDATION');
        if (!replySender) throw makeErr('Satker pengirim wajib diperiksa dan diisi.', 'VALIDATION');
        var replySettings = db.settings || {};
        if (!replySettings.KAJARI_NAMA || !replySettings.KAJARI_NIP || !replySettings.KAJARI_PANGKAT) {
          throw makeErr('Lengkapi nama, NIP, dan pangkat Kepala Kejaksaan Negeri pada Pengaturan sebelum membuat Surat Balasan.', 'VALIDATION');
        }
        if (!replyRows[0].Perihal || !replyRows[0].NomorSuratMasuk || !replyRows[0].TanggalSurat) {
          throw makeErr('Perihal, nomor, dan tanggal Surat Masuk wajib dilengkapi.', 'VALIDATION');
        }
        var replyFile = {
          id: 'demo-reply-' + Date.now(),
          url: demoDocDataUrl('Surat Balasan', replyNumber + ' · ' + replyRows[0].Perihal),
          nama: 'Surat_Balasan_' + replySuratId + '.svg'
        };
        replyRows.forEach(function (item) {
          item.PengirimSurat = replySender;
          item.SuratBalasanNomor = replyNumber;
          item.SuratBalasanTanggal = replyDate;
          item.SuratBalasanUrl = replyFile.url;
          item.SuratBalasanId = replyFile.id;
          item.SuratBalasanNama = replyFile.nama;
          item.SuratBalasanTtdUrl = '';
          item.SuratBalasanTtdId = '';
          item.SuratBalasanTtdNama = '';
          item.UpdatedAt = new Date().toISOString();
        });
        demoAddLog(db, currentUser, 'BUAT_SURAT_BALASAN', 'Surat Balasan ' + replyNumber + ' dibuat untuk surat ' + replySuratId, replySuratId);
        persistDemo(db);
        return { ok: true, document: replyFile };
      }

      case 'uploadSignedDocument': {
        needAuth(true);
        var signedSuratId = String(payload.suratId || '').trim();
        var signedKind = String(payload.kind || '').trim();
        var signedItems = db.items.filter(function (item) {
          return suratKeyOf(normalizeItem(item)) === signedSuratId &&
            (signedKind !== 'SuratBAST' || (item.Status === 'Terkirim' &&
              String(item.BidangTujuan || '').toUpperCase() === String(payload.bidang || '').toUpperCase() &&
              (!payload.documentId || item.SuratBASTDraftId === payload.documentId || item.SuratBASTId === payload.documentId)));
        });
        if (!signedItems.length) throw makeErr('Dokumen surat/BAST tidak ditemukan.', 'NOT_FOUND');
        if (signedKind !== 'SuratBalasan' && signedKind !== 'SuratBAST') throw makeErr('Jenis dokumen tidak valid.', 'VALIDATION');
        if (signedKind === 'SuratBalasan' && !signedItems[0].SuratBalasanId && !signedItems[0].SuratBalasanTtdId) throw makeErr('Buat Surat Balasan terlebih dahulu.', 'VALIDATION');
        if (signedKind === 'SuratBAST' && !signedItems[0].SuratBASTDraftId && !signedItems[0].SuratBASTId) throw makeErr('BAST belum dibuat.', 'VALIDATION');
        var signedFile = demoFile(payload.file, 'signed-' + signedKind, 1);
        if (!signedFile) throw makeErr('Pilih file dokumen bertanda tangan.', 'VALIDATION');
        var signedFields = signedKind === 'SuratBalasan'
          ? ['SuratBalasanTtdUrl', 'SuratBalasanTtdId', 'SuratBalasanTtdNama']
          : ['SuratBASTUrl', 'SuratBASTId', 'SuratBASTNama'];
        signedItems.forEach(function (item) {
          item[signedFields[0]] = signedFile.url;
          item[signedFields[1]] = signedFile.id;
          item[signedFields[2]] = signedFile.nama;
          if (signedKind === 'SuratBalasan') {
            item.SuratBalasanUrl = '';
            item.SuratBalasanId = '';
            item.SuratBalasanNama = '';
          } else {
            item.SuratBASTDraftUrl = '';
            item.SuratBASTDraftId = '';
            item.SuratBASTDraftNama = '';
          }
        });
        if (signedKind === 'SuratBAST' && db.bastDrafts[signedSuratId]) {
          delete db.bastDrafts[signedSuratId][String(payload.bidang || '').toUpperCase()];
          if (!Object.keys(db.bastDrafts[signedSuratId]).length) delete db.bastDrafts[signedSuratId];
        }
        demoAddLog(db, currentUser, 'UNGGAH_DOKUMEN_TTD', 'Dokumen ' + signedKind + ' bertanda tangan diunggah untuk surat ' + signedSuratId, signedSuratId);
        persistDemo(db);
        return { ok: true, file: signedFile };
      }

      case 'deleteBMN': {
        needAuth(true);
        var delId = String(payload.id || '');
        var deletedItem = db.items.filter(function (it) { return String(it.ID) === delId; })[0];
        var before = db.items.length;
        db.items = db.items.filter(function (it) { return String(it.ID) !== delId; });
        if (db.items.length === before) throw makeErr('Data BMN tidak ditemukan.', 'NOT_FOUND');
        if (deletedItem && !db.items.some(function (it) { return suratKeyOf(normalizeItem(it)) === suratKeyOf(normalizeItem(deletedItem)); })) {
          var removedPhotoSurat = suratKeyOf(normalizeItem(deletedItem));
          db.fotoBMNFiles = (db.fotoBMNFiles || []).filter(function (photo) { return photo.SuratId !== removedPhotoSurat; });
        }
        demoAddLog(db, currentUser, 'HAPUS_BMN', 'Data BMN ' + delId + ' dihapus', delId);
        persistDemo(db);
        return { ok: true };
      }

      case 'deleteBMNSurat': {
        needAuth(true);
        var delSurat = String(payload.suratId || '').trim();
        if (!delSurat) throw makeErr('ID surat masuk wajib diisi.', 'VALIDATION');
        var victims = db.items.filter(function (it) { return suratKeyOf(normalizeItem(it)) === delSurat; });
        if (!victims.length) throw makeErr('Data surat masuk tidak ditemukan.', 'NOT_FOUND');
        var victimFiles = [];
        victims.forEach(function (it) {
          ['SuratMasukId', 'FotoBMNId', 'SuratBASTId', 'FotoSerahTerimaId', 'SuratBalasanId', 'SuratBalasanTtdId', 'SuratBASTDraftId'].forEach(function (k) {
            var fid = String(it[k] || '').trim();
            if (fid && victimFiles.indexOf(fid) === -1) victimFiles.push(fid);
          });
        });
        (db.fotoBMNFiles || []).forEach(function (photo) {
          if (photo.SuratId === delSurat && photo.FileId && victimFiles.indexOf(photo.FileId) === -1) victimFiles.push(photo.FileId);
        });
        db.items = db.items.filter(function (it) { return suratKeyOf(normalizeItem(it)) !== delSurat; });
        db.fotoBMNFiles = (db.fotoBMNFiles || []).filter(function (photo) { return photo.SuratId !== delSurat; });
        demoAddLog(db, currentUser, 'HAPUS_SURAT', 'Surat masuk ' + delSurat + ' dihapus permanen: ' + victims.length + ' barang dan ' + victimFiles.length + ' file terkait.', delSurat);
        persistDemo(db);
        return {
          ok: true,
          suratId: delSurat,
          deletedItems: victims.length,
          deletedFiles: victimFiles.length,
          message: 'Surat masuk dihapus permanen: ' + victims.length + ' barang dan ' + victimFiles.length + ' file.'
        };
      }

      case 'listUsers': {
        needAuth(true);
        return { ok: true, users: db.users.map(demoPublicUser) };
      }

      case 'createUser': {
        needAuth(true);
        var newUname = normalizeUsername(payload.username);
        if (!/^[a-z0-9._-]{3,30}$/.test(newUname)) throw makeErr('Username 3–30 karakter, hanya huruf kecil, angka, titik, garis bawah, atau tanda hubung.', 'VALIDATION');
        if (db.users.some(function (u) { return normalizeUsername(u.Username) === newUname; })) throw makeErr('Username sudah digunakan.', 'VALIDATION');
        var pw = String(payload.password || '');
        if (pw.length < 8) throw makeErr('Password minimal 8 karakter.', 'VALIDATION');
        var role = String(payload.role || 'user');
        if (role !== 'admin' && role !== 'user') throw makeErr('Role tidak valid.', 'VALIDATION');
        var newUser = {
          Username: newUname,
          Password: pw,
          Role: role,
          NamaLengkap: String(payload.namaLengkap || '').trim().slice(0, 80),
          Aktif: payload.aktif === false ? false : true,
          CreatedAt: new Date().toISOString(),
          LastLogin: ''
        };
        db.users.push(newUser);
        demoAddLog(db, currentUser, 'TAMBAH_AKUN', 'Akun ' + newUname + ' (' + role + ') dibuat', newUname);
        persistDemo(db);
        return { ok: true, user: demoPublicUser(newUser) };
      }

      case 'updateUser': {
        needAuth(true);
        var editUname = normalizeUsername(payload.username);
        var uEdit = db.users.filter(function (u) { return normalizeUsername(u.Username) === editUname; })[0];
        if (!uEdit) throw makeErr('Akun tidak ditemukan.', 'NOT_FOUND');
        var newRole = payload.role !== undefined ? String(payload.role) : uEdit.Role;
        if (newRole !== 'admin' && newRole !== 'user') throw makeErr('Role tidak valid.', 'VALIDATION');
        var newAktif = payload.aktif !== undefined ? (payload.aktif === true || payload.aktif === 'true') : isTrue(uEdit.Aktif);
        if (normalizeUsername(currentUser.Username) === normalizeUsername(uEdit.Username)) {
          if (!newAktif) throw makeErr('Anda tidak dapat menonaktifkan akun sendiri.', 'VALIDATION');
          if (newRole !== 'admin') throw makeErr('Anda tidak dapat menurunkan role akun sendiri.', 'VALIDATION');
        }
        var isCurrentlyActiveAdmin = uEdit.Role === 'admin' && isTrue(uEdit.Aktif);
        var staysActiveAdmin = newRole === 'admin' && newAktif;
        if (isCurrentlyActiveAdmin && !staysActiveAdmin && activeAdmins().length <= 1) {
          throw makeErr('Minimal harus ada satu Admin aktif.', 'VALIDATION');
        }
        uEdit.Role = newRole;
        uEdit.Aktif = newAktif;
        if (payload.namaLengkap !== undefined) uEdit.NamaLengkap = String(payload.namaLengkap || '').trim().slice(0, 80);
        if (payload.newPassword) {
          var newPw = String(payload.newPassword);
          if (newPw.length < 8) throw makeErr('Password baru minimal 8 karakter.', 'VALIDATION');
          uEdit.Password = newPw;
        }
        demoAddLog(db, currentUser, 'EDIT_AKUN', 'Akun ' + uEdit.Username + ' diperbarui', uEdit.Username);
        persistDemo(db);
        return { ok: true, user: demoPublicUser(uEdit) };
      }

      case 'deleteUser': {
        needAuth(true);
        var delUname = normalizeUsername(payload.username);
        var uDel = db.users.filter(function (u) { return normalizeUsername(u.Username) === delUname; })[0];
        if (!uDel) throw makeErr('Akun tidak ditemukan.', 'NOT_FOUND');
        if (normalizeUsername(uDel.Username) === normalizeUsername(currentUser.Username)) throw makeErr('Anda tidak dapat menghapus akun sendiri.', 'VALIDATION');
        if (uDel.Role === 'admin' && isTrue(uDel.Aktif) && activeAdmins().length <= 1) throw makeErr('Minimal harus ada satu Admin aktif.', 'VALIDATION');
        db.users = db.users.filter(function (u) { return normalizeUsername(u.Username) !== delUname; });
        demoAddLog(db, currentUser, 'HAPUS_AKUN', 'Akun ' + delUname + ' dihapus', delUname);
        persistDemo(db);
        return { ok: true };
      }

      case 'listLogs': {
        needAuth(true);
        var logs = db.logs.slice().reverse().slice(0, 200).map(function (l) {
          return { timestamp: l.Timestamp, username: l.Username, role: l.Role, aksi: l.Aksi, detail: l.Detail, refId: l.RefID };
        });
        return { ok: true, logs: logs };
      }

      case 'saveSettings': {
        needAuth(true);
        var incoming = payload.settings || {};
        db.settings = db.settings || {};
        if (incoming.FILE_SHARING_MODE !== undefined) {
          var mode = String(incoming.FILE_SHARING_MODE);
          if (mode !== 'ANYONE_WITH_LINK' && mode !== 'PRIVATE') throw makeErr('Mode berbagi file tidak valid.', 'VALIDATION');
          db.settings.FILE_SHARING_MODE = mode;
        }
        if (incoming.NAMA_INSTANSI !== undefined) {
          var instansi = String(incoming.NAMA_INSTANSI).replace(/\s+/g, ' ').trim();
          if (!instansi) throw makeErr('Nama instansi wajib diisi.', 'VALIDATION');
          if (instansi.length > 100) throw makeErr('Nama instansi maksimal 100 karakter.', 'VALIDATION');
          db.settings.NAMA_INSTANSI = instansi;
        }
        ['KAJARI_NAMA', 'KAJARI_NIP', 'KAJARI_PANGKAT'].forEach(function (key) {
          if (incoming[key] !== undefined) db.settings[key] = String(incoming[key] || '').trim().slice(0, 120);
        });
        if (incoming.PIHAK_PERTAMA_BIDANG !== undefined) {
          var firstPartyCode = String(incoming.PIHAK_PERTAMA_BIDANG || '').trim().toUpperCase();
          var firstPartyField = db.bidang.filter(function (b) {
            return String(b.Kode || '').trim().toUpperCase() === firstPartyCode;
          })[0];
          if (!firstPartyField || !firstPartyField.NamaKasi || !firstPartyField.NipKasi ||
              !firstPartyField.NrpKasi || !firstPartyField.PangkatKasi) {
            throw makeErr('Pilih bidang Pihak Pertama dengan nama, NIP, NRP, dan pangkat Kasi lengkap pada Pengaturan → Bidang.', 'VALIDATION');
          }
          db.settings.PIHAK_PERTAMA_BIDANG = firstPartyField.Kode;
        }
        if (incoming.INSTANSI_PENGIRIM_LIST !== undefined) {
          var senderList = incoming.INSTANSI_PENGIRIM_LIST;
          if (typeof senderList === 'string') {
            try { senderList = JSON.parse(senderList); } catch (e) {
              throw makeErr('Daftar instansi pengirim tidak valid.', 'VALIDATION');
            }
          }
          db.settings.INSTANSI_PENGIRIM_LIST = JSON.stringify(normalizeSenderInstitutionList(senderList));
        }
        demoAddLog(db, currentUser, 'SIMPAN_PENGATURAN', 'Pengaturan aplikasi diperbarui', '-');
        persistDemo(db);
        return { ok: true, instansi: cleanInstansi(db.settings.NAMA_INSTANSI), settings: db.settings || {} };
      }

      case 'saveBidang': {
        needAuth(true);
        var kode = String(payload.kode || '').trim().toUpperCase();
        if (!/^[A-Z0-9]{2,10}$/.test(kode)) throw makeErr('Kode bidang 2–10 karakter (huruf besar/angka).', 'VALIDATION');
        var namaBidang = String(payload.namaBidang || '').trim();
        if (!namaBidang) throw makeErr('Nama bidang wajib diisi.', 'VALIDATION');
        var aktifBidang = payload.aktif === true || payload.aktif === 'true';
        var namaKasi = String(payload.namaKasi || '').trim().slice(0, 120);
        var nipKasi = String(payload.nipKasi || '').trim().slice(0, 40);
        var nrpKasi = payload.nrpKasi === undefined ? null : String(payload.nrpKasi || '').trim().slice(0, 40);
        var pangkatKasi = String(payload.pangkatKasi || '').trim().slice(0, 80);
        var existing = findBidang(kode);
        if (existing) {
          existing.NamaBidang = namaBidang;
          existing.Aktif = aktifBidang;
          existing.NamaKasi = namaKasi;
          existing.NipKasi = nipKasi;
          existing.NrpKasi = nrpKasi === null ? String(existing.NrpKasi || '') : nrpKasi;
          existing.PangkatKasi = pangkatKasi;
        } else {
          db.bidang.push({
            Kode: kode, NamaBidang: namaBidang, Aktif: aktifBidang,
            NamaKasi: namaKasi, NipKasi: nipKasi, NrpKasi: nrpKasi || '', PangkatKasi: pangkatKasi
          });
        }
        demoAddLog(db, currentUser, 'SIMPAN_BIDANG', 'Bidang ' + kode + ' — ' + namaBidang + (aktifBidang ? ' (aktif)' : ' (nonaktif)'), kode);
        persistDemo(db);
        return { ok: true, bidang: db.bidang };
      }

      default:
        throw makeErr('Aksi demo tidak dikenal: ' + action, 'BAD_REQUEST');
    }
  }

  function Utilities_demoCode(len) {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var out = '';
    for (var i = 0; i < len; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
    return out;
  }

  function kirimKeteranganBarang(allocation) {
    var cfg = ensureKirimBastState(allocation.bidang);
    var descriptions = cfg && cfg.keteranganBarang ? cfg.keteranganBarang : {};
    var id = String(allocation.id || '');
    if (Object.prototype.hasOwnProperty.call(descriptions, id)) return String(descriptions[id] || '').trim();
    return String(allocation.item && allocation.item.KeteranganBAST || '').trim();
  }

  // ------------------------------------------------------------
  // Live API — Google Apps Script + Google Sheets
  // ------------------------------------------------------------
  async function apiCall(action, payload) {
    var url = getApiUrl();
    if (!url) throw makeErr('Server belum terhubung. Atur URL Web App Apps Script terlebih dahulu.', 'NO_SERVER');
    var body = Object.assign({ action: action }, payload || {});
    if (state.token && !body.token) body.token = state.token;
    var res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(body),
        redirect: 'follow'
      });
    } catch (err) {
      throw makeErr('Tidak dapat terhubung ke server. Periksa koneksi internet Anda.', 'NETWORK');
    }
    var text = '';
    try { text = await res.text(); } catch (e) { text = ''; }
    var data;
    try { data = JSON.parse(text); }
    catch (e) { throw makeErr('Respons server tidak valid. Pastikan URL Web App benar dan akses diset "Anyone".', 'BAD_RESPONSE'); }
    if (!data || !data.ok) throw makeErr((data && data.error) ? data.error : 'Permintaan gagal diproses.', (data && data.code) ? data.code : 'ERROR');
    touchSession();
    return data;
  }

  async function api(action, payload) {
    if (state.demo) return demoApi(action, payload);
    return apiCall(action, payload);
  }

  async function pingServer(url) {
    var res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'ping' }),
      redirect: 'follow'
    });
    var text = await res.text();
    var data;
    try { data = JSON.parse(text); } catch (e) { throw makeErr('Respons server tidak valid.', 'BAD_RESPONSE'); }
    if (!data || !data.ok) throw makeErr((data && data.error) ? data.error : 'Server tidak merespons dengan benar.', 'ERROR');
    return data;
  }

  function handleApiError(err, errEl) {
    var msg = (err && err.message) ? err.message : 'Terjadi kesalahan.';
    if (err && err.code === 'AUTH') {
      toast('Sesi Anda berakhir. Silakan login kembali.', 'warning');
      handleSessionExpired();
      return;
    }
    if (errEl) {
      errEl.textContent = msg;
      errEl.classList.remove('hidden');
      try { errEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { /* abaikan */ }
    }
    toast(msg, 'error');
  }

  function handleSessionExpired() {
    clearSessionState();
    closeAllModals();
    showLoginView();
  }

  // ------------------------------------------------------------
  // Login / Logout / Sesi
  // ------------------------------------------------------------
  function updateLoginConnectionUI() {
    var hint = $('#loginServerHint');
    var btn = $('#btnLoginConn');
    if (!hint || !btn) return;
    var url = getApiUrl();
    var saved = getSavedApiUrl();
    if (isDemoHost() && !saved) {
      hint.textContent = 'Mode Demo Terisolasi (GitHub Pages · Simulasi Lokal)';
      btn.classList.add('hidden');
      return;
    }
    if (url) {
      hint.textContent = 'Terhubung ke server: ' + hostOf(url);
      // Sembunyikan tombol bila URL berasal dari config.js (permanen).
      // Bila URL disimpan di perangkat ini, izinkan diubah dari halaman login.
      var editable = !!saved && saved !== getConfigApiUrl();
      btn.classList.toggle('hidden', !editable);
      btn.textContent = 'Ubah Koneksi';
    } else {
      hint.textContent = 'Server belum terhubung — atur URL atau coba Mode Demo.';
      btn.classList.remove('hidden');
      btn.textContent = 'Koneksi Server';
    }
  }

  function showLoginView() {
    hideEl('#appShell');
    showEl('#loginView');
    var pw = $('#loginPassword');
    if (pw) pw.value = '';
    updateLoginConnectionUI();
    refreshIcons();
  }

  function updateHeaderUser() {
    if (!state.user) return;
    var badge = $('#userBadge');
    if (badge) badge.textContent = (state.user.namaLengkap || state.user.username) + ' · ' + roleLabel(state.user.role);
    var welcome = $('#welcomeName');
    if (welcome) welcome.textContent = state.user.namaLengkap || state.user.username;
  }

  function setLoginBusy(busy) {
    var btn = $('#loginSubmitBtn');
    if (!btn) return;
    btn.disabled = !!busy;
    btn.innerHTML = busy
      ? '<span class="spinner"></span><span>Memproses...</span>'
      : icon('log-in', 'w-5 h-5') + '<span>Masuk</span>';
    if (!busy) refreshIcons();
  }

  async function handleLoginSubmit(ev) {
    if (ev) ev.preventDefault();
    var errBox = $('#loginError');
    errBox.classList.add('hidden');
    errBox.textContent = '';
    var username = $('#loginUsername').value.trim();
    var password = $('#loginPassword').value;
    if (!username || !password) {
      errBox.textContent = 'Username dan password wajib diisi.';
      errBox.classList.remove('hidden');
      return;
    }
    var url = getApiUrl();
    var useDemoLogin = !!state.demo || (isDemoHost() && !url);
    if (!useDemoLogin && !url) {
      if (normalizeUsername(username) === 'admin.demo' || normalizeUsername(username) === 'user.demo') {
        useDemoLogin = true;
      } else {
        errBox.innerHTML = 'Server belum terhubung. Klik <b>Koneksi Server</b> untuk mengisi URL Web App Apps Script, atau gunakan <b>Mode Demo</b>.';
        errBox.classList.remove('hidden');
        return;
      }
    }
    setLoginBusy(true);
    try {
      state.demo = useDemoLogin;
      state.token = '';
      var res = useDemoLogin
        ? await demoApi('login', { username: username, password: password })
        : await apiCall('login', { username: username, password: password });
      state.token = res.token;
      state.user = res.user;
      var sessionPersisted = saveSession();
      await loadData();
      enterApp();
      toast(useDemoLogin
        ? 'Mode Demo (' + roleLabel(state.user.role) + ') aktif. Data tersimpan lokal di perangkat ini.'
        : 'Selamat datang, ' + (state.user.namaLengkap || state.user.username) + '!', useDemoLogin ? 'info' : 'success');
      if (!useDemoLogin && !sessionPersisted) {
        toast('Browser tidak dapat menyimpan sesi 24 jam secara permanen. Sesi ini mungkin berakhir saat tab ditutup; periksa penyimpanan situs browser.', 'warning');
      }
    } catch (err) {
      if (err && (err.code === 'LOGIN' || err.code === 'LOCKED' || err.code === 'VALIDATION')) {
        errBox.textContent = err.message;
        errBox.classList.remove('hidden');
      } else {
        errBox.textContent = (err && err.message) ? err.message : 'Login gagal.';
        errBox.classList.remove('hidden');
        toast(errBox.textContent, 'error');
      }
      state.token = '';
      state.user = null;
    } finally {
      setLoginBusy(false);
    }
  }

  async function loginDemo(role) {
    var errBox = $('#loginError');
    errBox.classList.add('hidden');
    setLoginBusy(true);
    try {
      state.demo = true;
      state.token = '';
      var res = await demoApi('demoLogin', { role: role });
      state.token = res.token;
      state.user = res.user;
      saveSession();
      await loadData();
      enterApp();
      toast('Mode Demo (' + roleLabel(role) + ') aktif. Data tersimpan di perangkat ini.', 'info');
    } catch (err) {
      handleApiError(err, errBox);
    } finally {
      setLoginBusy(false);
    }
  }

  async function loadData() {
    var res = await api('getAll', {});
    state.items = (res.items || []).map(normalizeItem);
    state.bidang = (res.bidang || []).map(function (b) {
      return {
        Kode: String(b.Kode || ''),
        NamaBidang: String(b.NamaBidang || ''),
        Aktif: isTrue(b.Aktif),
        NamaKasi: String(b.NamaKasi || ''),
        NipKasi: String(b.NipKasi || ''),
        NrpKasi: String(b.NrpKasi || ''),
        PangkatKasi: String(b.PangkatKasi || '')
      };
    });
    state.fotoBMNFiles = Array.isArray(res.fotoBMNFiles) ? res.fotoBMNFiles : [];
    state.settings = res.settings || {};
    if (res.instansi || (res.settings && res.settings.NAMA_INSTANSI)) {
      var inst = cleanInstansi(res.instansi || res.settings.NAMA_INSTANSI);
      saveStoredInstansi(inst);
      applyBranding(inst);
    } else {
      applyBranding(state.instansi || getStoredInstansi());
    }
    if (res.user) state.user = res.user;
    updateHeaderUser();
  }

  async function refreshBranding() {
    var url = getApiUrl();
    if (isDemoHost() && !saved) {
      hint.textContent = 'Mode Demo Terisolasi (GitHub Pages · Simulasi Lokal)';
      btn.classList.add('hidden');
      return;
    }
    if (url) {
      try {
        var res = await pingServer(url);
        if (res && res.instansi) {
          saveStoredInstansi(res.instansi);
          applyBranding(res.instansi);
        }
      } catch (e) { /* server belum terhubung: pakai nama instansi tersimpan */ }
      return;
    }
    var demoInst = readDemoInstansi();
    if (demoInst) applyBranding(demoInst);
  }

  function enterApp() {
    var loginError = $('#loginError');
    if (loginError) {
      loginError.textContent = '';
      loginError.classList.add('hidden');
    }
    var retryButton = $('#btnRetrySession');
    if (retryButton) retryButton.classList.add('hidden');
    hideEl('#loginView');
    showEl('#appShell');
    updateHeaderUser();
    applyRoleUI();
    state.bmnFilter = state.bmnFilter || 'all';
    renderAll();
    switchView('beranda');
    refreshIcons();
  }

  async function tryRestoreSession() {
    var raw = readStoredSessionRaw();
    if (!raw) return false;
    var s;
    try {
      s = JSON.parse(raw);
    } catch (err) {
      clearSessionState();
      return false;
    }
    if (!s || !s.token) {
      clearSessionState();
      return false;
    }
    if (!s.demo && s.expiresAt && Number(s.expiresAt) <= Date.now()) {
      clearSessionState();
      return false;
    }
    state.demo = !!s.demo;
    state.token = s.token;
    state.user = s.user || null;
    if (state.user) enterApp();
    try {
      if (!state.demo && !getApiUrl()) throw makeErr('Server belum terhubung.', 'NO_SERVER');
      var me = await api('me', {});
      if (me && me.user) state.user = me.user;
      var sessionPersisted = saveSession();
      await loadData();
      if ($('#appShell') && $('#appShell').classList.contains('hidden')) {
        enterApp();
      } else {
        applyRoleUI();
        renderAll();
        refreshIcons();
      }
      if (!state.demo && !sessionPersisted) {
        toast('Browser tidak dapat menyimpan sesi 24 jam secara permanen. Sesi ini mungkin berakhir saat tab ditutup; periksa penyimpanan situs browser.', 'warning');
      }
      return true;
    } catch (err) {
      if (err && err.code === 'AUTH') {
        clearSessionState();
        closeAllModals();
        setSessionRestoreNotice('Sesi Anda sudah berakhir. Silakan masuk kembali.', false);
        return false;
      }
      closeAllModals();
      setSessionRestoreNotice(
        err && (err.code === 'NETWORK' || err.code === 'NO_SERVER')
          ? 'Tidak dapat terhubung ke server untuk memeriksa sesi. Sesi Anda tetap tersimpan; coba pulihkan lagi saat koneksi tersedia.'
          : 'Sesi Anda tetap tersimpan, tetapi data belum dapat dimuat. Coba pulihkan sesi lagi.',
        true
      );
      return false;
    }
  }

  function setSessionRestoreNotice(message, canRetry) {
    var error = $('#loginError');
    if (error) {
      error.textContent = message;
      error.classList.remove('hidden');
    }
    var retryButton = $('#btnRetrySession');
    if (retryButton) retryButton.classList.toggle('hidden', !canRetry);
  }

  async function logout() {
    var wasDemo = state.demo;
    try { if (state.token) await api('logout', {}); } catch (e) { /* abaikan */ }
    clearSessionState();
    closeAllModals();
    showLoginView();
    toast(wasDemo ? 'Keluar dari Mode Demo. Data demo tetap tersimpan di perangkat ini.' : 'Anda telah keluar dari aplikasi.', 'info');
  }

  // ------------------------------------------------------------
  // Role UI & navigasi view
  // ------------------------------------------------------------
  function isAdmin() { return !!(state.user && state.user.role === 'admin'); }

  function applyRoleUI() {
    var admin = isAdmin();
    $$('[data-admin-only]').forEach(function (el) {
      var tab = el.getAttribute('data-settings-tab');
      var demoVisibleTab = state.demo && (tab === 'koneksi' || tab === 'akun');
      el.classList.toggle('hidden', !admin && !demoVisibleTab);
    });
    var navPlus = $('#navPlusWrap');
    if (navPlus) navPlus.style.display = admin ? '' : 'none';
    var navInner = $('#bottomNavInner');
    if (navInner) navInner.classList.toggle('no-plus', !admin);
    if (!admin && state.settingsTab !== 'keamanan') state.settingsTab = 'keamanan';
  }

  function switchView(name) {
    state.currentView = name;
    $$('.view-panel').forEach(function (p) { p.classList.remove('active'); });
    var panel = $('#view' + name.charAt(0).toUpperCase() + name.slice(1));
    if (panel) panel.classList.add('active');
    $$('.nav-item').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-nav') === name); });
    if (name === 'beranda') renderBeranda();
    else if (name === 'bmn') renderBmnView();
    else if (name === 'arsip') renderArsip();
    else if (name === 'laporan') renderLaporan();
    else if (name === 'pengaturan') renderSettings(true);
    refreshIcons();
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
  }

  function renderAll() {
    applyRoleUI();
    populateBidangSelects();
    renderBeranda();
    renderBmnView();
    renderArsip();
    renderLaporan();
    renderSettings(false);
    refreshIcons();
  }

  // ------------------------------------------------------------
  // Select bidang & tahun
  // ------------------------------------------------------------
  function fillBidangSelect(sel, placeholder, value, includeInactive) {
    if (!sel) return;
    var html = '<option value="">' + escapeHtml(placeholder) + '</option>';
    state.bidang.forEach(function (b) {
      var selectedKode = String(value || '').toUpperCase() === String(b.Kode || '').toUpperCase();
      if (!includeInactive && !isTrue(b.Aktif) && !selectedKode) return;
      html += '<option value="' + escapeAttr(b.Kode) + '">' + escapeHtml(b.Kode + ' — ' + b.NamaBidang) + (isTrue(b.Aktif) ? '' : ' (nonaktif)') + '</option>';
    });
    sel.innerHTML = html;
    if (value !== undefined) sel.value = value;
  }
  function populateBidangSelects() {
    fillBidangSelect($('#arsipFilterBidang'), 'Semua Bidang', state.arsip.bidang, true);
    fillBidangSelect($('#lapBidang'), 'Semua Bidang', state.laporan.bidang, true);
  }

  function populateTahunSelect() {
    var sel = $('#lapTahun');
    if (!sel) return;
    var years = {};
    years[String(new Date().getFullYear())] = true;
    state.items.forEach(function (it) {
      var y = String(it.TanggalMasuk || '').slice(0, 4);
      if (/^\d{4}$/.test(y)) years[y] = true;
    });
    var list = Object.keys(years).sort(function (a, b) { return Number(b) - Number(a); });
    if (list.indexOf(String(state.laporan.tahun)) === -1) state.laporan.tahun = list[0];
    sel.innerHTML = list.map(function (y) { return '<option value="' + escapeAttr(y) + '">' + escapeHtml(y) + '</option>'; }).join('');
    sel.value = String(state.laporan.tahun);
  }

  function formatHariTanggal(d) {
    return HARI_NAMA[d.getDay()] + ', ' + d.getDate() + ' ' + BULAN_NAMA[d.getMonth()] + ' ' + d.getFullYear();
  }

  // ------------------------------------------------------------
  // BERANDA
  // ------------------------------------------------------------
  function renderRecentItem(it) {
    var st = it.Status === 'Terkirim';
    return '<button type="button" data-action="detail" data-id="' + escapeAttr(it.ID) + '" class="w-full text-left flex items-start gap-3 p-2.5 rounded-2xl hover:bg-emerald-50/70 transition min-w-0 max-w-full overflow-hidden">' +
      '<span class="w-9 h-9 rounded-xl ' + (st ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-600') + ' grid place-items-center shrink-0">' + icon(st ? 'package-check' : 'package', 'w-4 h-4') + '</span>' +
      '<span class="min-w-0 flex-1 block">' +
        '<span class="block text-sm font-bold text-slate-800 truncate">' + escapeHtml(it.NamaBarang) + '</span>' +
        '<span class="block text-[11px] text-slate-500 truncate">' + escapeHtml(formatNumber(it.JumlahBarang) + ' ' + (it.Satuan || 'Unit') + ' · ' + bidangKodeOf(it.BidangTujuan) + ' · ' + formatDateId(it.TanggalMasuk)) + '</span>' +
      '</span>' +
      '<span class="badge ' + (st ? 'badge-green' : 'badge-gold') + ' shrink-0">' + (st ? 'Terkirim' : 'Menunggu') + '</span>' +
    '</button>';
  }

  function renderBeranda() {
    var items = state.items || [];
    var totalJenis = items.length, totalUnit = 0, menunggu = 0, terkirim = 0;
    items.forEach(function (it) {
      totalUnit += Math.max(0, toNumber(it.JumlahBarang));
      if (it.Status === 'Terkirim') terkirim++; else menunggu++;
    });
    var el;
    el = $('#statTotalJenis'); if (el) el.textContent = formatNumber(totalJenis);
    el = $('#statTotalUnit'); if (el) el.textContent = formatNumber(totalUnit);
    el = $('#statMenunggu'); if (el) el.textContent = formatNumber(menunggu);
    el = $('#statTerkirim'); if (el) el.textContent = formatNumber(terkirim);
    if (state.user) {
      el = $('#welcomeName'); if (el) el.textContent = state.user.namaLengkap || state.user.username;
    }
    el = $('#welcomeDate');
    if (el) el.textContent = formatHariTanggal(new Date()) + ' · Ringkasan pengelolaan BMN masuk terkini.';

    var wrap = $('#recentList');
    var recent = sortItems(items).slice(0, 6);
    if (wrap) {
      if (!recent.length) {
        wrap.innerHTML = '<div class="text-center py-8 text-sm text-slate-500"><div class="flex justify-center mb-2 text-slate-300">' + icon('inbox', 'w-8 h-8') + '</div>Belum ada aktivitas BMN.</div>';
      } else {
        wrap.innerHTML = recent.map(renderRecentItem).join('');
      }
    }
    if (state.currentView === 'beranda') renderChart();
  }

  function renderChart() {
    var canvas = $('#chartBidang');
    var emptyEl = $('#chartEmpty');
    var badge = $('#chartTotalBadge');
    if (!canvas) return;
    if (state.chart) { try { state.chart.destroy(); } catch (e) { /* abaikan */ } state.chart = null; }
    var totals = {}, grand = 0;
    (state.items || []).forEach(function (it) {
      var unit = Math.max(0, toNumber(it.JumlahBarang));
      var kode = String(it.BidangTujuan || 'LAIN').toUpperCase();
      totals[kode] = (totals[kode] || 0) + unit;
      grand += unit;
    });
    if (badge) badge.textContent = formatNumber(grand) + ' unit';
    var rows = [], seen = {};
    state.bidang.forEach(function (b) {
      var k = String(b.Kode || '').toUpperCase();
      seen[k] = true;
      rows.push({ kode: b.Kode, nama: b.NamaBidang, total: totals[k] || 0 });
    });
    Object.keys(totals).forEach(function (k) { if (!seen[k]) rows.push({ kode: k, nama: k, total: totals[k] }); });
    rows = rows.filter(function (r) { return r.total > 0; });

    if (typeof Chart === 'undefined') {
      hideEl(canvas); showEl(emptyEl);
      if (emptyEl) emptyEl.textContent = 'Grafik tidak tersedia (pustaka Chart.js gagal dimuat).';
      return;
    }
    if (!rows.length) {
      hideEl(canvas); showEl(emptyEl);
      if (emptyEl) emptyEl.textContent = 'Belum ada data untuk ditampilkan.';
      return;
    }
    showEl(canvas); hideEl(emptyEl);
    var isMobile = window.innerWidth < 640;
    var ctx = canvas.getContext('2d');
    var gradient = ctx.createLinearGradient(0, 0, 0, 250);
    gradient.addColorStop(0, '#514a35');
    gradient.addColorStop(1, '#292722');
    var chartStyleByKode = {
      PEMB: { label: 'BIN', color: '#F2C94C', hover: '#E4B63C' },
      INTL: { label: 'INTEL', color: '#2E8B57', hover: '#247447' },
      PIDUM: { label: 'PIDUM', color: '#D93636', hover: '#B92D2D' },
      PIDSUS: { label: 'PIDSUS', color: '#B03060', hover: '#92264F' },
      DATUN: { label: 'DATUN', color: '#D9A900', hover: '#B98F00' },
      PAPBB: { label: 'PAPBB', color: '#B8860B', hover: '#966D09' }
    };
    state.chart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: rows.map(function (r) {
          var style = chartStyleByKode[String(r.kode || '').toUpperCase()];
          return style ? style.label : String(r.kode || 'LAIN').toUpperCase();
        }),
        datasets: [{
          label: 'Jumlah Unit',
          data: rows.map(function (r) { return r.total; }),
          backgroundColor: rows.map(function (r) {
            var style = chartStyleByKode[String(r.kode || '').toUpperCase()];
            return style ? style.color : gradient;
          }),
          hoverBackgroundColor: rows.map(function (r) {
            var style = chartStyleByKode[String(r.kode || '').toUpperCase()];
            return style ? style.hover : '#c9a227';
          }),
          borderRadius: 8,
          borderSkipped: false,
          maxBarThickness: 46
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 450 },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title: function (ctx) { var idx = ctx[0].dataIndex; return rows[idx].kode + ' — ' + rows[idx].nama; },
              label: function (ctx) { return ' ' + formatNumber(ctx.parsed.y) + ' unit'; }
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { autoSkip: false, maxRotation: 35, minRotation: 0, font: { size: isMobile ? 9 : 11, weight: '600' }, color: '#475569' }
          },
          y: {
            beginAtZero: true,
            grid: { color: 'rgba(15,81,50,.08)' },
            ticks: { precision: 0, font: { size: 10 }, color: '#64748b' },
            border: { display: false }
          }
        }
      }
    });
  }

  // ------------------------------------------------------------
  // BERKAS / DOKUMEN
  // ------------------------------------------------------------
  var blobUrlCache = {};

  function fileInfo(it, kind) {
    var map = {
      suratMasuk: { urlField: 'SuratMasukUrl', idField: 'SuratMasukId', nameField: 'SuratMasukNama', label: 'Surat BMN Masuk' },
      fotoBMN: { urlField: 'FotoBMNUrl', idField: 'FotoBMNId', nameField: 'FotoBMNNama', label: 'Foto BMN' },
      suratBAST: { urlField: 'SuratBASTUrl', idField: 'SuratBASTId', nameField: 'SuratBASTNama', label: 'Surat BAST' },
      fotoSerah: { urlField: 'FotoSerahTerimaUrl', idField: 'FotoSerahTerimaId', nameField: 'FotoSerahTerimaNama', label: 'Foto Serah Terima' },
      suratBalasan: { urlField: 'SuratBalasanUrl', idField: 'SuratBalasanId', nameField: 'SuratBalasanNama', label: 'Surat Balasan (Google Docs)' },
      suratBalasanTtd: { urlField: 'SuratBalasanTtdUrl', idField: 'SuratBalasanTtdId', nameField: 'SuratBalasanTtdNama', label: 'Surat Balasan bertanda tangan' },
      suratBASTDraft: { urlField: 'SuratBASTDraftUrl', idField: 'SuratBASTDraftId', nameField: 'SuratBASTDraftNama', label: 'Draf BAST (Google Docs)' }
    };
    var m = map[kind];
    if (!m || !it) return null;
    var url = String(it[m.urlField] || '');
    var id = String(it[m.idField] || '');
    var nama = String(it[m.nameField] || '');
    return { kind: kind, label: m.label, url: url, id: id, nama: nama, type: detectFileKind(url, nama), exists: !!(url || id) };
  }

  function detectFileKind(url, nama) {
    var u = String(url || '').toLowerCase();
    var n = String(nama || '').toLowerCase();
    if (u.indexOf('data:application/pdf') === 0 || /\.pdf($|\?)/.test(u) || /\.pdf$/.test(n)) return 'pdf';
    if (u.indexOf('data:image/') === 0 || /\.(jpe?g|png|webp|gif|svg)($|\?)/.test(u) || /\.(jpe?g|png|webp|gif|svg)$/.test(n)) return 'image';
    if (u || n) return 'pdf';
    return '';
  }

  function isLegacyDriveUrl(url) {
    var u = String(url || '');
    return /^https?:\/\/(?:drive|docs)\.google\.com\//i.test(u) ||
      /^https?:\/\/(?:lh\d+\.)?googleusercontent\.com\//i.test(u);
  }

  function displayImageUrl(fi) {
    if (!fi) return '';
    if (fi.url.indexOf('data:') === 0) return fi.url;
    // URL file dari backend aktif (Google Drive) dipakai langsung.
    if (fi.url && !isLegacyDriveUrl(fi.url)) return fi.url;
    if (fi.id) return 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(fi.id) + '&sz=w600';
    return fi.url;
  }

  function previewUrlFor(fi) {
    if (!fi) return '';
    if (fi.url.indexOf('data:') === 0) return dataUrlToBlobUrl(fi.url);
    if (fi.url && !isLegacyDriveUrl(fi.url)) return fi.url;
    if (fi.id) {
      if (fi.type === 'image') return 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(fi.id) + '&sz=w1600';
      return 'https://drive.google.com/file/d/' + encodeURIComponent(fi.id) + '/preview';
    }
    return fi.url;
  }

  function externalUrlFor(fi) {
    if (!fi) return '';
    if (fi.url.indexOf('data:') === 0) return dataUrlToBlobUrl(fi.url);
    if (fi.url && !isLegacyDriveUrl(fi.url)) return fi.url;
    if (fi.id) return 'https://drive.google.com/file/d/' + encodeURIComponent(fi.id) + '/view';
    return fi.url;
  }

  function dataUrlToBlobUrl(dataUrl) {
    if (blobUrlCache[dataUrl]) return blobUrlCache[dataUrl];
    try {
      var parts = dataUrl.split(',');
      var mimeMatch = parts[0].match(/data:([^;]+)/);
      var mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
      var isBase64 = /;base64/i.test(parts[0]);
      var bin = isBase64 ? atob(parts[1]) : decodeURIComponent(parts[1]);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var blobUrl = URL.createObjectURL(new Blob([bytes], { type: mime }));
      blobUrlCache[dataUrl] = blobUrl;
      return blobUrl;
    } catch (e) { return dataUrl; }
  }

  // ------------------------------------------------------------
  // Highlight pencarian
  // ------------------------------------------------------------
  function highlightTerms(text, q) {
    var raw = String(text == null ? '' : text);
    var terms = normalizeText(q).split(' ').filter(Boolean);
    if (!terms.length) return escapeHtml(raw);
    var uniq = [];
    terms.forEach(function (t) { if (uniq.indexOf(t) === -1) uniq.push(t); });
    var re;
    try { re = new RegExp('(' + uniq.map(escapeRegExp).join('|') + ')', 'ig'); }
    catch (e) { return escapeHtml(raw); }
    return raw.split(re).map(function (part, i) {
      return (i % 2 === 1) ? '<mark class="hl">' + escapeHtml(part) + '</mark>' : escapeHtml(part);
    }).join('');
  }

  // ------------------------------------------------------------
  // Kartu surat masuk (dipakai BMN Masuk & Arsip)
  // Satu kartu = satu surat masuk (berisi satu atau banyak barang).
  // ------------------------------------------------------------
  function renderSuratCard(g, opts) {
    opts = opts || {};
    var q = opts.q || '';
    var admin = isAdmin();
    var st = g.status || 'Menunggu';
    var badgeCls = st === 'Terkirim' ? 'badge-green' : (st === 'Sebagian' ? 'badge-blue' : 'badge-gold');
    var badgeText = st === 'Terkirim' ? 'Terkirim' : (st === 'Sebagian' ? 'Sebagian Terkirim' : 'Menunggu Dikirim');
    function hl(txt) { return q ? highlightTerms(txt, q) : escapeHtml(txt); }
    var judul = g.nomorSurat ? g.nomorSurat : '(Tanpa Nomor Surat)';

    var bidangBadges = g.bidangs.map(function (b) {
      return '<span class="badge badge-slate max-w-full truncate" title="' + escapeAttr(bidangNamaOf(b) || '-') + '">' + hl(b) + '</span>';
    }).join('');

    var meta = [];
    meta.push('<div class="min-w-0"><span class="text-slate-400">Tgl Surat:</span> <span class="font-semibold text-slate-700">' + (g.tanggalSurat ? escapeHtml(formatDateId(g.tanggalSurat)) : '-') + '</span></div>');
    if (g.sent.length) {
      meta.push('<div class="min-w-0"><span class="text-slate-400">BAST:</span> <span class="font-semibold text-slate-700">' + escapeHtml(formatNumber(g.bastCount)) + ' BAST</span>' + (g.bastCount > 1 ? ' <span class="text-[11px] text-slate-400">(per bidang)</span>' : '') + '</div>');
    }
    if (g.keterangan) {
      meta.push('<div class="min-w-0 break-words sm:col-span-2"><span class="text-slate-400">Keterangan:</span> <span class="font-semibold text-slate-700">' + hl(g.keterangan) + '</span></div>');
    }

    var namesPreview = g.items.slice(0, 3).map(function (it) { return hl(it.NamaBarang); }).join(', ');
    if (g.items.length > 3) namesPreview += ' <span class="text-slate-400">+' + (g.items.length - 3) + ' lainnya</span>';

    var actions = '<button type="button" class="btn btn-soft btn-sm" data-action="detail-surat" data-surat="' + escapeAttr(g.key) + '">' + icon('eye', 'w-3.5 h-3.5') + ' Detail</button>';
    if (admin && g.status !== 'Terkirim') {
      var first = g.items[0] || {};
      actions += '<button type="button" class="btn btn-outline btn-sm" data-action="buat-balasan" data-surat="' + escapeAttr(g.key) + '">' +
        icon('file-plus-2', 'w-3.5 h-3.5') + (first.SuratBalasanId || first.SuratBalasanTtdId ? ' Edit / Buat Ulang Surat Balasan' : ' Buat Surat Balasan') + '</button>';
    }
    if (admin && g.pending.length) {
      actions += '<button type="button" class="btn btn-gold btn-sm" data-action="kirim-surat" data-surat="' + escapeAttr(g.key) + '">' + icon('send', 'w-3.5 h-3.5') + ' Kirim ke Bidang</button>';
    }
    if (admin && opts.showDelete) {
      actions += '<button type="button" class="btn btn-danger-soft btn-sm" data-action="hapus-surat" data-surat="' + escapeAttr(g.key) + '" title="Hapus surat beserta seluruh file dan data terkait">' + icon('trash-2', 'w-3.5 h-3.5') + ' Hapus</button>';
    }

    return '<article class="card p-4 min-w-0 overflow-hidden" data-surat="' + escapeAttr(g.key) + '">' +
      '<div class="flex items-start justify-between gap-3">' +
        '<div class="min-w-0 flex-1">' +
          '<div class="flex flex-wrap items-center gap-1.5 mb-1.5">' +
            '<span class="badge ' + badgeCls + '">' + escapeHtml(badgeText) + '</span>' +
            '<span class="badge badge-slate max-w-full truncate">' + escapeHtml(formatNumber(g.jenis) + ' jenis · ' + formatNumber(g.totalUnit) + ' unit') + '</span>' +
            bidangBadges +
          '</div>' +
          '<h3 class="font-extrabold text-slate-900 leading-snug break-words text-[15px] sm:text-base">' + hl(judul) + '</h3>' +
          (g.perihal ? '<p class="text-xs text-slate-600 mt-1 break-words">' + hl(g.perihal) + '</p>' : '') +
          '<p class="text-[11px] text-slate-500 mt-1.5 break-words">Isi surat: ' + namesPreview + '</p>' +
        '</div>' +
        '<div class="shrink-0 text-right">' +
          '<p class="text-[10px] text-slate-400 font-bold uppercase tracking-wide">Tgl Masuk</p>' +
          '<p class="text-xs font-bold text-slate-700 whitespace-nowrap">' + escapeHtml(formatDateId(g.tanggalMasuk)) + '</p>' +
        '</div>' +
      '</div>' +
      '<div class="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs mt-3 text-slate-600">' + meta.join('') + '</div>' +
      '<div class="flex flex-wrap items-center gap-1.5 mt-3 pt-3 border-t border-slate-100">' + actions + '</div>' +
    '</article>';
  }

  // ------------------------------------------------------------
  // BMN MASUK
  // ------------------------------------------------------------
  function renderBmnView() {
    var wrap = $('#bmnList');
    var empty = $('#bmnEmpty');
    if (!wrap) return;
    var filter = state.bmnFilter || 'all';
    var groupsAll = buildSuratGroups(state.items, state.bmnSort);
    var activeGroups = groupsAll.filter(function (g) { return g.status !== 'Terkirim'; });
    var list = activeGroups.filter(function (g) {
      if (filter === 'Menunggu') return g.status === 'Menunggu';
      if (filter === 'Terkirim') return false;
      return true;
    });
    var countEl = $('#bmnCount');
    if (countEl) countEl.textContent = formatNumber(list.length) + ' dari ' + formatNumber(activeGroups.length) + ' surat aktif';
    if (!list.length) {
      wrap.innerHTML = '';
      if (empty) {
        empty.classList.remove('hidden');
        empty.textContent = groupsAll.length && !activeGroups.length
          ? 'Semua barang sudah dikirim dan dipindahkan ke Arsip.'
          : (groupsAll.length ? 'Tidak ada surat masuk pada filter status ini.' : 'Belum ada data BMN masuk. Klik tombol + untuk mencatat transfer BMN baru.');
      }
    } else {
      if (empty) empty.classList.add('hidden');
      wrap.innerHTML = list.map(function (g) { return renderSuratCard(g, {}); }).join('');
    }
    refreshIcons();
  }

  // ------------------------------------------------------------
  // ARSIP + PENCARIAN
  // ------------------------------------------------------------
  function hasActiveArsipFilter() {
    var f = state.arsip;
    return !!(String(f.q || '').trim() || f.bidang || f.status || f.dari || f.sampai);
  }

  function getFilteredArsip() {
    var f = state.arsip;
    var terms = normalizeText(f.q).split(' ').filter(Boolean);
    var list = buildSuratGroups(state.items, f.sort).filter(function (g) {
      if (g.status !== 'Terkirim') return false;
      if (f.bidang) {
        var want = String(f.bidang).toUpperCase();
        var matchBidang = g.bidangs.some(function (b) { return String(b).toUpperCase() === want; });
        if (!matchBidang) return false;
      }
      if (f.status === 'Terkirim' && g.status !== 'Terkirim') return false;
      if (f.status === 'Menunggu') return false;
      var tgl = String(g.tanggalMasuk || '').slice(0, 10);
      if (f.dari && (!tgl || tgl < f.dari)) return false;
      if (f.sampai && (!tgl || tgl > f.sampai)) return false;
      if (terms.length) {
        var hay = suratGroupHaystack(g);
        for (var i = 0; i < terms.length; i++) {
          if (hay.indexOf(terms[i]) === -1) return false;
        }
      }
      return true;
    });
    return list;
  }

  function renderArsip() {
    var f = state.arsip;
    var wrap = $('#arsipList');
    var empty = $('#arsipEmpty');
    if (!wrap) return;
    var filtered = getFilteredArsip();
    var total = filtered.length;
    var shown = Math.min(f.limit, total);
    var slice = filtered.slice(0, shown);

    if (!total) {
      wrap.innerHTML = '';
      if (empty) {
        empty.classList.remove('hidden');
        var pTitle = empty.querySelector('p.font-bold');
        var pSub = empty.querySelector('p.text-sm');
        if (pTitle) pTitle.textContent = hasActiveArsipFilter() ? 'Tidak ada arsip yang cocok' : 'Arsip masih kosong';
        if (pSub) pSub.textContent = hasActiveArsipFilter() ? 'Coba kata kunci lain atau reset filter pencarian.' : 'Belum ada data BMN yang tercatat di arsip.';
      }
    } else {
      if (empty) empty.classList.add('hidden');
      var canDeleteArsip = isAdmin();
      wrap.innerHTML = slice.map(function (g) { return renderSuratCard(g, { q: f.q, showDelete: canDeleteArsip }); }).join('');
    }

    var countEl = $('#arsipResultCount');
    if (countEl) {
      var totalGroups = buildSuratGroups(state.items).filter(function (g) { return g.status === 'Terkirim'; }).length;
      countEl.textContent = total
        ? 'Menampilkan ' + formatNumber(shown) + ' dari ' + formatNumber(total) + ' arsip' + (hasActiveArsipFilter() ? ' sesuai pencarian' : '')
        : (hasActiveArsipFilter() ? 'Tidak ada hasil untuk pencarian ini' : 'Total ' + formatNumber(totalGroups) + ' arsip');
    }
    var clearBtn = $('#arsipSearchClear');
    if (clearBtn) clearBtn.classList.toggle('hidden', !String(f.q || '').length);
    var resetBtn = $('#arsipResetBtn');
    if (resetBtn) {
      var active = hasActiveArsipFilter();
      resetBtn.disabled = !active;
    }
    var loadMore = $('#arsipLoadMoreBtn');
    if (loadMore) {
      loadMore.classList.toggle('hidden', total <= shown);
      loadMore.textContent = 'Muat lebih banyak (' + formatNumber(total - shown) + ' lagi)';
    }
    refreshIcons();
  }

  function resetArsipFilters() {
    state.arsip = { q: '', bidang: '', status: '', dari: '', sampai: '', sort: normalizeSortMode(state.arsip && state.arsip.sort), limit: PAGE_SIZE };
    var s = $('#arsipSearch'); if (s) s.value = '';
    var b = $('#arsipFilterBidang'); if (b) b.value = '';
    var st = $('#arsipFilterStatus'); if (st) st.value = '';
    var d1 = $('#arsipFilterDari'); if (d1) d1.value = '';
    var d2 = $('#arsipFilterSampai'); if (d2) d2.value = '';
    renderArsip();
  }

  function syncArsipFiltersFromInputs(resetLimit) {
    state.arsip.q = $('#arsipSearch') ? $('#arsipSearch').value : '';
    state.arsip.bidang = $('#arsipFilterBidang') ? $('#arsipFilterBidang').value : '';
    state.arsip.status = $('#arsipFilterStatus') ? $('#arsipFilterStatus').value : '';
    state.arsip.dari = $('#arsipFilterDari') ? $('#arsipFilterDari').value : '';
    state.arsip.sampai = $('#arsipFilterSampai') ? $('#arsipFilterSampai').value : '';
    if (resetLimit !== false) state.arsip.limit = PAGE_SIZE;
  }

  // ------------------------------------------------------------
  // DETAIL & PREVIEW DOKUMEN
  // ------------------------------------------------------------
  function renderDetailFile(it, kind) {
    var fi = fileInfo(it, kind);
    if (!fi || !fi.exists) {
      return '<div class="rounded-xl border border-dashed border-slate-200 p-3 text-xs text-slate-400 flex items-center gap-2">' +
        icon('file-x', 'w-4 h-4') + '<span>' + escapeHtml(fi ? fi.label : 'Dokumen') + ' belum diunggah</span></div>';
    }
    var thumb = '';
    if (fi.type === 'image') {
      thumb = '<img src="' + escapeAttr(displayImageUrl(fi)) + '" alt="" class="thumb" loading="lazy">';
    } else {
      thumb = '<span class="w-11 h-11 rounded-xl bg-red-50 text-red-600 grid place-items-center shrink-0">' + icon('file-text', 'w-5 h-5') + '</span>';
    }
    return '<div class="rounded-xl border border-slate-200 bg-slate-50 p-2.5 flex items-center gap-3 min-w-0">' + thumb +
      '<div class="min-w-0 flex-1"><p class="text-xs font-bold text-slate-700">' + escapeHtml(fi.label) + '</p><p class="text-[11px] text-slate-500 truncate">' + escapeHtml(fi.nama || 'Dokumen') + '</p></div>' +
      '<button type="button" class="btn btn-soft btn-sm shrink-0" data-preview-item="' + escapeAttr(it.ID) + '" data-preview-kind="' + escapeAttr(fi.kind) + '">' + icon('eye', 'w-3.5 h-3.5') + ' Lihat</button>' +
    '</div>';
  }

  function renderDetailSurat(key) {
    var g = findSuratGroup(key);
    if (!g) { toast('Surat masuk tidak ditemukan.', 'error'); return; }
    var container = $('#detailContent');
    if (!container) return;
    var admin = isAdmin();
    var st = g.status || 'Menunggu';
    var badgeCls = st === 'Terkirim' ? 'badge-green' : (st === 'Sebagian' ? 'badge-blue' : 'badge-gold');
    var badgeText = st === 'Terkirim' ? 'Terkirim' : (st === 'Sebagian' ? 'Sebagian Terkirim' : 'Menunggu Dikirim');
    var judul = g.nomorSurat ? g.nomorSurat : '(Tanpa Nomor Surat)';

    var repSurat = g.items[0] || {};
    var repFoto = g.items[0] || {};
    for (var i = 0; i < g.items.length; i++) {
      var fiS = fileInfo(g.items[i], 'suratMasuk');
      if (fiS && fiS.exists) { repSurat = g.items[i]; break; }
    }
    for (var j = 0; j < g.items.length; j++) {
      var fiF = fileInfo(g.items[j], 'fotoBMN');
      if (fiF && fiF.exists) { repFoto = g.items[j]; break; }
    }
    var suratPhotos = (state.fotoBMNFiles || []).filter(function (photo) { return photo.SuratId === g.key; });
    if (!suratPhotos.length) {
      var legacyPhoto = fileInfo(repFoto, 'fotoBMN');
      if (legacyPhoto && legacyPhoto.exists) {
        suratPhotos.push({
          SuratId: g.key, FileId: legacyPhoto.id, Url: legacyPhoto.url,
          Nama: legacyPhoto.nama || 'Foto BMN'
        });
      }
    }
    var photoGallery = suratPhotos.length
      ? '<div class="grid grid-cols-2 sm:grid-cols-4 gap-2">' + suratPhotos.map(function (photo) {
          var fi = { id: photo.FileId || '', url: photo.Url || '', nama: photo.Nama || 'Foto BMN', type: 'image' };
          var href = fi.url || (fi.id ? 'https://drive.google.com/file/d/' + encodeURIComponent(fi.id) + '/view' : '#');
          return '<a class="rounded-xl border border-slate-200 overflow-hidden bg-white" href="' + escapeAttr(href) + '" target="_blank" rel="noopener">' +
            '<img src="' + escapeAttr(displayImageUrl(fi)) + '" alt="' + escapeAttr(fi.nama) + '" class="w-full h-28 object-cover" loading="lazy">' +
            '<span class="block px-2 py-1.5 text-[10px] text-slate-600 truncate">' + escapeHtml(fi.nama) + '</span></a>';
        }).join('') + '</div>'
      : '<p class="text-xs text-slate-400">Belum ada foto BMN.</p>';

    var infoRows = [
      ['ID Surat', '<span class="font-mono text-xs">' + escapeHtml(g.key) + '</span>'],
      ['Tanggal Masuk', escapeHtml(formatDateId(g.tanggalMasuk))],
      ['Tanggal Surat', g.tanggalSurat ? escapeHtml(formatDateId(g.tanggalSurat)) : '-'],
      ['Jumlah Barang', escapeHtml(formatNumber(g.jenis) + ' jenis · ' + formatNumber(g.totalUnit) + ' unit')],
      ['Satker Pengirim', g.items[0] && g.items[0].PengirimSurat ? escapeHtml(g.items[0].PengirimSurat) : '-'],
      ['Perihal', g.perihal ? escapeHtml(g.perihal) : '-'],
      ['Keterangan', g.keterangan ? escapeHtml(g.keterangan) : '-']
    ];

    var bidangsHtml = g.bidangs.length
      ? g.bidangs.map(function (b) { return '<span class="badge badge-slate max-w-full truncate">' + escapeHtml(b) + ' · ' + escapeHtml(bidangNamaOf(b) || '-') + '</span>'; }).join(' ')
      : '<span class="text-slate-400">-</span>';

    var itemRowsHtml = g.items.map(function (it, idx) {
      var terkirim = it.Status === 'Terkirim';
      var aksi = '';
      if (admin) {
        aksi = '<div class="flex flex-wrap items-center gap-1">' +
          '<button type="button" class="btn btn-outline btn-sm !px-2" data-action="edit" data-id="' + escapeAttr(it.ID) + '" title="Edit barang">' + icon('pencil', 'w-3.5 h-3.5') + ' Edit</button>' +
          '<button type="button" class="btn btn-danger-soft btn-sm !px-2" data-action="hapus" data-id="' + escapeAttr(it.ID) + '" title="Hapus barang">' + icon('trash-2', 'w-3.5 h-3.5') + ' Hapus</button>' +
        '</div>';
      }
      var bastInfo = terkirim
        ? escapeHtml(it.NomorBAST || '-') + '<br><span class="text-[10px] text-slate-400">' + escapeHtml(it.TanggalBAST ? formatDateId(it.TanggalBAST) : '-') + '</span>'
        : '-';
      return '<tr class="border-b border-slate-100 align-top">' +
        '<td class="px-2 py-2 text-slate-500">' + (idx + 1) + '</td>' +
        '<td class="px-2 py-2"><p class="font-bold text-slate-800 break-words">' + escapeHtml(it.NamaBarang) + '</p><p class="text-[10px] text-slate-400 font-mono break-all">' + escapeHtml(it.ID) + '</p></td>' +
        '<td class="px-2 py-2 text-right whitespace-nowrap font-bold tabular-nums">' + escapeHtml(formatNumber(it.JumlahBarang) + ' ' + (it.Satuan || 'Unit')) + '</td>' +
        '<td class="px-2 py-2 whitespace-nowrap">' + escapeHtml(bidangKodeOf(it.BidangTujuan)) + '</td>' +
        '<td class="px-2 py-2 whitespace-nowrap"><span class="badge ' + (terkirim ? 'badge-green' : 'badge-gold') + '">' + (terkirim ? 'Terkirim' : 'Menunggu') + '</span></td>' +
        '<td class="px-2 py-2 whitespace-nowrap">' + bastInfo + '</td>' +
        (admin ? '<td class="px-2 py-2">' + aksi + '</td>' : '') +
      '</tr>';
    }).join('');

    // Dokumen BAST: satu blok per BAST (1 BAST per bidang).
    var bastMap = {}, bastOrder = [];
    g.sent.forEach(function (it) {
      var bk = String(it.SuratBASTDraftId || bastKeyOfItem(it));
      if (!bastMap[bk]) { bastMap[bk] = { key: bk, items: [], rep: it }; bastOrder.push(bk); }
      bastMap[bk].items.push(it);
    });
    var bastHtml = '';
    if (bastOrder.length) {
      bastHtml = '<div class="mt-5"><p class="text-[11px] font-bold text-slate-400 uppercase tracking-wide mb-2">Dokumen Serah Terima (BAST) · ' + escapeHtml(formatNumber(bastOrder.length)) + ' BAST</p>' +
        bastOrder.map(function (bk) {
          var bg = bastMap[bk], rep = bg.rep;
          var repBastSurat = null, repBastFoto = null;
          bg.items.forEach(function (it) {
            if (!repBastSurat && fileInfo(it, 'suratBAST').exists) repBastSurat = it;
            if (!repBastFoto && fileInfo(it, 'fotoSerah').exists) repBastFoto = it;
          });
          var names = bg.items.map(function (it) { return it.NamaBarang; }).join(', ');
          return '<div class="rounded-2xl border border-slate-200 bg-slate-50 p-3 mb-2.5 min-w-0" data-bast-key="' + escapeAttr(bk) + '">' +
            '<div class="flex flex-wrap items-start justify-between gap-2">' +
              '<div class="min-w-0"><p class="text-xs font-extrabold text-slate-800 break-words">BAST Bidang ' + escapeHtml(bidangKodeOf(rep.BidangTujuan)) + ' — ' + escapeHtml(bidangNamaOf(rep.BidangTujuan) || '-') + '</p>' +
              '<p class="text-[11px] text-slate-500 break-words">' + escapeHtml(formatNumber(bg.items.length)) + ' barang: ' + escapeHtml(names) + '</p></div>' +
              '<span class="badge badge-green shrink-0">1 BAST</span>' +
            '</div>' +
            '<div class="grid sm:grid-cols-2 gap-x-4 gap-y-1 text-xs mt-2 text-slate-600">' +
              '<div class="min-w-0"><span class="text-slate-400">Tanggal BAST:</span> <span class="font-semibold text-slate-700">' + escapeHtml(rep.TanggalBAST ? formatDateId(rep.TanggalBAST) : '-') + '</span></div>' +
              '<div class="min-w-0"><span class="text-slate-400">Nomor BAST:</span> <span class="font-semibold text-slate-700">' + escapeHtml(rep.NomorBAST || '-') + '</span></div>' +
              '<div class="min-w-0 sm:col-span-2"><span class="text-slate-400">Penerima:</span> <span class="font-semibold text-slate-700">' + escapeHtml(rep.PenerimaBidang || '-') + '</span></div>' +
              (rep.CatatanSerahTerima ? '<div class="min-w-0 sm:col-span-2"><span class="text-slate-400">Catatan:</span> <span class="font-semibold text-slate-700">' + escapeHtml(rep.CatatanSerahTerima) + '</span></div>' : '') +
            '</div>' +
            '<div class="grid sm:grid-cols-2 gap-2 mt-2.5">' +
              (rep.SuratBASTDraftId ? renderDetailFile(rep, 'suratBASTDraft') : '') +
              renderDetailFile(repBastSurat || rep, 'suratBAST') +
              renderDetailFile(repBastFoto || rep, 'fotoSerah') +
            '</div>' +
            (admin && (rep.SuratBASTDraftId || rep.SuratBASTId)
              ? '<div class="mt-2"><label class="btn btn-outline btn-sm" for="detailSignedBast_' + escapeAttr(bk) + '">' + icon('file-up', 'w-3.5 h-3.5') + ' Unggah / Ganti BAST e-Sign</label>' +
                '<input id="detailSignedBast_' + escapeAttr(bk) + '" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" class="hidden" data-signed-upload="SuratBAST" data-surat="' + escapeAttr(g.key) + '" data-bidang="' + escapeAttr(bidangKodeOf(rep.BidangTujuan)) + '" data-document-id="' + escapeAttr(rep.SuratBASTDraftId || rep.SuratBASTId) + '"></div>'
              : '') +
          '</div>';
        }).join('') +
        '</div>';
    }

    var replyItem = g.items[0] || {};
    var balasanHtml = '';
    if (replyItem.SuratBalasanId || replyItem.SuratBalasanTtdId) {
      balasanHtml = '<div class="mt-5"><p class="text-[11px] font-bold text-slate-400 uppercase tracking-wide mb-1.5">Surat Balasan</p>' +
        '<div class="grid sm:grid-cols-2 gap-2">' +
          renderDetailFile(replyItem, 'suratBalasan') +
          renderDetailFile(replyItem, 'suratBalasanTtd') +
        '</div>' +
        (admin && (replyItem.SuratBalasanId || replyItem.SuratBalasanTtdId)
          ? '<div class="mt-2"><label class="btn btn-outline btn-sm" for="detailSignedReply_' + escapeAttr(g.key) + '">' + icon('file-up', 'w-3.5 h-3.5') + ' Unggah / Ganti Surat Balasan e-Sign</label>' +
            '<input id="detailSignedReply_' + escapeAttr(g.key) + '" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" class="hidden" data-signed-upload="SuratBalasan" data-surat="' + escapeAttr(g.key) + '"></div>'
          : '') +
        '</div>';
    }

    var adminActions = '';
    if (admin && g.status !== 'Terkirim') {
      adminActions += '<button type="button" class="btn btn-outline btn-sm" data-action="buat-balasan" data-surat="' + escapeAttr(g.key) + '">' +
        icon('file-plus-2', 'w-3.5 h-3.5') + (replyItem.SuratBalasanId || replyItem.SuratBalasanTtdId ? ' Edit / Buat Ulang Surat Balasan' : ' Buat Surat Balasan') + '</button>';
    }
    if (admin && g.pending.length) {
      adminActions += '<button type="button" class="btn btn-gold btn-sm" data-action="kirim-surat" data-surat="' + escapeAttr(g.key) + '">' + icon('send', 'w-3.5 h-3.5') + ' Kirim ke Bidang (' + formatNumber(g.pending.length) + ')</button>';
    }
    if (admin) {
      adminActions += '<button type="button" class="btn btn-danger-soft btn-sm" data-action="hapus-surat" data-surat="' + escapeAttr(g.key) + '" title="Hapus surat beserta seluruh file dan data terkait">' + icon('trash-2', 'w-3.5 h-3.5') + ' Hapus Surat</button>';
    }

    container.innerHTML =
      '<div class="flex items-start justify-between gap-3 mb-4">' +
        '<div class="min-w-0">' +
          '<div class="flex flex-wrap items-center gap-1.5 mb-1.5">' +
            '<span class="badge ' + badgeCls + '">' + escapeHtml(badgeText) + '</span>' +
            '<span class="badge badge-slate max-w-full truncate">' + escapeHtml(formatNumber(g.jenis) + ' jenis · ' + formatNumber(g.totalUnit) + ' unit') + '</span>' +
          '</div>' +
          '<h2 id="detailTitle" class="text-lg sm:text-xl font-extrabold text-slate-900 leading-snug break-words">' + escapeHtml(judul) + '</h2>' +
          (g.perihal ? '<p class="text-xs text-slate-600 mt-1 break-words">' + escapeHtml(g.perihal) + '</p>' : '') +
        '</div>' +
        '<button type="button" class="icon-btn -mt-1 -mr-1 shrink-0" data-close-modal="modalDetail" aria-label="Tutup"><i data-lucide="x" class="w-5 h-5"></i></button>' +
      '</div>' +
      '<div class="grid sm:grid-cols-2 gap-x-5 gap-y-2.5 text-sm">' +
        infoRows.map(function (r) {
          return '<div class="min-w-0"><p class="text-[11px] font-bold text-slate-400 uppercase tracking-wide">' + escapeHtml(r[0]) + '</p><p class="text-slate-800 font-semibold break-words">' + r[1] + '</p></div>';
        }).join('') +
        '<div class="min-w-0 sm:col-span-2"><p class="text-[11px] font-bold text-slate-400 uppercase tracking-wide">Bidang</p><div class="flex flex-wrap gap-1.5 mt-0.5">' + bidangsHtml + '</div></div>' +
      '</div>' +
      '<div class="mt-4"><p class="text-[11px] font-bold text-slate-400 uppercase tracking-wide mb-1.5">Dokumen Surat Masuk</p><div class="grid sm:grid-cols-2 gap-2">' + renderDetailFile(repSurat, 'suratMasuk') + '</div></div>' +
      '<div class="mt-4"><div class="flex flex-wrap items-center justify-between gap-2 mb-1.5"><p class="text-[11px] font-bold text-slate-400 uppercase tracking-wide">Foto BMN · ' + escapeHtml(formatNumber(suratPhotos.length)) + ' foto</p>' +
        (admin ? '<label class="btn btn-soft btn-sm" for="detailPhotos_' + escapeAttr(g.key) + '">' + icon('camera', 'w-3.5 h-3.5') + ' Tambah Foto</label><input id="detailPhotos_' + escapeAttr(g.key) + '" type="file" accept="image/jpeg,image/png,image/webp" multiple class="hidden" data-photo-upload="' + escapeAttr(g.key) + '">' : '') +
        '</div>' + photoGallery + (admin ? '<p class="text-[10px] text-slate-400 mt-1">Foto tersimpan di Drive dalam folder bernama Perihal surat.</p>' : '') + '</div>' +
      balasanHtml +
      '<div class="mt-5"><p class="text-[11px] font-bold text-slate-400 uppercase tracking-wide mb-1.5">Rincian Barang &amp; Jumlah</p>' +
        '<div class="overflow-x-auto rounded-xl border border-slate-200"><table class="w-full text-xs min-w-[640px]">' +
          '<thead><tr class="bg-emerald-50 text-emerald-900">' +
            '<th class="text-left font-bold px-2 py-2 w-8">No</th>' +
            '<th class="text-left font-bold px-2 py-2">Nama Barang</th>' +
            '<th class="text-right font-bold px-2 py-2">Jumlah</th>' +
            '<th class="text-left font-bold px-2 py-2">Bidang</th>' +
            '<th class="text-left font-bold px-2 py-2">Status</th>' +
            '<th class="text-left font-bold px-2 py-2">BAST</th>' +
            (admin ? '<th class="text-left font-bold px-2 py-2">Aksi</th>' : '') +
          '</tr></thead><tbody>' + itemRowsHtml + '</tbody>' +
        '</table></div></div>' +
      bastHtml +
      '<div class="flex flex-wrap items-center gap-2 mt-5 pt-4 border-t border-slate-100">' + adminActions +
        '<button type="button" class="btn btn-outline btn-sm sm:ml-auto" data-close-modal="modalDetail">Tutup</button>' +
      '</div>';
    openModal('modalDetail');
    refreshIcons();
  }

  function openDetailModal(id) {
    var it = findItem(id);
    if (it) { renderDetailSurat(suratKeyOf(it)); return; }
    var g = findSuratGroup(id);
    if (g) renderDetailSurat(g.key);
  }

  function openPreviewModal(id, kind) {
    var it = findItem(id);
    if (!it) return;
    var fi = fileInfo(it, kind);
    if (!fi || !fi.exists) { toast('Dokumen tidak tersedia.', 'warning'); return; }
    var body = $('#previewBody');
    var previewUrl = previewUrlFor(fi);
    $('#previewTitle').textContent = fi.label;
    $('#previewSubtitle').textContent = it.NamaBarang + ' · ' + it.ID;
    if (fi.type === 'pdf') {
      body.innerHTML = '<iframe src="' + escapeAttr(previewUrl) + '" class="w-full h-[72vh] bg-white" title="Pratinjau PDF" loading="lazy"></iframe>';
    } else {
      body.innerHTML = '<div class="p-3 sm:p-4 bg-slate-100 flex items-center justify-center"><img src="' + escapeAttr(previewUrl) + '" alt="Pratinjau dokumen" class="max-h-[72vh] w-auto max-w-full rounded-xl shadow-sm object-contain bg-white"></div>';
    }
    var openLink = $('#previewOpenLink');
    var extUrl = externalUrlFor(fi);
    if (openLink) {
      openLink.href = extUrl || '#';
      openLink.classList.toggle('hidden', !extUrl);
      openLink.setAttribute('target', '_blank');
      openLink.setAttribute('rel', 'noopener');
    }
    openModal('modalPreview');
    refreshIcons();
  }

  function setBtnBusy(btn, busy, label) {
    if (!btn) return;
    if (busy) {
      btn.disabled = true;
      btn.setAttribute('aria-busy', 'true');
      btn.innerHTML = '<span class="spinner"></span><span>' + escapeHtml(label || 'Memproses...') + '</span>';
    } else {
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
    }
  }
  function beginFileInputProgress(inputEl, initialLabel) {
    if (!inputEl) return null;
    var control = null;
    var originalHtml = '';
    var parent = inputEl.parentNode;
    if (parent && inputEl.id) {
      var labels = parent.getElementsByTagName('label');
      for (var i = 0; i < labels.length; i++) {
        if (labels[i].getAttribute('for') === inputEl.id) {
          control = labels[i];
          originalHtml = control.innerHTML;
          break;
        }
      }
    }
    inputEl.disabled = true;
    var update = function (label) {
      if (!control) return;
      control.classList.add('upload-busy');
      control.setAttribute('aria-busy', 'true');
      control.innerHTML = '<span class="spinner"></span><span>' + escapeHtml(label || 'Memproses berkas...') + '</span>';
    };
    update(initialLabel);
    return {
      update: update,
      finish: function () {
        inputEl.disabled = false;
        if (control) {
          control.classList.remove('upload-busy');
          control.removeAttribute('aria-busy');
          control.innerHTML = originalHtml;
          refreshIcons();
        }
      }
    };
  }
  function showFormError(errEl, msg) {
    if (errEl) {
      errEl.textContent = msg;
      errEl.classList.remove('hidden');
      try { errEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { /* abaikan */ }
    }
    return false;
  }

  // ------------------------------------------------------------
  // Berkas: baca, kompresi gambar, validasi ukuran
  // ------------------------------------------------------------
  function readFileAsDataUrl(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || '')); };
      reader.onerror = function () { reject(makeErr('Gagal membaca file.', 'FILE')); };
      reader.readAsDataURL(file);
    });
  }

  function loadImageFromFile(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(makeErr('Gambar tidak dapat dibaca.', 'FILE')); };
      img.src = url;
    });
  }

  function compressImageToPayload(file, maxDim, quality) {
    return loadImageFromFile(file).then(function (img) {
      var w = img.naturalWidth || img.width;
      var h = img.naturalHeight || img.height;
      var scale = Math.min(1, (maxDim || 1280) / Math.max(w || 1, h || 1));
      var cw = Math.max(1, Math.round(w * scale));
      var ch = Math.max(1, Math.round(h * scale));
      var canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, cw, ch);
      ctx.drawImage(img, 0, 0, cw, ch);
      var dataUrl = canvas.toDataURL('image/jpeg', quality || 0.72);
      var base64 = dataUrl.indexOf(',') !== -1 ? dataUrl.slice(dataUrl.indexOf(',') + 1) : '';
      var approxBytes = Math.floor(base64.length * 3 / 4);
      if (approxBytes > MAX_FILE_BYTES) throw makeErr('Ukuran foto melebihi 6 MB setelah dikompresi.', 'FILE');
      var baseName = String(file.name || 'foto').replace(/\.[^.]+$/, '');
      return { base64: base64, mimeType: 'image/jpeg', nama: baseName + '.jpg', size: approxBytes };
    });
  }

  function prepareFile(file, allowPdf, demoMode) {
    if (!file) return Promise.reject(makeErr('File tidak ditemukan.', 'FILE'));
    var type = String(file.type || '').toLowerCase();
    var nameLower = String(file.name || '').toLowerCase();
    if (!type) {
      if (/\.pdf$/.test(nameLower)) type = 'application/pdf';
      else if (/\.jpe?g$/.test(nameLower)) type = 'image/jpeg';
      else if (/\.png$/.test(nameLower)) type = 'image/png';
      else if (/\.webp$/.test(nameLower)) type = 'image/webp';
    }
    var allowed = allowPdf ? FILE_TYPES : IMAGE_TYPES;
    if (allowed.indexOf(type) === -1) {
      return Promise.reject(makeErr(allowPdf ? 'Format file tidak didukung. Gunakan JPG, PNG, WEBP, atau PDF.' : 'Format foto tidak didukung. Gunakan JPG, PNG, atau WEBP.', 'FILE'));
    }
    if (type === 'application/pdf') {
      if (file.size > MAX_FILE_BYTES) return Promise.reject(makeErr('Ukuran PDF melebihi 6 MB.', 'FILE'));
      return readFileAsDataUrl(file).then(function (dataUrl) {
        var base64 = dataUrl.indexOf(',') !== -1 ? dataUrl.slice(dataUrl.indexOf(',') + 1) : '';
        if (!base64) throw makeErr('File PDF kosong atau tidak valid.', 'FILE');
        var approx = Math.floor(base64.length * 3 / 4);
        if (approx > MAX_FILE_BYTES + 1024) throw makeErr('Ukuran PDF melebihi 6 MB.', 'FILE');
        return { base64: base64, mimeType: 'application/pdf', nama: String(file.name || 'dokumen.pdf').slice(0, 120), size: approx };
      });
    }
    var maxDim = demoMode ? 1100 : 1280;
    return compressImageToPayload(file, maxDim, demoMode ? 0.66 : 0.72);
  }

  function fileToDataUrlPreview(payload) {
    if (!payload || payload.mimeType === 'application/pdf') return '';
    return 'data:' + payload.mimeType + ';base64,' + payload.base64;
  }
  function formatBytes(n) {
    var b = Number(n || 0);
    if (b < 1024) return Math.round(b) + ' B';
    if (b < 1024 * 1024) return (b / 1024).toFixed(0) + ' KB';
    return (b / (1024 * 1024)).toFixed(2) + ' MB';
  }

  // ------------------------------------------------------------
  // MODAL TAMBAH / EDIT BMN (multi-barang)
  // ------------------------------------------------------------
  function satuanOptions(selected) {
    var val = String(selected || 'Unit');
    var list = SATUAN_LIST.slice();
    if (list.indexOf(val) === -1) list.push(val);
    return list.map(function (s) {
      return '<option value="' + escapeAttr(s) + '"' + (s === val ? ' selected' : '') + '>' + escapeHtml(s) + '</option>';
    }).join('');
  }

  function createBarangRowElement(data) {
    data = data || {};
    var row = document.createElement('div');
    row.className = 'barang-row-card';
    row.innerHTML =
      '<div class="grid grid-cols-12 gap-2.5 items-end">' +
        '<div class="col-span-12 sm:col-span-6 min-w-0">' +
          '<label class="label">Nama Barang <span class="text-red-500">*</span></label>' +
          '<input type="text" data-field="nama" class="field" placeholder="Contoh: Laptop Lenovo ThinkPad" maxlength="180" autocomplete="off" value="' + escapeAttr(data.nama || '') + '">' +
        '</div>' +
        '<div class="col-span-4 sm:col-span-2 min-w-0">' +
          '<label class="label">Jumlah <span class="text-red-500">*</span></label>' +
          '<input type="number" data-field="jumlah" class="field" min="1" step="1" inputmode="numeric" value="' + escapeAttr(data.jumlah ? String(data.jumlah) : '1') + '">' +
        '</div>' +
        '<div class="col-span-5 sm:col-span-3 min-w-0">' +
          '<label class="label">Satuan</label>' +
          '<select data-field="satuan" class="field">' + satuanOptions(data.satuan || 'Unit') + '</select>' +
        '</div>' +
        '<div class="col-span-3 sm:col-span-1 flex justify-end">' +
          '<button type="button" class="icon-btn btn-remove-row text-red-500 hover:!bg-red-50" title="Hapus barang ini" aria-label="Hapus barang ini">' + icon('trash-2', 'w-4 h-4') + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="mt-2">' +
        '<label class="label">Merk/Tipe (opsional, untuk BAST)</label>' +
        '<input type="text" data-field="merkTipe" class="field" placeholder="Contoh: ASUS ExpertBook B1402" maxlength="180" autocomplete="off" value="' + escapeAttr(data.merkTipe || '') + '">' +
      '</div>';
    return row;
  }

  function updateBarangRowsMeta() {
    var container = $('#barangRowsContainer');
    if (!container) return;
    var rows = $$('.barang-row-card', container);
    var editMode = !!$('#editBmnId').value;
    var totalUnit = 0;
    rows.forEach(function (row) {
      var j = row.querySelector('[data-field="jumlah"]');
      var v = parseInt(j ? j.value : '0', 10);
      if (isFinite(v) && v > 0) totalUnit += v;
      var removeBtn = row.querySelector('.btn-remove-row');
      if (removeBtn) removeBtn.style.visibility = (!editMode && rows.length > 1) ? 'visible' : 'hidden';
    });
    var badge = $('#barangSummaryBadge');
    if (badge) badge.textContent = rows.length + ' jenis · ' + formatNumber(totalUnit) + ' unit';
    var addBtn = $('#addBarangRowBtn');
    if (addBtn) addBtn.classList.toggle('hidden', editMode);
  }

  function addBarangRow(data) {
    var container = $('#barangRowsContainer');
    if (!container) return;
    var row = createBarangRowElement(data || { nama: '', jumlah: 1, satuan: 'Unit' });
    container.appendChild(row);
    updateBarangRowsMeta();
    refreshIcons();
    var firstInput = row.querySelector('[data-field="nama"]');
    if (firstInput) { try { firstInput.focus(); } catch (e) { /* abaikan */ } }
  }

  function collectBarangRows() {
    var container = $('#barangRowsContainer');
    var rows = container ? $$('.barang-row-card', container) : [];
    var list = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var namaEl = r.querySelector('[data-field="nama"]');
      var jumlahEl = r.querySelector('[data-field="jumlah"]');
      var satuanEl = r.querySelector('[data-field="satuan"]');
      var merkTipeEl = r.querySelector('[data-field="merkTipe"]');
      var nama = String(namaEl ? namaEl.value : '').trim();
      var jumlah = parseInt(jumlahEl ? jumlahEl.value : '', 10);
      var satuan = String(satuanEl ? satuanEl.value : 'Unit').trim() || 'Unit';
      var merkTipe = String(merkTipeEl ? merkTipeEl.value : '').trim();
      if (!nama) return { error: 'Nama barang pada baris ke-' + (i + 1) + ' wajib diisi.' };
      if (!isFinite(jumlah) || jumlah < 1) return { error: 'Jumlah barang "' + nama + '" harus angka bulat minimal 1.' };
      list.push({ nama: nama, merkTipe: merkTipe, jumlah: jumlah, satuan: satuan });
    }
    if (!list.length) return { error: 'Minimal satu barang harus diisi.' };
    return { list: list };
  }

  function renderAddFilePreview(kind) {
    var container = kind === 'suratMasuk' ? $('#suratMasukPreview') : $('#fotoBmnPreview');
    if (!container) return;
    var staged = state.addFiles[kind];
    var existing = kind === 'suratMasuk' ? state.addFiles.existingSurat : state.addFiles.existingFoto;
    if (kind === 'fotoBMN') staged = Array.isArray(staged) ? staged : (staged ? [staged] : []);
    if (kind === 'suratMasuk' && Array.isArray(staged)) staged = staged[0] || null;
    var hasStaged = kind === 'fotoBMN' ? staged.length > 0 : !!staged;
    if (!hasStaged && !existing) {
      container.classList.remove('show');
      container.innerHTML = '';
      return;
    }
    container.classList.add('show');
    if (kind === 'fotoBMN' && staged.length) {
      container.innerHTML = '<div class="flex flex-wrap gap-2">' + staged.map(function (file) {
        return '<div class="flex items-center gap-2 rounded-lg border border-emerald-100 bg-white p-1.5 max-w-full">' +
          '<img src="' + escapeAttr(fileToDataUrlPreview(file)) + '" alt="" class="w-10 h-10 rounded-lg object-cover">' +
          '<span class="text-[11px] text-slate-600 max-w-[180px] truncate">' + escapeHtml(file.nama || 'Foto') + '</span></div>';
      }).join('') + '<button type="button" class="btn btn-outline btn-sm" data-clear-staged="' + escapeAttr(kind) + '">Hapus pilihan</button></div>';
    } else if (hasStaged) {
      var isImg = staged.mimeType !== 'application/pdf';
      var thumb = isImg
        ? '<img src="' + escapeAttr(fileToDataUrlPreview(staged)) + '" alt="" class="thumb">'
        : '<span class="w-11 h-11 rounded-xl bg-red-50 text-red-600 grid place-items-center shrink-0">' + icon('file-text', 'w-5 h-5') + '</span>';
      container.innerHTML = thumb +
        '<div class="min-w-0 flex-1"><p class="text-xs font-bold text-slate-700 truncate">' + escapeHtml(staged.nama || 'File') + '</p>' +
        '<p class="text-[11px] text-slate-500">File baru · ' + escapeHtml(formatBytes(staged.size)) + '</p></div>' +
        '<button type="button" class="icon-btn !w-8 !h-8 text-red-500 hover:!bg-red-50 shrink-0" data-clear-staged="' + escapeAttr(kind) + '" title="Hapus file" aria-label="Hapus file">' + icon('x', 'w-4 h-4') + '</button>';
    } else {
      var exThumb = existing.type === 'image'
        ? '<img src="' + escapeAttr(displayImageUrl(existing)) + '" alt="" class="thumb">'
        : '<span class="w-11 h-11 rounded-xl bg-red-50 text-red-600 grid place-items-center shrink-0">' + icon('file-text', 'w-5 h-5') + '</span>';
      container.innerHTML = exThumb +
        '<div class="min-w-0 flex-1"><p class="text-xs font-bold text-slate-700 truncate">' + escapeHtml(existing.nama || 'File tersimpan') + '</p>' +
        '<p class="text-[11px] text-slate-500">File tersimpan · pilih file baru untuk mengganti</p></div>';
    }
    refreshIcons();
  }

  // Helper opsi bidang untuk modal Kirim (dropdown dinamis).
  function bidangOptionsHtml(selected, placeholder, includeInactive) {
    var val = String(selected || '').trim().toUpperCase();
    var html = placeholder != null ? '<option value="">' + escapeHtml(placeholder) + '</option>' : '';
    var found = false;
    (state.bidang || []).forEach(function (b) {
      var kode = String(b.Kode || '');
      var up = kode.toUpperCase();
      var isSel = !!val && up === val;
      if (isSel) found = true;
      if (!includeInactive && !isTrue(b.Aktif) && !isSel) return;
      html += '<option value="' + escapeAttr(kode) + '"' + (isSel ? ' selected' : '') + '>' + escapeHtml(kode + ' — ' + b.NamaBidang) + (isTrue(b.Aktif) ? '' : ' (nonaktif)') + '</option>';
    });
    if (val && !found) html += '<option value="' + escapeAttr(val) + '" selected>' + escapeHtml(val) + '</option>';
    return html;
  }

  function ensureKirimBastState(bidang) {
    var b = String(bidang || '').trim().toUpperCase();
    if (!b) return null;
    if (!state.kirim) state.kirim = { suratKey: '', mode: 'single', singleBidang: '', items: [], allocations: {}, nextAllocationKey: 1, bast: {} };
    if (!state.kirim.bast) state.kirim.bast = {};
    if (!state.kirim.bast[b]) {
      state.kirim.bast[b] = {
        tanggalBAST: todayISO(), nomorBAST: '',
        penerimaBidang: '', catatanSerahTerima: '',
        keteranganBarang: {},
        suratBAST: null, fotoSerahTerima: null
      };
    }
    if (!state.kirim.bast[b].keteranganBarang) state.kirim.bast[b].keteranganBarang = {};
    return state.kirim.bast[b];
  }

  function renderBastFilePreview(bidang, kind) {
    var b = String(bidang || '').trim().toUpperCase();
    var cfg = state.kirim && state.kirim.bast ? state.kirim.bast[b] : null;
    var staged = cfg ? cfg[kind] : null;
    var container = document.getElementById((kind === 'suratBAST' ? 'kirimSuratPreview_' : 'kirimFotoPreview_') + b);
    if (!container) return;
    if (!staged) {
      container.classList.remove('show');
      container.innerHTML = '';
      return;
    }
    container.classList.add('show');
    var isImg = staged.mimeType !== 'application/pdf';
    var thumb = isImg
      ? '<img src="' + escapeAttr(fileToDataUrlPreview(staged)) + '" alt="" class="thumb">'
      : '<span class="w-11 h-11 rounded-xl bg-red-50 text-red-600 grid place-items-center shrink-0">' + icon('file-text', 'w-5 h-5') + '</span>';
    container.innerHTML = thumb +
      '<div class="min-w-0 flex-1"><p class="text-xs font-bold text-slate-700 truncate">' + escapeHtml(staged.nama || 'File') + '</p>' +
      '<p class="text-[11px] text-slate-500">' + escapeHtml(formatBytes(staged.size)) + '</p></div>' +
      '<button type="button" class="icon-btn !w-8 !h-8 text-red-500 hover:!bg-red-50 shrink-0" data-clear-bast-file="' + escapeAttr(kind) + '" data-bast-bidang="' + escapeAttr(b) + '" title="Hapus file" aria-label="Hapus file">' + icon('x', 'w-4 h-4') + '</button>';
    refreshIcons();
  }

  // ------------------------------------------------------------
  // SCAN SURAT MASUK - OCR FOTO & PDF
  // Tesseract.js + PDF.js dimuat dari CDN hanya saat dibutuhkan.
  // ------------------------------------------------------------
  var OCR_CDN_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  var OCR_LANGS = 'ind+eng';
  var PDFJS_CDN_URL = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js';
  var PDFJS_WORKER_URL = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
  var OCR_PDF_MAX_PAGES = 2;
  var OCR_PDF_MAX_TEXT_PAGES = 2;
  var OCR_PDF_TARGET_PX = 2200;
  var OCR_DEFAULT_HINT = 'Unggah foto atau PDF surat masuk untuk mengisi otomatis nomor, tanggal, perihal/hal, tembusan, bidang, daftar barang, dan keterangan. OCR PDF hanya membaca maksimal 2 halaman pertama. Hasil dapat diedit dan tetap perlu diperiksa.';

  function ocrPanelEls() {
    return {
      panel: $('#ocrPanel'), status: $('#ocrStatus'), result: $('#ocrResult'),
      btn: $('#btnScanSurat'), pickBtn: $('#btnPickOcrFile'), fileInput: $('#ocrFileInput')
    };
  }

  function renderOcrButton(busy, hasFile) {
    var els = ocrPanelEls();
    var btn = els.btn;
    if (btn) {
      btn.disabled = !!busy || !hasFile;
      btn.classList.toggle('hidden', !hasFile);
      if (busy) btn.innerHTML = '<span class="spinner"></span><span>Memindai...</span>';
      else btn.innerHTML = icon('refresh-cw', 'w-3.5 h-3.5') + '<span>Scan Ulang</span>';
    }
    var pick = els.pickBtn;
    if (pick) {
      pick.disabled = !!busy;
      pick.innerHTML = icon('upload', 'w-3.5 h-3.5') + '<span>Upload Foto / PDF</span>';
    }
    refreshIcons();
  }

  function resetOcrPanel() {
    state.ocr.runId = (state.ocr.runId || 0) + 1;
    state.ocr.busy = false;
    state.ocr.lastResult = null;
    var els = ocrPanelEls();
    var staged = state.addFiles.suratMasuk;
    var hasFile = !!staged;
    if (els.result) { els.result.classList.add('hidden'); els.result.innerHTML = ''; }
    if (els.status) {
      els.status.textContent = hasFile
        ? (staged.mimeType === 'application/pdf' ? 'PDF surat siap dipindai.' : 'Foto surat siap dipindai.') + ' Klik "Scan Ulang" atau unggah file baru.'
        : OCR_DEFAULT_HINT;
    }
    renderOcrButton(false, hasFile);
  }

  function loadTesseractScript() {
    if (window.Tesseract && typeof window.Tesseract.recognize === 'function') return Promise.resolve(window.Tesseract);
    if (state.ocr.scriptPromise) return state.ocr.scriptPromise;
    state.ocr.scriptPromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = OCR_CDN_URL;
      s.async = true;
      s.onload = function () {
        if (window.Tesseract && typeof window.Tesseract.recognize === 'function') resolve(window.Tesseract);
        else { state.ocr.scriptPromise = null; reject(new Error('Mesin OCR tidak tersedia.')); }
      };
      s.onerror = function () {
        state.ocr.scriptPromise = null;
        reject(new Error('Gagal memuat mesin OCR. Periksa koneksi internet.'));
      };
      document.head.appendChild(s);
    });
    return state.ocr.scriptPromise;
  }

  function loadPdfJsScript() {
    if (window.pdfjsLib && typeof window.pdfjsLib.getDocument === 'function') return Promise.resolve(window.pdfjsLib);
    if (state.ocr.pdfPromise) return state.ocr.pdfPromise;
    state.ocr.pdfPromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = PDFJS_CDN_URL;
      s.async = true;
      s.onload = function () {
        if (window.pdfjsLib && typeof window.pdfjsLib.getDocument === 'function') {
          try { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL; } catch (e) { /* abaikan */ }
          resolve(window.pdfjsLib);
        } else {
          state.ocr.pdfPromise = null;
          reject(new Error('Pembaca PDF tidak tersedia.'));
        }
      };
      s.onerror = function () {
        state.ocr.pdfPromise = null;
        reject(new Error('Gagal memuat pembaca PDF. Periksa koneksi internet.'));
      };
      document.head.appendChild(s);
    });
    return state.ocr.pdfPromise;
  }

  function clearOcrAutofillFields() {
    ['#addNomorSurat', '#addTanggalSurat', '#addPerihal', '#addPengirimSurat', '#addTembusan', '#addTanggalMasuk', '#addBidang', '#addKeterangan'].forEach(function (sel) {
      var el = $(sel);
      if (!el) return;
      if (el.dataset.ocrAutofill === '1') {
        el.value = '';
        delete el.dataset.ocrAutofill;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
    var container = $('#barangRowsContainer');
    if (container) {
      var removed = false;
      $$('.barang-row-card[data-ocr-autofill="1"]', container).forEach(function (row) {
        if (row.parentNode) row.parentNode.removeChild(row);
        removed = true;
      });
      if (removed) {
        if (!$('.barang-row-card', container)) container.appendChild(createBarangRowElement({ nama: '', jumlah: 1, satuan: 'Unit' }));
        updateBarangRowsMeta();
        refreshIcons();
      }
    }
  }

  function isBlankBarangRow(row) {
    if (!row) return true;
    var namaEl = row.querySelector('[data-field="nama"]');
    var merkTipeEl = row.querySelector('[data-field="merkTipe"]');
    return !String(namaEl ? namaEl.value : '').trim() &&
      !String(merkTipeEl ? merkTipeEl.value : '').trim();
  }

  function applyOcrResult(text, confidence, meta) {
    var els = ocrPanelEls();
    var parser = window.BmnOcrParser;
    if (!parser || typeof parser.parseSuratText !== 'function') throw new Error('Modul pembaca teks belum termuat. Muat ulang halaman.');
    var bidangOpts = (state.bidang || []).map(function (b) { return { Kode: b.Kode, NamaBidang: b.NamaBidang }; });
    var parsed = parser.parseSuratText(text || '', { bidang: bidangOpts }) || {};
    var items = Array.isArray(parsed.barang) ? parsed.barang : [];
    state.ocr.lastResult = { parsed: parsed, text: String(text || ''), confidence: Number(confidence) || 0, meta: meta || null };

    // Hasil auto-isi dari pemindaian sebelumnya dibuang agar tidak ada data basi;
    // isian manual pengguna tidak disentuh.
    clearOcrAutofillFields();

    var filled = [], kept = [];
    function fillField(sel, value, label) {
      var el = $(sel);
      if (!el) return;
      var v = String(value == null ? '' : value).trim();
      if (!v) return;
      var current = String(el.value || '').trim();
      // Jangan menimpa isian manual; hanya boleh menimpa hasil auto-isi OCR sebelumnya.
      if (current && el.dataset.ocrAutofill !== '1') { kept.push(label); return; }
      if (el.tagName === 'SELECT') {
        var exists = Array.prototype.some.call(el.options, function (o) { return o.value === v; });
        if (!exists) return;
      }
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.dataset.ocrAutofill = '1';
      filled.push(label);
    }
    fillField('#addNomorSurat', parsed.nomor || '', 'Nomor Surat');
    fillField('#addPengirimSurat', parsed.pengirim || '', 'Satker Pengirim (draf OCR)');
    fillField('#addTanggalSurat', parsed.tanggal || '', 'Tanggal Surat');
    fillField('#addPerihal', parsed.perihal || '', 'Perihal');
    fillField('#addTembusan', parsed.tembusan || '', 'Tembusan');
    fillField('#addTanggalMasuk', parsed.tanggalMasuk || '', 'Tanggal Masuk');
    fillField('#addBidang', parsed.bidang || '', 'Bidang Tujuan');
    fillField('#addKeterangan', parsed.keterangan || '', 'Keterangan');

    // Daftar barang: hanya diisi bila baris masih kosong / belum diubah manual.
    var container = $('#barangRowsContainer');
    if (container && items.length) {
      var rows = $$('.barang-row-card', container);
      var hasManualRows = rows.some(function (row) { return row.dataset.ocrAutofill !== '1' && !isBlankBarangRow(row); });
      if (hasManualRows) {
        kept.push('Daftar Barang');
      } else {
        rows.forEach(function (row) { if (row.parentNode) row.parentNode.removeChild(row); });
        items.forEach(function (it) {
          var row = createBarangRowElement({ nama: it.nama, jumlah: it.jumlah, satuan: it.satuan || 'Unit' });
          row.dataset.ocrAutofill = '1';
          container.appendChild(row);
        });
        updateBarangRowsMeta();
        refreshIcons();
        filled.push('Daftar Barang (' + items.length + ' item)');
      }
    }

    var ratio = Math.round(Number(confidence) || 0);
    var low = ratio > 0 && ratio < 55;
    var foundAny = !!(parsed.nomor || parsed.pengirim || parsed.tanggal || parsed.perihal || parsed.tembusan || parsed.tanggalMasuk || parsed.bidang || parsed.keterangan || items.length);
    var html = '<div class="grid gap-1">' +
      '<div><span class="text-slate-400">Nomor:</span> <b class="break-words">' + escapeHtml(parsed.nomor || '-') + '</b></div>' +
      '<div><span class="text-slate-400">Satker Pengirim (draf):</span> <b class="break-words">' + escapeHtml(parsed.pengirim || '-') + '</b></div>' +
      '<div><span class="text-slate-400">Tanggal:</span> <b>' + (parsed.tanggal ? escapeHtml(formatDateId(parsed.tanggal)) : '-') + '</b></div>' +
      '<div><span class="text-slate-400">Perihal:</span> <b class="break-words">' + escapeHtml(parsed.perihal || '-') + '</b></div>' +
      (parsed.tembusan ? '<div><span class="text-slate-400">Tembusan:</span> <b class="break-words">' + escapeHtml(parsed.tembusan.replace(/\n/g, '; ')) + '</b></div>' : '') +
      (parsed.bidang ? '<div><span class="text-slate-400">Bidang:</span> <b>' + escapeHtml(bidangLabel(parsed.bidang)) + '</b></div>' : '') +
      (items.length ? '<div><span class="text-slate-400">Barang:</span> <b class="break-words">' + escapeHtml(items.map(function (it) { return it.nama + ' (' + it.jumlah + ' ' + (it.satuan || 'Unit') + ')'; }).join('; ')) + '</b></div>' : '') +
      '</div>';
    var info = [];
    if (meta && meta.label) info.push(meta.label + '.');
    if (meta && meta.note) info.push(meta.note);
    if (filled.length) info.push('Terisi otomatis: ' + filled.join(', ') + '.');
    if (kept.length) info.push('Tidak ditimpa karena kolom sudah berisi: ' + kept.join(', ') + '.');
    if (!foundAny) info.push('Tidak ada data surat yang dikenali. Pastikan foto/PDF tegak, jelas, dan pencahayaan cukup - atau isi manual.');
    if (ratio) info.push('Kepercayaan OCR: ' + ratio + '%' + (low ? ' (rendah, periksa kembali hasil).' : '.'));
    if (kept.length) info.push('Kosongkan kolom terkait lalu klik "Scan Ulang" bila ingin memakai hasil OCR.');
    html += '<p class="' + ((!foundAny || low) ? 'text-amber-700' : 'text-slate-600') + ' mt-1.5">' + escapeHtml(info.join(' ')) + '</p>';
    var raw = String(text || '').trim();
    if (raw) {
      html += '<details class="mt-2"><summary class="cursor-pointer text-[11px] font-semibold text-slate-500">Lihat teks hasil scan</summary>' +
        '<pre class="mt-1 max-h-28 overflow-auto whitespace-pre-wrap break-words text-[10px] leading-snug bg-slate-50 border border-slate-100 rounded-lg p-2 text-slate-600">' + escapeHtml(raw.slice(0, 3000)) + '</pre></details>';
    }
    if (els.result) { els.result.innerHTML = html; els.result.classList.remove('hidden'); }
    if (els.status) els.status.textContent = filled.length ? 'Selesai. Periksa kembali data yang terisi sebelum menyimpan.' : 'Pemindaian selesai.';

    saveAddFormDraft();
    if (filled.length) toast('Data surat terisi otomatis. Periksa kembali sebelum menyimpan.', 'success');
    else if (foundAny) toast('Hasil scan tersedia, tetapi kolom sudah berisi. Kosongkan kolom untuk mengisi ulang.', 'info');
    else toast('Tidak menemukan data surat pada file. Silakan isi manual.', 'warning');
  }

  // ------------------------------------------------------------
  // Helper OCR gambar & PDF
  // ------------------------------------------------------------
  function ocrBase64ToBytes(base64) {
    var bin = atob(String(base64 || ''));
    var len = bin.length;
    var bytes = new Uint8Array(len);
    for (var i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function ocrProgressStatus(m, baseLabel) {
    if (!m) return '';
    var pct = Math.max(0, Math.min(100, Math.round((Number(m.progress) || 0) * 100)));
    var st = String(m.status || '').toLowerCase();
    if (st === 'recognizing text') return (baseLabel || 'Membaca teks...') + (pct ? ' ' + pct + '%' : '');
    if (st.indexOf('language') !== -1) return 'Memuat bahasa OCR...' + (pct ? ' ' + pct + '%' : '');
    if (st.indexOf('loading') !== -1 || st.indexOf('initializing') !== -1) return 'Memuat mesin OCR...' + (pct ? ' ' + pct + '%' : '');
    return '';
  }

  function pdfPageTextLegacy(tc) {
    var out = '', lastY = null;
    var items = (tc && tc.items) ? tc.items : [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var str = it && typeof it.str === 'string' ? it.str : '';
      if (!str) continue;
      var y = it.transform && it.transform.length >= 6 ? Number(it.transform[5]) : null;
      if (out && y !== null && lastY !== null && Math.abs(y - lastY) > 2 && out.charAt(out.length - 1) !== '\n') out += '\n';
      else if (out && out.charAt(out.length - 1) !== '\n' && !/^\s/.test(str) && !/\s$/.test(out)) out += ' ';
      out += str;
      if (it.hasEOL) out += '\n';
      if (y !== null && isFinite(y)) lastY = y;
    }
    return out;
  }

  // Satu baris visual -> teks. Bila beberapa "sel" dipisah celah lebar dan
  // berbentuk baris tabel (No/Nama Barang/Jumlah/Satuan), sel digabung dengan " | "
  // agar terbaca parser sebagai tabel (termasuk lampiran PDF).
  function pdfVisualLineText(lineItems) {
    var items = lineItems.slice().sort(function (a, b) { return a.x - b.x; });
    var lineH = 10, i;
    for (i = 0; i < items.length; i++) lineH = Math.max(lineH, items[i].h || 10);
    var tabGap = Math.max(8, lineH * 0.9);
    var cells = [], cur = '', hasCur = false, cursorX = null;
    function flushCell() {
      var c = cur.replace(/\s+/g, ' ').trim();
      if (c) cells.push(c);
      cur = ''; hasCur = false;
    }
    for (i = 0; i < items.length; i++) {
      var it = items[i], str = it.str, x = it.x, w = it.w;
      if (!str.trim()) {
        // Item spasi: lebarnya menunjukkan lebar celah antarkata/kolom.
        if (!hasCur) { cursorX = Math.max(cursorX == null ? x : cursorX, x + w); continue; }
        if (w >= tabGap) { flushCell(); cursorX = x + w; }
        else { if (!/\s$/.test(cur)) cur += ' '; cursorX = Math.max(cursorX == null ? 0 : cursorX, x + w); }
        continue;
      }
      var txt = str.replace(/\s+/g, ' ').trim();
      var gap = cursorX == null ? 0 : x - cursorX;
      if (hasCur && gap >= tabGap) flushCell();
      else if (hasCur && !/\s$/.test(cur) && (gap > 0.6 || /^\s/.test(str))) cur += ' ';
      cur += txt;
      hasCur = true;
      cursorX = x + w;
    }
    flushCell();
    if (!cells.length) return '';
    if (cells.length >= 3 && pdfCellsAreTableRow(cells)) return cells.join(' | ');
    return cells.join(' ');
  }

  function pdfCellsAreTableRow(cells) {
    var hasNum = false, hasText = false, i, c;
    for (i = 0; i < cells.length; i++) {
      c = cells[i];
      if (/^\d{1,6}$/.test(c)) hasNum = true;
      if (/[A-Za-z]/.test(c)) hasText = true;
    }
    if (hasNum && hasText && cells.length >= 3) return true;
    var words = (' ' + cells.join(' ').toLowerCase().replace(/[^a-z0-9]+/g, ' ') + ' ');
    if (/(?:nama barang|nama perangkat|nama aset|uraian|jenis barang)/.test(words) && /(?:jumlah|qty|banyak|volume|kuantitas|satuan)/.test(words)) return true;
    if (/^ (?:no|nomor|urut) /.test(words) && /(?:barang|uraian|nama)/.test(words)) return true;
    return false;
  }

  function pdfPageText(tc) {
    var items = (tc && tc.items) ? tc.items : [];
    var rows = [], i, it, s, x, y, w, h;
    for (i = 0; i < items.length; i++) {
      it = items[i];
      s = it && typeof it.str === 'string' ? it.str : '';
      if (!s.trim()) continue;
      // Tanpa koordinat lengkap -> pakai cara lama (kompatibel dengan stub/pdf sederhana).
      if (!it.transform || it.transform.length < 6) return pdfPageTextLegacy(tc);
      x = Number(it.transform[4]); y = Number(it.transform[5]);
      if (!isFinite(x) || !isFinite(y)) return pdfPageTextLegacy(tc);
      w = Number(it.width); if (!isFinite(w) || w < 0) w = 0;
      h = Math.abs(Number(it.transform[3])); if (!isFinite(h) || h <= 0) h = Number(it.height) || 10;
      rows.push({ str: s, x: x, y: y, w: w, h: h });
    }
    if (!rows.length) return '';
    // Kelompokkan item per baris visual (koordinat y sama) lalu urut kiri->kanan.
    rows.sort(function (a, b) { return (b.y - a.y) || (a.x - b.x); });
    var visual = [], curLine = null;
    for (i = 0; i < rows.length; i++) {
      it = rows[i];
      if (!curLine || Math.abs(it.y - curLine.y) > Math.max(2.4, curLine.h * 0.22)) {
        curLine = { y: it.y, h: it.h, items: [it] };
        visual.push(curLine);
      } else {
        curLine.items.push(it);
        if (it.h > curLine.h) curLine.h = it.h;
      }
    }
    var out = [];
    for (i = 0; i < visual.length; i++) out.push(pdfVisualLineText(visual[i].items));
    return out.join('\n');
  }

  function pdfRenderPageToDataUrl(page, scale) {
    var viewport = page.getViewport({ scale: scale });
    var canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(viewport.width));
    canvas.height = Math.max(1, Math.ceil(viewport.height));
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return page.render({ canvasContext: ctx, viewport: viewport }).promise.then(function () {
      return canvas.toDataURL('image/jpeg', 0.9);
    });
  }

  async function runOcrOnPdf(payload, runId, setStatus) {
    setStatus('Memuat pembaca PDF...');
    var pdfjsLib = await loadPdfJsScript();
    if (state.ocr.runId !== runId) return null;
    try {
      if (pdfjsLib.GlobalWorkerOptions && !pdfjsLib.GlobalWorkerOptions.workerSrc) pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
    } catch (e) { /* abaikan */ }
    var bytes = ocrBase64ToBytes(payload.base64 || '');
    if (!bytes.length) throw new Error('File PDF kosong atau tidak valid.');
    var pdf = null, worker = null;
    try {
      pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
      if (state.ocr.runId !== runId) return null;
      var total = Math.max(1, Number(pdf.numPages) || 1);
      var textPageLimit = Math.min(total, OCR_PDF_MAX_TEXT_PAGES);
      var textParts = [], ocrConfidences = [], ocrPages = 0, textPages = 0, skippedScanned = 0;
      var activeLabel = 'Membaca teks...';
      for (var p = 1; p <= textPageLimit; p++) {
        if (state.ocr.runId !== runId) return null;
        setStatus('Memeriksa halaman ' + p + '/' + total + '...');
        var page = await pdf.getPage(p);
        var tc = await page.getTextContent();
        var pageText = pdfPageText(tc);
        if (pageText.replace(/\s+/g, '').length >= 30) {
          textParts.push(pageText.trim());
          textPages++;
          continue;
        }
        // Pemindaian hanya memeriksa dua halaman pertama PDF.
        if (ocrPages >= OCR_PDF_MAX_PAGES) {
          skippedScanned++;
          continue;
        }
        // Halaman hasil pindai/gambar: render ke kanvas lalu baca dengan Tesseract.
        var T = await loadTesseractScript();
        if (state.ocr.runId !== runId) return null;
        var baseVp = page.getViewport({ scale: 1 });
        var scale = Math.max(2, Math.min(4, OCR_PDF_TARGET_PX / Math.max(1, Number(baseVp.width) || 595)));
        setStatus('Menyiapkan halaman ' + p + '/' + total + '...');
        var dataUrl = await pdfRenderPageToDataUrl(page, scale);
        if (state.ocr.runId !== runId) return null;
        var res;
        activeLabel = 'Membaca teks halaman ' + p + '/' + total;
        if (T && typeof T.createWorker === 'function') {
          if (!worker) {
            worker = await T.createWorker(OCR_LANGS, 1, {
              logger: function (m) {
                if (state.ocr.runId !== runId) return;
                var msg = ocrProgressStatus(m, activeLabel);
                if (msg) setStatus(msg);
              }
            });
            if (state.ocr.runId !== runId) return null;
            // Pertahankan lebar spasi antarkolom & pastikan PSM otomatis (3) agar
            // tabel lampiran terbaca baris per baris (default worker v5 bisa PSM 6).
            if (typeof worker.setParameters === 'function') {
              try { await worker.setParameters({ tessedit_pageseg_mode: '3', preserve_interword_spaces: '1' }); } catch (e) { /* abaikan */ }
              if (state.ocr.runId !== runId) return null;
            }
          }
          setStatus(activeLabel + '...');
          res = await worker.recognize(dataUrl);
        } else {
          setStatus(activeLabel + '...');
          res = await T.recognize(dataUrl, OCR_LANGS, {
            logger: function (m) {
              if (state.ocr.runId !== runId) return;
              var msg = ocrProgressStatus(m, 'Membaca teks halaman ' + p + '/' + total);
              if (msg) setStatus(msg);
            }
          });
        }
        if (state.ocr.runId !== runId) return null;
        var d = (res && res.data) ? res.data : {};
        textParts.push(String(d.text || '').trim());
        var conf = Number(d.confidence);
        if (isFinite(conf) && conf > 0) ocrConfidences.push(conf);
        ocrPages++;
      }
      if (worker) {
        var wk = worker;
        worker = null;
        try { await wk.terminate(); } catch (e) { /* abaikan */ }
      }
      if (state.ocr.runId !== runId) return null;
      var confidence = 100;
      if (ocrConfidences.length) {
        var sum = 0;
        for (var c = 0; c < ocrConfidences.length; c++) sum += ocrConfidences[c];
        confidence = Math.round(sum / ocrConfidences.length);
      }
      var labels = [];
      if (textPages) labels.push('teks PDF terbaca langsung (' + textPages + ' halaman)');
      if (ocrPages) labels.push('OCR ' + ocrPages + ' halaman');
      var skippedText = Math.max(0, total - textPageLimit);
      var note = '';
      if (skippedScanned > 0) {
        var scannedTotal = ocrPages + skippedScanned;
        if (skippedText === 0 && scannedTotal === total) {
          note = 'Hanya ' + ocrPages + ' dari ' + total + ' halaman pertama yang dibaca.';
        } else {
          note = 'Hanya ' + ocrPages + ' dari ' + scannedTotal + ' halaman pindai yang di-OCR (batas ' + OCR_PDF_MAX_PAGES + ' halaman pindai).';
        }
      } else if (skippedText > 0) {
        note = 'Hanya ' + textPageLimit + ' dari ' + total + ' halaman pertama yang dibaca.';
      }
      return {
        text: textParts.join('\n\n'),
        confidence: confidence,
        meta: {
          label: 'Sumber: PDF ' + total + ' halaman' + (labels.length ? ' - ' + labels.join(' + ') : ''),
          note: note,
          kind: 'pdf'
        }
      };
    } finally {
      if (worker) { try { await worker.terminate(); } catch (e) { /* abaikan */ } }
      if (pdf && typeof pdf.destroy === 'function') { try { await pdf.destroy(); } catch (e) { /* abaikan */ } }
    }
  }

  async function runOcrForSurat(payload) {
    if (!payload) return;
    var els = ocrPanelEls();
    var runId = (state.ocr.runId || 0) + 1;
    state.ocr.runId = runId;
    state.ocr.busy = true;
    renderOcrButton(true, true);
    if (els.result) { els.result.classList.add('hidden'); els.result.innerHTML = ''; }
    function setStatus(msg) {
      if (state.ocr.runId === runId && els.status && msg) els.status.textContent = msg;
    }
    try {
      if (!window.BmnOcrParser || typeof window.BmnOcrParser.parseSuratText !== 'function') {
        throw new Error('Modul pembaca teks belum termuat. Muat ulang halaman.');
      }
      var out;
      if (payload.mimeType === 'application/pdf') {
        out = await runOcrOnPdf(payload, runId, setStatus);
        if (!out || state.ocr.runId !== runId) return;
      } else {
        setStatus('Memuat mesin OCR...');
        var T = await loadTesseractScript();
        if (state.ocr.runId !== runId) return;
        var imgUrl = fileToDataUrlPreview(payload);
        if (!imgUrl) throw new Error('Format foto tidak didukung.');
        setStatus('Membaca teks pada foto surat...');
        var result = await T.recognize(imgUrl, OCR_LANGS, {
          logger: function (m) {
            if (state.ocr.runId !== runId) return;
            var msg = ocrProgressStatus(m, 'Membaca teks pada foto surat');
            if (msg) setStatus(msg);
          }
        });
        if (state.ocr.runId !== runId) return;
        var data = (result && result.data) ? result.data : {};
        out = {
          text: String(data.text || ''),
          confidence: Number(data.confidence) || 0,
          meta: { label: 'Sumber: foto surat', kind: 'image' }
        };
      }
      applyOcrResult(out.text || '', Number(out.confidence) || 0, out.meta || null);
    } catch (err) {
      if (state.ocr.runId !== runId) return;
      var msg = (err && err.message) ? err.message : 'Gagal membaca surat.';
      if (els.status) els.status.textContent = msg + ' Anda dapat mengisi data surat secara manual.';
      if (els.result) {
        els.result.innerHTML = '<span class="text-amber-700">OCR gagal: ' + escapeHtml(msg) + '</span>';
        els.result.classList.remove('hidden');
      }
      toast('Scan surat gagal. Silakan isi data secara manual.', 'warning');
    } finally {
      if (state.ocr.runId === runId) {
        state.ocr.busy = false;
        renderOcrButton(false, !!state.addFiles.suratMasuk);
      }
    }
  }

  async function stageSuratFile(file, progress) {
    if (!file) return;
    try {
      if (progress) progress.update('Menyiapkan surat...');
      var payload = await prepareFile(file, true, state.demo);
      clearOcrAutofillFields();
      state.addFiles.suratMasuk = payload;
      renderAddFilePreview('suratMasuk');
      resetOcrPanel();
      saveAddFormDraft();
      if (progress) progress.update('Memulai pemindaian...');
      runOcrForSurat(payload);
    } catch (err) {
      toast(err.message || 'Gagal memproses file.', 'error');
    }
  }

  async function handleAddFilePick(kind, inputEl) {
    var files = inputEl && inputEl.files ? Array.prototype.slice.call(inputEl.files) : [];
    if (inputEl) inputEl.value = '';
    if (!files.length) return;
    var progress = beginFileInputProgress(inputEl, 'Menyiapkan berkas...');
    try {
      if (kind === 'suratMasuk') {
        await stageSuratFile(files[0], progress);
        return;
      }
      if (files.length > 10) throw new Error('Pilih maksimal 10 foto sekaligus.');
      var payloads = [];
      for (var i = 0; i < files.length; i++) payloads.push(await prepareFile(files[i], false, state.demo));
      state.addFiles[kind] = payloads;
      renderAddFilePreview(kind);
      saveAddFormDraft();
      if (progress) progress.update('Berkas siap ditambahkan.');
    } catch (err) {
      toast(err.message || 'Gagal memproses file.', 'error');
    } finally {
      if (progress) progress.finish();
    }
  }

  function renderSenderInstitutionSelect(selectedValue) {
    var select = $('#addPengirimSurat');
    if (!select) return;
    var selected = String(selectedValue || '').trim();
    var institutions = getSenderInstitutionList();
    var options = ['<option value="">— Pilih instansi pengirim —</option>'];
    institutions.forEach(function (name) {
      options.push('<option value="' + escapeAttr(name) + '">' + escapeHtml(name) + '</option>');
    });
    if (selected && institutions.indexOf(selected) === -1) {
      options.push('<option value="' + escapeAttr(selected) + '">' +
        escapeHtml(selected + ' (tersimpan, belum ada di daftar)') + '</option>');
    }
    select.innerHTML = options.join('');
    select.value = selected;
  }

  function openAddModal(item) {
    item = item || null;
    var editMode = !!item;
    var addDraft = editMode ? null : readAddFormDraft();
    var draftFields = addDraft && addDraft.draft.fields ? addDraft.draft.fields : {};
    function draftValue(id, fallback) {
      return Object.prototype.hasOwnProperty.call(draftFields, id) ? String(draftFields[id] || '') : fallback;
    }
    $('#editBmnId').value = editMode ? item.ID : '';
    $('#modalAddTitle').textContent = editMode ? 'Edit BMN Masuk' : 'Tambah BMN Masuk';
    $('#modalAddSubtitle').textContent = editMode
      ? 'Perbarui data BMN masuk. Foto baru akan ditambahkan ke galeri; surat masuk baru mengganti lampiran.'
      : 'Catat transfer BMN dari Kejagung. Satu bidang tujuan bisa berisi banyak barang.';
    $('#addTanggalMasuk').value = editMode ? String(item.TanggalMasuk || '').slice(0, 10) : draftValue('addTanggalMasuk', todayISO());
    $('#addTanggalSurat').value = editMode ? String(item.TanggalSurat || '').slice(0, 10) : draftValue('addTanggalSurat', '');
    $('#addNomorSurat').value = editMode ? (item.NomorSuratMasuk || '') : draftValue('addNomorSurat', '');
    $('#addPerihal').value = editMode ? (item.Perihal || '') : draftValue('addPerihal', '');
    renderSenderInstitutionSelect(editMode ? (item.PengirimSurat || '') : draftValue('addPengirimSurat', ''));
    $('#addTembusan').value = editMode ? (item.TembusanSurat || '') : draftValue('addTembusan', '');
    ['addNomorSurat', 'addTanggalSurat', 'addPerihal', 'addPengirimSurat', 'addTembusan', 'addTanggalMasuk', 'addBidang', 'addKeterangan'].forEach(function (id) {
      var el = $('#' + id);
      if (el) delete el.dataset.ocrAutofill;
    });
    fillBidangSelect($('#addBidang'), '— Pilih Bidang —', editMode ? item.BidangTujuan : draftValue('addBidang', ''), editMode);
    if (!editMode && addDraft && addDraft.draft.autofillFields) {
      Object.keys(addDraft.draft.autofillFields).forEach(function (id) {
        var el = $('#' + id);
        if (el && addDraft.draft.autofillFields[id]) el.dataset.ocrAutofill = '1';
      });
    }

    var container = $('#barangRowsContainer');
    container.innerHTML = '';
    if (editMode) {
      container.appendChild(createBarangRowElement({ nama: item.NamaBarang, merkTipe: item.MerkTipe, jumlah: item.JumlahBarang, satuan: item.Satuan || 'Unit' }));
    } else if (addDraft && Array.isArray(addDraft.draft.barang) && addDraft.draft.barang.length) {
      addDraft.draft.barang.forEach(function (data) {
        var row = createBarangRowElement(data);
        var quantity = row.querySelector('[data-field="jumlah"]');
        if (quantity && data.jumlah !== undefined) quantity.value = String(data.jumlah);
        if (data.ocrAutofill) row.dataset.ocrAutofill = '1';
        container.appendChild(row);
      });
    } else {
      container.appendChild(createBarangRowElement({ nama: '', jumlah: 1, satuan: 'Unit' }));
    }
    $('#addKeterangan').value = editMode ? (item.KeteranganMasuk || '') : draftValue('addKeterangan', '');

    state.addFiles = { suratMasuk: null, fotoBMN: [], existingSurat: null, existingFoto: null };
    if (editMode) {
      var fs = fileInfo(item, 'suratMasuk');
      if (fs && fs.exists) state.addFiles.existingSurat = fs;
      var ff = fileInfo(item, 'fotoBMN');
      if (ff && ff.exists) state.addFiles.existingFoto = ff;
    } else if (addDraft && addDraft.files) {
      state.addFiles.suratMasuk = addDraft.files.suratMasuk || null;
      state.addFiles.fotoBMN = Array.isArray(addDraft.files.fotoBMN) ? addDraft.files.fotoBMN.slice() : [];
    }
    $('#addSuratMasuk').value = '';
    $('#addFotoBMN').value = '';
    renderAddFilePreview('suratMasuk');
    renderAddFilePreview('fotoBMN');
    resetOcrPanel();
    $('#addFormError').classList.add('hidden');
    updateBarangRowsMeta();
    openModal('modalAdd');
    if (addDraft) {
      var fileMetadata = addDraft.draft.attachments || {};
      var missingAttachment = !!(
        (fileMetadata.suratMasuk && (!addDraft.files || !addDraft.files.suratMasuk)) ||
        (Array.isArray(fileMetadata.fotoBMN) && fileMetadata.fotoBMN.length &&
          (!addDraft.files || !addDraft.files.fotoBMN || !addDraft.files.fotoBMN.length))
      );
      toast(missingAttachment
        ? 'Draf surat dipulihkan. Lampiran yang dipilih sebelumnya perlu dipilih ulang.'
        : 'Draf surat yang belum disimpan dipulihkan.', missingAttachment ? 'warning' : 'info');
    }
    refreshIcons();
  }

  function openEditModal(id) {
    var it = findItem(id);
    if (!it) { toast('Data BMN tidak ditemukan.', 'error'); return; }
    openAddModal(it);
  }

  // ------------------------------------------------------------
  // KIRIM KE BIDANG (per surat masuk, 1 BAST per bidang)
  // ------------------------------------------------------------
  function kirimPendingItems() {
    var g = findSuratGroup(state.kirim.suratKey);
    if (!g) return [];
    var out = [];
    (state.kirim.items || []).forEach(function (id) {
      var it = findItem(id);
      if (it && it.Status !== 'Terkirim' && suratKeyOf(it) === g.key) out.push(it);
    });
    return out;
  }

  function kirimAllocationsNow() {
    var k = state.kirim, out = [];
    kirimPendingItems().forEach(function (it) {
      if (k.mode === 'single') {
        out.push({
          id: it.ID,
          bidang: String(k.singleBidang || '').toUpperCase(),
          jumlah: toNumber(it.JumlahBarang),
          item: it
        });
        return;
      }
      (k.allocations[it.ID] || []).forEach(function (allocation) {
        out.push({
          id: it.ID,
          bidang: String(allocation.bidang || '').toUpperCase(),
          jumlah: toNumber(allocation.jumlah),
          item: it,
          key: allocation.key
        });
      });
    });
    return out;
  }

  function kirimDistinctBidangs(allocations) {
    var out = [];
    allocations.forEach(function (allocation) {
      var bidang = allocation.bidang;
      if (bidang && out.indexOf(bidang) === -1) out.push(bidang);
    });
    return out;
  }

  function renderKirimSummary(g) {
    var wrap = $('#kirimSummary');
    if (!wrap) return;
    var pending = kirimPendingItems();
    var totalUnit = 0;
    pending.forEach(function (it) { totalUnit += Math.max(0, toNumber(it.JumlahBarang)); });
    wrap.innerHTML =
      '<div class="flex flex-wrap items-start justify-between gap-2">' +
        '<div class="min-w-0">' +
          '<p class="text-[11px] font-bold text-emerald-700 uppercase tracking-wide mb-1">Surat Masuk yang akan dikirim</p>' +
          '<p class="font-extrabold text-slate-900 break-words">' + escapeHtml(g.nomorSurat || '(Tanpa Nomor Surat)') + '</p>' +
          (g.perihal ? '<p class="text-xs text-slate-600 mt-0.5 break-words">' + escapeHtml(g.perihal) + '</p>' : '') +
          '<p class="text-xs text-slate-600 mt-1">' + escapeHtml(formatNumber(pending.length) + ' jenis barang · ' + formatNumber(totalUnit) + ' unit') +
            (g.sent.length ? ' <span class="text-slate-400">(' + escapeHtml(formatNumber(g.sent.length)) + ' barang sudah terkirim, tidak ikut dikirim)</span>' : '') + '</p>' +
          '<p class="text-[11px] text-slate-500 mt-1 font-mono break-all">' + escapeHtml(g.key) + '</p>' +
        '</div>' +
        '<span class="badge badge-gold shrink-0">' + escapeHtml(formatNumber(pending.length)) + ' barang</span>' +
      '</div>';
  }

  function renderKirimItemRows(items, allocations) {
    var k = state.kirim;
    return items.map(function (it, idx) {
      var target = allocations.filter(function (allocation) { return allocation.id === it.ID; })[0];
      var targetHtml = '';
      if (k.mode === 'single') {
        targetHtml = target && target.bidang
          ? '<span class="badge badge-blue max-w-full truncate">' + escapeHtml(target.bidang) + ' · ' + escapeHtml(bidangNamaOf(target.bidang)) + '</span>'
          : '<span class="text-[11px] text-amber-600 font-semibold">Pilih bidang tujuan di atas</span>';
      } else {
        var parts = k.allocations[it.ID] || [];
        var total = Math.max(0, toNumber(it.JumlahBarang));
        var allocated = 0;
        parts.forEach(function (part) { allocated += Math.max(0, toNumber(part.jumlah)); });
        var rowsHtml = parts.map(function (part, partIndex) {
          var key = String(part.key);
          return '<div class="grid grid-cols-[minmax(0,1fr)_6.5rem_auto] items-end gap-2 rounded-lg bg-white p-2 border border-slate-200">' +
            '<div class="min-w-0">' +
              '<label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1" for="kirimBidang_' + escapeAttr(it.ID) + '_' + escapeAttr(key) + '">Bidang ' + (partIndex + 1) + '</label>' +
              '<select id="kirimBidang_' + escapeAttr(it.ID) + '_' + escapeAttr(key) + '" class="field !py-1.5 !text-xs" data-kirim-allocation-field="' + escapeAttr(it.ID) + '" data-allocation-key="' + escapeAttr(key) + '">' +
                bidangOptionsHtml(part.bidang || '', '— Pilih Bidang —', true) +
              '</select>' +
            '</div>' +
            '<div>' +
              '<label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1" for="kirimJumlah_' + escapeAttr(it.ID) + '_' + escapeAttr(key) + '">Jumlah unit</label>' +
              '<input id="kirimJumlah_' + escapeAttr(it.ID) + '_' + escapeAttr(key) + '" type="number" min="1" max="' + escapeAttr(total) + '" step="1" class="field !py-1.5 !text-xs text-right" data-kirim-allocation-quantity="' + escapeAttr(it.ID) + '" data-allocation-key="' + escapeAttr(key) + '" value="' + escapeAttr(part.jumlah) + '">' +
            '</div>' +
            (parts.length > 1
              ? '<button type="button" class="btn btn-outline btn-sm !px-2 !py-1.5" data-kirim-remove-allocation="' + escapeAttr(it.ID) + '" data-allocation-key="' + escapeAttr(key) + '" aria-label="Hapus bidang ' + (partIndex + 1) + '">Hapus</button>'
              : '<span></span>') +
          '</div>';
        }).join('');
        var canAdd = parts.some(function (part) { return toNumber(part.jumlah) > 1; });
        targetHtml =
          '<div class="space-y-2">' + rowsHtml +
            '<button type="button" class="btn btn-outline btn-sm" data-kirim-add-allocation="' + escapeAttr(it.ID) + '"' + (canAdd ? '' : ' disabled') + '>+ Tambah Bidang lain</button>' +
            '<p class="text-[10px] ' + (allocated === total ? 'text-slate-500' : 'text-amber-700 font-semibold') + '">Dialokasikan ' + escapeHtml(formatNumber(allocated)) + ' dari ' + escapeHtml(formatNumber(total)) + ' ' + escapeHtml(it.Satuan || 'Unit') + '</p>' +
          '</div>';
      }
      return '<div class="rounded-xl border border-slate-200 bg-white p-2.5 flex flex-col gap-2 min-w-0" data-kirim-item="' + escapeAttr(it.ID) + '">' +
        '<div class="min-w-0 flex-1">' +
          '<p class="text-xs font-bold text-slate-800 break-words">' + (idx + 1) + '. ' + escapeHtml(it.NamaBarang) + '</p>' +
          '<p class="text-[11px] text-slate-500 break-all">' + escapeHtml(it.ID) + ' · <b>' + escapeHtml(formatNumber(it.JumlahBarang) + ' ' + (it.Satuan || 'Unit')) + '</b></p>' +
        '</div>' +
        '<div class="min-w-0">' + targetHtml + '</div>' +
      '</div>';
    }).join('');
  }

  function renderKirimBastSection(bidang, bidItems) {
    var cfg = ensureKirimBastState(bidang);
    var idBid = String(bidang || '').toUpperCase();
    var bidangData = getBidangByKode(idBid);
    var fieldDrafts = (state.kirim.bastDrafts || []).filter(function (draft) {
      return String(draft.bidang || '').toUpperCase() === idBid;
    });
    var fieldDraft = fieldDrafts.length ? fieldDrafts[fieldDrafts.length - 1] : null;
    var itemIds = {}, unitTotal = 0;
    var names = bidItems.map(function (allocation) {
      var it = allocation.item;
      itemIds[it.ID] = true;
      unitTotal += allocation.jumlah;
      return formatNumber(allocation.jumlah) + ' ' + (it.Satuan || 'Unit') + ' ' + it.NamaBarang;
    }).join(', ');
    var kindCount = Object.keys(itemIds).length;
    var descriptionsHtml = bidItems.map(function (allocation, index) {
      var item = allocation.item;
      var itemId = String(item.ID || '');
      var descriptions = cfg.keteranganBarang || {};
      var value = Object.prototype.hasOwnProperty.call(descriptions, itemId)
        ? descriptions[itemId]
        : item.KeteranganBAST;
      return '<div class="min-w-0">' +
        '<label class="label" for="kirimKeteranganBarang_' + escapeAttr(idBid) + '_' + escapeAttr(itemId) + '">Keterangan barang ' + (index + 1) + ' · ' + escapeHtml(item.NamaBarang) + '</label>' +
        '<textarea id="kirimKeteranganBarang_' + escapeAttr(idBid) + '_' + escapeAttr(itemId) + '" rows="2" class="field" data-bast-bidang="' + escapeAttr(idBid) + '" data-bast-item-id="' + escapeAttr(itemId) + '" maxlength="1000" placeholder="Keterangan kondisi atau rincian barang (opsional)">' + escapeHtml(value || '') + '</textarea>' +
      '</div>';
    }).join('');
    return '<section class="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-3.5 min-w-0" data-bast-bidang="' + escapeAttr(idBid) + '">' +
      '<div class="flex flex-wrap items-start justify-between gap-2 mb-3">' +
        '<div class="min-w-0">' +
          '<p class="text-sm font-extrabold text-slate-900 break-words">BAST Bidang ' + escapeHtml(idBid) + ' — ' + escapeHtml(bidangNamaOf(idBid) || '-') + '</p>' +
          '<p class="text-[11px] text-slate-600 mt-0.5 break-words">Pihak Kedua: <span class="font-semibold">' + escapeHtml(bidangData && bidangData.NamaKasi || 'Nama Kasi belum diatur') + '</span></p>' +
          '<p class="text-[11px] text-slate-500 mt-0.5 break-words">Barang untuk bidang ini: ' + escapeHtml(formatNumber(kindCount)) + ' jenis · ' + escapeHtml(formatNumber(unitTotal)) + ' unit: ' + escapeHtml(names) + '</p>' +
        '</div>' +
        '<div class="flex items-center gap-2 shrink-0">' +
          '<span class="badge badge-green">1 BAST</span>' +
          '<button type="button" class="btn btn-outline btn-sm" data-generate-bast-for="' + escapeAttr(idBid) + '" aria-label="Buat draf BAST bidang ' + escapeAttr(idBid) + '">' +
            icon('file-plus-2', 'w-4 h-4') + '<span>Buat BAST</span>' +
          '</button>' +
        '</div>' +
      '</div>' +
      (fieldDraft
        ? '<div class="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900" id="kirimBastDraftLink_' + escapeAttr(idBid) + '">' +
            '<a class="font-bold underline" href="' + escapeAttr(fieldDraft.url) + '" target="_blank" rel="noopener noreferrer">Buka draf BAST bidang ' + escapeHtml(idBid) + '</a>' +
            '<p class="mt-1">Jika barang, keterangan, atau tanggal berubah, buat ulang draf bidang ini sebelum mengirim.</p>' +
          '</div>'
        : '') +
      '<div class="space-y-3 mb-3">' +
        '<p class="text-[11px] text-slate-500">Keterangan per barang ini akan otomatis mengisi kolom Keterangan pada tabel BAST.</p>' +
        descriptionsHtml +
      '</div>' +
      '<div class="grid sm:grid-cols-2 gap-3">' +
        '<div class="min-w-0">' +
          '<label class="label" for="kirimTanggalBast_' + escapeAttr(idBid) + '">Tanggal BAST <span class="text-red-500">*</span></label>' +
          '<input id="kirimTanggalBast_' + escapeAttr(idBid) + '" type="date" class="field" data-bast-field="tanggalBAST" data-bast-bidang="' + escapeAttr(idBid) + '" value="' + escapeAttr(cfg.tanggalBAST || '') + '">' +
        '</div>' +
        '<div class="min-w-0">' +
          '<label class="label" for="kirimNomorBast_' + escapeAttr(idBid) + '">Nomor BAST</label>' +
          '<input id="kirimNomorBast_' + escapeAttr(idBid) + '" type="text" class="field" data-bast-field="nomorBAST" data-bast-bidang="' + escapeAttr(idBid) + '" maxlength="120" autocomplete="off" placeholder="Contoh: BA-01/KP.01/2026" value="' + escapeAttr(cfg.nomorBAST || '') + '">' +
        '</div>' +
        '<div class="sm:col-span-2 min-w-0">' +
          '<label class="label" for="kirimPenerima_' + escapeAttr(idBid) + '">Penerima Bidang</label>' +
          '<input id="kirimPenerima_' + escapeAttr(idBid) + '" type="text" class="field" data-bast-field="penerimaBidang" data-bast-bidang="' + escapeAttr(idBid) + '" maxlength="120" autocomplete="off" placeholder="Nama penerima / pejabat bidang" value="' + escapeAttr(cfg.penerimaBidang || '') + '">' +
        '</div>' +
        '<div class="min-w-0">' +
          '<label class="label">BAST bertanda tangan <span class="text-slate-400 font-medium">(opsional · foto/PDF)</span></label>' +
          '<label class="file-drop" for="kirimSuratBast_' + escapeAttr(idBid) + '">' +
            icon('file-badge-2', 'w-5 h-5 text-brand shrink-0') +
            '<span class="text-xs text-slate-600 leading-snug"><span class="font-bold text-slate-800 block">Pilih BAST e-Sign bidang ' + escapeHtml(idBid) + '</span>JPG, PNG, WEBP, atau PDF maks 6 MB</span>' +
          '</label>' +
          '<input id="kirimSuratBast_' + escapeAttr(idBid) + '" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" class="hidden" data-bast-file="suratBAST" data-bast-bidang="' + escapeAttr(idBid) + '">' +
          '<div id="kirimSuratPreview_' + escapeAttr(idBid) + '" class="file-preview"></div>' +
        '</div>' +
        '<div class="min-w-0">' +
          '<label class="label">Foto Serah Terima <span class="text-slate-400 font-medium">(opsional · foto)</span></label>' +
          '<label class="file-drop" for="kirimFotoSerah_' + escapeAttr(idBid) + '">' +
            icon('camera', 'w-5 h-5 text-brand shrink-0') +
            '<span class="text-xs text-slate-600 leading-snug"><span class="font-bold text-slate-800 block">Pilih foto serah terima bidang ' + escapeHtml(idBid) + '</span>JPG, PNG, atau WEBP maks 6 MB</span>' +
          '</label>' +
          '<input id="kirimFotoSerah_' + escapeAttr(idBid) + '" type="file" accept="image/jpeg,image/png,image/webp" class="hidden" data-bast-file="fotoSerahTerima" data-bast-bidang="' + escapeAttr(idBid) + '">' +
          '<div id="kirimFotoPreview_' + escapeAttr(idBid) + '" class="file-preview"></div>' +
        '</div>' +
        '<div class="sm:col-span-2 min-w-0">' +
          '<label class="label" for="kirimCatatan_' + escapeAttr(idBid) + '">Catatan Serah Terima</label>' +
          '<textarea id="kirimCatatan_' + escapeAttr(idBid) + '" rows="2" class="field" data-bast-field="catatanSerahTerima" data-bast-bidang="' + escapeAttr(idBid) + '" maxlength="1000" placeholder="Catatan tambahan (opsional)">' + escapeHtml(cfg.catatanSerahTerima || '') + '</textarea>' +
        '</div>' +
      '</div>' +
    '</section>';
  }

  function renderKirimForm() {
    var k = state.kirim;
    var items = kirimPendingItems();
    var allocations = kirimAllocationsNow();
    var radioSingle = $('#kirimModeSingle'), radioMulti = $('#kirimModeMulti');
    if (radioSingle) radioSingle.checked = k.mode !== 'multi';
    if (radioMulti) radioMulti.checked = k.mode === 'multi';
    var singleWrap = $('#kirimSingleWrap');
    if (singleWrap) singleWrap.classList.toggle('hidden', k.mode === 'multi');
    var selSingle = $('#kirimSingleBidang');
    if (selSingle) {
      selSingle.innerHTML = bidangOptionsHtml(k.singleBidang, '— Pilih Bidang Tujuan —', false);
      selSingle.value = k.singleBidang || '';
    }
    var list = $('#kirimItemsList');
    if (list) list.innerHTML = renderKirimItemRows(items, allocations);
    var totalUnit = 0;
    items.forEach(function (it) { totalUnit += Math.max(0, toNumber(it.JumlahBarang)); });
    var meta = $('#kirimItemMeta');
    if (meta) meta.textContent = items.length + ' jenis · ' + formatNumber(totalUnit) + ' unit';

    var bidangs = kirimDistinctBidangs(allocations);
    var badge = $('#kirimBastCountBadge');
    if (badge) badge.textContent = bidangs.length ? bidangs.length + ' BAST' : '— BAST';
    var wrap = $('#kirimBastSections');
    var empty = $('#kirimBastEmpty');
    if (!bidangs.length) {
      if (wrap) wrap.innerHTML = '';
      if (empty) empty.classList.remove('hidden');
    } else {
      if (empty) empty.classList.add('hidden');
      if (wrap) {
        wrap.innerHTML = bidangs.map(function (bidang) {
          var bidItems = allocations.filter(function (allocation) { return allocation.bidang === bidang; });
          return renderKirimBastSection(bidang, bidItems);
        }).join('');
      }
      bidangs.forEach(function (bidang) {
        renderBastFilePreview(bidang, 'suratBAST');
        renderBastFilePreview(bidang, 'fotoSerahTerima');
      });
    }
    refreshIcons();
  }

  function addDraftFileMetadata(file) {
    return file ? { nama: String(file.nama || ''), mimeType: String(file.mimeType || '') } : null;
  }

  function saveAddFormDraft() {
    var modal = $('#modalAdd');
    if (!modal || !modal.classList.contains('open') || $('#editBmnId').value) return;
    var fields = {};
    ['addTanggalMasuk', 'addTanggalSurat', 'addNomorSurat', 'addPerihal', 'addPengirimSurat', 'addTembusan', 'addBidang', 'addKeterangan'].forEach(function (id) {
      var el = $('#' + id);
      fields[id] = el ? String(el.value || '') : '';
    });
    var autofillFields = {};
    Object.keys(fields).forEach(function (id) {
      var el = $('#' + id);
      if (el && el.dataset.ocrAutofill === '1') autofillFields[id] = true;
    });
    var rows = $$('.barang-row-card', $('#barangRowsContainer')).map(function (row) {
      function value(field) {
        var el = row.querySelector('[data-field="' + field + '"]');
        return el ? String(el.value || '') : '';
      }
      return {
        nama: value('nama'),
        jumlah: value('jumlah'),
        satuan: value('satuan') || 'Unit',
        merkTipe: value('merkTipe'),
        ocrAutofill: row.dataset.ocrAutofill === '1'
      };
    });
    var fotoFiles = Array.isArray(state.addFiles.fotoBMN)
      ? state.addFiles.fotoBMN.slice()
      : (state.addFiles.fotoBMN ? [state.addFiles.fotoBMN] : []);
    var draft = {
      updatedAt: Date.now(),
      fields: fields,
      autofillFields: autofillFields,
      barang: rows,
      attachments: {
        suratMasuk: addDraftFileMetadata(state.addFiles.suratMasuk),
        fotoBMN: fotoFiles.map(addDraftFileMetadata)
      }
    };
    addDraftMemory = {
      draft: draft,
      files: {
        suratMasuk: state.addFiles.suratMasuk || null,
        fotoBMN: fotoFiles
      }
    };
    persistFormDraftMap(LS_ADD_FORM_DRAFT, { add: draft });
  }

  function readAddFormDraft() {
    var stored = readFormDraftMap(LS_ADD_FORM_DRAFT).add || null;
    if (addDraftMemory && (!stored || Number(addDraftMemory.draft.updatedAt) >= Number(stored.updatedAt || 0))) {
      return { draft: addDraftMemory.draft, files: addDraftMemory.files };
    }
    return stored ? { draft: stored, files: null } : null;
  }

  function clearAddFormDraft() {
    addDraftMemory = null;
    persistFormDraftMap(LS_ADD_FORM_DRAFT, { add: { deleted: true, updatedAt: Date.now() } });
  }

  function saveKirimFormDraft() {
    var current = state.kirim;
    var suratKey = String(current && current.suratKey || '');
    if (!suratKey) return;
    kirimDraftMemory[suratKey] = current;
    var saved = {
      suratKey: suratKey,
      updatedAt: Date.now(),
      mode: current.mode === 'multi' ? 'multi' : 'single',
      singleBidang: String(current.singleBidang || ''),
      items: (current.items || []).map(String),
      allocations: current.allocations || {},
      nextAllocationKey: Number(current.nextAllocationKey) || 1,
      bast: {},
      bastDrafts: (current.bastDrafts || []).map(function (draft) {
        return {
          bidang: String(draft.bidang || ''),
          url: String(draft.url || ''),
          id: String(draft.id || ''),
          nama: String(draft.nama || '')
        };
      })
    };
    Object.keys(current.bast || {}).forEach(function (bidang) {
      var cfg = current.bast[bidang] || {};
      saved.bast[bidang] = {
        tanggalBAST: String(cfg.tanggalBAST || ''),
        nomorBAST: String(cfg.nomorBAST || ''),
        penerimaBidang: String(cfg.penerimaBidang || ''),
        catatanSerahTerima: String(cfg.catatanSerahTerima || ''),
        keteranganBarang: cfg.keteranganBarang || {}
      };
    });
    var drafts = readFormDraftMap(LS_KIRIM_FORM_DRAFTS);
    drafts[suratKey] = saved;
    persistFormDraftMap(LS_KIRIM_FORM_DRAFTS, drafts);
  }

  function clearKirimFormDraft(suratKey) {
    var key = String(suratKey || '');
    if (!key) return;
    delete kirimDraftMemory[key];
    var drafts = readFormDraftMap(LS_KIRIM_FORM_DRAFTS);
    drafts[key] = { deleted: true, updatedAt: Date.now() };
    persistFormDraftMap(LS_KIRIM_FORM_DRAFTS, drafts);
  }

  function restoreKirimFormDraft(suratKey, pending) {
    var key = String(suratKey || '');
    var saved = kirimDraftMemory[key] || readFormDraftMap(LS_KIRIM_FORM_DRAFTS)[key];
    if (!saved || String(saved.suratKey || '') !== key) return null;
    var currentIds = (pending || []).map(function (item) { return String(item.ID); }).sort();
    var savedIds = Array.isArray(saved.items) ? saved.items.map(String).sort() : [];
    if (currentIds.length !== savedIds.length ||
        currentIds.some(function (id, index) { return id !== savedIds[index]; })) {
      clearKirimFormDraft(key);
      return null;
    }

    var allocations = {};
    var nextAllocationKey = Number(saved.nextAllocationKey) || 1;
    (pending || []).forEach(function (item) {
      var parts = saved.allocations && saved.allocations[item.ID];
      allocations[item.ID] = Array.isArray(parts) && parts.length
        ? parts.map(function (part) {
            var allocationKey = String(part && part.key || nextAllocationKey++);
            var numericKey = Number(allocationKey);
            if (isFinite(numericKey)) nextAllocationKey = Math.max(nextAllocationKey, numericKey + 1);
            return {
              key: allocationKey,
              bidang: String(part && part.bidang || '').toUpperCase(),
              jumlah: part && part.jumlah !== undefined ? part.jumlah : Number(item.JumlahBarang)
            };
          })
        : [{ key: String(nextAllocationKey++), bidang: bidangKodeOf(item.BidangTujuan), jumlah: toNumber(item.JumlahBarang) }];
    });

    var bast = {};
    Object.keys(saved.bast || {}).forEach(function (bidang) {
      var cfg = saved.bast[bidang] || {};
      bast[String(bidang).toUpperCase()] = {
        tanggalBAST: String(cfg.tanggalBAST || ''),
        nomorBAST: String(cfg.nomorBAST || ''),
        penerimaBidang: String(cfg.penerimaBidang || ''),
        catatanSerahTerima: String(cfg.catatanSerahTerima || ''),
        keteranganBarang: cfg.keteranganBarang && typeof cfg.keteranganBarang === 'object' ? cfg.keteranganBarang : {},
        suratBAST: cfg.suratBAST || null,
        fotoSerahTerima: cfg.fotoSerahTerima || null
      };
    });

    return {
      suratKey: key,
      mode: saved.mode === 'multi' ? 'multi' : 'single',
      singleBidang: String(saved.singleBidang || '').toUpperCase(),
      items: (pending || []).map(function (item) { return String(item.ID); }),
      allocations: allocations,
      nextAllocationKey: nextAllocationKey,
      bast: bast,
      bastDrafts: Array.isArray(saved.bastDrafts) ? saved.bastDrafts : []
    };
  }

  function saveReplyFormDraft(suratId) {
    var key = String(suratId || $('#balasanSuratId').value || '');
    if (!key) return;
    var draft = {
      updatedAt: Date.now(),
      nomor: $('#balasanNomor').value,
      tanggal: $('#balasanTanggal').value,
      pengirim: $('#balasanPengirim').value,
      kota: $('#balasanKota').value
    };
    replyDraftMemory[key] = draft;
    var drafts = readFormDraftMap(LS_REPLY_FORM_DRAFTS);
    drafts[key] = draft;
    persistFormDraftMap(LS_REPLY_FORM_DRAFTS, drafts);
  }

  function readReplyFormDraft(suratId) {
    var key = String(suratId || '');
    return replyDraftMemory[key] || readFormDraftMap(LS_REPLY_FORM_DRAFTS)[key] || null;
  }

  function clearReplyFormDraft(suratId) {
    var key = String(suratId || '');
    if (!key) return;
    delete replyDraftMemory[key];
    var drafts = readFormDraftMap(LS_REPLY_FORM_DRAFTS);
    drafts[key] = { deleted: true, updatedAt: Date.now() };
    persistFormDraftMap(LS_REPLY_FORM_DRAFTS, drafts);
  }

  function renderBalasanDocResult(suratId, message, url) {
    var result = $('#balasanDocResult');
    if (!result) return;
    var link = url
      ? ' <a class="font-bold underline break-all" href="' + escapeAttr(url) + '" target="_blank" rel="noopener">Buka Google Docs</a>.'
      : '';
    var group = findSuratGroup(suratId);
    var sendButton = group && group.pending.length
      ? ' <button type="button" class="btn btn-gold btn-sm mt-2" data-send-after-reply="' + escapeAttr(suratId) + '">' +
          icon('send', 'w-3.5 h-3.5') + '<span>Kirim ke Bidang</span></button>'
      : '';
    result.innerHTML = '<div>' + escapeHtml(message) + link + '</div>' + sendButton;
    result.classList.remove('hidden');
    refreshIcons();
  }

  function openKirimModalBySurat(key) {
    var g = findSuratGroup(key);
    if (!g) { toast('Data surat masuk tidak ditemukan.', 'error'); return; }
    if (!g.pending.length) { toast('Semua BMN pada surat ini sudah dikirim ke bidang.', 'info'); return; }
    var pending = g.pending.slice();
    var allocations = {}, nextAllocationKey = 1;
    pending.forEach(function (it) {
      allocations[it.ID] = [{
        key: String(nextAllocationKey++),
        bidang: bidangKodeOf(it.BidangTujuan),
        jumlah: toNumber(it.JumlahBarang)
      }];
    });
    var firstBidang = bidangKodeOf(pending[0].BidangTujuan);
    var allSame = pending.every(function (it) { return bidangKodeOf(it.BidangTujuan) === firstBidang; });
    var restoredDraft = restoreKirimFormDraft(g.key, pending);
    state.kirim = restoredDraft || {
      suratKey: g.key,
      mode: 'single',
      singleBidang: allSame ? firstBidang : '',
      items: pending.map(function (it) { return it.ID; }),
      allocations: allocations,
      nextAllocationKey: nextAllocationKey,
      bast: {},
      bastDrafts: []
    };
    if (restoredDraft) toast('Isian Kirim ke Bidang yang tersimpan dipulihkan.', 'info');
    renderKirimSummary(g);
    var errEl = $('#kirimFormError');
    if (errEl) errEl.classList.add('hidden');
    renderKirimForm();
    openModal('modalKirim');
    refreshIcons();
  }

  function openKirimModal(item) {
    if (!item) return;
    if (typeof item === 'string') { openKirimModalBySurat(item); return; }
    openKirimModalBySurat(suratKeyOf(item));
  }

  function openSuratBalasanModal(key) {
    var g = findSuratGroup(key);
    if (!g) { toast('Data surat masuk tidak ditemukan.', 'error'); return; }
    var first = g.items[0] || {};
    var savedDraft = readReplyFormDraft(g.key);
    state.suratBalasan.suratKey = g.key;
    $('#balasanSuratId').value = g.key;
    $('#balasanNomor').value = savedDraft ? String(savedDraft.nomor || '') : (first.SuratBalasanNomor || '');
    $('#balasanTanggal').value = savedDraft ? String(savedDraft.tanggal || '') : (first.SuratBalasanTanggal || todayISO());
    $('#balasanPengirim').value = savedDraft ? String(savedDraft.pengirim || '') : (first.PengirimSurat || '');
    $('#balasanKota').value = savedDraft ? String(savedDraft.kota || '') : 'Jakarta';
    $('#balasanFormError').classList.add('hidden');
    var submit = $('#btnSubmitBalasan');
    if (first.SuratBalasanUrl || first.SuratBalasanId) {
      var fi = fileInfo(first, 'suratBalasan');
      renderBalasanDocResult(g.key, 'Draf saat ini:', fi.url || ('https://drive.google.com/file/d/' + encodeURIComponent(fi.id) + '/view'));
      $('#balasanDocResult').insertAdjacentHTML('beforeend', '<p class="text-xs mt-1">Membuat ulang akan mengganti draf dan menghapus versi tanda tangan yang lama.</p>');
      submit.innerHTML = icon('refresh-cw', 'w-4 h-4') + '<span>Buat Ulang Google Docs</span>';
    } else {
      $('#balasanDocResult').innerHTML = '';
      $('#balasanDocResult').classList.add('hidden');
      submit.innerHTML = icon('file-plus-2', 'w-4 h-4') + '<span>Buat Google Docs</span>';
    }
    openModal('modalSuratBalasan');
    refreshIcons();
  }

  function findReplyItem(items, suratId, number) {
    var wantedNumber = String(number || '').trim();
    for (var i = 0; i < (items || []).length; i++) {
      var item = items[i] || {};
      if (String(item.SuratId || '') !== String(suratId || '')) continue;
      if (!item.SuratBalasanId && !item.SuratBalasanUrl) continue;
      if (wantedNumber && String(item.SuratBalasanNomor || '').trim() !== wantedNumber) continue;
      return item;
    }
    return null;
  }

  async function recoverReplyAfterNetworkError(suratId, number) {
    var result = { item: null, failure: null, readError: null };
    try {
      await loadData();
      result.item = findReplyItem(state.items, suratId, number);
    } catch (err) {
      result.readError = err;
    }
    if (result.item) return result;

    try {
      var response = await api('listLogs', {});
      var username = state.user ? String(state.user.username || '') : '';
      var cutoff = Date.now() - 5 * 60 * 1000;
      (response.logs || []).some(function (log) {
        if (log.aksi !== 'GAGAL_SURAT_BALASAN' || String(log.refId || '') !== String(suratId || '')) return false;
        if (username && String(log.username || '') !== username) return false;
        var timestamp = Date.parse(log.timestamp || '');
        if (!isFinite(timestamp) || timestamp < cutoff) return false;
        result.failure = log;
        return true;
      });
    } catch (err) {
      if (!result.readError) result.readError = err;
    }
    return result;
  }

  async function handleSuratBalasanSubmit(ev) {
    ev.preventDefault();
    var errEl = $('#balasanFormError');
    errEl.classList.add('hidden');
    var suratId = $('#balasanSuratId').value;
    var number = $('#balasanNomor').value.trim();
    var date = $('#balasanTanggal').value;
    var sender = $('#balasanPengirim').value.trim();
    if (!number) return showFormError(errEl, 'Nomor Surat Balasan resmi wajib diisi.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return showFormError(errEl, 'Tanggal Surat Balasan wajib diisi.');
    if (!sender) return showFormError(errEl, 'Satker pengirim wajib diperiksa dan diisi.');
    var btn = $('#btnSubmitBalasan');
    var html = btn.innerHTML;
    var generated = false;
    var previousReply = findReplyItem(state.items, suratId, '');
    var previousReplyRef = previousReply ? String(previousReply.SuratBalasanId || previousReply.SuratBalasanUrl || '') : '';
    setBtnBusy(btn, true, 'Membuat Google Docs...');
    try {
      var res = await api('generateSuratBalasan', {
        suratId: suratId,
        nomorSuratBalasan: number,
        tanggalSuratBalasan: date,
        pengirimSurat: sender,
        kotaPengirim: $('#balasanKota').value.trim()
      });
      generated = true;
      var file = res && res.document ? res.document : {};
      var url = file.url || (file.id ? 'https://drive.google.com/file/d/' + encodeURIComponent(file.id) + '/view' : '');
      renderBalasanDocResult(suratId, url
        ? 'Surat Balasan berhasil dibuat:'
        : 'Surat Balasan berhasil dibuat. Muat ulang data untuk memeriksa tautan dokumennya.', url);
      btn.innerHTML = icon('refresh-cw', 'w-4 h-4') + '<span>Buat Ulang Google Docs</span>';
      toast('Surat Balasan berhasil dibuat.', 'success');
      try {
        await loadData();
        renderAll();
        clearReplyFormDraft(suratId);
      } catch (refreshErr) {
        if (refreshErr && refreshErr.code === 'AUTH') {
          toast('Surat Balasan sudah dibuat. Masuk kembali untuk memeriksa hasilnya.', 'warning');
          handleSessionExpired();
        } else {
          showFormError(errEl, 'Surat Balasan sudah dibuat, tetapi data belum dapat diperbarui. Muat ulang dan periksa draf sebelum mencoba membuat ulang.');
        }
      }
    } catch (err) {
      if (generated) {
        showFormError(errEl, 'Surat Balasan sudah dibuat, tetapi tampilan belum dapat diperbarui. Muat ulang dan periksa draf sebelum mencoba membuat ulang.');
      } else if (err && err.code === 'NETWORK') {
        var recovery = await recoverReplyAfterNetworkError(suratId, number);
        var savedReply = recovery.item;
        var savedReplyRef = savedReply ? String(savedReply.SuratBalasanId || savedReply.SuratBalasanUrl || '') : '';
        if (savedReply && savedReplyRef !== previousReplyRef) {
          generated = true;
          var savedFile = fileInfo(savedReply, 'suratBalasan');
          var savedUrl = savedFile.url || ('https://drive.google.com/file/d/' + encodeURIComponent(savedFile.id) + '/view');
          renderBalasanDocResult(suratId, 'Surat Balasan sudah tersimpan. Respons pembuatan sempat terputus.', savedUrl);
          btn.innerHTML = icon('refresh-cw', 'w-4 h-4') + '<span>Buat Ulang Google Docs</span>';
          renderAll();
          clearReplyFormDraft(suratId);
          toast('Surat Balasan ditemukan tersimpan di server.', 'success');
        } else if (recovery.failure) {
          showFormError(errEl, 'Server mencatat kegagalan pembuatan (' + String(recovery.failure.detail || '').slice(0, 500) + '). Perbaiki penyebabnya sebelum mencoba lagi.');
        } else if (savedReply && savedReplyRef === previousReplyRef) {
          var currentFile = fileInfo(savedReply, 'suratBalasan');
          var currentUrl = currentFile.url || ('https://drive.google.com/file/d/' + encodeURIComponent(currentFile.id) + '/view');
          showFormError(errEl, 'Server belum mengonfirmasi draf baru. Draf yang sudah tersimpan masih tersedia: ' + currentUrl + '. Jangan buat ulang sebelum memeriksa dokumen tersebut.');
        } else if (recovery.readError && recovery.readError.code === 'AUTH') {
          handleSessionExpired();
          toast('Sesi Anda berakhir saat memeriksa status Surat Balasan. Masuk kembali sebelum melanjutkan.', 'warning');
        } else {
          showFormError(errEl, 'Koneksi terputus dan server belum mengonfirmasi hasil pembuatan. Jangan klik Buat Ulang dulu. Periksa Log Aktivitas dan folder Surat Balasan di Drive sebelum mencoba kembali.' +
            (recovery.readError ? ' Pemeriksaan status juga gagal: ' + String(recovery.readError.message || 'server tidak merespons').slice(0, 180) : ''));
        }
      } else {
        handleApiError(err, errEl);
      }
    } finally {
      if (!generated) btn.innerHTML = html;
      btn.disabled = false;
      refreshIcons();
    }
  }

  async function handleDetailUploadChange(inputEl) {
    if (!inputEl) return;
    var photoSurat = inputEl.getAttribute('data-photo-upload');
    var signedKind = inputEl.getAttribute('data-signed-upload');
    var suratId = inputEl.getAttribute('data-surat') || '';
    var bidang = inputEl.getAttribute('data-bidang') || '';
    var documentId = inputEl.getAttribute('data-document-id') || '';
    var files = inputEl.files ? Array.prototype.slice.call(inputEl.files) : [];
    inputEl.value = '';
    if (!files.length) return;
    var progress = beginFileInputProgress(inputEl, 'Menyiapkan berkas...');
    try {
      if (photoSurat) {
        if (files.length > 10) throw new Error('Pilih maksimal 10 foto sekaligus.');
        var photoPayloads = [];
        for (var i = 0; i < files.length; i++) photoPayloads.push(await prepareFile(files[i], false, state.demo));
        if (progress) progress.update('Mengunggah foto...');
        await api('addFotoBMN', { suratId: photoSurat, files: photoPayloads });
        toast(photoPayloads.length + ' foto BMN berhasil ditambahkan ke folder sesuai Perihal.', 'success');
      } else if (signedKind) {
        var file = await prepareFile(files[0], true, state.demo);
        if (progress) progress.update('Mengunggah e-Sign...');
        await api('uploadSignedDocument', {
          suratId: suratId,
          kind: signedKind,
          bidang: bidang,
          documentId: documentId,
          file: file
        });
        toast('Dokumen bertanda tangan berhasil diunggah.', 'success');
      } else {
        return;
      }
      if (progress) progress.update('Memuat data terbaru...');
      await loadData();
      renderAll();
      renderDetailSurat(suratId || photoSurat);
    } catch (err) {
      toast((err && err.message) ? err.message : 'Gagal mengunggah file.', 'error');
    } finally {
      if (progress) progress.finish();
    }
  }

  function handleKirimInput(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    var k = state.kirim;
    var allocationId = t.getAttribute('data-kirim-allocation-quantity');
    var allocationKey = t.getAttribute('data-allocation-key');
    if (allocationId && allocationKey) {
      (k.allocations[allocationId] || []).forEach(function (part) {
        if (String(part.key) === allocationKey) part.jumlah = t.value === '' ? 0 : Number(t.value);
      });
      return;
    }
    var bidang = t.getAttribute('data-bast-bidang');
    var field = t.getAttribute('data-bast-field');
    var itemId = t.getAttribute('data-bast-item-id');
    if (!bidang) return;
    var cfg = ensureKirimBastState(bidang);
    if (itemId) {
      if (cfg) cfg.keteranganBarang[itemId] = t.value;
      return;
    }
    if (!field) return;
    if (cfg) cfg[field] = t.value;
  }

  function handleKirimFormChange(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    var k = state.kirim;
    if (t.name === 'kirimMode') {
      k.mode = t.value === 'multi' ? 'multi' : 'single';
      renderKirimForm();
      return;
    }
    if (t.id === 'kirimSingleBidang') {
      k.singleBidang = String(t.value || '').toUpperCase();
      renderKirimForm();
      return;
    }
    var allocationId = t.getAttribute('data-kirim-allocation-field');
    var allocationKey = t.getAttribute('data-allocation-key');
    if (allocationId && allocationKey) {
      var fieldParts = k.allocations[allocationId] || [];
      fieldParts.forEach(function (part) {
        if (String(part.key) === allocationKey) part.bidang = String(t.value || '').toUpperCase();
      });
      renderKirimForm();
      return;
    }
    var quantityId = t.getAttribute('data-kirim-allocation-quantity');
    if (quantityId && allocationKey) {
      var quantityParts = k.allocations[quantityId] || [];
      quantityParts.forEach(function (part) {
        if (String(part.key) === allocationKey) part.jumlah = t.value === '' ? 0 : Number(t.value);
      });
      renderKirimForm();
      return;
    }
    var bidangField = t.getAttribute('data-bast-bidang');
    var bastField = t.getAttribute('data-bast-field');
    var bastItemId = t.getAttribute('data-bast-item-id');
    if (bidangField && bastItemId) {
      var cfgItem = ensureKirimBastState(bidangField);
      if (cfgItem) cfgItem.keteranganBarang[bastItemId] = t.value;
      return;
    }
    if (bidangField && bastField) {
      var cfgField = ensureKirimBastState(bidangField);
      if (cfgField) cfgField[bastField] = t.value;
      return;
    }
    if (t.getAttribute('data-bast-file')) {
      handleKirimBastFilePick(t);
    }
  }

  function handleKirimFormClick(e) {
    var t = e.target;
    var draftButton = t && t.closest ? t.closest('[data-generate-bast-for]') : null;
    if (draftButton) {
      handleKirimDraftClick(draftButton.getAttribute('data-generate-bast-for'), draftButton);
      return;
    }
    if (!t || !t.getAttribute) return;
    var k = state.kirim;
    var addId = t.getAttribute('data-kirim-add-allocation');
    if (addId) {
      var addParts = k.allocations[addId] || [];
      var donor = null;
      for (var i = 0; i < addParts.length; i++) {
        if (toNumber(addParts[i].jumlah) > 1) { donor = addParts[i]; break; }
      }
      if (!donor) return;
      donor.jumlah = toNumber(donor.jumlah) - 1;
      addParts.push({
        key: String(k.nextAllocationKey++),
        bidang: '',
        jumlah: 1
      });
      k.allocations[addId] = addParts;
      renderKirimForm();
      return;
    }
    var removeId = t.getAttribute('data-kirim-remove-allocation');
    var removeKey = t.getAttribute('data-allocation-key');
    if (!removeId || !removeKey) return;
    var removeParts = k.allocations[removeId] || [];
    if (removeParts.length < 2) return;
    var removeIndex = -1;
    for (var j = 0; j < removeParts.length; j++) {
      if (String(removeParts[j].key) === removeKey) { removeIndex = j; break; }
    }
    if (removeIndex < 0) return;
    var removedUnits = Math.max(0, toNumber(removeParts[removeIndex].jumlah));
    removeParts.splice(removeIndex, 1);
    removeParts[0].jumlah = toNumber(removeParts[0].jumlah) + removedUnits;
    k.allocations[removeId] = removeParts;
    renderKirimForm();
  }

  async function handleKirimDraftClick(bidang, btn) {
    var errEl = $('#kirimFormError');
    if (!errEl || !btn) return;
    errEl.classList.add('hidden');
    var k = state.kirim;
    var g = findSuratGroup(k.suratKey);
    if (!g) return showFormError(errEl, 'Data surat masuk tidak ditemukan.');
    var targetBidang = String(bidang || '').trim().toUpperCase();
    if (!targetBidang) return showFormError(errEl, 'Bidang tujuan untuk membuat BAST tidak valid.');
    var allocations = kirimAllocationsNow().filter(function (allocation) {
      return String(allocation.bidang || '').toUpperCase() === targetBidang;
    });
    if (!allocations.length) return showFormError(errEl, 'Belum ada barang yang dialokasikan ke bidang ' + targetBidang + '.');
    var cfg = ensureKirimBastState(targetBidang);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(cfg.tanggalBAST || ''))) {
      return showFormError(errEl, 'Tanggal BAST untuk bidang ' + targetBidang + ' wajib diisi.');
    }
    var originalHtml = btn.innerHTML;
    setBtnBusy(btn, true, 'Membuat draf...');
    try {
      var res = await api('generateBastDraft', {
        suratId: g.key,
        draftBidang: targetBidang,
        items: allocations.map(function (allocation) {
          return {
            id: allocation.id, bidangTujuan: allocation.bidang, jumlah: allocation.jumlah,
            keteranganBarang: kirimKeteranganBarang(allocation)
          };
        }),
        bast: (function () {
          var config = {};
          config[targetBidang] = { tanggalBAST: cfg.tanggalBAST };
          return config;
        })()
      });
      var newDrafts = res && Array.isArray(res.drafts) ? res.drafts : [];
      k.bastDrafts = (k.bastDrafts || []).filter(function (draft) {
        return String(draft.bidang || '').toUpperCase() !== targetBidang;
      }).concat(newDrafts);
      saveKirimFormDraft();
      renderKirimForm();
      toast('Draf BAST bidang ' + targetBidang + ' berhasil dibuat. Barang belum dikirim.', 'success');
    } catch (err) {
      handleApiError(err, errEl);
    } finally {
      btn.innerHTML = originalHtml;
      btn.disabled = false;
      refreshIcons();
    }
  }

  async function handleKirimBastFilePick(inputEl) {
    var file = inputEl && inputEl.files ? inputEl.files[0] : null;
    var bidang = String(inputEl && inputEl.getAttribute ? inputEl.getAttribute('data-bast-bidang') : '').toUpperCase();
    var kind = inputEl && inputEl.getAttribute ? inputEl.getAttribute('data-bast-file') : '';
    if (inputEl) inputEl.value = '';
    if (!file || !bidang || !kind) return;
    var progress = beginFileInputProgress(inputEl, 'Menyiapkan berkas...');
    try {
      var payload = await prepareFile(file, kind === 'suratBAST', state.demo);
      var cfg = ensureKirimBastState(bidang);
      if (cfg) cfg[kind] = payload;
      saveKirimFormDraft();
      renderBastFilePreview(bidang, kind);
      if (progress) progress.update('Berkas siap ditambahkan.');
    } catch (err) {
      toast(err.message || 'Gagal memproses file.', 'error');
    } finally {
      if (progress) progress.finish();
    }
  }

  async function handleAddSubmit(ev) {
    if (ev) ev.preventDefault();
    var errEl = $('#addFormError');
    errEl.classList.add('hidden');
    saveAddFormDraft();
    var editId = $('#editBmnId').value;
    var tanggalMasuk = $('#addTanggalMasuk').value;
    var bidangTujuan = $('#addBidang').value;
    var perihal = $('#addPerihal').value.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggalMasuk || '')) return showFormError(errEl, 'Tanggal Masuk wajib diisi.');
    if (!bidangTujuan) return showFormError(errEl, 'Bidang tujuan wajib dipilih.');
    if (!perihal) return showFormError(errEl, 'Perihal surat wajib diisi.');
    var collected = collectBarangRows();
    if (collected.error) return showFormError(errEl, collected.error);

    var btn = $('#btnSubmitAdd');
    var originalHtml = btn.innerHTML;
    setBtnBusy(btn, true, 'Menyimpan...');
    try {
      if (editId) {
        var row = collected.list[0];
        var payload = {
          id: editId,
          tanggalMasuk: tanggalMasuk,
          namaBarang: row.nama,
          merkTipe: row.merkTipe,
          jumlahBarang: row.jumlah,
          satuan: row.satuan,
          bidangTujuan: bidangTujuan,
          nomorSuratMasuk: $('#addNomorSurat').value.trim(),
          tanggalSurat: $('#addTanggalSurat').value,
          perihal: perihal,
          pengirimSurat: $('#addPengirimSurat').value.trim(),
          tembusanSurat: $('#addTembusan').value.trim(),
          keterangan: $('#addKeterangan').value.trim()
        };
        if (state.addFiles.suratMasuk) payload.suratMasuk = state.addFiles.suratMasuk;
        if (state.addFiles.fotoBMN.length) payload.fotoBMN = state.addFiles.fotoBMN;
        await api('updateBMN', payload);
        closeModal('modalAdd', false);
        toast('Data BMN berhasil diperbarui.', 'success');
      } else {
        var payloadNew = {
          tanggalMasuk: tanggalMasuk,
          bidangTujuan: bidangTujuan,
          nomorSuratMasuk: $('#addNomorSurat').value.trim(),
          tanggalSurat: $('#addTanggalSurat').value,
          perihal: perihal,
          pengirimSurat: $('#addPengirimSurat').value.trim(),
          tembusanSurat: $('#addTembusan').value.trim(),
          keterangan: $('#addKeterangan').value.trim(),
          barang: collected.list
        };
        if (state.addFiles.suratMasuk) payloadNew.suratMasuk = state.addFiles.suratMasuk;
        if (state.addFiles.fotoBMN.length) payloadNew.fotoBMN = state.addFiles.fotoBMN;
        var res = await api('createBMNBatch', payloadNew);
        closeModal('modalAdd', false);
        toast((res && res.message) ? res.message : (collected.list.length + ' barang berhasil dicatat.'), 'success');
      }
      await loadData();
      renderAll();
    } catch (err) {
      handleApiError(err, errEl);
    } finally {
      btn.innerHTML = originalHtml;
      btn.disabled = false;
      refreshIcons();
    }
  }

  async function handleKirimSubmit(ev) {
    if (ev) ev.preventDefault();
    var errEl = $('#kirimFormError');
    errEl.classList.add('hidden');
    var k = state.kirim;
    var g = findSuratGroup(k.suratKey);
    if (!g) return showFormError(errEl, 'Data surat masuk tidak ditemukan.');
    var items = kirimPendingItems();
    if (!items.length) return showFormError(errEl, 'Tidak ada barang yang dapat dikirim pada surat ini.');
    var allocations = kirimAllocationsNow();
    if (k.mode === 'single') {
      if (!k.singleBidang) return showFormError(errEl, 'Pilih bidang tujuan untuk semua barang.');
    } else {
      for (var i = 0; i < items.length; i++) {
        var item = items[i];
        var parts = k.allocations[item.ID] || [];
        var allocated = 0, seenBidang = {};
        if (!parts.length) return showFormError(errEl, 'Tambahkan alokasi bidang untuk "' + item.NamaBarang + '".');
        for (var p = 0; p < parts.length; p++) {
          var part = parts[p];
          var qty = Number(part.jumlah);
          var bidangPart = String(part.bidang || '').toUpperCase();
          if (!bidangPart) return showFormError(errEl, 'Pilih bidang tujuan untuk setiap alokasi "' + item.NamaBarang + '".');
          if (!isFinite(qty) || Math.floor(qty) !== qty || qty < 1) {
            return showFormError(errEl, 'Jumlah unit untuk "' + item.NamaBarang + '" harus berupa angka bulat minimal 1.');
          }
          if (seenBidang[bidangPart]) return showFormError(errEl, 'Bidang ' + bidangPart + ' dipilih lebih dari sekali untuk "' + item.NamaBarang + '".');
          seenBidang[bidangPart] = true;
          allocated += qty;
        }
        var itemUnits = toNumber(item.JumlahBarang);
        if (allocated !== itemUnits) {
          return showFormError(errEl, 'Total alokasi "' + item.NamaBarang + '" harus tepat ' + formatNumber(itemUnits) + ' ' + (item.Satuan || 'Unit') + '. Saat ini ' + formatNumber(allocated) + '.');
        }
      }
    }
    var bidangs = kirimDistinctBidangs(allocations);
    if (!bidangs.length) return showFormError(errEl, 'Bidang tujuan wajib dipilih.');
    var bastPayload = {};
    for (var b = 0; b < bidangs.length; b++) {
      var bidang = bidangs[b];
      var cfg = ensureKirimBastState(bidang);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(cfg.tanggalBAST || ''))) {
        return showFormError(errEl, 'Tanggal BAST untuk bidang ' + bidang + ' wajib diisi.');
      }
      var entry = {
        tanggalBAST: cfg.tanggalBAST,
        nomorBAST: String(cfg.nomorBAST || '').trim(),
        penerimaBidang: String(cfg.penerimaBidang || '').trim(),
        catatanSerahTerima: String(cfg.catatanSerahTerima || '').trim()
      };
      if (cfg.suratBAST) entry.suratBAST = cfg.suratBAST;
      if (cfg.fotoSerahTerima) entry.fotoSerahTerima = cfg.fotoSerahTerima;
      bastPayload[bidang] = entry;
    }

    var btn = $('#btnSubmitKirim');
    var originalHtml = btn ? btn.innerHTML : '';
    setBtnBusy(btn, true, 'Mengirim...');
    try {
      var payload = {
        suratId: g.key,
        items: allocations.map(function (allocation) {
          return {
            id: allocation.id, bidangTujuan: allocation.bidang, jumlah: allocation.jumlah,
            keteranganBarang: kirimKeteranganBarang(allocation)
          };
        }),
        bast: bastPayload
      };
      var res = await api('sendBMNSurat', payload);
      var msg = (res && res.message) ? res.message : (items.length + ' barang berhasil dikirim.');
      closeModal('modalKirim', false);
      toast(msg, 'success');
      await loadData();
      renderAll();
    } catch (err) {
      handleApiError(err, errEl);
    } finally {
      if (btn) { btn.innerHTML = originalHtml; btn.disabled = false; }
      refreshIcons();
    }
  }

  function requestDeleteItem(id) {
    var it = findItem(id);
    if (!it) return;
    askConfirm({
      title: 'Hapus Data BMN?',
      text: 'Data "' + it.NamaBarang + '" (' + it.ID + ') beserta dokumen yang terkait akan dihapus permanen dan tidak dapat dikembalikan.',
      confirmText: 'Ya, Hapus',
      danger: true,
      icon: 'trash-2',
      onConfirm: async function () {
        await api('deleteBMN', { id: id });
        closeModal('modalDetail');
        toast('Data BMN berhasil dihapus.', 'success');
        await loadData();
        renderAll();
      }
    });
  }

  function requestDeleteSurat(key) {
    var g = findSuratGroup(key);
    if (!g) { toast('Data surat masuk tidak ditemukan.', 'error'); return; }
    var judul = g.nomorSurat ? ('"' + g.nomorSurat + '"') : ('surat ' + g.key);
    askConfirm({
      title: 'Hapus Surat Masuk?',
      text: 'Surat ' + judul + ' (' + g.key + ') berisi ' + formatNumber(g.jenis) + ' barang (' + formatNumber(g.totalUnit) + ' unit). Seluruh file yang telah diunggah (surat masuk, foto BMN, surat BAST, foto serah terima) dan seluruh data terkait akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.',
      confirmText: 'Ya, Hapus Permanen',
      danger: true,
      icon: 'trash-2',
      onConfirm: async function () {
        var res = await api('deleteBMNSurat', { suratId: key });
        closeModal('modalDetail');
        var msg = (res && res.message) ? res.message : 'Surat masuk beserta seluruh file dan data terkait berhasil dihapus permanen.';
        toast(msg, 'success');
        await loadData();
        renderAll();
      }
    });
  }

  // ------------------------------------------------------------
  // LAPORAN
  // ------------------------------------------------------------
  function getFilteredLaporan() {
    var f = state.laporan;
    return sortItems((state.items || []).filter(function (it) {
      if (f.bidang && String(it.BidangTujuan || '').toUpperCase() !== String(f.bidang).toUpperCase()) return false;
      if (f.status && it.Status !== f.status) return false;
      var tgl = String(it.TanggalMasuk || '').slice(0, 10);
      if (f.periode === 'tahunan' || f.periode === 'bulanan') {
        if (tgl.slice(0, 4) !== String(f.tahun)) return false;
      }
      if (f.periode === 'bulanan') {
        if (String(Number(tgl.slice(5, 7))) !== String(Number(f.bulan))) return false;
      }
      return true;
    }));
  }

  function laporanLabel() {
    var f = state.laporan;
    if (f.periode === 'bulanan') return 'Bulan ' + BULAN_NAMA[Number(f.bulan) - 1] + ' ' + f.tahun;
    if (f.periode === 'tahunan') return 'Tahun ' + f.tahun;
    return 'Semua Periode';
  }

  function renderLaporanControlsState() {
    var f = state.laporan;
    var periodeEl = $('#lapPeriode'); if (periodeEl) periodeEl.value = f.periode;
    var bulanEl = $('#lapBulan'); if (bulanEl) { bulanEl.value = String(Number(f.bulan)); bulanEl.disabled = f.periode !== 'bulanan'; }
    var tahunEl = $('#lapTahun'); if (tahunEl) { tahunEl.value = String(f.tahun); tahunEl.disabled = f.periode === 'semua'; }
    // Sinkronkan juga filter bidang & status (mis. setelah "Pakai Filter Arsip").
    var bidangEl = $('#lapBidang'); if (bidangEl) bidangEl.value = f.bidang || '';
    var statusEl = $('#lapStatus'); if (statusEl) statusEl.value = f.status || '';
  }

  function miniStat(label, value, ic, iconClass, suffix) {
    return '<div class="card p-3.5 min-w-0 flex items-center gap-3">' +
      '<span class="w-10 h-10 rounded-2xl grid place-items-center shrink-0 ' + iconClass + '">' + icon(ic, 'w-5 h-5') + '</span>' +
      '<div class="min-w-0"><p class="text-[11px] font-bold text-slate-500 uppercase tracking-wide truncate">' + escapeHtml(label) + '</p>' +
      '<p class="text-xl font-extrabold text-slate-900 tabular-nums leading-tight">' + formatNumber(value) + ' <span class="text-[11px] font-semibold text-slate-400">' + escapeHtml(suffix) + '</span></p></div>' +
    '</div>';
  }

  function renderLaporan() {
    populateTahunSelect();
    renderLaporanControlsState();
    var f = state.laporan;
    var list = getFilteredLaporan();
    var totalUnit = 0, menunggu = 0, terkirim = 0;
    list.forEach(function (it) {
      totalUnit += Math.max(0, toNumber(it.JumlahBarang));
      if (it.Status === 'Terkirim') terkirim++; else menunggu++;
    });
    var summaryEl = $('#lapSummary');
    if (summaryEl) {
      summaryEl.innerHTML = [
        miniStat('Jenis BMN', list.length, 'package', 'bg-emerald-50 text-brand', 'baris'),
        miniStat('Total Unit', totalUnit, 'boxes', 'bg-amber-50 text-amber-600', 'unit'),
        miniStat('Menunggu', menunggu, 'clock', 'bg-yellow-50 text-yellow-600', 'baris'),
        miniStat('Terkirim', terkirim, 'check-circle-2', 'bg-emerald-50 text-emerald-700', 'baris')
      ].join('');
    }
    var labelEl = $('#lapPeriodLabel');
    if (labelEl) {
      var extra = [];
      if (f.bidang) extra.push('Bidang ' + bidangKodeOf(f.bidang));
      if (f.status) extra.push('Status ' + (f.status === 'Terkirim' ? 'Terkirim' : 'Menunggu Dikirim'));
      labelEl.textContent = laporanLabel() + (extra.length ? ' · ' + extra.join(' · ') : '');
    }
    var wrap = $('#lapTableWrap');
    if (wrap) {
      if (!list.length) {
        wrap.innerHTML = '<div class="text-center py-10 text-sm text-slate-500">Tidak ada data pada filter laporan ini.</div>';
      } else {
        var maxPreview = 100;
        var rows = list.slice(0, maxPreview);
        var headers = ['No', 'Tanggal Masuk', 'Nama Barang', 'Jumlah', 'Bidang', 'No. Surat', 'Tanggal Surat', 'Perihal', 'Status', 'Tanggal BAST', 'No. BAST', 'Penerima'];
        var html = '<table class="w-full text-xs min-w-[1080px]">' +
          '<thead><tr class="bg-emerald-50 text-emerald-900">' +
            headers.map(function (h, i) {
              return '<th class="text-left font-bold px-2.5 py-2 whitespace-nowrap' + (i === 3 ? ' text-right' : '') + '">' + escapeHtml(h) + '</th>';
            }).join('') +
          '</tr></thead><tbody>';
        rows.forEach(function (it, i) {
          html += '<tr class="border-b border-slate-100 hover:bg-slate-50/70">' +
            '<td class="px-2.5 py-2 text-slate-500">' + (i + 1) + '</td>' +
            '<td class="px-2.5 py-2 whitespace-nowrap">' + escapeHtml(formatDateId(it.TanggalMasuk)) + '</td>' +
            '<td class="px-2.5 py-2 font-semibold text-slate-800">' + escapeHtml(it.NamaBarang) + '</td>' +
            '<td class="px-2.5 py-2 text-right whitespace-nowrap tabular-nums">' + escapeHtml(formatNumber(it.JumlahBarang) + ' ' + (it.Satuan || 'Unit')) + '</td>' +
            '<td class="px-2.5 py-2 whitespace-nowrap">' + escapeHtml(bidangKodeOf(it.BidangTujuan)) + '</td>' +
            '<td class="px-2.5 py-2">' + escapeHtml(it.NomorSuratMasuk || '-') + '</td>' +
            '<td class="px-2.5 py-2 whitespace-nowrap">' + escapeHtml(it.TanggalSurat ? formatDateId(it.TanggalSurat) : '-') + '</td>' +
            '<td class="px-2.5 py-2">' + escapeHtml(it.Perihal || '-') + '</td>' +
            '<td class="px-2.5 py-2"><span class="badge ' + (it.Status === 'Terkirim' ? 'badge-green' : 'badge-gold') + '">' + (it.Status === 'Terkirim' ? 'Terkirim' : 'Menunggu') + '</span></td>' +
            '<td class="px-2.5 py-2 whitespace-nowrap">' + escapeHtml(it.TanggalBAST ? formatDateId(it.TanggalBAST) : '-') + '</td>' +
            '<td class="px-2.5 py-2">' + escapeHtml(it.NomorBAST || '-') + '</td>' +
            '<td class="px-2.5 py-2">' + escapeHtml(it.PenerimaBidang || '-') + '</td>' +
          '</tr>';
        });
        html += '</tbody></table>';
        if (list.length > maxPreview) {
          html += '<p class="text-xs text-slate-500 mt-3">Menampilkan ' + maxPreview + ' dari ' + formatNumber(list.length) + ' baris pada pratinjau. Ekspor Excel & cetak PDF memuat seluruh data.</p>';
        }
        wrap.innerHTML = html;
      }
    }
    refreshIcons();
  }

  function syncLaporanFromControls() {
    var f = state.laporan;
    var p = $('#lapPeriode'); if (p) f.periode = p.value;
    var b = $('#lapBulan'); if (b) f.bulan = b.value;
    var t = $('#lapTahun'); if (t) f.tahun = t.value;
    var bd = $('#lapBidang'); if (bd) f.bidang = bd.value;
    var st = $('#lapStatus'); if (st) f.status = st.value;
    renderLaporan();
  }

  function slugify(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'laporan';
  }
  function stampFile() {
    var d = new Date();
    return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes());
  }

  function exportLaporanExcel() {
    if (typeof XLSX === 'undefined') {
      toast('Pustaka ekspor Excel gagal dimuat. Periksa koneksi internet lalu muat ulang halaman.', 'error');
      return;
    }
    var list = getFilteredLaporan();
    if (!list.length) { toast('Tidak ada data untuk diekspor pada filter ini.', 'warning'); return; }
    var totalUnit = 0, terkirim = 0;
    var headers = ['No', 'ID BMN', 'Tanggal Masuk', 'Nama Barang', 'Jumlah', 'Satuan', 'Bidang Tujuan', 'Nama Bidang', 'No. Surat Masuk', 'Tanggal Surat', 'Perihal', 'Keterangan', 'Status', 'Tanggal BAST', 'No. BAST', 'Penerima Bidang', 'Catatan Serah Terima', 'Dicatat Oleh', 'Dikirim Oleh'];
    var aoa = [headers];
    list.forEach(function (it, i) {
      var unit = Math.max(0, toNumber(it.JumlahBarang));
      totalUnit += unit;
      if (it.Status === 'Terkirim') terkirim++;
      aoa.push([
        i + 1, it.ID, String(it.TanggalMasuk || ''), it.NamaBarang, unit, it.Satuan || 'Unit',
        it.BidangTujuan, bidangNamaOf(it.BidangTujuan), it.NomorSuratMasuk || '',
        it.TanggalSurat ? String(it.TanggalSurat) : '', it.Perihal || '', it.KeteranganMasuk || '',
        it.Status === 'Terkirim' ? 'Terkirim' : 'Menunggu Dikirim',
        it.TanggalBAST ? String(it.TanggalBAST) : '', it.NomorBAST || '', it.PenerimaBidang || '',
        it.CatatanSerahTerima || '', it.CreatedBy || '', it.SentBy || ''
      ]);
    });
    var ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [{ wch: 5 }, { wch: 24 }, { wch: 13 }, { wch: 40 }, { wch: 8 }, { wch: 9 }, { wch: 12 }, { wch: 26 }, { wch: 22 }, { wch: 13 }, { wch: 38 }, { wch: 26 }, { wch: 17 }, { wch: 13 }, { wch: 22 }, { wch: 24 }, { wch: 24 }, { wch: 14 }, { wch: 14 }];
    var meta = [
      [APP_NAME + ' — Laporan BMN Masuk'],
      ['Periode', laporanLabel()],
      ['Bidang', state.laporan.bidang ? bidangLabel(state.laporan.bidang) : 'Semua Bidang'],
      ['Status', state.laporan.status || 'Semua Status'],
      ['Dicetak', formatDateTimeId(new Date().toISOString()) + (state.user ? ' oleh ' + (state.user.namaLengkap || state.user.username) : '')],
      ['Jumlah Baris', list.length + ' jenis barang'],
      ['Total Unit', totalUnit + ' unit'],
      ['Terkirim', terkirim + ' jenis'],
      ['Menunggu Dikirim', (list.length - terkirim) + ' jenis']
    ];
    var wsInfo = XLSX.utils.aoa_to_sheet(meta);
    wsInfo['!cols'] = [{ wch: 22 }, { wch: 56 }];
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, wsInfo, 'Info Laporan');
    XLSX.utils.book_append_sheet(wb, ws, 'BMN Masuk');
    var filename = 'BMN-KN-Ambon-Laporan-' + slugify(laporanLabel()) + '-' + stampFile() + '.xlsx';
    XLSX.writeFile(wb, filename);
    toast('Laporan Excel berhasil diunduh (' + list.length + ' baris).', 'success');
  }

  function buildPrintArea() {
    var list = getFilteredLaporan();
    if (!list.length) { toast('Tidak ada data untuk dicetak pada filter ini.', 'warning'); return false; }
    var totalUnit = 0, terkirim = 0;
    list.forEach(function (it) { totalUnit += Math.max(0, toNumber(it.JumlahBarang)); if (it.Status === 'Terkirim') terkirim++; });
    var userName = state.user ? (state.user.namaLengkap || state.user.username) : '-';
    var info = [];
    if (state.laporan.bidang) info.push('Bidang: ' + bidangLabel(state.laporan.bidang));
    if (state.laporan.status) info.push('Status: ' + (state.laporan.status === 'Terkirim' ? 'Terkirim' : 'Menunggu Dikirim'));
    var rowsHtml = list.map(function (it, i) {
      return '<tr>' +
        '<td class="center">' + (i + 1) + '</td>' +
        '<td>' + escapeHtml(formatDateId(it.TanggalMasuk)) + '</td>' +
        '<td>' + escapeHtml(it.NamaBarang) + '</td>' +
        '<td class="num">' + escapeHtml(formatNumber(it.JumlahBarang) + ' ' + (it.Satuan || 'Unit')) + '</td>' +
        '<td>' + escapeHtml(bidangKodeOf(it.BidangTujuan)) + '</td>' +
        '<td>' + escapeHtml(it.NomorSuratMasuk || '-') + '</td>' +
        '<td>' + escapeHtml(it.TanggalSurat ? formatDateId(it.TanggalSurat) : '-') + '</td>' +
        '<td>' + escapeHtml(it.Perihal || '-') + '</td>' +
        '<td>' + escapeHtml(it.Status === 'Terkirim' ? 'Terkirim' : 'Menunggu') + '</td>' +
        '<td>' + escapeHtml(it.TanggalBAST ? formatDateId(it.TanggalBAST) : '-') + '</td>' +
        '<td>' + escapeHtml(it.NomorBAST || '-') + '</td>' +
        '<td>' + escapeHtml(it.PenerimaBidang || '-') + '</td>' +
      '</tr>';
    }).join('');
    $('#printArea').innerHTML =
      '<div class="print-kop">' +
        '<img src="assets/logo-kejaksaan.png" alt="Logo Kejaksaan Republik Indonesia">' +
        '<div class="print-kop-text">' +
          '<h1>KEJAKSAAN REPUBLIK INDONESIA</h1>' +
          '<h2>KEJAKSAAN NEGERI AMBON</h2>' +
          '<p>' + escapeHtml(APP_NAME) + ' - Pengelolaan Barang Milik Negara Masuk</p>' +
        '</div>' +
      '</div>' +
      '<div class="print-title"><h2>LAPORAN BMN MASUK</h2><p>' + escapeHtml(laporanLabel()) + (info.length ? ' · ' + escapeHtml(info.join(' · ')) : '') + '</p></div>' +
      '<table class="print-table"><thead><tr>' +
        '<th style="width:28px" class="center">No</th><th>Tanggal Masuk</th><th>Nama Barang</th><th class="num">Jumlah</th><th>Bidang</th><th>No. Surat Masuk</th><th>Tanggal Surat</th><th>Perihal</th><th>Status</th><th>Tgl BAST</th><th>No. BAST</th><th>Penerima Bidang</th>' +
      '</tr></thead><tbody>' + rowsHtml + '</tbody></table>' +
      '<div class="print-summary"><b>Ringkasan:</b> ' + formatNumber(list.length) + ' jenis barang · ' + formatNumber(totalUnit) + ' unit · ' + formatNumber(terkirim) + ' terkirim · ' + formatNumber(list.length - terkirim) + ' menunggu dikirim</div>' +
      '<div class="print-footer"><span>Dicetak: ' + escapeHtml(formatDateTimeId(new Date().toISOString())) + ' oleh ' + escapeHtml(userName) + '</span><span>' + escapeHtml(APP_NAME) + ' &#183; ' + escapeHtml(state.instansi || DEFAULT_INSTANSI) + '</span></div>' +
      '<div class="print-sign">Petugas Pengelola BMN<br><br><br>__________________________</div>';
    return true;
  }

  function printLaporanPdf() {
    if (!buildPrintArea()) return;
    setTimeout(function () {
      try { window.print(); } catch (e) { toast('Gagal membuka dialog cetak.', 'error'); }
    }, 90);
  }

  function buildPrintAreaPerBidang() {
    var list = getFilteredLaporan();
    if (!list.length) { toast('Tidak ada data untuk dicetak pada filter ini.', 'warning'); return false; }

    var groupsByCode = Object.create(null);
    var groups = [];
    var fieldOrder = Object.create(null);
    (state.bidang || []).forEach(function (field, index) {
      fieldOrder[String(field.Kode || '').trim().toUpperCase()] = index;
    });
    list.forEach(function (it) {
      var code = String(it.BidangTujuan || '').trim().toUpperCase() || 'TANPA BIDANG';
      if (!groupsByCode[code]) {
        groupsByCode[code] = {
          code: code,
          name: code === 'TANPA BIDANG' ? 'Tidak Ditentukan' : bidangNamaOf(code),
          items: []
        };
        groups.push(groupsByCode[code]);
      }
      groupsByCode[code].items.push(it);
    });
    groups.sort(function (a, b) {
      var aOrder = fieldOrder[a.code] === undefined ? Number.MAX_VALUE : fieldOrder[a.code];
      var bOrder = fieldOrder[b.code] === undefined ? Number.MAX_VALUE : fieldOrder[b.code];
      if (aOrder !== bOrder) return aOrder - bOrder;
      return a.code.localeCompare(b.code, 'id', { numeric: true, sensitivity: 'base' });
    });

    var userName = state.user ? (state.user.namaLengkap || state.user.username) : '-';
    var info = [];
    if (state.laporan.periode) info.push(laporanLabel());
    if (state.laporan.status) info.push('Status: ' + (state.laporan.status === 'Terkirim' ? 'Terkirim' : 'Menunggu Dikirim'));
    var reportsHtml = groups.map(function (group) {
      var totalUnit = 0, terkirim = 0;
      var rowsHtml = group.items.map(function (it, index) {
        totalUnit += Math.max(0, toNumber(it.JumlahBarang));
        if (it.Status === 'Terkirim') terkirim++;
        return '<tr>' +
          '<td class="center">' + (index + 1) + '</td>' +
          '<td>' + escapeHtml(formatDateId(it.TanggalMasuk)) + '</td>' +
          '<td>' + escapeHtml(it.NamaBarang) + '</td>' +
          '<td class="num">' + escapeHtml(formatNumber(it.JumlahBarang) + ' ' + (it.Satuan || 'Unit')) + '</td>' +
          '<td>' + escapeHtml(bidangKodeOf(it.BidangTujuan)) + '</td>' +
          '<td>' + escapeHtml(it.NomorSuratMasuk || '-') + '</td>' +
          '<td>' + escapeHtml(it.TanggalSurat ? formatDateId(it.TanggalSurat) : '-') + '</td>' +
          '<td>' + escapeHtml(it.Perihal || '-') + '</td>' +
          '<td>' + escapeHtml(it.Status === 'Terkirim' ? 'Terkirim' : 'Menunggu') + '</td>' +
          '<td>' + escapeHtml(it.TanggalBAST ? formatDateId(it.TanggalBAST) : '-') + '</td>' +
          '<td>' + escapeHtml(it.NomorBAST || '-') + '</td>' +
          '<td>' + escapeHtml(it.PenerimaBidang || '-') + '</td>' +
        '</tr>';
      }).join('');
      return '<section class="print-dept-report">' +
        '<div class="print-kop">' +
          '<img src="assets/logo-kejaksaan.png" alt="Logo Kejaksaan Republik Indonesia">' +
          '<div class="print-kop-text">' +
            '<h1>KEJAKSAAN REPUBLIK INDONESIA</h1>' +
            '<h2>KEJAKSAAN NEGERI AMBON</h2>' +
            '<p>' + escapeHtml(APP_NAME) + ' - Pengelolaan Barang Milik Negara Masuk</p>' +
          '</div>' +
        '</div>' +
        '<div class="print-title"><h2>LAPORAN BMN MASUK PER BIDANG</h2><p>Bidang ' + escapeHtml(group.code) + ' — ' + escapeHtml(group.name) + (info.length ? ' · ' + escapeHtml(info.join(' · ')) : '') + '</p></div>' +
        '<table class="print-table"><thead><tr>' +
          '<th style="width:28px" class="center">No</th><th>Tanggal Masuk</th><th>Nama Barang</th><th class="num">Jumlah</th><th>Bidang</th><th>No. Surat Masuk</th><th>Tanggal Surat</th><th>Perihal</th><th>Status</th><th>Tgl BAST</th><th>No. BAST</th><th>Penerima Bidang</th>' +
        '</tr></thead><tbody>' + rowsHtml + '</tbody></table>' +
        '<div class="print-summary"><b>Ringkasan Bidang ' + escapeHtml(group.code) + ':</b> ' + formatNumber(group.items.length) + ' jenis barang · ' + formatNumber(totalUnit) + ' unit · ' + formatNumber(terkirim) + ' terkirim · ' + formatNumber(group.items.length - terkirim) + ' menunggu dikirim</div>' +
        '<div class="print-footer"><span>Dicetak: ' + escapeHtml(formatDateTimeId(new Date().toISOString())) + ' oleh ' + escapeHtml(userName) + '</span><span>' + escapeHtml(APP_NAME) + ' &#183; ' + escapeHtml(state.instansi || DEFAULT_INSTANSI) + '</span></div>' +
        '<div class="print-sign">Petugas Pengelola BMN<br><br><br>__________________________</div>' +
      '</section>';
    }).join('');
    $('#printArea').innerHTML = reportsHtml;
    return true;
  }

  function printLaporanPerBidangPdf() {
    if (!buildPrintAreaPerBidang()) return;
    setTimeout(function () {
      try { window.print(); } catch (e) { toast('Gagal membuka dialog cetak.', 'error'); }
    }, 90);
  }

  // ------------------------------------------------------------
  // PENGATURAN
  // ------------------------------------------------------------
  function setStatusBox(el, type, msg) {
    if (!el) return;
    el.classList.remove('hidden', 'bg-emerald-50', 'text-emerald-700', 'border-emerald-200', 'bg-red-50', 'text-red-700', 'border-red-200', 'bg-amber-50', 'text-amber-800', 'border-amber-200', 'bg-slate-50', 'text-slate-700', 'border-slate-200');
    if (type === 'success') el.classList.add('bg-emerald-50', 'text-emerald-700', 'border-emerald-200');
    else if (type === 'error') el.classList.add('bg-red-50', 'text-red-700', 'border-red-200');
    else if (type === 'warning') el.classList.add('bg-amber-50', 'text-amber-800', 'border-amber-200');
    else el.classList.add('bg-slate-50', 'text-slate-700', 'border-slate-200');
    el.textContent = msg;
  }

  function switchSettingsTab(tab) {
    if (state.demo && (tab === 'koneksi' || tab === 'akun' || tab === 'keamanan')) return;
    if (!isAdmin() && tab !== 'keamanan' && !(state.demo && tab === 'demo')) tab = 'keamanan';
    state.settingsTab = tab;
    renderSettings(true);
  }

  function renderSettings(forceInputs) {
    var admin = isAdmin();
    if (state.demo) {
      if (!admin) state.settingsTab = 'demo';
      else if (state.settingsTab === 'koneksi' || state.settingsTab === 'akun' || state.settingsTab === 'keamanan' || state.settingsTab === 'demo') state.settingsTab = 'bidang';
    } else if (!admin) state.settingsTab = 'keamanan';
    var tab = state.settingsTab || (admin ? 'koneksi' : 'keamanan');
    $$('#settingsTabBar .settings-tab').forEach(function (btn) {
      var t = btn.getAttribute('data-settings-tab');
      var unavailableInDemo = state.demo && (t === 'koneksi' || t === 'akun' || t === 'keamanan');
      btn.disabled = unavailableInDemo;
      btn.setAttribute('aria-disabled', unavailableInDemo ? 'true' : 'false');
      btn.classList.toggle('settings-tab-disabled', unavailableInDemo);
      btn.classList.toggle('active', t === tab);
      btn.classList.toggle('btn-outline', t !== tab);
    });
    var panes = { koneksi: '#settingsTabKoneksi', pengirim: '#settingsTabPengirim', akun: '#settingsTabAkun', bidang: '#settingsTabBidang', log: '#settingsTabLog', keamanan: '#settingsTabKeamanan', demo: '#settingsTabDemo' };
    Object.keys(panes).forEach(function (k) {
      var el = $(panes[k]);
      if (el) el.classList.toggle('hidden', k !== tab);
    });
    if (tab === 'koneksi') renderKoneksiPane(forceInputs);
    else if (tab === 'pengirim') renderSenderPane();
    else if (tab === 'akun') renderUsersPane();
    else if (tab === 'bidang') renderBidangPane();
    else if (tab === 'log') renderLogsPane();
    else if (tab === 'keamanan') renderKeamananPane();
    refreshIcons();
  }

  function configSnippetText(url) {
    return 'window.BMN_CONFIG = {\n  APPS_SCRIPT_URL: "' + String(url || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"\n};';
  }
  function renderKoneksiPane(forceInputs) {
    var input = $('#settingApiUrl');
    if (input && (forceInputs || document.activeElement !== input)) input.value = getApiUrl();
    var instInput = $('#settingInstansi');
    if (instInput && (forceInputs || document.activeElement !== instInput)) instInput.value = state.instansi || DEFAULT_INSTANSI;
    [['settingKajariNama', 'KAJARI_NAMA'], ['settingKajariNip', 'KAJARI_NIP'], ['settingKajariPangkat', 'KAJARI_PANGKAT']].forEach(function (pair) {
      var input = $('#' + pair[0]);
      if (input && (forceInputs || document.activeElement !== input)) input.value = String((state.settings || {})[pair[1]] || '');
    });
    var pihakPertamaSelect = $('#settingPihakPertamaBidang');
    if (pihakPertamaSelect && (forceInputs || document.activeElement !== pihakPertamaSelect)) {
      var selectedCode = String((state.settings || {}).PIHAK_PERTAMA_BIDANG || '').toUpperCase();
      var configuredBidang = (state.bidang || []).filter(function (b) {
        return b.NamaKasi && b.NipKasi && b.NrpKasi && b.PangkatKasi;
      });
      var options = '<option value="">Pilih bidang dengan identitas Kasi lengkap</option>';
      configuredBidang.forEach(function (b) {
        options += '<option value="' + escapeAttr(b.Kode) + '">' +
          escapeHtml(b.Kode + ' — ' + b.NamaBidang + ' · ' + b.NamaKasi) + '</option>';
      });
      pihakPertamaSelect.innerHTML = options;
      pihakPertamaSelect.value = selectedCode;
    }
    updatePihakPertamaPreview();
    var snippet = $('#configSnippet');
    if (snippet) snippet.textContent = configSnippetText(input ? input.value.trim() : getApiUrl());
  }

  function renderSenderInstitutionEditor(values) {
    var container = $('#senderInstitutionList');
    if (!container) return;
    if (!values.length) {
      container.innerHTML = '<p class="text-sm text-slate-500">Belum ada pilihan. Tambahkan instansi pengirim untuk mengaktifkan pilihan pada form Surat.</p>';
      return;
    }
    container.innerHTML = values.map(function (value, index) {
      return '<div class="flex items-center gap-2 sender-institution-row">' +
        '<input type="text" class="field min-w-0" maxlength="200" data-sender-institution value="' + escapeAttr(value) + '" aria-label="Instansi pengirim ' + (index + 1) + '">' +
        '<button type="button" class="btn btn-outline btn-sm shrink-0" data-remove-sender="' + index + '" aria-label="Hapus instansi pengirim ' + (index + 1) + '">' +
        '<i data-lucide="trash-2" class="w-4 h-4"></i></button></div>';
    }).join('');
    refreshIcons();
  }

  function readSenderInstitutionInputs() {
    return $$('[data-sender-institution]', $('#senderInstitutionList')).map(function (input) {
      return input.value;
    });
  }

  function renderSenderPane() {
    var status = $('#senderInstitutionStatus');
    try {
      renderSenderInstitutionEditor(getSenderInstitutionList());
      if (status) status.classList.add('hidden');
    } catch (err) {
      renderSenderInstitutionEditor([]);
      setStatusBox(status, 'error', (err && err.message) || 'Daftar instansi pengirim tidak valid.');
    }
  }

  function handleAddSenderInstitution() {
    var values = readSenderInstitutionInputs();
    if (values.length >= 100) {
      toast('Maksimal 100 instansi pengirim.', 'error');
      return;
    }
    values.push('');
    renderSenderInstitutionEditor(values);
    var inputs = $$('[data-sender-institution]', $('#senderInstitutionList'));
    if (inputs.length) inputs[inputs.length - 1].focus();
  }

  async function handleSaveSenderInstitutions() {
    if (!isAdmin()) return;
    var status = $('#senderInstitutionStatus');
    var btn = $('#btnSaveSenderInstitutions');
    var values;
    try {
      values = normalizeSenderInstitutionList(readSenderInstitutionInputs());
    } catch (err) {
      setStatusBox(status, 'error', (err && err.message) || 'Daftar instansi pengirim tidak valid.');
      return;
    }
    var html = btn ? btn.innerHTML : '';
    setBtnBusy(btn, true, 'Menyimpan...');
    try {
      var res = await api('saveSettings', {
        settings: { INSTANSI_PENGIRIM_LIST: JSON.stringify(values) }
      });
      var saved = res && res.settings && res.settings.INSTANSI_PENGIRIM_LIST;
      state.settings = state.settings || {};
      state.settings.INSTANSI_PENGIRIM_LIST = saved || JSON.stringify(values);
      renderSenderInstitutionEditor(values);
      setStatusBox(status, 'success', 'Daftar instansi pengirim berhasil disimpan.');
      toast('Daftar instansi pengirim berhasil disimpan.', 'success');
    } catch (err) {
      var msg = (err && err.message) || 'Gagal menyimpan daftar instansi pengirim.';
      setStatusBox(status, 'error', msg);
      toast(msg, 'error');
    } finally {
      if (btn) { setBtnBusy(btn, false); btn.innerHTML = html; refreshIcons(); }
    }
  }

  function handleRemoveSenderInstitutionClick(e) {
    var button = e.target && e.target.closest ? e.target.closest('[data-remove-sender]') : null;
    if (!button) return;
    var index = Number(button.getAttribute('data-remove-sender'));
    var values = readSenderInstitutionInputs();
    if (!isFinite(index) || index < 0 || index >= values.length) return;
    values.splice(index, 1);
    renderSenderInstitutionEditor(values);
  }

  function updatePihakPertamaPreview() {
    var select = $('#settingPihakPertamaBidang');
    var preview = $('#settingPihakPertamaPreview');
    if (!select || !preview) return;
    var field = (state.bidang || []).filter(function (b) {
      return String(b.Kode || '').toUpperCase() === String(select.value || '').toUpperCase();
    })[0];
    preview.textContent = field
      ? 'Kasi: ' + field.NamaKasi + ' · NIP: ' + field.NipKasi + ' · NRP: ' +
        field.NrpKasi + ' · Pangkat: ' + field.PangkatKasi
      : 'Lengkapi identitas Kasi di tab Bidang agar bidang dapat dipilih.';
  }

  async function handleSaveInstansi() {
    if (!isAdmin()) return;
    var input = $('#settingInstansi');
    var status = $('#instansiStatus');
    var btn = $('#btnSaveInstansi');
    var raw = input ? String(input.value || '') : '';
    var value = raw.replace(/\s+/g, ' ').trim();
    if (!value) {
      setStatusBox(status, 'error', 'Nama instansi wajib diisi.');
      toast('Nama instansi wajib diisi.', 'error');
      return;
    }
    if (value.length > 100) {
      setStatusBox(status, 'error', 'Nama instansi maksimal 100 karakter.');
      toast('Nama instansi maksimal 100 karakter.', 'error');
      return;
    }
    var btnHtml = btn ? btn.innerHTML : '';
    setBtnBusy(btn, true, 'Menyimpan...');
    try {
      var res = await api('saveSettings', { settings: { NAMA_INSTANSI: value } });
      var saved = (res && res.instansi) || (res && res.settings && res.settings.NAMA_INSTANSI) || value;
      state.settings = state.settings || {};
      state.settings.NAMA_INSTANSI = cleanInstansi(saved);
      saveStoredInstansi(saved);
      applyBranding(saved);
      if (input) input.value = state.instansi;
      setStatusBox(status, 'success', 'Nama instansi berhasil disimpan: ' + state.instansi + '.');
      toast('Nama instansi berhasil disimpan.', 'success');
    } catch (err) {
      var msg = (err && err.message) ? err.message : 'Gagal menyimpan nama instansi.';
      setStatusBox(status, 'error', msg);
      toast(msg, 'error');
    } finally {
      if (btn) { setBtnBusy(btn, false); btn.innerHTML = btnHtml; refreshIcons(); }
    }
  }

  async function handleSaveKajari() {
    if (!isAdmin()) return;
    var values = {
      KAJARI_NAMA: $('#settingKajariNama').value.trim(),
      KAJARI_NIP: $('#settingKajariNip').value.trim(),
      KAJARI_PANGKAT: $('#settingKajariPangkat').value.trim()
    };
    var status = $('#kajariStatus');
    if (!values.KAJARI_NAMA || !values.KAJARI_NIP || !values.KAJARI_PANGKAT) {
      setStatusBox(status, 'error', 'Nama, NIP, dan pangkat Kepala Kejaksaan Negeri wajib dilengkapi.');
      return;
    }

    var btn = $('#btnSaveKajari');
    var html = btn.innerHTML;
    setBtnBusy(btn, true, 'Menyimpan...');
    try {
      var res = await api('saveSettings', { settings: values });
      state.settings = state.settings || {};
      var savedSettings = res.settings || values;
      Object.keys(values).forEach(function (key) {
        state.settings[key] = savedSettings[key] !== undefined ? savedSettings[key] : values[key];
      });
      setStatusBox(status, 'success', 'Identitas penanda tangan berhasil disimpan.');
      toast('Identitas Kepala Kejaksaan Negeri disimpan.', 'success');
    } catch (err) {
      setStatusBox(status, 'error', (err && err.message) ? err.message : 'Gagal menyimpan identitas.');
    } finally {
      btn.innerHTML = html;
      btn.disabled = false;
      refreshIcons();
    }
  }

  async function handleSavePihakPertama() {
    if (!isAdmin()) return;
    var code = String($('#settingPihakPertamaBidang').value || '').trim().toUpperCase();
    var field = (state.bidang || []).filter(function (b) {
      return String(b.Kode || '').trim().toUpperCase() === code;
    })[0];
    var status = $('#pihakPertamaStatus');
    var btn = $('#btnSavePihakPertama');
    if (!field || !field.NamaKasi || !field.NipKasi || !field.NrpKasi || !field.PangkatKasi) {
      setStatusBox(status, 'error', 'Pilih bidang dengan nama, NIP, NRP, dan pangkat Kasi lengkap.');
      return;
    }
    var html = btn.innerHTML;
    setBtnBusy(btn, true, 'Menyimpan...');
    try {
      var res = await api('saveSettings', { settings: { PIHAK_PERTAMA_BIDANG: code } });
      var savedSettings = res.settings || { PIHAK_PERTAMA_BIDANG: code };
      state.settings = state.settings || {};
      state.settings.PIHAK_PERTAMA_BIDANG = savedSettings.PIHAK_PERTAMA_BIDANG || code;
      setStatusBox(status, 'success', 'Bidang Pihak Pertama BAST berhasil disimpan.');
      toast('Bidang Pihak Pertama BAST disimpan.', 'success');
    } catch (err) {
      setStatusBox(status, 'error', (err && err.message) ? err.message : 'Gagal menyimpan bidang Pihak Pertama.');
    } finally {
      btn.innerHTML = html;
      btn.disabled = false;
      refreshIcons();
    }
  }

  async function handleSaveApiUrl() {
    var input = $('#settingApiUrl');
    var url = input ? input.value.trim() : '';
    var status = $('#connStatus');
    if (!isValidHttpUrl(url)) {
      setStatusBox(status, 'error', 'URL tidak valid. Masukkan URL lengkap Web App Apps Script yang diawali https:// dan berakhiran /exec.');
      return;
    }
    setSavedApiUrl(url);
    updateLoginConnectionUI();
    setStatusBox(status, 'success', 'URL server berhasil disimpan di perangkat ini.');
    toast('URL server berhasil disimpan.', 'success');
    renderKoneksiPane(true);
  }

  async function handleTestConn() {
    var input = $('#settingApiUrl');
    var url = input ? input.value.trim() : getApiUrl();
    var status = $('#connStatus');
    if (!isValidHttpUrl(url)) { setStatusBox(status, 'error', 'Isi URL yang valid terlebih dahulu.'); return; }
    setStatusBox(status, 'info', 'Menguji koneksi ke server...');
    try {
      var res = await pingServer(url);
      setStatusBox(status, 'success', 'Terhubung! Server ' + (res.app || APP_NAME) + ' aktif' + (res.version ? ' (versi ' + res.version + ')' : '') + '.');
      toast('Koneksi ke server berhasil.', 'success');
    } catch (err) {
      setStatusBox(status, 'error', 'Gagal terhubung: ' + ((err && err.message) ? err.message : 'periksa URL dan akses Web App.'));
      toast('Koneksi ke server gagal.', 'error');
    }
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) resolve(); else reject(new Error('copy failed'));
      } catch (e) { reject(e); }
    });
  }
  async function handleCopyConfig() {
    var input = $('#settingApiUrl');
    var url = input ? input.value.trim() : getApiUrl();
    if (!isValidHttpUrl(url)) { toast('Isi URL Web App Apps Script terlebih dahulu sebelum menyalin config.js.', 'warning'); return; }
    try {
      await copyText(configSnippetText(url));
      toast('Isi config.js berhasil disalin. Tempel ke file config.js bila memakai hosting statis terpisah.', 'success');
    } catch (e) {
      toast('Gagal menyalin otomatis. Salin manual dari kotak kode di bawah.', 'warning');
    }
  }

  // --- Akun pengguna ---
  var usersLoading = false;
  function renderUsersPane() {
    var wrap = $('#usersList');
    if (!wrap) return;
    if (!state.users.length) wrap.innerHTML = '<div class="text-sm text-slate-500 p-4">Memuat daftar akun...</div>';
    loadUsersAndRender();
  }
  async function loadUsersAndRender() {
    if (!isAdmin()) return;
    if (usersLoading) return;
    usersLoading = true;
    try {
      var res = await api('listUsers', {});
      state.users = res.users || [];
      var wrap = $('#usersList');
      if (wrap) {
        wrap.innerHTML = state.users.length
          ? state.users.map(renderUserRow).join('')
          : '<div class="text-sm text-slate-500 p-4">Belum ada akun.</div>';
      }
      refreshIcons();
    } catch (err) { handleApiError(err, null); }
    finally { usersLoading = false; }
  }
  function renderUserRow(u) {
    var roleBadge = u.role === 'admin' ? '<span class="badge badge-green">Admin</span>' : '<span class="badge badge-slate">User</span>';
    var aktifBadge = u.aktif ? '<span class="badge badge-green">Aktif</span>' : '<span class="badge badge-red">Nonaktif</span>';
    return '<div class="rounded-2xl border border-slate-200 p-3 flex flex-wrap items-start justify-between gap-2 min-w-0">' +
      '<div class="min-w-0">' +
        '<div class="flex flex-wrap items-center gap-1.5"><p class="font-bold text-slate-900 truncate">' + escapeHtml(u.namaLengkap || u.username) + '</p>' + roleBadge + aktifBadge + '</div>' +
        '<p class="text-xs text-slate-500 mt-0.5 font-mono break-all">' + escapeHtml(u.username) + '</p>' +
        '<p class="text-[11px] text-slate-400 mt-0.5">Login terakhir: ' + escapeHtml(u.lastLogin ? formatDateTimeId(u.lastLogin) : 'belum pernah') + '</p>' +
      '</div>' +
      '<div class="flex items-center gap-1.5 shrink-0">' +
        '<button type="button" class="btn btn-outline btn-sm" data-action="user-edit" data-username="' + escapeAttr(u.username) + '">' + icon('pencil', 'w-3.5 h-3.5') + ' Edit</button>' +
        '<button type="button" class="btn btn-danger-soft btn-sm" data-action="user-delete" data-username="' + escapeAttr(u.username) + '">' + icon('trash-2', 'w-3.5 h-3.5') + ' Hapus</button>' +
      '</div>' +
    '</div>';
  }
  function openUserModal(user) {
    user = user || null;
    $('#userEditOriginal').value = user ? user.username : '';
    $('#modalUserTitle').textContent = user ? 'Edit Akun' : 'Tambah Akun';
    var uname = $('#userUsername');
    uname.value = user ? user.username : '';
    uname.disabled = !!user;
    $('#userNama').value = user ? (user.namaLengkap || '') : '';
    $('#userRole').value = user ? (user.role || 'user') : 'user';
    $('#userPassword').value = '';
    $('#userPassword').placeholder = user ? 'Kosongkan bila tidak ingin mengganti password' : 'Minimal 8 karakter';
    $('#userPasswordLabel').innerHTML = user ? 'Password Baru <span class="text-slate-400 font-medium">(opsional)</span>' : 'Password <span class="text-red-500">*</span>';
    $('#userAktif').checked = user ? !!user.aktif : true;
    $('#userFormError').classList.add('hidden');
    openModal('modalUser');
    refreshIcons();
  }
  async function handleUserSubmit(ev) {
    ev.preventDefault();
    var errEl = $('#userFormError');
    errEl.classList.add('hidden');
    var original = $('#userEditOriginal').value;
    var username = original || normalizeUsername($('#userUsername').value);
    var password = $('#userPassword').value;
    var role = $('#userRole').value;
    var aktif = $('#userAktif').checked;
    var namaLengkap = $('#userNama').value.trim();
    if (!original) {
      if (!/^[a-z0-9._-]{3,30}$/.test(username)) return showFormError(errEl, 'Username 3–30 karakter: huruf kecil, angka, titik, garis bawah, atau tanda hubung.');
      if (password.length < 8) return showFormError(errEl, 'Password minimal 8 karakter.');
    } else if (password && password.length < 8) {
      return showFormError(errEl, 'Password baru minimal 8 karakter.');
    }
    var btn = $('#btnSubmitUser');
    var html = btn.innerHTML;
    setBtnBusy(btn, true, 'Menyimpan...');
    try {
      if (original) {
        var payload = { username: original, role: role, namaLengkap: namaLengkap, aktif: aktif };
        if (password) payload.newPassword = password;
        await api('updateUser', payload);
        toast('Akun berhasil diperbarui.', 'success');
      } else {
        await api('createUser', { username: username, password: password, role: role, namaLengkap: namaLengkap, aktif: aktif });
        toast('Akun baru berhasil dibuat.', 'success');
      }
      closeModal('modalUser');
      await loadUsersAndRender();
      try {
        var me = await api('me', {});
        if (me && me.user) { state.user = me.user; saveSession(); updateHeaderUser(); }
      } catch (e) { /* abaikan */ }
    } catch (err) {
      handleApiError(err, errEl);
    } finally {
      btn.innerHTML = html;
      btn.disabled = false;
      refreshIcons();
    }
  }
  function requestDeleteUser(username) {
    var u = state.users.filter(function (x) { return normalizeUsername(x.username) === normalizeUsername(username); })[0];
    askConfirm({
      title: 'Hapus Akun?',
      text: 'Akun "' + (u ? (u.namaLengkap || u.username) : username) + '" (' + username + ') akan dihapus permanen.',
      confirmText: 'Ya, Hapus',
      danger: true,
      icon: 'user-x',
      onConfirm: async function () {
        await api('deleteUser', { username: username });
        toast('Akun berhasil dihapus.', 'success');
        await loadUsersAndRender();
      }
    });
  }

  // --- Bidang ---
  function renderBidangPane() {
    var wrap = $('#bidangList');
    if (!wrap) return;
    if (!state.bidang.length) {
      wrap.innerHTML = '<div class="text-sm text-slate-500 p-4">Belum ada data bidang.</div>';
      return;
    }
    wrap.innerHTML = state.bidang.map(function (b) {
      return '<div class="rounded-2xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2 min-w-0">' +
        '<div class="min-w-0 flex items-center gap-3">' +
          '<span class="w-12 h-10 rounded-xl bg-emerald-50 text-brand font-extrabold text-xs grid place-items-center shrink-0">' + escapeHtml(b.Kode) + '</span>' +
          '<div class="min-w-0"><p class="font-bold text-slate-900 break-words">' + escapeHtml(b.NamaBidang) + '</p>' +
          '<p class="text-[11px] text-slate-500 mt-0.5">' + escapeHtml(b.NamaKasi || 'Kepala Seksi belum diisi') + (b.NipKasi ? ' · NIP ' + escapeHtml(b.NipKasi) : '') + (b.NrpKasi ? ' · NRP ' + escapeHtml(b.NrpKasi) : '') + '</p>' +
          '<p class="text-[11px] mt-0.5">' + (isTrue(b.Aktif) ? '<span class="badge badge-green">Aktif</span>' : '<span class="badge badge-slate">Nonaktif</span>') + '</p></div>' +
        '</div>' +
        '<button type="button" class="btn btn-outline btn-sm shrink-0" data-action="bidang-edit" data-kode="' + escapeAttr(b.Kode) + '">' + icon('pencil', 'w-3.5 h-3.5') + ' Edit</button>' +
      '</div>';
    }).join('');
    refreshIcons();
  }
  function openBidangModal(b) {
    b = b || null;
    $('#bidangEditOriginal').value = b ? b.Kode : '';
    $('#modalBidangTitle').textContent = b ? 'Edit Bidang' : 'Tambah Bidang';
    $('#bidangKode').value = b ? b.Kode : '';
    $('#bidangKode').disabled = !!b;
    $('#bidangNama').value = b ? b.NamaBidang : '';
    $('#bidangNamaKasi').value = b ? (b.NamaKasi || '') : '';
    $('#bidangNipKasi').value = b ? (b.NipKasi || '') : '';
    $('#bidangNrpKasi').value = b ? (b.NrpKasi || '') : '';
    $('#bidangPangkatKasi').value = b ? (b.PangkatKasi || '') : '';
    $('#bidangAktif').checked = b ? isTrue(b.Aktif) : true;
    $('#bidangFormError').classList.add('hidden');
    openModal('modalBidang');
    refreshIcons();
  }
  async function handleBidangSubmit(ev) {
    ev.preventDefault();
    var errEl = $('#bidangFormError');
    errEl.classList.add('hidden');
    var kode = ($('#bidangEditOriginal').value || $('#bidangKode').value).trim().toUpperCase();
    var nama = $('#bidangNama').value.trim();
    var namaKasi = $('#bidangNamaKasi').value.trim();
    var nipKasi = $('#bidangNipKasi').value.trim();
    var nrpKasi = $('#bidangNrpKasi').value.trim();
    var pangkatKasi = $('#bidangPangkatKasi').value.trim();
    var aktif = $('#bidangAktif').checked;
    if (!/^[A-Z0-9]{2,10}$/.test(kode)) return showFormError(errEl, 'Kode bidang 2–10 karakter (huruf besar/angka).');
    if (!nama) return showFormError(errEl, 'Nama bidang wajib diisi.');
    var btn = $('#btnSubmitBidang');
    var html = btn.innerHTML;
    setBtnBusy(btn, true, 'Menyimpan...');
    try {
      await api('saveBidang', {
        kode: kode, namaBidang: nama, aktif: aktif,
        namaKasi: namaKasi, nipKasi: nipKasi, nrpKasi: nrpKasi, pangkatKasi: pangkatKasi
      });
      closeModal('modalBidang');
      toast('Bidang berhasil disimpan.', 'success');
      await loadData();
      renderAll();
    } catch (err) {
      handleApiError(err, errEl);
    } finally {
      btn.innerHTML = html;
      btn.disabled = false;
      refreshIcons();
    }
  }

  // --- Log aktivitas ---
  var logsLoading = false;
  function renderLogsPane() { loadLogsAndRender(); }
  async function loadLogsAndRender() {
    if (!isAdmin()) return;
    var wrap = $('#logsList');
    if (logsLoading) return;
    logsLoading = true;
    if (wrap && !state.logs.length) wrap.innerHTML = '<div class="text-sm text-slate-500 p-4">Memuat log aktivitas...</div>';
    try {
      var res = await api('listLogs', {});
      state.logs = res.logs || [];
      if (wrap) {
        wrap.innerHTML = state.logs.length
          ? state.logs.map(renderLogRow).join('')
          : '<div class="text-sm text-slate-500 p-4">Belum ada aktivitas tercatat.</div>';
      }
      refreshIcons();
    } catch (err) { handleApiError(err, null); }
    finally { logsLoading = false; }
  }
  function renderLogRow(l) {
    return '<div class="rounded-2xl border border-slate-200 p-3 min-w-0">' +
      '<div class="flex flex-wrap items-center gap-1.5">' +
        '<span class="badge badge-slate">' + escapeHtml(l.aksi || '-') + '</span>' +
        '<span class="text-xs font-bold text-slate-700">' + escapeHtml(l.username || '-') + '</span>' +
        '<span class="text-[11px] text-slate-400">' + escapeHtml(l.role || '') + '</span>' +
        '<span class="text-[11px] text-slate-400 ml-auto whitespace-nowrap">' + escapeHtml(formatDateTimeId(l.timestamp)) + '</span>' +
      '</div>' +
      '<p class="text-xs text-slate-600 mt-1.5 break-words">' + escapeHtml(l.detail || '-') + '</p>' +
      ((l.refId && l.refId !== '-') ? '<p class="text-[11px] text-slate-400 mt-0.5 font-mono break-all">Ref: ' + escapeHtml(l.refId) + '</p>' : '') +
    '</div>';
  }

  // --- Keamanan / ganti password ---
  function renderKeamananPane() {
    var el = $('#cpUsername');
    if (el) el.textContent = state.user ? state.user.username : '-';
  }
  async function handleChangePasswordSubmit(ev) {
    ev.preventDefault();
    var msg = $('#cpMsg');
    msg.classList.add('hidden');
    var oldPw = $('#cpOld').value, newPw = $('#cpNew').value, confirmPw = $('#cpConfirm').value;
    if (!oldPw) { setStatusBox(msg, 'error', 'Password saat ini wajib diisi.'); return; }
    if (newPw.length < 8) { setStatusBox(msg, 'error', 'Password baru minimal 8 karakter.'); return; }
    if (newPw !== confirmPw) { setStatusBox(msg, 'error', 'Ulangi password baru tidak cocok.'); return; }
    if (newPw === oldPw) { setStatusBox(msg, 'error', 'Password baru harus berbeda dari password saat ini.'); return; }
    var btn = $('#btnSubmitPassword');
    var html = btn.innerHTML;
    setBtnBusy(btn, true, 'Menyimpan...');
    try {
      await api('changePassword', { oldPassword: oldPw, newPassword: newPw });
      setStatusBox(msg, 'success', 'Password berhasil diubah.');
      $('#cpOld').value = '';
      $('#cpNew').value = '';
      $('#cpConfirm').value = '';
      toast('Password berhasil diubah.', 'success');
    } catch (err) {
      if (err && err.code === 'AUTH') handleApiError(err, null);
      else setStatusBox(msg, 'error', (err && err.message) ? err.message : 'Gagal mengubah password.');
    } finally {
      btn.innerHTML = html;
      btn.disabled = false;
      refreshIcons();
    }
  }

  // ------------------------------------------------------------
  // Delegasi aksi (tombol dinamis)
  // ------------------------------------------------------------
  function handleActionClick(e) {
    var el = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
    if (!el) return;
    var action = el.getAttribute('data-action');
    var id = el.getAttribute('data-id');
    if (action === 'detail') {
      openDetailModal(id);
    } else if (action === 'detail-surat') {
      renderDetailSurat(el.getAttribute('data-surat'));
    } else if (action === 'edit') {
      closeModal('modalDetail');
      openEditModal(id);
    } else if (action === 'kirim') {
      closeModal('modalDetail');
      openKirimModal(findItem(id));
    } else if (action === 'kirim-surat') {
      closeModal('modalDetail');
      openKirimModalBySurat(el.getAttribute('data-surat'));
    } else if (action === 'buat-balasan') {
      closeModal('modalDetail');
      openSuratBalasanModal(el.getAttribute('data-surat'));
    } else if (action === 'hapus') {
      requestDeleteItem(id);
    } else if (action === 'hapus-surat') {
      requestDeleteSurat(el.getAttribute('data-surat'));
    } else if (action === 'user-edit') {
      var uname = el.getAttribute('data-username');
      var u = state.users.filter(function (x) { return normalizeUsername(x.username) === normalizeUsername(uname); })[0];
      if (u) openUserModal(u);
    } else if (action === 'user-delete') {
      requestDeleteUser(el.getAttribute('data-username'));
    } else if (action === 'bidang-edit') {
      var kode = el.getAttribute('data-kode');
      var b = state.bidang.filter(function (x) { return String(x.Kode).toUpperCase() === String(kode).toUpperCase(); })[0];
      if (b) openBidangModal(b);
    }
  }

  function handleGlobalClick(e) {
    var target = e.target;
    if (!target || !target.closest) return;

    var pv = target.closest('[data-preview-item]');
    if (pv) {
      openPreviewModal(pv.getAttribute('data-preview-item'), pv.getAttribute('data-preview-kind'));
      return;
    }
    var cs = target.closest('[data-clear-staged]');
    if (cs) {
      var k = cs.getAttribute('data-clear-staged');
      state.addFiles[k] = k === 'fotoBMN' ? [] : null;
      renderAddFilePreview(k);
      if (k === 'suratMasuk') resetOcrPanel();
      saveAddFormDraft();
      return;
    }
    var cb = target.closest('[data-clear-bast-file]');
    if (cb) {
      var fk = cb.getAttribute('data-clear-bast-file');
      var fb = String(cb.getAttribute('data-bast-bidang') || '').toUpperCase();
      var cfgB = state.kirim && state.kirim.bast ? state.kirim.bast[fb] : null;
      if (cfgB && fk) {
        cfgB[fk] = null;
        renderBastFilePreview(fb, fk);
      }
      return;
    }
    var closer = target.closest('[data-close-modal]');
    if (closer) {
      var closeId = closer.getAttribute('data-close-modal');
      if (closeId === 'modalConfirm') state.confirmCb = null;
      closeModal(closeId);
      return;
    }
    var tabBtn = target.closest('[data-settings-tab]');
    if (tabBtn) {
      switchSettingsTab(tabBtn.getAttribute('data-settings-tab'));
      return;
    }
    var navBtn = target.closest('[data-nav]');
    if (navBtn) {
      switchView(navBtn.getAttribute('data-nav'));
      return;
    }
    handleActionClick(e);
  }

  function useArsipFilterForLaporan() {
    var a = state.arsip;
    var f = state.laporan;
    f.bidang = a.bidang || '';
    f.status = a.status || '';
    if (a.dari && a.sampai) {
      var y1 = a.dari.slice(0, 4), m1 = a.dari.slice(5, 7), y2 = a.sampai.slice(0, 4), m2 = a.sampai.slice(5, 7);
      if (y1 === y2 && m1 === m2) { f.periode = 'bulanan'; f.tahun = y1; f.bulan = String(Number(m1)); }
      else if (y1 === y2) { f.periode = 'tahunan'; f.tahun = y1; }
      else { f.periode = 'tahunan'; f.tahun = y2 || y1; }
    } else if (a.dari || a.sampai) {
      f.periode = 'tahunan'; f.tahun = (a.dari || a.sampai).slice(0, 4);
    } else {
      f.periode = 'semua';
    }
    populateBidangSelects();
    renderLaporan();
    toast('Filter arsip diterapkan ke laporan (bidang, status, periode).', 'info');
  }

  // ------------------------------------------------------------
  // Event binding
  // ------------------------------------------------------------
  function bindAllEvents() {
    function on(id, evt, handler) {
      var el = $('#' + id);
      if (el) el.addEventListener(evt, handler);
    }

    // --- Login ---
    var loginForm = $('#loginForm');
    if (loginForm) loginForm.addEventListener('submit', handleLoginSubmit);
    on('btnRetrySession', 'click', async function () {
      var btn = $('#btnRetrySession');
      var html = btn.innerHTML;
      setBtnBusy(btn, true, 'Memeriksa sesi...');
      try {
        var restored = await tryRestoreSession();
        if (!restored) showLoginView();
      } finally {
        btn.innerHTML = html;
        btn.disabled = false;
        refreshIcons();
      }
    });
    on('btnAutofillDemo', 'click', function () {
      state.demo = true;
      var uEl = $('#loginUsername');
      var pEl = $('#loginPassword');
      var errBox = $('#loginError');
      if (errBox) { errBox.textContent = ''; errBox.classList.add('hidden'); }
      if (uEl) uEl.value = 'admin.demo';
      if (pEl) pEl.value = '123456';
      var submitBtn = $('#loginSubmitBtn');
      if (submitBtn) submitBtn.focus();
      toast('Akun Demo Admin diisi otomatis (simulasi lokal). Klik Masuk untuk melanjutkan.', 'info');
    });
    on('demoAdminBtn', 'click', function () { loginDemo('admin'); });
    on('demoUserBtn', 'click', function () { loginDemo('user'); });
    var toggleBtn = $('#togglePassword');
    if (toggleBtn) toggleBtn.addEventListener('click', function () {
      var pw = $('#loginPassword');
      if (!pw) return;
      var showing = pw.type === 'text';
      pw.type = showing ? 'password' : 'text';
      toggleBtn.innerHTML = icon(showing ? 'eye' : 'eye-off', 'w-4 h-4');
      refreshIcons();
    });
    on('btnLoginConn', 'click', function () {
      var input = $('#connUrlInput');
      var msg = $('#connModalMsg');
      if (input) input.value = getApiUrl();
      if (msg) msg.classList.add('hidden');
      openModal('modalConn');
      refreshIcons();
    });
    on('btnConnSave', 'click', async function () {
      var input = $('#connUrlInput');
      var msg = $('#connModalMsg');
      var url = input ? input.value.trim() : '';
      if (!isValidHttpUrl(url)) {
        setStatusBox(msg, 'error', 'URL tidak valid. Awali dengan https:// dan gunakan URL Web App Apps Script yang berakhiran /exec.');
        return;
      }
      var btn = $('#btnConnSave');
      var html = btn ? btn.innerHTML : '';
      setBtnBusy(btn, true, 'Menyimpan...');
      try {
        setSavedApiUrl(url);
        updateLoginConnectionUI();
        closeModal('modalConn');
        toast('URL server disimpan di perangkat ini.', 'success');
      } finally {
        if (btn) { btn.innerHTML = html; btn.disabled = false; }
        refreshIcons();
      }
      try {
        await pingServer(url);
        toast('Koneksi ke server berhasil.', 'success');
      } catch (err) {
        toast('URL disimpan, tetapi uji koneksi gagal: ' + ((err && err.message) ? err.message : 'periksa URL.'), 'warning');
      }
    });

    // --- Header & navigasi ---
    on('btnLogout', 'click', logout);
    on('brandHomeBtn', 'click', function () { switchView('beranda'); });
    on('btnOpenSettings', 'click', function () { switchView('pengaturan'); });

    // --- Beranda quick actions ---
    on('quickAddBtn', 'click', function () { openAddModal(null); });
    on('navAddBtn', 'click', function () { openAddModal(null); });
    on('btnAddBmnView', 'click', function () { openAddModal(null); });
    on('quickArsipBtn', 'click', function () {
      switchView('arsip');
      setTimeout(function () { var s = $('#arsipSearch'); if (s) s.focus(); }, 80);
    });
    on('recentMoreBtn', 'click', function () { switchView('arsip'); });

    // --- BMN Masuk filter & urutan ---
    on('bmnFilterStatus', 'change', function (e) {
      state.bmnFilter = e.target.value;
      renderBmnView();
    });
    on('bmnSort', 'change', function (e) {
      state.bmnSort = normalizeSortMode(e.target.value);
      saveStoredSort(LS_SORT_BMN, state.bmnSort);
      renderBmnView();
    });

    // --- Arsip: pencarian & filter ---
    var arsipDebounced = debounce(function () {
      syncArsipFiltersFromInputs(true);
      renderArsip();
    }, 200);
    on('arsipSearch', 'input', arsipDebounced);
    ['arsipFilterBidang', 'arsipFilterStatus', 'arsipFilterDari', 'arsipFilterSampai'].forEach(function (id) {
      on(id, 'change', function () {
        syncArsipFiltersFromInputs(true);
        renderArsip();
      });
    });
    on('arsipSort', 'change', function (e) {
      state.arsip.sort = normalizeSortMode(e.target.value);
      saveStoredSort(LS_SORT_ARSIP, state.arsip.sort);
      state.arsip.limit = PAGE_SIZE;
      renderArsip();
    });
    on('arsipSearchClear', 'click', function () {
      var s = $('#arsipSearch');
      if (s) { s.value = ''; s.focus(); }
      syncArsipFiltersFromInputs(true);
      renderArsip();
    });
    on('arsipResetBtn', 'click', resetArsipFilters);
    on('arsipEmptyResetBtn', 'click', resetArsipFilters);
    on('arsipLoadMoreBtn', 'click', function () {
      state.arsip.limit += PAGE_SIZE;
      renderArsip();
    });

    // --- Laporan ---
    ['lapPeriode', 'lapBulan', 'lapTahun', 'lapBidang', 'lapStatus'].forEach(function (id) {
      on(id, 'change', syncLaporanFromControls);
    });
    on('lapUseArsipBtn', 'click', useArsipFilterForLaporan);
    on('btnExportExcel', 'click', exportLaporanExcel);
    on('btnPrintPdf', 'click', printLaporanPdf);
    on('btnPrintByBidang', 'click', printLaporanPerBidangPdf);

    // --- Pengaturan ---
    on('settingApiUrl', 'input', function () {
      var snippet = $('#configSnippet');
      var input = $('#settingApiUrl');
      if (snippet && input) snippet.textContent = configSnippetText(input.value.trim());
    });
    on('btnSaveApiUrl', 'click', handleSaveApiUrl);
    on('btnTestConn', 'click', handleTestConn);
    on('btnSaveInstansi', 'click', handleSaveInstansi);
    on('btnSaveKajari', 'click', handleSaveKajari);
    on('btnSavePihakPertama', 'click', handleSavePihakPertama);
    on('btnAddSenderInstitution', 'click', handleAddSenderInstitution);
    on('btnSaveSenderInstitutions', 'click', handleSaveSenderInstitutions);
    on('senderInstitutionList', 'click', handleRemoveSenderInstitutionClick);
    on('settingPihakPertamaBidang', 'change', updatePihakPertamaPreview);
    on('settingInstansi', 'keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); handleSaveInstansi(); }
    });
    on('btnCopyConfig', 'click', handleCopyConfig);
    on('btnAddUser', 'click', function () { openUserModal(null); });
    on('btnAddBidang', 'click', function () { openBidangModal(null); });
    on('btnRefreshLogs', 'click', function () { state.logs = []; loadLogsAndRender(); });

    // --- Form modal Tambah/Edit BMN ---
    var formAdd = $('#formAddBmn');
    if (formAdd) {
      formAdd.addEventListener('submit', handleAddSubmit);
      formAdd.addEventListener('input', saveAddFormDraft);
      formAdd.addEventListener('change', saveAddFormDraft);
      formAdd.addEventListener('focusout', saveAddFormDraft);
      formAdd.addEventListener('click', function () { window.setTimeout(saveAddFormDraft, 0); });
    }
    var formBalasan = $('#formSuratBalasan');
    if (formBalasan) {
      formBalasan.addEventListener('submit', handleSuratBalasanSubmit);
      formBalasan.addEventListener('input', function () { saveReplyFormDraft(); });
      formBalasan.addEventListener('change', function () { saveReplyFormDraft(); });
      formBalasan.addEventListener('focusout', function () { saveReplyFormDraft(); });
    }
    window.addEventListener('pagehide', function () {
      if ($('#modalAdd').classList.contains('open')) saveAddFormDraft();
      if ($('#modalSuratBalasan').classList.contains('open')) saveReplyFormDraft();
      if ($('#modalKirim').classList.contains('open')) saveKirimFormDraft();
    });
    var replyResult = $('#balasanDocResult');
    if (replyResult) replyResult.addEventListener('click', function (e) {
      var sendButton = e.target && e.target.closest ? e.target.closest('[data-send-after-reply]') : null;
      if (!sendButton) return;
      var suratId = sendButton.getAttribute('data-send-after-reply');
      closeModal('modalSuratBalasan');
      openKirimModalBySurat(suratId);
    });
    var detailContent = $('#detailContent');
    if (detailContent) detailContent.addEventListener('change', function (e) {
      var input = e.target;
      if (input && (input.hasAttribute('data-photo-upload') || input.hasAttribute('data-signed-upload'))) {
        handleDetailUploadChange(input);
      }
    });
    on('addBarangRowBtn', 'click', function () { addBarangRow(); });
    var rowsContainer = $('#barangRowsContainer');
    if (rowsContainer) {
      rowsContainer.addEventListener('input', function (e) {
        var row = e.target && e.target.closest ? e.target.closest('.barang-row-card') : null;
        if (row) delete row.dataset.ocrAutofill;
        if (e.target && e.target.getAttribute && e.target.getAttribute('data-field') === 'jumlah') updateBarangRowsMeta();
      });
      rowsContainer.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('.btn-remove-row') : null;
        if (!btn) return;
        if ($('#editBmnId').value) return;
        var rows = $$('.barang-row-card', rowsContainer);
        if (rows.length <= 1) return;
        var row = btn.closest('.barang-row-card');
        if (row && row.parentNode) row.parentNode.removeChild(row);
        updateBarangRowsMeta();
      });
      rowsContainer.addEventListener('change', function (e) {
        var row = e.target && e.target.closest ? e.target.closest('.barang-row-card') : null;
        if (row) delete row.dataset.ocrAutofill;
      });
    }
    on('addSuratMasuk', 'change', function (e) { handleAddFilePick('suratMasuk', e.target); });
    on('addFotoBMN', 'change', function (e) { handleAddFilePick('fotoBMN', e.target); });
    on('ocrFileInput', 'change', function (e) {
      var file = e.target && e.target.files ? e.target.files[0] : null;
      if (e.target) e.target.value = '';
      if (file) stageSuratFile(file);
    });
    on('btnPickOcrFile', 'click', function () {
      if (state.ocr.busy) return;
      var inp = $('#ocrFileInput');
      if (inp) inp.click();
    });
    on('btnScanSurat', 'click', function () {
      var p = state.addFiles.suratMasuk;
      if (!p) { var inp2 = $('#ocrFileInput'); if (inp2) inp2.click(); return; }
      if (state.ocr.busy) return;
      runOcrForSurat(p);
    });
    ['addNomorSurat', 'addTanggalSurat', 'addPerihal', 'addPengirimSurat', 'addTembusan', 'addTanggalMasuk', 'addBidang', 'addKeterangan'].forEach(function (id) {
      var clearFlag = function () {
        var el = $('#' + id);
        if (el) delete el.dataset.ocrAutofill;
      };
      on(id, 'input', clearFlag);
      on(id, 'change', clearFlag);
    });

    // --- Form Kirim / BAST (per surat, dinamis per bidang) ---
    var formKirim = $('#formKirim');
    if (formKirim) {
      formKirim.addEventListener('submit', handleKirimSubmit);
      formKirim.addEventListener('input', function (e) {
        handleKirimInput(e);
        saveKirimFormDraft();
      });
      formKirim.addEventListener('change', function (e) {
        handleKirimFormChange(e);
        saveKirimFormDraft();
      });
      formKirim.addEventListener('click', function (e) {
        handleKirimFormClick(e);
        saveKirimFormDraft();
      });
    }

    // --- Form Akun / Bidang / Password ---
    var formUser = $('#formUser');
    if (formUser) formUser.addEventListener('submit', handleUserSubmit);
    var formBidang = $('#formBidang');
    if (formBidang) formBidang.addEventListener('submit', handleBidangSubmit);
    var formPassword = $('#changePasswordForm');
    if (formPassword) formPassword.addEventListener('submit', handleChangePasswordSubmit);

    // --- Konfirmasi ---
    on('btnConfirmAction', 'click', async function () {
      var btn = $('#btnConfirmAction');
      var cb = state.confirmCb;
      if (!cb) { closeModal('modalConfirm'); return; }
      var labelEl = $('#confirmActionLabel');
      var label = labelEl ? labelEl.textContent : 'Ya, Lanjutkan';
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner"></span><span>Memproses...</span>';
      try {
        await cb();
        closeModal('modalConfirm');
      } catch (err) {
        handleApiError(err, null);
      } finally {
        btn.disabled = false;
        btn.innerHTML = '<span id="confirmActionLabel">' + escapeHtml(label) + '</span>';
      }
    });

    // --- Delegasi klik global ---
    document.addEventListener('click', handleGlobalClick);

    // --- Klik backdrop menutup modal ---
    $$('.modal-backdrop').forEach(function (m) {
      m.addEventListener('click', function (e) {
        if (e.target === m) {
          if (m.id === 'modalConfirm') state.confirmCb = null;
          closeModal(m.id);
        }
      });
    });

    // --- Escape menutup modal teratas ---
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        var open = $$('.modal-backdrop.open');
        if (open.length) {
          e.preventDefault();
          var top = open[open.length - 1];
          if (top.id === 'modalConfirm') state.confirmCb = null;
          closeModal(top.id);
        }
      }
    });

    // --- Chart responsif saat ukuran layar berubah ---
    window.addEventListener('resize', debounce(function () {
      if (state.currentView === 'beranda' && state.user) renderChart();
    }, 180));
  }

  // ------------------------------------------------------------
  // Inisialisasi
  // ------------------------------------------------------------
  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        try { navigator.serviceWorker.register('./sw.js').catch(function () { /* abaikan */ }); }
        catch (e) { /* abaikan */ }
      });
    }
  }

  function syncSortControls() {
    var b = $('#bmnSort');
    if (b) b.value = normalizeSortMode(state.bmnSort);
    var a = $('#arsipSort');
    if (a) a.value = normalizeSortMode(state.arsip.sort);
  }

  async function init() {
    bindAllEvents();
    syncSortControls();
    registerServiceWorker();
    applyBranding(getStoredInstansi());
    updateLoginConnectionUI();
    refreshIcons();
    try {
      var restored = await tryRestoreSession();
      if (!restored) showLoginView();
    } catch (e) {
      showLoginView();
    }
    refreshBranding();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

})();
