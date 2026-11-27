
/*
 * MathPath 9 optional accounts + cloud progress
 * This file is separate from index.html.
 * Replace the two configuration placeholders with your Supabase
 * Project URL and Publishable key. Never use your Secret key here.
 */

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const SUPABASE_URL = 'https://ewpsifxxeqcqzvaswkdo.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_Mav7NiMzxNR8VmJJYD0soA_CqkXMr7d';
const STORAGE_KEY = 'mathPathState';

const styles = `
.mp-account-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.mp-account-btn{border:1px solid var(--border,#e2e8f0);background:var(--card,#fff);color:var(--text,#172033);padding:9px 13px;border-radius:9px;font-weight:700;cursor:pointer}
.mp-account-btn.primary{background:var(--primary,#2563eb);color:#fff;border-color:var(--primary,#2563eb)}
.mp-account-overlay{position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,.62);display:none;align-items:center;justify-content:center;padding:18px}
.mp-account-overlay.open{display:flex}
.mp-account-panel{width:min(100%,440px);background:var(--card,#fff);color:var(--text,#172033);border:1px solid var(--border,#e2e8f0);border-radius:18px;padding:24px;box-shadow:0 20px 60px rgba(0,0,0,.22)}
.mp-account-panel h2{margin:0 0 8px;font-size:1.35rem}
.mp-account-panel p{color:var(--muted,#64748b);margin:0 0 16px;line-height:1.5}
.mp-account-panel label{display:block;font-weight:650;margin:12px 0 6px}
.mp-account-panel input{display:block;width:100%;padding:12px;border:1px solid var(--border,#e2e8f0);border-radius:9px;background:var(--bg,#f5f7fb);color:var(--text,#172033)}
.mp-account-buttons{display:flex;flex-wrap:wrap;gap:9px;margin-top:15px}
.mp-account-message{min-height:22px;margin-top:13px;font-size:.92rem;color:var(--muted,#64748b);overflow-wrap:anywhere}
.mp-account-close{float:right;border:0;background:transparent;color:var(--muted,#64748b);font-size:1.5rem;cursor:pointer}
@media(max-width:700px){.mp-account-actions{gap:5px}.mp-account-btn{padding:8px 9px;font-size:.85rem}}
`;

const styleElement = document.createElement('style');
styleElement.textContent = styles;
document.head.appendChild(styleElement);

const topbar = document.querySelector('.sidebar');

if (!topbar) {
  console.error('MathPath 9 accounts: Could not find .topbar.');
} else {

  const actions = document.createElement('div');
  actions.className = 'mp-account-actions';

  actions.innerHTML = `
    <button class="mp-account-btn primary" id="mpAccountOpen" type="button">Sign in / Create account</button>
    <button class="mp-account-btn" id="mpAccountSignOut" type="button" hidden>Sign out</button>
  `;

  topbar.appendChild(actions);

  const overlay = document.createElement('div');
  overlay.className = 'mp-account-overlay';
  overlay.id = 'mpAccountOverlay';

  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'mpAccountTitle');

  overlay.innerHTML = `
    <section class="mp-account-panel">
      <button class="mp-account-close" id="mpAccountClose" type="button" aria-label="Close">×</button>

      <h2 id="mpAccountTitle">Your MathPath 9 account</h2>

      <p>Create a free account to sync your XP, completed lessons, badges, and streak across devices. You can also continue as a guest.</p>

      <label for="mpAccountEmail">Email address</label>
      <input id="mpAccountEmail" type="email" autocomplete="email" maxlength="254" placeholder="you@example.com">

      <label for="mpAccountPassword">Password</label>
      <input id="mpAccountPassword" type="password" autocomplete="current-password" minlength="8" maxlength="72" placeholder="At least 8 characters">

      <div class="mp-account-buttons">
        <button class="mp-account-btn primary" id="mpAccountSignIn" type="button">Sign in</button>
        <button class="mp-account-btn" id="mpAccountCreate" type="button">Create free account</button>
        <button class="mp-account-btn" id="mpAccountGuest" type="button">Continue as guest</button>
      </div>

      <div class="mp-account-message" id="mpAccountMessage" role="status" aria-live="polite"></div>
    </section>
  `;

  document.body.appendChild(overlay);

  const message = overlay.querySelector('#mpAccountMessage');
  const emailInput = overlay.querySelector('#mpAccountEmail');
  const passwordInput = overlay.querySelector('#mpAccountPassword');

  const openButton = actions.querySelector('#mpAccountOpen');
  const signOutButton = actions.querySelector('#mpAccountSignOut');

  let supabase = null;
  let activeUser = null;
  let saveTimer = null;
  let applyingCloudState = false;

  const setMessage = (value) => {
    message.textContent = value;
  };

  const openDialog = () => {
    overlay.classList.add('open');
    setMessage('');
  };

  const closeDialog = () => {
    overlay.classList.remove('open');
  };

  const getLocalState = () => {
    if (typeof window.getMathPathState === 'function') {
      return window.getMathPathState();
    }

    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch {
      return {};
    }
  };

  function mergeProgress(local = {}, remote = {}) {
    return {
      ...remote,
      ...local,

      xp: Math.max(Number(local.xp) || 0, Number(remote.xp) || 0),

      lessonsCompleted: [
        ...new Set([
          ...(remote.lessonsCompleted || []),
          ...(local.lessonsCompleted || [])
        ])
      ],

      badges: [
        ...new Set([
          ...(remote.badges || []),
          ...(local.badges || [])
        ])
      ],

      streak: Math.max(
        Number(local.streak) || 0,
        Number(remote.streak) || 0
      ),

      lastVisit:
        (local.lastVisit || '') > (remote.lastVisit || '')
          ? local.lastVisit
          : (remote.lastVisit || local.lastVisit || null),

      dark:
        typeof local.dark === 'boolean'
          ? local.dark
          : !!remote.dark
    };
  }

  function updateAccountUI(user) {
    activeUser = user || null;

    if (activeUser) {
      openButton.textContent = activeUser.email || 'Account';
      signOutButton.hidden = false;
    } else {
      openButton.textContent = 'Sign in / Create account';
      signOutButton.hidden = true;
    }
  }

  async function ensureConfigured() {
    if (
      SUPABASE_URL.includes('PASTE_') ||
      SUPABASE_PUBLISHABLE_KEY.includes('PASTE_')
    ) {
      setMessage('The account feature needs your Supabase Project URL and Publishable key added in accounts.js.');
      return false;
    }

    if (!supabase) {
      supabase = createClient(
        SUPABASE_URL,
        SUPABASE_PUBLISHABLE_KEY
      );
    }

    return true;
  }

  async function saveCloudProgress(progress) {
    if (!supabase || !activeUser || applyingCloudState) return;

    const { error } = await supabase
      .from('user_progress')
      .upsert({
        user_id: activeUser.id,
        progress,
        updated_at: new Date().toISOString()
      }, {
        onConflict: 'user_id'
      });

    if (error) {
      console.error('MathPath 9 cloud save failed:', error.message);

      setMessage('Your account is signed in, but the latest progress could not sync. Please try again later.');
    }
  }

async function loadCloudProgress(user) {
    const { data, error } = await supabase
      .from('user_progress')
      .select('progress')
      .eq('user_id', user.id)
      .maybeSingle();

    if (error) throw error;

    const progress = data?.progress || {
      xp: 0,
      lessonsCompleted: [],
      badges: [],
      streak: 0,
      lastVisit: null,
      dark: false
    };

    applyingCloudState = true;

    try {
      if (typeof window.applyMathPathState === 'function') {
        window.applyMathPathState(progress);
      }
    } finally {
      applyingCloudState = false;
    }

    await saveCloudProgress(progress);
}

  window.queueMathPathCloudSave = (progress) => {
    if (!activeUser || applyingCloudState) return;

    clearTimeout(saveTimer);

    saveTimer = setTimeout(() => {
      void saveCloudProgress(progress);
    }, 700);
  };

  openButton.addEventListener('click', openDialog);

  overlay.querySelector('#mpAccountClose')
    .addEventListener('click', closeDialog);

  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) closeDialog();
  });

overlay.querySelector('#mpAccountGuest')
    .addEventListener('click', async () => {

      if (supabase && activeUser) {
        const { error } = await supabase.auth.signOut();

        if (error) {
          setMessage(error.message);
          return;
        }

        updateAccountUI(null);
      }

      if (typeof window.resetMathPathGuestState === 'function') {
        window.resetMathPathGuestState();
      }

      closeDialog();
    });

  overlay.querySelector('#mpAccountCreate')
    .addEventListener('click', async () => {

      if (!await ensureConfigured()) return;

      const email = emailInput.value.trim();
      const password = passwordInput.value;

      if (!email || password.length < 8) {
        setMessage('Enter a valid email and a password with at least 8 characters.');
        return;
      }

      setMessage('Creating your account…');

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: window.location.href.split('#')[0]
        }
      });

      if (error) {
        setMessage(error.message);
        return;
      }

      if (data.session && data.user) {
        updateAccountUI(data.user);

        try {
          await loadCloudProgress(data.user);
          closeDialog();
        } catch (e) {
          setMessage('Account created, but progress could not be synced. ' + e.message);
        }

      } else {
        setMessage('Check your email for a confirmation link. After confirming, return here and sign in.');
      }
    });

  overlay.querySelector('#mpAccountSignIn')
    .addEventListener('click', async () => {

      if (!await ensureConfigured()) return;

      const email = emailInput.value.trim();
      const password = passwordInput.value;

      if (!email || !password) {
        setMessage('Enter your email and password.');
        return;
      }

      setMessage('Signing in…');

      const { data, error } = await supabase.auth
        .signInWithPassword({
          email,
          password
        });

      if (error) {
        setMessage(error.message);
        return;
      }

      updateAccountUI(data.user);

      try {
        await loadCloudProgress(data.user);
        closeDialog();
      } catch (e) {
        setMessage('Signed in, but progress could not be synced. ' + e.message);
      }
    });

  signOutButton.addEventListener('click', async () => {
    if (!supabase) return;

    const { error } = await supabase.auth.signOut();

    if (error) {
      setMessage(error.message);
      return;
    }

    updateAccountUI(null);

    if (typeof window.resetMathPathGuestState === 'function') {
      window.resetMathPathGuestState();
    }
});

  (async () => {
    if (!await ensureConfigured()) return;

    const {
      data: { session },
      error
    } = await supabase.auth.getSession();

    if (error) {
      console.error('MathPath 9 session check failed:', error.message);
      return;
    }

    updateAccountUI(session?.user || null);

    supabase.auth.onAuthStateChange((_event, nextSession) => {
      updateAccountUI(nextSession?.user || null);
    });

    if (session?.user) {
      try {
        await loadCloudProgress(session.user);
      } catch (e) {
        console.error('Could not sync MathPath 9 progress:', e.message);
      }
    }
  })();

}
