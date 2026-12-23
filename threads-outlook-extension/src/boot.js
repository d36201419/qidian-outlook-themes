// Runs at document_start, before Threads paints anything.
// Synchronously marks <html> so outlook.css can cover the page immediately,
// instead of waiting for document_idle + async chrome.storage.
(() => {
  'use strict';

  const BOOT_KEY = 'to-outlook-boot';
  const root = document.documentElement;

  // Qidian shares its match pattern with catalog / auxiliary pages, but only a
  // book home (/book/<id>/) and a chapter reader (/chapter/<id>/<chapterId>/)
  // are reskinned. Everything else must stay untouched from the first frame.
  const isQidian = /(^|\.)qidian\.com$/i.test(location.hostname);
  if (isQidian) {
    const p = location.pathname;
    if (!/^\/book\/\d+\/?$/.test(p) && !/^\/chapter\/\d+\/\d+\/?$/.test(p)) return;
  }

  // Qidian defaults to the Outlook light palette; Threads defaults to dark Outlook.
  let cache = { enabled: true, disguiseTab: true, theme: isQidian ? 'outlook-light' : 'outlook', language: 'auto' };
  try {
    const stored = JSON.parse(localStorage.getItem(BOOT_KEY));
    if (stored) {
      cache = {
        enabled: stored.enabled !== false,
        disguiseTab: stored.disguiseTab !== false,
        theme: ['gmail', 'outlook-light'].includes(stored.theme) ? stored.theme : 'outlook',
        language: typeof stored.language === 'string' ? stored.language : 'auto'
      };
      // Older Qidian builds could cache 'gmail'; Qidian is Outlook-only now, so
      // fall back to its light Outlook default instead of the Gmail shell.
      if (isQidian && cache.theme === 'gmail') cache.theme = 'outlook-light';
      if (isQidian && stored.theme !== cache.theme) {
        localStorage.setItem(BOOT_KEY, JSON.stringify(cache));
      } else if (Object.hasOwn(stored, 'tabTitle')) {
        localStorage.setItem(BOOT_KEY, JSON.stringify(cache));
      }
    }
  } catch (_) {}

  window.TO_I18N?.setLanguage(cache.language);
  if (!cache.enabled) return;

  root.classList.add('to-outlook-boot');
  if (cache.theme === 'gmail') root.classList.add('to-theme-gmail');
  if (cache.theme === 'outlook-light') root.classList.add('to-theme-outlook-light');

  // Keep the tab title disguised from the very first frame until content.js takes over.
  if (cache.disguiseTab) {
    const title = cache.theme === 'gmail' ? 'Inbox - Gmail' : (window.TO_I18N?.t('郵件 - Outlook') || '郵件 - Outlook');
    window.TO_BOOT_TITLE = title;
    const enforce = () => {
      if (document.title !== title) {
        if (document.title) window.TO_ORIGINAL_TITLE = document.title;
        document.title = title;
      }
    };
    const mo = new MutationObserver(() => {
      if (!root.classList.contains('to-outlook-boot')) {
        mo.disconnect();
        return;
      }
      enforce();
    });
    mo.observe(root, { childList: true, subtree: true, characterData: true });
    enforce();
  }

  // Failsafe: if content.js never activates (error / extension reloaded),
  // don't leave the user staring at a blank overlay forever.
  setTimeout(() => {
    if (!root.classList.contains('to-outlook-active')) {
      root.classList.remove('to-outlook-boot', 'to-theme-gmail', 'to-theme-outlook-light', 'to-messages-view');
    }
  }, 10000);
})();
