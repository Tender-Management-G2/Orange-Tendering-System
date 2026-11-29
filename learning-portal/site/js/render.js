// Lesson rendering, the A–H function template, call graph derived from the real code, and the basic pages.
(function () {
  'use strict';
  var OA = window.OA;
  var C = window.OA_CONTENT;
  var h = OA.h, md = OA.md, esc = OA.esc;

  // ------------------------------------------------------------------ Calls found in the real code
  var callCache = null;
  OA.callGraph = function () {
    if (callCache) return callCache;
    var callees = {}, callers = {};
    var re = /(?:([A-Za-z_]\w*)\s*(?:\?\.|\.))?([A-Za-z_]\w*)\s?\(/g;
    Object.keys(window.SOURCES.fns).forEach(function (id) {
      var f = window.SOURCES.fns[id];
      if (f.lang === 'razor') return;
      var lines = window.SOURCES.files[f.file].lines;
      callees[id] = callees[id] || [];
      for (var ln = f.sigLine + 1; ln <= f.end; ln++) {
        var text = lines[ln - 1];
        var trimmed = text.trim();
        if (trimmed.indexOf('//') === 0 || trimmed.indexOf('*') === 0) continue;
        var m;
        re.lastIndex = 0;
        while ((m = re.exec(text))) {
          var before = text.slice(0, m.index);
          if (/new\s+$/.test(before)) continue;
          var cls = OA.classifyCall(m[2], m[1] || null, f.file);
          if (!cls) continue;
          var key = cls.type === 'custom' ? cls.id : 'builtin:' + cls.name;
          if (cls.type === 'custom' && cls.id === id) continue;
          if (!callees[id].some(function (c) { return c.key === key; })) callees[id].push({ key: key, type: cls.type, id: cls.id, name: cls.name, line: ln });
          if (cls.type === 'custom') {
            callers[cls.id] = callers[cls.id] || [];
            if (!callers[cls.id].some(function (c) { return c.from === id && c.line === ln; })) callers[cls.id].push({ from: id, line: ln, via: 'call' });
          } else {
            callers[key] = callers[key] || [];
            callers[key].push({ from: id, line: ln, via: 'call' });
          }
        }
        (C.endpoints || []).forEach(function (ep) {
          if (text.indexOf(ep.match) >= 0) {
            callees[id].push({ key: 'http:' + ep.fn + ':' + ln, type: 'http', id: ep.fn, http: ep.http, line: ln });
            callers[ep.fn] = callers[ep.fn] || [];
            callers[ep.fn].push({ from: id, line: ln, via: 'http', http: ep.http });
          }
        });
      }
    });
    // Razor views post forms: link the markup to its handler.
    Object.keys(window.SOURCES.fns).forEach(function (id) {
      var f = window.SOURCES.fns[id];
      if (f.lang !== 'razor') return;
      var lines = window.SOURCES.files[f.file].lines;
      for (var ln = f.start; ln <= f.end; ln++) {
        (C.endpoints || []).forEach(function (ep) {
          if (lines[ln - 1].indexOf(ep.match) >= 0) {
            callees[id] = callees[id] || [];
            callees[id].push({ key: 'http:' + ep.fn + ':' + ln, type: 'http', id: ep.fn, http: ep.http, line: ln });
            callers[ep.fn] = callers[ep.fn] || [];
            callers[ep.fn].push({ from: id, line: ln, via: 'http', http: ep.http });
          }
        });
      }
    });
    callCache = { callees: callees, callers: callers };
    return callCache;
  };

  function fnLink(id, line) {
    var f = OA.fn(id);
    return '<a href="#/fn/' + encodeURIComponent(id) + '" class="inline-code">' + esc(f ? f.name : id) + '</a>' +
      (line ? ' <span class="muted small ltr">' + esc((f ? f.file.split('/').pop() : '') + ':' + line) + '</span>' : '');
  }
  OA.fnLink = fnLink;

  function originBadge(id) {
    var g = (C.graph && C.graph[id]) || {};
    var f = OA.fn(id);
    var layer = g.layer || (f && f.lang === 'js' ? 'browser' : 'server');
    var where = layer === 'browser' ? '<span class="badge b-browser">يعمل في المتصفح</span>' : '<span class="badge b-server">يعمل في السيرفر</span>';
    return '<span class="badge b-custom">Custom Project Logic</span> ' + where +
      (g.endpoint ? ' <span class="badge b-db ltr">' + esc(g.endpoint) + '</span>' : '');
  }

  // ------------------------------------------------------------------ The A–H template
  OA.renderFnDoc = function (id, opts) {
    opts = opts || {};
    var f = OA.fn(id);
    var d = C.fnDocs[id] || {};
    var box = h('article.fn-doc', { id: 'fn-' + id.replace(/\W/g, '_') });
    if (!f) { box.innerHTML = '<div class="sec">Unknown block ' + esc(id) + '</div>'; return box; }
    box.appendChild(h('header', null, [
      '<h3>' + esc(f.name) + '</h3>',
      '<span class="meta">' + esc(f.file) + ' : ' + f.start + '–' + f.end + '</span>',
      '<span>' + originBadge(id) + '</span>',
      opts.inDrawer ? '' : '<a class="btn sm" href="#/fn/' + encodeURIComponent(id) + '">صفحة الدالة</a>'
    ]));

    function sec(letter, title, content, extraClass) {
      if (!content) return;
      var s = h('section.sec' + (extraClass ? '.' + extraClass : ''));
      s.appendChild(h('h4', null, '<span class="L">' + letter + '</span>' + title));
      if (typeof content === 'string') s.insertAdjacentHTML('beforeend', content); else s.appendChild(content);
      box.appendChild(s);
    }

    // A. Idea
    var ideaHtml = '';
    if (d.idea) ideaHtml += '<p>' + md(d.idea) + '</p>';
    if (d.without) ideaHtml += '<div class="callout warn"><span class="ic">⚠</span><div><b>لو لم تكن موجودة:</b> ' + md(d.without) + '</div></div>';
    if (!ideaHtml) ideaHtml = '<p class="muted">دالة مساعدة صغيرة. اقرأ الكود والتعليق الموجود فوقها في الملف؛ ستجد من يستدعيها في القسم التالي.</p>';
    sec('A', 'فكرة الدالة قبل الكود', ideaHtml);

    // B. Callers: derived from the real code + hand-written context
    var graph = OA.callGraph();
    var callers = (graph.callers[id] || []);
    var bHtml = '';
    if (d.callers) bHtml += '<p>' + md(d.callers) + '</p>';
    if (callers.length) {
      bHtml += '<table class="t"><tr><th>من يستدعيها (مستخرج تلقائيًا من الكود الحالي)</th><th>الطريقة</th></tr>' + callers.map(function (c) {
        return '<tr><td>' + fnLink(c.from, c.line) + '</td><td>' + (c.via === 'http' ? '<span class="badge b-browser">HTTP</span> <code>' + esc(c.http) + '</code>' : 'استدعاء مباشر') + '</td></tr>';
      }).join('') + '</table>';
    } else if (!d.callers) {
      bHtml += '<p class="muted">لم يُعثر على مستدعٍ داخل الملفات المعروضة في الموقع (قد يستدعيها ASP.NET Core نفسه، مثل Handlers والـ Actions).</p>';
    }
    var callees = (graph.callees[id] || []);
    if (callees.length) {
      bHtml += '<details class="more"><summary>ما الذي تستدعيه هذه الدالة؟ (' + callees.length + ')</summary><div class="sec-badges">' + callees.map(function (c) {
        if (c.type === 'custom') return '<a class="gnode custom" href="#/fn/' + encodeURIComponent(c.id) + '">' + esc(OA.fn(c.id).name) + '</a>';
        if (c.type === 'http') return '<a class="gnode custom" href="#/fn/' + encodeURIComponent(c.id) + '">HTTP → ' + esc(c.http) + '</a>';
        var b = C.builtins[c.name] || {};
        return '<a class="gnode ' + (b.kind === 'library' ? 'library' : 'builtin') + '" href="#/builtin/' + encodeURIComponent(c.name) + '">' + esc(c.name) + '</a>';
      }).join(' ') + '</div></details>';
    }
    sec('B', 'من يستدعي الدالة؟', bHtml);

    // C + D. Original code with clickable notes
    var codeSec = h('div');
    codeSec.appendChild(h('p.small.muted', null, 'هذا هو الكود الأصلي كاملًا كما هو الآن على القرص، بأرقام الأسطر الحقيقية في Visual Studio. ' + (d.notes && d.notes.length ? 'الأسطر ذات النقطة البرتقالية عليها شرح مفصل (القسم D).' : '')));
    codeSec.appendChild(OA.codeViewer({ fn: id, notes: d.notes, stages: d.stages, tall: opts.inDrawer }));
    sec('C', 'الكود الأصلي + D. شرح أهم الأسطر والـ Syntax', codeSec, 'code-sec');

    // E. Variables before / after
    if (d.vars && d.vars.length) {
      var e = '';
      d.vars.forEach(function (v) {
        e += '<h5 style="margin:8px 0 4px">' + md(v.s) + '</h5><table class="t var-table"><tr><th>المتغير / الحقل</th><th>قبل</th><th>بعد</th><th>ملاحظة</th></tr>' +
          v.rows.map(function (r) {
            return '<tr><td class="ltr">' + esc(r[0]) + '</td><td class="ltr before">' + esc(r[1]) + '</td><td class="ltr after">' + esc(r[2]) + '</td><td>' + md(r[3] || '') + '</td></tr>';
          }).join('') + '</table>';
      });
      e += '<p class="small muted">القيم افتراضية للتعليم فقط (ليست بيانات حقيقية من قاعدة البيانات).</p>';
      sec('E', 'المتغيرات قبل التنفيذ وبعده', e);
    }
    if (d.next) sec('F', 'ماذا يحدث بعدها؟', '<p>' + md(d.next) + '</p>');
    if (d.fail && d.fail.length) {
      sec('G', 'ماذا يحدث عند الفشل؟', '<ul class="fail-list">' + d.fail.map(function (x) {
        return '<li><b class="cond">' + esc(x.c) + '</b><br>' + md(x.r) + '</li>';
      }).join('') + '</ul>');
    }
    if (d.viva) {
      var v = d.viva;
      sec('H', 'كيف أشرحها للجنة؟', '<div class="viva-box">' +
        (v.short ? '<h5>إجابة قصيرة (20–30 ثانية)</h5><div>' + md(v.short) + '</div>' : '') +
        (v.long ? '<h5>إجابة تفصيلية (1–2 دقيقة)</h5><div>' + md(v.long) + '</div>' : '') +
        (v.follow && v.follow.length ? '<h5>أسئلة متابعة محتملة</h5>' + v.follow.map(function (q) {
          return '<details><summary>' + md(q.q) + '</summary><div style="padding:4px 0 6px">' + md(q.a) + '</div></details>';
        }).join('') : '') + '</div>');
    }
    return box;
  };

  // ------------------------------------------------------------------ Flow stepper (story → execution order)
  OA.renderFlow = function (sec) {
    var box = h('div.card');
    if (sec.title) box.appendChild(h('h3', null, md(sec.title)));
    if (sec.intro) box.appendChild(h('p', null, md(sec.intro)));
    var flow = h('div.flow');
    var detail = h('div.flow-detail');
    var steps = sec.steps;
    var idx = -1;
    var layerName = { b: 'Browser', h: 'Handler / Controller', s: 'Service', f: 'Identity / EF Core', d: 'SQL Server', m: 'Server memory', n: 'Network / SMTP' };
    var layerClass = { b: 'browser', h: 'handler', s: 'service', f: 'framework', d: 'db', m: 'framework', n: 'service' };
    var els = steps.map(function (s, i) {
      var el = h('div.step.lay-' + (s.lay === 'm' ? 'f' : s.lay === 'n' ? 's' : s.lay), { tabindex: 0, role: 'button' }, [
        '<span class="lay lay-' + layerClass[s.lay] + '">' + (i + 1) + ' · ' + layerName[s.lay] + '</span>',
        '<span class="lbl">' + esc(s.lbl) + '</span>',
        s.txt ? '<span class="txt">' + md(s.txt) + '</span>' : ''
      ]);
      el.addEventListener('click', function () { go(i); });
      el.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(i); });
      flow.appendChild(el);
      return el;
    });
    var ctl = h('div.stepper-ctl');
    var prev = h('button.btn', { type: 'button', text: '→ Previous Step' });
    var next = h('button.btn.primary', { type: 'button', text: 'Next Step ←' });
    var replay = h('button.btn', { type: 'button', text: '↻ Replay' });
    var count = h('span.count');
    ctl.appendChild(next); ctl.appendChild(prev); ctl.appendChild(replay); ctl.appendChild(count);
    function go(i) {
      idx = i;
      els.forEach(function (el, k) { el.classList.toggle('on', k === i); el.classList.toggle('past', k < i); });
      var s = steps[i];
      detail.innerHTML = '<b>' + (i + 1) + '. <code>' + esc(s.lbl) + '</code></b><div>' + md(s.d || s.txt || '') + '</div>' +
        (s.fn ? '<div style="margin-top:6px"><a class="btn sm" href="#/fn/' + encodeURIComponent(s.fn) + '">افتح الكود الحقيقي: ' + esc(OA.fn(s.fn) ? OA.fn(s.fn).name : s.fn) + '</a></div>' : '');
      count.textContent = 'الخطوة ' + (i + 1) + ' من ' + steps.length;
      prev.disabled = i <= 0; next.disabled = i >= steps.length - 1;
    }
    prev.addEventListener('click', function () { if (idx > 0) go(idx - 1); });
    next.addEventListener('click', function () { go(Math.min(steps.length - 1, idx + 1)); });
    var timer = null;
    replay.addEventListener('click', function () {
      clearInterval(timer);
      go(0);
      timer = setInterval(function () { if (idx >= steps.length - 1) clearInterval(timer); else go(idx + 1); }, 1600);
    });
    box.appendChild(flow);
    box.appendChild(ctl);
    box.appendChild(detail);
    go(0);
    return box;
  };

  // ------------------------------------------------------------------ Quiz
  OA.renderQuiz = function (sec) {
    var box = h('div.card.quiz');
    box.appendChild(h('h3', null, sec.title || 'اختبار قصير: هل فهمت؟'));
    sec.qs.forEach(function (q, qi) {
      var qEl = h('div.q', null, '<h4>' + (qi + 1) + '. ' + md(q.q) + '</h4>');
      var opts = h('div.opts');
      q.o.forEach(function (o, oi) {
        var b = h('button', { type: 'button', html: md(o) });
        b.addEventListener('click', function () {
          if (qEl.classList.contains('answered')) return;
          qEl.classList.add('answered');
          b.classList.add(oi === q.a ? 'right' : 'wrong');
          opts.children[q.a].classList.add('right');
        });
        opts.appendChild(b);
      });
      qEl.appendChild(opts);
      qEl.appendChild(h('div.why', null, '<b>' + (q.a != null ? 'الشرح: ' : '') + '</b>' + md(q.why || '')));
      box.appendChild(qEl);
    });
    return box;
  };

  // ------------------------------------------------------------------ Sections
  OA.renderSection = function (sec) {
    switch (sec.t) {
      case 'story':
        return h('div.story', null, (sec.q ? '<div class="q">' + md(sec.q) + '</div>' : '') + (sec.h ? '<h2>' + md(sec.h) + '</h2>' : '') + md(sec.html));
      case 'text': {
        var c = h('div.card' + (sec.tech ? '.tech' : ''), null, (sec.h ? '<h2>' + md(sec.h) + (sec.tech ? '<span class="tech-tag">تفاصيل تقنية</span>' : '') + '</h2>' : '') + md(sec.html));
        return c;
      }
      case 'callout': {
        var icons = { info: 'ℹ', warn: '⚠', limit: '⛔', ok: '✓', key: '★' };
        return h('div.callout.' + (sec.kind || 'info') + (sec.tech ? '.tech' : ''), null, '<span class="ic">' + (icons[sec.kind] || 'ℹ') + '</span><div>' + md(sec.html) + '</div>');
      }
      case 'flow': return OA.renderFlow(sec);
      case 'fn': return OA.renderFnDoc(sec.id);
      case 'code': {
        var box = h('div.card' + (sec.tech ? '.tech' : ''));
        if (sec.h) box.appendChild(h('h3', null, md(sec.h)));
        if (sec.html) box.appendChild(h('div', null, md(sec.html)));
        box.appendChild(OA.codeViewer({ fn: sec.fn, notes: sec.notes || (C.fnDocs[sec.fn] && C.fnDocs[sec.fn].notes), stages: sec.stages }));
        if (sec.after) box.appendChild(h('div', null, md(sec.after)));
        return box;
      }
      case 'table': {
        var t = h('div.card' + (sec.tech ? '.tech' : ''));
        if (sec.h) t.appendChild(h('h3', null, md(sec.h)));
        if (sec.html) t.appendChild(h('div', null, md(sec.html)));
        t.appendChild(h('table.t', null, '<tr>' + sec.head.map(function (x) { return '<th>' + md(x) + '</th>'; }).join('') + '</tr>' +
          sec.rows.map(function (r) { return '<tr>' + r.map(function (x) { return '<td>' + md(x) + '</td>'; }).join('') + '</tr>'; }).join('')));
        if (sec.after) t.appendChild(h('div', null, md(sec.after)));
        return t;
      }
      case 'tiles': {
        var g = h('div.card');
        if (sec.h) g.appendChild(h('h3', null, md(sec.h)));
        if (sec.html) g.appendChild(h('div', null, md(sec.html)));
        g.appendChild(h('div.grid-' + (sec.cols || 2), null, sec.items.map(function (it) {
          return '<div class="tile"><h4>' + md(it.h) + '</h4><div>' + md(it.html) + '</div></div>';
        }).join('')));
        return g;
      }
      case 'widget': {
        var w = h('div.widget' + (sec.tech ? '.tech' : ''));
        w.appendChild(h('div.w-title', null, '<span class="tag">تفاعلي</span><h3>' + md(sec.h || '') + '</h3>'));
        if (sec.html) w.appendChild(h('div', null, md(sec.html)));
        var mount = h('div');
        w.appendChild(mount);
        if (OA.widgets[sec.w]) OA.widgets[sec.w](mount, sec.opts || {});
        else mount.innerHTML = '<div class="callout limit">Widget ' + esc(sec.w) + ' غير موجود.</div>';
        return w;
      }
      case 'sim': {
        var s = h('div.widget');
        s.appendChild(h('div.w-title', null, '<span class="tag">Execution Simulator</span><h3>' + md(sec.h || 'شاهد التنفيذ خطوة بخطوة') + '</h3>'));
        var m = h('div');
        s.appendChild(m);
        OA.mountSimulator(m, { only: sec.only, start: sec.start });
        return s;
      }
      case 'quiz': return OA.renderQuiz(sec);
      default: return h('div.card', null, md(sec.html || ''));
    }
  };

  // ------------------------------------------------------------------ Pages
  OA.pages.lesson = function (root, id) {
    var l = OA.lessonById(id);
    if (!l) { OA.pages.home(root); return; }
    var ch = OA.chapterOf(id);
    root.appendChild(h('div.lesson-head', null, [
      '<div class="crumbs">الفصل ' + ch.n + ' — ' + esc(ch.title) + '</div>',
      '<h1>' + md(l.title) + '</h1>',
      l.sub ? '<div class="lede">' + md(l.sub) + '</div>' : ''
    ]));
    l.sections.forEach(function (sec) { root.appendChild(OA.renderSection(sec)); });

    var doneBtn = h('button.btn.done-btn' + (OA.progress.isDone(id) ? '.ok' : '.primary'), { type: 'button', text: OA.progress.isDone(id) ? '✓ أنهيت هذا الدرس (اضغط للإلغاء)' : 'علِّم الدرس كمنتهٍ ✓' });
    doneBtn.addEventListener('click', function () { OA.progress.toggle(id); OA.route(); });
    root.appendChild(doneBtn);

    var all = OA.allLessons();
    var i = all.indexOf(l);
    var pager = h('div.pager');
    if (all[i - 1]) pager.appendChild(h('a', { href: '#/lesson/' + all[i - 1].id }, '<small>→ الدرس السابق</small>' + OA.bidi(esc(all[i - 1].title))));
    else pager.appendChild(h('span'));
    if (all[i + 1]) pager.appendChild(h('a.next', { href: '#/lesson/' + all[i + 1].id }, '<small>الدرس التالي ←</small>' + OA.bidi(esc(all[i + 1].title))));
    root.appendChild(pager);
  };

  OA.pages.fn = function (root, id) {
    var f = OA.fn(id);
    if (!f) { root.innerHTML = '<div class="card">Unknown function ' + esc(id) + '</div>'; return; }
    var lessons = OA.allLessons().filter(function (l) { return l.sections.some(function (s) { return s.fn === id || s.id === id; }); });
    root.appendChild(h('div.lesson-head', null, '<div class="crumbs"><a href="#/functions">فهرس الدوال</a></div><h1 class="ltr" style="text-align:right">' + esc(f.name) + '</h1>' +
      (lessons.length ? '<div class="lede">تُشرح هذه الدالة ضمن: ' + lessons.map(function (l) { return '<a href="#/lesson/' + l.id + '">' + esc(l.title) + '</a>'; }).join('، ') + '</div>' : '')));
    root.appendChild(OA.renderFnDoc(id));
  };

  OA.pages.file = function (root, arg) {
    var m = /^(.*?)(?:\/(\d+))?$/.exec(arg);
    var path = m[1], line = m[2] ? +m[2] : null;
    var file = window.SOURCES.files[path];
    if (!file) { root.innerHTML = '<div class="card">File not in the portal: ' + esc(path) + '</div>'; return; }
    root.className = 'content wide';
    var blocks = Object.keys(window.SOURCES.fns).filter(function (id) { return window.SOURCES.fns[id].file === path; });
    root.appendChild(h('div.lesson-head', null, '<div class="crumbs"><a href="#/sources">Source Inventory</a></div><h1 class="ltr" style="text-align:right">' + esc(path.split('/').pop()) + '</h1><div class="lede ltr" style="text-align:right">' + esc(path) + ' · ' + file.lines.length + ' lines · sha256 ' + file.sha256 + '</div>'));
    root.appendChild(h('div.card', null, '<b>الكتل المشروحة في هذا الملف:</b> ' + blocks.map(function (id) {
      var f = window.SOURCES.fns[id];
      return '<a class="gnode custom" href="#/fn/' + encodeURIComponent(id) + '">' + esc(f.name) + ' <small>' + f.start + '–' + f.end + '</small></a>';
    }).join(' ')));
    // Show the whole file as one block.
    var tempId = '__file__' + path;
    window.SOURCES.fns[tempId] = { id: tempId, name: path.split('/').pop(), file: path, lang: file.lang, start: 1, sigLine: 1, end: file.lines.length };
    var viewer = OA.codeViewer({ fn: tempId, highlight: line ? [line] : [] , tall: true });
    delete window.SOURCES.fns[tempId];
    root.appendChild(viewer);
    if (line) setTimeout(function () {
      var row = viewer.querySelector('[data-line="' + line + '"]');
      if (row) window.scrollTo({ top: row.getBoundingClientRect().top + window.scrollY - 140 });
    }, 60);
  };

  OA.pages.functions = function (root) {
    root.className = 'content wide';
    root.appendChild(h('div.lesson-head', null, '<h1>فهرس الدوال — كل ما يعرضه الموقع</h1><div class="lede">كل صف هنا مستخرج من الملفات الحالية على جهازك. أرقام الأسطر تُحسب من جديد عند تشغيل <code>npm run extract</code>، لذلك تطابق ما تراه في Visual Studio. استخدم البحث أعلى الصفحة (اختصار <span class="kbd">/</span>).</div>'));
    var filter = h('input', { type: 'search', placeholder: 'فلترة باسم الدالة أو الملف…', style: 'width:100%;padding:9px 12px;border-radius:10px;border:1px solid #e2e6ee;margin-bottom:10px;font-family:inherit' });
    root.appendChild(filter);
    var table = h('table.t.fn-index');
    function draw() {
      var q = filter.value.toLowerCase();
      var rows = Object.keys(window.SOURCES.fns).filter(function (id) {
        var f = window.SOURCES.fns[id];
        return !q || (f.name + ' ' + f.file).toLowerCase().indexOf(q) >= 0;
      }).map(function (id) {
        var f = window.SOURCES.fns[id];
        var d = C.fnDocs[id];
        var g = (C.graph && C.graph[id]) || {};
        return '<tr><td><a href="#/fn/' + encodeURIComponent(id) + '">' + esc(f.name) + '</a></td><td>' + esc(f.file.replace('Orange-Tendering-System/', '')) + '</td><td>' + f.start + '–' + f.end + '</td><td class="ar">' +
          (d && d.idea ? md(d.idea).replace(/<[^>]+>/g, '').slice(0, 110) + '…' : '<span class="muted">مرجع / دالة مساعدة</span>') + '</td><td class="ar">' + (d && d.notes ? d.notes.length + ' شرح' : '') + (g.endpoint ? ' <span class="badge b-db ltr">' + esc(g.endpoint) + '</span>' : '') + '</td></tr>';
      });
      table.innerHTML = '<tr><th>الدالة / الكتلة</th><th>الملف</th><th>الأسطر</th><th>الفكرة</th><th></th></tr>' + rows.join('');
    }
    filter.addEventListener('input', draw);
    draw();
    root.appendChild(h('div.card', null, table));
  };

  OA.pages.sources = function (root) {
    root.className = 'content wide';
    root.appendChild(h('div.lesson-head', null, '<h1>Source Inventory & Coverage Matrix</h1><div class="lede">الملفات التي قُرئت من القرص لبناء الموقع، وتاريخ آخر تعديل لها، وعدد الكتل المعروضة منها. الملف <code>site/data/sources.js</code> وُلِّد في <span class="ltr">' + esc(window.SOURCES.generatedAt) + '</span>.</div>'));
    var counts = {};
    Object.keys(window.SOURCES.fns).forEach(function (id) { var f = window.SOURCES.fns[id]; counts[f.file] = (counts[f.file] || 0) + 1; });
    var documented = {};
    Object.keys(C.fnDocs).forEach(function (id) { var f = OA.fn(id); if (f) documented[f.file] = (documented[f.file] || 0) + 1; });
    root.appendChild(h('div.card', null, '<table class="t fn-index"><tr><th>الملف</th><th>الأسطر</th><th>كتل معروضة</th><th>كتل مشروحة بالقالب A–H</th><th>آخر تعديل</th><th>sha256</th></tr>' +
      Object.keys(window.SOURCES.files).sort().map(function (p) {
        var fl = window.SOURCES.files[p];
        return '<tr><td><a href="#/file/' + encodeURIComponent(p) + '">' + esc(p) + '</a></td><td>' + fl.lines.length + '</td><td>' + (counts[p] || 0) + '</td><td>' + (documented[p] || 0) + '</td><td>' + esc(fl.modified.slice(0, 16).replace('T', ' ')) + '</td><td>' + fl.sha256 + '</td></tr>';
      }).join('') + '</table>'));
    root.appendChild(OA.renderSection({ t: 'callout', kind: 'info', html: 'لم يُضمَّن أي ملف إعدادات (`appsettings*.json`) أو User Secrets أو Connection Strings في الموقع. القيم الافتراضية للإعدادات (مثل `FaceMatchThreshold = 0.5`) تأتي من كود `BiometricOptions` نفسه. إذا كانت لديك User Secrets أو متغيرات بيئة تغيّر قسم `Biometric`، فالقيم الفعلية على جهازك قد تختلف.' }));
  };

  OA.pages.acceptance = function (root) {
    root.appendChild(h('div.lesson-head', null, '<h1>معايير القبول الأربعة عشر — أين تجد كل إجابة؟</h1><div class="lede">كل سؤال من أسئلة القبول له إجابة مختصرة هنا ورابط للدرس والكود الذي يثبتها.</div>'));
    (C.acceptance || []).forEach(function (a, i) {
      root.appendChild(h('div.card', null, '<h3>السؤال ' + (i + 1) + ': ' + md(a.q) + '</h3><p>' + md(a.a) + '</p><div class="ev-links">' + (a.links || []).map(function (x) {
        if (x.indexOf('lesson:') === 0) { var l = OA.lessonById(x.slice(7)); return '<a href="#/lesson/' + x.slice(7) + '" style="font-family:var(--font)">' + esc(l ? l.title : x) + '</a>'; }
        if (x.indexOf('page:') === 0) return '<a href="#/' + x.slice(5) + '" style="font-family:var(--font)">' + esc(x.slice(5)) + '</a>';
        var f = OA.fn(x); return '<a href="#/fn/' + encodeURIComponent(x) + '">' + esc(f ? f.name : x) + '</a>';
      }).join('') + '</div>'));
    });
  };

  OA.pages.home = function (root) {
    root.appendChild(h('div.home-hero', null, '<h1>Orange Auth Academy</h1><div class="sub">Learn the Real Code — From Registration to Face Authentication, Visualized from Your Real Project</div>' +
      '<p>هذا الموقع مبني من الكود الموجود الآن على جهازك في مشروع Orange Tendering System. كل سطر كود تراه هنا مقتبس من الملف الحقيقي، وكل رقم سطر محسوب تلقائيًا من القرص، فإذا فتحت الملف نفسه في Visual Studio ستجد السطر في المكان نفسه.</p>' +
      '<p>طريقة الدراسة المقترحة: اقرأ القصة أولًا ← شاهد مخطط التنفيذ بالأزرار Next Step ← افتح كل دالة وانقر على الأسطر البرتقالية ← جرّب المحاكاة ← اختبر نفسك ← راجع أسئلة اللجنة.</p>'));
    var grid = h('div.chap-cards');
    C.chapters.forEach(function (ch) {
      grid.appendChild(h('a.chap-card', { href: '#/lesson/' + ch.lessons[0] }, '<div class="n">Chapter ' + ch.n + '</div><h4>' + esc(ch.title) + '</h4><p>' + esc(ch.sub) + ' · ' + ch.lessons.length + ' دروس</p>'));
    });
    root.appendChild(h('div.card', null, [h('h2', null, 'مسار التعلم'), grid]));
    root.appendChild(OA.renderSection({ t: 'tiles', h: 'كيف تقرأ الألوان في الموقع؟', cols: 3, items: [
      { h: '<span class="badge b-custom">Custom Project Logic</span>', html: 'كود كتبه فريقنا: `FaceService`، `SupplierPreAuth`، `OnPostAsync` في Register… هذا ما ستُسأل عنه بالتفصيل. في الكود يظهر الاستدعاء بلون برتقالي مسطَّر، واضغط عليه لتنتقل إلى الدالة.' },
      { h: '<span class="badge b-builtin">Built-in Framework</span>', html: 'دوال جاهزة من ASP.NET Core Identity أو EF Core أو المتصفح: `FindByEmailAsync`، `SaveChangesAsync`، `getUserMedia`. تظهر بلون فيروزي منقّط؛ اضغطها لترى مدخلاتها ومخرجاتها.' },
      { h: '<span class="badge b-library">Third-party Library</span>', html: 'مكتبة face-api.js: هي من تكتشف الوجه وتحسب الـ Descriptor. نحن نستخدمها ولا نشرح رياضياتها الداخلية.' }
    ]}));
    root.appendChild(OA.renderSection({ t: 'tiles', h: 'ميزات الموقع', cols: 3, items: [
      { h: '▶ Execution Simulator', html: '[[page:sim|افتح المحاكي]]: اختر سيناريو (نجاح، رمز خاطئ، وجه غير مطابق…) وشاهد السطر المنفذ والرسم والقيم.' },
      { h: '⌘ Architecture Map', html: '[[page:arch|خريطة الطبقات]]: اضغط أي دالة لترى الملف والسطر ومن يستدعيها وما تكتبه في قاعدة البيانات.' },
      { h: '{} Syntax Academy', html: '[[page:syntax|كل مفهوم لغوي]] مرتبط بسطر حقيقي من المشروع: `await`، `?`، `??`، `[BindProperty]`، `fetch`…' },
      { h: '? Viva', html: '[[page:viva|أسئلة اللجنة]] بإجابة مبسطة وإجابة جاهزة للكلام وإجابة تقنية ودليل من الكود.' },
      { h: '⛨ Security', html: '[[page:security|الحدود الأمنية]] بأمانة: ما هو مطبق، وما ليس مطبقًا (مثل Liveness).' },
      { h: 'ƒ فهرس الدوال', html: '[[page:functions|كل دالة]] معروضة باسمها الحقيقي وأسطرها الحالية، ابحث عنها كما تراها في Visual Studio.' }
    ]}));
    root.appendChild(OA.renderSection({ t: 'callout', kind: 'key', html: 'زر <b>«إظهار التفاصيل التقنية»</b> في الأعلى يخفي أو يُظهر الأقسام المتقدمة فقط، ولا يحذف أي محتوى. تقدّمك يُحفظ في هذا المتصفح (localStorage).' }));
  };
})();
