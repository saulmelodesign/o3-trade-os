(function () {
  'use strict';
  var script = document.currentScript;
  if (!script) return;
  var key = script.getAttribute('data-key'), base = script.src.replace(/\/track\.js.*$/, '');
  if (!key || window.__o3Tracker) return;
  window.__o3Tracker = true;
  var isPublic = script.hasAttribute('data-o3-public');
  var config = null, choice = 'pending', choiceAt = null, ready = false, waiting = [], pending = null, sent = {};
  var visitor, utm = {}, ref = '', trackedPage = false, host, root, panel, settingsButton;
  var YEAR = 365 * 86400000;
  var gpc = navigator.globalPrivacyControl === true;
  function readChoice() {
    try {
      var part = document.cookie.split('; ').find(function (v) { return v.indexOf('o3_consent=') === 0; });
      if (!part) return;
      var c = JSON.parse(decodeURIComponent(part.slice('o3_consent='.length)));
      if ((c.value === 'accepted' || c.value === 'rejected') && Date.now() - c.date < YEAR && c.date <= Date.now()) { choice = c.value; choiceAt = c.date; }
    } catch (_) {}
  }
  readChoice();
  if (gpc) choice = 'rejected';
  function allowed() { return !!config && !gpc && choice !== 'rejected' && (!config.cookie_banner.enabled || config.cookie_banner.type === 'informational' || choice === 'accepted'); }
  function signals(granted) {
    if (typeof window.gtag === 'function') window.gtag('consent', 'update', { analytics_storage: granted ? 'granted' : 'denied', ad_storage: granted ? 'granted' : 'denied', ad_user_data: granted ? 'granted' : 'denied', ad_personalization: granted ? 'granted' : 'denied' });
  }
  function clean() {
    visitor = undefined; utm = {}; ref = '';
    try { localStorage.removeItem('az_vid'); localStorage.removeItem('az_utm'); sessionStorage.removeItem('az_ref'); localStorage.removeItem('azv'); } catch (_) {}
  }
  function pageUrl() { return location.origin + location.pathname; }
  function activateScripts(scope) {
    if (!config || config.cookie_banner.type !== 'consent' || choice !== 'accepted' || gpc) return;
    (scope || document).querySelectorAll('script[type="text/plain"][data-o3-consent="analytics"],script[type="text/plain"][data-o3-consent="marketing"]').forEach(function (old) {
      if (old.hasAttribute('data-o3-activated')) return;
      old.setAttribute('data-o3-activated', 'true');
      var fresh = document.createElement('script');
      Array.from(old.attributes).forEach(function (a) { if (a.name !== 'type' && a.name !== 'data-o3-consent' && a.name !== 'data-o3-activated') fresh.setAttribute(a.name, a.value); });
      fresh.textContent = old.textContent;
      old.parentNode.insertBefore(fresh, old.nextSibling);
    });
  }
  function publishChoice() {
    var grant = !gpc && choice === 'accepted' && config && config.cookie_banner.type === 'consent';
    if (config && (config.cookie_banner.enabled && config.cookie_banner.type === 'consent' || gpc)) signals(grant);
    window.o3Consent = { status: choice, date: choiceAt, analytics: !!grant, marketing: !!grant, canTrack: allowed, open: openBanner, reject: function () { save('rejected'); } };
    window.dispatchEvent(new CustomEvent('o3:consent', { detail: { status: choice, date: choiceAt, analytics: !!grant, marketing: !!grant } }));
    if (allowed()) startTracking(); else clean();
    if (grant) activateScripts();
  }
  function save(value) {
    choice = gpc ? 'rejected' : value; choiceAt = Date.now();
    try { document.cookie = 'o3_consent=' + encodeURIComponent(JSON.stringify({ value: choice, date: choiceAt, analytics: choice === 'accepted', marketing: choice === 'accepted' })) + '; Max-Age=31536000; Path=/; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : ''); } catch (_) {}
    if (panel) panel.hidden = true;
    if (settingsButton) { settingsButton.hidden = false; settingsButton.focus(); }
    publishChoice();
  }
  function startTracking() {
    if (!allowed()) return;
    var qs = new URLSearchParams(location.search);
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id', 'gclid', 'fbclid'].forEach(function (k) { var v = qs.get(k); if (v) utm[k] = v.slice(0, 200); });
    try {
      if (Object.keys(utm).length) localStorage.setItem('az_utm', JSON.stringify(utm)); else utm = JSON.parse(localStorage.getItem('az_utm') || '{}');
      visitor = localStorage.getItem('az_vid');
      if (!visitor) { visitor = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('az_vid', visitor); }
      ref = sessionStorage.getItem('az_ref');
      if (!ref) { try { ref = document.referrer ? new URL(document.referrer).origin + new URL(document.referrer).pathname : ''; } catch (_) { ref = ''; } sessionStorage.setItem('az_ref', ref); }
    } catch (_) {}
    if (!trackedPage && visitor) {
      trackedPage = true;
      fetch(base + '/events/' + key, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, keepalive: true, body: JSON.stringify({ kind: 'visita', visitor: visitor, page: pageUrl(), referrer: ref || '', utm: utm, cookies: choice }) }).catch(function () {});
    }
  }
  function element(tag, text, parent) { var el = document.createElement(tag); if (text) el.textContent = text; if (parent) parent.appendChild(el); return el; }
  function openBanner() { if (panel) { panel.hidden = false; settingsButton.hidden = true; var first = panel.querySelector('button'); if (first) first.focus(); } }
  function banner() {
    if (!config.cookie_banner.enabled || config.cookie_banner.pages === 'public' && !isPublic) return;
    host = element('div', '', document.body); host.setAttribute('data-o3-banner', '');
    root = host.attachShadow({ mode: 'open' });
    var css = element('style', '', root);
    // Visual O3 Trade: grafite #15181d, amarelo #fdca40 no botão principal, DM Sans (cai para Arial no site que não tem a fonte).
    css.textContent = ':host{--o3-dark:#15181d;--o3-light:#fff;--o3-yellow:#fdca40;--o3-line:#e4e5e7;--o3-muted:#6b6f76;--o3-overlay:rgba(21,24,29,.16);position:fixed;z-index:2147483646;bottom:16px;left:16px;max-width:calc(100vw - 32px);font:14px/1.55 "DM Sans",-apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;color:var(--o3-light)}:host([data-right]){left:auto;right:16px}:host([data-bottom]){bottom:0;left:0;right:0;max-width:none}*{box-sizing:border-box}section{width:390px;max-width:100%;background:var(--o3-dark);padding:20px 20px 18px;border-radius:18px;box-shadow:0 12px 32px var(--o3-overlay)}:host([data-bottom]) section{width:100%;border-radius:18px 18px 0 0}:host([data-light]){color:var(--o3-dark)}:host([data-light]) section{background:var(--o3-light);border:1px solid var(--o3-line)}p{margin:0 0 16px;overflow-wrap:anywhere}a{color:inherit;text-decoration:underline;text-underline-offset:2px;font-weight:600}nav{display:flex;gap:8px;flex-wrap:wrap}button{font:inherit;font-weight:600;cursor:pointer;padding:11px 14px;border-radius:12px;border:1px solid rgba(255,255,255,.28);background:transparent;color:inherit;flex:1;transition:background .15s,border-color .15s}button:hover{border-color:currentColor}:host([data-light]) button{border-color:var(--o3-line)}:host([data-light]) button:hover{border-color:var(--o3-dark)}button.accept,:host([data-light]) button.accept{background:var(--o3-yellow);border-color:var(--o3-yellow);color:var(--o3-dark)}button.accept:hover{background:#f5bd22;border-color:#f5bd22}button:disabled{opacity:.5;cursor:not-allowed}button:focus-visible,a:focus-visible{outline:3px solid var(--o3-yellow);outline-offset:3px}[hidden]{display:none!important}.settings,:host([data-light]) .settings{flex:none;background:var(--o3-dark);border-color:var(--o3-dark);color:var(--o3-light);font-size:12px;padding:8px 14px;border-radius:999px;box-shadow:0 6px 18px var(--o3-overlay)}';
    if (config.cookie_banner.position === 'right') host.setAttribute('data-right', '');
    if (config.cookie_banner.position === 'bottom') host.setAttribute('data-bottom', '');
    if (config.cookie_banner.theme === 'light') host.setAttribute('data-light', '');
    panel = element('section', '', root); panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Privacidade e cookies'); panel.setAttribute('aria-modal', 'false');
    var p = element('p', config.cookie_banner.description, panel);
    if (config.cookie_banner.policyUrl) { var a = element('a', ' Saiba mais', p); a.href = config.cookie_banner.policyUrl; a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    var nav = element('nav', '', panel);
    if (config.cookie_banner.type === 'informational') { var understood = element('button', 'Entendi', nav); understood.onclick = function () { save('accepted'); }; }
    else { var reject = element('button', 'Recusar cookies', nav); reject.onclick = function () { save('rejected'); }; var accept = element('button', 'Aceitar cookies', nav); accept.className = 'accept'; accept.disabled = gpc; accept.onclick = function () { save('accepted'); }; }
    if (gpc) element('p', 'O sinal de privacidade do seu navegador impede o rastreamento.', panel);
    settingsButton = element('button', 'Cookies', root); settingsButton.className = 'settings'; settingsButton.onclick = openBanner;
    panel.hidden = choice !== 'pending'; settingsButton.hidden = !panel.hidden;
    if (!panel.hidden) { var first = panel.querySelector('button'); if (first) first.focus(); }
  }
  function wording() { var p = config.data_protection; return (p.legalBasis === 'consent' ? p.consentText : p.interestText).replace(/\{(?:nome da empresa|empresa)\}/g, config.companyName); }
  function inject(form) {
    if (!config || isPublic || !config.data_protection.enabled || form.hasAttribute('data-o3-ignore') || form.hasAttribute('data-o3-protected')) return;
    form.setAttribute('data-o3-protected', '');
    var p = config.data_protection, existing = form.querySelector('[data-o3-consent-field]');
    var box = element('div'); box.setAttribute('data-o3-protection', ''); box.style.cssText = 'font:inherit;font-size:0.85em;line-height:1.5;margin:4px 0;width:100%;box-sizing:border-box;flex:none;height:auto;overflow:visible;text-align:left;';
    if (p.legalBasis === 'consent' && !existing) {
      var label = element('label', '', box); label.style.cssText = 'display:flex;gap:8px;align-items:flex-start;font:inherit;';
      var checkbox = element('input', '', label); checkbox.type = 'checkbox'; checkbox.name = 'o3_marketing_consent'; checkbox.setAttribute('data-o3-consent-field', ''); checkbox.checked = false; checkbox.required = p.required;
      element('span', wording(), label);
    } else if (p.legalBasis === 'legitimate_interest') element('p', wording(), box);
    else if (existing && existing.type === 'checkbox') existing.required = p.required;
    var info = element('p', p.privacyText, box);
    if (config.cookie_banner.policyUrl) { var a = element('a', ' Política de Privacidade', info); a.href = config.cookie_banner.policyUrl; a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    // Insere antes do bloco do botão que é filho direto do formulário: em construtores de site (Framer, Webflow)
    // o botão fica dentro de um wrapper de altura fixa que cortava o texto do aceite.
    var button = form.querySelector('button[type="submit"],input[type="submit"],button:not([type])');
    var anchor = button;
    while (anchor && anchor.parentNode && anchor.parentNode !== form) anchor = anchor.parentNode;
    if (anchor && anchor.parentNode === form) form.insertBefore(box, anchor); else form.appendChild(box);
  }
  function scan(scope) {
    if (scope.tagName === 'FORM') inject(scope);
    if (scope.querySelectorAll) scope.querySelectorAll('form').forEach(inject);
    if (scope.querySelectorAll) activateScripts(scope);
  }
  function evidence(form) {
    var el = form.querySelector('[data-o3-consent-field]'), text = '';
    if (config && config.data_protection.enabled) {
      var label = el && (el.closest('label') || document.querySelector('label[for="' + (el.id || '').replace(/[^\w-]/g, '') + '"]'));
      text = config.data_protection.legalBasis === 'consent' && label ? label.textContent.trim() : wording();
    }
    return { cookies: choice, marketingOptIn: el && el.type === 'checkbox' ? !!el.checked : null, text: text.slice(0, 1500), occurredAt: new Date().toISOString() };
  }
  var IGN = /pass|senha|card|cartao|cvv|cpf|hs_context|o3_marketing_consent/i;
  function snap(f) { var fields = {}; try { new FormData(f).forEach(function (v, k) { if (typeof v !== 'string' || !k || IGN.test(k)) return; v = v.slice(0, 2000); if (!v) return; fields[k] = fields[k] ? (fields[k] + ', ' + v).slice(0, 2000) : v; }); } catch (_) {} return fields; }
  function prep(f) {
    if (!f || f.tagName !== 'FORM' || f.hasAttribute('data-o3-ignore') || isPublic) return null;
    var fields = snap(f); if (!Object.keys(fields).length) return null;
    var privacy = evidence(f), sig = JSON.stringify([fields, privacy.cookies, privacy.marketingOptIn]);
    if (pending && pending.sig === sig) return pending;
    pending = { sig: sig, form: f.getAttribute('data-o3-form') || f.getAttribute('name') || f.id || document.title, fields: fields, f: f, privacy: privacy, id: (visitor || 'x') + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) }; return pending;
  }
  function send(p) {
    if (!p || sent[p.id]) return;
    if (!ready) { waiting.push(p); return; }
    // Required consent is checked again even for JS-success callbacks.
    if (config && config.data_protection.enabled && config.data_protection.legalBasis === 'consent' && config.data_protection.required && !p.privacy.marketingOptIn) return;
    sent[p.id] = 1;
    var nav = allowed() ? { referrer: ref || '', visitor: visitor, utm: utm } : {};
    var body = JSON.stringify(Object.assign({ form: p.form.slice(0, 120), page: pageUrl(), submissionId: p.id, fields: p.fields, privacy: p.privacy }, nav));
    var url = base + '/forms/' + key;
    try { if (navigator.sendBeacon && navigator.sendBeacon(url, new Blob([body], { type: 'text/plain' }))) return; } catch (_) {}
    fetch(url, { method: 'POST', body: body, keepalive: true, headers: { 'Content-Type': 'text/plain' } }).catch(function () {});
  }
  document.addEventListener('submit', function (ev) {
    var form = ev.target;
    if (!form || form.tagName !== 'FORM' || form.hasAttribute('data-o3-ignore')) return;
    if (config && config.data_protection.enabled && config.data_protection.required && config.data_protection.legalBasis === 'consent' && !evidence(form).marketingOptIn) { ev.preventDefault(); ev.stopImmediatePropagation(); form.reportValidity(); return; }
    send(prep(form));
  }, true);
  document.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest && ev.target.closest('button,input[type=submit],[role=button]'); if (!b) return;
    var f = b.form || b.closest('form'); if (!f) return;
    var t = (b.getAttribute('type') || '').toLowerCase();
    if (t && t !== 'submit' && b.tagName !== 'BUTTON') return;
    if (t === 'button' && !/enviar|send|submit|quero|falar|cadastr|solicit|continuar/i.test(b.innerText || b.value || '')) return;
    var p = prep(f); if (!p || !Object.keys(p.fields).some(function (k) { return /@/.test(p.fields[k]) || /^[+0-9 ().-]{10,}$/.test(p.fields[k]); })) return;
    setTimeout(function () { if (!sent[p.id] && f.checkValidity() && !f.querySelector('[aria-invalid=true],.error:not(:empty)')) send(p); }, 2500);
  }, true);
  var controller = new AbortController(), timeout = setTimeout(function () { controller.abort(); }, 6000);
  fetch(base + '/config/' + encodeURIComponent(key), { signal: controller.signal }).then(function (r) { if (!r.ok) throw new Error('config'); return r.json(); }).then(function (c) {
    if (!c || !c.cookie_banner || !c.data_protection) throw new Error('config');
    config = c; if (!config.cookie_banner.enabled && choice === 'pending') choice = 'disabled';
  }).catch(function () { config = null; }).finally(function () {
    clearTimeout(timeout); ready = true; publishChoice();
    function mount() { if (config) { banner(); scan(document); new MutationObserver(function (mutations) { mutations.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1) scan(n); }); }); }).observe(document.body, { childList: true, subtree: true }); } waiting.forEach(function (p) { p.privacy = evidence(p.f); send(p); }); waiting = []; }
    if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount, { once: true });
  });
  window.addEventListener('focus', function () { var old = choice; choice = config && !config.cookie_banner.enabled ? 'disabled' : 'pending'; readChoice(); if (gpc) choice = 'rejected'; if (old !== choice) publishChoice(); });
})();
