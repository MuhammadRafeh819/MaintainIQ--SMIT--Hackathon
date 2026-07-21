/* =============================================================================
   router.js — Hash-based page switching inside #main-content
   Routes:
     #/login              → auth screen
     #/dashboard          → dashboard
     #/assets             → asset list
     #/assets/:id         → asset detail
     #/issues             → issue list
     #/issues/:id         → issue detail
     #/profile            → user profile
   ============================================================================= */

// -----------------------------------------------------------------------------
// Route table — name → { render(container, params), label, navIcon }
// Each render fn returns a Promise (or void) and fills the container.
// -----------------------------------------------------------------------------
const ROUTES = {
  dashboard: {
    label: 'Dashboard',
    icon: 'dashboard',
    render: (c, p) => window.renderDashboard(c, p)
  },
  assets: {
    label: 'Assets',
    icon: 'assets',
    render: (c, p) => window.renderAssetList(c, p)
  },
  'asset-detail': {
    label: 'Asset Detail',
    icon: 'assets',
    render: (c, p) => window.renderAssetDetail(c, p),
    hidden: true  // not shown in sidebar
  },
  issues: {
    label: 'Issues',
    icon: 'issues',
    render: (c, p) => window.renderIssueList(c, p)
  },
  'issue-detail': {
    label: 'Issue Detail',
    icon: 'issues',
    render: (c, p) => window.renderIssueDetail(c, p),
    hidden: true
  },
  profile: {
    label: 'Profile',
    icon: 'profile',
    render: (c, p) => window.renderProfile(c, p),
    hidden: true
  }
};

// -----------------------------------------------------------------------------
// Parse current hash → { route, params }
// -----------------------------------------------------------------------------
function parseHash() {
  const raw = window.location.hash;

  // Auth callback — Supabase puts tokens or errors in the hash after
  // email confirmation, magic link, or password reset.
  // We detect this BEFORE any path parsing so we don't match garbage routes.
  if (raw.includes('access_token') || raw.includes('error=')) {
    return { route: '__auth_callback__', params: {} };
  }

  const pathStr = raw.replace(/^#\/?/, ''); // strip "#/" or "#"
  if (!pathStr) return { route: 'dashboard', params: {} };

  const [head, ...rest] = pathStr.split('/').filter(Boolean);
  const queryStr = pathStr.includes('?') ? pathStr.split('?')[1] : '';
  const params = {};
  if (queryStr) {
    new URLSearchParams(queryStr).forEach((v, k) => { params[k] = v; });
  }

  // Map paths to routes
  if (head === 'dashboard') return { route: 'dashboard', params };
  if (head === 'assets') {
    if (rest[0]) return { route: 'asset-detail', params: { ...params, id: rest[0] } };
    return { route: 'assets', params };
  }
  if (head === 'issues') {
    if (rest[0]) return { route: 'issue-detail', params: { ...params, id: rest[0] } };
    return { route: 'issues', params };
  }
  if (head === 'profile') return { route: 'profile', params };

  // Unknown route — fall back to dashboard
  return { route: 'dashboard', params };
}

/** Build a hash URL string for a route + params */
function routeTo(route, params = {}) {
  switch (route) {
    case 'dashboard': return '#/dashboard';
    case 'assets':    return '#/assets';
    case 'issues':    return '#/issues';
    case 'profile':   return '#/profile';
    case 'asset-detail':  return `#/assets/${params.id}`;
    case 'issue-detail':  return `#/issues/${params.id}`;
    default: return '#/dashboard';
  }
}

/** Navigate to a route */
function navigate(route, params = {}) {
  const url = routeTo(route, params);
  if (window.location.hash === url) {
    // Same hash → force re-render
    handleRouteChange();
  } else {
    window.location.hash = url;
  }
}

// -----------------------------------------------------------------------------
// Main render — decides between auth screen and app shell
// -----------------------------------------------------------------------------
let _appShellBuilt = false;
let _lastRoute = null;

function handleRouteChange() {
  const { route, params } = parseHash();
  const root = document.getElementById('main-content');
  if (!root) return;

  // -------------------------------------------------------------------------
  // Auth callback — show "Verifying…" and wait for onAuthStateChange in
  // index.html to redirect to a clean route once the session is established.
  // -------------------------------------------------------------------------
  if (route === '__auth_callback__') {
    const isToken = window.location.hash.includes('access_token');
    const isError = window.location.hash.includes('error=');

    // If already logged in (token was processed), redirect immediately
    if (isToken && isLoggedIn()) {
      window.location.hash = '#/dashboard';
      return;
    }

    // If it's an error hash and we're here, show error UI
    // (this is a fallback — index.html onAuthChange should catch it first)
    if (isError) {
      const p = new URLSearchParams(window.location.hash.substring(1));
      const desc = p.get('error_description');
      _appShellBuilt = false;
      root.className = 'auth-shell';
      root.innerHTML = `
        <div class="boot-error">
          <h2>Authentication Error</h2>
          <p>${desc ? decodeURIComponent(desc).replace(/\+/g, ' ') : 'An unknown error occurred.'}</p>
          <p class="muted">The link may have expired. Try signing up or requesting a new one.</p>
          <button class="btn btn-primary" onclick="window.location.hash='#/login'">Back to Login</button>
        </div>`;
      document.querySelectorAll('.app-sidebar, .app-topbar').forEach(n => n.remove());
      return;
    }

    // Still processing tokens — show a waiting screen
    if (!isLoggedIn()) {
      _appShellBuilt = false;
      root.className = 'auth-shell';
      root.innerHTML = '<div class="page-loading"><div class="spinner"></div><p>Verifying your email…</p></div>';
      document.querySelectorAll('.app-sidebar, .app-topbar').forEach(n => n.remove());
    }
    return;
  }

  // -------------------------------------------------------------------------
  // Not logged in → always show auth screen
  // -------------------------------------------------------------------------
  if (!isLoggedIn()) {
    _appShellBuilt = false;
    root.className = 'auth-shell';
    root.innerHTML = '';
    renderAuthScreen(root, 'login');
    document.querySelectorAll('.app-sidebar, .app-topbar').forEach(n => n.remove());
    return;
  }

  // -------------------------------------------------------------------------
  // Logged in → ensure app shell is built
  // -------------------------------------------------------------------------
  if (!_appShellBuilt) {
    buildAppShell(root);
    _appShellBuilt = true;
  }

  // Highlight active nav
  updateActiveNav(route);

  // Render the page into the page container
  const page = document.getElementById('page-container');
  if (!page) return;

  // Scroll to top on route change
  page.scrollTop = 0;

  // Track last route (for potential skip logic later)
  _lastRoute = route;

  // Show loading skeleton
  page.innerHTML = '<div class="page-loading"><div class="spinner"></div><p>Loading…</p></div>';

  const routeDef = ROUTES[route] || ROUTES.dashboard;
  try {
    const result = routeDef.render(page, params);
    if (result && typeof result.then === 'function') {
      result.catch(err => {
        console.error('[router] render error:', err);
        page.innerHTML = `<div class="page-error"><h3>Failed to load page</h3><p>${escapeHtml(err.message || String(err))}</p><button class="btn btn-ghost" onclick="window.location.reload()">Reload</button></div>`;
      });
    }
  } catch (err) {
    console.error('[router] sync render error:', err);
    page.innerHTML = `<div class="page-error"><h3>Failed to load page</h3><p>${escapeHtml(err.message || String(err))}</p></div>`;
  }

  // Update document title
  document.title = `${routeDef.label} — ${APP_CONFIG.name}`;
}

// -----------------------------------------------------------------------------
// App shell — sidebar + topbar + page container
// -----------------------------------------------------------------------------
function buildAppShell(root) {
  root.className = 'app-shell';
  root.innerHTML = '';

  // Defensive: remove any stale sidebar/topbar from a previous session
  // (e.g. after sign-out → sign-in cycle).
  document.querySelectorAll('.app-sidebar, .app-topbar').forEach(n => n.remove());

  // Sidebar
  const sidebar = el('aside', { class: 'app-sidebar' });
  sidebar.appendChild(_buildSidebarBrand());
  sidebar.appendChild(_buildSidebarNav());
  sidebar.appendChild(_buildSidebarFooter());
  document.body.appendChild(sidebar);

  // Topbar
  const topbar = el('header', { class: 'app-topbar' });
  topbar.appendChild(_buildTopbarLeft());
  topbar.appendChild(_buildTopbarRight());
  document.body.appendChild(topbar);

  // Main wrapper
  const main = el('div', { class: 'app-main' }, [
    el('div', { class: 'page-container', id: 'page-container' })
  ]);
  root.appendChild(main);

  // Mobile sidebar toggle
  const menuBtn = topbar.querySelector('#menu-toggle');
  if (menuBtn) {
    menuBtn.addEventListener('click', () => {
      document.body.classList.toggle('sidebar-open');
    });
  }
  // Click outside to close on mobile
  document.addEventListener('click', (e) => {
    if (window.innerWidth > 1024) return;
    if (!document.body.classList.contains('sidebar-open')) return;
    if (e.target.closest('.app-sidebar') || e.target.closest('#menu-toggle')) return;
    document.body.classList.remove('sidebar-open');
  });
}

function _buildSidebarBrand() {
  return el('div', { class: 'sidebar-brand' }, [
    el('div', { class: 'brand-mark' }, ['M']),
    el('div', { class: 'brand-text' }, [
      el('div', { class: 'brand-name' }, ['MaintainIQ']),
      el('div', { class: 'brand-sub' }, ['Maintenance OS'])
    ])
  ]);
}

function _buildSidebarNav() {
  const nav = el('nav', { class: 'sidebar-nav', 'aria-label': 'Primary' });
  const items = Object.entries(ROUTES).filter(([_, def]) => !def.hidden);
  items.forEach(([key, def]) => {
    const a = el('a', {
      class: 'nav-item',
      href: routeTo(key),
      'data-route': key,
      onclick: (e) => {
        // Allow default hash change; close mobile sidebar
        if (window.innerWidth <= 1024) {
          document.body.classList.remove('sidebar-open');
        }
      }
    }, [
      el('span', { class: `nav-icon nav-icon-${def.icon}`, 'aria-hidden': 'true' }, [_navIcon(def.icon)]),
      el('span', { class: 'nav-label' }, [def.label])
    ]);
    nav.appendChild(a);
  });
  return nav;
}

function _buildSidebarFooter() {
  const profile = currentProfile();
  const name = profile?.full_name || 'User';
  const email = profile?.email || _currentUser?.email || '';
  const role = profile?.role || 'user';
  const footer = el('div', { class: 'sidebar-footer' }, [
    el('div', { class: 'user-chip' }, [
      el('div', { class: 'user-avatar' }, [initials(name)]),
      el('div', { class: 'user-meta' }, [
        el('div', { class: 'user-name' }, [escapeHtml(name)]),
        el('div', { class: 'user-email' }, [escapeHtml(email)])
      ])
    ]),
    el('button', {
      class: 'btn btn-ghost btn-sm btn-block',
      onclick: async () => {
        await signOut();
        window.location.hash = '';
      }
    }, ['Sign Out'])
  ]);
  return footer;
}

function _buildTopbarLeft() {
  return el('div', { class: 'topbar-left' }, [
    el('button', {
      class: 'icon-btn',
      id: 'menu-toggle',
      'aria-label': 'Toggle navigation'
    }, [el('span', { class: 'menu-icon' }, ['☰'])]),
    el('div', { class: 'topbar-title' }, ['Dashboard'])
  ]);
}

function _buildTopbarRight() {
  const profile = currentProfile();
  const right = el('div', { class: 'topbar-right' }, [
    el('button', {
      class: 'icon-btn',
      title: 'Refresh',
      onclick: () => handleRouteChange()
    }, ['↻']),
    el('a', {
      class: 'icon-btn',
      href: routeTo('profile'),
      title: 'Profile'
    }, [initials(profile?.full_name || '?')])
  ]);
  return right;
}

function updateActiveNav(route) {
  document.querySelectorAll('.nav-item').forEach(a => {
    const r = a.getAttribute('data-route');
    if (r === route || (route === 'asset-detail' && r === 'assets') || (route === 'issue-detail' && r === 'issues')) {
      a.classList.add('active');
    } else {
      a.classList.remove('active');
    }
  });
  // Update topbar title
  const titleEl = document.querySelector('.topbar-title');
  if (titleEl) {
    titleEl.textContent = (ROUTES[route] || ROUTES.dashboard).label;
  }
}

// Inline SVG icons for nav (small, monochrome)
function _navIcon(name) {
  const icons = {
    dashboard: '▦',
    assets: '⊛i',
    issues: '!',
    profile: '◉'
  };
  return icons[name] || '•';
}

// -----------------------------------------------------------------------------
// Boot
// -----------------------------------------------------------------------------
function bootRouter() {
  window.addEventListener('hashchange', handleRouteChange);
  // Initial render
  handleRouteChange();
}

// -----------------------------------------------------------------------------
// Global exposure
// -----------------------------------------------------------------------------
window.parseHash = parseHash;
window.routeTo = routeTo;
window.navigate = navigate;
window.handleRouteChange = handleRouteChange;
window.bootRouter = bootRouter;