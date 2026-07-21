/* =============================================================================
   dashboard.js — Stat cards, recent issues, status bars, asset health summary
   ============================================================================= */

async function renderDashboard(container) {
  // Page header
  const header = el('div', { class: 'page-header' }, [
    el('div', {}, [
      el('h1', { class: 'page-title' }, ['Operations Overview']),
      el('p', { class: 'page-subtitle' }, ['Real-time snapshot of assets, issues, and maintenance activity.'])
    ]),
    el('div', { class: 'page-actions' }, [
      el('button', {
        class: 'btn btn-ghost btn-sm',
        onclick: () => navigate('assets')
      }, ['View Assets']),
      el('button', {
        class: 'btn btn-primary btn-sm',
        onclick: () => navigate('issues')
      }, ['View Issues'])
    ])
  ]);
  container.innerHTML = '';
  container.appendChild(header);

  // Loading skeleton
  const statsRow = el('div', { class: 'stat-grid' });
  const contentGrid = el('div', { class: 'dashboard-grid' });
  container.appendChild(statsRow);
  container.appendChild(contentGrid);

  try {
    const { assets, issues } = await _loadDashboardData();

    // ---- Stat cards -------------------------------------------------------
    statsRow.appendChild(_statCard({
      label: 'Total Assets',
      value: assets.length,
      hint: `${assets.filter(a => a.status === 'Operational').length} operational`,
      color: 'info'
    }));
    statsRow.appendChild(_statCard({
      label: 'Open Issues',
      value: issues.filter(i => !['Resolved', 'Closed'].includes(i.status)).length,
      hint: `${issues.filter(i => i.priority === 'Critical' && !['Resolved', 'Closed'].includes(i.status)).length} critical`,
      color: 'warning'
    }));
    statsRow.appendChild(_statCard({
      label: 'Resolved (30d)',
      value: issues.filter(i => i.status === 'Resolved' && _withinDays(i.resolved_at || i.updated_at, 30)).length,
      hint: `${issues.filter(i => i.status === 'Closed').length} closed total`,
      color: 'success'
    }));
    statsRow.appendChild(_statCard({
      label: 'Out of Service',
      value: assets.filter(a => a.status === 'Out of Service').length,
      hint: `${assets.filter(a => a.status === 'Under Maintenance').length} in maintenance`,
      color: 'danger'
    }));

    // ---- Asset status bars ----------------------------------------------
    contentGrid.appendChild(_statusBreakdownCard(assets));

    // ---- Issue priority breakdown ---------------------------------------
    contentGrid.appendChild(_priorityBreakdownCard(issues));

    // ---- Recent issues ---------------------------------------------------
    container.appendChild(_recentIssuesCard(issues));

    // ---- Maintenance-needed assets --------------------------------------
    container.appendChild(_upcomingServiceCard(assets));

  } catch (err) {
    console.error('[dashboard] render error:', err);
    const msg = err.message || String(err);
    const isSetupError = msg.includes('Could not find the table') || msg.includes('schema cache');
    container.appendChild(el('div', { class: 'page-error' }, [
      el('h3', {}, [isSetupError ? 'Setup Incomplete' : 'Could not load dashboard']),
      el('p', {}, [isSetupError
        ? 'The database schema has not been set up yet. An administrator must run the SQL script from the README in Supabase → SQL Editor.'
        : msg]),
      isSetupError
        ? el('a', { class: 'btn btn-primary', href: 'https://supabase.com/dashboard/project/hnkaswxtghuittjyspgq/sql/new', target: '_blank', rel: 'noopener' }, ['Open Supabase SQL Editor →'])
        : el('button', { class: 'btn btn-ghost', onclick: () => handleRouteChange() }, ['Retry'])
    ]));
  }
}

// -----------------------------------------------------------------------------
// Data loaders
// -----------------------------------------------------------------------------
async function _loadDashboardData() {
  const sb = getSupabase();

  // Assets: pull all (Supabase returns up to 1000 by default)
  const { data: assets, error: aErr } = await sb
    .from('assets')
    .select('id, code, name, category, location, status, condition, last_service_date, next_service_date, assigned_technician_id, updated_at')
    .order('created_at', { ascending: false });
  if (aErr) throw new Error(aErr.message);

  // Issues: pull recent 100
  const { data: issues, error: iErr } = await sb
    .from('issues')
    .select('id, issue_number, asset_id, title, priority, status, category, created_at, updated_at, resolved_at, reporter_name, assets(code, name)')
    .order('created_at', { ascending: false })
    .limit(100);
  if (iErr) throw new Error(iErr.message);

  return { assets: assets || [], issues: issues || [] };
}

function _withinDays(dateStr, days) {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return false;
  return (Date.now() - d.getTime()) <= days * 24 * 60 * 60 * 1000;
}

// -----------------------------------------------------------------------------
// Cards
// -----------------------------------------------------------------------------

function _statCard({ label, value, hint, color = 'info' }) {
  const c = semanticColor(color);
  return el('div', { class: 'stat-card' }, [
    el('div', { class: 'stat-card-top' }, [
      el('div', { class: 'stat-icon', style: `background:${c.bg};color:${c.fg};` }, [String(value)])
    ]),
    el('div', { class: 'stat-card-body' }, [
      el('div', { class: 'stat-label' }, [label]),
      hint ? el('div', { class: 'stat-hint' }, [hint]) : null
    ].filter(Boolean))
  ]);
}

function _statusBreakdownCard(assets) {
  const counts = {};
  ASSET_STATUSES.forEach(s => counts[s] = 0);
  assets.forEach(a => { counts[a.status] = (counts[a.status] || 0) + 1; });
  const total = assets.length || 1;

  const rows = ASSET_STATUSES.map(status => {
    const count = counts[status];
    const pct = Math.round((count / total) * 100);
    const c = assetStatusColor(status);
    return el('div', { class: 'bar-row' }, [
      el('div', { class: 'bar-row-top' }, [
        el('span', { class: 'bar-label' }, [status]),
        el('span', { class: 'bar-value' }, [String(count)])
      ]),
      el('div', { class: 'bar-track' }, [
        el('div', { class: 'bar-fill', style: `width:${pct}%;background:${c.fg};` })
      ])
    ]);
  });

  return el('div', { class: 'card' }, [
    el('div', { class: 'card-header' }, [
      el('h3', { class: 'card-title' }, ['Asset Status Breakdown']),
      el('span', { class: 'card-meta' }, [`${assets.length} total`])
    ]),
    el('div', { class: 'card-body' }, rows)
  ]);
}

function _priorityBreakdownCard(issues) {
  const counts = {};
  PRIORITIES.forEach(p => counts[p] = 0);
  issues.forEach(i => { counts[i.priority] = (counts[i.priority] || 0) + 1; });
  const total = issues.length || 1;

  const rows = PRIORITIES.map(priority => {
    const count = counts[priority];
    const pct = Math.round((count / total) * 100);
    const c = priorityColor(priority);
    return el('div', { class: 'bar-row' }, [
      el('div', { class: 'bar-row-top' }, [
        el('span', { class: 'bar-label' }, [priority]),
        el('span', { class: 'bar-value' }, [String(count)])
      ]),
      el('div', { class: 'bar-track' }, [
        el('div', { class: 'bar-fill', style: `width:${pct}%;background:${c.fg};` })
      ])
    ]);
  });

  return el('div', { class: 'card' }, [
    el('div', { class: 'card-header' }, [
      el('h3', { class: 'card-title' }, ['Issue Priority Mix']),
      el('span', { class: 'card-meta' }, [`${issues.length} total`])
    ]),
    el('div', { class: 'card-body' }, rows)
  ]);
}

function _recentIssuesCard(issues) {
  const recent = issues.slice(0, 6);
  const items = recent.length === 0
    ? [el('div', { class: 'empty-state' }, ['No issues reported yet.'])]
    : recent.map(i => {
        const asset = i.assets || {};
        return el('a', {
          class: 'issue-row',
          href: routeTo('issue-detail', { id: i.id })
        }, [
          el('div', { class: 'issue-row-main' }, [
            el('div', { class: 'issue-row-title' }, [escapeHtml(i.title || 'Untitled issue')]),
            el('div', { class: 'issue-row-meta' }, [
              el('span', { class: 'mono' }, [escapeHtml(i.issue_number || '—')]),
              el('span', { class: 'dot-sep' }, ['•']),
              el('span', {}, [escapeHtml(asset.name || 'Unknown asset')]),
              el('span', { class: 'dot-sep' }, ['•']),
              el('span', {}, [timeAgo(i.created_at)])
            ])
          ]),
          el('div', { class: 'issue-row-badges' }, [
            el('span', { class: 'badge', style: badgeInline(ISSUE_STATUS_COLORS[i.status] || 'neutral') }, [escapeHtml(i.status)]),
            el('span', { class: 'badge', style: badgeInline(PRIORITY_COLORS[i.priority] || 'neutral') }, [escapeHtml(i.priority)])
          ])
        ]);
      });

  return el('div', { class: 'card recent-issues-card' }, [
    el('div', { class: 'card-header' }, [
      el('h3', { class: 'card-title' }, ['Recent Issues']),
      el('a', { class: 'card-link', href: routeTo('issues') }, ['View all →'])
    ]),
    el('div', { class: 'card-body issue-list' }, items)
  ]);
}

function _upcomingServiceCard(assets) {
  const today = new Date();
  const upcoming = assets
    .filter(a => a.next_service_date && new Date(a.next_service_date) >= today)
    .sort((a, b) => new Date(a.next_service_date) - new Date(b.next_service_date))
    .slice(0, 5);
  const overdue = assets.filter(a => a.next_service_date && new Date(a.next_service_date) < today);

  const items = (overdue.length === 0 && upcoming.length === 0)
    ? [el('div', { class: 'empty-state' }, ['No scheduled services.'])]
    : [
        ...overdue.slice(0, 3).map(a => _serviceRow(a, true)),
        ...upcoming.map(a => _serviceRow(a, false))
      ];

  return el('div', { class: 'card' }, [
    el('div', { class: 'card-header' }, [
      el('h3', { class: 'card-title' }, ['Upcoming Service']),
      overdue.length > 0
        ? el('span', { class: 'card-meta', style: 'color:#EF4444;' }, [`${overdue.length} overdue`])
        : null
    ].filter(Boolean)),
    el('div', { class: 'card-body service-list' }, items)
  ]);
}

function _serviceRow(asset, isOverdue) {
  return el('a', {
    class: `service-row ${isOverdue ? 'overdue' : ''}`,
    href: routeTo('asset-detail', { id: asset.id })
  }, [
    el('div', { class: 'service-row-main' }, [
      el('div', { class: 'service-row-title' }, [escapeHtml(asset.name || 'Unnamed asset')]),
      el('div', { class: 'service-row-meta' }, [
        el('span', { class: 'mono' }, [escapeHtml(asset.code || '—')]),
        el('span', { class: 'dot-sep' }, ['•']),
        el('span', {}, [escapeHtml(asset.location || '—')])
      ])
    ]),
    el('div', { class: 'service-row-date' }, [
      el('span', { class: `date-pill ${isOverdue ? 'danger' : 'neutral'}` }, [
        isOverdue ? 'Overdue' : 'Due',
        ' · ',
        formatDate(asset.next_service_date)
      ])
    ])
  ]);
}

// -----------------------------------------------------------------------------
// Profile page (rendered when route = 'profile')
// -----------------------------------------------------------------------------
function renderProfile(container) {
  const p = currentProfile();
  const u = currentUser();
  container.innerHTML = '';

  container.appendChild(el('div', { class: 'page-header' }, [
    el('h1', { class: 'page-title' }, ['My Profile']),
    el('p', { class: 'page-subtitle' }, ['Account details and session info.'])
  ]));

  if (!p) {
    container.appendChild(el('div', { class: 'card' }, [
      el('div', { class: 'card-body' }, ['No profile loaded.'])
    ]));
    return;
  }

  const card = el('div', { class: 'card profile-card' });
  card.appendChild(el('div', { class: 'card-header' }, [
    el('h3', { class: 'card-title' }, ['Account'])
  ]));
  const body = el('div', { class: 'card-body' });
  body.appendChild(_profileRow('Name', p.full_name));
  body.appendChild(_profileRow('Email', p.email || u?.email));
  body.appendChild(_profileRow('Role', p.role));
  body.appendChild(_profileRow('User ID', u?.id, true));
  body.appendChild(_profileRow('Last sign-in', formatDateTime(u?.last_sign_in_at)));
  body.appendChild(_profileRow('Member since', formatDate(p.created_at || u?.created_at)));
  card.appendChild(body);
  container.appendChild(card);

  // Sign out section
  container.appendChild(el('div', { class: 'card' }, [
    el('div', { class: 'card-header' }, [el('h3', { class: 'card-title' }, ['Session'])]),
    el('div', { class: 'card-body' }, [
      el('button', {
        class: 'btn btn-danger',
        onclick: async () => {
          await signOut();
          window.location.hash = '';
        }
      }, ['Sign out of all sessions on this device'])
    ])
  ]));
}

function _profileRow(label, value, mono = false) {
  return el('div', { class: 'profile-row' }, [
    el('div', { class: 'profile-row-label' }, [label]),
    el('div', { class: `profile-row-value ${mono ? 'mono' : ''}` }, [escapeHtml(value || '—')])
  ]);
}

// -----------------------------------------------------------------------------
// Global exposure
// -----------------------------------------------------------------------------
window.renderDashboard = renderDashboard;
window.renderProfile = renderProfile;
