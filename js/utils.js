/* =============================================================================
   utils.js — Toast, formatDate, generateAssetCode, debounce, escape, etc.
   Pure helpers — no Supabase calls here (with one exception: assetCode gen).
   ============================================================================= */

// -----------------------------------------------------------------------------
// DOM helpers
// -----------------------------------------------------------------------------

/** querySelector shorthand */
function qs(sel, root = document) { return root.querySelector(sel); }

/** querySelectorAll → Array shorthand */
function qsa(sel, root = document) { return Array.from(root.querySelectorAll(sel)); }

/** Create an element with attributes + children in one call */
function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
    else if (k === 'dataset' && typeof v === 'object') Object.assign(node.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v === true) node.setAttribute(k, '');
    else if (v === false || v == null) { /* skip */ }
    else node.setAttribute(k, v);
  }
  const kids = Array.isArray(children) ? children : [children];
  for (const c of kids) {
    if (c == null) continue;
    node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

/** InnerHTML helper — escapes interpolations */
function html(strings, ...values) {
  let result = '';
  strings.forEach((s, i) => {
    result += s;
    if (i < values.length) {
      const v = values[i];
      if (v == null) result += '';
      else if (Array.isArray(v)) result += v.join('');
      else result += escapeHtml(String(v));
    }
  });
  return result;
}

/** Escape user-provided text for safe insertion into HTML */
function escapeHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// -----------------------------------------------------------------------------
// Toast / notification system
// -----------------------------------------------------------------------------
let _toastContainer = null;

function _ensureToastContainer() {
  if (_toastContainer && document.body.contains(_toastContainer)) return _toastContainer;
  _toastContainer = document.createElement('div');
  _toastContainer.className = 'toast-container';
  _toastContainer.setAttribute('role', 'status');
  _toastContainer.setAttribute('aria-live', 'polite');
  document.body.appendChild(_toastContainer);
  return _toastContainer;
}

/**
 * Show a toast.
 * @param {string} message
 * @param {'success'|'error'|'warning'|'info'} type
 * @param {number} duration ms (default 4000)
 */
function toast(message, type = 'info', duration = 4000) {
  const container = _ensureToastContainer();
  const t = el('div', { class: `toast toast-${type}`, role: 'alert' }, [
    el('span', { class: 'toast-icon' }, [_toastIcon(type)]),
    el('span', { class: 'toast-message' }, [message]),
    el('button', { class: 'toast-close', 'aria-label': 'Dismiss', onclick: () => t.remove() }, ['×'])
  ]);
  container.appendChild(t);
  // Trigger entrance animation
  requestAnimationFrame(() => t.classList.add('show'));
  const timer = setTimeout(() => dismiss(), duration);
  function dismiss() {
    clearTimeout(timer);
    t.classList.remove('show');
    setTimeout(() => t.remove(), 250);
  }
}

function _toastIcon(type) {
  switch (type) {
    case 'success': return '✓';
    case 'error':   return '✕';
    case 'warning': return '!';
    case 'info':
    default:        return 'i';
  }
}

// -----------------------------------------------------------------------------
// Date / time formatting
// -----------------------------------------------------------------------------

/** Format an ISO/date string as "Jul 14, 2026" */
function formatDate(input, opts = {}) {
  if (!input) return '—';
  const d = new Date(input);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', ...opts });
}

/** Format an ISO/date string as "Jul 14, 2026, 7:30 PM" */
function formatDateTime(input) {
  if (!input) return '—';
  const d = new Date(input);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true
  });
}

/** Relative time, e.g. "3 hours ago", "in 2 days" */
function timeAgo(input) {
  if (!input) return '—';
  const d = new Date(input);
  if (isNaN(d.getTime())) return '—';
  const diff = d.getTime() - Date.now();
  const abs = Math.abs(diff);
  const minute = 60 * 1000, hour = 60 * minute, day = 24 * hour, week = 7 * day, month = 30 * day;
  const fmt = (v, unit) => `${Math.round(v)} ${unit}${Math.round(v) === 1 ? '' : 's'} ${diff < 0 ? 'ago' : 'from now'}`;
  if (abs < minute) return diff < 0 ? 'just now' : 'in a moment';
  if (abs < hour)   return fmt(abs / minute, 'minute');
  if (abs < day)    return fmt(abs / hour, 'hour');
  if (abs < week)   return fmt(abs / day, 'day');
  if (abs < month)  return fmt(abs / week, 'week');
  return formatDate(input);
}

/** Today's date as yyyy-mm-dd for <input type="date"> defaults */
function todayISODate() {
  const d = new Date();
  const off = d.getTimezoneOffset();
  const local = new Date(d.getTime() - off * 60000);
  return local.toISOString().split('T')[0];
}

// -----------------------------------------------------------------------------
// Code / ID generators
// -----------------------------------------------------------------------------

/**
 * Generate a unique asset code. Format: <CAT>-<LOC>-<XXXX>
 * Example: HVAC-LAB-0007
 * @param {string} category Short category code (e.g. "HVAC")
 * @param {string} location Short location code (e.g. "LAB")
 * @param {number} seq Sequence number (zero-padded to 4 digits)
 */
function generateAssetCode(category, location, seq) {
  const cat = (category || 'AST').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'AST';
  const loc = (location || 'GEN').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'GEN';
  const num = String(seq || 1).padStart(4, '0');
  return `${cat}-${loc}-${num}`;
}

/**
 * Generate a short, URL-friendly asset code from a UUID — used as fallback.
 * We hash the first 8 chars of the UUID into base36.
 */
function codeFromUuid(uuid) {
  if (!uuid) return null;
  const hex = uuid.replace(/-/g, '').slice(0, 8);
  const num = parseInt(hex, 16);
  return 'AST-' + num.toString(36).toUpperCase().padStart(6, '0');
}

/** Generate a sequential issue number like ISR-2026-0001 */
function generateIssueNumber(seq) {
  const year = new Date().getFullYear();
  return `ISR-${year}-${String(seq || 1).padStart(4, '0')}`;
}

// -----------------------------------------------------------------------------
// Functional helpers
// -----------------------------------------------------------------------------

/** Debounce a function (default 300ms) */
function debounce(fn, wait = 300) {
  let timer = null;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), wait);
  };
}

/** Promise-based delay */
function delay(ms) { return new Promise(r => setTimeout(r, ms)); }

/** Simple deep-clone via JSON */
function clone(obj) { return JSON.parse(JSON.stringify(obj)); }

/** Empty check */
function isEmpty(v) {
  if (v == null) return true;
  if (typeof v === 'string') return v.trim().length === 0;
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === 'object') return Object.keys(v).length === 0;
  return false;
}

/** Pick specified keys from an object */
function pick(obj, keys) {
  const out = {};
  keys.forEach(k => { if (obj && k in obj) out[k] = obj[k]; });
  return out;
}

/** Group array by a key */
function groupBy(arr, keyFn) {
  return arr.reduce((acc, item) => {
    const k = keyFn(item);
    (acc[k] = acc[k] || []).push(item);
    return acc;
  }, {});
}

// -----------------------------------------------------------------------------
// Validation helpers
// -----------------------------------------------------------------------------

/** Validate an email format */
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || '');
}

/** Validate that a string is non-empty after trim */
function isNonEmpty(s) { return typeof s === 'string' && s.trim().length > 0; }

/** Validate that a numeric value is non-negative */
function isNonNegative(n) { return !isNaN(parseFloat(n)) && parseFloat(n) >= 0; }

/** Validate that date A is not before date B */
function isDateNotBefore(a, b) {
  if (!a || !b) return true;
  return new Date(a).getTime() >= new Date(b).getTime();
}

// -----------------------------------------------------------------------------
// File / image helpers
// -----------------------------------------------------------------------------

/** Convert bytes to human-readable size */
function formatFileSize(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (bytes >= 1024 && i < units.length - 1) { bytes /= 1024; i++; }
  return `${bytes.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

/** Convert a File to a data URL (for previews) */
function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// -----------------------------------------------------------------------------
// URL / routing helpers
// -----------------------------------------------------------------------------

/** Parse query string from a URL */
function parseQuery(url = window.location.href) {
  const u = new URL(url);
  const params = {};
  u.searchParams.forEach((v, k) => { params[k] = v; });
  return params;
}

/** Build a query string from an object */
function buildQuery(obj) {
  const params = new URLSearchParams();
  Object.entries(obj).forEach(([k, v]) => {
    if (v != null && v !== '') params.set(k, v);
  });
  return params.toString();
}

// -----------------------------------------------------------------------------
// Badge / icon rendering
// -----------------------------------------------------------------------------

/** Render an HTML badge for an asset status */
function assetStatusBadge(status) {
  const c = assetStatusColor(status);
  return `<span class="badge" style="background:${c.bg};color:${c.fg};border-color:${c.border};">${escapeHtml(status)}</span>`;
}

/** Render an HTML badge for an issue status */
function issueStatusBadge(status) {
  const c = issueStatusColor(status);
  return `<span class="badge" style="background:${c.bg};color:${c.fg};border-color:${c.border};">${escapeHtml(status)}</span>`;
}

/** Render an HTML badge for a priority */
function priorityBadge(priority) {
  const c = priorityColor(priority);
  return `<span class="badge" style="background:${c.bg};color:${c.fg};border-color:${c.border};">${escapeHtml(priority)}</span>`;
}

/** Render an HTML badge with a custom label + semantic color name */
function semanticBadge(label, name) {
  const c = semanticColor(name);
  return `<span class="badge" style="background:${c.bg};color:${c.fg};border-color:${c.border};">${escapeHtml(label)}</span>`;
}

// -----------------------------------------------------------------------------
// Initials (for user avatars)
// -----------------------------------------------------------------------------
function initials(name) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// -----------------------------------------------------------------------------
// Global exposure
// -----------------------------------------------------------------------------
window.qs = qs;
window.qsa = qsa;
window.el = el;
window.html = html;
window.escapeHtml = escapeHtml;
window.toast = toast;
window.formatDate = formatDate;
window.formatDateTime = formatDateTime;
window.timeAgo = timeAgo;
window.todayISODate = todayISODate;
window.generateAssetCode = generateAssetCode;
window.codeFromUuid = codeFromUuid;
window.generateIssueNumber = generateIssueNumber;
window.debounce = debounce;
window.delay = delay;
window.clone = clone;
window.isEmpty = isEmpty;
window.pick = pick;
window.groupBy = groupBy;
window.isValidEmail = isValidEmail;
window.isNonEmpty = isNonEmpty;
window.isNonNegative = isNonNegative;
window.isDateNotBefore = isDateNotBefore;
window.formatFileSize = formatFileSize;
window.fileToDataUrl = fileToDataUrl;
window.parseQuery = parseQuery;
window.buildQuery = buildQuery;
window.assetStatusBadge = assetStatusBadge;
window.issueStatusBadge = issueStatusBadge;
window.priorityBadge = priorityBadge;
window.semanticBadge = semanticBadge;
window.initials = initials;
