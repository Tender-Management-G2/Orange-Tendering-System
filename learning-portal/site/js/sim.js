// Execution Simulator: code (left) · browser/server/service/database diagram (middle) · variables, HTTP and DB (right).
// Steps point to real lines ({fn, m}); the values are made-up teaching data.
(function () {
  'use strict';
  var OA = window.OA;
  var C = window.OA_CONTENT;
  var h = OA.h, md = OA.md, esc = OA.esc;

  var GROUPS = [
    ['reg', 'Registration', '#ff7900'], ['otp', 'Email OTP', '#2563eb'], ['enroll', 'Face Enrollment', '#8b5cf6'],
    ['flogin', 'Face Login', '#0ea5a0'], ['pwd', 'Password Login', '#e11d74']
  ];
  // Vertical diagram: each actor is a row; the arrow runs along the left edge between two rows.
  var ACTORS = { client: [40, 'Browser', 'JavaScript / HTML'], server: [125, 'Handler / Controller', 'Razor Page · MVC'], service: [210, 'Service', 'FaceService · SignIn · PreAuth'], db: [295, 'SQL Server / Identity', 'EF Core · AspNet* tables'] };

  function diagram() {
    var svg = '<svg class="arch-svg" viewBox="0 0 300 340" role="img" aria-label="Browser, server, service and database">';
    svg += '<defs><marker id="simArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0L10,5L0,10z" fill="#ff7900"/></marker></defs>';
    Object.keys(ACTORS).forEach(function (k) {
      var a = ACTORS[k];
      var color = { client: '#3b82f6', server: '#ff7900', service: '#8b5cf6', db: '#e11d74' }[k];
      svg += '<g class="actor" data-a="' + k + '"><rect x="60" y="' + (a[0] - 30) + '" width="230" height="60" rx="14" fill="#fff" stroke="' + color + '" stroke-width="1.6"/><text x="175" y="' + (a[0] - 4) + '" text-anchor="middle" font-size="15" font-weight="700" fill="' + color + '">' + a[1] + '</text><text x="175" y="' + (a[0] + 16) + '" text-anchor="middle" font-size="11" fill="#5b6878">' + a[2] + '</text></g>';
    });
    svg += '<line data-wire x1="0" y1="0" x2="0" y2="0" stroke="#ff7900" stroke-width="3" marker-end="url(#simArrow)" opacity="0"/></svg>';
    return svg;
  }

  OA.mountSimulator = function (root, opts) {
    opts = opts || {};
    var list = C.scenarios.filter(function (s) { return !opts.only || s.group === opts.only; });
    if (!list.length) { root.innerHTML = '<div class="callout limit">لا توجد سيناريوهات.</div>'; return; }
    var pick = h('div.sim-pick');
    GROUPS.forEach(function (g) {
      var items = list.filter(function (s) { return s.group === g[0]; });
      if (!items.length) return;
      pick.appendChild(h('div.grp', null, '<span style="color:' + g[2] + '">●</span> ' + g[1]));
      items.forEach(function (s) {
        var b = h('button', { type: 'button', 'data-id': s.id, html: '<span class="dot" style="background:' + (s.ok ? '#12a150' : '#d93a4a') + '"></span>' + esc(s.title) });
        b.addEventListener('click', function () { load(s.id); });
        pick.appendChild(b);
      });
    });
    var grid = h('div.sim');
    var codePane = h('div.pane', null, '<h4>Code — the line being executed</h4>');
    var codeMount = h('div');
    codePane.appendChild(codeMount);
    var midPane = h('div.pane', null, '<h4>Browser ⇄ Server ⇄ Service ⇄ Database</h4>');
    var dia = h('div.svg-wrap', { html: diagram() });
    var dbBox = h('div.dbmini');
    midPane.appendChild(dia);
    var sideLabelEl = h('div', { style: 'text-align:center;font-weight:700;font-size:.82rem;color:#34415a' });
    var wireLabel = h('div.http', { style: 'min-height:22px' });
    midPane.appendChild(sideLabelEl);
    midPane.appendChild(wireLabel);
    midPane.appendChild(h('div', { style: 'font-size:.72rem;font-weight:800;color:#5b6878;margin-top:6px', text: 'DATABASE / MEMORY / FILES' }));
    midPane.appendChild(dbBox);
    var varPane = h('div.pane.sim-vars', null, '<h4>Variables · HTTP · Cookies</h4>');
    var varBox = h('div');
    varPane.appendChild(varBox);
    grid.appendChild(codePane); grid.appendChild(midPane); grid.appendChild(varPane);
    var explain = h('div.sim-explain');
    var ctl = h('div.sim-ctl');
    var bNext = h('button.btn.primary', { type: 'button', text: 'Next ←' });
    var bPrev = h('button.btn', { type: 'button', text: '→ Previous' });
    var bPlay = h('button.btn', { type: 'button', text: '▶ Replay' });
    var bReset = h('button.btn', { type: 'button', text: '↻ Reset' });
    var pos = h('span.pos');
    [bNext, bPrev, bPlay, bReset, pos].forEach(function (x) { ctl.appendChild(x); });
    root.appendChild(pick); root.appendChild(grid); root.appendChild(explain); root.appendChild(ctl);

    var sc = null, idx = 0, viewer = null, viewerFn = null, timer = null;

    function load(id) {
      clearInterval(timer);
      sc = C.scenarios.filter(function (s) { return s.id === id; })[0];
      pick.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-id') === id); });
      viewerFn = null;
      go(0);
    }

    function stateAt(k) {
      var vars = {}, changed = {}, db = [], cookies = null, req = null, res = null;
      for (var i = 0; i <= k; i++) {
        var st = sc.steps[i];
        if (st.vars) Object.keys(st.vars).forEach(function (n) { if (st.vars[n] === null) delete vars[n]; else vars[n] = st.vars[n]; if (i === k) changed[n] = true; });
        if (st.db) st.db.forEach(function (r) {
          // ['Table', 'text', 'gone'] marks earlier rows of that table containing the text as deleted / consumed.
          if (r[2] === 'gone') { db.forEach(function (x) { if (x.t === r[0] && x.text.indexOf(r[1]) >= 0) x.kind = 'gone'; }); return; }
          db.push({ t: r[0], text: r[1], kind: r[2] || 'new', at: i });
        });
        if (st.rollback) db.forEach(function (x) { if (x.kind === 'tx') x.kind = 'gone'; });
        if (st.commit) db.forEach(function (x) { if (x.kind === 'tx') x.kind = 'new'; });
        if (st.cookie) cookies = st.cookie;
        req = st.req ? st.req : (st.res ? req : (i === k ? null : req));
        res = st.res ? st.res : (st.req ? null : res);
      }
      return { vars: vars, changed: changed, db: db, cookies: cookies, req: req, res: res };
    }

    function go(k) {
      idx = Math.max(0, Math.min(sc.steps.length - 1, k));
      var st = sc.steps[idx];
      // Code pane: re-create the viewer only when the function changes.
      if (st.fn !== viewerFn) {
        codeMount.innerHTML = '';
        viewer = OA.codeViewer({ fn: st.fn });
        codeMount.appendChild(viewer);
        viewerFn = st.fn;
      }
      var line = OA.resolveLine(st.fn, st.m, st.n);
      setTimeout(function () { viewer.setExec(line); }, 30);
      // Diagram
      dia.querySelectorAll('.actor').forEach(function (a) { a.classList.toggle('on', a.getAttribute('data-a') === st.side); });
      var wire = dia.querySelector('[data-wire]');
      var from = null, to = null, label = '';
      if (st.req) { from = 'client'; to = st.to || 'server'; label = '→ ' + st.req.split(String.fromCharCode(10))[0]; }
      else if (st.res) { from = st.from || 'server'; to = 'client'; label = '← HTTP ' + st.res.split(String.fromCharCode(10))[0]; }
      else if (st.to) { from = st.side; to = st.to; label = '→ ' + (st.call || ''); }
      if (from) {
        var y1 = ACTORS[from][0], y2 = ACTORS[to][0];
        var x = st.res ? 44 : 30;
        wire.setAttribute('x1', x); wire.setAttribute('x2', x); wire.setAttribute('y1', y1); wire.setAttribute('y2', y2 + (y2 > y1 ? -26 : 26)); wire.setAttribute('opacity', 1);
      } else wire.setAttribute('opacity', 0);
      wireLabel.textContent = label;
      var sideNames = { client: 'يعمل الآن في المتصفح (Client)', server: 'يعمل الآن على السيرفر (Handler / Controller)', service: 'يعمل الآن على السيرفر (Service)', db: 'قاعدة البيانات / Identity / EF Core' };
      sideLabelEl.textContent = sideNames[st.side] || '';
      // State
      var s = stateAt(idx);
      var html = '<div class="sect">VARIABLES</div><div class="kv">' + (Object.keys(s.vars).length ? Object.keys(s.vars).map(function (n) {
        return '<span class="k">' + esc(n) + '</span><span class="v' + (s.changed[n] ? ' chg' : '') + '">' + esc(s.vars[n]) + '</span>';
      }).join('') : '<span class="k">—</span><span class="v"></span>') + '</div>';
      if (s.req) html += '<div class="sect">HTTP REQUEST</div><div class="http"><span class="m">' + esc(s.req) + '</span></div>';
      if (s.res) { var code = +s.res.split(' ')[0]; html += '<div class="sect">HTTP RESPONSE</div><div class="http"><span class="' + (code < 300 ? 's2' : code < 400 ? 's3' : 's4') + '">' + esc(s.res) + '</span></div>'; }
      html += '<div class="sect">BROWSER COOKIES</div>' + (s.cookies && s.cookies.length ? s.cookies.map(function (c) { return '<div class="cookie ' + c[0] + '">' + esc(c[1]) + '</div>'; }).join('') : '<div class="small muted">' + (s.cookies ? 'لا Cookies' : 'بدون تغيير / غير مهم هنا') + '</div>');
      varBox.innerHTML = html;
      dbBox.innerHTML = '';
      var byTable = {};
      s.db.forEach(function (r) { (byTable[r.t] = byTable[r.t] || []).push(r); });
      Object.keys(byTable).forEach(function (t) {
        dbBox.appendChild(h('div.tbl', null, '<div class="th">' + esc(t) + '</div>' + byTable[t].map(function (r) { return '<div class="r ' + r.kind + (r.at === idx ? '' : '') + '">' + esc(r.text) + '</div>'; }).join('')));
      });
      if (!s.db.length) dbBox.innerHTML = '<div class="small muted">لا تغيير في البيانات حتى الآن.</div>';
      // Explanation
      var sideLabel = { client: 'CLIENT', server: 'SERVER', service: 'SERVICE', db: 'DB' }[st.side];
      explain.innerHTML = '<span class="side ' + st.side + '">' + sideLabel + '</span><b class="ltr">' + esc(OA.fn(st.fn).name) + ' : ' + line + '</b><div style="margin-top:6px">' + md(st.say) + '</div>' + (st.end ? '<div class="end" style="margin-top:6px">■ ' + md(st.end) + '</div>' : '');
      pos.textContent = (sc.ok ? '✓ ' : '✕ ') + sc.title + ' — الخطوة ' + (idx + 1) + ' / ' + sc.steps.length;
      bPrev.disabled = idx === 0; bNext.disabled = idx === sc.steps.length - 1;
    }
    bNext.addEventListener('click', function () { go(idx + 1); });
    bPrev.addEventListener('click', function () { go(idx - 1); });
    bReset.addEventListener('click', function () { clearInterval(timer); go(0); });
    bPlay.addEventListener('click', function () {
      clearInterval(timer); go(0);
      timer = setInterval(function () { if (idx >= sc.steps.length - 1) clearInterval(timer); else go(idx + 1); }, 2200);
    });
    load(opts.start && C.scenarios.some(function (s) { return s.id === opts.start; }) ? opts.start : list[0].id);
  };
})();
