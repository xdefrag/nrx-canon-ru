(function () {
  'use strict';

  var WIKI_HOST = /^([a-z]{2,3}(?:-[a-z]+)?)\.wikipedia\.org$/i;
  var SKIP_NS = /^(Special|File|Category|Portal|Help|Wikipedia|Talk|Template|Draft|Module|MediaWiki):/i;
  var cache = new Map();
  var pop = null;
  var showTimer = null;
  var hideTimer = null;
  var seq = 0;
  var current = null;

  function parseLink(link) {
    try {
      var u = new URL(link.href, location.href);
      var m = u.hostname.match(WIKI_HOST);
      if (!m) return null;
      var raw = u.pathname.split('/wiki/')[1];
      if (!raw) return null;
      var title = decodeURIComponent(raw).replace(/_/g, ' ');
      if (!title || SKIP_NS.test(title)) return null;
      return { lang: m[1].toLowerCase(), title: title };
    } catch (e) {
      return null;
    }
  }

  function apiUrl(info) {
    return 'https://' + info.lang + '.wikipedia.org/api/rest_v1/page/summary/' +
      encodeURIComponent(info.title.replace(/ /g, '_')) + '?redirect=true';
  }

  function load(info) {
    var key = info.lang + ':' + info.title;
    if (cache.has(key)) return cache.get(key);
    var p = fetch(apiUrl(info), { headers: { Accept: 'application/json' }, mode: 'cors' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !d.extract) return null;
        return {
          title: d.title || info.title,
          description: d.description || '',
          extract: d.extract,
          thumb: d.thumbnail && d.thumbnail.source ? d.thumbnail.source : '',
          url: d.content_urls && d.content_urls.desktop && d.content_urls.desktop.page
            ? d.content_urls.desktop.page : ''
        };
      })
      .catch(function () { return null; });
    cache.set(key, p);
    return p;
  }

  function makePop() {
    if (pop) return pop;
    pop = document.createElement('div');
    pop.className = 'wiki-preview';
    pop.setAttribute('role', 'tooltip');
    pop.hidden = true;
    pop.innerHTML =
      '<div class="wiki-preview-media" hidden><img alt="" loading="lazy"></div>' +
      '<div class="wiki-preview-text">' +
        '<div class="wiki-preview-title"></div>' +
        '<div class="wiki-preview-desc"></div>' +
        '<p class="wiki-preview-extract"></p>' +
        '<div class="wiki-preview-source">Википедия</div>' +
      '</div>';
    document.body.appendChild(pop);
    return pop;
  }

  function position(link) {
    if (!pop || pop.hidden) return;
    var r = link.getBoundingClientRect();
    var vw = document.documentElement.clientWidth;
    var vh = document.documentElement.clientHeight;
    var width = Math.min(380, vw - 24);
    pop.style.width = width + 'px';
    var h = pop.offsetHeight;
    var left = Math.max(12, Math.min(r.left, vw - width - 12));
    var top = r.top - h - 10;
    if (top < 12) top = r.bottom + 10;
    if (top + h > vh - 12) top = Math.max(12, vh - h - 12);
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
  }

  function show(link, info, data) {
    makePop();
    var media = pop.querySelector('.wiki-preview-media');
    var img = media.querySelector('img');
    pop.querySelector('.wiki-preview-title').textContent = data.title;
    pop.querySelector('.wiki-preview-desc').textContent = data.description;
    pop.querySelector('.wiki-preview-extract').textContent = data.extract;
    pop.querySelector('.wiki-preview-source').textContent = 'Википедия · ' + info.lang;
    if (data.thumb) {
      img.onload = function () { if (current === link) position(link); };
      img.src = data.thumb;
      img.alt = '';
      media.hidden = false;
    } else {
      img.onload = null;
      img.removeAttribute('src');
      media.hidden = true;
    }
    pop.hidden = false;
    current = link;
    requestAnimationFrame(function () { position(link); });
  }

  function hide() {
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    seq += 1;
    if (pop) pop.hidden = true;
    current = null;
  }

  function schedule(link) {
    var info = parseLink(link);
    if (!info) return;
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    var my = ++seq;
    showTimer = setTimeout(function () {
      load(info).then(function (data) {
        if (my !== seq || !data) return;
        show(link, info, data);
      });
    }, 260);
  }

  function init() {
    var links = document.querySelectorAll('.book-article a[href*="wikipedia.org/wiki/"]');
    Array.prototype.forEach.call(links, function (link) {
      if (!parseLink(link)) return;
      link.classList.add('wiki-preview-link');
      link.addEventListener('mouseenter', function () { schedule(link); });
      link.addEventListener('mouseleave', function () {
        hideTimer = setTimeout(hide, 120);
      });
      link.addEventListener('focus', function () { schedule(link); });
      link.addEventListener('blur', function () { hide(); });
    });
  }

  function reposition() {
    if (!pop || pop.hidden || !current) return;
    var r = current.getBoundingClientRect();
    if (r.bottom < 0 || r.top > document.documentElement.clientHeight) {
      pop.hidden = true;
      return;
    }
    position(current);
  }

  document.addEventListener('scroll', reposition, { passive: true });
  window.addEventListener('resize', reposition);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
