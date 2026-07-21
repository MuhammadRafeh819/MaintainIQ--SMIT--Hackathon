/* =============================================================================
   config.js —  constants, color helpers
   Maintains ALL configuration in a single source of truth.
   ============================================================================= */

// -----------------------------------------------------------------------------
// App-wide constants
// -----------------------------------------------------------------------------
const APP_CONFIG = {
  name: 'MaintainIQ',
  tagline: 'Scan. Report. Diagnose. Maintain.',
  containerMax: 1440,
  // Public page is a separate HTML file; we link using ?id=<asset-uuid>
  publicAssetPath: 'public-asset.html',
  // For QR generation we need an absolute URL — derive from current origin
  get publicAssetBaseUrl() {
    const origin = window.location.origin;
    const dir = window.location.pathname.substring(0, window.location.pathname.lastIndexOf('/'));
    return `${origin}${dir}/public-asset.html`;
  }
};

// Asset statuses — order is meaningful (lifecycle progression)
const ASSET_STATUSES = [
  'Operational',
  'Issue Reported',
  'Under Inspection',
  'Under Maintenance',
  'Out of Service',
  'Retired'
];

// Issue statuses with ordered workflow
const ISSUE_STATUSES = [
  'Reported',
  'Assigned',
  'Inspection Started',
  'Maintenance In Progress',
  'Waiting for Parts',
  'Resolved',
  'Closed',
  'Reopened'
];

// Allowed status transitions — enforced in UI and (ideally) in DB
const ISSUE_STATUS_TRANSITIONS = {
  'Reported':           ['Assigned', 'Inspection Started'],
  'Assigned':           ['Inspection Started', 'Maintenance In Progress'],
  'Inspection Started': ['Maintenance In Progress', 'Waiting for Parts', 'Resolved'],
  'Maintenance In Progress': ['Waiting for Parts', 'Resolved'],
  'Waiting for Parts':  ['Maintenance In Progress', 'Resolved'],
  'Resolved':           ['Closed', 'Reopened'],
  'Closed':             ['Reopened'],
  'Reopened':           ['Assigned', 'Inspection Started', 'Maintenance In Progress']
};

// Priorities and their visual semantic color
const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];

// Standard asset categories (loosely aligned with hackathon brief)
const ASSET_CATEGORIES = [
  'HVAC',
  'Electrical',
  'Plumbing',
  'IT Equipment',
  'Furniture',
  'Machinery',
  'Vehicle',
  'Safety Equipment',
  'Appliance',
  'Other'
];

// Issue categories — slightly different from asset categories
const ISSUE_CATEGORIES = [
  'Leakage',
  'Performance',
  'Electrical',
  'Mechanical',
  'Noise',
  'Software',
  'Physical Damage',
  'Safety',
  'Other'
];

// Asset conditions (cosmetic / functional grade)
const ASSET_CONDITIONS = ['Excellent', 'Good', 'Fair', 'Poor', 'Damaged'];

// User roles (Supabase profiles.role)
const USER_ROLES = ['admin', 'technician'];

// Asset status → semantic color mapping
const ASSET_STATUS_COLORS = {
  'Operational':        'success',
  'Issue Reported':     'warning',
  'Under Inspection':   'info',
  'Under Maintenance':  'warning',
  'Out of Service':     'danger',
  'Retired':            'neutral'
};

// Issue status → semantic color mapping
const ISSUE_STATUS_COLORS = {
  'Reported':               'warning',
  'Assigned':               'info',
  'Inspection Started':     'info',
  'Maintenance In Progress':'warning',
  'Waiting for Parts':      'neutral',
  'Resolved':               'success',
  'Closed':                 'neutral',
  'Reopened':               'danger'
};

// Priority → semantic color mapping
const PRIORITY_COLORS = {
  'Low':      'neutral',
  'Medium':   'info',
  'High':     'warning',
  'Critical': 'danger'
};

// -----------------------------------------------------------------------------
// Semantic color tokens (must match DESIGN.md / style.css :root)
// Used by helpers below to dynamically style badges.
// -----------------------------------------------------------------------------
const SEMANTIC_COLORS = {
  success: { bg: 'rgba(16, 185, 129, 0.12)', fg: '#10B981', border: 'rgba(16, 185, 129, 0.30)' },
  warning: { bg: 'rgba(245, 158, 11, 0.12)', fg: '#F59E0B', border: 'rgba(245, 158, 11, 0.30)' },
  danger:  { bg: 'rgba(239, 68, 68, 0.12)',  fg: '#EF4444', border: 'rgba(239, 68, 68, 0.30)'  },
  info:    { bg: 'rgba(182, 196, 255, 0.12)', fg: '#b6c4ff', border: 'rgba(182, 196, 255, 0.30)' },
  neutral: { bg: 'rgba(142, 144, 157, 0.12)', fg: '#c5c5d4', border: 'rgba(142, 144, 157, 0.30)' }
};

// -----------------------------------------------------------------------------
// Color helpers — return inline CSS strings for dynamic badges/dots
// -----------------------------------------------------------------------------
function semanticColor(name) {
  return SEMANTIC_COLORS[name] || SEMANTIC_COLORS.neutral;
}

function assetStatusColor(status) {
  return semanticColor(ASSET_STATUS_COLORS[status] || 'neutral');
}

function issueStatusColor(status) {
  return semanticColor(ISSUE_STATUS_COLORS[status] || 'neutral');
}

function priorityColor(priority) {
  return semanticColor(PRIORITY_COLORS[priority] || 'neutral');
}

// Build an inline-style string for a status dot
function statusDotInline(name) {
  const c = semanticColor(name);
  return `background:${c.fg};`;
}

// Build an inline-style string for a status badge
function badgeInline(name) {
  const c = semanticColor(name);
  return `background:${c.bg};color:${c.fg};border-color:${c.border};`;
}

// -----------------------------------------------------------------------------
// Supabase client lazy-init (waits for CDN script to load)
// -----------------------------------------------------------------------------
let _supabaseClient = null;

/**
 * Initialize the Supabase client. Must be called after the CDN script tag has
 * loaded (we handle this in index.html / public-asset.html via onload).
 */
function initSupabase() {
  if (_supabaseClient) return _supabaseClient;
  if (typeof window.supabase === 'undefined') {
    console.error('[config] supabase-js not loaded yet. Check CDN script tag.');
    return null;
  }
  _supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  });
  return _supabaseClient;
}

/**
 * Get the shared Supabase client. Throws a helpful error if not initialized.
 */
function getSupabase() {
  if (!_supabaseClient) initSupabase();
  return _supabaseClient;
}

// Expose globally (no modules — this is a vanilla JS app)
window.APP_CONFIG = APP_CONFIG;
window.ASSET_STATUSES = ASSET_STATUSES;
window.ISSUE_STATUSES = ISSUE_STATUSES;
window.ISSUE_STATUS_TRANSITIONS = ISSUE_STATUS_TRANSITIONS;
window.PRIORITIES = PRIORITIES;
window.ASSET_CATEGORIES = ASSET_CATEGORIES;
window.ISSUE_CATEGORIES = ISSUE_CATEGORIES;
window.ASSET_CONDITIONS = ASSET_CONDITIONS;
window.USER_ROLES = USER_ROLES;
window.ASSET_STATUS_COLORS = ASSET_STATUS_COLORS;
window.ISSUE_STATUS_COLORS = ISSUE_STATUS_COLORS;
window.PRIORITY_COLORS = PRIORITY_COLORS;
window.SEMANTIC_COLORS = SEMANTIC_COLORS;
window.semanticColor = semanticColor;
window.assetStatusColor = assetStatusColor;
window.issueStatusColor = issueStatusColor;
window.priorityColor = priorityColor;
window.statusDotInline = statusDotInline;
window.badgeInline = badgeInline;
window.initSupabase = initSupabase;
window.getSupabase = getSupabase;
