/* =============================================================================
   issue-detail.js — Issue workflow, maintenance record, status transitions
   ============================================================================= */

async function renderIssueDetail(container, params) {
  const issueId = params?.id;
  if (!issueId) {
    container.innerHTML = '<div class="page-error"><h3>Invalid issue</h3><p>No issue ID provided.</p><a class="btn btn-ghost" href="#/issues">Back to Issues</a></div>';
    return;
  }

  container.innerHTML = '<div class="page-loading"><div class="spinner"></div><p>Loading issue…</p></div>';

  const sb = getSupabase();

  // Load issue + asset + maintenance records + history in parallel
  const [issueRes, maintenanceRes, historyRes] = await Promise.all([
    sb.from('issues').select(`
      *,
      assets(id, code, name, location, category, model, condition, status, assigned_technician_id),
      profiles:created_by(id, full_name, email)
    `).eq('id', issueId).maybeSingle(),
    sb.from('maintenance_records')
      .select('id, technician_id, technician_name, inspection_notes, work_performed, parts_replaced, cost, time_spent_minutes, condition_after, evidence_urls, created_at')
      .eq('issue_id', issueId)
      .order('created_at', { ascending: true }),
    sb.from('asset_history')
      .select('id, action, actor_name, details, created_at')
      .eq('issue_id', issueId)
      .order('created_at', { ascending: true })
  ]);

  if (issueRes.error) {
    container.innerHTML = `<div class="page-error"><h3>Failed to load</h3><p>${escapeHtml(issueRes.error.message)}</p></div>`;
    return;
  }
  if (!issueRes.data) {
    container.innerHTML = `
      <div class="page-error not-found">
        <div class="not-found-code">404</div>
        <h3>Issue not found</h3>
        <p>This issue may have been deleted, or the link is invalid.</p>
        <a class="btn btn-primary" href="#/issues">Back to Issues</a>
      </div>`;
    return;
  }

  const issue = issueRes.data;
  const asset = issue.assets || {};
  const maintenanceRecords = maintenanceRes.data || [];
  const history = historyRes.data || [];

  // Load assigned technician profile (if assigned)
  let assignee = null;
  if (issue.assigned_to) {
    const { data: tech } = await sb.from('profiles')
      .select('id, full_name, email, role')
      .eq('id', issue.assigned_to)
      .maybeSingle();
    assignee = tech;
  }

  // Load all technicians for the assignee dropdown
  const { data: technicians } = await sb.from('profiles')
    .select('id, full_name, email')
    .eq('role', 'technician')
    .order('full_name', { ascending: true });

  container.innerHTML = '';
  _renderIssueDetailPage(container, issue, asset, assignee, maintenanceRecords, history, technicians || []);
}

// -----------------------------------------------------------------------------
// Page render
// -----------------------------------------------------------------------------
function _renderIssueDetailPage(container, issue, asset, assignee, maintenanceRecords, history, technicians) {
  // Header
  container.appendChild(el('div', { class: 'page-header issue-detail-header' }, [
    el('div', {}, [
      el('a', { class: 'back-link', href: routeTo('issues') }, ['← Issues']),
      el('h1', { class: 'page-title' }, [escapeHtml(issue.title)]),
      el('div', { class: 'page-subtitle mono' }, [
        escapeHtml(issue.issue_number),
        el('span', { class: 'dot-sep' }, ['•']),
        el('span', {}, [`Reported ${timeAgo(issue.created_at)}`])
      ])
    ]),
    el('div', { class: 'page-actions' }, [
      el('a', {
        class: 'btn btn-ghost btn-sm',
        href: routeTo('asset-detail', { id: asset.id })
      }, ['View Asset'])
    ])
  ]));

  // Status banner if critical
  if (issue.priority === 'Critical') {
    container.appendChild(el('div', { class: 'critical-banner' }, [
      el('span', { class: 'critical-icon' }, ['!']),
      el('div', {}, [
        el('strong', {}, ['Critical Priority']),
        el('span', {}, [' — this issue requires immediate attention.'])
      ])
    ]));
  }

  // Two-column layout
  const grid = el('div', { class: 'detail-grid' });

  // ---- MAIN column -----------------------------------------------------
  const main = el('div', { class: 'detail-main' });

  // Description card
  main.appendChild(_issueDescriptionCard(issue));

  // Maintenance records (timeline + add)
  main.appendChild(_maintenanceRecordsCard(issue, asset, maintenanceRecords));

  // Issue history
  main.appendChild(_issueHistoryCard(history));

  // ---- SIDE column -----------------------------------------------------
  const side = el('div', { class: 'detail-side' });

  // Status workflow card
  side.appendChild(_workflowCard(issue, asset));

  // Assignment card
  side.appendChild(_assignmentCard(issue, assignee, technicians));

  // Issue attributes
  side.appendChild(_issueAttributesCard(issue, asset));

  grid.appendChild(main);
  grid.appendChild(side);
  container.appendChild(grid);
}

// -----------------------------------------------------------------------------
// Cards
// -----------------------------------------------------------------------------
function _issueDescriptionCard(issue) {
  const card = el('div', { class: 'card' });
  card.appendChild(el('div', { class: 'card-header' }, [el('h3', { class: 'card-title' }, ['Description'])]));
  const body = el('div', { class: 'card-body' });
  body.appendChild(el('div', { class: 'issue-description' }, [escapeHtml(issue.description || 'No description provided.')]));
  if (issue.reporter_name) {
    body.appendChild(el('div', { class: 'issue-reporter' }, [
      'Reported by ',
      el('strong', {}, [escapeHtml(issue.reporter_name)]),
      issue.reporter_contact ? ` (${escapeHtml(issue.reporter_contact)})` : ''
    ]));
  }
  card.appendChild(body);
  return card;
}

function _workflowCard(issue, asset) {
  const card = el('div', { class: 'card' });
  card.appendChild(el('div', { class: 'card-header' }, [el('h3', { class: 'card-title' }, ['Status Workflow'])]));
  const body = el('div', { class: 'card-body' });

  // Current status display
  body.appendChild(el('div', { class: 'current-status-display' }, [
    el('span', { class: 'badge badge-lg', style: badgeInline(ISSUE_STATUS_COLORS[issue.status] || 'neutral') }, [
      escapeHtml(issue.status)
    ]),
    issue.resolved_at ? el('span', { class: 'resolved-date' }, [`Resolved ${formatDate(issue.resolved_at)}`]) : null
  ].filter(Boolean)));

  // Allowed transitions
  const allowed = ISSUE_STATUS_TRANSITIONS[issue.status] || [];
  if (allowed.length === 0) {
    body.appendChild(el('div', { class: 'form-hint' }, ['No further transitions available from this status.']));
  } else {
    body.appendChild(el('div', { class: 'transition-grid' },
      allowed.map(target => {
        const c = issueStatusColor(target);
        return el('button', {
          class: 'transition-btn',
          style: `border-color:${c.border};color:${c.fg};`,
          onclick: () => _transitionStatus(issue, target)
        }, [
          el('span', { class: 'transition-arrow' }, ['→']),
          el('span', {}, [target])
        ]);
      })
    ));
  }

  // Workflow progress visualization
  body.appendChild(el('div', { class: 'workflow-progress' },
    ISSUE_STATUSES.map((s, idx) => {
      const currentIdx = ISSUE_STATUSES.indexOf(issue.status);
      const isPast = idx < currentIdx;
      const isCurrent = s === issue.status;
      const c = issueStatusColor(s);
      return el('div', {
        class: `workflow-step ${isPast ? 'past' : ''} ${isCurrent ? 'current' : ''}`
      }, [
        el('div', {
          class: 'workflow-dot',
          style: isPast || isCurrent ? `background:${c.fg};` : ''
        }, [isPast ? '✓' : '']),
        el('div', { class: 'workflow-label' }, [s])
      ]);
    })
  ));

  card.appendChild(body);
  return card;
}

async function _transitionStatus(issue, target) {
  // Rule: cannot resolve without maintenance record
  if (target === 'Resolved') {
    const sb = getSupabase();
    const { count } = await sb.from('maintenance_records')
      .select('id', { count: 'exact', head: true })
      .eq('issue_id', issue.id);
    if (!count || count === 0) {
      toast('Cannot resolve an issue without a maintenance record. Add one first.', 'error');
      return;
    }
  }

  // Confirm
  const ok = confirm(`Change issue status from "${issue.status}" to "${target}"?`);
  if (!ok) return;

  const sb = getSupabase();
  const updates = {
    status: target,
    updated_at: new Date().toISOString()
  };
  if (target === 'Resolved') updates.resolved_at = new Date().toISOString();
  if (target === 'Reopened') updates.resolved_at = null;
  if (target === 'Closed') updates.closed_at = new Date().toISOString();

  const { error } = await sb.from('issues').update(updates).eq('id', issue.id);
  if (error) { toast(error.message, 'error'); return; }

  // Update asset status based on issue transition
  const assetStatusMap = {
    'Inspection Started': 'Under Inspection',
    'Maintenance In Progress': 'Under Maintenance',
    'Resolved': 'Operational',
    'Closed': 'Operational'
  };
  if (assetStatusMap[target] && issue.assets) {
    await sb.from('assets').update({
      status: assetStatusMap[target],
      updated_at: new Date().toISOString()
    }).eq('id', issue.assets.id);
  }

  await _recordHistory(issue.asset_id, issue.id, 'status_changed', `Status changed from "${issue.status}" to "${target}"`);

  toast(`Status updated to "${target}".`, 'success');
  handleRouteChange();
}

function _assignmentCard(issue, assignee, technicians) {
  const card = el('div', { class: 'card' });
  card.appendChild(el('div', { class: 'card-header' }, [
    el('h3', { class: 'card-title' }, ['Assignment'])
  ]));
  const body = el('div', { class: 'card-body' });

  if (assignee) {
    body.appendChild(el('div', { class: 'assignee-display' }, [
      el('div', { class: 'user-avatar' }, [initials(assignee.full_name)]),
      el('div', {}, [
        el('div', { class: 'assignee-name' }, [escapeHtml(assignee.full_name)]),
        el('div', { class: 'assignee-email' }, [escapeHtml(assignee.email || '')])
      ])
    ]));
  } else {
    body.appendChild(el('div', { class: 'assignee-display unassigned' }, [
      el('div', { class: 'user-avatar muted' }, ['?']),
      el('div', {}, [
        el('div', { class: 'assignee-name muted' }, ['Unassigned'])
      ])
    ]));
  }

  // Change assignment (admins only)
  if (isAdmin()) {
    const select = el('select', {
      class: 'form-input',
      onchange: async (e) => {
        const newId = e.target.value;
        const sb = getSupabase();
        const updates = {
          assigned_to: newId || null,
          status: issue.status === 'Reported' ? 'Assigned' : issue.status,
          updated_at: new Date().toISOString()
        };
        const { error } = await sb.from('issues').update(updates).eq('id', issue.id);
        if (error) { toast(error.message, 'error'); return; }
        const tech = technicians.find(t => t.id === newId);
        await _recordHistory(issue.asset_id, issue.id, 'issue_assigned',
          tech ? `Assigned to ${tech.full_name}` : 'Unassigned');
        toast(tech ? `Assigned to ${tech.full_name}.` : 'Assignment cleared.', 'success');
        handleRouteChange();
      }
    }, [
      el('option', { value: '' }, ['— Unassign —']),
      ...technicians.map(t => {
        const o = el('option', { value: t.id }, [`${t.full_name} (${t.email})`]);
        if (issue.assigned_to === t.id) o.selected = true;
        return o;
      })
    ]);
    body.appendChild(el('div', { class: 'form-field', style: { marginTop: '0.75rem' } }, [
      el('label', { class: 'form-label' }, ['Change Assignee']),
      select
    ]));
  }

  card.appendChild(body);
  return card;
}

function _issueAttributesCard(issue, asset) {
  const card = el('div', { class: 'card' });
  card.appendChild(el('div', { class: 'card-header' }, [el('h3', { class: 'card-title' }, ['Details'])]));
  const body = el('div', { class: 'card-body attribute-list' });
  const rows = [
    ['Issue Number', issue.issue_number, true],
    ['Asset', asset.name],
    ['Asset Code', asset.code, true],
    ['Location', asset.location],
    ['Category', issue.category],
    ['Priority', issue.priority],
    ['Status', issue.status],
    ['Reported', formatDateTime(issue.created_at)],
    ['Last Updated', formatDateTime(issue.updated_at)],
    ['Resolved', issue.resolved_at ? formatDateTime(issue.resolved_at) : '—'],
    ['Closed', issue.closed_at ? formatDateTime(issue.closed_at) : '—']
  ];
  rows.forEach(([k, v, mono]) => {
    body.appendChild(el('div', { class: 'attribute-row' }, [
      el('div', { class: 'attribute-key' }, [k]),
      el('div', { class: `attribute-value ${mono ? 'mono' : ''}` }, [escapeHtml(v || '—')])
    ]));
  });
  card.appendChild(body);
  return card;
}

function _maintenanceRecordsCard(issue, asset, records) {
  const card = el('div', { class: 'card' });
  card.appendChild(el('div', { class: 'card-header' }, [
    el('h3', { class: 'card-title' }, ['Maintenance Records']),
    el('button', {
      class: 'card-link btn btn-ghost btn-sm',
      onclick: () => _openMaintenanceModal(issue, asset)
    }, ['+ Add Record'])
  ]));
  const body = el('div', { class: 'card-body' });

  if (records.length === 0) {
    body.appendChild(el('div', { class: 'empty-state' }, [
      'No maintenance records yet. ',
      el('a', {
        href: 'javascript:void(0)',
        onclick: () => _openMaintenanceModal(issue, asset)
      }, ['Add the first one →'])
    ]));
  } else {
    records.forEach((r, idx) => {
      body.appendChild(_maintenanceRecordItem(r, idx + 1));
    });
  }

  card.appendChild(body);
  return card;
}

function _maintenanceRecordItem(record, idx) {
  const item = el('div', { class: 'maintenance-record' });
  item.appendChild(el('div', { class: 'record-header' }, [
    el('div', { class: 'record-title' }, [
      el('span', { class: 'record-number' }, [`Record #${idx}`]),
      el('span', { class: 'record-date' }, [formatDateTime(record.created_at)])
    ]),
    el('div', { class: 'record-technician' }, [
      'by ',
      el('strong', {}, [escapeHtml(record.technician_name || 'Unknown')])
    ])
  ]));

  if (record.inspection_notes) {
    item.appendChild(el('div', { class: 'record-section' }, [
      el('div', { class: 'record-section-label' }, ['Inspection Notes']),
      el('div', { class: 'record-section-body' }, [escapeHtml(record.inspection_notes)])
    ]));
  }
  if (record.work_performed) {
    item.appendChild(el('div', { class: 'record-section' }, [
      el('div', { class: 'record-section-label' }, ['Work Performed']),
      el('div', { class: 'record-section-body' }, [escapeHtml(record.work_performed)])
    ]));
  }
  if (record.parts_replaced) {
    item.appendChild(el('div', { class: 'record-section' }, [
      el('div', { class: 'record-section-label' }, ['Parts Replaced']),
      el('div', { class: 'record-section-body mono' }, [escapeHtml(record.parts_replaced)])
    ]));
  }

  // Stats row: cost / time / condition
  const stats = el('div', { class: 'record-stats' });
  if (record.cost != null) {
    stats.appendChild(el('div', { class: 'record-stat' }, [
      el('span', { class: 'record-stat-label' }, ['Cost']),
      el('span', { class: 'record-stat-value mono' }, [`$${Number(record.cost).toFixed(2)}`])
    ]));
  }
  if (record.time_spent_minutes != null) {
    stats.appendChild(el('div', { class: 'record-stat' }, [
      el('span', { class: 'record-stat-label' }, ['Time']),
      el('span', { class: 'record-stat-value mono' }, [`${record.time_spent_minutes} min`])
    ]));
  }
  if (record.condition_after) {
    stats.appendChild(el('div', { class: 'record-stat' }, [
      el('span', { class: 'record-stat-label' }, ['Condition After']),
      el('span', { class: 'record-stat-value' }, [escapeHtml(record.condition_after)])
    ]));
  }
  if (stats.children.length) item.appendChild(stats);

  return item;
}

// -----------------------------------------------------------------------------
// Add maintenance record modal
// -----------------------------------------------------------------------------
async function _openMaintenanceModal(issue, asset) {
  _showModal(_buildMaintenanceModalContent(issue, asset), { size: 'lg' });
}

function _buildMaintenanceModalContent(issue, asset) {
  const profile = currentProfile();
  const wrap = el('div', { class: 'modal-content' });
  wrap.appendChild(el('div', { class: 'modal-header' }, [
    el('h2', { class: 'modal-title' }, ['Add Maintenance Record']),
    el('button', { class: 'modal-close', onclick: () => _closeModal() }, ['×'])
  ]));

  const form = el('form', { class: 'modal-form', id: 'maintenance-form' });

  // Context line
  form.appendChild(el('div', { class: 'form-hint' }, [
    `Issue: ${escapeHtml(issue.issue_number)} — ${escapeHtml(issue.title)}`,
    el('br'),
    `Asset: ${escapeHtml(asset.name)} (${escapeHtml(asset.code || '—')})`
  ]));

  // Technician name (auto-filled)
  form.appendChild(_field('Technician Name *', 'technician_name', 'text',
    profile?.full_name || '', { required: true }));

  // Inspection notes
  form.appendChild(_textareaField('Inspection Notes', 'inspection_notes', '', {
    placeholder: 'What did you find during inspection? What is the root cause?',
    rows: 3
  }));

  // Work performed
  form.appendChild(_textareaField('Work Performed *', 'work_performed', '', {
    placeholder: 'Describe the repair or maintenance actions taken.',
    rows: 4,
    required: true
  }));

  // Parts replaced
  form.appendChild(_field('Parts Replaced', 'parts_replaced', 'text', '', {
    placeholder: 'e.g. HDMI cable (2m), air filter',
    mono: true
  }));

  // Cost + time
  const costTime = el('div', { class: 'form-row' });
  costTime.appendChild(_field('Cost (USD)', 'cost', 'number', '', {
    placeholder: '0.00',
    step: '0.01',
    min: '0'
  }));
  costTime.appendChild(_field('Time Spent (minutes)', 'time_spent_minutes', 'number', '', {
    placeholder: '0',
    min: '0'
  }));
  form.appendChild(costTime);

  // Condition after
  form.appendChild(_selectField('Condition After', 'condition_after', ASSET_CONDITIONS, asset.condition || 'Good'));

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
  }, ['Save Record']));
  form.appendChild(footer);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    await _submitMaintenanceForm(form, issue, asset);
  });

  wrap.appendChild(form);
  return wrap;
}

async function _submitMaintenanceForm(form, issue, asset) {
  const fd = new FormData(form);
  const sb = getSupabase();

  const workPerformed = (fd.get('work_performed') || '').toString().trim();
  const technicianName = (fd.get('technician_name') || '').toString().trim();
  if (!workPerformed) { toast('Work performed is required.', 'error'); return; }
  if (!technicianName) { toast('Technician name is required.', 'error'); return; }

  // Validate cost non-negative
  const cost = fd.get('cost');
  if (cost && !isNonNegative(cost)) { toast('Cost cannot be negative.', 'error'); return; }

  const profile = currentProfile();
  const payload = {
    issue_id: issue.id,
    technician_id: profile?.id || null,
    technician_name: technicianName,
    inspection_notes: (fd.get('inspection_notes') || '').toString().trim() || null,
    work_performed: workPerformed,
    parts_replaced: (fd.get('parts_replaced') || '').toString().trim() || null,
    cost: cost ? parseFloat(cost) : null,
    time_spent_minutes: fd.get('time_spent_minutes') ? parseInt(fd.get('time_spent_minutes'), 10) : null,
    condition_after: (fd.get('condition_after') || 'Good').toString(),
    evidence_urls: null,
    created_at: new Date().toISOString()
  };

  const submitBtn = form.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  submitBtn.textContent = 'Saving…';

  try {
    const { error } = await sb.from('maintenance_records').insert(payload);
    if (error) throw error;

    // Update asset condition if changed
    if (payload.condition_after && payload.condition_after !== asset.condition) {
      await sb.from('assets').update({
        condition: payload.condition_after,
        last_service_date: new Date().toISOString().split('T')[0],
        updated_at: new Date().toISOString()
      }).eq('id', asset.id);
    }

    // Record history
    await _recordHistory(asset.id, issue.id, 'maintenance_recorded',
      `Maintenance record added by ${technicianName}: ${workPerformed.substring(0, 100)}${workPerformed.length > 100 ? '…' : ''}`);

    toast('Maintenance record saved.', 'success');
    _closeModal();
    handleRouteChange();
  } catch (err) {
    console.error(err);
    toast(err.message || 'Failed to save record.', 'error');
    submitBtn.disabled = false;
    submitBtn.textContent = 'Save Record';
  }
}

// -----------------------------------------------------------------------------
// Issue history (separate from asset history)
// -----------------------------------------------------------------------------
function _issueHistoryCard(history) {
  const card = el('div', { class: 'card' });
  card.appendChild(el('div', { class: 'card-header' }, [
    el('h3', { class: 'card-title' }, ['Issue Activity Log']),
    el('span', { class: 'card-meta' }, [`${history.length} events`])
  ]));
  const body = el('div', { class: 'card-body' });
  if (history.length === 0) {
    body.appendChild(el('div', { class: 'empty-state' }, ['No activity recorded yet.']));
  } else {
    const timeline = el('div', { class: 'timeline' });
    history.forEach((h, idx) => {
      timeline.appendChild(el('div', { class: `timeline-item ${idx === history.length - 1 ? 'last' : ''}` }, [
        el('div', { class: 'timeline-dot' }, []),
        el('div', { class: 'timeline-content' }, [
          el('div', { class: 'timeline-header' }, [
            el('span', { class: 'timeline-action' }, [escapeHtml(h.action.replace(/_/g, ' '))]),
            el('span', { class: 'timeline-date' }, [formatDateTime(h.created_at)])
          ]),
          h.details ? el('div', { class: 'timeline-details' }, [escapeHtml(h.details)]) : null,
          el('div', { class: 'timeline-actor' }, ['by ', el('strong', {}, [escapeHtml(h.actor_name || 'System')])])
        ].filter(Boolean))
      ]));
    });
    body.appendChild(timeline);
  }
  card.appendChild(body);
  return card;
}

// -----------------------------------------------------------------------------
// Global exposure
// -----------------------------------------------------------------------------
window.renderIssueDetail = renderIssueDetail;
