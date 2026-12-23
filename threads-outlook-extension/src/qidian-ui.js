// Qidian (起點中文網) mailbox UI.
// Reuses the Outlook / Gmail shell classes from outlook.css / theme-gmail.css so
// both themes keep working; Qidian-specific bits (novel text, cover, notes) live
// in qidian.css under #to-outlook-root.to-qd-root.
// Data comes from window.TO_QIDIAN_PARSER (scraped by qidian-content.js).
(() => {
  'use strict';

  const I18N = window.TO_I18N;
  const t = (key, vars) => I18N.t(key, vars);

  const LIST_PAGE = 200; // chapters rendered per "load more" page (a book can have ~3000)
  const STORE_CAP = 4000;

  // Column widths (folder pane / chapter list) are user-resizable; px limits.
  const COL_KEY = 'to-qd-cols';
  const FOLDER_MIN = 150;
  const FOLDER_MAX = 420;
  const LIST_MIN = 250;
  const LIST_MAX = 720;
  const SPLITTER_W = 6; // must match .to-qd-splitter width in qidian.css

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Replace innerHTML only when the markup actually changed (same contract as outlook-ui.js).
  function setHtml(el, html) {
    if (!el || el.__toHtml === html) return false;
    el.__toHtml = html;
    el.innerHTML = html;
    return true;
  }

  // Minimal keyed reconciler. blocks: [{ key, html }], each html = one root element.
  function patchKeyedChildren(container, blocks) {
    container.__toHtml = null;
    const existing = new Map();
    for (const el of Array.from(container.children)) {
      const k = el.dataset?.toKey;
      if (k && !existing.has(k)) existing.set(k, el);
      else el.remove();
    }

    const build = (key, html) => {
      const tpl = document.createElement('template');
      tpl.innerHTML = html.trim();
      const el = tpl.content.firstElementChild;
      if (el) {
        el.dataset.toKey = key;
        el.__toHtml = html;
      }
      return el;
    };

    let cursor = container.firstElementChild;
    for (const { key, html } of blocks) {
      let el = existing.get(key);
      if (el) {
        existing.delete(key);
        if (el.__toHtml !== html) {
          const fresh = build(key, html);
          if (!fresh) continue;
          el.replaceWith(fresh);
          if (cursor === el) cursor = fresh;
          el = fresh;
        }
      } else {
        el = build(key, html);
        if (!el) continue;
      }
      if (el === cursor) {
        cursor = cursor.nextElementSibling;
      } else {
        container.insertBefore(el, cursor);
      }
    }
    for (const el of existing.values()) el.remove();
  }

  function readStore(key) {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function writeStore(key, values) {
    try {
      localStorage.setItem(key, JSON.stringify(values.slice(-STORE_CAP)));
    } catch (_) {}
  }

  // ---- Icons (Outlook dark theme, same visual language as outlook-ui.js) ----
  const ICONS = {
    hamburger: `<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M2 3.5h12v1.2H2V3.5zm0 4h12v1.2H2V7.5zm0 4h12v1.2H2v-1.2z"/></svg>`,
    search: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="7" cy="7" r="4.8"/><path d="M10.8 10.8L14 14"/></svg>`,
    caretDown: `<svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2.5 4.2L6 7.8l3.5-3.6"/></svg>`,
    caretRight: `<svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4.2 2.5L7.8 6l-3.6 3.5"/></svg>`,
    refresh: `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M13 8a5 5 0 1 1-1.4-3.5M13 2.8v2.7h-2.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    close: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 4l8 8M12 4l-8 8" stroke-linecap="round"/></svg>`,
    external: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M9.5 2.5h4v4M13.5 2.5L7 9M6.5 3.5H3.5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-3" stroke-linecap="round"/></svg>`,
    info: `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35"><circle cx="8" cy="8" r="6.2"/><path d="M8 7.2v3.6M8 5v.4" stroke-linecap="round"/></svg>`,
    reply: `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="#a68bf5" stroke-width="1.4"><path d="M6.5 4L2.5 7.5 6.5 11M3 7.5h6.5a4 4 0 0 1 4 4v1"/></svg>`,
    forward: `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="#4da3ff" stroke-width="1.4"><path d="M9.5 4l4 3.5-4 3.5M13 7.5H6.5a4 4 0 0 0-4 4v1"/></svg>`,
    flag: `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="#e56b6f" stroke-width="1.35"><path d="M3.5 2.5v11M3.5 3h8.5l-1.8 2.8 1.8 2.8H3.5"/></svg>`,
    flagFilled: `<svg width="14" height="14" viewBox="0 0 16 16" fill="#e56b6f"><path d="M3.5 2.5v11M3.5 3h8.5l-1.8 2.8 1.8 2.8H3.5"/></svg>`,
    star: `<svg width="14" height="14" viewBox="0 0 16 16" fill="#c8c8c8"><path d="M8 1.6l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.4l-3.8 2 .7-4.3-3.1-3 4.3-.6L8 1.6z"/></svg>`,
    inbox: `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="2" y="3" width="12" height="10" rx="1.5"/><path d="M2 9h3.4l1.2 1.8h2.8L10.6 9H14"/></svg>`,
    folder: `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M2 4.2A1.2 1.2 0 0 1 3.2 3h3.2l1.4 1.5h5A1.2 1.2 0 0 1 14 5.7v6.6a1.2 1.2 0 0 1-1.2 1.2H3.2A1.2 1.2 0 0 1 2 12.3V4.2z"/></svg>`,
    bookRail: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M10 5.2C8.4 4 6.2 3.6 3.5 3.8v11c2.7-.2 4.9.2 6.5 1.4 1.6-1.2 3.8-1.6 6.5-1.4v-11c-2.7-.2-4.9.2-6.5 1.4z"/><path d="M10 5.2v11"/></svg>`,
    composer: `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M11.8 2.2l2 2-7.4 7.4-2.6.6.6-2.6 7.4-7.4z"/><path d="M2.5 13.5h11" stroke-linecap="round"/></svg>`,
    markRead: `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="2" y="3.5" width="12" height="9" rx="1.2"/><path d="M2.5 4.2l5.5 4 5.5-4"/></svg>`,
    list: `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M5.5 4h8M5.5 8h8M5.5 12h8" stroke-linecap="round"/><circle cx="2.6" cy="4" r=".9" fill="currentColor"/><circle cx="2.6" cy="8" r=".9" fill="currentColor"/><circle cx="2.6" cy="12" r=".9" fill="currentColor"/></svg>`,
    copilot: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><defs><linearGradient id="qd-cp1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#33c5ff"/><stop offset="50%" stop-color="#6b69ff"/><stop offset="100%" stop-color="#f25092"/></linearGradient><linearGradient id="qd-cp2" x1="0" y1="1" x2="1" y2="0"><stop offset="0%" stop-color="#22c55e"/><stop offset="50%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#facc15"/></linearGradient></defs><path d="M6.5 8.2C7.4 5.6 9.5 4.5 12 4.5s4.6 1.1 5.5 3.7l1.8 5.2c.6 1.7-.4 3.6-2.1 4.1l-3.1.9c-1.4.4-2.8.4-4.2 0l-3.1-.9c-1.7-.5-2.7-2.4-2.1-4.1l1.8-5.2z" fill="url(#qd-cp1)"/><path d="M8.5 10.5c0-1.9 1.6-3.5 3.5-3.5s3.5 1.6 3.5 3.5v2.2c0 1.4-1.1 2.5-2.5 2.5h-2c-1.4 0-2.5-1.1-2.5-2.5v-2.2z" fill="#182032"/><rect x="9.6" y="10.2" width="1.5" height="3.2" rx="0.75" fill="url(#qd-cp2)"/><rect x="12.9" y="10.2" width="1.5" height="3.2" rx="0.75" fill="url(#qd-cp2)"/></svg>`,
    appsRail: `<svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor"><rect x="2" y="2" width="3.5" height="3.5" rx="0.8"/><rect x="7.2" y="2" width="3.5" height="3.5" rx="0.8"/><rect x="12.5" y="2" width="3.5" height="3.5" rx="0.8"/><rect x="2" y="7.2" width="3.5" height="3.5" rx="0.8"/><rect x="7.2" y="7.2" width="3.5" height="3.5" rx="0.8"/><rect x="12.5" y="7.2" width="3.5" height="3.5" rx="0.8"/><rect x="2" y="12.5" width="3.5" height="3.5" rx="0.8"/><rect x="7.2" y="12.5" width="3.5" height="3.5" rx="0.8"/><rect x="12.5" y="12.5" width="3.5" height="3.5" rx="0.8"/></svg>`,
    starRail: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M12 3.2l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17.2l-5.4 2.9 1-6.1L7.2 9.7l6.1-.9z"/></svg>`,
    listRail: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M7 4.5h10M7 10h10M7 15.5h10" stroke-linecap="round"/><circle cx="3.4" cy="4.5" r="1" fill="currentColor"/><circle cx="3.4" cy="10" r="1" fill="currentColor"/><circle cx="3.4" cy="15.5" r="1" fill="currentColor"/></svg>`,
    peopleRail: `<svg width="20" height="20" viewBox="0 0 20 20" fill="#4da3ff"><circle cx="8" cy="7" r="2.7"/><path d="M3.2 15.2c0-2.4 2.1-4 4.8-4s4.8 1.6 4.8 4v.8H3.2v-.8z"/><circle cx="14.2" cy="8.2" r="2" opacity="0.75"/><path d="M13.6 11.4c1.9.2 3.4 1.4 3.4 3.4v1.2h-3.1v-1.2c0-1.3-.4-2.5-1.2-3.4h.9z" opacity="0.75"/></svg>`,
    sent: `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M2.2 3l11.6 5-11.6 5 2.2-5-2.2-5zM4.4 8h4.5"/></svg>`,
    draft: `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M11.2 2.6l2.2 2.2-6.8 6.8-2.8.6.6-2.8 6.8-6.8z"/><path d="M2.5 13.5h11"/></svg>`,
    trash: `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M2.8 4.2h10.4M6 4.2V2.8h4v1.4M4.3 4.2l.6 9h6.2l.6-9M6.8 6.8v4.2M9.2 6.8v4.2"/></svg>`,
    sun: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><circle cx="8" cy="8" r="3"/><path d="M8 1.2v1.6M8 13.2v1.6M1.2 8h1.6M13.2 8h1.6M3.2 3.2l1.1 1.1M11.7 11.7l1.1 1.1M12.8 3.2l-1.1 1.1M4.3 11.7l-1.1 1.1"/></svg>`,
    moon: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M13.2 9.6A5.8 5.8 0 0 1 6.4 2.8a5.8 5.8 0 1 0 6.8 6.8z"/></svg>`
  };

  // ---- Gmail theme icons (Material-style, same as outlook-ui.js) ----
  const GM = {
    logo: `<svg width="34" height="26" viewBox="0 0 34 26"><path d="M2 6v16a2 2 0 0 0 2 2h5V11z" fill="#4285f4"/><path d="M25 24h5a2 2 0 0 0 2-2V6l-7 5z" fill="#34a853"/><path d="M25 4v7l7-5V5a3.2 3.2 0 0 0-5.1-2.6z" fill="#fbbc04"/><path d="M9 11V4l8 6 8-6v7l-8 6z" fill="#ea4335"/><path d="M2 5v1l7 5V4L7.1 2.4A3.2 3.2 0 0 0 2 5z" fill="#c5221f"/></svg>`,
    help: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.8"/><circle cx="12" cy="17.2" r=".6" fill="currentColor"/></svg>`,
    gear: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>`,
    sparkle: `<svg width="22" height="22" viewBox="0 0 24 24"><defs><linearGradient id="qd-gm-spk" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4285f4"/><stop offset=".6" stop-color="#9b72cb"/><stop offset="1" stop-color="#d96570"/></linearGradient></defs><path d="M12 2c.6 5.2 4.8 9.4 10 10-5.2.6-9.4 4.8-10 10-.6-5.2-4.8-9.4-10-10 5.2-.6 9.4-4.8 10-10z" fill="url(#qd-gm-spk)"/></svg>`,
    apps: `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="5" r="2"/><circle cx="12" cy="5" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="12" cy="19" r="2"/><circle cx="19" cy="19" r="2"/></svg>`,
    checkbox: `<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="2" width="14" height="14" rx="2"/></svg>`,
    star: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>`,
    starOn: `<svg width="18" height="18" viewBox="0 0 24 24" fill="#f4b400" stroke="#f4b400" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>`,
    important: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 6h11l5 6-5 6H4l4-6z"/></svg>`,
    refresh: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 12a8 8 0 1 1-2.3-5.7L20 8.6"/><path d="M20 3v5.6h-5.6"/></svg>`,
    sun: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.2 5.2l1.7 1.7M17.1 17.1l1.7 1.7M18.8 5.2l-1.7 1.7M6.9 17.1l-1.7 1.7"/></svg>`,
    moon: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>`,
    inbox: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 14h5l1.5 2.5h5L16 14h5"/></svg>`,
    tag: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/></svg>`,
    people: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="8" r="3.2"/><path d="M3 19c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><circle cx="17" cy="9" r="2.4"/><path d="M16.5 13.6c2.6.2 4.5 2 4.5 4.9"/></svg>`,
    pencil: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>`,
    plus: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 5v14M5 12h14"/></svg>`,
    clock: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
    send: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 4l17 8-17 8 3-8z"/><path d="M7 12h14"/></svg>`,
    draft: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5"/></svg>`,
    trash: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>`,
    labelDot: (color) => `<svg width="20" height="20" viewBox="0 0 24 24"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h11.2l5.3 7-5.3 7H4.5A1.5 1.5 0 0 1 3 17.5z" fill="${color}"/></svg>`,
    railCalendar: `<svg width="20" height="20" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="17" rx="2.5" fill="#1a73e8"/><rect x="5" y="8.5" width="14" height="10.5" rx="1" fill="#fff"/><text x="12" y="17.3" font-size="8" font-family="Arial" font-weight="700" text-anchor="middle" fill="#1a73e8">31</text></svg>`,
    railKeep: `<svg width="20" height="20" viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6z" fill="#fbbc04"/><path d="M15 3v4h4z" fill="#f29900"/><circle cx="12.5" cy="12" r="2.6" fill="#fff"/><rect x="11.4" y="14.6" width="2.2" height="2.2" fill="#fff"/></svg>`,
    railTasks: `<svg width="20" height="20" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="#1a73e8"/><path d="M8 12.2l2.6 2.6L16 9.4" fill="none" stroke="#fff" stroke-width="2.2"/></svg>`,
    railContacts: `<svg width="20" height="20" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" fill="#1a73e8"/><path d="M4 20c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5z" fill="#4285f4"/></svg>`
  };

  const VOLUME_COLORS = ['#f28b82', '#fdcfe8', '#aecbfa', '#a8dab5', '#f6aea9', '#c8b8f5', '#fdd663', '#81c995'];
  const AVATAR_COLORS = ['#8a4b2a', '#1b4d7a', '#2c5b8c', '#5b3a8a', '#7a3b52', '#2f5d50'];

  class QidianUI {
    constructor(settings) {
      this.settings = { ...settings };

      this.pageKind = null; // 'book' | 'chapter'
      this.bookId = '';
      this.book = null; // cached / scraped book + catalog
      this.chapter = null; // current chapter page data
      this.chapters = []; // flattened chapter rows with volumeIndex
      this.dataSig = '';

      this.readIds = new Set();
      this.flaggedIds = new Set();

      this.activeFolder = 'inbox'; // 'inbox' | 'flagged' | 'v0' | 'v1' ...
      this.selectedChapterId = null;
      this.searchQuery = '';
      this.folderCollapsed = false;
      this.listLimit = LIST_PAGE;
      this.bossMode = false;
      this.bossSelectedId = null;
      this.helpOpen = false;
      this.dropdown = null;

      // { outlook: { folder?, list? }, gmail: { folder?, list? } } — absent = CSS default.
      this.colPrefs = this.loadColPrefs();

      this._lastReadingFp = '';
      this._renderedReadingKey = '';
      this._boundKeydown = this.handleKeydown.bind(this);
      this._boundDocClick = this.handleDocClick.bind(this);
      this._boundResize = () => this.applyColumnWidths();
    }

    // Qidian always keeps the Outlook shell. The white look is the Outlook
    // light palette (qidianTheme === 'light'), not the Gmail theme.
    isGmail() {
      return false;
    }

    isLight() {
      return this.settings.qidianTheme !== 'dark';
    }

    mount() {
      if (this.root && document.contains(this.root)) return;
      const root = document.createElement('div');
      root.id = 'to-outlook-root';
      root.classList.add('to-qd-root');
      root.innerHTML = this.buildSkeletonHtml();
      document.body.appendChild(root);
      this.root = root;
      this.bindStaticEvents();
      document.addEventListener('keydown', this._boundKeydown, true);
      document.addEventListener('click', this._boundDocClick, true);
      window.addEventListener('resize', this._boundResize);
      this.renderAll();
    }

    unmount() {
      document.removeEventListener('keydown', this._boundKeydown, true);
      document.removeEventListener('click', this._boundDocClick, true);
      window.removeEventListener('resize', this._boundResize);
      if (this.root) {
        this.root.remove();
        this.root = null;
      }
    }

    updateSettings(nextSettings) {
      const prevLook = this.colTheme();
      const prevLang = this.settings.language;
      this.settings = { ...this.settings, ...nextSettings };
      if (!this.root) return;
      // Static skeleton strings (search placeholder, menu labels…) follow theme/language.
      if (this.colTheme() !== prevLook || this.settings.language !== prevLang) {
        this.root.innerHTML = this.buildSkeletonHtml();
        this.bindStaticEvents();
        this._lastReadingFp = '';
        this.renderAll();
      } else {
        this.renderAll();
      }
    }

    buildSkeletonHtml() {
      const account = I18N.setting('accountEmail', this.settings.accountEmail);
      const avatarLetter = escapeHtml((account.trim()[0] || 'W').toUpperCase());
      return `
        <header class="to-menubar">
          <div class="to-menubar-left">
            <button class="to-hamburger-btn" data-action="toggle-folders" title="${t('展開/摺疊資料夾窗格')}">${ICONS.hamburger}</button>
            <div class="to-gm-brand to-gm-only">${GM.logo}<span>Gmail</span></div>
            <button class="to-menu-tab to-ol-only" data-action="menu-file" data-has-dropdown="1">${t('檔案')}</button>
            <button class="to-menu-tab active to-ol-only" data-action="menu-home">${t('首頁')}</button>
            <button class="to-menu-tab to-ol-only" data-action="menu-view" data-has-dropdown="1">${t('檢視')}</button>
            <button class="to-menu-tab to-ol-only" data-action="menu-help">${t('說明')}</button>
          </div>
          <div class="to-menubar-center">
            <div class="to-search-wrap">
              ${ICONS.search}
              <input class="to-search-input" type="text" placeholder="${t('搜尋郵件、寄件者或主題...')}" />
              <button class="to-search-clear" data-action="clear-search" title="${t('清除搜尋')}">✕</button>
            </div>
          </div>
          <div class="to-menubar-right">
            <button class="to-qd-theme-toggle to-ol-only" data-action="toggle-theme" title="${t('切換深色／淺色 (T)')}">
              ${this.isLight() ? ICONS.moon : ICONS.sun}<span>${this.isLight() ? t('深色模式') : t('淺色模式')}</span>
            </button>
            <span class="to-subtle-status to-ol-only" id="to-status-badge">${t('已連線')}</span>
            <div class="to-gm-topicons to-gm-only">
              <button class="to-gm-iconbtn" data-action="toggle-theme" title="${t('切換深色／淺色 (T)')}">${this.isLight() ? GM.moon : GM.sun}</button>
              <button class="to-gm-iconbtn" data-action="menu-help" title="${t('支援')}">${GM.help}</button>
              <button class="to-gm-iconbtn" data-action="menu-view" data-has-dropdown="1" title="${t('設定')}">${GM.gear}</button>
              <button class="to-gm-iconbtn" data-action="boss-toggle" title="${t('詢問 Gemini (Esc)')}">${GM.sparkle}</button>
              <button class="to-gm-iconbtn" data-action="menu-file" data-has-dropdown="1" title="${t('Google 應用程式')}">${GM.apps}</button>
              <button class="to-gm-avatar" id="to-gm-avatar" data-action="boss-toggle" title="${t('Google 帳戶')}">${avatarLetter}</button>
            </div>
          </div>
        </header>

        <div class="to-shell">
          <nav class="to-app-rail" id="to-app-rail"></nav>
          <div class="to-main-area">
            <div class="to-ribbon-row" id="to-ribbon-row"></div>
            <div class="to-panes">
              <div class="to-left-dock">
                <aside class="to-folder-pane" id="to-folder-pane"></aside>
                <div class="to-qd-splitter to-qd-folder-splitter" data-splitter="folder" role="separator" aria-orientation="vertical" tabindex="0" aria-label="${t('調整資料夾窗格寬度')}" title="${t('拖曳調整寬度，按兩下重設')}"></div>
                <section class="to-list-pane" id="to-list-pane">
                  <div class="to-list-header" id="to-list-header"></div>
                  <div class="to-list-scroll" id="to-list-scroll"></div>
                </section>
              </div>
              <div class="to-qd-splitter to-qd-list-splitter" data-splitter="list" role="separator" aria-orientation="vertical" tabindex="0" aria-label="${t('調整郵件清單寬度')}" title="${t('拖曳調整寬度，按兩下重設')}"></div>
              <main class="to-reading-pane empty-wallpaper" id="to-reading-pane"></main>
            </div>
          </div>
        </div>

        <div id="to-modal-slot"></div>
        <div id="to-dropdown-slot"></div>
        <div class="to-toast" id="to-toast"></div>
      `;
    }

    bindStaticEvents() {
      const searchInput = this.root.querySelector('.to-search-input');
      const clearBtn = this.root.querySelector('.to-search-clear');
      if (searchInput) {
        searchInput.value = this.searchQuery;
        searchInput.addEventListener('input', (e) => {
          this.searchQuery = e.target.value.trim();
          this.listLimit = LIST_PAGE;
          if (clearBtn) clearBtn.style.display = this.searchQuery ? 'inline-block' : 'none';
          this.renderMailList();
        });
      }
      if (clearBtn) clearBtn.style.display = this.searchQuery ? 'inline-block' : 'none';

      // Delegate inside the root (survives skeleton rebuilds).
      if (this._rootClickHandler) this.root.removeEventListener('click', this._rootClickHandler);
      this._rootClickHandler = (e) => {
        const target = e.target.closest('[data-action]');
        if (!target || !this.root) return;
        // In-page anchors inside our UI are handled above; stop Qidian's own listeners.
        this.handleAction(target.dataset.action, target, e);
      };
      this.root.addEventListener('click', this._rootClickHandler);

      // Column splitters (folder | list and list | reading pane).
      const splitters = Array.from(this.root.querySelectorAll('.to-qd-splitter'));
      for (const el of splitters) {
        el.addEventListener('pointerdown', (e) => this.startSplitterDrag(e, el));
        el.addEventListener('dblclick', () => this.resetColumn(el.dataset.splitter));
        el.addEventListener('keydown', (e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            e.stopPropagation();
            this.nudgeColumn(el.dataset.splitter, e.key === 'ArrowLeft' ? -20 : 20);
          } else if (e.key === 'Home' || e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            this.resetColumn(el.dataset.splitter);
          }
        });
      }
    }

    // ===== Column resizing (folder pane / mail list) =====
    loadColPrefs() {
      try {
        const parsed = JSON.parse(localStorage.getItem(COL_KEY) || '{}');
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
      } catch (_) {
        return {};
      }
    }

    saveColPrefs() {
      try {
        localStorage.setItem(COL_KEY, JSON.stringify(this.colPrefs));
      } catch (_) {}
    }

    colTheme() {
      return this.isLight() ? 'outlook-light' : 'outlook';
    }

    minReadingWidth(panesW) {
      return Math.max(300, Math.min(520, Math.round(panesW * 0.34)));
    }

    applyColumnWidths() {
      if (!this.root) return;
      const theme = this.colTheme();
      const saved = this.colPrefs[theme] || {};
      const style = this.root.style;
      const setVar = (name, value) => {
        if (value == null) style.removeProperty(name);
        else style.setProperty(name, `${Math.round(value)}px`);
      };
      // No saved value => drop the inline variable so the stylesheet default applies.
      setVar('--to-qd-list-w', saved.list ?? null);
      setVar('--to-qd-folder-w', saved.folder ?? null);

      // Narrow window: shrink inline overrides so the reading pane stays usable.
      const panes = this.root.querySelector('.to-panes');
      const dock = this.root.querySelector('.to-left-dock');
      if (!panes || !dock) return;
      const panesW = panes.clientWidth;
      if (!panesW) return;
      const minReading = this.minReadingWidth(panesW);
      const readingW = () => panesW - dock.offsetWidth - SPLITTER_W;
      if (readingW() >= minReading) return;
      if (saved.list != null) {
        const cur = parseFloat(style.getPropertyValue('--to-qd-list-w')) || saved.list;
        setVar('--to-qd-list-w', Math.max(LIST_MIN, cur - (minReading - readingW())));
      }
      if (readingW() < minReading && saved.folder != null) {
        const cur = parseFloat(style.getPropertyValue('--to-qd-folder-w')) || saved.folder;
        setVar('--to-qd-folder-w', Math.max(FOLDER_MIN, cur - (minReading - readingW())));
      }
    }

    startSplitterDrag(e) {
      if (e.button != null && e.button !== 0) return;
      const el = e.currentTarget;
      const kind = el?.dataset?.splitter;
      const root = this.root;
      if (!root || (kind !== 'folder' && kind !== 'list')) return;
      const panes = root.querySelector('.to-panes');
      const dock = root.querySelector('.to-left-dock');
      const folderPane = root.querySelector('#to-folder-pane');
      const listPane = root.querySelector('#to-list-pane');
      if (!panes || !dock || !folderPane || !listPane) return;
      e.preventDefault();

      const theme = this.colTheme();
      const startX = e.clientX;
      const startFolder = folderPane.offsetWidth;
      const startList = listPane.offsetWidth;
      const panesW = panes.clientWidth;
      const minReading = this.minReadingWidth(panesW);
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      root.classList.add('to-qd-resizing');
      el.classList.add('active');

      const onMove = (ev) => {
        const dx = ev.clientX - startX;
        if (kind === 'folder') {
          const dockOther = dock.offsetWidth - folderPane.offsetWidth;
          const maxFolder = Math.max(FOLDER_MIN, Math.min(FOLDER_MAX, panesW - dockOther - SPLITTER_W - minReading));
          const w = Math.min(maxFolder, Math.max(FOLDER_MIN, startFolder + dx));
          root.style.setProperty('--to-qd-folder-w', `${Math.round(w)}px`);
        } else {
          const dockOther = dock.offsetWidth - listPane.offsetWidth;
          const maxList = Math.max(LIST_MIN, Math.min(LIST_MAX, panesW - dockOther - SPLITTER_W - minReading));
          const w = Math.min(maxList, Math.max(LIST_MIN, startList + dx));
          root.style.setProperty('--to-qd-list-w', `${Math.round(w)}px`);
        }
      };
      const onEnd = () => {
        el.removeEventListener('pointermove', onMove);
        el.removeEventListener('pointerup', onEnd);
        el.removeEventListener('pointercancel', onEnd);
        el.removeEventListener('lostpointercapture', onEnd);
        try { el.releasePointerCapture(e.pointerId); } catch (_) {}
        root.classList.remove('to-qd-resizing');
        el.classList.remove('active');
        const prefs = this.colPrefs[theme] || (this.colPrefs[theme] = {});
        if (kind === 'folder') prefs.folder = Math.round(folderPane.offsetWidth);
        else prefs.list = Math.round(listPane.offsetWidth);
        this.saveColPrefs();
        this.applyColumnWidths();
      };
      el.addEventListener('pointermove', onMove);
      el.addEventListener('pointerup', onEnd);
      el.addEventListener('pointercancel', onEnd);
      el.addEventListener('lostpointercapture', onEnd);
    }

    nudgeColumn(kind, delta) {
      const root = this.root;
      if (!root || (kind !== 'folder' && kind !== 'list')) return;
      const panes = root.querySelector('.to-panes');
      const dock = root.querySelector('.to-left-dock');
      const folderPane = root.querySelector('#to-folder-pane');
      const listPane = root.querySelector('#to-list-pane');
      if (!panes || !dock || !folderPane || !listPane) return;
      const theme = this.colTheme();
      const panesW = panes.clientWidth;
      const minReading = this.minReadingWidth(panesW);
      const prefs = this.colPrefs[theme] || (this.colPrefs[theme] = {});
      if (kind === 'folder') {
        const start = folderPane.offsetWidth;
        const dockOther = dock.offsetWidth - start;
        const maxFolder = Math.max(FOLDER_MIN, Math.min(FOLDER_MAX, panesW - dockOther - SPLITTER_W - minReading));
        prefs.folder = Math.min(maxFolder, Math.max(FOLDER_MIN, start + delta));
      } else {
        const start = listPane.offsetWidth;
        const dockOther = dock.offsetWidth - start;
        const maxList = Math.max(LIST_MIN, Math.min(LIST_MAX, panesW - dockOther - SPLITTER_W - minReading));
        prefs.list = Math.min(maxList, Math.max(LIST_MIN, start + delta));
      }
      this.saveColPrefs();
      this.applyColumnWidths();
    }

    resetColumn(kind) {
      if (kind !== 'folder' && kind !== 'list') return;
      const theme = this.colTheme();
      const prefs = this.colPrefs[theme];
      if (!prefs || prefs[kind] == null) return;
      delete prefs[kind];
      this.saveColPrefs();
      this.applyColumnWidths();
      this.showToast(t('已重設寬度'));
    }

    handleDocClick(e) {
      if (this.dropdown && !e.target.closest('#to-dropdown-slot') && !e.target.closest('[data-has-dropdown]')) {
        this.dropdown = null;
        this.renderDropdown();
      }
    }

    handleKeydown(e) {
      if (!this.root) return;
      const activeEl = document.activeElement;
      const inInput = ['INPUT', 'TEXTAREA'].includes(activeEl?.tagName) ||
        Boolean(activeEl?.isContentEditable && this.root.contains(activeEl));

      if (e.key === 'Escape') {
        if (document.fullscreenElement) return;
        e.preventDefault();
        e.stopPropagation();
        if (this.helpOpen) {
          this.helpOpen = false;
          this.renderModal();
          return;
        }
        if (this.dropdown) {
          this.dropdown = null;
          this.renderDropdown();
          return;
        }
        this.toggleBossMode();
        return;
      }

      if (inInput) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === '/') {
        e.preventDefault();
        this.root.querySelector('.to-search-input')?.focus();
        return;
      }
      if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        this.toggleTheme();
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'j') {
        e.preventDefault();
        this.stepSelection(1);
      } else if (e.key === 'ArrowUp' || e.key === 'k') {
        e.preventDefault();
        this.stepSelection(-1);
      } else if ((e.key === 'Enter' || e.key === 'o') && !this.bossMode) {
        this.openSelected();
      }
    }

    // ===== Data =====
    ingestScraped(scraped) {
      if (!scraped) return;
      if (scraped.kind === 'book') {
        this.pageKind = 'book';
        this.bookId = String(scraped.bookId || '');
        this.book = {
          bookId: this.bookId,
          url: scraped.url || location.href,
          catalogUrl: scraped.catalogUrl || location.href,
          title: scraped.title || '',
          author: scraped.author || '',
          authorUrl: scraped.authorUrl || '',
          cover: scraped.cover || '',
          attributes: scraped.attributes || [],
          tags: scraped.tags || [],
          introLines: scraped.introLines || [],
          counts: scraped.counts || [],
          updateTime: scraped.updateTime || '',
          latestChapter: scraped.latestChapter || null,
          readUrl: scraped.readUrl || '',
          readLabel: scraped.readLabel || '',
          firstChapterUrl: scraped.firstChapterUrl || '',
          totalChapters: scraped.totalChapters || 0,
          volumes: scraped.volumes || [],
          chapters: scraped.chapters || []
        };
        this.chapter = null;
        this.cacheBook();
      } else if (scraped.kind === 'chapter') {
        this.pageKind = 'chapter';
        this.chapter = scraped;
        this.bookId = String(scraped.bookId || '');
        // The catalog is cached in sessionStorage when the reader visited the book
        // page first, so the chapter page can show the whole mailbox list.
        this.book = this.readCachedBook(this.bookId);
      } else {
        return;
      }

      const sig = JSON.stringify([
        this.pageKind,
        this.bookId,
        this.book ? this.book.chapters.length : 0,
        this.book ? this.book.volumes.length : 0,
        this.book ? this.book.title : '',
        this.book ? this.book.introLines.length : 0,
        this.chapter ? this.chapter.chapterId : '',
        this.chapter ? this.chapter.title : '',
        this.chapter ? (this.chapter.paragraphs || []).length : 0,
        this.chapter ? this.chapter.authorNote : ''
      ]);
      if (sig === this.dataSig) return;
      const first = this.dataSig === '';
      this.dataSig = sig;

      this.chapters = this.computeChapters();
      if (first) {
        this.loadStores(first);
        this.activeFolder = 'inbox';
        this.listLimit = LIST_PAGE;
        this.selectedChapterId = this.chapter ? String(this.chapter.chapterId) : null;
        this._pendingSelectScroll = Boolean(this.chapter && this.chapter.chapterId);
        if (this.chapter && this.chapter.chapterId) this.markRead(this.chapter.chapterId);
      } else if (this.chapter && this.chapter.chapterId) {
        this.markRead(this.chapter.chapterId);
      }
      this._lastReadingFp = '';
      this.renderAll();
    }

    computeChapters() {
      const list = [];
      const seen = new Set();
      for (const c of (this.book?.chapters || [])) {
        const id = String(c.id || '');
        if (!id || seen.has(id)) continue;
        seen.add(id);
        list.push({
          id,
          title: c.title || '',
          url: c.url || '',
          date: c.date || null,
          dateText: c.dateText || '',
          words: c.words || null,
          volumeIndex: Number.isInteger(c.volumeIndex) ? c.volumeIndex : null,
          volumeName: c.volumeName || ''
        });
      }
      const ch = this.chapter;
      if (ch && ch.chapterId) {
        const id = String(ch.chapterId);
        const idx = list.findIndex((c) => c.id === id);
        const fresh = {
          id,
          title: ch.title || (idx >= 0 ? list[idx].title : '') || t('未命名章節'),
          url: ch.url || (idx >= 0 ? list[idx].url : ''),
          date: ch.timestamp || (idx >= 0 ? list[idx].date : null),
          dateText: ch.dateText || (idx >= 0 ? list[idx].dateText : ''),
          words: ch.words || (idx >= 0 ? list[idx].words : null),
          volumeIndex: idx >= 0 ? list[idx].volumeIndex : null,
          volumeName: idx >= 0 ? list[idx].volumeName : ''
        };
        if (idx >= 0) list[idx] = fresh;
        else list.push(fresh);
      }
      return list;
    }

    bookKey(id) {
      return `to-qd-book-${id}`;
    }

    cacheBook() {
      if (!this.bookId || !this.book) return;
      try {
        sessionStorage.setItem(this.bookKey(this.bookId), JSON.stringify(this.book));
      } catch (_) {}
    }

    readCachedBook(id) {
      if (!id) return null;
      try {
        const raw = sessionStorage.getItem(this.bookKey(id));
        if (!raw) return null;
        const b = JSON.parse(raw);
        return b && Array.isArray(b.chapters) ? b : null;
      } catch (_) {
        return null;
      }
    }

    loadStores(always = false) {
      const id = this.bookId || 'unknown';
      const rk = readStore(`to-qd-read-${id}`).map(String);
      const fk = readStore(`to-qd-flag-${id}`).map(String);
      if (always) {
        this.readIds = new Set(rk);
        this.flaggedIds = new Set(fk);
      } else {
        // keep any local toggles made before a rescrape
        for (const idv of rk) this.readIds.add(idv);
        for (const idv of fk) this.flaggedIds.add(idv);
      }
    }

    saveRead() {
      writeStore(`to-qd-read-${this.bookId || 'unknown'}`, Array.from(this.readIds));
    }

    saveFlags() {
      writeStore(`to-qd-flag-${this.bookId || 'unknown'}`, Array.from(this.flaggedIds));
    }

    markRead(id) {
      const key = String(id || '');
      if (!key || this.readIds.has(key)) return;
      this.readIds.add(key);
      this.saveRead();
    }

    toggleFlag(id) {
      const key = String(id || '');
      if (!key) return;
      if (this.flaggedIds.has(key)) this.flaggedIds.delete(key);
      else this.flaggedIds.add(key);
      this.saveFlags();
      this._lastReadingFp = '';
      this.renderAll();
    }

    // ===== Derived data =====
    getAuthor() {
      return (this.chapter && this.chapter.author) || (this.book && this.book.author) || '';
    }

    getBookTitle() {
      return (this.chapter && this.chapter.bookTitle) || (this.book && this.book.title) || '';
    }

    getAuthorUrl() {
      return (this.chapter && this.chapter.authorUrl) || (this.book && this.book.authorUrl) || '';
    }

    getBookUrl() {
      return (this.book && this.book.url) || (this.chapter && this.chapter.bookUrl) ||
        (this.bookId ? `https://www.qidian.com/book/${this.bookId}/` : '');
    }

    // The catalog lives on the book page (the list pane here).
    getCatalogUrl() {
      return this.getBookUrl();
    }

    getCurrentChapter() {
      const id = String((this.chapter && this.chapter.chapterId) || '');
      return this.chapters.find((c) => c.id === id) || null;
    }

    isChapterPage() {
      return this.pageKind === 'chapter';
    }

    unreadCount() {
      return this.chapters.reduce((n, c) => n + (this.readIds.has(c.id) ? 0 : 1), 0);
    }

    flaggedCount() {
      return this.chapters.reduce((n, c) => n + (this.flaggedIds.has(c.id) ? 1 : 0), 0);
    }

    folderTitle() {
      if (this.bossMode) return t('收件匣');
      if (this.activeFolder === 'flagged') return t('已加星號');
      const vm = /^v(\d+)$/.exec(this.activeFolder);
      if (vm) return this.book?.volumes?.[Number(vm[1])]?.name || t('收件匣');
      return t('收件匣');
    }

    // Chapters after folder + search filters (unsliced).
    getFilteredChapters() {
      let list = this.chapters;
      if (this.activeFolder === 'flagged') {
        list = list.filter((c) => this.flaggedIds.has(c.id));
      } else {
        const vm = /^v(\d+)$/.exec(this.activeFolder);
        if (vm) {
          const vi = Number(vm[1]);
          list = list.filter((c) => c.volumeIndex === vi);
        }
      }
      const q = this.searchQuery.toLowerCase();
      if (q) {
        const cur = this.chapter;
        list = list.filter((c) => {
          if (String(c.title).toLowerCase().includes(q)) return true;
          if (cur && c.id === String(cur.chapterId)) {
            return (cur.paragraphs || []).some((p) => p.toLowerCase().includes(q)) ||
              String(cur.authorNote || '').toLowerCase().includes(q);
          }
          return false;
        });
      }
      return list;
    }

    getDisplayedChapters() {
      return this.getFilteredChapters().slice(0, this.listLimit);
    }

    getBossList() {
      const all = window.TO_FAKE_EMAILS || [];
      const q = this.searchQuery.toLowerCase();
      if (!q) return all;
      return all.filter((m) =>
        `${m.author} ${m.subject} ${m.preview} ${m.email || ''}`.toLowerCase().includes(q)
      );
    }

    getBossSelected() {
      const list = this.getBossList();
      return list.find((m) => m.id === this.bossSelectedId) ||
        (window.TO_FAKE_EMAILS || []).find((m) => m.id === this.bossSelectedId) ||
        list[0] || null;
    }

    // ===== Labels =====
    // Gmail zh-TW list dates: 「上午10:44」 today, 「12月10日」 this year, else 「2025/12/10」.
    gmailDateLabel(ts) {
      if (!ts) return '';
      const d = new Date(ts);
      if (Number.isNaN(d.getTime())) return '';
      const now = new Date();
      if (I18N.lang === 'en') {
        if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
        if (d.getFullYear() === now.getFullYear()) return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        return d.toLocaleDateString('en-US');
      }
      if (d.toDateString() === now.toDateString()) {
        const h = d.getHours();
        return `${h < 12 ? t('上午') : t('下午')}${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`;
      }
      if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1}月${d.getDate()}日`;
      return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
    }

    outlookDateLabel(c) {
      if (c.date) {
        const d = new Date(c.date);
        if (!Number.isNaN(d.getTime())) return I18N.ymd(d);
      }
      return c.dateText || '';
    }

    chapterWordsLabel(c) {
      return c.words ? t('{n} 字', { n: Number(c.words).toLocaleString(I18N.locale) }) : '';
    }

    chapterPreview(c) {
      return [this.chapterWordsLabel(c), c.dateText].filter(Boolean).join(' · ');
    }

    // ===== Selection =====
    stepSelection(delta) {
      if (this.bossMode) {
        const list = this.getBossList();
        if (!list.length) return;
        let idx = list.findIndex((m) => m.id === this.bossSelectedId);
        if (idx < 0) idx = delta > 0 ? 0 : list.length - 1;
        else idx = Math.min(list.length - 1, Math.max(0, idx + delta));
        this.bossSelectedId = list[idx].id;
        this.renderMailList();
        this.renderReadingPane();
        this.scrollSelectedIntoView();
        return;
      }
      const list = this.getDisplayedChapters();
      if (!list.length) return;
      let idx = list.findIndex((c) => c.id === String(this.selectedChapterId || ''));
      if (idx < 0) idx = delta > 0 ? 0 : list.length - 1;
      else idx = Math.min(list.length - 1, Math.max(0, idx + delta));
      this.selectedChapterId = list[idx].id;
      this.renderMailList();
      this.scrollSelectedIntoView();
    }

    scrollSelectedIntoView() {
      const el = this.root?.querySelector('.to-mail-row.selected');
      if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
    }

    openSelected() {
      const id = String(this.selectedChapterId || '');
      if (!id) return;
      const current = String((this.chapter && this.chapter.chapterId) || '');
      if (this.isChapterPage() && id === current) return;
      const row = this.chapters.find((c) => c.id === id);
      if (row?.url) this.openUrl(row.url);
    }

    openUrl(url) {
      if (!url) return;
      if (/^https?:\/\//i.test(url)) window.location.href = url;
    }

    toggleBossMode(forceValue) {
      this.bossMode = typeof forceValue === 'boolean' ? forceValue : !this.bossMode;
      if (this.bossMode && !this.bossSelectedId) {
        const mails = window.TO_FAKE_EMAILS || [];
        this.bossSelectedId = (mails.find((m) => m.unread) || mails[0] || {}).id || null;
      }
      this.dropdown = null;
      this._lastReadingFp = '';
      this.renderAll();
    }

    showToast(msg) {
      if (!this.root) return;
      const el = this.root.querySelector('#to-toast');
      if (!el) return;
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
    }

    toggleTheme() {
      // Outlook light <-> Outlook dark on Qidian; the layout stays Outlook.
      const next = this.isLight() ? 'dark' : 'light';
      window.TO_CONTENT?.updateOption('qidianTheme', next);
      this.showToast(next === 'light' ? t('已切換為淺色主題') : t('已切換為深色主題'));
    }

    composeLabel() {
      if (this.bossMode) return t('新郵件');
      if (this.isChapterPage()) return t('下一章');
      return this.book && this.book.readUrl ? t('繼續閱讀') : t('開始閱讀');
    }

    // ===== Actions =====
    handleAction(action, el, e) {
      switch (action) {
        case 'noop':
        case 'boss-folder':
          break;
        case 'select-boss':
          if (!this.bossMode) break;
          this.bossSelectedId = el.dataset.mailId || null;
          this._lastReadingFp = '';
          this.renderMailList();
          this.renderReadingPane();
          break;
        case 'toggle-folders':
          this.folderCollapsed = !this.folderCollapsed;
          this.renderFolders();
          break;
        case 'clear-search': {
          this.searchQuery = '';
          this.listLimit = LIST_PAGE;
          const inp = this.root.querySelector('.to-search-input');
          if (inp) inp.value = '';
          el.style.display = 'none';
          this.renderMailList();
          break;
        }
        case 'menu-file':
          this.openDropdown(el, [
            { label: t('重新整理此頁'), onClick: () => window.TO_CONTENT?.forceRescrape() },
            { label: t('切換淺色／深色介面'), onClick: () => window.TO_CONTENT?.updateOption('qidianTheme', this.isLight() ? 'dark' : 'light') },
            { label: t('切換至原版起點介面'), onClick: () => window.TO_CONTENT?.setEnabled(false) }
          ]);
          break;
        case 'menu-home':
          if (!this.bossMode && this.isChapterPage()) {
            this.openUrl(this.getBookUrl());
          } else if (this.root) {
            this.activeFolder = 'inbox';
            this.searchQuery = '';
            this.listLimit = LIST_PAGE;
            const inp = this.root.querySelector('.to-search-input');
            if (inp) inp.value = '';
            this.renderAll();
          }
          break;
        case 'menu-view':
          this.openDropdown(el, [
            { label: t('切換淺色／深色介面'), onClick: () => window.TO_CONTENT?.updateOption('qidianTheme', this.isLight() ? 'dark' : 'light') },
            { label: t('切換分頁偽裝'), onClick: () => window.TO_CONTENT?.updateOption('disguiseTab', !this.settings.disguiseTab) },
            { label: t('切換語言'), onClick: () => window.TO_CONTENT?.updateOption('language', I18N.lang === 'en' ? 'zh-TW' : 'en') }
          ]);
          break;
        case 'menu-help':
          this.helpOpen = true;
          this.dropdown = null;
          this.renderModal();
          this.renderDropdown();
          break;
        case 'close-modal':
          if (e && e.target !== el && el.classList.contains('to-modal-backdrop')) break;
          this.helpOpen = false;
          this.renderModal();
          break;
        case 'boss-toggle':
          this.toggleBossMode();
          break;
        case 'toggle-theme':
          this.toggleTheme();
          break;
        case 'rail-switch': {
          if (el.dataset.rail === 'apps') {
            this.openDropdown(el, [
              { label: t('切換淺色／深色介面'), onClick: () => window.TO_CONTENT?.updateOption('qidianTheme', this.isLight() ? 'dark' : 'light') },
              { label: t('切換分頁偽裝'), onClick: () => window.TO_CONTENT?.updateOption('disguiseTab', !this.settings.disguiseTab) },
              { label: t('切換語言'), onClick: () => window.TO_CONTENT?.updateOption('language', I18N.lang === 'en' ? 'zh-TW' : 'en') },
              { label: t('老闆鍵 (Esc)'), onClick: () => this.toggleBossMode() }
            ]);
          }
          break;
        }
        case 'select-folder': {
          if (this.bossMode) break;
          this.activeFolder = el.dataset.folder || 'inbox';
          this.listLimit = LIST_PAGE;
          this.renderAll();
          break;
        }
        case 'flag-chapter':
          if (this.bossMode) break;
          this.toggleFlag(el.dataset.chapterId);
          break;
        case 'flag-selected':
          if (this.bossMode || !this.selectedChapterId) break;
          this.toggleFlag(this.selectedChapterId);
          break;
        case 'open-url':
          if (!this.bossMode) this.openUrl(el.dataset.url || el.getAttribute('href') || '');
          break;
        case 'open-catalog':
          if (!this.bossMode && this.isChapterPage()) this.openUrl(this.getBookUrl());
          break;
        case 'compose-action': {
          if (this.bossMode) break;
          if (this.isChapterPage()) {
            const url = this.chapter && (this.chapter.nextUrl || this.chapter.prevUrl);
            if (url) this.openUrl(url);
          } else if (this.book) {
            this.openUrl(this.book.readUrl || this.book.firstChapterUrl || '');
          }
          break;
        }
        case 'prev-chapter':
          if (!this.bossMode && this.isChapterPage() && this.chapter?.prevUrl) this.openUrl(this.chapter.prevUrl);
          break;
        case 'next-chapter':
          if (!this.bossMode && this.isChapterPage() && this.chapter?.nextUrl) this.openUrl(this.chapter.nextUrl);
          break;
        case 'open-author':
          if (!this.bossMode) this.openUrl(this.getAuthorUrl());
          break;
        case 'new-mail-menu': {
          if (this.bossMode) {
            this.openDropdown(el, [
              { label: t('重新整理'), onClick: () => window.TO_CONTENT?.forceRescrape() }
            ]);
            break;
          }
          const items = [];
          if (this.isChapterPage()) {
            if (this.chapter?.prevUrl) items.push({ label: t('上一章'), onClick: () => this.openUrl(this.chapter.prevUrl) });
            if (this.chapter?.nextUrl) items.push({ label: t('下一章'), onClick: () => this.openUrl(this.chapter.nextUrl) });
            items.push({ label: t('返回書本頁面'), onClick: () => this.openUrl(this.getBookUrl()) });
          } else if (this.book) {
            if (this.book.firstChapterUrl) items.push({ label: t('第一章'), onClick: () => this.openUrl(this.book.firstChapterUrl) });
            if (this.book.latestChapter?.url) items.push({ label: t('最新章節'), onClick: () => this.openUrl(this.book.latestChapter.url) });
            if (this.getAuthorUrl()) items.push({ label: t('作者'), onClick: () => this.openUrl(this.getAuthorUrl()) });
          }
          items.push({ label: t('重新整理'), onClick: () => window.TO_CONTENT?.forceRescrape() });
          this.openDropdown(el, items);
          break;
        }
        case 'mark-all-read': {
          if (this.bossMode) break;
          for (const c of this.chapters) this.readIds.add(c.id);
          this.saveRead();
          this._lastReadingFp = '';
          this.renderAll();
          this.showToast(t('已標記為已讀取'));
          break;
        }
        case 'load-more':
          if (this.bossMode) break;
          this.listLimit += LIST_PAGE;
          this.renderMailList();
          break;
        case 'list-refresh':
          window.TO_CONTENT?.forceRescrape();
          this.showToast(t('已同步'));
          break;
        default:
          break;
      }
    }

    openDropdown(anchorEl, items) {
      const rect = anchorEl.getBoundingClientRect();
      this.dropdown = {
        top: Math.min(window.innerHeight - 190, rect.bottom + 4),
        left: Math.min(window.innerWidth - 240, Math.max(8, rect.left)),
        items
      };
      this.renderDropdown();
    }

    // ===== Render =====
    renderAll() {
      if (!this.root) return;
      this.renderRail();
      this.renderRibbon();
      this.renderFolders();
      this.renderMailList();
      this.renderReadingPane();
      this.renderModal();
      this.renderDropdown();
      this.applyColumnWidths();
    }

    renderRail() {
      const rail = this.root.querySelector('#to-app-rail');
      if (!rail) return;
      if (this.isGmail()) {
        const authorUrl = this.getAuthorUrl();
        setHtml(rail, `
          <button class="to-rail-btn" data-action="${this.isChapterPage() ? 'open-url' : 'boss-toggle'}" data-url="${escapeHtml(this.getBookUrl())}" title="${this.isChapterPage() ? t('返回書本頁面') : t('目錄')}">${GM.railCalendar}</button>
          <button class="to-rail-btn" data-action="select-folder" data-folder="inbox" title="${t('收件匣')}">${GM.railKeep}</button>
          <button class="to-rail-btn" data-action="select-folder" data-folder="flagged" title="${t('已加星號')}">${GM.railTasks}</button>
          <button class="to-rail-btn" data-action="open-url" data-url="${escapeHtml(authorUrl)}" title="${t('作者')}" ${authorUrl ? '' : 'disabled'}>${GM.railContacts}</button>
          <div class="to-gm-rail-sep"></div>
          <button class="to-rail-btn" data-action="rail-switch" data-rail="apps" data-has-dropdown="1" title="${t('取得外掛程式')}">${GM.plus}</button>
        `);
        return;
      }
      const authorUrl = this.getAuthorUrl();
      setHtml(rail, `
        <button class="to-rail-btn ${this.activeFolder === 'inbox' && !this.bossMode ? 'active' : ''}" data-action="select-folder" data-folder="inbox" title="${t('收件匣')}">${ICONS.bookRail}</button>
        <button class="to-rail-btn ${this.activeFolder === 'flagged' && !this.bossMode ? 'active' : ''}" data-action="select-folder" data-folder="flagged" title="${t('已加星號')}">${ICONS.starRail}</button>
        <button class="to-rail-btn" data-action="open-url" data-url="${escapeHtml(this.getBookUrl())}" title="${t('返回書本頁面')}">${ICONS.listRail}</button>
        <button class="to-rail-btn" data-action="open-url" data-url="${escapeHtml(authorUrl)}" title="${t('作者')}" ${authorUrl ? '' : 'disabled'}>${ICONS.peopleRail}</button>
        <div class="to-rail-spacer"></div>
        <button class="to-rail-btn" data-action="rail-switch" data-rail="apps" data-has-dropdown="1" title="${t('更多應用程式與設定')}">${ICONS.appsRail}</button>
      `);
    }

    renderRibbon() {
      const row = this.root.querySelector('#to-ribbon-row');
      if (!row) return;
      const boss = this.bossMode;
      const chapter = this.chapter;
      const selId = boss ? null : this.selectedChapterId;
      const isFlagged = Boolean(selId) && this.flaggedIds.has(String(selId));
      const prevUrl = !boss && this.isChapterPage() ? chapter?.prevUrl || '' : '';
      const nextUrl = !boss && this.isChapterPage() ? chapter?.nextUrl || '' : '';

      setHtml(row, `
        <div class="to-ribbon">
          <div class="to-new-mail-group">
            <button class="to-new-mail-btn" data-action="${boss ? 'noop' : 'compose-action'}">${ICONS.composer}<span>${escapeHtml(this.composeLabel())}</span></button>
            <button class="to-new-mail-caret" data-action="new-mail-menu" data-has-dropdown="1" title="${t('更多選項')}">${ICONS.caretDown}</button>
          </div>
          <div class="to-ribbon-sep"></div>
          <button class="to-ribbon-btn" data-action="prev-chapter" ${prevUrl ? '' : 'disabled'} title="${t('上一章')}">${ICONS.reply}</button>
          <button class="to-ribbon-btn" data-action="next-chapter" ${nextUrl ? '' : 'disabled'} title="${t('下一章')}">${ICONS.forward}</button>
          <div class="to-ribbon-sep"></div>
          <button class="to-ribbon-btn" data-action="open-catalog" ${boss || !this.isChapterPage() ? 'disabled' : ''} title="${t('目錄')}">${ICONS.list}</button>
          <button class="to-ribbon-btn" data-action="mark-all-read">${ICONS.markRead}<span>${t('全部標記為已讀取')}</span></button>
          <button class="to-ribbon-btn ${isFlagged ? 'active' : ''}" data-action="flag-selected" ${selId ? '' : 'disabled'} title="${t('標記旗標')}">${isFlagged ? ICONS.flagFilled : ICONS.flag}</button>
          <div class="to-ribbon-sep"></div>
          <button class="to-ribbon-btn" data-action="list-refresh" title="${t('同步最新郵件')}">${ICONS.refresh}<span>${t('同步')}</span></button>
        </div>
        <button class="to-copilot-orb ${boss ? 'boss-active' : ''}" data-action="boss-toggle" title="${t('Copilot / 老闆鍵 (Esc)')}">
          ${ICONS.copilot}
        </button>
      `);
    }

    renderFolders() {
      const pane = this.root.querySelector('#to-folder-pane');
      if (!pane) return;
      pane.classList.toggle('collapsed', this.folderCollapsed);
      const accountLabel = escapeHtml(I18N.setting('accountEmail', this.settings.accountEmail));

      if (this.bossMode) {
        // Decoy mailbox folders so the boss key doesn't reveal the novel page.
        const unread = (window.TO_FAKE_EMAILS || []).filter((m) => m.unread).length;
        const nav = (opts) => `
          <button class="to-folder-item ${opts.active ? 'active' : ''} ${opts.bold ? 'bold' : ''}" data-action="${opts.action}" ${opts.attrs || ''}>
            ${opts.icon}
            <span class="to-folder-name">${opts.label}</span>
            <span class="to-folder-count">${opts.count || ''}</span>
          </button>`;
        const folder = (id) => `data-folder="${id}"`;
        if (this.isGmail()) {
          setHtml(pane, `
            <button class="to-gm-compose" data-action="boss-folder">${GM.pencil}<span>${t('撰寫')}</span></button>
            ${nav({ label: t('收件匣'), icon: GM.inbox, action: 'boss-folder', attrs: folder('inbox'), active: true, count: unread, bold: unread > 0 })}
            ${nav({ label: t('已加星號'), icon: GM.star, action: 'boss-folder', attrs: folder('starred') })}
            ${nav({ label: t('已延後'), icon: GM.clock, action: 'boss-folder', attrs: folder('snoozed') })}
            ${nav({ label: t('寄件備份', { ctx: 'gmail' }), icon: GM.send, action: 'boss-folder', attrs: folder('sent') })}
            ${nav({ label: t('草稿'), icon: GM.draft, action: 'boss-folder', attrs: folder('drafts'), count: 1 })}
            ${nav({ label: t('垃圾桶'), icon: GM.trash, action: 'boss-folder', attrs: folder('trash'), count: 6 })}
            <div class="to-gm-labels-head"><span>${t('標籤')}</span></div>
            ${nav({ label: t('01_重點追蹤'), icon: GM.labelDot('#f28b82'), action: 'boss-folder', attrs: folder('hot'), count: 18 })}
            ${nav({ label: t('02_專案通知'), icon: GM.labelDot('#fdcfe8'), action: 'boss-folder', attrs: folder('proj'), count: 6 })}
            ${nav({ label: '99_noreply', icon: GM.labelDot('#8ab4f8'), action: 'boss-folder', attrs: folder('noreply'), count: 5 })}
          `);
          return;
        }
        setHtml(pane, `
          <div class="to-folder-section-title">${ICONS.caretDown}<span>${t('我的最愛')}</span></div>
          <button class="to-folder-item active" data-action="boss-folder" data-folder="inbox">${ICONS.inbox}<span class="to-folder-name">${t('收件匣')}</span><span class="to-folder-count">${unread || ''}</span></button>
          <button class="to-folder-item" data-action="boss-folder" data-folder="sent">${ICONS.sent}<span class="to-folder-name">${t('寄件備份')}</span></button>
          <button class="to-folder-item" data-action="boss-folder" data-folder="deleted">${ICONS.trash}<span class="to-folder-name">${t('已刪除的項目')}</span><span class="to-folder-count">6</span></button>
          <div class="to-folder-divider"></div>
          <div class="to-folder-section-title">${ICONS.caretDown}<span title="${accountLabel}">${accountLabel}</span></div>
          <button class="to-folder-item" data-action="boss-folder" data-folder="inbox">${ICONS.inbox}<span class="to-folder-name">${t('收件匣')}</span><span class="to-folder-count">${unread || ''}</span></button>
          <button class="to-folder-item" data-action="boss-folder" data-folder="drafts">${ICONS.draft}<span class="to-folder-name">${t('草稿')}</span><span class="to-folder-count muted">[1]</span></button>
          <button class="to-folder-item" data-action="boss-folder" data-folder="sent">${ICONS.sent}<span class="to-folder-name">${t('寄件備份')}</span></button>
          <button class="to-folder-item" data-action="boss-folder" data-folder="deleted">${ICONS.trash}<span class="to-folder-name">${t('已刪除的項目')}</span><span class="to-folder-count">6</span></button>
          <button class="to-folder-item" data-action="boss-folder" data-folder="notice">${ICONS.folder}<span class="to-folder-name">${t('00_系統公告')}</span><span class="to-folder-count muted">5</span></button>
        `);
        return;
      }

      const unread = this.unreadCount();
      const flagged = this.flaggedCount();
      const volumes = (this.book && this.book.volumes) || [];
      const bookTitle = this.getBookTitle();
      const author = this.getAuthor();
      const bookUrl = this.getBookUrl();
      const authorUrl = this.getAuthorUrl();
      const onInbox = this.activeFolder === 'inbox';
      const onFlagged = this.activeFolder === 'flagged';
      const nav = (opts) => `
        <button class="to-folder-item ${opts.active ? 'active' : ''} ${opts.bold ? 'bold' : ''}" data-action="${opts.action}" ${opts.attrs || ''} ${opts.title ? `title="${opts.title}"` : ''}>
          ${opts.icon}
          <span class="to-folder-name">${opts.label}</span>
          <span class="to-folder-count">${opts.count || ''}</span>
        </button>`;
      const folder = (id) => `data-folder="${id}"`;

      if (this.isGmail()) {
        setHtml(pane, `
          <button class="to-gm-compose" data-action="compose-action">${GM.pencil}<span>${escapeHtml(this.composeLabel())}</span></button>
          ${nav({ label: t('收件匣'), icon: GM.inbox, action: 'select-folder', attrs: folder('inbox'), active: onInbox, count: unread, bold: unread > 0 })}
          ${nav({ label: t('已加星號'), icon: GM.star, action: 'select-folder', attrs: folder('flagged'), active: onFlagged, count: flagged })}
          ${this.isChapterPage() && bookUrl ? nav({ label: escapeHtml(bookTitle || t('卷冊')), icon: GM.tag, action: 'open-url', attrs: `data-url="${escapeHtml(bookUrl)}"` }) : ''}
          ${authorUrl ? nav({ label: t('作者'), icon: GM.people, action: 'open-url', attrs: `data-url="${escapeHtml(authorUrl)}"` }) : ''}
          ${volumes.length ? `<div class="to-gm-labels-head"><span>${t('卷冊')}</span></div>` : ''}
          ${volumes.map((v, i) => nav({
            label: escapeHtml(v.name || `#${i + 1}`),
            icon: GM.labelDot(VOLUME_COLORS[i % VOLUME_COLORS.length]),
            action: 'select-folder',
            attrs: folder(`v${i}`),
            active: this.activeFolder === `v${i}`,
            count: (v.chapters || []).length
          })).join('')}
        `);
        return;
      }

      setHtml(pane, `
        <div class="to-folder-section-title">${ICONS.caretDown}<span>${t('我的最愛')}</span></div>
        <button class="to-folder-item ${onInbox ? 'active' : ''}" data-action="select-folder" data-folder="inbox">
          ${ICONS.inbox}
          <span class="to-folder-name">${t('收件匣')}</span>
          <span class="to-folder-count">${unread || ''}</span>
        </button>
        <button class="to-folder-item ${onFlagged ? 'active' : ''}" data-action="select-folder" data-folder="flagged">
          ${ICONS.star}
          <span class="to-folder-name">${t('已加星號')}</span>
          <span class="to-folder-count">${flagged || ''}</span>
        </button>
        <div class="to-folder-divider"></div>
        <div class="to-folder-section-title">${ICONS.caretDown}<span title="${escapeHtml(bookTitle)}">${escapeHtml(bookTitle || accountLabel)}</span></div>
        ${this.isChapterPage() && bookUrl ? `
          <button class="to-folder-item" data-action="open-url" data-url="${escapeHtml(bookUrl)}">
            ${ICONS.folder}
            <span class="to-folder-name">${t('返回書本頁面')}</span>
          </button>` : ''}
        ${volumes.map((v, i) => `
          <button class="to-folder-item ${this.activeFolder === `v${i}` ? 'active' : ''}" data-action="select-folder" data-folder="v${i}" title="${escapeHtml(v.meta || '')}">
            ${ICONS.folder}
            <span class="to-folder-name">${escapeHtml(v.name || `#${i + 1}`)}</span>
            <span class="to-folder-count">${(v.chapters || []).length || ''}</span>
          </button>`).join('')}
        <div class="to-folder-divider"></div>
        <div class="to-folder-section-title">${ICONS.caretDown}<span title="${escapeHtml(author)}">${escapeHtml(author || accountLabel)}</span></div>
        ${author && authorUrl ? `
          <button class="to-folder-item" data-action="open-url" data-url="${escapeHtml(authorUrl)}">
            ${ICONS.folder}
            <span class="to-folder-name">${t('作者')}</span>
          </button>` : ''}
        ${this.book?.latestChapter?.url ? `
          <button class="to-folder-item" data-action="open-url" data-url="${escapeHtml(this.book.latestChapter.url)}">
            ${ICONS.folder}
            <span class="to-folder-name">${t('最新章節')}</span>
          </button>` : ''}
      `);
    }

    renderMailList() {
      const header = this.root.querySelector('#to-list-header');
      const scrollEl = this.root.querySelector('#to-list-scroll');
      if (!header || !scrollEl) return;

      const gmail = this.isGmail();
      const titleText = this.folderTitle();
      const headerHtml = (total) => gmail ? `
        <div class="to-gm-toolbar">
          <button class="to-gm-iconbtn" data-action="list-refresh" title="${t('重新整理')}">${GM.refresh}</button>
          <span class="to-gm-crumb">${escapeHtml(titleText)}</span>
          <div class="to-gm-spacer"></div>
          <span class="to-gm-range">${total ? t('第 1-{n} 封，共 {n} 封', { n: total }) : ''}</span>
        </div>
      ` : `
        <div class="to-list-title-wrap">
          <span class="to-list-title">${escapeHtml(titleText)}</span>
          ${total ? `<span class="to-qd-count">${t('共 {n} 章', { n: total })}</span>` : ''}
        </div>
        <div class="to-list-actions">
          <button class="to-icon-btn" data-action="list-refresh" title="${t('載入最新/更多郵件')}">${ICONS.refresh}</button>
        </div>
      `;

      if (this.bossMode) {
        const all = this.getBossList();
        setHtml(header, headerHtml(all.length));
        if (!all.length) {
          setHtml(scrollEl, `<div class="to-empty-list"><div>${t('此資料夾目前沒有符合條件的郵件')}</div></div>`);
          return;
        }
        const bucketsOrder = ['今天', '昨天', '本週', '更早'];
        const blocks = [];
        let lastBucket = '';
        for (const m of all) {
          if (!gmail) {
            const b = bucketsOrder.includes(m.bucket) ? m.bucket : '今天';
            if (b !== lastBucket) {
              blocks.push({ key: `h:${b}`, html: `<div class="to-bucket-header">${ICONS.caretDown}<span>${t(b)}</span></div>` });
              lastBucket = b;
            }
          }
          blocks.push({ key: `m:${m.id}`, html: this.buildBossRowHtml(m, m.id === this.bossSelectedId, gmail) });
        }
        patchKeyedChildren(scrollEl, blocks);
        return;
      }

      const filtered = this.getFilteredChapters();
      const total = filtered.length;
      const displayed = filtered.slice(0, this.listLimit);
      setHtml(header, headerHtml(total));

      if (!total) {
        const emptyText = this.dataSig === ''
          ? t('正在讀取章節內容…')
          : t('此資料夾目前沒有符合條件的郵件');
        setHtml(scrollEl, `<div class="to-empty-list"><div>${emptyText}</div></div>`);
        return;
      }

      const blocks = [];
      const author = this.getAuthor() || this.getBookTitle();
      const currentId = String((this.chapter && this.chapter.chapterId) || '');
      const selectedId = String(this.selectedChapterId || '');
      let lastYear = '';
      for (const c of displayed) {
        if (!gmail) {
          let year = t('更早');
          if (c.date) {
            const d = new Date(c.date);
            if (!Number.isNaN(d.getTime())) year = String(d.getFullYear());
          }
          if (year !== lastYear) {
            blocks.push({ key: `h:${year}`, html: `<div class="to-bucket-header">${ICONS.caretDown}<span>${escapeHtml(year)}</span></div>` });
            lastYear = year;
          }
        }
        blocks.push({
          key: `c:${c.id}`,
          html: this.buildChapterRowHtml(c, {
            gmail,
            author,
            selected: c.id === selectedId,
            current: this.isChapterPage() && c.id === currentId
          })
        });
      }
      if (displayed.length < total) {
        blocks.push({
          key: 'footer',
          html: `
            <div class="to-list-footer">
              <button class="to-load-more-btn" data-action="load-more">${t('載入更多郵件（剩餘 {n} 封）', { n: total - displayed.length })}</button>
            </div>
          `
        });
      }
      patchKeyedChildren(scrollEl, blocks);
      if (this._pendingSelectScroll) {
        this._pendingSelectScroll = false;
        // Reading a late chapter: bring its row into view inside the list.
        requestAnimationFrame(() => {
          const el = scrollEl.querySelector('.to-mail-row.selected');
          if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center' });
        });
      }
    }

    buildChapterRowHtml(c, { gmail, author, selected }) {
      const isUnread = !this.readIds.has(c.id);
      const isFlagged = this.flaggedIds.has(c.id);
      const preview = this.chapterPreview(c);
      const timeLabel = gmail ? this.gmailDateLabel(c.date) : this.outlookDateLabel(c);
      const idAttr = escapeHtml(c.id);
      const urlAttr = escapeHtml(c.url || '');
      if (gmail) {
        return `
          <div class="to-mail-row to-gm-row ${isUnread ? 'unread' : ''} ${selected ? 'selected' : ''}" data-action="open-url" data-url="${urlAttr}" data-chapter-id="${idAttr}">
            <span class="to-gm-row-icons">
              <span class="to-gm-cb">${GM.checkbox}</span>
              <button class="to-gm-star ${isFlagged ? 'on' : ''}" data-action="flag-chapter" data-chapter-id="${idAttr}" title="${isFlagged ? t('已加星號') : t('未加星號')}">${isFlagged ? GM.starOn : GM.star}</button>
              <span class="to-gm-imp">${GM.important}</span>
            </span>
            <span class="to-mail-sender">${escapeHtml(author)}</span>
            <span class="to-gm-snippet"><span class="to-gm-subject">${escapeHtml(c.title)}</span>${preview ? `<span class="to-gm-preview"> - ${escapeHtml(preview)}</span>` : ''}</span>
            <span class="to-mail-badges"></span>
            <span class="to-mail-time">${escapeHtml(timeLabel)}</span>
          </div>
        `;
      }
      return `
        <div class="to-mail-row ${isUnread ? 'unread' : ''} ${selected ? 'selected' : ''}" data-action="open-url" data-url="${urlAttr}" data-chapter-id="${idAttr}">
          <div class="to-mail-chevron">${ICONS.caretRight}</div>
          <div class="to-mail-content">
            <div class="to-mail-top">
              <span class="to-mail-sender">${escapeHtml(author)}</span>
              <span class="to-mail-badges">${isFlagged ? ICONS.flagFilled : ''}</span>
            </div>
            <div class="to-mail-mid">
              <span class="to-mail-subject">${escapeHtml(c.title)}</span>
              <span class="to-mail-time">${escapeHtml(timeLabel)}</span>
            </div>
            ${preview ? `<div class="to-mail-preview">${escapeHtml(preview)}</div>` : ''}
          </div>
        </div>
      `;
    }

    buildBossRowHtml(m, isSelected, gmail) {
      const isUnread = Boolean(m.unread);
      if (gmail) {
        return `
          <div class="to-mail-row to-gm-row ${isUnread ? 'unread' : ''} ${isSelected ? 'selected' : ''}" data-action="select-boss" data-mail-id="${escapeHtml(m.id)}">
            <span class="to-gm-row-icons">
              <span class="to-gm-cb">${GM.checkbox}</span>
              <span class="to-gm-imp">${GM.important}</span>
            </span>
            <span class="to-mail-sender">${escapeHtml(m.author)}</span>
            <span class="to-gm-snippet"><span class="to-gm-subject">${escapeHtml(m.subject)}</span><span class="to-gm-preview"> - ${escapeHtml(m.preview || '')}</span></span>
            <span class="to-mail-badges"></span>
            <span class="to-mail-time">${escapeHtml(this.gmailDateLabel(m.timestamp) || m.timeLabel || '')}</span>
          </div>
        `;
      }
      return `
        <div class="to-mail-row ${isUnread ? 'unread' : ''} ${isSelected ? 'selected' : ''}" data-action="select-boss" data-mail-id="${escapeHtml(m.id)}">
          <div class="to-mail-chevron">${ICONS.caretRight}</div>
          <div class="to-mail-content">
            <div class="to-mail-top">
              <span class="to-mail-sender">${escapeHtml(m.author)}</span>
              <span class="to-mail-badges"></span>
            </div>
            <div class="to-mail-mid">
              <span class="to-mail-subject">${escapeHtml(m.subject)}</span>
              <span class="to-mail-time">${escapeHtml(m.timeLabel || '')}</span>
            </div>
            <div class="to-mail-preview">${escapeHtml(m.preview || '')}</div>
          </div>
        </div>
      `;
    }

    // ===== Reading pane =====
    showReading(pane, fp, key, html) {
      if (fp === this._lastReadingFp) return;
      this._lastReadingFp = fp;
      pane.classList.remove('empty-wallpaper');
      const prev = pane.querySelector('.to-reading-scroll');
      const top = prev ? prev.scrollTop : 0;
      const sameKey = key === this._renderedReadingKey;
      pane.innerHTML = html;
      const next = pane.querySelector('.to-reading-scroll');
      if (next && sameKey && top > 0) next.scrollTop = top;
      this._renderedReadingKey = key;
    }

    renderReadingPane() {
      const pane = this.root.querySelector('#to-reading-pane');
      if (!pane) return;

      if (this.bossMode) {
        const m = this.getBossSelected();
        if (!m) {
          if (this._lastReadingFp === 'boss-empty') return;
          this._lastReadingFp = 'boss-empty';
          this._renderedReadingKey = '';
          pane.classList.add('empty-wallpaper');
          pane.innerHTML = '';
          return;
        }
        const fp = JSON.stringify(['boss', m.id, I18N.setting('recipientName', this.settings.recipientName), this.colTheme()]);
        this.showReading(pane, fp, `boss:${m.id}`, this.buildBossReadingHtml(m));
        return;
      }

      const chapter = this.chapter;
      const book = this.book;
      const recipient = I18N.setting('recipientName', this.settings.recipientName);

      if (this.isChapterPage() && chapter) {
        const key = `chapter:${chapter.chapterId}`;
        const fp = JSON.stringify([
          'chapter', key, chapter.title, this.getAuthor(), chapter.dateText, chapter.words,
          (chapter.paragraphs || []).length, chapter.authorNote, chapter.prevUrl, chapter.nextUrl,
          this.flaggedIds.has(String(chapter.chapterId)), this.isLight(), recipient, this.getBookTitle()
        ]);
        this.showReading(pane, fp, key, this.buildChapterReadingHtml(chapter, recipient));
        return;
      }

      if (book && book.title) {
        const key = `book:${book.bookId}`;
        const fp = JSON.stringify([
          'book', key, book.title, book.author, book.introLines, book.counts, book.attributes,
          book.readUrl, book.latestChapter && book.latestChapter.title, book.totalChapters, this.isLight(), recipient
        ]);
        this.showReading(pane, fp, key, this.buildBookReadingHtml(book, recipient));
        return;
      }

      if (this._lastReadingFp === 'empty') return;
      this._lastReadingFp = 'empty';
      this._renderedReadingKey = '';
      pane.classList.add('empty-wallpaper');
      pane.innerHTML = '';
    }

    navButton(url, label) {
      if (url) return `<a class="to-thread-btn" href="${escapeHtml(url)}">${label}</a>`;
      return `<span class="to-thread-btn is-disabled" aria-disabled="true">${label}</span>`;
    }

    avatarFor(name) {
      const n = String(name || '').trim() || '?';
      const code = n.charCodeAt(0) || 0;
      return {
        letter: escapeHtml(n[0].toUpperCase()),
        color: AVATAR_COLORS[(n.length + code) % AVATAR_COLORS.length]
      };
    }

    buildChapterReadingHtml(ch, recipient) {
      const author = this.getAuthor() || t('作者');
      const authorUrl = this.getAuthorUrl();
      const bookTitle = this.getBookTitle();
      const bookUrl = this.getBookUrl();
      const avatar = this.avatarFor(author);
      const id = String(ch.chapterId || '');
      const isFlagged = this.flaggedIds.has(id);
      const paragraphs = ch.paragraphs || [];
      const bodyHtml = paragraphs.length
        ? paragraphs.map((p) => `<p class="to-qd-para">${escapeHtml(p)}</p>`).join('')
        : `<p class="to-qd-para to-qd-muted">${t('（此章節沒有內文）')}</p>`;
      const meta = [this.chapterWordsLabel({ words: ch.words }), ch.dateText].filter(Boolean).join(' · ');
      return `
        <div class="to-reading-card">
          <div class="to-reading-subject-bar">
            <div class="to-reading-subject-line">
              <span class="to-reading-subject">${escapeHtml(ch.title || t('未命名章節'))}</span>
              ${meta ? `<span class="to-qd-pill">${escapeHtml(meta)}</span>` : ''}
            </div>
          </div>
          <div class="to-reading-scroll">
            <div class="to-sender-card">
              <div class="to-sender-header">
                <div class="to-sender-left">
                  <div class="to-avatar-circle" style="background:${avatar.color}">${avatar.letter}</div>
                  <div class="to-sender-meta">
                    <div class="to-sender-name-row">
                      ${authorUrl ? `<a class="to-sender-name to-qd-link" href="${escapeHtml(authorUrl)}">${escapeHtml(author)}</a>` : `<span class="to-sender-name">${escapeHtml(author)}</span>`}
                      <span class="to-sender-email">&lt;author@qidian.mail&gt;</span>
                    </div>
                    <div class="to-recipient-row">
                      <span>${t('收件者:')}</span>
                      <span class="to-online-dot"></span>
                      <span>${escapeHtml(recipient)}</span>
                    </div>
                  </div>
                </div>
                <div class="to-sender-right">
                  <div class="to-mail-actions-row">
                    <button class="to-action-pill" data-action="prev-chapter" title="${t('上一章')}" ${ch.prevUrl ? '' : 'disabled'}>${ICONS.reply}</button>
                    <button class="to-action-pill" data-action="next-chapter" title="${t('下一章')}" ${ch.nextUrl ? '' : 'disabled'}>${ICONS.forward}</button>
                    <button class="to-action-pill" data-action="open-catalog" title="${t('返回書本頁面')}">${ICONS.list}</button>
                    <button class="to-action-pill ${isFlagged ? 'flagged' : ''}" data-action="flag-chapter" data-chapter-id="${escapeHtml(id)}" title="${t('標記旗標')}">${isFlagged ? ICONS.flagFilled : ICONS.flag}</button>
                  </div>
                  <div class="to-sender-date">${escapeHtml(ch.dateText || '')}</div>
                </div>
              </div>
              <div class="to-email-body to-qd-body">
                ${bookTitle ? `<div class="to-qd-bookline">${bookUrl ? `<a href="${escapeHtml(bookUrl)}">《${escapeHtml(bookTitle)}》</a>` : `《${escapeHtml(bookTitle)}》`}</div>` : ''}
                <div class="to-qd-article" lang="zh-Hant">${bodyHtml}</div>
                ${ch.authorNote ? `
                  <div class="to-qd-note">
                    <div class="to-qd-note-title">${escapeHtml(author)} · ${t('作家說')}</div>
                    <p>${escapeHtml(ch.authorNote)}</p>
                  </div>` : ''}
                <div class="to-thread-controls to-qd-nav">
                  ${this.navButton(ch.prevUrl, `← ${t('上一章')}`)}
                  ${this.navButton(bookUrl, t('返回書本頁面'))}
                  ${this.navButton(ch.nextUrl, `${t('下一章')} →`)}
                </div>
                <div class="to-qd-origin">
                  <a href="${escapeHtml(ch.url || '')}" target="_blank" rel="noopener noreferrer">${t('開啟原文 ↗')}</a>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    buildBookReadingHtml(book, recipient) {
      const author = book.author || t('作者');
      const avatar = this.avatarFor(author);
      const readUrl = book.readUrl || book.firstChapterUrl || '';
      const intro = (book.introLines || []).map((line) => `<p class="to-qd-para">${escapeHtml(line)}</p>`).join('');
      const tags = [...(book.attributes || []), ...(book.tags || [])].filter(Boolean);
      const counts = (book.counts || []).map((c) => `<span class="to-qd-pill">${escapeHtml(c.value)} ${escapeHtml(c.label)}</span>`).join('');
      return `
        <div class="to-reading-card">
          <div class="to-reading-subject-bar">
            <div class="to-reading-subject-line">
              <span class="to-reading-subject">${escapeHtml(book.title)}</span>
              ${book.totalChapters ? `<span class="to-qd-pill">${t('共 {n} 章', { n: book.totalChapters })}</span>` : ''}
            </div>
          </div>
          <div class="to-reading-scroll">
            <div class="to-sender-card">
              <div class="to-sender-header">
                <div class="to-sender-left">
                  <div class="to-avatar-circle" style="background:${avatar.color}">${avatar.letter}</div>
                  <div class="to-sender-meta">
                    <div class="to-sender-name-row">
                      ${book.authorUrl ? `<a class="to-sender-name to-qd-link" href="${escapeHtml(book.authorUrl)}">${escapeHtml(author)}</a>` : `<span class="to-sender-name">${escapeHtml(author)}</span>`}
                      <span class="to-sender-email">&lt;author@qidian.mail&gt;</span>
                    </div>
                    <div class="to-recipient-row">
                      <span>${t('收件者:')}</span>
                      <span class="to-online-dot"></span>
                      <span>${escapeHtml(recipient)}</span>
                    </div>
                  </div>
                </div>
                <div class="to-sender-right">
                  <div class="to-mail-actions-row">
                    <button class="to-action-pill" data-action="compose-action" title="${escapeHtml(this.composeLabel())}">${ICONS.reply}</button>
                    ${book.authorUrl ? `<button class="to-action-pill" data-action="open-author" title="${t('作者')}">${ICONS.forward}</button>` : ''}
                    <button class="to-action-pill" data-action="mark-all-read" title="${t('全部標記為已讀取')}">${ICONS.markRead}</button>
                    <button class="to-action-pill" data-action="open-catalog" title="${t('目錄')}">${ICONS.list}</button>
                  </div>
                  <div class="to-sender-date">${escapeHtml(book.updateTime || '')}</div>
                </div>
              </div>
              <div class="to-email-body to-qd-body">
                <div class="to-qd-book">
                  ${book.cover ? `<img class="to-qd-cover" src="${escapeHtml(book.cover)}" alt="" referrerpolicy="no-referrer">` : ''}
                  <div class="to-qd-book-info">
                    ${tags.length ? `<div class="to-qd-tags">${tags.map((x) => `<span class="to-qd-pill">${escapeHtml(x)}</span>`).join('')}</div>` : ''}
                    ${counts ? `<div class="to-qd-tags">${counts}</div>` : ''}
                    <div class="to-qd-article to-qd-intro" lang="zh-Hant">${intro || `<p class="to-qd-para to-qd-muted">${t('（這本書沒有簡介）')}</p>`}</div>
                  </div>
                </div>
                ${book.latestChapter?.url ? `<div class="to-qd-latest">${t('最新章節')}: <a href="${escapeHtml(book.latestChapter.url)}">${escapeHtml(book.latestChapter.title)}</a></div>` : ''}
                <div class="to-thread-controls to-qd-nav">
                  ${this.navButton(readUrl, book.readUrl ? t('繼續閱讀') : t('開始閱讀'))}
                  ${this.navButton(book.firstChapterUrl, t('第一章'))}
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    buildBossReadingHtml(m) {
      const recipient = escapeHtml(I18N.setting('recipientName', this.settings.recipientName));
      return `
        <div class="to-reading-card">
          <div class="to-reading-subject-bar">
            <div class="to-reading-subject-line">
              <span class="to-reading-subject">${escapeHtml(m.subject)}</span>
            </div>
          </div>
          <div class="to-reading-scroll">
            <div class="to-sender-card">
              <div class="to-sender-header">
                <div class="to-sender-left">
                  <div class="to-avatar-circle" style="background:${escapeHtml(m.avatarColor || '#1b4d7a')}">${escapeHtml(m.avatarLetter || '?')}</div>
                  <div class="to-sender-meta">
                    <div class="to-sender-name-row">
                      <span class="to-sender-name">${escapeHtml(m.author)}</span>
                      <span class="to-sender-email">&lt;${escapeHtml(m.email || '')}&gt;</span>
                    </div>
                    <div class="to-recipient-row">
                      <span>${t('收件者:')}</span>
                      <span class="to-online-dot"></span>
                      <span>${recipient}</span>
                    </div>
                  </div>
                </div>
                <div class="to-sender-right">
                  <div class="to-mail-actions-row">
                    <button class="to-action-pill" title="${t('回覆')}">${ICONS.reply}</button>
                    <button class="to-action-pill" title="${t('轉寄')}">${ICONS.forward}</button>
                    <button class="to-action-pill" data-action="boss-toggle" title="${t('關閉 (Esc)')}">${ICONS.close}</button>
                  </div>
                  <div class="to-sender-date">${escapeHtml(m.fullTimeLabel || m.timeLabel || '')}</div>
                </div>
              </div>
              ${m.bodyHtml || ''}
            </div>
          </div>
        </div>
      `;
    }

    // ===== Overlays =====
    renderModal() {
      const slot = this.root.querySelector('#to-modal-slot');
      if (!slot) return;
      if (this.helpOpen) {
        slot.innerHTML = `
          <div class="to-modal-backdrop" data-action="close-modal">
            <div class="to-help-dialog">
              <h3>${t('鍵盤快速鍵與操作說明')}</h3>
              <div class="to-shortcut-list">
                <div class="to-shortcut-row"><span>${t('老闆鍵（切換為模擬工作郵件 / 返回）')}</span><span class="to-kbd">Esc</span></div>
                <div class="to-shortcut-row"><span>${t('上一封 / 下一封郵件')}</span><span class="to-kbd">↑ / ↓</span></div>
                <div class="to-shortcut-row"><span>${t('開啟選取的章節')}</span><span class="to-kbd">O / Enter</span></div>
                <div class="to-shortcut-row"><span>${t('搜尋章節')}</span><span class="to-kbd">/</span></div>
                <div class="to-shortcut-row"><span>${t('切換淺色／深色主題')}</span><span class="to-kbd">T</span></div>
                <div class="to-shortcut-row"><span>${t('拖曳欄位邊界調整寬度（按兩下重設）')}</span><span class="to-kbd">↔</span></div>
                <div class="to-shortcut-row"><span>${t('全站開關 Outlook 模式')}</span><span class="to-kbd">Alt + Shift + O</span></div>
              </div>
              <div style="text-align:right">
                <button class="to-outline-btn" data-action="close-modal">${t('知道了')}</button>
              </div>
            </div>
          </div>
        `;
        return;
      }
      slot.innerHTML = '';
    }

    renderDropdown() {
      const slot = this.root.querySelector('#to-dropdown-slot');
      if (!slot) return;
      if (!this.dropdown) {
        slot.innerHTML = '';
        return;
      }
      const { top, left, items } = this.dropdown;
      slot.innerHTML = `
        <div class="to-dropdown-menu">
          ${items.map((it, i) => `<button class="to-dropdown-item" data-dd-idx="${i}">${escapeHtml(it.label)}</button>`).join('')}
        </div>
      `;
      const menu = slot.querySelector('.to-dropdown-menu');
      menu.style.top = `${top}px`;
      menu.style.left = `${left}px`;
      slot.querySelectorAll('[data-dd-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.ddIdx);
          const item = items[idx];
          this.dropdown = null;
          this.renderDropdown();
          item?.onClick?.();
        });
      });
    }
  }

  window.TO_QIDIAN_UI = QidianUI;
})();
