/* =============================================================================
   asset-detail.js — Single asset view, QR code, history timeline
   ============================================================================= */

async function renderAssetDetail(container, params) {
  const assetId = params?.id;
  if (!assetId) {
    container.innerHTML = '<div class="page-error"><h3>Invalid asset</h3><p>No asset ID provided.</p><a class="btn btn-ghost" href="#/assets">Back to Assets</a></div>';
    return;
  }

  container.innerHTML = '<div class="page-loading"><div class="spinner"></div><p>Loading asset…</p></div>';

  const sb = getSupabase();

  // Load asset + technician + history in parallel
  const [assetRes, historyRes, issuesRes] = await Promise.all([
    sb.from('assets').select('*').eq('id', assetId).maybeSingle(),
    sb.from('asset_history')
      .select('id, action, actor_name, details, issue_id, created_at')
      .eq('asset_id', assetId)
      .order('created_at', { ascending: false })
      .limit(100),
    sb.from('issues')
      .select('id, issue_number, title, status, priority, category, created_at, resolved_at')
      .eq('asset_id', assetId)
      .order('created_at', { ascending: false })
      .limit(20)
  ]);

  if (assetRes.error) {
    container.innerHTML = `<div class="page-error"><h3>Failed to load</h3><p>${escapeHtml(assetRes.error.message)}</p></div>`;
    return;
  }
  if (!assetRes.data) {
    container.innerHTML = `
      <div class="page-error not-found">
        <div class="not-found-code">404</div>
        <h3>Asset not found</h3>
        <p>This asset may have been deleted, or the link is invalid.</p>
        <a class="btn btn-primary" href="#/assets">Back to Assets</a>
      </div>`;
    return;
  }

  const asset = assetRes.data;
  const history = historyRes.data || [];
  const issues = issuesRes.data || [];

  // Fetch assigned technician name (if any)
  let technician = null;
  if (asset.assigned_technician_id) {
    const { data: tech } = await sb.from('profiles')
      .select('full_name, email')
      .eq('id', asset.assigned_technician_id)
      .maybeSingle();
    technician = tech;
  }

  container.innerHTML = '';
  _renderAssetDetailPage(container, asset, technician, history, issues);
}

// -----------------------------------------------------------------------------
// Page render
// -----------------------------------------------------------------------------
function _renderAssetDetailPage(container, asset, technician, history, issues) {
  // Header
  container.appendChild(el('div', { class: 'page-header asset-detail-header' }, [
    el('div', {}, [
      el('a', { class: 'back-link', href: routeTo('assets') }, ['← Assets']),
      el('h1', { class: 'page-title' }, [escapeHtml(asset.name)]),
      el('div', { class: 'page-subtitle mono' }, [escapeHtml(asset.code)])
    ]),
    el('div', { class: 'page-actions' }, [
      el('a', {
        class: 'btn btn-ghost btn-sm',
        href: `${APP_CONFIG.publicAssetBaseUrl}?id=${encodeURIComponent(asset.id)}`,
        target: '_blank',
        rel: 'noopener'
      }, ['Open Public Page']),
      isAdmin()
        ? el('button', { class: 'btn btn-primary btn-sm', onclick: () => _openAssetModal(asset.id) }, ['Edit'])
        : null
    ].filter(Boolean))
  ]));

  // Two-column layout: main + side
  const grid = el('div', { class: 'detail-grid' });

  // ---- MAIN column -----------------------------------------------------
  const main = el('div', { class: 'detail-main' });

  // Status card
  main.appendChild(_statusCard(asset, technician));

  // QR card
  main.appendChild(_qrCard(asset));

  // History timeline
  main.appendChild(_historyCard(history));

  container.appendChild(grid);

  // ---- SIDE column (pushed to grid as second child) -------------------
  const side = el('div', { class: 'detail-side' });
  side.appendChild(_attributesCard(asset, technician));
  side.appendChild(_issuesCard(issues, asset.id));
  side.appendChild(_printLabelCard(asset));

  grid.appendChild(main);
  grid.appendChild(side);
}

// -----------------------------------------------------------------------------
// Cards
// -----------------------------------------------------------------------------
function _statusCard(asset, technician) {
  const card = el('div', { class: 'card' });
  card.appendChild(el('div', { class: 'card-header' }, [
    el('h3', { class: 'card-title' }, ['Current Status'])
  ]));
  const body = el('div', { class: 'card-body status-card-body' });
  body.appendChild(el('div', { class: 'status-display' }, [
    el('span', { class: 'badge badge-lg', style: badgeInline(ASSET_STATUS_COLORS[asset.status] || 'neutral') }, [
      escapeHtml(asset.status || 'Unknown')
    ]),
    el('span', { class: 'status-condition' }, [
      'Condition: ',
      el('strong', {}, [escapeHtml(asset.condition || '—')])
    ])
  ]));
  if (technician) {
    body.appendChild(el('div', { class: 'status-assignee' }, [
      el('div', { class: 'user-avatar' }, [initials(technician.full_name)]),
      el('div', {}, [
        el('div', { class: 'assignee-label' }, ['Assigned Technician']),
        el('div', { class: 'assignee-name' }, [escapeHtml(technician.full_name)]),
        el('div', { class: 'assignee-email' }, [escapeHtml(technician.email || '')])
      ])
    ]));
  } else {
    body.appendChild(el('div', { class: 'status-assignee unassigned' }, [
      el('div', {}, [
        el('div', { class: 'assignee-label' }, ['Assigned Technician']),
        el('div', { class: 'assignee-name muted' }, ['Unassigned'])
      ])
    ]));
  }
  card.appendChild(body);
  return card;
}

function _qrCard(asset) {
  const publicUrl = `${APP_CONFIG.publicAssetBaseUrl}?id=${encodeURIComponent(asset.id)}`;
  const card = el('div', { class: 'card qr-card' });
  card.appendChild(el('div', { class: 'card-header' }, [
    el('h3', { class: 'card-title' }, ['QR Code & Public Link']),
    el('span', { class: 'card-meta' }, ['Encodes the public URL only'])
  ]));
  const body = el('div', { class: 'card-body qr-card-body' });

  // QR canvas (rendered async)
  const qrHolder = el('div', { class: 'qr-holder' }, [
    el('div', { class: 'qr-canvas-wrap', id: 'qr-canvas-wrap' }, [
      el('div', { class: 'spinner' }, [])
    ]),
    el('div', { class: 'qr-caption mono' }, [escapeHtml(asset.code)])
  ]);
  body.appendChild(qrHolder);

  // Actions
  const actions = el('div', { class: 'qr-actions' }, [
    el('a', {
      class: 'btn btn-primary btn-sm',
      href: publicUrl,
      target: '_blank',
      rel: 'noopener'
    }, ['Open Public Page']),
    el('button', {
      class: 'btn btn-ghost btn-sm',
      onclick: () => {
        navigator.clipboard.writeText(publicUrl).then(() => toast('Public link copied.', 'success'));
      }
    }, ['Copy Link']),
    el('button', {
      class: 'btn btn-ghost btn-sm',
      onclick: () => _downloadQr(asset)
    }, ['Download QR']),
    el('button', {
      class: 'btn btn-ghost btn-sm',
      onclick: () => _printAssetLabel(asset, publicUrl)
    }, ['Print Label'])
  ]);
  body.appendChild(actions);

  // Show the public URL
  body.appendChild(el('div', { class: 'qr-url-box' }, [
    el('div', { class: 'qr-url-label' }, ['Public URL']),
    el('div', { class: 'qr-url mono' }, [escapeHtml(publicUrl)])
  ]));

  card.appendChild(body);

  // Render QR code after the card is in the DOM
  setTimeout(() => _renderQrCanvas('qr-canvas-wrap', publicUrl), 50);

  return card;
}

function _renderQrCanvas(holderId, text) {
  const holder = document.getElementById(holderId);
  if (!holder) return;
  if (typeof QRCode === 'undefined') {
    holder.innerHTML = '<div class="qr-error">QR library not loaded</div>';
    return;
  }
  // Clear placeholder
  holder.innerHTML = '';
  // qrcodejs API: new QRCode(element, options) — renders a <canvas> + <img>
  // inside the target element.
  try {
    new QRCode(holder, {
      text: text,
      width: 220,
      height: 220,
      colorDark: '#0d0e14',
      colorLight: '#ffffff',
      correctLevel: QRCode.CorrectLevel.M
    });
  } catch (e) {
    holder.innerHTML = '<div class="qr-error">Failed to render QR</div>';
    console.error('[qr]', e);
  }
}

function _downloadQr(asset) {
  // qrcodejs creates a <canvas> inside the holder
  const holder = document.getElementById('qr-canvas-wrap');
  if (!holder) { toast('QR not ready yet.', 'warning'); return; }
  const canvas = holder.querySelector('canvas');
  if (!canvas) { toast('QR not ready yet.', 'warning'); return; }
  const link = document.createElement('a');
  link.download = `${asset.code || 'asset'}-qr.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  toast('QR downloaded.', 'success');
}

function _printAssetLabel(asset, publicUrl) {
  const w = window.open('', '_blank', 'width=600,height=400');
  if (!w) { toast('Pop-up blocked. Please allow pop-ups to print.', 'error'); return; }
  w.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Asset Label — ${escapeHtml(asset.code)}</title>
      <script src="https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js"><\/script>
      <style>
        @page { size: 100mm 60mm; margin: 0; }
        html, body { margin: 0; padding: 0; background: #fff; color: #000; font-family: 'Inter', system-ui, sans-serif; }
        .label { width: 100mm; height: 60mm; box-sizing: border-box; padding: 4mm 6mm; display: grid; grid-template-columns: 1fr auto; gap: 4mm; }
        .left { display: flex; flex-direction: column; justify-content: space-between; }
        .org { font-size: 9px; text-transform: uppercase; letter-spacing: 0.1em; color: #555; }
        .name { font-size: 14px; font-weight: 700; line-height: 1.2; margin: 2mm 0; }
        .meta { font-size: 10px; line-height: 1.5; }
        .meta .label-key { color: #555; }
        .meta .label-val { font-family: 'JetBrains Mono', monospace; font-weight: 600; }
        .right { display: flex; flex-direction: column; align-items: center; justify-content: center; }
        #qr { width: 30mm; height: 30mm; }
        #qr canvas, #qr img { width: 100% !important; height: 100% !important; }
        .scan { font-size: 8px; margin-top: 1mm; color: #555; text-align: center; }
      </style>
    </head>
    <body>
      <div class="label">
        <div class="left">
          <div>
            <div class="org">${escapeHtml(APP_CONFIG.name)}</div>
            <div class="name">${escapeHtml(asset.name)}</div>
          </div>
          <div class="meta">
            <div><span class="label-key">Code:</span> <span class="label-val">${escapeHtml(asset.code)}</span></div>
            <div><span class="label-key">Location:</span> <span class="label-val">${escapeHtml(asset.location || '—')}</span></div>
            <div><span class="label-key">Category:</span> <span class="label-val">${escapeHtml(asset.category || '—')}</span></div>
          </div>
        </div>
        <div class="right">
          <div id="qr"></div>
          <div class="scan">Scan to report an issue</div>
        </div>
      </div>
      <script>
        new QRCode(document.getElementById('qr'), {
          text: ${JSON.stringify(publicUrl)},
          width: 200,
          height: 200,
          colorDark: '#000000',
          colorLight: '#ffffff',
          correctLevel: QRCode.CorrectLevel.M
        });
        setTimeout(function() { window.print(); }, 300);
      <\/script>
    </body>
    </html>
  `);
  w.document.close();
}

function _attributesCard(asset, technician) {
  const card = el('div', { class: 'card' });
  card.appendChild(el('div', { class: 'card-header' }, [el('h3', { class: 'card-title' }, ['Attributes'])]));
  const body = el('div', { class: 'card-body attribute-list' });
  const rows = [
    ['Category', asset.category],
    ['Location', asset.location],
    ['Model', asset.model, true],
    ['Serial Number', asset.serial_number, true],
    ['Condition', asset.condition],
    ['Status', asset.status],
    ['Assigned To', technician?.full_name || 'Unassigned'],
    ['Last Service', asset.last_service_date ? formatDate(asset.last_service_date) : '—'],
    ['Next Service', asset.next_service_date ? formatDate(asset.next_service_date) : '—'],
    ['Created', formatDate(asset.created_at)],
    ['Last Updated', timeAgo(asset.updated_at)]
  ];
  rows.forEach(([k, v, mono]) => {
    body.appendChild(el('div', { class: 'attribute-row' }, [
      el('div', { class: 'attribute-key' }, [k]),
      el('div', { class: `attribute-value ${mono ? 'mono' : ''}` }, [escapeHtml(v || '—')])
    ]));
  });

  if (asset.notes) {
    body.appendChild(el('div', { class: 'attribute-row notes' }, [
      el('div', { class: 'attribute-key' }, ['Internal Notes']),
      el('div', { class: 'attribute-value notes-text' }, [escapeHtml(asset.notes)])
    ]));
  }

  card.appendChild(body);
  return card;
}

function _issuesCard(issues, assetId) {
  const card = el('div', { class: 'card' });
  card.appendChild(el('div', { class: 'card-header' }, [
    el('h3', { class: 'card-title' }, ['Issues for this Asset']),
    el('a', { class: 'card-link', href: routeTo('issues') + `?asset=${encodeURIComponent(assetId)}` }, ['Filter →'])
  ]));
  const body = el('div', { class: 'card-body issue-list' });
  if (issues.length === 0) {
    body.appendChild(el('div', { class: 'empty-state' }, ['No issues reported for this asset yet.']));
  } else {
    issues.slice(0, 8).forEach(i => {
      body.appendChild(el('a', {
        class: 'issue-row',
        href: routeTo('issue-detail', { id: i.id })
      }, [
        el('div', { class: 'issue-row-main' }, [
          el('div', { class: 'issue-row-title' }, [escapeHtml(i.title)]),
          el('div', { class: 'issue-row-meta' }, [
            el('span', { class: 'mono' }, [escapeHtml(i.issue_number)]),
            el('span', { class: 'dot-sep' }, ['•']),
            el('span', {}, [timeAgo(i.created_at)])
          ])
        ]),
        el('div', { class: 'issue-row-badges' }, [
          el('span', { class: 'badge', style: badgeInline(ISSUE_STATUS_COLORS[i.status] || 'neutral') }, [escapeHtml(i.status)]),
          el('span', { class: 'badge', style: badgeInline(PRIORITY_COLORS[i.priority] || 'neutral') }, [escapeHtml(i.priority)])
        ])
      ]));
    });
  }
  card.appendChild(body);
  return card;
}

function _printLabelCard(asset) {
  const card = el('div', { class: 'card' });
  card.appendChild(el('div', { class: 'card-header' }, [el('h3', { class: 'card-title' }, ['Quick Actions'])]));
  const body = el('div', { class: 'card-body quick-actions' });
  body.appendChild(el('button', {
    class: 'btn btn-ghost btn-block',
    onclick: () => { window.location.hash = routeTo('issues') + `?asset=${encodeURIComponent(asset.id)}`; }
  }, ['View All Issues']));
  body.appendChild(el('button', {
    class: 'btn btn-ghost btn-block',
    onclick: () => {
      // Quick-report: navigate to issues list with prefill
      window.location.hash = routeTo('issues') + `?asset=${encodeURIComponent(asset.id)}&new=1`;
    }
  }, ['+ Report New Issue']));
  card.appendChild(body);
  return card;
}

function _historyCard(history) {
  const card = el('div', { class: 'card history-card' });
  card.appendChild(el('div', { class: 'card-header' }, [
    el('h3', { class: 'card-title' }, ['Asset History']),
    el('span', { class: 'card-meta' }, [`${history.length} events`])
  ]));
  const body = el('div', { class: 'card-body' });
  if (history.length === 0) {
    body.appendChild(el('div', { class: 'empty-state' }, ['No history recorded yet.']));
  } else {
    const timeline = el('div', { class: 'timeline' });
    history.forEach((h, idx) => {
      const isLast = idx === history.length - 1;
      timeline.appendChild(el('div', { class: `timeline-item ${isLast ? 'last' : ''}` }, [
        el('div', { class: 'timeline-dot' }, []),
        el('div', { class: 'timeline-content' }, [
          el('div', { class: 'timeline-header' }, [
            el('span', { class: 'timeline-action' }, [escapeHtml(h.action.replace(/_/g, ' '))]),
            el('span', { class: 'timeline-date' }, [formatDateTime(h.created_at)])
          ]),
          h.details ? el('div', { class: 'timeline-details' }, [escapeHtml(h.details)]) : null,
          el('div', { class: 'timeline-actor' }, [
            'by ',
            el('strong', {}, [escapeHtml(h.actor_name || 'System')])
          ]),
          h.issue_id ? el('a', {
            class: 'timeline-issue-link',
            href: routeTo('issue-detail', { id: h.issue_id })
          }, ['View related issue →']) : null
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
window.renderAssetDetail = renderAssetDetail;
