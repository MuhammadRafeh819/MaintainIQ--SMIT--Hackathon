/* =============================================================================
   public-page.js — Public asset page logic (used by public-asset.html)
   - NO auth required
   - Shows only SAFE info (no technician notes, costs, internal notes, serial #s)
   - Allows anyone to report an issue
   ============================================================================= */

async function renderPublicAssetPage() {
  const root = document.getElementById('public-root');
  if (!root) return;

  // Show loading state
  root.innerHTML = `
    <div class="public-loading">
      <div class="spinner"></div>
      <p>Loading asset…</p>
    </div>`;

  // Get asset id from URL ?id=...
  const params = parseQuery();
  const assetId = params.id;

  if (!assetId) {
    _renderPublicError(root, 'Invalid Link', 'This QR code or link does not contain an asset identifier. Please scan a valid MaintainIQ asset label.');
    return;
  }

  const sb = getSupabase();

  // Fetch the asset via the public_safe view — exposes only safe fields
  // (no notes, serial #, costs, technician IDs). Created by the SQL schema.
  const { data: asset, error } = await sb.from('public_assets')
    .select(`
      id, code, name, category, location, status, condition,
      last_service_date, next_service_date, created_at
    `)
    .eq('id', assetId)
    .maybeSingle();

  if (error) {
    // Detect the most common setup mistake: SQL schema not yet run
    const msg = error.message || '';
    if (msg.includes('Could not find the table') || msg.includes('schema cache')) {
      _renderPublicError(root, 'Setup Incomplete',
        'The database schema has not been set up yet. An administrator must run the SQL script from the README in Supabase → SQL Editor before this public page will work.');
    } else if (msg.includes('permission') || msg.includes('RLS')) {
      _renderPublicError(root, 'Access Denied',
        'The database is blocking anonymous access. Check that the public views and RLS policies from the README SQL have been applied.');
    } else {
      _renderPublicError(root, 'Connection Error', msg);
    }
    return;
  }
  if (!asset) {
    _renderPublicError(root, 'Asset Not Found', 'This asset may have been removed or the link is incorrect. If you believe this is an error, please contact your facilities team.');
    return;
  }

  // Fetch recent OPEN issues via the public_safe view (open issues only, safe columns)
  const { data: recentIssues } = await sb.from('public_issues')
    .select('id, issue_number, title, status, priority, category, created_at')
    .eq('asset_id', assetId)
    .order('created_at', { ascending: false })
    .limit(5);

  // Fetch asset history via the public_safe view (no actor IDs)
  const { data: history } = await sb.from('public_asset_history')
    .select('action, actor_name, details, created_at')
    .eq('asset_id', assetId)
    .order('created_at', { ascending: false })
    .limit(5);

  _renderPublicAsset(root, asset, recentIssues || [], history || []);
}

// -----------------------------------------------------------------------------
// Renderers
// -----------------------------------------------------------------------------
function _renderPublicAsset(root, asset, recentIssues, history) {
  const isRetired = asset.status === 'Retired';
  const isOutOfService = asset.status === 'Out of Service';

  root.innerHTML = `
    <div class="public-page ${isRetired ? 'retired' : ''} ${isOutOfService ? 'out-of-service' : ''}">
      <header class="public-header">
        <div class="public-brand">
          <div class="public-brand-mark">M</div>
          <div>
            <div class="public-brand-name">MaintainIQ</div>
            <div class="public-brand-sub">Asset Maintenance Portal</div>
          </div>
        </div>
        <div class="public-status-banner">
          ${assetStatusBadge(asset.status)}
          ${asset.condition ? `<span class="public-condition">Condition: <strong>${escapeHtml(asset.condition)}</strong></span>` : ''}
        </div>
      </header>

      ${isRetired ? `
        <div class="public-alert retired-alert">
          <strong>This asset has been retired.</strong>
          It is no longer in active service. You may still report an issue for record-keeping purposes.
        </div>` : ''}

      ${isOutOfService ? `
        <div class="public-alert out-of-service-alert">
          <strong>This asset is currently out of service.</strong>
          Please do not attempt to use it. Report any safety concerns below.
        </div>` : ''}

      <main class="public-main">
        <section class="public-asset-card">
          <div class="public-asset-header">
            <div>
              <div class="public-asset-name">${escapeHtml(asset.name)}</div>
              <div class="public-asset-code mono">${escapeHtml(asset.code)}</div>
            </div>
            <div class="public-asset-meta">
              <div class="meta-row"><span class="meta-key">Category</span><span class="meta-val">${escapeHtml(asset.category || '—')}</span></div>
              <div class="meta-row"><span class="meta-key">Location</span><span class="meta-val">${escapeHtml(asset.location || '—')}</span></div>
              <div class="meta-row"><span class="meta-key">Last Service</span><span class="meta-val">${asset.last_service_date ? formatDate(asset.last_service_date) : '—'}</span></div>
              <div class="meta-row"><span class="meta-key">Next Service</span><span class="meta-val">${asset.next_service_date ? formatDate(asset.next_service_date) : 'Not scheduled'}</span></div>
            </div>
          </div>
        </section>

        <section class="public-report-section">
          <div class="public-section-head">
            <h2>Report an Issue</h2>
            <p>Spotted a problem with this asset? Let the maintenance team know.</p>
          </div>
          <form class="public-report-form" id="public-report-form">
            <div class="form-field">
              <label class="form-label" for="rp-title">Issue Title *</label>
              <input class="form-input" type="text" id="rp-title" name="title" required
                placeholder="e.g. Projector display is flickering" />
            </div>
            <div class="form-field">
              <label class="form-label" for="rp-description">Description *</label>
              <textarea class="form-input" id="rp-description" name="description" rows="4" required
                placeholder="Describe what you observed. When did it start? Is it affecting use?"></textarea>
            </div>
            <div class="form-row">
              <div class="form-field">
                <label class="form-label" for="rp-category">Category</label>
                <select class="form-input" id="rp-category" name="category">
                  ${ISSUE_CATEGORIES.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('')}
                </select>
              </div>
              <div class="form-field">
                <label class="form-label" for="rp-priority">Priority</label>
                <select class="form-input" id="rp-priority" name="priority">
                  ${PRIORITIES.map(p => `<option value="${escapeHtml(p)}" ${p === 'Medium' ? 'selected' : ''}>${escapeHtml(p)}</option>`).join('')}
                </select>
              </div>
            </div>
            <div class="form-row">
              <div class="form-field">
                <label class="form-label" for="rp-name">Your Name</label>
                <input class="form-input" type="text" id="rp-name" name="reporter_name"
                  placeholder="Optional, but helpful" />
              </div>
              <div class="form-field">
                <label class="form-label" for="rp-contact">Contact</label>
                <input class="form-input" type="text" id="rp-contact" name="reporter_contact"
                  placeholder="Email or phone (optional)" />
              </div>
            </div>
            <button type="submit" class="btn btn-primary btn-block public-submit-btn">Submit Issue Report</button>
          </form>
        </section>

        ${recentIssues.length > 0 ? `
          <section class="public-issues-section">
            <div class="public-section-head">
              <h2>Recent Open Issues</h2>
              <p>Issues currently being tracked for this asset.</p>
            </div>
            <div class="public-issues-list">
              ${recentIssues.map(i => `
                <div class="public-issue-item">
                  <div class="public-issue-main">
                    <div class="public-issue-title">${escapeHtml(i.title)}</div>
                    <div class="public-issue-meta">
                      <span class="mono">${escapeHtml(i.issue_number)}</span>
                      <span class="dot-sep">•</span>
                      <span>${escapeHtml(i.category)}</span>
                      <span class="dot-sep">•</span>
                      <span>${timeAgo(i.created_at)}</span>
                    </div>
                  </div>
                  <div class="public-issue-badges">
                    ${issueStatusBadge(i.status)}
                    ${priorityBadge(i.priority)}
                  </div>
                </div>
              `).join('')}
            </div>
          </section>` : ''}

        ${history && history.length > 0 ? `
          <section class="public-history-section">
            <div class="public-section-head">
              <h2>Recent Activity</h2>
              <p>Recent maintenance events for this asset.</p>
            </div>
            <div class="public-timeline">
              ${history.map(h => `
                <div class="public-timeline-item">
                  <div class="public-timeline-dot"></div>
                  <div class="public-timeline-body">
                    <div class="public-timeline-action">${escapeHtml(h.action.replace(/_/g, ' '))}</div>
                    ${h.details ? `<div class="public-timeline-details">${escapeHtml(h.details)}</div>` : ''}
                    <div class="public-timeline-date">${formatDateTime(h.created_at)}</div>
                  </div>
                </div>
              `).join('')}
            </div>
          </section>` : ''}

        <footer class="public-footer">
          <p>This asset is tracked by <strong>${escapeHtml(APP_CONFIG.name)}</strong>.</p>
          <p class="muted">For emergencies or safety concerns, contact your facilities team directly.</p>
        </footer>
      </main>
    </div>`;

  // Wire up the form
  const form = document.getElementById('public-report-form');
  form.addEventListener('submit', (e) => _submitPublicReport(e, asset));
}

function _renderPublicError(root, title, message) {
  root.innerHTML = `
    <div class="public-error">
      <div class="public-error-icon">!</div>
      <h2>${escapeHtml(title)}</h2>
      <p>${escapeHtml(message)}</p>
      <a href="${escapeHtml(APP_CONFIG.publicAssetBaseUrl.replace('/public-asset.html', '/index.html'))}" class="btn btn-ghost">
        Go to MaintainIQ
      </a>
    </div>`;
}

// -----------------------------------------------------------------------------
// Submit report
// -----------------------------------------------------------------------------
async function _submitPublicReport(e, asset) {
  e.preventDefault();
  const form = e.target;
  const fd = new FormData(form);

  const title = (fd.get('title') || '').toString().trim();
  const description = (fd.get('description') || '').toString().trim();
  if (!title || !description) {
    toast('Please complete all required fields.', 'error');
    return;
  }

  const btn = form.querySelector('button[type="submit"]');
  btn.disabled = true;
  btn.textContent = 'Submitting…';

  try {
    const sb = getSupabase();

    // Generate a unique issue number without needing to COUNT existing issues
    // (anonymous users don't have SELECT permission on the issues table).
    // Format: ISR-YYYY-<6-digit-timestamp-suffix> — collision-resistant for a demo.
    const now = new Date();
    const year = now.getFullYear();
    const suffix = String(now.getTime() % 1000000).padStart(6, '0');
    const issueNumber = `ISR-${year}-${suffix}`;

    const payload = {
      issue_number: issueNumber,
      asset_id: asset.id,
      title,
      description,
      category: (fd.get('category') || 'Other').toString(),
      priority: (fd.get('priority') || 'Medium').toString(),
      status: 'Reported',
      reporter_name: (fd.get('reporter_name') || '').toString().trim() || 'Anonymous (Public)',
      reporter_contact: (fd.get('reporter_contact') || '').toString().trim() || null,
      created_by: null,
      created_at: now.toISOString(),
      updated_at: now.toISOString()
    };

    // Insert only — do NOT chain .select() because anonymous users don't have
    // SELECT permission on the issues table (RLS policy). The DB trigger
    // `auto_update_asset_status_on_issue` (defined in README SQL) will update
    // the asset status to "Issue Reported" for us.
    const { error } = await sb.from('issues').insert(payload);
    if (error) throw error;

    // Record history (anon can INSERT into asset_history per RLS policy).
    // We don't have the issue UUID (we couldn't .select() it back), so we
    // leave issue_id null and include the issue_number in the details.
    await sb.from('asset_history').insert({
      asset_id: asset.id,
      issue_id: null,
      actor_id: null,
      actor_name: payload.reporter_name,
      action: 'issue_reported',
      details: `Issue ${issueNumber} reported via public page: ${title}`
    });

    // Show success state — replace the form
    const formSection = form.closest('.public-report-section');
    formSection.innerHTML = `
      <div class="public-success">
        <div class="public-success-icon">✓</div>
        <h3>Issue Reported Successfully</h3>
        <p>Your issue has been logged and the maintenance team has been notified.</p>
        <div class="public-success-number">
          <span class="meta-key">Issue Number</span>
          <span class="meta-val mono">${escapeHtml(issueNumber)}</span>
        </div>
        <button class="btn btn-ghost" onclick="renderPublicAssetPage()">Report another issue</button>
      </div>`;
    toast('Issue reported.', 'success');
  } catch (err) {
    console.error(err);
    toast(err.message || 'Failed to submit report. Please try again.', 'error');
    btn.disabled = false;
    btn.textContent = 'Submit Issue Report';
  }
}

// -----------------------------------------------------------------------------
// Global exposure
// -----------------------------------------------------------------------------
window.renderPublicAssetPage = renderPublicAssetPage;
