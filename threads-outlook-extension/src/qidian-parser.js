// Qidian (起點中文網) page scraper.
// Reads the book page (/book/<id>/) and the chapter page (/chapter/<id>/<chapterId>/)
// and returns plain data only. Uses structural cues (URLs, ids, link shapes) so
// Tailwind utility classes on Qidian's reader are not relied on.
(() => {
  'use strict';

  const BOOK_PATH = /^\/book\/(\d+)\/?$/;
  const CHAPTER_PATH = /^\/chapter\/(\d+)\/(\d+)\/?$/;

  const clean = (value) => String(value || '').replace(/\u200b/g, '').replace(/[ \t]+/g, ' ').trim();
  const textOf = (el) => clean(el?.textContent || '');

  function toAbs(href, base = location.href) {
    if (!href) return '';
    try {
      return new URL(href, base).href;
    } catch (_) {
      return '';
    }
  }

  function qidianOrigin() {
    return location.origin && /qidian\.com$/i.test(location.hostname) ? location.origin : 'https://www.qidian.com';
  }

  function detectPage(pathname = location.pathname) {
    if (CHAPTER_PATH.test(pathname)) return 'chapter';
    if (BOOK_PATH.test(pathname)) return 'book';
    return null;
  }

  function parseTitleAttribute(title) {
    const out = { date: null, dateText: '', words: null };
    const t = String(title || '');
    const dm = t.match(/首发时间[:：]\s*(\d{4}-\d{2}-\d{2}(?: \d{1,2}:\d{2}(?::\d{2})?)?)/);
    if (dm) {
      out.dateText = dm[1];
      const p = dm[1].match(/^(\d{4})-(\d{2})-(\d{2})(?: (\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
      if (p) out.date = new Date(+p[1], +p[2] - 1, +p[3], +(p[4] || 0), +(p[5] || 0), +(p[6] || 0)).getTime();
    }
    const wm = t.match(/章节字数[:：]\s*(\d+)/);
    if (wm) out.words = Number(wm[1]);
    return out;
  }

  function parseChineseDate(text) {
    const m = String(text || '').match(/(\d{4})年(\d{1,2})月(\d{1,2})日\s*(\d{1,2}):(\d{2})/);
    if (!m) return null;
    return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], 0, 0).getTime();
  }

  function parseCounts(root) {
    const box = root.querySelector('.book-info p.count, .book-info .count, p.count');
    if (!box) return [];
    const out = [];
    const ems = box.querySelectorAll('em');
    ems.forEach((em) => {
      const cite = em.nextElementSibling;
      out.push({ value: textOf(em), label: textOf(cite) });
    });
    return out.filter((c) => c.value);
  }

  function parseIntroLines(root) {
    const detail = root.querySelector('#book-intro-detail');
    if (detail) {
      const clone = detail.cloneNode(true);
      clone.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
      const lines = String(clone.textContent || '')
        .split(/\n+/)
        .map((line) => clean(line))
        .filter(Boolean);
      if (lines.length) return lines;
    }
    const short = textOf(root.querySelector('.book-info p.intro, .book-info .intro'));
    return short ? [short] : [];
  }

  function scrapeBookPage() {
    const m = location.pathname.match(BOOK_PATH);
    const bookId = m?.[1] || '';
    const qd = qidianOrigin();

    const titleEl = document.querySelector('#bookName') || document.querySelector('.book-info h1') || document.querySelector('h1');
    const title = textOf(titleEl);

    const coverEl = document.querySelector('#bookImg img, .book-detail-img img');
    const cover = coverEl ? toAbs(coverEl.getAttribute('src') || coverEl.currentSrc || '', location.href) : '';

    const authorEl = document.querySelector('.book-meta .author, .book-info .author');
    let author = textOf(authorEl).replace(/^作者\s*[:：]\s*/, '');
    const authorLink = document.querySelector('a.author[href*="/author/"], .book-info a[href*="my.qidian.com/author/"]');
    if (!author && authorLink) author = textOf(authorLink);
    const authorUrl = authorLink ? toAbs(authorLink.getAttribute('href')) : '';

    const attributes = Array.from(document.querySelectorAll('.book-attribute > *'))
      .filter((el) => !/dot/i.test(el.className || ''))
      .map((el) => textOf(el))
      .filter(Boolean);

    const latestEl = document.querySelector('.book-latest-chapter');
    const latestTitle = textOf(latestEl).replace(/^最新章节\s*[:：]\s*/, '');
    const latestUrl = latestEl ? toAbs(latestEl.getAttribute('href')) : '';

    const readEl = document.querySelector('#readBtn');
    const readUrl = readEl ? toAbs(readEl.getAttribute('href')) : '';
    const firstRaw = readEl?.dataset?.firstchapterjumpurl || readEl?.getAttribute('data-firstchapterjumpurl') || '';
    const firstChapterUrl = toAbs(firstRaw && !/^[a-z]+:/i.test(firstRaw) ? `https:${firstRaw}` : firstRaw) || '';
    const readLabel = textOf(readEl);

    const catalogUrl = `${qd}/book/${bookId}/`;
    const volumes = [];
    const volumeEls = document.querySelectorAll('#allCatalog .catalog-volume, #bookCatalogSection .catalog-volume');
    volumeEls.forEach((volEl, index) => {
      const nameEl = volEl.querySelector('.volume-name');
      let name = '';
      let meta = '';
      if (nameEl) {
        // <h3 class="volume-name">明月在天<span class="dot">·</span>共119章<span class="free"> 免费</span></h3>
        // The volume title is the leading text node; the rest is "共N章 免费".
        const textNodes = Array.from(nameEl.childNodes)
          .filter((n) => n.nodeType === 3)
          .map((n) => clean(n.textContent))
          .filter(Boolean);
        const headerText = textOf(nameEl);
        name = textNodes[0] || clean(headerText.split('·')[0]);
        // Whatever follows the title, minus the leading dot, is the meta text.
        meta = clean(headerText.slice(headerText.indexOf(name) + name.length)).replace(/^·\s*/, '');
      }
      meta = meta.replace(/\s+/g, ' ').trim();
      const chapters = [];
      const seen = new Set();
      volEl.querySelectorAll('a.chapter-name, li.chapter-item a[href*="/chapter/"]').forEach((a) => {
        const url = toAbs(a.getAttribute('href'));
        const cm = url.match(/\/chapter\/(\d+)\/(\d+)\/?/);
        if (!cm) return;
        const id = cm[2];
        if (seen.has(id)) return;
        seen.add(id);
        const parsed = parseTitleAttribute(a.getAttribute('title') || '');
        chapters.push({
          id,
          title: textOf(a),
          url,
          date: parsed.date,
          dateText: parsed.dateText,
          words: parsed.words
        });
      });
      volumes.push({
        id: `v${index}`,
        name: name || `#${index + 1}`,
        meta,
        chapters
      });
    });

    const allChapters = volumes.flatMap((v, vi) => v.chapters.map((c) => ({ ...c, volumeIndex: vi, volumeName: v.name })));
    let totalChapters = allChapters.length;
    const descMatch = textOf(document.querySelector('.catalog-header-desc')).match(/共\s*(\d+)\s*章/);
    if (descMatch) totalChapters = Number(descMatch[1]);

    const tags = Array.from(document.querySelectorAll('.all-label a')).map((a) => textOf(a)).filter(Boolean);

    return {
      kind: 'book',
      url: location.href,
      bookId,
      title,
      author,
      authorUrl,
      authorEmail: 'author@qidian.mail',
      cover,
      attributes,
      tags,
      introLines: parseIntroLines(document),
      counts: parseCounts(document),
      updateTime: textOf(document.querySelector('.update-time')).replace(/^更新时间\s*[:：]\s*/, ''),
      latestChapter: latestTitle ? { title: latestTitle, url: latestUrl } : null,
      readUrl,
      readLabel,
      firstChapterUrl: firstChapterUrl || allChapters[0]?.url || '',
      catalogUrl,
      totalChapters,
      volumes,
      chapters: allChapters
    };
  }

  function scrapeChapterPage() {
    const m = location.pathname.match(CHAPTER_PATH);
    let bookId = m?.[1] || '';
    let chapterId = m?.[2] || '';
    const qd = qidianOrigin();

    const reader = document.querySelector('#reader') || document.body;

    // Chapter title: the first h1 inside the reader; drop reader-side review counters.
    const h1 = reader.querySelector('h1.title') || reader.querySelector('h1');
    let title = '';
    if (h1) {
      const clone = h1.cloneNode(true);
      clone.querySelectorAll('.review').forEach((el) => el.remove());
      title = clean(clone.textContent);
    }

    const metaBox = h1?.parentElement || reader;
    const bookLink = Array.from(metaBox.querySelectorAll('a[href*="/book/"]')).find((a) => /\/book\/\d+/.test(a.getAttribute('href') || '')) ||
      reader.querySelector('a[href*="/book/"]');
    const authorLink = Array.from(metaBox.querySelectorAll('a[href*="my.qidian.com/author/"]'))[0] ||
      reader.querySelector('a[href*="my.qidian.com/author/"]');

    const bookUrlRaw = bookLink?.getAttribute('href') || '';
    if (!bookId) bookId = (bookUrlRaw.match(/\/book\/(\d+)/) || [])[1] || '';
    const bookUrl = `${qd}/book/${bookId}/`;

    const dateEl = metaBox.querySelector('.chapter-date, [class*="chapter-date"]');
    const dateText = textOf(dateEl);
    const timestamp = parseChineseDate(dateText);

    // Word count: the meta row shows "<digits> 字" (book link and author link come first).
    let words = null;
    const metaText = textOf(metaBox);
    const wm = metaText.match(/(\d[\d,]*)\s*字/);
    if (wm) words = Number(wm[1].replace(/,/g, ''));

    const mainEl = reader.querySelector(`main#c-${chapterId}, main[id^="c-"], main.content, main[data-type]`) ||
      document.querySelector(`main#c-${chapterId}, main[id^="c-"], main.content, main[data-type]`);
    if (mainEl) {
      const idMatch = (mainEl.id || '').match(/^c-(\d+)$/);
      if (!chapterId && idMatch) chapterId = idMatch[1];
    }

    const paragraphs = [];
    if (mainEl) {
      mainEl.querySelectorAll('p').forEach((p) => {
        const spans = p.querySelectorAll('.content-text');
        let text = '';
        if (spans.length) {
          text = Array.from(spans).map((s) => s.textContent || '').join('');
        } else {
          const clone = p.cloneNode(true);
          clone.querySelectorAll('.review').forEach((el) => el.remove());
          text = clone.textContent || '';
        }
        text = text.replace(/\u200b/g, '').replace(/\r/g, '').trim();
        if (text) paragraphs.push(text);
      });
    }

    const noteEl = document.querySelector('#r-authorSay .text-bo4, #r-authorSay .text-bo4 p');
    const authorNote = noteEl ? clean(noteEl.textContent) : '';

    const navAnchors = Array.from(reader.querySelectorAll('a.nav-btn, .nav-btn-group a'));
    const isChapterHref = (a) => /\/chapter\/\d+\/\d+/.test(a.getAttribute('href') || '');
    const pickNav = (label, fallbackIndex) => {
      const byText = navAnchors.find((a) => isChapterHref(a) && textOf(a).includes(label));
      if (byText) return toAbs(byText.getAttribute('href'));
      const candidates = navAnchors.filter(isChapterHref);
      const a = candidates[fallbackIndex < 0 ? candidates.length + fallbackIndex : fallbackIndex];
      return a ? toAbs(a.getAttribute('href')) : '';
    };

    let author = textOf(authorLink);
    if (!author && noteEl) {
      const who = textOf(document.querySelector('#r-authorSay span'));
      author = who.split('·')[0].trim();
    }

    const recommends = Array.from(document.querySelectorAll('#r-recommends a[href*="/book/"]'))
      .map((a) => ({ title: textOf(a), url: toAbs(a.getAttribute('href')) }))
      .filter((r) => r.title && r.url);

    return {
      kind: 'chapter',
      url: location.href,
      bookId,
      chapterId,
      title,
      bookTitle: textOf(bookLink),
      bookUrl,
      author,
      authorUrl: authorLink ? toAbs(authorLink.getAttribute('href')) : '',
      authorEmail: 'author@qidian.mail',
      words,
      dateText,
      timestamp,
      paragraphs,
      authorNote,
      prevUrl: pickNav('上一章', 0),
      nextUrl: pickNav('下一章', -1),
      catalogUrl: bookUrl,
      recommends
    };
  }

  function scrapePage() {
    const kind = detectPage();
    if (kind === 'chapter') return scrapeChapterPage();
    if (kind === 'book') return scrapeBookPage();
    return null;
  }

  window.TO_QIDIAN_PARSER = {
    detectPage,
    scrapePage,
    scrapeBookPage,
    scrapeChapterPage
  };
})();
