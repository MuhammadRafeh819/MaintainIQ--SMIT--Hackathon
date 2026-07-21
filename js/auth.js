/* =============================================================================
   auth.js — Login, register, logout, session management
   Uses Supabase Auth + a `profiles` table for role + display name.
   ============================================================================= */

// In-memory cache of the current user + profile
let _currentUser = null;       // Supabase auth user object
let _currentProfile = null;    // Row from `profiles` table
let _authReady = false;        // True once first session check completes

// -----------------------------------------------------------------------------
// Profile fetch
// -----------------------------------------------------------------------------

/**
 * Fetch the profile row for a user id. Returns null if not found.
 * Table: profiles(id uuid PK, email text, full_name text, role text, created_at timestamptz)
 */
async function fetchProfile(userId) {
  const sb = getSupabase();
  if (!sb || !userId) return null;
  const { data, error } = await sb
    .from('profiles')
    .select('id, email, full_name, role, created_at')
    .eq('id', userId)
    .maybeSingle();
  if (error) {
    console.warn('[auth] fetchProfile error:', error.message);
    return null;
  }
  return data;
}

// -----------------------------------------------------------------------------
// Public session accessors
// -----------------------------------------------------------------------------

/** Returns true once the initial session check has finished */
function isAuthReady() { return _authReady; }

/** Returns the current Supabase user object (or null) */
function currentUser() { return _currentUser; }

/** Returns the current profile row (or null) */
function currentProfile() { return _currentProfile; }

/** True if logged in AND profile loaded */
function isLoggedIn() { return !!_currentUser && !!_currentProfile; }

/** True if the current user has the `admin` role */
function isAdmin() { return _currentProfile?.role === 'admin'; }

/** True if the current user has the `technician` role */
function isTechnician() { return _currentProfile?.role === 'technician'; }

// -----------------------------------------------------------------------------
// Auth state listener — sets up on first init
// -----------------------------------------------------------------------------

let _onAuthChangeCbs = [];

/** Register a callback fired whenever auth state changes */
function onAuthChange(cb) {
  _onAuthChangeCbs.push(cb);
  return () => { _onAuthChangeCbs = _onAuthChangeCbs.filter(c => c !== cb); };
}

function _notifyAuthChange(event) {
  _onAuthChangeCbs.forEach(cb => { try { cb(event); } catch (e) { console.error(e); } });
}

/**
 * Initialize the auth subsystem. Reads the persisted session, fetches the
 * profile, marks `_authReady`, and wires the Supabase onAuthStateChange listener.
 */
async function initAuth() {
  const sb = getSupabase();
  if (!sb) return;

  // 1) Restore existing session
  try {
    const { data: { session } } = await sb.auth.getSession();
    if (session?.user) {
      _currentUser = session.user;
      _currentProfile = await fetchProfile(session.user.id);
    }
  } catch (e) {
    console.warn('[auth] getSession error:', e);
  } finally {
    _authReady = true;
    _notifyAuthChange('INIT');
  }

  // 2) Subscribe to future changes
  sb.auth.onAuthStateChange(async (event, session) => {
    if (event === 'SIGNED_OUT' || !session?.user) {
      _currentUser = null;
      _currentProfile = null;
      _notifyAuthChange('SIGNED_OUT');
      return;
    }
    if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
      _currentUser = session.user;
      _currentProfile = await fetchProfile(session.user.id);
      _notifyAuthChange(event);
    }
  });
}

// -----------------------------------------------------------------------------
// Sign up / sign in / sign out
// -----------------------------------------------------------------------------

/**
 * Register a new user.
 * - Creates the Supabase Auth user
 * - Inserts a row into `profiles` (id = new user id, role = 'admin' by default
 *   since this is a single-org demo; switch to 'technician' if needed)
 */
async function signUp({ email, password, fullName, role = 'admin' }) {
  const sb = getSupabase();
  if (!sb) return { error: { message: 'Supabase client not initialized.' } };
  if (!isValidEmail(email)) return { error: { message: 'Please enter a valid email address.' } };
  if (!password || password.length < 6) return { error: { message: 'Password must be at least 6 characters.' } };
  if (!isNonEmpty(fullName)) return { error: { message: 'Please enter your full name.' } };
  if (!USER_ROLES.includes(role)) return { error: { message: 'Invalid role.' } };

  const { data, error } = await sb.auth.signUp({
    email: email.trim(),
    password,
    options: { data: { full_name: fullName.trim(), role } }
  });
  if (error) return { error };

  // Note: we do NOT manually insert a profile row here.
  // The SQL schema defines a trigger `on_auth_user_created` that auto-creates
  // a profile row (with full_name + role from raw_user_meta_data) the moment
  // a new auth.users record is created. Manually inserting here would cause
  // a primary-key violation.

  return { data, error: null };
}

/**
 * Sign in with email + password.
 */
async function signIn({ email, password }) {
  const sb = getSupabase();
  if (!sb) return { error: { message: 'Supabase client not initialized.' } };
  if (!isValidEmail(email)) return { error: { message: 'Please enter a valid email address.' } };
  if (!password) return { error: { message: 'Please enter your password.' } };

  const { data, error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
  if (error) return { error };

  _currentUser = data.user;
  _currentProfile = await fetchProfile(data.user.id);
  _notifyAuthChange('SIGNED_IN');
  return { data, error: null };
}

/**
 * Sign out the current user.
 */
async function signOut() {
  const sb = getSupabase();
  if (!sb) return;
  await sb.auth.signOut();
  _currentUser = null;
  _currentProfile = null;
  _notifyAuthChange('SIGNED_OUT');
}

// -----------------------------------------------------------------------------
// Auth UI — login & register forms
// -----------------------------------------------------------------------------

/**
 * Render the auth screen (login or register) into a target container.
 * @param {HTMLElement} container
 * @param {'login'|'register'} mode
 */
function renderAuthScreen(container, mode = 'login') {
  container.innerHTML = '';

  const card = el('div', { class: 'auth-card' });

  // Brand header
  const brand = el('div', { class: 'auth-brand' }, [
    el('div', { class: 'auth-logo' }, ['M']),
    el('h1', { class: 'auth-title' }, ['MaintainIQ']),
    el('p', { class: 'auth-tagline' }, ['Scan. Report. Diagnose. Maintain.'])
  ]);
  card.appendChild(brand);

  // Tabs
  const tabs = el('div', { class: 'auth-tabs', role: 'tablist' }, [
    el('button', { class: `auth-tab ${mode === 'login' ? 'active' : ''}`, role: 'tab',
      onclick: () => renderAuthScreen(container, 'login') }, ['Sign In']),
    el('button', { class: `auth-tab ${mode === 'register' ? 'active' : ''}`, role: 'tab',
      onclick: () => renderAuthScreen(container, 'register') }, ['Register'])
  ]);
  card.appendChild(tabs);

  // Form
  const form = el('form', { class: 'auth-form', autocomplete: 'on' });

  if (mode === 'register') {
    form.appendChild(_formField('full_name', 'Full Name', 'text', { autocomplete: 'name', placeholder: 'Jane Doe' }));
    form.appendChild(_formField('email', 'Email', 'email', { autocomplete: 'email', placeholder: 'you@org.com' }));
    form.appendChild(_formField('password', 'Password', 'password', { autocomplete: 'new-password', placeholder: 'Min 6 characters' }));
    // Role selector
    const roleWrap = el('div', { class: 'form-field' }, [
      el('label', { class: 'form-label', for: 'auth-role' }, ['Role']),
      el('select', { class: 'form-input', id: 'auth-role', name: 'role' }, [
        el('option', { value: 'admin' }, ['Administrator']),
        el('option', { value: 'technician' }, ['Technician'])
      ])
    ]);
    form.appendChild(roleWrap);
  } else {
    form.appendChild(_formField('email', 'Email', 'email', { autocomplete: 'email', placeholder: 'you@org.com' }));
    form.appendChild(_formField('password', 'Password', 'password', { autocomplete: 'current-password', placeholder: 'Your password' }));
  }

  const submitBtn = el('button', {
    class: 'btn btn-primary btn-block',
    type: 'submit'
  }, [mode === 'login' ? 'Sign In' : 'Create Account']);
  form.appendChild(submitBtn);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    submitBtn.disabled = true;
    submitBtn.textContent = 'Please wait…';

    const fd = new FormData(form);
    if (mode === 'login') {
      const { error } = await signIn({
        email: fd.get('email'),
        password: fd.get('password')
      });
      if (error) {
        toast(error.message, 'error');
        submitBtn.disabled = false;
        submitBtn.textContent = 'Sign In';
      }
      // On success, onAuthStateChange + router will handle redirect
    } else {
      const { error } = await signUp({
        email: fd.get('email'),
        password: fd.get('password'),
        fullName: fd.get('full_name'),
        role: fd.get('role')
      });
      if (error) {
        toast(error.message, 'error');
        submitBtn.disabled = false;
        submitBtn.textContent = 'Create Account';
      } else {
        // signUp succeeded. Two possible states:
        //  1) Email confirmation DISABLED → user is auto-signed-in (session exists)
        //  2) Email confirmation ENABLED  → user must check email before signing in
        const sb = getSupabase();
        const { data: { session } } = await sb.auth.getSession();
        if (session) {
          toast('Account created. You are now signed in.', 'success');
          // onAuthStateChange listener will navigate to dashboard
        } else {
          toast('Account created. Please check your email to confirm, then sign in.', 'success');
          submitBtn.disabled = false;
          submitBtn.textContent = 'Create Account';
          // Switch to login tab for convenience
          setTimeout(() => renderAuthScreen(container, 'login'), 1500);
        }
      }
    }
  });

  card.appendChild(form);

  // Hint footer
  const hint = el('p', { class: 'auth-hint' }, [
    mode === 'login'
      ? 'Demo tip: register a new account to get started.'
      : 'By registering you agree to use this demo for evaluation purposes only.'
  ]);
  card.appendChild(hint);

  container.appendChild(card);
}

function _formField(name, label, type, extra = {}) {
  const wrap = el('div', { class: 'form-field' }, [
    el('label', { class: 'form-label', for: `auth-${name}` }, [label]),
    el('input', {
      class: 'form-input',
      type,
      id: `auth-${name}`,
      name,
      required: true,
      ...extra
    })
  ]);
  return wrap;
}

// -----------------------------------------------------------------------------
// Global exposure
// -----------------------------------------------------------------------------
window.isAuthReady = isAuthReady;
window.currentUser = currentUser;
window.currentProfile = currentProfile;
window.isLoggedIn = isLoggedIn;
window.isAdmin = isAdmin;
window.isTechnician = isTechnician;
window.onAuthChange = onAuthChange;
window.initAuth = initAuth;
window.signUp = signUp;
window.signIn = signIn;
window.signOut = signOut;
window.renderAuthScreen = renderAuthScreen;
window.fetchProfile = fetchProfile;
