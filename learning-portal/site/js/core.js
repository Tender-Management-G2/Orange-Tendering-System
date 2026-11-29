// Core: helpers, local progress, router, sidebar and search. No framework, no network calls.
(function () {
  'use strict';
  var OA = window.OA = window.OA || {};
  var C = window.OA_CONTENT;

  // ------------------------------------------------------------------ DOM helpers
  OA.esc = function (text) {
    return String(text == null ? '' : text).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  // h('div.card', {onclick: fn}, [children or html string])
  OA.h = function (spec, attrs, children) {
    var parts = spec.split('.');
    var node = document.createElement(parts[0] || 'div');
    if (parts.length > 1) node.className = parts.slice(1).join(' ');
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (k.indexOf('on') === 0 && typeof v === 'function') node.addEventListener(k.slice(2), v);
        else if (k === 'html') node.innerHTML = v;
        else if (k === 'text') node.textContent = v;
        else if (v !== false && v != null) node.setAttribute(k, v === true ? '' : v);
      });
    }
    if (children != null) {
      (Array.isArray(children) ? children : [children]).forEach(function (c) {
        if (c == null || c === false) return;
        if (typeof c === 'string') node.insertAdjacentHTML('beforeend', c);
        else node.appendChild(c);
      });
    }
    return node;
  };

  // Small inline markup used in content strings:  `code`  and  [[fn:Id|label]]  [[syn:term]]  [[lesson:id|label]]
  OA.md = function (text) {
    if (text == null) return '';
    var s = String(text);
    s = s.replace(/\[\[fn:([^\]|]+)(?:\|([^\]]+))?\]\]/g, function (_, id, label) {
      var f = window.SOURCES.fns[id];
      var name = label || (f ? f.name : id);
      return '<a href="#/fn/' + encodeURIComponent(id) + '" class="inline-code">' + OA.esc(name) + '</a>';
    });
    s = s.replace(/\[\[syn:((?:\[[^\]]*\]|[^\]|])+)(?:\|([^\]]+))?\]\]/g, function (_, term, label) {
      return '<a href="#/syntax/' + encodeURIComponent(term) + '" class="inline-code">' + OA.esc(label || term) + '</a>';
    });
    s = s.replace(/\[\[lesson:([^\]|]+)(?:\|([^\]]+))?\]\]/g, function (_, id, label) {
      var l = OA.lessonById(id);
      return '<a href="#/lesson/' + id + '">' + OA.esc(label || (l ? l.title : id)) + '</a>';
    });
    s = s.replace(/\[\[page:([^\]|]+)\|([^\]]+)\]\]/g, function (_, p, label) {
      return '<a href="#/' + p + '">' + label + '</a>';
    });
    s = s.replace(/`([^`]+)`/g, function (_, code) { return '<code>' + OA.esc(code) + '</code>'; });
    // Outside <code>: **bold**, and keep Latin names like OnPostAsync() left-to-right inside Arabic text.
    return s.split(/(<code[\s\S]*?<\/code>|<[^>]+>)/).map(function (part) {
      if (part.charAt(0) === '<') return part;
      return OA.bidi(part.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>'));
    }).join('');
  };
  OA.bidi = function (html) {
    return html.replace(/([A-Za-z_][\w.]*\(\)(?:\.[\w]+(?:\(\))?)*)/g, '<bdi dir="ltr">$1</bdi>');
  };

  OA.store = {
    get: function (key, fallback) {
      try { var v = window.localStorage.getItem('orangeAcademy.' + key); return v == null ? fallback : JSON.parse(v); }
      catch (e) { return fallback; }
    },
    set: function (key, value) {
      try { window.localStorage.setItem('orangeAcademy.' + key, JSON.stringify(value)); } catch (e) { /* private window */ }
    }
  };

  // ------------------------------------------------------------------ Content lookups
  OA.allLessons = function () {
    var list = [];
    C.chapters.forEach(function (ch) { ch.lessons.forEach(function (id) { var l = C.lessons[id]; if (l) list.push(l); }); });
    return list;
  };
  OA.lessonById = function (id) { return C.lessons[id] || null; };
  OA.chapterOf = function (lessonId) {
    for (var i = 0; i < C.chapters.length; i++) if (C.chapters[i].lessons.indexOf(lessonId) >= 0) return C.chapters[i];
    return null;
  };
  OA.fn = function (id) { return window.SOURCES.fns[id] || null; };
  OA.fnLines = function (id) {
    var f = OA.fn(id);
    if (!f) return [];
    return window.SOURCES.files[f.file].lines.slice(f.start - 1, f.end);
  };
  // Resolves a note's "m" (text on the line) to the real 1-based line number inside the block.
  OA.resolveLine = function (fnId, match, nth) {
    var f = OA.fn(fnId);
    if (!f) return null;
    var lines = window.SOURCES.files[f.file].lines;
    var count = 0;
    for (var i = f.start - 1; i < f.end; i++) {
      if (lines[i].indexOf(match) >= 0) {
        count++;
        if (count === (nth || 1)) return i + 1;
      }
    }
    return null;
  };

  // ------------------------------------------------------------------ Progress and settings
  OA.progress = {
    done: function () { return OA.store.get('done', {}); },
    isDone: function (id) { return !!OA.progress.done()[id]; },
    toggle: function (id) {
      var d = OA.progress.done();
      if (d[id]) delete d[id]; else d[id] = new Date().toISOString();
      OA.store.set('done', d);
      OA.renderSidebar();
    }
  };
  OA.applySettings = function () {
    var tech = OA.store.get('tech', true);
    document.body.classList.toggle('hide-tech', !tech);
    var box = document.getElementById('techToggle');
    if (box) box.checked = tech;
  };

  // ------------------------------------------------------------------ Sidebar
  var EXTRA_PAGES = [
    { group: 'أدوات تفاعلية', items: [
      ['sim', '▶', 'Execution Simulator', 'شاهد التنفيذ سطرًا بسطر'],
      ['arch', '⌘', 'Architecture Map', 'خريطة الطبقات و Call Graph'],
      ['db', '⛁', 'Database Visualizer', 'الجداول والعلاقات الحقيقية'],
      ['builtin', '◐', 'Built-in vs Our Code', 'ما كتبناه وما هو جاهز']
    ]},
    { group: 'مراجع', items: [
      ['syntax', '{}', 'Syntax Academy', 'C# · ASP.NET Core · JavaScript'],
      ['viva', '?', 'أسئلة لجنة المناقشة', 'Viva Preparation'],
      ['security', '⛨', 'Security & Limitations', 'ما هو مطبق فعلًا وما ليس مطبقًا'],
      ['functions', 'ƒ', 'فهرس الدوال', 'كل دالة معروضة ورقم سطرها الحالي'],
      ['acceptance', '✓', 'معايير القبول الـ14', 'أين تجد كل إجابة'],
      ['sources', '≡', 'Source Inventory', 'الملفات التي بُني منها الموقع']
    ]}
  ];

  OA.renderSidebar = function () {
    var nav = document.getElementById('nav');
    var route = location.hash || '#/home';
    var done = OA.progress.done();
    var all = OA.allLessons();
    var doneCount = all.filter(function (l) { return done[l.id]; }).length;
    document.querySelector('.progress-bar span').style.width = (all.length ? Math.round(100 * doneCount / all.length) : 0) + '%';
    document.querySelector('.progress-text').textContent = 'أنهيت ' + doneCount + ' من ' + all.length + ' درسًا';

    var html = '<div class="nav-group"><a href="#/home" class="' + (route === '#/home' ? 'active' : '') + '"><span class="num">⌂</span>البداية: كيف تستخدم الموقع</a></div>';
    html += '<div class="nav-group"><div class="nav-title">مسار التعلم</div>';
    C.chapters.forEach(function (ch) {
      var chDone = ch.lessons.every(function (id) { return done[id]; });
      var open = ch.lessons.some(function (id) { return route === '#/lesson/' + id; });
      html += '<a class="chapter-link ' + (chDone ? 'done' : '') + '" href="#/lesson/' + ch.lessons[0] + '"><span class="num">' + ch.n + '</span><span>' + OA.esc(ch.title) + '<span class="sub">' + OA.esc(ch.sub) + '</span></span></a>';
      if (open) {
        html += '<div class="lessons">';
        ch.lessons.forEach(function (id) {
          var l = C.lessons[id];
          if (!l) return;
          html += '<a href="#/lesson/' + id + '" class="' + (route === '#/lesson/' + id ? 'active ' : '') + (done[id] ? 'done' : '') + '">' + (done[id] ? '✓ ' : '') + OA.bidi(OA.esc(l.title)) + '</a>';
        });
        html += '</div>';
      }
    });
    html += '</div>';
    EXTRA_PAGES.forEach(function (g) {
      html += '<div class="nav-group"><div class="nav-title">' + g.group + '</div>';
      g.items.forEach(function (it) {
        var active = route.indexOf('#/' + it[0]) === 0;
        html += '<a href="#/' + it[0] + '" class="' + (active ? 'active' : '') + '"><span class="num">' + it[1] + '</span><span>' + it[2] + '<span class="sub">' + it[3] + '</span></span></a>';
      });
      html += '</div>';
    });
    nav.innerHTML = html;
  };

  // ------------------------------------------------------------------ Search
  var searchIndex = null;
  function buildIndex() {
    var items = [];
    OA.allLessons().forEach(function (l) {
      items.push({ kind: 'درس', title: l.title, where: l.sub || '', href: '#/lesson/' + l.id, text: (l.title + ' ' + (l.sub || '') + ' ' + (l.keywords || '')).toLowerCase() });
    });
    Object.keys(window.SOURCES.fns).forEach(function (id) {
      var f = window.SOURCES.fns[id];
      items.push({ kind: 'دالة', title: f.name, where: f.file.replace('Orange-Tendering-System/', '') + ':' + f.sigLine, href: '#/fn/' + encodeURIComponent(id), text: (f.name + ' ' + id + ' ' + f.file).toLowerCase() });
    });
    Object.keys(window.SOURCES.files).forEach(function (file) {
      items.push({ kind: 'ملف', title: file.split('/').pop(), where: file, href: '#/file/' + encodeURIComponent(file), text: file.toLowerCase() });
    });
    (C.syntax || []).forEach(function (s) {
      items.push({ kind: 'Syntax', title: s.term, where: s.cat, href: '#/syntax/' + encodeURIComponent(s.term), text: (s.term + ' ' + s.cat + ' ' + (s.def || '')).toLowerCase() });
    });
    (C.viva || []).forEach(function (v, i) {
      items.push({ kind: 'سؤال', title: v.q, where: v.topic, href: '#/viva/' + i, text: (v.q + ' ' + v.topic + ' ' + (v.simple || '')).toLowerCase() });
    });
    Object.keys(C.builtins || {}).forEach(function (name) {
      var b = C.builtins[name];
      items.push({ kind: 'Built-in', title: name, where: b.org, href: '#/builtin/' + encodeURIComponent(name), text: (name + ' ' + b.org + ' ' + b.desc).toLowerCase() });
    });
    return items;
  }
  OA.search = function (query) {
    if (!searchIndex) searchIndex = buildIndex();
    var q = query.trim().toLowerCase();
    if (!q) return [];
    var words = q.split(/\s+/);
    var scored = [];
    searchIndex.forEach(function (it) {
      var ok = words.every(function (w) { return it.text.indexOf(w) >= 0; });
      if (!ok) return;
      var score = it.title.toLowerCase().indexOf(q) === 0 ? 0 : it.title.toLowerCase().indexOf(q) >= 0 ? 1 : 2;
      scored.push([score, it]);
    });
    scored.sort(function (a, b) { return a[0] - b[0]; });
    return scored.slice(0, 40).map(function (x) { return x[1]; });
  };
  function setUpSearch() {
    var input = document.getElementById('searchInput');
    var box = document.getElementById('searchResults');
    var sel = -1;
    function render() {
      var results = OA.search(input.value);
      sel = -1;
      if (!input.value.trim()) { box.classList.remove('open'); return; }
      box.innerHTML = results.length ? results.map(function (r) {
        return '<a href="' + r.href + '"><span class="kind">' + r.kind + '</span>' + OA.esc(r.title) + '<span class="where">' + OA.esc(r.where) + '</span></a>';
      }).join('') : '<a>لا توجد نتائج. جرّب اسم دالة مثل <code>EnrollAsync</code> أو مصطلحًا مثل <code>await</code>.</a>';
      box.classList.add('open');
    }
    input.addEventListener('input', render);
    input.addEventListener('focus', render);
    input.addEventListener('keydown', function (e) {
      var links = box.querySelectorAll('a[href]');
      if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, links.length - 1); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); e.preventDefault(); }
      else if (e.key === 'Enter') { var t = links[sel >= 0 ? sel : 0]; if (t) { location.hash = t.getAttribute('href'); box.classList.remove('open'); input.blur(); } return; }
      else if (e.key === 'Escape') { box.classList.remove('open'); input.blur(); return; }
      links.forEach(function (a, i) { a.classList.toggle('sel', i === sel); });
    });
    document.addEventListener('click', function (e) {
      if (!e.target.closest('.search')) box.classList.remove('open');
      else if (e.target.closest('.search-results a[href]')) box.classList.remove('open');
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') { e.preventDefault(); input.focus(); }
    });
  }

  // ------------------------------------------------------------------ Router
  OA.pages = OA.pages || {};
  OA.route = function () {
    var hash = location.hash || '#/home';
    var parts = hash.replace(/^#\//, '').split('/');
    var page = parts[0] || 'home';
    var arg = parts.slice(1).map(decodeURIComponent).join('/');
    var content = document.getElementById('content');
    content.innerHTML = '';
    content.className = 'content';
    OA.closeDrawer && OA.closeDrawer();
    OA.closePop && OA.closePop();
    var render = OA.pages[page] || OA.pages.home;
    try {
      render(content, arg);
    } catch (e) {
      console.error(e);
      content.innerHTML = '<div class="card"><h2>تعذّر عرض هذه الصفحة</h2><pre class="ltr-block">' + OA.esc(e.stack || e) + '</pre></div>';
    }
    OA.renderSidebar();
    if (!/^#\/(syntax|viva)\//.test(hash)) window.scrollTo(0, 0);
  };

  OA.start = function () {
    OA.applySettings();
    document.getElementById('techToggle').addEventListener('change', function (e) {
      OA.store.set('tech', e.target.checked);
      OA.applySettings();
    });
    setUpSearch();
    window.addEventListener('hashchange', OA.route);
    OA.route();
  };
})();
