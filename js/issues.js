/* =============================================================================
   issues.js — Issue list, search, filter by status/priority/category, create
   ============================================================================= */

const _issueFilters = {
  search: '',
  status: '',
  priority: '',
  category: '',
  asset: '',
  sort: 'created_desc'
};

async function renderIssueList(container, params) {
  // Pre-fill from query (e.g. clicked "Report New Issue" on asset detail)
  if (params?.asset) _issueFilters.asset = params.asset;
  const wantsNew = params?.new === '1';

  container.innerHTML = '';

  // Header
  container.appendChild(el('div', { class: 'page-header' }, [
    el('div', {}, [
      el('h1', { class: 'page-title' }, ['Issues']),
      el('p', { class: 'page-subtitle' }, ['Triage, assign, and resolve maintenance issues across all assets.'])
    ]),
    el('div', { class: 'page-actions' }, [
      el('button', {
        class: 'btn btn-primary',
        onclick: () => _openIssueModal()
      }, ['+ Report Issue'])
    ])
  ]));

  // Filter bar
  container.appendChild(_buildIssueFilterBar());

  // Issue table card
  const card = el('div', { class: 'card issue-table-card' });
  card.appendChild(el('div', { class: 'card-header' }, [
    el('h3', { class: 'card-title' }, ['All Issues']),
    el('span', { class: 'card-meta', id: 'issue-count' }, ['—'])
  ]));
  const body = el('div', { class: 'card-body table-wrap', id: 'issue-table-body' }, [
    el('div', { class: 'page-loading' }, [el('div', { class: 'spinner' }, []), el('p', {}, ['Loading issues…'])])
  ]);
  card.appendChild(body);
  container.appendChild(card);

  // Initial load
  await _refreshIssueTable();

  // If "new=1" was requested, open the modal immediately
  if (wantsNew) {
    // Clear the flag so it doesn't re-open on refresh
    const newHash = window.location.hash.replace(/([?&])new=1(&?)/, (m, p1, p2) =>
      p2 === '&' ? p1 : (p1 === '?' ? '' : ''));
    if (newHash !== window.location.hash) {
      window.history.replaceState(null, '', newHash);
    }
    setTimeout(() => _openIssueModal(_issueFilters.asset), 100);
  }
}

// -----------------------------------------------------------------------------
// Filter bar
// -----------------------------------------------------------------------------
function _buildIssueFilterBar() {
  const bar = el('div', { class: 'filter-bar' });
  bar.appendChild(el('div', { class: 'filter-search' }, [
    el('input', {
      class: 'form-input',
      type: 'search',
      placeholder: 'Search by title, issue number, or reporter…',
      value: _issueFilters.search,
      oninput: debounce((e) => {
        _issueFilters.search = e.target.value;
        _refreshIssueTable();
      }, 250)
    })
  ]));

  bar.appendChild(_filterSelect('Status', 'status', [''].concat(ISSUE_STATUSES), _issueFilters.status));
  bar.appendChild(_filterSelect('Priority', 'priority', [''].concat(PRIORITIES), _issueFilters.priority));
  bar.appendChild(_filterSelect('Category', 'category', [''].concat(ISSUE_CATEGORIES), _issueFilters.category));
  bar.appendChild(_filterSelect('Sort', 'sort', [
    { value: 'created_desc', label: 'Newest' },
    { value: 'created_asc', label: 'Oldest' },
    { value: 'priority_desc', label: 'Priority High→Low' },
    { value: 'updated_desc', label: 'Recently Updated' },
    { value: 'status_asc', label: 'Status A→Z' }
  ], _issueFilters.sort));

  const hasFilters = _issueFilters.search || _issueFilters.status || _issueFilters.priority ||
                     _issueFilters.category || _issueFilters.asset;
  if (hasFilters) {
    bar.appendChild(el('button', {
      class: 'btn btn-ghost btn-sm',
      onclick: () => {
        Object.assign(_issueFilters, {
          search: '', status: '', priority: '', category: '', asset: '', sort: 'created_desc'
        });
        // Strip ?asset= from hash
        window.location.hash = '#/issues';
      }
    }, ['Clear filters']));
  }

  return bar;
}

// -----------------------------------------------------------------------------
// Issue table
// -----------------------------------------------------------------------------
async function _refreshIssueTable() {
  const body = document.getElementById('issue-table-body');
  if (!body) return;
  body.innerHTML = '<div class="page-loading"><div class="spinner"></div></div>';

  let query = getSupabase().from('issues').select(`
    id, issue_number, title, status, priority, category,
    created_at, updated_at, resolved_at, reporter_name,
    assets(id, code, name)
  `);

  if (_issueFilters.search) {
    const s = _issueFilters.search.trim();
    query = query.or(`title.ilike.%${s}%,issue_number.ilike.%${s}%,reporter_name.ilike.%${s}%`);
  }
  if (_issueFilters.status)   query = query.eq('status', _issueFilters.status);
  if (_issueFilters.priority) query = query.eq('priority', _issueFilters.priority);
  if (_issueFilters.category) query = query.eq('category', _issueFilters.category);
  if (_issueFilters.asset)    query = query.eq('asset_id', _issueFilters.asset);

  switch (_issueFilters.sort) {
    case 'created_asc':   query = query.order('created_at', { ascending: true });  break;
    case 'priority_desc':
      // Critical > High > Medium > Low — use case-when via raw? Use array index mapping
      query = query.order('priority', { ascending: false });
      break;
    case 'updated_desc':  query = query.order('updated_at', { ascending: false }); break;
    case 'status_asc':    query = query.order('status', { ascending: true });  break;
    case 'created_desc':
    default:              query = query.order('created_at', { ascending: false });
  }

  const { data, error } = await query.limit(500);
  if (error) {
    body.innerHTML = `<div class="page-error"><p>${escapeHtml(error.message)}</p></div>`;
    return;
  }

  // Re-sort priority in JS (Supabase can't easily do CASE-WHEN via the JS client)
  if (_issueFilters.sort === 'priority_desc') {
    const order = { Critical: 0, High: 1, Medium: 2, Low: 3 };
    data.sort((a, b) => (order[a.priority] ?? 99) - (order[b.priority] ?? 99));
  }

  const countEl = document.getElementById('issue-count');
  if (countEl) countEl.textContent = `${data.length} issue${data.length === 1 ? '' : 's'}`;

  if (data.length === 0) {
    body.innerHTML = `
      <div class="empty-state">
        <p>No issues match your filters.</p>
        <button class="btn btn-primary btn-sm" onclick="_openIssueModal()">+ Report an issue</button>
      </div>`;
    return;
  }

  body.innerHTML = '';
  const table = el('table', { class: 'data-table issue-table' });
  table.appendChild(el('thead', {}, [el('tr', {}, [
    el('th', {}, ['Issue #']),
    el('th', {}, ['Title']),
    el('th', {}, ['Asset']),
    el('th', {}, ['Priority']),
    el('th', {}, ['Status']),
    el('th', {}, ['Reporter']),
    el('th', {}, ['Reported'])
  ])]));

  const tbody = el('tbody', {});
  data.forEach((i, idx) => {
    const asset = i.assets || {};
    const tr = el('tr', {
      class: `${idx % 2 === 1 ? 'zebra' : ''} ${i.priority === 'Critical' ? 'row-critical' : ''}`,
      style: { cursor: 'pointer' }
    });
    tr.innerHTML = `
      <td class="mono">${escapeHtml(i.issue_number || '—')}</td>
      <td>${escapeHtml(i.title || 'Untitled')}</td>
      <td>${escapeHtml(asset.name || '—')} <span class="muted mono">${escapeHtml(asset.code || '')}</span></td>
      <td>${priorityBadge(i.priority)}</td>
      <td>${issueStatusBadge(i.status)}</td>
      <td>${escapeHtml(i.reporter_name || 'Anonymous')}</td>
      <td>${timeAgo(i.created_at)}</td>
    `;
    tr.addEventListener('click', () => navigate('issue-detail', { id: i.id }));
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  body.appendChild(table);
}

// -----------------------------------------------------------------------------
// Create issue modal
// -----------------------------------------------------------------------------
async function _openIssueModal(prefillAssetId = null) {
  // Load assets list (for the asset dropdown)
  const sb = getSupabase();
  const { data: assets, error } = await sb.from('assets')
    .select('id, code, name, location')
    .order('name', { ascending: true })
    .limit(500);
  if (error) { toast(error.message, 'error'); return; }

  _showModal(_buildIssueModalContent(assets, prefillAssetId), { size: 'lg' });
}

function _buildIssueModalContent(assets, prefillAssetId) {
  const wrap = el('div', { class: 'modal-content' });
  wrap.appendChild(el('div', { class: 'modal-header' }, [
    el('h2', { class: 'modal-title' }, ['Report New Issue']),
    el('button', { class: 'modal-close', onclick: () => _closeModal() }, ['×'])
  ]));

  const form = el('form', { class: 'modal-form', id: 'issue-form' });

  // Asset selector
  const assetWrap = el('div', { class: 'form-field' }, [
    el('label', { class: 'form-label', for: 'f-asset_id' }, ['Asset *']),
    el('select', { class: 'form-input', id: 'f-asset_id', name: 'asset_id', required: true }, [
      el('option', { value: '' }, ['— Select asset —']),
      ...assets.map(a => {
        const o = el('option', { value: a.id }, [
          `${a.name} (${a.code})${a.location ? ' · ' + a.location : ''}`
        ]);
        if (prefillAssetId && a.id === prefillAssetId) o.selected = true;
        return o;
      })
    ]),
    el('div', { class: 'form-hint' }, ['The asset this issue is about.'])
  ]);
  form.appendChild(assetWrap);

  // Title
  form.appendChild(_field('Issue Title *', 'title', 'text', '', {
    placeholder: 'Short summary, e.g. "Projector flickering on HDMI"',
    required: true
  }));

  // Description
  form.appendChild(_textareaField('Description *', 'description', '', {
    placeholder: 'Describe the problem in detail. When did it start? What have you observed?',
    rows: 5,
    required: true
  }));

  // Category + Priority
  const catPrio = el('div', { class: 'form-row' });
  catPrio.appendChild(_selectField('Category', 'category', ISSUE_CATEGORIES, 'Other'));
  catPrio.appendChild(_selectField('Priority', 'priority', PRIORITIES, 'Medium'));
  form.appendChild(catPrio);

  // Reporter info (auto-filled if logged in)
  const profile = currentProfile();
  const reporterRow = el('div', { class: 'form-row' });
  reporterRow.appendChild(_field('Reporter Name', 'reporter_name', 'text',
    profile?.full_name || '', { placeholder: 'Your name' }));
  reporterRow.appendChild(_field('Reporter Contact', 'reporter_contact', 'text',
    profile?.email || '', { placeholder: 'Email or phone (optional)' }));
  form.appendChild(reporterRow);

  // Footer
  const footer = el('div', { class: 'modal-footer' });
  footer.appendChild(el('div', { class: 'spacer' }, []));
  footer.appendChild(el('button', {
    class: 'btn btn-ghost',
    type: 'button',
    onclick: () => _closeModal()
  }, ['Cancel']));
  footer.appendChild(el('button', {
    class: 'btn btn-primary',
    type: 'submit'
  }, ['Submit Issue']));
  form.appendChild(footer);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    await _submitIssueForm(form);
  });

  wrap.appendChild(form);
  return wrap;
}

async function _submitIssueForm(form) {
  const fd = new FormData(form);
  const sb = getSupabase();

  const assetId = (fd.get('asset_id') || '').toString();
  const title = (fd.get('title') || '').toString().trim();
  const description = (fd.get('description') || '').toString().trim();
  if (!assetId) { toast('Please select an asset.', 'error'); return; }
  if (!title) { toast('Please enter an issue title.', 'error'); return; }
  if (!description) { toast('Please describe the issue.', 'error'); return; }

  const submitBtn = form.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  submitBtn.textContent = 'Submitting…';

  try {
    // Get the next issue number sequence (count of issues in current year + 1)
    const yearStart = new Date(new Date().getFullYear(), 0, 1).toISOString();
    const { count } = await sb.from('issues')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', yearStart);
    const issueNumber = generateIssueNumber((count || 0) + 1);

    const profile = currentProfile();
    const payload = {
      issue_number: issueNumber,
      asset_id: assetId,
      title,
      description,
      category: (fd.get('category') || 'Other').toString(),
      priority: (fd.get('priority') || 'Medium').toString(),
      status: 'Reported',
      reporter_name: (fd.get('reporter_name') || '').toString().trim() || null,
      reporter_contact: (fd.get('reporter_contact') || '').toString().trim() || null,
      created_by: profile?.id || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    const { data, error } = await sb.from('issues').insert(payload).select().single();
    if (error) throw error;

    // Update asset status to "Issue Reported"
    await sb.from('assets').update({
      status: 'Issue Reported',
      updated_at: new Date().toISOString()
    }).eq('id', assetId);

    // Record history
    await _recordHistory(assetId, data.id, 'issue_reported', `Issue ${issueNumber} reported: ${title}`);

    toast(`Issue ${issueNumber} submitted.`, 'success');
    _closeModal();
    navigate('issue-detail', { id: data.id });
  } catch (err) {
    console.error(err);
    toast(err.message || 'Failed to submit issue.', 'error');
    submitBtn.disabled = false;
    submitBtn.textContent = 'Submit Issue';
  }
}

// -----------------------------------------------------------------------------
// Global exposure
// -----------------------------------------------------------------------------
window.renderIssueList = renderIssueList;
window._openIssueModal = _openIssueModal;
