// Code viewer: syntax highlighting, real line numbers, clickable notes, call navigation and built-in popovers.
(function () {
  'use strict';
  var OA = window.OA;
  var C = window.OA_CONTENT;

  var KW = {
    csharp: 'using namespace class public private protected internal static readonly const new return if else foreach for while in var await async try catch finally throw is not and or null true false this base void bool int long double float string object out ref params get set lock typeof nameof default switch case break continue as record sealed partial override virtual abstract interface enum struct when char byte decimal yield',
    js: 'var let const function async await return if else for while try catch finally throw new null undefined true false typeof instanceof in of this break continue',
    razor: 'if else foreach var true false null new'
  };
  var KWSET = {};
  Object.keys(KW).forEach(function (k) { KWSET[k] = {}; KW[k].split(' ').forEach(function (w) { KWSET[k][w] = true; }); });

  // ------------------------------------------------------------------ Call resolution
  var byName = null;
  function nameIndex() {
    if (byName) return byName;
    byName = {};
    Object.keys(window.SOURCES.fns).forEach(function (id) {
      var f = window.SOURCES.fns[id];
      var m = /([A-Za-z_][A-Za-z0-9_]*)\(\)/.exec(f.name);
      if (!m) return;
      (byName[m[1]] = byName[m[1]] || []).push(id);
    });
    return byName;
  }
  OA.classifyCall = function (name, receiver, file) {
    var map = C.callMap || {};
    if (receiver && map[receiver + '.' + name]) return { type: 'custom', id: map[receiver + '.' + name] };
    if (receiver && C.builtins[receiver + '.' + name]) return { type: 'builtin', name: receiver + '.' + name };
    var ids = nameIndex()[name] || [];
    var sameFile = ids.filter(function (id) { return window.SOURCES.fns[id].file === file; });
    if (!receiver || receiver === 'this') {
      if (sameFile.length === 1) return { type: 'custom', id: sameFile[0] };
      if (ids.length === 1) return { type: 'custom', id: ids[0] };
    } else if (/^[A-Z]/.test(receiver) && ids.length === 1 && !C.builtins[name]) {
      return { type: 'custom', id: ids[0] };   // static call such as SupplierDocumentStorage.IsAllowed(...)
    }
    if (C.builtins[name]) return { type: 'builtin', name: name };
    return null;
  };

  // ------------------------------------------------------------------ Highlighter
  // Returns an array of HTML strings, one per input line.
  OA.highlight = function (lines, lang, file) {
    var kw = KWSET[lang] || KWSET.csharp;
    var inBlock = false;
    var out = [];
    lines.forEach(function (line) {
      var html = '';
      var i = 0;
      var prevIdent = null, prevWasDot = false, lastSig = '';
      var attrLine = lang === 'csharp' && /^\s*\[/.test(line);
      function push(cls, text) { html += cls ? '<span class="' + cls + '">' + OA.esc(text) + '</span>' : OA.esc(text); }
      while (i < line.length) {
        var rest = line.slice(i);
        var c = line[i];
        if (inBlock) {
          var endTok = lang === 'razor' ? '*@' : '*/';
          var e = rest.indexOf(endTok);
          if (e < 0) { push('tk-com', rest); i = line.length; break; }
          push('tk-com', rest.slice(0, e + 2)); i += e + 2; inBlock = false; continue;
        }
        if (lang === 'razor' && rest.indexOf('@*') === 0) { inBlock = true; continue; }
        if (lang !== 'razor' && rest.indexOf('/*') === 0) { inBlock = true; continue; }
        if (rest.indexOf('//') === 0 && (lang !== 'razor' || /^\s*\/\//.test(line))) { push('tk-com', rest); break; }
        if (lang === 'razor' && c === '<' && /^<\/?[A-Za-z]/.test(rest)) {
          var t = /^<\/?[A-Za-z][\w:-]*/.exec(rest)[0]; push('tk-tag', t); i += t.length; continue;
        }
        if (lang === 'razor' && c === '@') {
          var r = /^@[A-Za-z_][\w.]*|^@\(|^@\{|^@/.exec(rest)[0]; push('tk-razor', r); i += r.length; continue;
        }
        if (c === '"' || (c === "'" && lang !== 'razor') || c === '`' || ((c === '@' || c === '$') && (line[i + 1] === '"' || (line[i + 1] === '@' && line[i + 2] === '"') || (line[i + 1] === '$' && line[i + 2] === '"')))) {
          var j = i;
          var verbatim = false;
          while (line[j] === '@' || line[j] === '$') { if (line[j] === '@') verbatim = true; j++; }
          var q = line[j];
          j++;
          while (j < line.length) {
            if (!verbatim && line[j] === '\\') { j += 2; continue; }
            if (line[j] === q) { if (verbatim && line[j + 1] === q) { j += 2; continue; } break; }
            j++;
          }
          push('tk-str', line.slice(i, j + 1)); i = j + 1; lastSig = 'str'; prevIdent = null; prevWasDot = false; continue;
        }
        var num = /^\d[\d_]*(\.\d+)?[fFmMdDL]?/.exec(rest);
        if (num && !/[A-Za-z_]/.test(line[i - 1] || '')) { push('tk-num', num[0]); i += num[0].length; prevIdent = null; prevWasDot = false; continue; }
        var id = /^[A-Za-z_][A-Za-z0-9_]*/.exec(rest);
        if (id) {
          var word = id[0];
          var after = line.slice(i + word.length);
          var isCall = /^\s?\(/.test(after) && lastSig !== 'new';
          var receiver = prevWasDot ? prevIdent : null;
          if (kw[word]) {
            push('tk-kw', word); lastSig = word;
          } else if (isCall && lang !== 'razor') {
            var cls = OA.classifyCall(word, receiver, file);
            if (cls && cls.type === 'custom') html += '<span class="call-custom" data-fn="' + cls.id + '" title="دالة من مشروعنا: اضغط لفتحها">' + OA.esc(word) + '</span>';
            else if (cls && cls.type === 'builtin') html += '<span class="call-builtin" data-builtin="' + OA.esc(cls.name) + '" title="Built-in / Library: اضغط للشرح">' + OA.esc(word) + '</span>';
            else push('tk-fn', word);
            lastSig = 'id';
          } else if (attrLine && /^\s*$/.test(line.slice(0, i).replace(/[\[, ]/g, ''))) {
            push('tk-attr', word); lastSig = 'id';
          } else if (/^[A-Z]/.test(word) && lang !== 'razor') {
            push('tk-ty', word); lastSig = 'id';
          } else {
            push(null, word); lastSig = 'id';
          }
          prevIdent = word; prevWasDot = false; i += word.length; continue;
        }
        if (c === '.') { prevWasDot = true; push(null, c); i++; continue; }
        if (c === '?' && line[i + 1] === '.') { prevWasDot = true; push(null, '?.'); i += 2; continue; }
        if (c !== ' ' && c !== '\t') { prevWasDot = false; if (c !== '<' && c !== '>') prevIdent = null; lastSig = c; }
        push(null, c); i++;
      }
      out.push(html);
    });
    return out;
  };

  // ------------------------------------------------------------------ Popover for built-in calls
  var pop = null;
  OA.closePop = function () { if (pop) { pop.remove(); pop = null; } };
  OA.showBuiltin = function (name, anchor) {
    OA.closePop();
    var b = C.builtins[name];
    if (!b) return;
    pop = OA.h('div.pop', null, [
      '<button class="close" aria-label="إغلاق">✕</button>',
      '<h5>' + OA.esc(name) + '()</h5>',
      '<div class="org">' + OA.esc(b.org) + ' · <span class="badge ' + (b.kind === 'library' ? 'b-library' : 'b-builtin') + '">' + (b.kind === 'library' ? 'Third-party Library' : 'Built-in') + '</span></div>',
      b.io ? '<div class="io">' + OA.esc(b.io) + '</div>' : '',
      '<div>' + OA.md(b.desc) + '</div>',
      b.note ? '<div style="margin-top:6px;color:#ffcf9e">' + OA.md(b.note) + '</div>' : '',
      '<div style="margin-top:6px"><a href="#/builtin/' + encodeURIComponent(name) + '" style="color:#5eead4">كل الأماكن التي تُستدعى فيها ←</a></div>'
    ]);
    document.body.appendChild(pop);
    var r = anchor.getBoundingClientRect();
    var top = r.bottom + 8;
    if (top + pop.offsetHeight > window.innerHeight - 10) top = Math.max(10, r.top - pop.offsetHeight - 8);
    var left = Math.min(Math.max(10, r.left), window.innerWidth - pop.offsetWidth - 10);
    pop.style.top = top + 'px';
    pop.style.left = left + 'px';
    pop.querySelector('.close').addEventListener('click', OA.closePop);
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('.call-builtin');
    if (b) { e.stopPropagation(); OA.showBuiltin(b.getAttribute('data-builtin'), b); return; }
    var c = e.target.closest('.call-custom');
    if (c) { e.stopPropagation(); OA.openDrawer(c.getAttribute('data-fn')); return; }
    if (pop && !e.target.closest('.pop')) OA.closePop();
  }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { OA.closePop(); OA.closeDrawer(); } });

  // ------------------------------------------------------------------ Drawer: jump into a called function and back
  var stack = [];
  OA.openDrawer = function (id) {
    if (!OA.fn(id)) return;
    stack.push(id);
    renderDrawer();
  };
  OA.closeDrawer = function () {
    stack = [];
    var d = document.getElementById('drawer');
    if (d) { d.classList.remove('open'); document.getElementById('drawerBack').classList.remove('open'); }
  };
  function renderDrawer() {
    var d = document.getElementById('drawer');
    var id = stack[stack.length - 1];
    if (!id) { OA.closeDrawer(); return; }
    d.querySelector('.crumb').textContent = stack.map(function (s) { return OA.fn(s).name; }).join('  →  ');
    var back = d.querySelector('[data-back]');
    back.disabled = stack.length < 2;
    var body = d.querySelector('.drawer-body');
    body.innerHTML = '';
    body.appendChild(OA.renderFnDoc(id, { inDrawer: true }));
    body.scrollTop = 0;
    d.classList.add('open');
    document.getElementById('drawerBack').classList.add('open');
  }
  OA.drawerBack = function () { stack.pop(); renderDrawer(); };

  // ------------------------------------------------------------------ The viewer
  // opts: { fn, notes: [{m, n, t, syn}], stages: [{title, from, to}], exec, highlight: [lineNumbers], tall, title }
  OA.codeViewer = function (opts) {
    var f = OA.fn(opts.fn);
    var wrap = OA.h('div.cv-wrap');
    if (!f) { wrap.innerHTML = '<div class="callout limit">الكتلة <code>' + OA.esc(opts.fn) + '</code> غير موجودة في sources.js. شغّل <code>npm run extract</code>.</div>'; return wrap; }
    var file = window.SOURCES.files[f.file];
    var lines = file.lines.slice(f.start - 1, f.end);
    var htmlLines = OA.highlight(lines, f.lang, f.file);

    var notes = (opts.notes || []).map(function (n) {
      return { line: OA.resolveLine(opts.fn, n.m, n.n), t: n.t, syn: n.syn || [], m: n.m };
    }).filter(function (n) { return n.line; }).sort(function (a, b) { return a.line - b.line; });
    var noteByLine = {};
    notes.forEach(function (n) { noteByLine[n.line] = n; });

    var cv = OA.h('div.cv' + (opts.tall ? '.tall' : ''));
    var head = OA.h('div.cv-head', null, [
      '<span class="name">' + OA.esc(f.name) + '</span>',
      '<span class="path">' + OA.esc(f.file) + '</span>',
      '<span class="lines">lines ' + f.start + '–' + f.end + '</span>',
      '<span class="sp"></span>'
    ]);
    var copyBtn = OA.h('button', { type: 'button', text: 'Copy' });
    copyBtn.addEventListener('click', function () {
      var text = lines.join('\n');
      function done() { copyBtn.textContent = 'Copied ✓'; setTimeout(function () { copyBtn.textContent = 'Copy'; }, 1400); }
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
      else { fallbackCopy(text); done(); }
    });
    var fileBtn = OA.h('button', { type: 'button', text: 'Full file' });
    fileBtn.addEventListener('click', function () { location.hash = '#/file/' + encodeURIComponent(f.file) + '/' + f.sigLine; });
    head.appendChild(copyBtn);
    head.appendChild(fileBtn);
    cv.appendChild(head);

    var stagesBar = null;
    var stages = (opts.stages || []).map(function (s) {
      return { title: s.title, from: OA.resolveLine(opts.fn, s.from, s.fromN), to: OA.resolveLine(opts.fn, s.to, s.toN) };
    }).filter(function (s) { return s.from && s.to; });
    if (stages.length) {
      stagesBar = OA.h('div.cv-stages');
      var allBtn = OA.h('button.on', { type: 'button', text: 'الدالة كاملة' });
      stagesBar.appendChild(allBtn);
      stages.forEach(function (s, i) {
        stagesBar.appendChild(OA.h('button', { type: 'button', 'data-stage': i, text: (i + 1) + '. ' + s.title }));
      });
      cv.appendChild(stagesBar);
    }

    var body = OA.h('div.cv-body');
    var rows = [];
    htmlLines.forEach(function (h, k) {
      var ln = f.start + k;
      var row = OA.h('div.cv-line', { 'data-line': ln }, [
        '<span class="ln">' + ln + '</span><span class="tx">' + (h || ' ') + '</span>'
      ]);
      if (noteByLine[ln]) { row.classList.add('noted'); row.title = 'اضغط لقراءة شرح هذا السطر'; }
      if (opts.highlight && opts.highlight.indexOf(ln) >= 0) row.classList.add('hl');
      if (opts.exec === ln) row.classList.add('exec');
      body.appendChild(row);
      rows.push(row);
    });
    cv.appendChild(body);
    wrap.appendChild(cv);

    var panel = null;
    var current = -1;
    if (notes.length) {
      wrap.appendChild(OA.h('div.cv-legend', null, [
        '<span class="lg-n">سطر عليه شرح (' + notes.length + ')</span><span class="lg-c">استدعاء دالة كتبناها (اضغط للانتقال)</span><span class="lg-b">Built-in / Library (اضغط للشرح)</span>'
      ]));
      panel = OA.h('div.note-panel', null, '<div class="muted small">اضغط على أي سطر عليه نقطة برتقالية ●، أو استخدم الأزرار للتنقل بين الشروحات بالترتيب.</div>');
      var nav = OA.h('div.note-nav');
      var prev = OA.h('button.btn.sm', { type: 'button', text: '→ الشرح السابق' });
      var next = OA.h('button.btn.sm.primary', { type: 'button', text: 'الشرح التالي ←' });
      prev.addEventListener('click', function () { show(Math.max(0, current - 1)); });
      next.addEventListener('click', function () { show(Math.min(notes.length - 1, current + 1)); });
      nav.appendChild(next); nav.appendChild(prev);
      wrap.appendChild(panel);
      wrap.appendChild(nav);
    } else {
      wrap.appendChild(OA.h('div.cv-legend', null, '<span class="lg-c">استدعاء دالة كتبناها</span><span class="lg-b">Built-in / Library</span>'));
    }

    function show(index) {
      if (!notes.length) return;
      current = index;
      var n = notes[index];
      rows.forEach(function (r) { r.classList.remove('hl'); });
      var row = rows[n.line - f.start];
      row.classList.add('hl');
      var top = row.offsetTop - body.clientHeight / 3;
      body.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
      var lineText = file.lines[n.line - 1];
      panel.innerHTML = '<div class="where">' + OA.esc(f.file.split('/').pop()) + ' · line ' + n.line + ' · ' + (index + 1) + '/' + notes.length + '</div>' +
        '<pre>' + OA.esc(lineText.trim()) + '</pre>' + '<div>' + OA.md(n.t) + '</div>' +
        (n.syn.length ? '<div class="syn-chips"><span class="small muted">Syntax في هذا السطر:</span>' + n.syn.map(function (s) {
          return '<a href="#/syntax/' + encodeURIComponent(s) + '">' + OA.esc(s) + '</a>';
        }).join('') + '</div>' : '');
      if (opts.onNote) opts.onNote(n);
    }
    body.addEventListener('click', function (e) {
      if (e.target.closest('.call-custom, .call-builtin')) return;
      var row = e.target.closest('.cv-line.noted');
      if (!row) return;
      var ln = +row.getAttribute('data-line');
      for (var i = 0; i < notes.length; i++) if (notes[i].line === ln) { show(i); break; }
    });

    if (stagesBar) {
      stagesBar.addEventListener('click', function (e) {
        var b = e.target.closest('button');
        if (!b) return;
        stagesBar.querySelectorAll('button').forEach(function (x) { x.classList.remove('on'); });
        b.classList.add('on');
        var idx = b.getAttribute('data-stage');
        rows.forEach(function (r) { r.classList.remove('stage', 'dim'); });
        if (idx == null) return;
        var s = stages[+idx];
        rows.forEach(function (r, k) {
          var ln = f.start + k;
          if (ln >= s.from && ln <= s.to) r.classList.add('stage'); else r.classList.add('dim');
        });
        var first = rows[s.from - f.start];
        body.scrollTo({ top: Math.max(0, first.offsetTop - 20), behavior: 'smooth' });
        // Open the first note inside the stage.
        for (var i = 0; i < notes.length; i++) if (notes[i].line >= s.from && notes[i].line <= s.to) { show(i); break; }
      });
    }

    wrap.showNote = show;
    wrap.setExec = function (ln) {
      rows.forEach(function (r) { r.classList.remove('exec'); });
      var row = rows[ln - f.start];
      if (!row) return;
      row.classList.add('exec');
      var top = row.offsetTop - body.clientHeight / 3;
      body.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    };
    return wrap;
  };

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) { /* ignore */ }
    ta.remove();
  }
})();
