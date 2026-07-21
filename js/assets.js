/* =============================================================================
   assets.js — Asset list, search, filter, add/edit/delete modal
   ============================================================================= */

// Module-local filter state
const _assetFilters = {
  search: '',
  status: '',
  category: '',
  condition: '',
  sort: 'updated_desc'
};

// Cache of technicians for the assignee dropdown
let _technicianCache = null;

async function renderAssetList(container) {
  container.innerHTML = '';

  // Header
  container.appendChild(el('div', { class: 'page-header' }, [
    el('div', {}, [
      el('h1', { class: 'page-title' }, ['Assets']),
      el('p', { class: 'page-subtitle' }, ['Register, search, and manage physical asset records.'])
    ]),
    el('div', { class: 'page-actions' }, [
      isAdmin()
        ? el('button', { class: 'btn btn-primary', onclick: () => _openAssetModal() }, ['+ New Asset'])
        : null
    ].filter(Boolean))
  ]));

  // Filter bar
  container.appendChild(_buildFilterBar());

  // Asset table card
  const card = el('div', { class: 'card asset-table-card' });
  card.appendChild(el('div', { class: 'card-header' }, [
    el('h3', { class: 'card-title' }, ['Asset Registry']),
    el('span', { class: 'card-meta', id: 'asset-count' }, ['—'])
  ]));
  const body = el('div', { class: 'card-body table-wrap', id: 'asset-table-body' }, [
    el('div', { class: 'page-loading' }, [el('div', { class: 'spinner' }, []), el('p', {}, ['Loading assets…'])])
  ]);
  card.appendChild(body);
  container.appendChild(card);

  // Initial load
  await _refreshAssetTable();
}

// -----------------------------------------------------------------------------
// Filter bar
// -----------------------------------------------------------------------------
function _buildFilterBar() {
  const bar = el('div', { class: 'filter-bar' });

  // Search input
  bar.appendChild(el('div', { class: 'filter-search' }, [
    el('input', {
      class: 'form-input',
      type: 'search',
      placeholder: 'Search by name, code, or location…',
      value: _assetFilters.search,
      oninput: debounce((e) => {
        _assetFilters.search = e.target.value;
        _refreshAssetTable();
      }, 250)
    })
  ]));

  // Status select
  bar.appendChild(_filterSelect('Status', 'status', [''].concat(ASSET_STATUSES), _assetFilters.status));
  // Category select
  bar.appendChild(_filterSelect('Category', 'category', [''].concat(ASSET_CATEGORIES), _assetFilters.category));
  // Condition select
  bar.appendChild(_filterSelect('Condition', 'condition', [''].concat(ASSET_CONDITIONS), _assetFilters.condition));
  // Sort select
  bar.appendChild(_filterSelect('Sort', 'sort', [
    { value: 'updated_desc', label: 'Recently Updated' },
    { value: 'created_desc', label: 'Newest' },
    { value: 'name_asc', label: 'Name A→Z' },
    { value: 'name_desc', label: 'Name Z→A' },
    { value: 'status_asc', label: 'Status A→Z' }
  ], _assetFilters.sort));

  // Reset button
  if (_assetFilters.search || _assetFilters.status || _assetFilters.category || _assetFilters.condition) {
    bar.appendChild(el('button', {
      class: 'btn btn-ghost btn-sm',
      onclick: () => {
        _assetFilters.search = '';
        _assetFilters.status = '';
        _assetFilters.category = '';
        _assetFilters.condition = '';
        _assetFilters.sort = 'updated_desc';
        // Re-render whole page to clear inputs
        handleRouteChange();
      }
    }, ['Clear filters']));
  }

  return bar;
}

function _filterSelect(label, key, options, current) {
  const wrap = el('div', { class: 'filter-select' }, [
    el('label', { class: 'filter-label' }, [label]),
    el('select', {
      class: 'form-input',
      onchange: (e) => {
        _assetFilters[key] = e.target.value;
        _refreshAssetTable();
      }
    }, options.map(opt => {
      const val = typeof opt === 'string' ? opt : opt.value;
      const lbl = typeof opt === 'string' ? (opt || `All ${label}`) : opt.label;
      const o = el('option', { value: val }, [lbl]);
      if (val === current) o.selected = true;
      return o;
    }))
  ]);
  return wrap;
}

// -----------------------------------------------------------------------------
// Asset table
// -----------------------------------------------------------------------------
async function _refreshAssetTable() {
  const body = document.getElementById('asset-table-body');
  if (!body) return;
  body.innerHTML = '<div class="page-loading"><div class="spinner"></div></div>';

  let query = getSupabase().from('assets').select(`
    id, code, name, category, location, status, condition,
    last_service_date, next_service_date, updated_at, created_at,
    assigned_technician_id
  `);

  if (_assetFilters.search) {
    const s = _assetFilters.search.trim();
    query = query.or(`name.ilike.%${s}%,code.ilike.%${s}%,location.ilike.%${s}%`);
  }
  if (_assetFilters.status) query = query.eq('status', _assetFilters.status);
  if (_assetFilters.category) query = query.eq('category', _assetFilters.category);
  if (_assetFilters.condition) query = query.eq('condition', _assetFilters.condition);

  switch (_assetFilters.sort) {
    case 'created_desc': query = query.order('created_at', { ascending: false }); break;
    case 'name_asc':     query = query.order('name', { ascending: true });  break;
    case 'name_desc':    query = query.order('name', { ascending: false }); break;
    case 'status_asc':   query = query.order('status', { ascending: true });  break;
    case 'updated_desc':
    default:             query = query.order('updated_at', { ascending: false });
  }

  const { data, error } = await query.limit(500);
  if (error) {
    body.innerHTML = `<div class="page-error"><p>${escapeHtml(error.message)}</p></div>`;
    return;
  }

  const countEl = document.getElementById('asset-count');
  if (countEl) countEl.textContent = `${data.length} asset${data.length === 1 ? '' : 's'}`;

  if (data.length === 0) {
    body.innerHTML = `
      <div class="empty-state">
        <p>No assets match your filters.</p>
        ${isAdmin() ? '<button class="btn btn-primary btn-sm" onclick="_openAssetModal()">+ Register a new asset</button>' : ''}
      </div>`;
    return;
  }

  body.innerHTML = '';
  const table = el('table', { class: 'data-table' });
  // Head
  table.appendChild(el('thead', {}, [el('tr', {}, [
    el('th', {}, ['Code']),
    el('th', {}, ['Name']),
    el('th', {}, ['Category']),
    el('th', {}, ['Location']),
    el('th', {}, ['Status']),
    el('th', {}, ['Condition']),
    el('th', {}, ['Next Service']),
    el('th', {}, ['Updated'])
  ])]));
  // Body
  const tbody = el('tbody', {});
  data.forEach((a, i) => {
    const tr = el('tr', {
      class: i % 2 === 1 ? 'zebra' : '',
      style: { cursor: 'pointer' }
    });
    // Set innerHTML FIRST (before any event listeners), then attach the click
    // handler. Setting innerHTML wipes existing listeners, so order matters.
    tr.innerHTML = `
      <td class="mono">${escapeHtml(a.code || '—')}</td>
      <td>${escapeHtml(a.name || 'Unnamed')}</td>
      <td>${escapeHtml(a.category || '—')}</td>
      <td>${escapeHtml(a.location || '—')}</td>
      <td>${assetStatusBadge(a.status)}</td>
      <td>${escapeHtml(a.condition || '—')}</td>
      <td>${a.next_service_date ? formatDate(a.next_service_date) : '—'}</td>
      <td>${timeAgo(a.updated_at)}</td>
    `;
    tr.addEventListener('click', () => navigate('asset-detail', { id: a.id }));
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  body.appendChild(table);
}

// -----------------------------------------------------------------------------
// Asset modal — create / edit / delete
// -----------------------------------------------------------------------------
async function _openAssetModal(assetId = null) {
  if (!isAdmin()) {
    toast('Only administrators can add or edit assets.', 'warning');
    return;
  }

  // Ensure technicians are cached
  if (!_technicianCache) {
    const sb = getSupabase();
    const { data, error } = await sb
      .from('profiles')
      .select('id, full_name, email')
      .eq('role', 'technician')
      .order('full_name', { ascending: true });
    if (!error) _technicianCache = data || [];
  }

  // Load existing asset if editing
  let asset = null;
  if (assetId) {
    const sb = getSupabase();
    const { data, error } = await sb.from('assets').select('*').eq('id', assetId).maybeSingle();
    if (error) { toast(error.message, 'error'); return; }
    asset = data;
  }

  _showModal(_buildAssetModalContent(asset), { size: 'lg' });
}

function _buildAssetModalContent(asset) {
  const isEdit = !!asset;
  const wrap = el('div', { class: 'modal-content' });
  wrap.appendChild(el('div', { class: 'modal-header' }, [
    el('h2', { class: 'modal-title' }, [isEdit ? 'Edit Asset' : 'Register New Asset']),
    el('button', { class: 'modal-close', 'aria-label': 'Close', onclick: () => _closeModal() }, ['×'])
  ]));

  const form = el('form', { class: 'modal-form', id: 'asset-form' });

  // Code (auto-generated on create, editable)
  if (!isEdit) {
    form.appendChild(el('div', { class: 'form-hint' }, [
      'Asset code will be auto-generated from category + location. You can override it below.'
    ]));
  }
  form.appendChild(_field('Asset Code', 'code', 'text', asset?.code || '', {
    placeholder: 'e.g. HVAC-LAB-0001',
    mono: true,
    hint: 'Must be unique. Letters, numbers, and dashes only.'
  }));

  form.appendChild(_field('Asset Name *', 'name', 'text', asset?.name || '', {
    placeholder: 'e.g. Classroom Projector 01',
    required: true
  }));

  // Category + Location
  const catLoc = el('div', { class: 'form-row' });
  catLoc.appendChild(_selectField('Category *', 'category', ASSET_CATEGORIES, asset?.category || '', { required: true }));
  catLoc.appendChild(_field('Location *', 'location', 'text', asset?.location || '', {
    placeholder: 'e.g. Lab 2, Floor 3',
    required: true
  }));
  form.appendChild(catLoc);

  // Model + Serial
  const modelSerial = el('div', { class: 'form-row' });
  modelSerial.appendChild(_field('Model', 'model', 'text', asset?.model || '', { placeholder: 'Optional' }));
  modelSerial.appendChild(_field('Serial Number', 'serial_number', 'text', asset?.serial_number || '', {
    placeholder: 'Optional', mono: true
  }));
  form.appendChild(modelSerial);

  // Status + Condition
  const statCond = el('div', { class: 'form-row' });
  statCond.appendChild(_selectField('Status', 'status', ASSET_STATUSES, asset?.status || 'Operational'));
  statCond.appendChild(_selectField('Condition', 'condition', ASSET_CONDITIONS, asset?.condition || 'Good'));
  form.appendChild(statCond);

  // Assigned technician
  const techWrap = el('div', { class: 'form-field' }, [
    el('label', { class: 'form-label', for: 'f-assigned' }, ['Assigned Technician']),
    el('select', { class: 'form-input', id: 'f-assigned', name: 'assigned_technician_id' }, [
      el('option', { value: '' }, ['— Unassigned —']),
      ..._technicianCache.map(t => {
        const o = el('option', { value: t.id }, [`${t.full_name} (${t.email})`]);
        if (asset?.assigned_technician_id === t.id) o.selected = true;
        return o;
      })
    ])
  ]);
  form.appendChild(techWrap);

  // Service dates
  const dates = el('div', { class: 'form-row' });
  dates.appendChild(_field('Last Service Date', 'last_service_date', 'date',
    asset?.last_service_date ? asset.last_service_date.substring(0, 10) : ''));
  dates.appendChild(_field('Next Service Date', 'next_service_date', 'date',
    asset?.next_service_date ? asset.next_service_date.substring(0, 10) : ''));
  form.appendChild(dates);

  // Notes
  form.appendChild(_textareaField('Notes', 'notes', asset?.notes || '', {
    placeholder: 'Optional internal notes (not shown on public page).',
    rows: 3
  }));

  // Auto-generate code when creating
  if (!isEdit) {
    const catSel = form.querySelector('[name="category"]');
    const locInp = form.querySelector('[name="location"]');
    const codeInp = form.querySelector('[name="code"]');
    const updateCode = () => {
      if (codeInp.dataset.touched === 'true') return; // don't override manual edits
      const seq = Math.floor(Math.random() * 9000) + 1000;
      codeInp.value = generateAssetCode(catSel.value, locInp.value, seq);
    };
    catSel.addEventListener('change', updateCode);
    locInp.addEventListener('input', debounce(updateCode, 400));
    codeInp.addEventListener('input', () => { codeInp.dataset.touched = 'true'; });
    updateCode();
  }

  // Footer
  const footer = el('div', { class: 'modal-footer' });
  if (isEdit) {
    footer.appendChild(el('button', {
      class: 'btn btn-danger',
      type: 'button',
      onclick: () => _confirmDeleteAsset(asset)
    }, ['Delete Asset']));
  }
  footer.appendChild(el('div', { class: 'spacer' }, []));
  footer.appendChild(el('button', {
    class: 'btn btn-ghost',
    type: 'button',
    onclick: () => _closeModal()
  }, ['Cancel']));
  footer.appendChild(el('button', {
    class: 'btn btn-primary',
    type: 'submit'
  }, [isEdit ? 'Save Changes' : 'Create Asset']));
  form.appendChild(footer);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    await _submitAssetForm(form, asset);
  });

  wrap.appendChild(form);
  return wrap;
}

async function _submitAssetForm(form, existing) {
  const fd = new FormData(form);
  const sb = getSupabase();

  // Validate
  const name = (fd.get('name') || '').toString().trim();
  const code = (fd.get('code') || '').toString().trim();
  const category = (fd.get('category') || '').toString();
  const location = (fd.get('location') || '').toString().trim();
  if (!name) { toast('Asset name is required.', 'error'); return; }
  if (!code) { toast('Asset code is required.', 'error'); return; }
  if (!category) { toast('Category is required.', 'error'); return; }
  if (!location) { toast('Location is required.', 'error'); return; }

  // Validate next_service_date not before last_service_date
  const lastSvc = fd.get('last_service_date');
  const nextSvc = fd.get('next_service_date');
  if (lastSvc && nextSvc && !isDateNotBefore(nextSvc, lastSvc)) {
    toast('Next service date cannot be before last service date.', 'error');
    return;
  }

  const payload = {
    code,
    name,
    category,
    location,
    model: (fd.get('model') || '').toString().trim() || null,
    serial_number: (fd.get('serial_number') || '').toString().trim() || null,
    status: (fd.get('status') || 'Operational').toString(),
    condition: (fd.get('condition') || 'Good').toString(),
    assigned_technician_id: (fd.get('assigned_technician_id') || '').toString() || null,
    last_service_date: lastSvc || null,
    next_service_date: nextSvc || null,
    notes: (fd.get('notes') || '').toString().trim() || null,
    updated_at: new Date().toISOString()
  };

  // Disable submit
  const submitBtn = form.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  submitBtn.textContent = 'Saving…';

  try {
    if (existing) {
      // Update
      const { error } = await sb.from('assets').update(payload).eq('id', existing.id);
      if (error) throw error;
      // History entry
      await _recordHistory(existing.id, null, 'asset_updated', `Asset details updated`);
      toast('Asset updated.', 'success');
    } else {
      // Insert
      payload.created_at = new Date().toISOString();
      const { data, error } = await sb.from('assets').insert(payload).select().single();
      if (error) throw error;
      await _recordHistory(data.id, null, 'asset_created', `Asset registered with code ${data.code}`);
      toast(`Asset ${data.code} created.`, 'success');
    }
    _closeModal();
    // Refresh table or detail
    if (window.location.hash.includes('assets/')) {
      handleRouteChange();
    } else {
      _refreshAssetTable();
    }
  } catch (err) {
    console.error(err);
    toast(err.message || 'Failed to save asset.', 'error');
    submitBtn.disabled = false;
    submitBtn.textContent = existing ? 'Save Changes' : 'Create Asset';
  }
}

async function _confirmDeleteAsset(asset) {
  const modal = el('div', { class: 'modal-content confirm-modal' });
  modal.appendChild(el('div', { class: 'modal-header' }, [
    el('h2', { class: 'modal-title' }, ['Delete Asset?']),
    el('button', { class: 'modal-close', onclick: () => _closeModal() }, ['×'])
  ]));
  modal.appendChild(el('div', { class: 'modal-body' }, [
    el('p', {}, [`This will permanently delete asset `]),
    el('strong', {}, [escapeHtml(asset.name)]),
    el('span', {}, [` (${escapeHtml(asset.code)}). All related issues and history will also be deleted. This action cannot be undone.`])
  ]));
  const footer = el('div', { class: 'modal-footer' }, [
    el('button', { class: 'btn btn-ghost', onclick: () => _closeModal() }, ['Cancel']),
    el('button', {
      class: 'btn btn-danger',
      onclick: async () => {
        try {
          // Cascade delete: history → maintenance_records → issues → asset
          const sb = getSupabase();
          // Delete history
          await sb.from('asset_history').delete().eq('asset_id', asset.id);
          // Delete maintenance records (via issues)
          const { data: issues } = await sb.from('issues').select('id').eq('asset_id', asset.id);
          if (issues && issues.length) {
            const ids = issues.map(i => i.id);
            await sb.from('maintenance_records').delete().in('issue_id', ids);
            await sb.from('issues').delete().in('id', ids);
          }
          const { error } = await sb.from('assets').delete().eq('id', asset.id);
          if (error) throw error;
          toast('Asset deleted.', 'success');
          _closeModal();
          navigate('assets');
        } catch (err) {
          toast(err.message || 'Failed to delete asset.', 'error');
        }
      }
    }, ['Delete Permanently'])
  ]);
  modal.appendChild(footer);
  // Replace current modal content
  const overlay = document.getElementById('modal-overlay');
  if (!overlay) { _showModal(modal); return; }
  overlay.innerHTML = '';
  overlay.appendChild(modal);
}

// -----------------------------------------------------------------------------
// Shared form helpers (also used by other modules)
// -----------------------------------------------------------------------------
function _field(label, name, type, value = '', extra = {}) {
  const wrap = el('div', { class: 'form-field' }, [
    el('label', { class: 'form-label', for: `f-${name}` }, [label]),
    el('input', {
      class: `form-input ${extra.mono ? 'mono' : ''}`,
      type,
      id: `f-${name}`,
      name,
      value,
      ...extra
    }),
    extra.hint ? el('div', { class: 'form-hint' }, [extra.hint]) : null
  ].filter(Boolean));
  return wrap;
}

function _selectField(label, name, options, value = '', extra = {}) {
  const wrap = el('div', { class: 'form-field' }, [
    el('label', { class: 'form-label', for: `f-${name}` }, [label]),
    el('select', {
      class: 'form-input',
      id: `f-${name}`,
      name,
      ...extra
    }, options.map(opt => {
      const v = typeof opt === 'string' ? opt : opt.value;
      const l = typeof opt === 'string' ? opt : opt.label;
      const o = el('option', { value: v }, [l]);
      if (v === value) o.selected = true;
      return o;
    }))
  ]);
  return wrap;
}

function _textareaField(label, name, value = '', extra = {}) {
  const wrap = el('div', { class: 'form-field' }, [
    el('label', { class: 'form-label', for: `f-${name}` }, [label]),
    el('textarea', {
      class: 'form-input',
      id: `f-${name}`,
      name,
      ...extra
    }, [value])
  ]);
  return wrap;
}

// -----------------------------------------------------------------------------
// Modal plumbing (shared)
// -----------------------------------------------------------------------------
function _showModal(contentNode, opts = {}) {
  let overlay = document.getElementById('modal-overlay');
  if (!overlay) {
    overlay = el('div', { class: 'modal-overlay', id: 'modal-overlay', role: 'dialog', 'aria-modal': 'true' });
    document.body.appendChild(overlay);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) _closeModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') _closeModal();
    });
  }
  overlay.innerHTML = '';
  overlay.className = `modal-overlay ${opts.size || ''}`;
  const dialog = el('div', { class: `modal-dialog ${opts.size || ''}` }, [contentNode]);
  overlay.appendChild(dialog);
  overlay.classList.add('show');
  document.body.classList.add('modal-open');
  // Focus first input
  setTimeout(() => {
    const first = dialog.querySelector('input, select, textarea, button');
    if (first) first.focus();
  }, 50);
}

function _closeModal() {
  const overlay = document.getElementById('modal-overlay');
  if (overlay) {
    overlay.classList.remove('show');
    setTimeout(() => { overlay.innerHTML = ''; }, 200);
  }
  document.body.classList.remove('modal-open');
}

// -----------------------------------------------------------------------------
// History helper (also used by other modules)
// -----------------------------------------------------------------------------
async function _recordHistory(assetId, issueId, action, details) {
  const sb = getSupabase();
  const profile = currentProfile();
  await sb.from('asset_history').insert({
    asset_id: assetId,
    issue_id: issueId || null,
    actor_id: profile?.id || null,
    actor_name: profile?.full_name || 'System',
    action,
    details: details || null
  });
}

// -----------------------------------------------------------------------------
// Global exposure
// -----------------------------------------------------------------------------
window.renderAssetList = renderAssetList;
window._openAssetModal = _openAssetModal;
window._showModal = _showModal;
window._closeModal = _closeModal;
window._recordHistory = _recordHistory;
window._field = _field;
window._selectField = _selectField;
window._textareaField = _textareaField;
