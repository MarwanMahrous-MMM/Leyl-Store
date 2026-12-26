/* ============================================================
   Khayal — admin-push.js (Run 40)
   Free FCM push notifications for admins (client side).

   Design rules implemented here:
   - THREE INDEPENDENT controls: global master switch
     (site_settings.push_notifications_enabled), per-admin event
     preferences (ONE row per admin — a save never touches another
     admin's row), per-device registration (admin_push_subscriptions).
   - Device registration survives logout: signOut is NOT hooked here —
     a device stays registered until an admin disconnects it
     explicitly (or the admin account is removed).
   - Permission is requested ONLY after an explicit click.
   - The Firebase SDK is vendored locally (CSP: script-src 'self');
     web values are PUBLIC identifiers (firebase-config.js); the
     service account / private key lives ONLY in Supabase Secrets.
   - FCM tokens are sent to the server only and never logged.

   Admin.js mounts this module via BBPush.init('push-mount') inside
   the Settings view; re-init on every view/language re-render.
   ============================================================ */
(function () {
  'use strict';

  /* Run 41 hotfix — ROOT CAUSE of the "missing Push Notifications
     section": translations.js exposes window.I18N; there is NO window.I
     (admin.js / main.js alias it privately inside their IIFEs). The
     previous code referenced window.I, so render() bailed silently and
     the whole section stayed blank in the real admin panel. */
  function i18n() { return (typeof window.I18N === 'object' && window.I18N) ? window.I18N : null; }

  function q(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  /* Distinct .push-switch class (NOT the generic .switch): the settings
     view wires qa('.switch') toggles for its own controls — push
     toggles manage themselves here, so the two wirings can never
     double-toggle each other. */
  function switchRow(id, label, on) {
    return '<div class="switch-row"><span>' + label + '</span>' +
      '<button type="button" class="push-switch' + (on ? ' on' : '') + '" id="' + id + '" aria-label="' + esc(label) + '"></button></div>';
  }
  function chkRow(id, label, on) {
    return '<div class="switch-row"><span>' + label + '</span>' +
      '<input type="checkbox" class="push-ev' + (on ? ' on' : '') + '" id="' + id + '" ' + (on ? 'checked' : '') + '></div>';
  }
  function toast(msg, kind) { try { window.UI.toast(msg, kind || 'info'); } catch (e) { /* noop */ } }
  function fmtWhen(v) {
    try { return (i18n() && i18n().fmtDateTime) ? i18n().fmtDateTime(v) : String(v || ''); }
    catch (e) { return String(v || ''); }
  }

  var EVENTS = ['order_new', 'payment_submitted', 'order_cancelled', 'order_status_changed'];
  var EVENT_LABELS = { order_new: 'ad_push_ev_new', payment_submitted: 'ad_push_ev_pay', order_cancelled: 'ad_push_ev_cancel', order_status_changed: 'ad_push_ev_status' };
  var POLL_MS = 90000;

  var state = {
    me: null, token: null, global: false, admins: [], prefs: {}, subs: [],
    failed: [], sessionToken: null, messagingReady: false, busy: false, timer: null,
    /* Run 41 hotfix: the section must ALWAYS be visible with an HONEST
       state — never a blank mount. loading -> loaded | demo | error. */
    loaded: false, demo: false, error: null
  };

  /* ---------- configuration / environment guards ---------- */
  function fbCfg() { return (typeof window.FIREBASE_CONFIG === 'object' && window.FIREBASE_CONFIG) || {}; }
  function vapidKey() { return String(window.FIREBASE_VAPID_KEY || ''); }
  function isConfigured() {
    var c = fbCfg();
    return !!(c.apiKey && c.projectId && c.appId && vapidKey());
  }
  function httpsOk() {
    return window.location.protocol === 'https:' || window.location.hostname === 'localhost';
  }

  function platformOf() {
    var ua = navigator.userAgent;
    if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
    if (/Android/i.test(ua)) return 'android';
    if (/Windows/i.test(ua)) return 'windows';
    return 'web';
  }
  function deviceLabel() {
    var ua = navigator.userAgent;
    var browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Web';
    var plat = { ios: 'iOS', android: 'Android', windows: 'Windows', web: /Mac/i.test(ua) ? 'macOS' : 'Web' }[platformOf()];
    return browser + ' \u00b7 ' + plat;
  }

  /* ---------- Firebase messaging (compat SDK, loaded in admin.html) ---------- */
  function ensureMessaging() {
    if (!window.firebase || !firebase.messaging) return Promise.resolve(null);
    if (state.messagingReady) return Promise.resolve(firebase.messaging());
    try { firebase.initializeApp(fbCfg()); } catch (e) { /* already initialized */ }
    var m = firebase.messaging();
    /* Foreground: the page is open — surface the same minimal content. */
    m.onMessage(function (payload) {
      var n = (payload && payload.notification) || {};
      toast((n.title || 'Khayal') + (n.body ? ' \u2014 ' + n.body : ''), 'info');
      try {
        if (window.Notification && Notification.permission === 'granted') {
          new Notification(n.title || 'Khayal', { body: n.body || '', icon: '/icon-192.png' });
        }
      } catch (e) { /* noop */ }
    });
    /* Token refresh: re-register silently (same device row upserted). */
    m.onTokenRefresh(function () {
      if (!state.token) return;
      m.getToken({ vapidKey: vapidKey() }).then(function (t) {
        if (t && t !== state.token) {
          state.token = t;
          return window.DB.admin.pushRegisterDevice(deviceLabel(), t, platformOf(), navigator.userAgent);
        }
      }).catch(function () { /* retry next connect */ });
    });
    state.messagingReady = true;
    return Promise.resolve(m);
  }

  function registerSW() {
    if (!navigator.serviceWorker) return Promise.reject(new Error('sw unsupported'));
    return navigator.serviceWorker.register('/sw.js', { scope: '/' }).then(function (reg) {
      return navigator.serviceWorker.ready.then(function () { return reg; });
    });
  }

  /* ---------- connect this device (explicit user action only) ---------- */
  function connect() {
    if (state.busy) return;
    if (!httpsOk()) { toast(i18n().t('ad_push_need_https'), 'error'); return; }
    if (!isConfigured()) { toast(i18n().t('ad_push_not_configured'), 'error'); return; }
    if (!window.Notification) { toast(i18n().t('ad_push_need_https'), 'error'); return; }
    state.busy = true;
    var btn = q('push-connect');
    if (btn) { btn.disabled = true; btn.textContent = i18n().t('ad_push_connecting'); }
    window.Notification.requestPermission().then(function (p) {
      if (p !== 'granted') {
        toast(i18n().t('ad_push_perm_denied'), 'error');
        restore();
        return;
      }
      return registerSW().then(function (reg) {
        return ensureMessaging().then(function (m) {
          if (!m) throw new Error('messaging unavailable');
          return m.getToken({ vapidKey: vapidKey(), serviceWorkerRegistration: reg });
        });
      }).then(function (token) {
        if (!token) throw new Error('no token');
        state.token = token;
        return window.DB.admin.pushRegisterDevice(deviceLabel(), token, platformOf(), navigator.userAgent);
      }).then(function () {
        toast(i18n().t('ad_push_connected'), 'ok');
        return refresh();
      }).catch(function (err) {
        var msg = String((err && err.message) || '');
        toast(/demo/.test(msg) ? i18n().t('ad_push_not_configured') : (msg || i18n().t('error_generic')), 'error');
      }).then(restore);
    }).catch(function () {
      toast(i18n().t('ad_push_perm_denied'), 'error');
      restore();
    });
    function restore() {
      state.busy = false;
      if (btn) { btn.disabled = false; btn.textContent = i18n().t('ad_push_connect'); }
    }
  }

  /* ---------- worker nudge (admin panel: manual + poll) ---------- */
  function processQueue(silent) {
    if (String(window.BLUSH_CONFIG && window.BLUSH_CONFIG.SUPABASE_URL || '') === '') {
      if (!silent) toast(i18n().t('ad_push_not_configured'), 'error');
      return Promise.resolve();
    }
    return window.DB.admin.getSession().then(function (s) {
      var headers = { 'Content-Type': 'application/json' };
      if (s && s.access_token) headers['Authorization'] = 'Bearer ' + s.access_token;
      var base = String(window.BLUSH_CONFIG.SUPABASE_URL || '').replace(/\/+$/, '');
      var fn = String(window.BLUSH_CONFIG.PUSH_FUNCTION || 'push-worker');
      return fetch(base + '/functions/v1/' + fn, { method: 'POST', headers: headers, body: '{}' });
    }).then(function (res) {
      if (!res.ok && !silent) throw new Error('worker ' + res.status);
      return res.json().catch(function () { return {}; });
    }).then(function (out) {
      if (!silent) toast(i18n().t('ad_push_processed') + (out && typeof out.processed === 'number' ? ' (' + out.processed + ')' : ''), 'ok');
      return out;
    }).catch(function (err) {
      if (!silent) toast(String((err && err.message) || err), 'error');
      return null;
    });
  }

  /* ---------- data ---------- */
  function refresh() {
    var db = window.DB;
    if (!db || !db.admin) {
      state.error = 'database module missing (supabase-client.js not loaded)';
      state.loaded = true;
      render();
      return;
    }
    return db.admin.getSession().then(function (s) {
      state.sessionToken = s && s.access_token ? s.access_token : null;
      state.me = s && s.user ? s.user.id : null;
      var client = db.admin.getClient();
      if (!client) {
        /* Run 41 hotfix: DEMO mode (no Supabase configured) — render the
           section with an honest "not connected" message instead of
           leaving the mount blank. No fake devices, no fake statuses. */
        state.demo = true;
        state.error = null;
        state.loaded = true;
        render();
        return;
      }
      return Promise.all([
        db.getSettings().catch(function () { return {}; }),
        client.from('admin_users').select('id,email,display_name').order('created_at').then(function (r) { return r.error ? [] : (r.data || []); }),
        client.from('admin_push_prefs').select('*').then(function (r) { return r.error ? [] : (r.data || []); }),
        client.from('admin_push_subscriptions').select('*').order('created_at', { ascending: false }).then(function (r) { return r.error ? [] : (r.data || []); }),
        client.from('push_notification_outbox').select('id,event_type,status,attempts,last_error,created_at').eq('status', 'failed').order('created_at', { ascending: false }).limit(20).then(function (r) { return r.error ? [] : (r.data || []); })
      ]).then(function (res) {
        state.global = !!(res[0] && res[0].push_notifications_enabled);
        state.admins = res[1];
        state.prefs = {};
        (res[2] || []).forEach(function (p) { state.prefs[p.admin_user_id] = p; });
        state.subs = res[3];
        state.failed = res[4];
        state.demo = false;
        state.error = null;
        state.loaded = true;
        if (window.BBPush) window.BBPush.render();
      }).catch(function (err) {
        state.error = String((err && err.message) || err || 'settings query failed');
        state.loaded = true;
        render();
      });
    }).catch(function (err) {
      state.error = String((err && err.message) || err || 'connection failed');
      state.loaded = true;
      render();
    });
  }

  function mySubscription() {
    if (!state.token) return null;
    for (var i = 0; i < state.subs.length; i++) {
      var s = state.subs[i];
      if (s.fcm_token === state.token && s.active) return s;
    }
    return null;
  }

  function prefsOf(adminId) {
    var p = state.prefs[adminId];
    var ev = (p && p.events) || {};
    return {
      push_enabled: p ? p.push_enabled !== false : true,
      events: EVENTS.map(function (k) { return [k, ev[k] !== false]; })
    };
  }

  /* ---------- render ---------- */
  function card(inner) { return '<div class="adm-card">' + inner + '</div>'; }
  function statusPill(active) {
    return '<span class="push-pill' + (active ? ' ok' : '') + '">' + (active ? i18n().t('ad_push_connected') : i18n().t('ad_push_disconnected')) + '</span>';
  }
  function sectionTitle() {
    return '<div class="flex-between" style="gap:10px;flex-wrap:wrap"><h2 style="margin:0">' + esc(i18n().t('ad_push_h')) + '</h2>' +
      '<button type="button" class="btn btn-primary btn-sm" id="push-process">' + esc(i18n().t('ad_push_process')) + '</button></div>';
  }

  /* Run 41 hotfix: render() NEVER leaves the mount blank — it always
     paints the section title plus an honest state (loading / demo /
     error / full UI), and a render bug itself surfaces as an error
     card instead of silence. */
  function render() {
    var host = q('push-mount');
    if (!host || !i18n()) return;
    try {
      renderInto(host);
    } catch (e) {
      host.innerHTML = card(
        sectionTitle() +
        '<p class="hint mb-2" style="color:var(--danger)">' + esc(String((e && e.message) || e)) + '</p>');
      try { wire(); } catch (e2) { /* title/process button still wired */ }
    }
  }

  function renderInto(host) {
    var T = i18n().t.bind(i18n());
    var html = '';

    /* state cards — always visible, honest content only */
    if (state.error) {
      host.innerHTML = card(
        sectionTitle() +
        '<p class="hint mb-2">' + esc(T('ad_push_hint')) + '</p>' +
        '<p class="hint mb-2" style="color:var(--danger)">' + esc(T('ad_push_load_failed')) + ': ' + esc(state.error) + '</p>');
      wire();
      return;
    }
    if (state.demo) {
      host.innerHTML = card(
        sectionTitle() +
        '<p class="hint mb-2">' + esc(T('ad_push_hint')) + '</p>' +
        '<p class="hint mb-2" style="color:var(--danger)">' + esc(T('ad_push_demo_note')) + '</p>' +
        '<p class="hint">' + esc(T('ad_push_ios_hint')) + '</p>');
      wire();
      return;
    }
    if (!state.loaded) {
      host.innerHTML = card(sectionTitle() + '<p class="hint mb-2">' + esc(T('ad_push_loading')) + '</p>');
      wire();
      return;
    }

    var configured = isConfigured();

    html += card(
      sectionTitle() +
      '<p class="hint mb-2">' + esc(T('ad_push_hint')) + '</p>' +
      switchRow('sw-push-global', T('ad_push_global'), state.global) +
      (!state.global ? '<p class="hint mb-2" style="color:var(--danger)">' + esc(T('ad_push_off_hint')) + '</p>' : '') +
      '<p class="hint mb-2">' + esc(T('ad_push_logout_note')) + ' ' + esc(T('ad_push_revoke_note')) + '</p>' +
      '<p class="hint">' + esc(T('ad_push_ios_hint')) + '</p>'
    );

    var mine = mySubscription();
    html += card(
      '<h2 style="margin:0 0 8px">' + esc(T('ad_push_my_device')) + '</h2>' +
      '<div class="flex-between" style="gap:10px;flex-wrap:wrap">' +
      '<div>' + (mine ? statusPill(true) + ' <span class="hint">' + esc(mine.device_name) + '</span>' : statusPill(false)) + '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
      '<button type="button" class="btn btn-primary btn-sm" id="push-connect">' + esc(T('ad_push_connect')) + '</button>' +
      '<button type="button" class="btn btn-secondary btn-sm" id="push-test"' + (mine ? '' : ' disabled') + '>' + esc(T('ad_push_test')) + '</button>' +
      '</div></div>' +
      (!configured ? '<p class="hint mt-2" style="color:var(--danger)">' + esc(T('ad_push_not_configured')) + '</p>' : '')
    );

    /* devices — grouped per admin (multiple admins / multiple devices) */
    var devRows = '';
    state.admins.forEach(function (a) {
      var rows = state.subs.filter(function (s) { return s.admin_user_id === a.id; });
      if (!rows.length) return;
      var who = esc(a.display_name || a.email || a.id);
      devRows += '<tr class="push-group-row"><td colspan="5">' + who + '</td></tr>';
      rows.forEach(function (s) {
        var own = s.admin_user_id === state.me;
        devRows +=
          '<tr><td>' + esc(s.device_name || 'Device') + '</td>' +
          '<td>' + esc(s.platform || 'web') + '</td>' +
          '<td>' + statusPill(s.active) + '</td>' +
          '<td>' + esc(s.last_seen_at ? fmtWhen(s.last_seen_at) : T('ad_push_never')) + '</td>' +
          '<td class="push-actions">' +
          (own && mine && s.id === mine.id ? '<button type="button" class="btn btn-secondary btn-sm push-test-row" data-sub="' + esc(s.id) + '">' + esc(T('ad_push_test')) + '</button> ' : '') +
          '<button type="button" class="btn btn-danger btn-sm push-disconnect" data-sub="' + esc(s.id) + '">' + esc(T('ad_push_disconnect')) + '</button>' +
          '</td></tr>';
      });
    });
    html += card(
      '<h2 style="margin:0 0 8px">' + esc(T('ad_push_devices')) + '</h2>' +
      (devRows
        ? '<div class="adm-table-wrap"><table class="adm-table"><thead><tr>' +
          '<th>' + esc(T('ad_push_dev_name')) + '</th><th>' + esc(T('ad_push_platform')) + '</th><th>' + esc(T('ad_push_status')) + '</th><th>' + esc(T('ad_push_last_seen')) + '</th><th></th></tr></thead><tbody>' + devRows + '</tbody></table></div>' +
          '<div class="mt-2"><button type="button" class="btn btn-danger btn-sm" id="push-disconnect-all">' + esc(T('ad_push_disconnect_all')) + '</button></div>'
        : '<p class="hint">' + esc(T('ad_push_none')) + '</p>')
    );

    /* per-admin event preferences — ONE save per admin row (a save
       updates exactly that admin's row; other admins are untouched) */
    var prefsHtml = '';
    state.admins.forEach(function (a) {
      var p = prefsOf(a.id);
      var checks = EVENTS.map(function (k) {
        return chkRow('ev-' + k + '-' + a.id, T(EVENT_LABELS[k]), p.events.filter(function (e) { return e[0] === k; })[0][1]);
      }).join('');
      prefsHtml += '<div class="push-prefs" data-admin="' + esc(a.id) + '">' +
        '<div class="flex-between" style="gap:10px;flex-wrap:wrap"><strong>' + esc(a.display_name || a.email || a.id) + '</strong>' +
        '<button type="button" class="btn btn-primary btn-sm push-save-prefs" data-admin="' + esc(a.id) + '">' + esc(T('ad_push_save_prefs')) + '</button></div>' +
        switchRow('sw-push-admin-' + a.id, T('ad_push_global'), p.push_enabled) +
        checks + '</div>';
    });
    html += card('<h2 style="margin:0 0 8px">' + esc(T('ad_push_prefs')) + '</h2>' + prefsHtml);

    /* failed events — kept for inspection + manual retry */
    var failRows = state.failed.map(function (f) {
      return '<tr><td>' + esc(f.event_type) + '</td><td>' + esc(f.attempts) + '</td><td>' + esc(f.last_error || '') + '</td><td>' + esc(fmtWhen(f.created_at)) + '</td><td><button type="button" class="btn btn-secondary btn-sm push-retry" data-ev="' + esc(f.id) + '">' + esc(T('ad_push_retry')) + '</button></td></tr>';
    }).join('');
    if (state.failed.length) {
      html += card('<h2 style="margin:0 0 8px">' + esc(T('ad_push_failed_h')) + '</h2>' +
        '<div class="adm-table-wrap"><table class="adm-table"><thead><tr><th>#</th><th>' + esc(T('ad_push_status')) + '</th><th></th><th></th><th></th></tr></thead><tbody>' + failRows + '</tbody></table></div>');
    }

    host.innerHTML = html;
    wire();
  }

  /* ---------- events ---------- */
  function on(id, fn) { var el = q(id); if (el) el.addEventListener('click', fn); }

  function wire() {
    var T = i18n().t.bind(i18n());
    /* self-managed toggles for push switches — EXCEPT the global master
       switch, whose save handler manages the class itself (a self-toggle
       plus the handler would cancel out and the switch could never turn
       OFF — caught by the Run 41 browser test). */
    document.querySelectorAll('#push-mount .push-switch').forEach(function (sw) {
      if (sw.id === 'sw-push-global') return;
      sw.addEventListener('click', function () { sw.classList.toggle('on'); });
    });
    on('sw-push-global', function () {
      var el = this, next = !el.classList.contains('on');
      el.classList.toggle('on');
      el.disabled = true;
      window.DB.admin.pushSetGlobal(next).then(function () {
        state.global = next;
        render();
      }).catch(function (err) { el.disabled = false; toast(String((err && err.message) || err), 'error'); });
    });
    on('push-connect', connect);
    on('push-process', function () {
      var b = this; b.disabled = true;
      processQueue(false).then(function () { b.disabled = false; refresh(); });
    });
    on('push-test', function () {
      var mine = mySubscription();
      if (!mine) { toast(T('ad_push_none'), 'error'); return; }
      window.DB.admin.pushQueueTest(mine.id).then(function () {
        toast(T('ad_push_test_sent'), 'ok');
        return processQueue(true);
      }).then(function () { refresh(); }).catch(function (err) { toast(String((err && err.message) || err), 'error'); });
    });
    document.querySelectorAll('#push-mount .push-test-row').forEach(function (b) {
      b.addEventListener('click', function () {
        window.DB.admin.pushQueueTest(b.getAttribute('data-sub')).then(function () {
          toast(T('ad_push_test_sent'), 'ok');
          return processQueue(true);
        }).then(function () { refresh(); }).catch(function (err) { toast(String((err && err.message) || err), 'error'); });
      });
    });
    document.querySelectorAll('#push-mount .push-disconnect').forEach(function (b) {
      b.addEventListener('click', function () {
        window.UI.confirm({ title: T('ad_push_disconnect'), text: T('ad_push_confirm_disconnect'), okLabel: T('ad_push_disconnect'), danger: true })
          .then(function (ok) {
            if (!ok) return;
            var client = window.DB.admin.getClient();
            return client.from('admin_push_subscriptions').update({ active: false }).eq('id', b.getAttribute('data-sub'))
              .then(function (r) { if (r.error) throw r.error; });
          }).then(function () {
            if (state.token) {
              var mine = mySubscription();
              if (!mine) { /* this device was disconnected — drop the local token view */ }
            }
            refresh();
          }).catch(function (err) { toast(String((err && err.message) || err), 'error'); });
      });
    });
    on('push-disconnect-all', function () {
        window.UI.confirm({ title: T('ad_push_disconnect_all'), text: T('ad_push_confirm_disconnect_all'), okLabel: T('ad_push_disconnect_all'), danger: true })
        .then(function (ok) {
          if (!ok) return;
          return window.DB.admin.pushRevokeOwn().then(function () { refresh(); });
        }).catch(function (err) { toast(String((err && err.message) || err), 'error'); });
    });
    document.querySelectorAll('#push-mount .push-save-prefs').forEach(function (b) {
      b.addEventListener('click', function () {
        var adminId = b.getAttribute('data-admin');
        var on = q('sw-push-admin-' + adminId);
        var events = {};
        EVENTS.forEach(function (k) {
          var el = q('ev-' + k + '-' + adminId);
          events[k] = !!(el && el.checked);
        });
        b.disabled = true;
        window.DB.admin.pushSavePrefs(adminId, !!(on && on.classList.contains('on')), events)
          .then(function () { toast(T('ad_push_save_prefs') + ' \u2713', 'ok'); refresh(); })
          .catch(function (err) { b.disabled = false; toast(String((err && err.message) || err), 'error'); });
      });
    });
    document.querySelectorAll('#push-mount .push-retry').forEach(function (b) {
      b.addEventListener('click', function () {
        b.disabled = true;
        window.DB.admin.pushRetryOutbox(b.getAttribute('data-ev'))
          .then(function () { return processQueue(true); })
          .then(function () { refresh(); })
          .catch(function (err) { toast(String((err && err.message) || err), 'error'); });
      });
    });
  }

  /* ---------- lifecycle ---------- */
  window.BBPush = {
    init: function (mountId) {
      if (!q(mountId)) return;
      /* Run 41 hotfix: paint the section IMMEDIATELY (loading state) so
         the section is visible even while data loads — then refresh. */
      render();
      refresh();
      if (!state.timer) {
        state.timer = setInterval(function () {
          if (document.hidden) return;
          if (!state.global || !isConfigured()) return;
          processQueue(true);
        }, POLL_MS);
      }
    },
    render: render,
    refresh: refresh,
    connect: connect,
    processQueue: function () { return processQueue(false); },
    isConfigured: isConfigured
  };
})();
