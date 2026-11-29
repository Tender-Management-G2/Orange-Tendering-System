// Reference pages: simulator, architecture map, database, built-in vs ours, syntax, viva, security.
(function () {
  'use strict';
  var OA = window.OA;
  var C = window.OA_CONTENT;
  var h = OA.h, md = OA.md, esc = OA.esc;

  function head(root, title, lede) { root.appendChild(h('div.lesson-head', null, '<h1>' + title + '</h1>' + (lede ? '<div class="lede">' + md(lede) + '</div>' : ''))); }
  function evLinks(ev) {
    return '<div class="ev-links">' + (ev || []).map(function (x) {
      var f = OA.fn(x.fn), ln = OA.resolveLine(x.fn, x.m, x.n);
      return '<a href="#/file/' + encodeURIComponent(f.file) + '/' + ln + '" title="' + esc(x.m) + '">' + esc(f.file.split('/').pop()) + ':' + ln + '</a>';
    }).join('') + '</div>';
  }
  OA.evLinks = evLinks;

  // ------------------------------------------------------------------ Simulator
  OA.pages.sim = function (root) {
    root.className = 'content wide';
    head(root, 'Execution Simulator', 'اختر سيناريو ثم اضغط **Next**. اليسار: الكود الحقيقي والسطر المنفذ. الوسط: من يعمل الآن (المتصفح / السيرفر / الخدمة / قاعدة البيانات) وما تغيّر في البيانات. اليمين: المتغيرات والطلب والاستجابة والـ Cookies. القيم افتراضية؛ لا يُرسل أي طلب حقيقي.');
    var m = h('div.widget');
    root.appendChild(m);
    OA.mountSimulator(m, {});
  };

  // ------------------------------------------------------------------ Architecture map
  var LAYERS = [
    ['view', 'Razor Page / HTML (generated on the server, shown in the browser)', 'lay-browser'],
    ['browser', 'JavaScript (browser)', 'lay-browser'],
    ['handler', 'Razor Page Handler (server)', 'lay-handler'],
    ['controller', 'MVC Controller Action (server)', 'lay-handler'],
    ['middleware', 'Middleware (server, every request)', 'lay-handler'],
    ['service', 'Service (server)', 'lay-service'],
    ['infra', 'Infrastructure: memory, throttle (server)', 'lay-service'],
    ['framework', 'ASP.NET Identity / EF Core / Browser APIs / face-api.js', 'lay-framework'],
    ['db', 'SQL Server tables', 'lay-db']
  ];
  function layerOf(id) {
    var g = C.graph[id];
    if (g && g.layer) return g.layer;
    var f = OA.fn(id);
    if (f.lang === 'razor') return 'view';
    if (f.lang === 'js') return 'browser';
    if (/^Ctl\./.test(id)) return 'controller';
    if (/^(Register|Verify|Pending|Login)\./.test(id)) return 'handler';
    if (/^(Challenge|Throttle|Infra)\./.test(id)) return 'infra';
    if (/^(Gate|Access)\./.test(id)) return 'middleware';
    if (/^(Face|Sign|PreAuth|Storage|Smtp|Review|Admin)\./.test(id)) return 'service';
    return null;
  }
  OA.pages.arch = function (root, arg) {
    root.className = 'content wide';
    head(root, 'Interactive Architecture Map', 'كل عقدة = دالة حقيقية. اضغط على دالة لترى مصدرها، ومن يستدعيها، وما تستدعيه، والـ Endpoint، وأين تعمل، وما تقرؤه أو تكتبه. الاتصالات مستخرجة من الكود الحالي. اختر «Call Graph» لترى السلسلة كاملة.');
    var graph = OA.callGraph();
    var wrap = h('div.arch');
    var left = h('div.layers');
    var detail = h('div.arch-detail');
    wrap.appendChild(left); wrap.appendChild(detail);
    var quick = h('div.btn-row', null, '<span class="small muted" style="align-self:center">سلاسل جاهزة:</span>');
    [['bio.enrollFace', 'enrollFace() → FaceTemplates'], ['login.startIdentityStep', 'Face Login'], ['Ctl.FaceLogin', 'FaceLogin() → Cookie'], ['regjs.onRegistrationSubmit', 'Register'], ['login.signInWithPasswordOnPage', 'Password Login']].forEach(function (q) {
      var b = h('button.btn.sm', { type: 'button', text: q[1] });
      b.addEventListener('click', function () { select(q[0], true); });
      quick.appendChild(b);
    });
    root.appendChild(quick);
    root.appendChild(wrap);
    var nodeEls = {};
    LAYERS.forEach(function (L) {
      var ids = Object.keys(window.SOURCES.fns).filter(function (id) { return layerOf(id) === L[0]; });
      if (L[0] === 'framework') {
        var box = h('div.layer', null, '<div class="lt ' + L[2] + '">' + L[1] + '</div>');
        var nodes = h('div.nodes');
        var used = {};
        Object.keys(graph.callees).forEach(function (k) { graph.callees[k].forEach(function (c) { if (c.type === 'builtin') used[c.name] = true; }); });
        Object.keys(used).sort().forEach(function (name) {
          var b = C.builtins[name] || {};
          var el = h('a.gnode.' + (b.kind === 'library' ? 'library' : 'builtin'), { href: '#/builtin/' + encodeURIComponent(name), text: name });
          nodeEls['builtin:' + name] = el;
          nodes.appendChild(el);
        });
        box.appendChild(nodes); left.appendChild(box); return;
      }
      if (L[0] === 'db') {
        left.appendChild(h('div.layer', null, '<div class="lt ' + L[2] + '">' + L[1] + '</div><div class="nodes">' + ['Suppliers', 'AspNetUsers', 'AspNetUserRoles', 'Documents', 'AuditLogs', 'Notifications', 'FaceTemplates'].map(function (t) { return '<a class="gnode builtin" href="#/db">' + t + '</a>'; }).join('') + '</div>'));
        return;
      }
      if (!ids.length) return;
      var box2 = h('div.layer', null, '<div class="lt ' + L[2] + '">' + L[1] + '</div>');
      var nodes2 = h('div.nodes');
      ids.forEach(function (id) {
        var f = OA.fn(id);
        var el = h('button.gnode.custom', { type: 'button', text: f.name.replace(/^.*?\./, '').replace(' (', ' ·(').slice(0, 46) });
        el.title = f.name;
        el.addEventListener('click', function () { select(id, false); });
        nodeEls[id] = el;
        nodes2.appendChild(el);
      });
      box2.appendChild(nodes2); left.appendChild(box2);
    });

    function chainOf(id) {
      var set = {}, order = [];
      (function walk(x, d) {
        if (set[x] || d > 7) return;
        set[x] = true; order.push(x);
        (graph.callees[x] || []).forEach(function (c) { if (c.type === 'custom' || c.type === 'http') walk(c.id, d + 1); else set['builtin:' + c.name] = true; });
      })(id, 0);
      return set;
    }
    function select(id, chain) {
      Object.keys(nodeEls).forEach(function (k) { nodeEls[k].classList.remove('sel', 'chain', 'dim'); });
      var set = chain ? chainOf(id) : null;
      if (set) Object.keys(nodeEls).forEach(function (k) { if (set[k]) nodeEls[k].classList.add('chain'); else nodeEls[k].classList.add('dim'); });
      if (nodeEls[id]) nodeEls[id].classList.add('sel');
      var f = OA.fn(id), g = C.graph[id] || {}, d = C.fnDocs[id] || {};
      var layer = layerOf(id);
      var where = layer === 'browser' || layer === 'view' ? 'المتصفح' + (layer === 'view' ? ' (HTML يولّده السيرفر)' : '') : 'السيرفر';
      var callers = graph.callers[id] || [], callees = graph.callees[id] || [];
      detail.innerHTML = '';
      var card = h('div.card');
      card.innerHTML = '<h3 class="ltr" style="text-align:right">' + esc(f.name) + '</h3>' +
        '<table class="t"><tr><th>الملف</th><td class="ltr">' + esc(f.file) + ' : ' + f.start + '–' + f.end + '</td></tr>' +
        '<tr><th>المصدر</th><td><span class="badge b-custom">Custom Project Logic</span></td></tr>' +
        '<tr><th>يعمل في</th><td>' + where + '</td></tr>' +
        (g.endpoint ? '<tr><th>Endpoint</th><td class="ltr"><code>' + esc(g.endpoint) + '</code></td></tr>' : '') +
        '<tr><th>تأثيرات</th><td>' + (g.effects ? g.effects.map(function (x) { return '<span class="badge b-db ltr" style="margin:2px">' + esc(x) + '</span>'; }).join(' ') : '<span class="muted">—</span>') + '</td></tr>' +
        '<tr><th>من يستدعيها</th><td>' + (callers.length ? callers.map(function (c) { return OA.fnLink(c.from, c.line) + (c.via === 'http' ? ' <span class="badge b-browser">HTTP</span>' : ''); }).join('<br>') : '<span class="muted">ASP.NET Core / الحدث في الصفحة</span>') + '</td></tr>' +
        '<tr><th>تستدعي</th><td>' + (callees.length ? callees.map(function (c) {
          if (c.type === 'custom') return OA.fnLink(c.id);
          if (c.type === 'http') return '<span class="badge b-browser">HTTP</span> ' + OA.fnLink(c.id);
          return '<a class="gnode ' + ((C.builtins[c.name] || {}).kind === 'library' ? 'library' : 'builtin') + '" href="#/builtin/' + encodeURIComponent(c.name) + '">' + esc(c.name) + '</a>';
        }).join(' ') : '—') + '</td></tr></table>' +
        (d.idea ? '<p>' + md(d.idea) + '</p>' : '');
      var bRow = h('div.btn-row');
      var chainBtn = h('button.btn.primary', { type: 'button', text: 'Call Graph من هنا' });
      chainBtn.addEventListener('click', function () { select(id, true); });
      bRow.appendChild(chainBtn);
      bRow.appendChild(h('a.btn', { href: '#/fn/' + encodeURIComponent(id), text: 'افتح الدرس والكود' }));
      card.appendChild(bRow);
      if (chain) {
        var cc = h('div');
        OA.widgets.callChain(cc, { root: id });
        card.appendChild(cc);
      }
      detail.appendChild(card);
    }
    detail.appendChild(h('div.card', null, '<p class="muted">اختر دالة من اليسار، أو سلسلة جاهزة من الأعلى.</p><p class="small">' + md('الألوان: <span class="badge b-custom">كودنا</span> <span class="badge b-builtin">Built-in</span> <span class="badge b-library">face-api.js</span>. الطبقات من الأعلى (المتصفح) إلى الأسفل (SQL Server).') + '</p>'));
    if (arg) select(arg, true);
  };

  // ------------------------------------------------------------------ Database visualizer
  OA.pages.db = function (root) {
    root.className = 'content wide';
    head(root, 'Database Visualizer', 'الجداول والأعمدة مأخوذة من الكلاسات الحالية (`ApplicationUser`, `Supplier`, `Document`, `AuditLog`, `FaceTemplate`) ومن Identity. الصفوف المعروضة في كل رحلة افتراضية للتعليم. أي SQL هنا: **Illustrative SQL — not the exact SQL generated by EF Core**.');
    var w = h('div.widget'); w.appendChild(h('div.w-title', null, '<span class="tag">Schema</span><h3>العلاقات</h3>')); var m = h('div'); w.appendChild(m); OA.widgets.schema(m); root.appendChild(w);
    var tabs = h('div.filters'); var out = h('div.widget');
    [['register', 'بعد Registration'], ['otp', 'بعد OTP'], ['enroll', 'بعد Face Enrollment'], ['login', 'أثناء Face Login']].forEach(function (t, i) {
      var b = h('button', { type: 'button', text: t[1] });
      b.addEventListener('click', function () { tabs.querySelectorAll('button').forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); show(t[0]); });
      tabs.appendChild(b); if (i === 0) b.classList.add('on');
    });
    root.appendChild(tabs); root.appendChild(out);
    function show(stage) {
      out.innerHTML = '';
      if (stage === 'otp') {
        out.appendChild(h('div.dbmini', null, [
          '<div class="tbl"><div class="th">AspNetUsers</div><div class="r chg">EmailConfirmed: 0 → 1 · IsActive: 0 → 1 · EmailOtpSentAt: 10:00 → NULL · EmailOtpFailedAttempts → 0 · SecurityStamp: Q7K2… → ZP4M…</div></div>',
          '<div class="tbl"><div class="th">Notifications</div><div class="r new">UserId=&lt;admin&gt; · "Supplier awaiting review" · /Admin/Suppliers/Review/42 (one per Admin)</div></div>',
          '<div class="tbl"><div class="th">AuditLogs</div><div class="r new">SupplierRegistered · Supplier · 42</div><div class="r new">EmailVerified · ApplicationUser · 3f2a…</div></div>',
          '<div class="tbl"><div class="th">Suppliers</div><div class="r">Status = Pending (unchanged!)</div></div>',
          '<div class="tbl"><div class="th">Browser</div><div class="r new">Set-Cookie: .AspNetCore.Identity.Application (no method claim)</div></div>'
        ]));
        out.appendChild(h('p.small', null, md('Illustrative SQL — not the exact SQL generated by EF Core: `UPDATE AspNetUsers SET EmailConfirmed = 1, IsActive = 1, EmailOtpSentAt = NULL, EmailOtpFailedAttempts = 0, … WHERE Id = @id`')));
      } else OA.widgets.dbJourney(out, { stage: stage });
    }
    show('register');
  };

  // ------------------------------------------------------------------ Built-in vs ours
  OA.pages.builtin = function (root, name) {
    root.className = 'content wide';
    var graph = OA.callGraph();
    if (name) {
      var b = C.builtins[name];
      head(root, '<span class="ltr">' + esc(name) + '()</span>', b ? b.org : '');
      if (b) root.appendChild(h('div.card', null, '<span class="badge ' + (b.kind === 'library' ? 'b-library' : 'b-builtin') + '">' + (b.kind === 'library' ? 'Third-party Library' : 'Built-in Framework') + '</span><div class="io ltr-block" style="margin:10px 0;font-family:var(--mono);background:#f4f6fa;padding:8px 12px;border-radius:8px">' + esc(b.io) + '</div><p>' + md(b.desc) + '</p>' + (b.note ? '<div class="callout key"><span class="ic">★</span><div>' + md(b.note) + '</div></div>' : '')));
      var uses = graph.callers['builtin:' + name] || [];
      root.appendChild(h('div.card', null, '<h3>أين يُستدعى في الكود الحالي (' + uses.length + ')</h3>' + (uses.length ? '<table class="t">' + uses.map(function (u) {
        var f = OA.fn(u.from); var line = window.SOURCES.files[f.file].lines[u.line - 1].trim();
        return '<tr><td>' + OA.fnLink(u.from, u.line) + '</td><td class="ltr"><code style="white-space:normal">' + esc(line) + '</code></td></tr>';
      }).join('') + '</table>' : '<p class="muted">لم يُعثر على استدعاء مباشر داخل الكتل المعروضة.</p>') + '<p><a href="#/builtin">← كل الدوال</a></p>'));
      return;
    }
    head(root, 'Built-in vs Our Code', 'كل استدعاء في الكود المعروض مصنّف: **Built-in Framework** (Identity، EF Core، ASP.NET Core، .NET، Browser APIs)، **Third-party Library** (face-api.js)، أو **Custom Project Logic** (ما كتبه الفريق). الدوال الجاهزة نشرحها من الخارج (المدخلات والمخرجات)؛ دوال الفريق مشروحة بالتفصيل في الدروس.');
    var filters = h('div.filters');
    var body = h('div');
    var mode = 'all';
    [['all', 'الكل'], ['custom', 'Custom (كودنا)'], ['builtin', 'Built-in'], ['library', 'face-api.js'], ['wrapper', 'Wrappers (دوال صغيرة حول Built-in)']].forEach(function (f) {
      var b = h('button', { type: 'button', text: f[1] });
      b.addEventListener('click', function () { mode = f[0]; filters.querySelectorAll('button').forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); draw(); });
      filters.appendChild(b); if (f[0] === 'all') b.classList.add('on');
    });
    root.appendChild(filters); root.appendChild(body);
    var WRAPPERS = [
      ['Sign.CheckPasswordAsync', 'CheckPasswordSignInAsync', 'يفرض `lockoutOnFailure = true` في كل تسجيل ويرفض الفارغ.'],
      ['Sign.IsLockedOutAsync', 'IsLockedOutAsync', 'يقبل `null` فيبسّط الكود في FaceLogin.'],
      ['Face.CreateChallenge', 'ChallengeStore.Create', 'يضيف مدة الإعدادات ويغلّف الرد `{ token, expiresInSeconds }`.'],
      ['Face.CountTemplatesAsync', 'CountAsync', 'استعلام واحد مسمى يُعاد استعماله.'],
      ['Face.RemoveTemplatesAsync', 'ExecuteDeleteAsync', 'حذف قوالب مستخدم واحد في مكان واحد.'],
      ['PreAuth.UserAsync', 'FindByIdAsync', 'يربط قراءة الـ Cookie + الذاكرة + الحساب.'],
      ['Ctl.PasswordConfirmedAsync', 'EnrollmentAllowedAsync + CheckPasswordAsync', 'شرطان معًا قبل أي تسجيل.'],
      ['Login.LocalOrNull', 'IsLocalUrl', 'حماية Open Redirect في سطر واحد قابل للقراءة.'],
      ['bio.postJson', 'fetch', 'JSON + Anti-Forgery + تحويل الأخطاء إلى Exceptions.'],
      ['bio.waitMilliseconds', 'setTimeout', 'Promise بدل Callback.'],
      ['bio.stopCamera', 'MediaStreamTrack.stop', 'يطفئ كل المسارات ويفصل الفيديو.']
    ];
    function draw() {
      var html = '';
      if (mode === 'wrapper') {
        html = '<div class="card"><table class="t"><tr><th>دالتنا</th><th>تغلّف</th><th>لماذا أضفناها؟</th></tr>' + WRAPPERS.map(function (w) { return '<tr><td>' + OA.fnLink(w[0]) + '</td><td class="ltr"><code>' + esc(w[1]) + '</code></td><td>' + md(w[2]) + '</td></tr>'; }).join('') + '</table></div>';
        body.innerHTML = html; return;
      }
      if (mode === 'all' || mode === 'custom') {
        var ids = Object.keys(C.fnDocs).filter(function (id) { var f = OA.fn(id); return f && f.lang !== 'razor' && !/^(Model|Entity|Db|Migration|Roles|Program)\./.test(id); });
        html += '<div class="card"><h3><span class="badge b-custom">Custom Project Logic</span> (' + ids.length + ')</h3><div class="sec-badges">' + ids.map(function (id) { return '<a class="gnode custom" href="#/fn/' + encodeURIComponent(id) + '">' + esc(OA.fn(id).name) + '</a>'; }).join(' ') + '</div></div>';
      }
      ['builtin', 'library'].forEach(function (kind) {
        if (mode !== 'all' && mode !== kind) return;
        var names = Object.keys(C.builtins).filter(function (n) { return (C.builtins[n].kind === 'library') === (kind === 'library') && (graph.callers['builtin:' + n] || []).length; }).sort();
        html += '<div class="card"><h3><span class="badge ' + (kind === 'library' ? 'b-library' : 'b-builtin') + '">' + (kind === 'library' ? 'Third-party Library (face-api.js)' : 'Built-in Framework') + '</span> (' + names.length + ')</h3><table class="t"><tr><th>الدالة</th><th>من</th><th>المدخلات → المخرجات</th><th>استدعاءات</th></tr>' + names.map(function (n) {
          var b = C.builtins[n];
          return '<tr><td class="ltr"><a href="#/builtin/' + encodeURIComponent(n) + '">' + esc(n) + '</a></td><td class="small">' + esc(b.org) + '</td><td class="ltr small"><code style="white-space:normal">' + esc(b.io) + '</code></td><td>' + (graph.callers['builtin:' + n] || []).length + '</td></tr>';
        }).join('') + '</table></div>';
      });
      body.innerHTML = html;
    }
    draw();
  };

  // ------------------------------------------------------------------ Syntax academy
  function findTerm(t) {
    for (var i = 0; i < C.syntax.length; i++) { var s = C.syntax[i]; if (s.term === t || s.aliases.indexOf(t) >= 0) return s; }
    return null;
  }
  OA.pages.syntax = function (root, term) {
    head(root, 'Syntax Academy', 'كل بطاقة: **التعريف ← سطر حقيقي من المشروع ← تفكيك السطر ← مثال بسيط ← ماذا لو تغيّر**. الأسطر الحقيقية مأخوذة من الملفات الحالية وتُفحص تلقائيًا.');
    var cats = ['الكل', 'C#', 'ASP.NET Core', 'EF Core', 'JavaScript', 'Database', 'HTML'];
    var filters = h('div.filters');
    var input = h('input', { type: 'search', placeholder: 'ابحث عن مصطلح: await, ??, [FromBody], fetch…', style: 'width:100%;padding:9px 12px;border-radius:10px;border:1px solid #e2e6ee;margin-bottom:8px;font-family:inherit' });
    var list = h('div');
    var cat = 'الكل';
    cats.forEach(function (c) { var b = h('button', { type: 'button', text: c }); b.addEventListener('click', function () { cat = c; filters.querySelectorAll('button').forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); draw(); }); filters.appendChild(b); if (c === 'الكل') b.classList.add('on'); });
    root.appendChild(input); root.appendChild(filters); root.appendChild(list);
    input.addEventListener('input', draw);
    function card(s) {
      var el = h('div.syn-card', { id: 'syn-' + encodeURIComponent(s.term) });
      var real = '';
      if (s.real) {
        var f = OA.fn(s.real.fn), ln = OA.resolveLine(s.real.fn, s.real.m, s.real.n);
        var text = ln ? window.SOURCES.files[f.file].lines[ln - 1].trim() : '(not found)';
        real = '<div class="lbl">سطر حقيقي من المشروع</div><div class="where small ltr" style="text-align:right"><a href="#/file/' + encodeURIComponent(f.file) + '/' + ln + '">' + esc(f.file.split('/').pop()) + ':' + ln + '</a> · <a href="#/fn/' + encodeURIComponent(s.real.fn) + '">' + esc(f.name) + '</a></div><pre>' + OA.highlight([text], f.lang, f.file)[0] + '</pre>';
      } else real = '<div class="lbl">سطر حقيقي من المشروع</div><div class="small muted">غير مستعمل في الملفات المدروسة (انظر التعريف).</div>';
      el.innerHTML = '<h3>' + esc(s.term) + (s.aliases.length ? ' <small class="muted">(' + esc(s.aliases.join(', ')) + ')</small>' : '') + '</h3><span class="badge b-builtin">' + esc(s.cat) + '</span>' +
        '<div class="lbl">التعريف</div><div>' + md(s.def) + '</div>' + real +
        (s.parts.length ? '<div class="lbl">تفكيك السطر</div><ul class="breakdown-legend">' + s.parts.map(function (p) { return '<li><code>' + esc(p[0]) + '</code> — ' + md(p[1]) + '</li>'; }).join('') + '</ul>' : '') +
        (s.example ? '<div class="lbl">مثال بسيط</div><pre>' + esc(s.example) + '</pre>' : '') +
        (s.change ? '<div class="lbl">ماذا يحدث إذا تغيّر؟</div><div>' + md(s.change) + '</div>' : '');
      return el;
    }
    function draw() {
      var q = input.value.trim().toLowerCase();
      list.innerHTML = '';
      C.syntax.filter(function (s) { return (cat === 'الكل' || s.cat === cat) && (!q || (s.term + ' ' + s.aliases.join(' ') + ' ' + s.def).toLowerCase().indexOf(q) >= 0); })
        .forEach(function (s) { list.appendChild(card(s)); });
    }
    draw();
    if (term) {
      var s = findTerm(term);
      if (s) setTimeout(function () { var el = document.getElementById('syn-' + encodeURIComponent(s.term)); if (el) { el.scrollIntoView({ block: 'start' }); el.classList.add('flash'); } }, 50);
      else list.insertAdjacentHTML('afterbegin', '<div class="callout warn"><span class="ic">⚠</span><div>لا توجد بطاقة باسم <code>' + esc(term) + '</code>.</div></div>');
    }
  };

  // ------------------------------------------------------------------ Viva
  OA.pages.viva = function (root, idx) {
    head(root, 'أسئلة لجنة المناقشة — Viva Preparation', 'كل سؤال مستخرج من التنفيذ الحقيقي: **إجابة مبسطة** لتثبيت الفكرة، **إجابة جاهزة للكلام**، **إجابة تقنية** بأسماء الدوال والملفات، **الدليل من الكود** (روابط إلى الأسطر الحالية)، **سؤال متابعة**، و**خطأ شائع**.');
    var topics = ['الكل'];
    C.viva.forEach(function (v) { if (topics.indexOf(v.topic) < 0) topics.push(v.topic); });
    var filters = h('div.filters'); var list = h('div'); var topic = 'الكل';
    topics.forEach(function (t) { var b = h('button', { type: 'button', text: t }); b.addEventListener('click', function () { topic = t; filters.querySelectorAll('button').forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); draw(); }); filters.appendChild(b); if (t === 'الكل') b.classList.add('on'); });
    var openAll = h('button.btn.sm', { type: 'button', text: 'افتح الكل / أغلق الكل' });
    openAll.addEventListener('click', function () { var ds = list.querySelectorAll('details'); var open = !ds[0].open; ds.forEach(function (d) { d.open = open; }); });
    root.appendChild(filters); root.appendChild(openAll); root.appendChild(list);
    function draw() {
      list.innerHTML = '';
      C.viva.forEach(function (v, i) {
        if (topic !== 'الكل' && v.topic !== topic) return;
        var d = h('details.viva-item', { id: 'viva-' + i });
        d.innerHTML = '<summary><span class="qn">' + esc(v.topic) + '</span>' + md(v.q) + '</summary><div class="body">' +
          '<h5>الإجابة المبسطة</h5><div>' + md(v.simple) + '</div>' +
          '<h5>إجابة جاهزة للجنة</h5><div class="say">' + md(v.say) + '</div>' +
          '<h5>الإجابة التقنية</h5><div>' + md(v.tech) + '</div>' +
          '<h5>الدليل من الكود</h5>' + evLinks(v.ev) +
          (v.follow ? '<h5>سؤال متابعة محتمل</h5><div>' + md(v.follow) + '</div>' : '') +
          (v.mistake ? '<h5>خطأ شائع يجب تجنبه</h5><div class="mistake">' + md(v.mistake) + '</div>' : '') + '</div>';
        list.appendChild(d);
      });
    }
    draw();
    if (idx !== '' && idx != null) setTimeout(function () { var d = document.getElementById('viva-' + idx); if (d) { d.open = true; d.scrollIntoView({ block: 'start' }); } }, 50);
  };

  // ------------------------------------------------------------------ Security
  OA.pages.security = function (root) {
    head(root, 'Security & Limitations', 'فهم أمين للكود الحالي، بلا ادعاءات دعائية. لكل نقطة: <span class="badge b-impl">Implemented in our project</span> أو <span class="badge b-not">Not implemented</span> أو <span class="badge b-verify">Needs verification</span>. النظام **ليس** «آمنًا تمامًا»؛ هذه حدوده كما هي.');
    var labels = { impl: ['b-impl', 'Implemented in our project'], not: ['b-not', 'Not implemented'], verify: ['b-verify', 'Needs verification'] };
    C.security.forEach(function (s) {
      root.appendChild(h('div.card', null, '<h3>' + esc(s.topic) + ' <span class="badge ' + labels[s.status][0] + '">' + labels[s.status][1] + '</span></h3><div>' + md(s.text) + '</div>' + (s.ev.length ? '<div style="margin-top:8px">' + evLinks(s.ev) + '</div>' : '')));
    });
  };
})();
