// Interactive teaching widgets. Every rule shown here is copied from the real code (cited in each widget).
// They run only in the browser with made-up values: no request is ever sent to the application.
(function () {
  'use strict';
  var OA = window.OA;
  var h = OA.h, md = OA.md, esc = OA.esc;
  var W = OA.widgets = {};

  function btn(label, cls, onClick) { var b = h('button.btn' + (cls ? '.' + cls : ''), { type: 'button', html: label }); b.addEventListener('click', onClick); return b; }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // ================================================================== Access matrix
  W.accessMatrix = function (root) {
    var s = { confirmed: true, face: true, status: 'Pending', session: 'basic' };
    var flags = h('div.matrix');
    var verdicts = h('div.verdicts');
    root.appendChild(flags);
    root.appendChild(h('div.tree-inputs', null, [
      '<label>حالة الشركة <code>Suppliers.Status</code> <select data-k="status"><option>Pending</option><option>Approved</option><option>Rejected</option><option>Suspended</option></select></label>',
      '<label>الجلسة الحالية <select data-k="session"><option value="none">لا Cookie</option><option value="basic">Cookie عادية (VerifyEmail / Password Pending)</option><option value="pwdstep">Cookie + supplier-password-step</option><option value="face">Cookie + biometric-face</option></select></label>'
    ]));
    root.appendChild(verdicts);
    function flag(key, title, sub) {
      var f = h('div.flag', { role: 'button', tabindex: 0 }, '<b>' + title + '</b><small>' + sub + '</small>');
      f.addEventListener('click', function () { s[key] = !s[key]; draw(); });
      flags.appendChild(f);
      return f;
    }
    var fConfirmed = flag('confirmed', 'EmailConfirmed + IsActive', 'بعد OTP');
    var fFace = flag('face', 'FaceTemplates > 0', 'Face Enrolled');
    flags.appendChild(h('div.flag.on', null, '<b>Role = Supplier</b><small>من التسجيل (ثابت)</small>'));
    flags.appendChild(h('div.flag.on', null, '<b>Password صحيحة</b><small>نفترض ذلك</small>'));
    root.querySelectorAll('select').forEach(function (sel) {
      sel.value = s[sel.getAttribute('data-k')];
      sel.addEventListener('change', function () { s[sel.getAttribute('data-k')] = sel.value; draw(); });
    });
    function v(title, yes, why) { return '<div class="verdict ' + (yes ? 'yes' : 'no') + '"><h5>' + (yes ? '✓ ' : '✕ ') + title + '</h5><div class="why">' + md(why) + '</div></div>'; }
    function draw() {
      fConfirmed.classList.toggle('on', s.confirmed);
      fFace.classList.toggle('on', s.face);
      var okCompany = s.status === 'Pending' || s.status === 'Approved';
      var approved = s.status === 'Approved';
      var html = '';
      // Password login
      if (!s.confirmed) html += v('Email & Password Login', false, '`CheckPasswordSignInAsync` ⇒ NotAllowed (`RequireConfirmedAccount`) ⇒ "rejected".');
      else if (!okCompany) html += v('Email & Password Login', false, '`supplierAllowed = false` (Rejected/Suspended) ⇒ "rejected".');
      else if (approved) html += v('Email & Password Login', true, 'الفرع 5a: `biometric.SignInAsync(…PasswordStepMethod)` ⇒ Cookie + Claim ⇒ `/Supplier`.');
      else html += v('Email & Password Login', true, 'الفرع 5b: `signInManager.SignInAsync` ⇒ Cookie بلا Claim ⇒ PendingApproval.');
      // Face login start
      var faceReady = s.confirmed && approved && s.face;
      html += v('Face ID: OnPostIdentityStartAsync', faceReady, faceReady ? '`AccountAllowedAsync` ✓ و `FaceTemplates.AnyAsync` ✓ ⇒ PreAuth.Begin ⇒ الكاميرا.' :
        (!s.confirmed ? 'البريد غير مؤكد ⇒ 409 "Face ID is not available…".' : !approved ? '`AccountAllowedAsync` تشترط Approved ⇒ 409 "Face ID is not available…" (لا كاميرا).' : 'لا قوالب وجه ⇒ 409 "not available".'));
      // PendingApproval page
      var signed = s.session !== 'none';
      var cookieValid = signed && s.confirmed && okCompany;
      var methodKnown = s.session === 'pwdstep' || s.session === 'face';
      var pendingPage;
      if (!signed) pendingPage = v('فتح PendingApproval', false, '`[Authorize]` ⇒ تحويل إلى Login.');
      else if (!cookieValid) pendingPage = v('فتح PendingApproval', false, '`ValidateCookieAsync` ترفض الـ Cookie (بريد غير مؤكد أو شركة Rejected/Suspended) ⇒ تسجيل خروج.');
      else if (approved && methodKnown) pendingPage = v('فتح PendingApproval', true, 'شركة Approved وطريقة معروفة ⇒ `LocalRedirect("/Supplier")`.');
      else pendingPage = v('فتح PendingApproval', true, '`OnGetAsync` ⇒ `Page()` (Pending أو Approved).');
      html += pendingPage;
      // Workspace
      var gateOk = cookieValid && approved && methodKnown;
      html += v('فتح /Supplier (Workspace)', gateOk, gateOk ? '`SupplierApprovalGate`: Approved ✓ + method مقبولة ✓.' :
        (!signed ? 'لا Cookie ⇒ Login.' : !cookieValid ? 'الـ Cookie تُرفض في `ValidateCookieAsync`.' : !approved ? 'الـ Gate: الشركة ليست Approved ⇒ Redirect إلى PendingApproval.' : 'الـ Gate: الـ Cookie بلا Claim طريقة مقبولة ⇒ Redirect إلى PendingApproval.'));
      // Enrollment
      var enrollOk = cookieValid;
      html += v('تسجيل الوجه (FaceEnrollChallenge)', enrollOk, enrollOk ? '`EnrollmentAllowedAsync`: نشط، مؤكد، شركة Pending أو Approved ✓ (+ كلمة المرور الحالية).' : 'يحتاج Cookie صالحة وبريدًا مؤكدًا وشركة Pending/Approved.');
      verdicts.innerHTML = html;
    }
    draw();
  };

  // ================================================================== Supplier state diagram
  W.stateDiagram = function (root) {
    var info = {
      Pending: 'الحالة عند الإنشاء في `Register.OnPostAsync` (`supplier.Status = SupplierStatus.Pending`). بعد OTP: يدخل بكلمة المرور ⇒ PendingApproval فقط؛ يستطيع تسجيل الوجه/المفتاح؛ **لا** Face Login (IdentityStart ترفض)؛ **لا** Workspace (الـ Gate).',
      Approved: 'بقرار Admin (`SupplierReviewService.Decide` أو `ReviewSupplierAsync`). كلمة المرور ⇒ جلسة password-step ⇒ `/Supplier` (ما دام `SupplierPasswordOnly`). Face ID متاح إن كان مسجلًا.',
      Rejected: 'Admin رفض التسجيل. كلمة المرور ⇒ "rejected". أي Cookie قديمة ترفضها `ValidateCookieAsync`. يمكن اعتمادها لاحقًا (Rejected ⇒ Approved).',
      Suspended: 'Admin أوقف شركة معتمدة. نفس قيود Rejected. يمكن إعادتها (Suspended ⇒ Approved).'
    };
    var pos = { Pending: [120, 130], Approved: [420, 130], Rejected: [120, 290], Suspended: [420, 290] };
    var svg = '<svg viewBox="0 0 560 380" role="img" aria-label="Supplier status diagram"><defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0L10,5L0,10z" fill="#5b6878"/></marker></defs>';
    function arrow(x1, y1, x2, y2, label, lx, ly, curve) {
      var d = curve ? 'M' + x1 + ',' + y1 + ' Q' + curve[0] + ',' + curve[1] + ' ' + x2 + ',' + y2 : 'M' + x1 + ',' + y1 + ' L' + x2 + ',' + y2;
      return '<path d="' + d + '" fill="none" stroke="#8796ab" stroke-width="2" marker-end="url(#ah)"/><text x="' + lx + '" y="' + ly + '" font-size="12" fill="#34415a" text-anchor="middle">' + label + '</text>';
    }
    svg += '<text x="30" y="40" font-size="12" fill="#b35200" class="mono">Register.OnPostAsync</text>' + arrow(80, 50, 110, 100, '', 0, 0);
    svg += arrow(190, 120, 345, 120, 'Admin: Approve', 268, 110);
    svg += arrow(120, 160, 120, 255, 'Admin: Reject', 70, 210);
    svg += arrow(420, 160, 420, 255, 'Admin: Suspend', 476, 200);
    svg += arrow(400, 258, 400, 165, '', 0, 0);
    svg += '<text x="365" y="222" font-size="12" fill="#34415a" text-anchor="middle">Reinstate</text>';
    svg += arrow(190, 280, 360, 160, 'Rejected → Approved', 250, 250);
    Object.keys(pos).forEach(function (k) {
      var p = pos[k];
      var color = { Pending: '#c77700', Approved: '#12a150', Rejected: '#d93a4a', Suspended: '#6b7280' }[k];
      svg += '<g class="state-node" data-s="' + k + '" tabindex="0"><rect x="' + (p[0] - 72) + '" y="' + (p[1] - 30) + '" width="144" height="60" rx="14" fill="#fff" stroke="' + color + '" stroke-width="2"/><text x="' + p[0] + '" y="' + (p[1] + 6) + '" text-anchor="middle" font-size="16" font-weight="700" fill="' + color + '" class="mono">' + k + '</text></g>';
    });
    svg += '<text x="280" y="370" font-size="11" fill="#5b6878" text-anchor="middle">لا يوجد انتقال يعيد الشركة إلى Pending</text></svg>';
    var wrap = h('div.svg-wrap', { html: svg });
    var panel = h('div.note-panel', null, 'اضغط على حالة.');
    root.appendChild(wrap);
    root.appendChild(panel);
    wrap.querySelectorAll('.state-node').forEach(function (g) {
      g.addEventListener('click', function () {
        wrap.querySelectorAll('.state-node').forEach(function (x) { x.classList.remove('on'); });
        g.classList.add('on');
        panel.innerHTML = '<b class="ltr">' + g.getAttribute('data-s') + '</b><div>' + md(info[g.getAttribute('data-s')]) + '</div>';
      });
    });
  };

  // ================================================================== Transaction visualizer (Register.OnPostAsync)
  W.txSim = function (root) {
    var stages = [
      { k: 'SQL', c: 'sql', n: 'BeginTransactionAsync', line: 'await using var transaction = await db.Database.BeginTransactionAsync();' },
      { k: 'SQL', c: 'sql', n: 'INSERT Suppliers', line: 'await db.SaveChangesAsync();   // INSERT Suppliers', db: 'Suppliers: Id=42, Status=Pending' },
      { k: 'SQL', c: 'sql', n: 'CreateAsync → AspNetUsers', line: 'IdentityResult created = await users.CreateAsync(user, Input.Password);', db: 'AspNetUsers: sara@acme.jo, SupplierId=42, IsActive=false' },
      { k: 'SQL', c: 'sql', n: 'AddToRoleAsync', line: 'await users.AddToRoleAsync(user, SystemRoles.Supplier);', db: 'AspNetUserRoles: (user, Supplier)' },
      { k: 'FILE', c: 'fs', n: 'SaveDocumentAsync ×2', line: 'await SaveDocumentAsync(…)', file: ['9c1e….pdf', '5ab0….pdf'] },
      { k: 'SQL', c: 'sql', n: 'Documents + AuditLogs', line: 'await db.SaveChangesAsync();   // INSERT Documents + AuditLogs', db: 'Documents ×2, AuditLogs: SupplierRegistrationStarted' },
      { k: 'MEMORY', c: 'mem', n: 'GenerateUserTokenAsync', line: 'string code = await users.GenerateUserTokenAsync(…, "SupplierEmailOtp");' },
      { k: 'NETWORK', c: 'net', n: 'SendEmailAsync', line: 'await emailSender.SendEmailAsync(email, …);' },
      { k: 'SQL', c: 'sql commit', n: 'CommitAsync', line: 'await transaction.CommitAsync();' }
    ];
    var failInfo = [
      null,
      { ex: 'DbUpdateException', path: 'catch → IsExpectedRegistrationError = true → RollbackAsync → AddModelError("Registration could not be completed…") → return Page()' },
      { ex: '!created.Succeeded (no exception)', path: 'AddModelError(Identity errors) → RollbackAsync → return Page()  (catch is not used)' },
      { ex: 'InvalidOperationException', path: 'throw → catch → expected → RollbackAsync → message → return Page()' },
      { ex: 'IOException', path: 'catch → expected → RollbackAsync → message → return Page()' },
      { ex: 'DbUpdateException', path: 'catch → expected → RollbackAsync → message → return Page()' },
      { ex: 'NotSupportedException (unexpected)', path: 'catch → IsExpectedRegistrationError = false → throw;  → error page. finally still runs; disposing the transaction rolls back.' },
      { ex: 'SmtpException', path: 'catch → expected → RollbackAsync → LogWarning(SMTP status) → "Email delivery failed…" → return Page()' },
      { ex: 'SqlException (unexpected, rare)', path: 'throw; → error page. finally deletes files. ⚠ The email WAS already sent (known limitation).' }
    ];
    var pipe = h('div.pipe');
    var nodes = stages.map(function (s) { var n = h('div.node.' + s.c.split(' ').join('.'), null, '<span class="k">' + s.k + '</span><span class="n">' + esc(s.n) + '</span>'); pipe.appendChild(n); return n; });
    var ctl = h('div.btn-row');
    var failRow = h('div.btn-row', null, '<span class="small muted" style="align-self:center">افشل عند:</span>');
    var log = h('div.log');
    var store = h('div.store', null, '<div class="box"><h5>SQL Server (داخل الـ Transaction)</h5><div data-db></div></div><div class="box"><h5>File System: App_Data/SupplierDocuments</h5><div data-fs></div></div>');
    root.appendChild(pipe); root.appendChild(ctl); root.appendChild(failRow); root.appendChild(log); root.appendChild(store);
    var running = false;
    function reset() {
      nodes.forEach(function (n) { n.className = n.className.replace(/\b(run|done|fail|undone)\b/g, '').trim(); });
      log.innerHTML = '<span class="mute">// POST /Identity/Account/Register → OnPostAsync() … checks passed</span>';
      store.querySelector('[data-db]').innerHTML = ''; store.querySelector('[data-fs]').innerHTML = '';
    }
    function addLog(cls, text) { log.insertAdjacentHTML('beforeend', '<div class="' + cls + '">' + esc(text) + '</div>'); log.scrollTop = log.scrollHeight; }
    async function run(failAt) {
      if (running) return; running = true; reset();
      var dbRows = [], files = [];
      for (var i = 0; i < stages.length; i++) {
        var s = stages[i], n = nodes[i];
        n.classList.add('run');
        addLog(s.c.indexOf('sql') >= 0 ? 'sql' : s.c === 'fs' ? 'fs' : 'mute', s.line);
        await sleep(520);
        n.classList.remove('run');
        if (i === failAt) {
          n.classList.add('fail');
          addLog('bad', '✕ ' + failInfo[i].ex);
          addLog('warn', failInfo[i].path);
          await sleep(500);
          // Rollback: every SQL row disappears.
          nodes.forEach(function (x, k) { if (k < i && stages[k].c.indexOf('sql') >= 0 && k > 0) { x.classList.remove('done'); x.classList.add('undone'); } });
          dbRows.forEach(function (r) { r.className = 'row gone'; });
          addLog('sql', dbRows.length ? 'ROLLBACK → ' + dbRows.length + ' row group(s) undone' : 'ROLLBACK (nothing written yet)');
          await sleep(500);
          if (files.length) {
            files.forEach(function (f) { f.className = 'row gone'; });
            nodes[4].classList.remove('done'); nodes[4].classList.add('undone');
            addLog('fs', 'finally: committed == false → File.Delete × ' + files.length);
          } else addLog('fs', 'finally: committed == false → savedPaths is empty, nothing to delete');
          if (i === 8) addLog('bad', 'The supplier received a code for an account that was not saved.');
          addLog('mute', i === 6 || i === 8 ? '→ error page (exception re-thrown)' : '→ return Page() with the error message. Database and disk are unchanged.');
          running = false; return;
        }
        n.classList.add('done');
        if (s.db) { var r = h('div.row.new', { text: s.db }); dbRows.push(r); store.querySelector('[data-db]').appendChild(r); }
        if (s.file) s.file.forEach(function (f) { var r = h('div.row.new', { text: f }); files.push(r); store.querySelector('[data-fs]').appendChild(r); });
        if (i === 6) addLog('mute', 'code = "482913" (not stored)');
      }
      dbRows.forEach(function (r) { r.className = 'row'; });
      addLog('ok', '✓ COMMIT → all rows are final. committed = true → finally keeps the files → RedirectToPage("./VerifyEmail")');
      running = false;
    }
    ctl.appendChild(btn('▶ تشغيل ناجح', 'primary', function () { run(-1); }));
    ctl.appendChild(btn('↻ إعادة ضبط', '', reset));
    stages.forEach(function (s, i) { if (i > 0) failRow.appendChild(btn(esc(s.n), 'sm.bad', function () { run(i); })); });
    reset();
  };

  // ================================================================== OTP simulator (VerifyEmailModel)
  W.otpSim = function (root) {
    var st;
    function codeFor(stamp) { var x = 0; for (var i = 0; i < stamp.length; i++) x = (x * 31 + stamp.charCodeAt(i)) % 1000000; return String(100000 + (x % 900000)); }
    function fresh() { st = { now: 0, row: { EmailConfirmed: false, IsActive: false, EmailOtpSentAt: 0, EmailOtpFailedAttempts: 0, SecurityStamp: 'Q7K2' }, prev: null, cookie: false }; st.code = codeFor(st.row.SecurityStamp); }
    fresh();
    var cells = h('div.otp-cells');
    var msg = h('div.callout.info', null, '');
    var grid = h('div.grid-2');
    var rowBox = h('div.tile');
    var logBox = h('div.log');
    grid.appendChild(rowBox); grid.appendChild(logBox);
    var ctl = h('div.btn-row');
    root.appendChild(h('div.small.muted', null, 'الرمز التجريبي الحالي (كأنه في البريد): <b class="ltr" data-cur></b> · الوقت منذ آخر إرسال: <b data-clock></b>'));
    root.appendChild(cells); root.appendChild(ctl); root.appendChild(msg); root.appendChild(grid);
    function fmt(v) { return v === null ? 'NULL' : v === true ? 'true' : v === false ? 'false' : String(v); }
    function draw(code, cls) {
      cells.className = 'otp-cells' + (cls ? ' ' + cls : '');
      cells.innerHTML = (code || '······').split('').map(function (c) { return '<span>' + c + '</span>'; }).join('');
      root.querySelector('[data-cur]').textContent = st.row.EmailConfirmed ? '—' : st.code;
      root.querySelector('[data-clock]').textContent = st.row.EmailOtpSentAt === null ? '—' : (st.now - st.row.EmailOtpSentAt) + ' min';
      var prev = st.prev || {};
      rowBox.innerHTML = '<h4>AspNetUsers (صف المورد)</h4><div class="kv">' + Object.keys(st.row).map(function (k) {
        var val = k === 'EmailOtpSentAt' && st.row[k] !== null ? 't=' + st.row[k] + 'min' : fmt(st.row[k]);
        var old = k === 'EmailOtpSentAt' && prev[k] != null ? 't=' + prev[k] + 'min' : fmt(prev[k]);
        return '<span class="k">' + k + '</span><span class="v' + (st.prev && val !== old ? ' chg' : '') + '">' + esc(val) + '</span>';
      }).join('') + '</div><div style="margin-top:8px">' + (st.cookie ? '<span class="cookie auth">.AspNetCore.Identity.Application ✓</span>' : '<span class="cookie">لا Cookie دخول</span>') + '</div>';
    }
    function snapshot() { st.prev = JSON.parse(JSON.stringify(st.row)); }
    function say(kind, html) { msg.className = 'callout ' + kind; msg.innerHTML = '<span class="ic">' + (kind === 'ok' ? '✓' : kind === 'limit' ? '✕' : 'ℹ') + '</span><div>' + md(html) + '</div>'; }
    function logLines(lines) { logBox.innerHTML = lines.map(function (l) { return '<div class="' + (l[0] || '') + '">' + esc(l[1]) + '</div>'; }).join(''); }
    var INVALID = '"The code is invalid or expired. Request a new code if needed."';
    function submit(code) {
      snapshot();
      var r = st.row, L = [['mute', 'POST /Identity/Account/VerifyEmail  { Email, Code: "' + code + '" }'], ['', 'ModelState.IsValid → true (6 digits)']];
      if (r.EmailConfirmed) { L.push(['', 'FindPendingSupplierAsync → null (EmailConfirmed already true)'], ['bad', 'return Page() + InvalidCode']); logLines(L); draw(code, 'bad'); say('limit', 'الحساب مؤكد مسبقًا: `FindPendingSupplierAsync` تعيد null ⇒ نفس الرسالة العامة.'); return; }
      var elapsed = st.now - r.EmailOtpSentAt;
      var expired = elapsed > 10, blocked = r.EmailOtpFailedAttempts >= 5;
      L.push(['', 'expired = ' + elapsed + 'min > 10 → ' + expired], ['', 'blocked = ' + r.EmailOtpFailedAttempts + ' >= 5 → ' + blocked]);
      if (expired || blocked) { L.push(['bad', 'return Page() + InvalidCode   (no write)']); logLines(L); draw(code, 'bad'); say('limit', (expired ? 'مرت أكثر من 10 دقائق' : 'وصلت المحاولات إلى 5') + ': ' + INVALID + ' — لا يُكتب شيء. الحل: Resend.'); return; }
      var ok = code === st.code;
      L.push(['', 'VerifyUserTokenAsync(user, "Email", "SupplierEmailOtp", code) → ' + ok]);
      if (!ok) {
        r.EmailOtpFailedAttempts++;
        L.push(['sql', 'EmailOtpFailedAttempts++ → UpdateAsync (UPDATE AspNetUsers)'], ['bad', 'return Page() + InvalidCode']);
        logLines(L); draw(code, 'bad'); say('limit', 'رمز خاطئ: العداد أصبح ' + r.EmailOtpFailedAttempts + ' ومحفوظ فورًا. ' + INVALID); return;
      }
      r.EmailConfirmed = true; r.IsActive = true; r.EmailOtpSentAt = null; r.EmailOtpFailedAttempts = 0; r.SecurityStamp = 'ZP4M'; st.cookie = true;
      L.push(['sql', 'BEGIN TRANSACTION'], ['sql', 'EmailConfirmed=true, IsActive=true, EmailOtpSentAt=NULL, attempts=0 → UpdateAsync'], ['sql', 'UpdateSecurityStampAsync → the used code is now invalid'],
        ['sql', 'INSERT Notifications (one per Admin) + AuditLogs SupplierRegistered, EmailVerified'], ['sql', 'SaveChangesAsync → COMMIT'], ['ok', 'signInManager.SignInAsync(user, false) → Set-Cookie'], ['ok', 'RedirectToPage("./PendingApproval")']);
      logLines(L); draw(code, 'good'); say('ok', 'نجاح: البريد مؤكد والحساب نشط وأُنشئت Cookie الدخول. **الشركة ما زالت Pending.**');
    }
    function resend() {
      snapshot();
      var r = st.row, L = [['mute', 'POST /Identity/Account/VerifyEmail?handler=Resend  { email }'], ['', 'ModelState.Clear()']];
      if (r.EmailConfirmed) { L.push(['', 'FindPendingSupplierAsync → null'], ['warn', 'TempData Notice → Redirect (no email)']); logLines(L); draw(null); say('info', 'نفس الرسالة العامة، بلا بريد.'); return; }
      var elapsed = st.now - r.EmailOtpSentAt;
      var tooSoon = elapsed < 1, stillBlocked = r.EmailOtpFailedAttempts >= 5 && elapsed < 10;
      L.push(['', 'elapsed = ' + elapsed + 'min; tooSoon = ' + tooSoon + '; stillBlocked = ' + stillBlocked]);
      if (tooSoon || stillBlocked) { L.push(['warn', 'TempData Notice → Redirect (no new code)']); logLines(L); draw(null); say('info', (tooSoon ? 'أقل من دقيقة منذ آخر رمز.' : 'بعد 5 أخطاء يجب انتظار 10 دقائق.') + ' الرد نفسه: "If a pending registration exists and resending is allowed, a new code will be sent."'); return; }
      r.SecurityStamp = r.SecurityStamp === 'Q7K2' ? 'M3XA' : r.SecurityStamp + 'x'; r.EmailOtpSentAt = st.now; r.EmailOtpFailedAttempts = 0;
      var old = st.code; st.code = codeFor(r.SecurityStamp);
      L.push(['sql', 'BEGIN TRANSACTION → UpdateSecurityStampAsync (old code ' + old + ' becomes invalid)'], ['sql', 'EmailOtpSentAt = now, attempts = 0 → UpdateAsync'], ['', 'GenerateUserTokenAsync → ' + st.code], ['', 'SendEmailAsync (simulated, nothing is sent)'], ['ok', 'COMMIT → Redirect (Post/Redirect/Get)']);
      logLines(L); draw(null); say('ok', 'رمز جديد: **' + st.code + '**. القديم ' + old + ' لم يعد صالحًا.');
    }
    function wrongCode() { var c = st.code === '111111' ? '222222' : '111111'; submit(c); }
    ctl.appendChild(btn('Correct Code', 'ok', function () { submit(st.code); }));
    ctl.appendChild(btn('Wrong Code', 'bad', wrongCode));
    ctl.appendChild(btn('Expired Code (+11 min)', '', function () { if (st.row.EmailOtpSentAt !== null) st.now = st.row.EmailOtpSentAt + 11; submit(st.code); }));
    ctl.appendChild(btn('5 Wrong Codes', 'bad', function () { for (var i = 0; i < 5; i++) wrongCode(); }));
    ctl.appendChild(btn('Resend', 'dark', resend));
    ctl.appendChild(btn('+1 دقيقة', 'sm', function () { st.now++; draw(null); }));
    ctl.appendChild(btn('↻ من البداية', 'sm', function () { fresh(); draw(null); logBox.innerHTML = ''; say('info', 'حساب جديد: أُرسل رمز للتو (t = 0).'); }));
    draw(null); say('info', 'حساب جديد بعد التسجيل: أُرسل رمز للتو (t = 0). جرّب الأزرار.');
  };

  // ================================================================== Database schema (from the entity classes)
  var TABLES = {
    Suppliers: { src: 'Entity.Supplier', x: 20, y: 20, cols: ['Id (PK, int)', 'CompanyName', 'RegistrationNumber (unique)', 'TaxNumber?', 'Email', 'Phone?', 'Address?', 'Category', 'Status (text)', 'ReviewedByUserId? (FK)', 'CreatedAt'], who: '[[fn:Register.OnPostAsync]] (INSERT، Status=Pending)؛ الـ Admin يغيّر Status.' },
    AspNetUsers: { src: 'Entity.ApplicationUser', x: 300, y: 20, cols: ['Id (PK, nvarchar 450)', 'Email / NormalizedEmail', 'EmailConfirmed', 'PasswordHash', 'SecurityStamp', 'LockoutEnd / AccessFailedCount', 'TwoFactorEnabled', '— ours —', 'FullName', 'SupplierId? (FK → Suppliers)', 'IsActive', 'MustChangePassword', 'EmailOtpSentAt?', 'EmailOtpFailedAttempts'], who: 'Identity `CreateAsync` (Register)، `UpdateAsync` (VerifyEmail)، `AccessFailedAsync` (فشل الدخول).' },
    AspNetUserRoles: { x: 580, y: 20, cols: ['UserId (PK, FK)', 'RoleId (PK, FK → AspNetRoles)'], who: '`AddToRoleAsync(user, "Supplier")` في Register.' },
    AspNetRoles: { x: 580, y: 150, cols: ['Id (PK)', 'Name ("Supplier", "Admin", …)'], who: 'Identity (أدوار ثابتة من `SystemRoles`).' },
    Documents: { src: 'Entity.Document', x: 20, y: 300, cols: ['Id (PK)', 'FileName', 'StoragePath', 'ContentType', 'SizeBytes', 'DocumentType', 'UploadedByUserId (FK)', 'SupplierId? (FK)', 'VerificationStatus?', 'UploadedAt'], who: '[[fn:Register.SaveDocumentAsync]] (الملف نفسه على القرص).' },
    FaceTemplates: { src: 'Entity.FaceTemplate', x: 580, y: 280, cols: ['Id (PK, bigint)', 'UserId (FK → AspNetUsers)', 'ProtectedTemplate (varbinary)', 'CreatedAt', 'LastUsedAt?'], who: '[[fn:Face.EnrollAsync]] (INSERT)، [[fn:Face.VerifyLoginAsync]] (قراءة + LastUsedAt).' },
    AuditLogs: { src: 'Entity.AuditLog', x: 300, y: 330, cols: ['Id (PK, bigint)', 'UserId? (FK)', 'Action', 'EntityName', 'EntityId', 'NewValues? (JSON)', 'CreatedAt'], who: 'Register، VerifyEmail، Login، و [[fn:Sign.AuditAsync]] لكل محاولة وجه.' },
    Notifications: { x: 300, y: 520, cols: ['UserId', 'Title', 'Message', 'Link', 'CreatedAt', '(columns used by VerifyEmail)'], who: '[[fn:Verify.OnPostAsync]]: إشعار لكل Admin.' }
  };
  var LINKS = [['AspNetUsers', 'Suppliers', 'SupplierId'], ['AspNetUserRoles', 'AspNetUsers', 'UserId'], ['AspNetUserRoles', 'AspNetRoles', 'RoleId'], ['Documents', 'Suppliers', 'SupplierId'], ['FaceTemplates', 'AspNetUsers', 'UserId'], ['AuditLogs', 'AspNetUsers', 'UserId']];
  W.schema = function (root) {
    var wbox = 240, rowH = 15;
    function height(t) { return 30 + t.cols.length * rowH; }
    var svg = '<svg viewBox="0 0 840 640" role="img" aria-label="Database schema">';
    LINKS.forEach(function (l) {
      var a = TABLES[l[0]], b = TABLES[l[1]];
      var ax = a.x + wbox / 2, ay = a.y + height(a) / 2, bx = b.x + wbox / 2, by = b.y + height(b) / 2;
      svg += '<line x1="' + ax + '" y1="' + ay + '" x2="' + bx + '" y2="' + by + '" stroke="#e11d74" stroke-width="1.6" stroke-dasharray="5 4" opacity=".55"/><text x="' + ((ax + bx) / 2) + '" y="' + ((ay + by) / 2 - 4) + '" font-size="10" fill="#a3104f" text-anchor="middle" class="mono">' + l[2] + '</text>';
    });
    Object.keys(TABLES).forEach(function (name) {
      var t = TABLES[name], ht = height(t);
      svg += '<g class="state-node" data-t="' + name + '"><rect x="' + t.x + '" y="' + t.y + '" width="' + wbox + '" height="' + ht + '" rx="10" fill="#fff" stroke="#e5c3d4" stroke-width="1.5"/><rect x="' + t.x + '" y="' + t.y + '" width="' + wbox + '" height="24" rx="10" fill="#fdf0f6"/><text x="' + (t.x + 10) + '" y="' + (t.y + 17) + '" font-size="13" font-weight="700" fill="#a3104f" class="mono">' + name + '</text>';
      t.cols.forEach(function (c, i) { svg += '<text x="' + (t.x + 10) + '" y="' + (t.y + 40 + i * rowH) + '" font-size="10.5" fill="' + (c.indexOf('—') === 0 ? '#b35200' : '#34415a') + '" class="mono">' + esc(c) + '</text>'; });
      svg += '</g>';
    });
    svg += '</svg>';
    var wrap = h('div.svg-wrap', { html: svg, style: 'direction:ltr' });
    var panel = h('div.note-panel', null, 'اضغط على جدول.');
    root.appendChild(wrap); root.appendChild(panel);
    wrap.querySelectorAll('[data-t]').forEach(function (g) {
      g.addEventListener('click', function () {
        wrap.querySelectorAll('.state-node').forEach(function (x) { x.classList.remove('on'); });
        g.classList.add('on');
        var t = TABLES[g.getAttribute('data-t')];
        panel.innerHTML = '<b class="ltr">' + g.getAttribute('data-t') + '</b><div>من يكتب فيه: ' + md(t.who) + '</div>' + (t.src ? '<div style="margin-top:4px">' + md('الكلاس الحقيقي: [[fn:' + t.src + ']]') + '</div>' : '<div class="small muted">جدول Identity (من `IdentityDbContext`).</div>');
      });
    });
    root.appendChild(h('div.small.muted', null, 'الأعمدة المعروضة هي المرتبطة بالمصادقة. جدول Documents فيه أعمدة مالكين أخرى (Tender، Bid…) لم تُعرض. جدول مفاتيح المرور (Passkeys) خارج نطاق هذا الدرس.'));
  };

  // ================================================================== DB journey (illustrative rows)
  W.dbJourney = function (root, opts) {
    var data = {
      register: [
        ['Suppliers', [['new', 'Id=42 · CompanyName="Acme Trading" · RegistrationNumber="CR-77881" · Category="IT" · Status="Pending" · CreatedAt=2026-11-28 10:00']]],
        ['AspNetUsers', [['new', 'Id="3f2a…" · Email="sara@acme.jo" · PasswordHash="AQAAAAIAAYag…" · EmailConfirmed=false · IsActive=false · SupplierId=42 · EmailOtpSentAt=10:00 · EmailOtpFailedAttempts=0']]],
        ['AspNetUserRoles', [['new', 'UserId="3f2a…" · RoleId=<Supplier>']]],
        ['Documents', [['new', 'Id=310 · SupplierId=42 · DocumentType="CommercialRegistration" · StoragePath="…\\App_Data\\SupplierDocuments\\9c1e….pdf" · VerificationStatus=Pending'], ['new', 'Id=311 · SupplierId=42 · DocumentType="BusinessLicense" · …5ab0….pdf']]],
        ['AuditLogs', [['new', 'Action="SupplierRegistrationStarted" · EntityName="Supplier" · EntityId="42"']]],
        ['File system', [['new', 'App_Data/SupplierDocuments/9c1e….pdf'], ['new', 'App_Data/SupplierDocuments/5ab0….pdf']]],
        ['Not stored anywhere', [['tx', 'OTP code "482913" (computed from SecurityStamp + purpose)'], ['tx', 'Password text (only PasswordHash)']]]
      ],
      enroll: [
        ['FaceTemplates', [['gone', 'Id=1001..1008 (old samples, Replace = true → ExecuteDeleteAsync)'], ['new', 'Id=1009 · UserId="3f2a…" · ProtectedTemplate=0x09F0C1E8…(encrypted bytes) · CreatedAt=10:20'], ['new', 'Id=1010 · …'], ['new', '… 8 rows in total (PickSpreadSamples)']]],
        ['AuditLogs', [['new', 'Action="BiometricEnroll" · NewValues={"method":"face","detail":null,"ip":"127.0.0.1"}']]],
        ['Server memory (ChallengeStore)', [['gone', 'bio:challenge:q3Zk… { Purpose="face-enroll", UserId="3f2a…" } → consumed']]],
        ['Not stored anywhere', [['tx', 'Camera images / video'], ['tx', 'Plain descriptors (only encrypted)']]]
      ],
      login: [
        ['Browser cookies', [['new', '.Orange.SupplierPreAuth=<token> (IdentityStart) → deleted on success'], ['new', '.AspNetCore.Identity.Application=<encrypted principal + orange:biometric-auth-method=biometric-face>']]],
        ['Server memory', [['new', 'bio:challenge:<preauth> { Purpose="supplier-preauth", UserId } (Peek, 300 s)'], ['gone', 'bio:challenge:<face> { Purpose="face-login" } (Consume, 90 s)'], ['chg', 'bio:throttle:ip:… / acct:… (Reset on success)']]],
        ['FaceTemplates', [['chg', 'SELECT … WHERE UserId="3f2a…" → Unprotect → Match → LastUsedAt=2026-12-02 09:14']]],
        ['AspNetUsers', [['chg', 'AccessFailedCount → 0 (ResetAccessFailedCountAsync)']]],
        ['AuditLogs', [['new', 'Action="BiometricStepStarted" (method=face, detail=email)'], ['new', 'Action="BiometricSignIn" (method=biometric-face)']]]
      ]
    }[opts.stage || 'register'];
    var box = h('div.dbmini');
    data.forEach(function (t) {
      box.appendChild(h('div.tbl', null, '<div class="th">' + esc(t[0]) + '</div>' + t[1].map(function (r) { return '<div class="r ' + r[0] + '">' + esc(r[1]) + '</div>'; }).join('')));
    });
    root.appendChild(box);
    root.appendChild(h('div.small.muted', null, 'أخضر = صف جديد · أصفر = تغيّر · مشطوب = حُذف/استُهلك · أزرق = ملاحظة. القيم افتراضية للتعليم.'));
  };

  // ================================================================== runFaceCheck modes
  W.runFaceCheckModes = function (root) {
    var modes = [
      { t: 'Enrollment (PendingApproval)', from: 'bio.enrollFace', a: ["'/Biometrics/FaceEnrollChallenge'", '{ password: password }', "'/Biometrics/FaceEnroll'", '{ replace: replace }'], ch: 'Ctl.FaceEnrollChallenge', sub: 'Ctl.FaceEnroll', why: 'المستخدم مسجّل (Cookie). الحساب من `User`. كلمة المرور تُفحص قبل الكاميرا.' },
      { t: 'Face Login (Login page)', from: 'login.runFaceLogin', a: ["'/Biometrics/FaceChallenge'", '{}', "'/Biometrics/FaceLogin'", '{ returnUrl: loginReturnUrl() }'], ch: 'Ctl.FaceChallenge', sub: 'Ctl.FaceLogin', why: 'لا Cookie دخول. الحساب من PreAuth Cookie. الجسم فارغ عمدًا.' },
      { t: 'Approved supplier on PendingApproval', from: 'bio.signInWithFaceFromSetupPage', a: ["'/Biometrics/FaceSetupChallenge'", '{ password: password }', "'/Biometrics/FaceSetupLogin'", "{ returnUrl: '/Supplier' }"], ch: 'Ctl.FaceSetupChallenge', sub: 'Ctl.FaceSetupLogin', why: 'مسجّل بكلمة المرور، يؤكد الوجه لإنشاء جلسة بطريقة الوجه.' }
    ];
    var tabs = h('div.filters'); var out = h('div');
    root.appendChild(tabs); root.appendChild(out);
    function show(i) {
      tabs.querySelectorAll('button').forEach(function (b, k) { b.classList.toggle('on', k === i); });
      var m = modes[i];
      out.innerHTML = '<table class="t"><tr><th>المعامل</th><th class="ltr">القيمة من ' + esc(OA.fn(m.from).name) + '</th></tr>' +
        ['challengeUrl', 'challengeBody', 'submitUrl', 'extraFields'].map(function (p, k) { return '<tr><td class="ltr">' + p + '</td><td class="ltr"><code>' + esc(m.a[k]) + '</code></td></tr>'; }).join('') + '</table>' +
        '<p>' + md('الطلب الأول ⇒ [[fn:' + m.ch + ']]، والثاني ⇒ [[fn:' + m.sub + ']]. ' + m.why) + '</p>';
    }
    modes.forEach(function (m, i) { tabs.appendChild(btn(esc(m.t), '', function () { show(i); })); });
    show(0);
  };

  // ================================================================== Capture simulator (captureFaceSamples rules)
  W.captureSim = function (root) {
    var CAPTURE_MS = 7000, SAMPLE_MS = 700, NO_FACE_TIMEOUT_MS = 40000, MIN_FACE_WIDTH = 110, SPEED = 4, FRAME = 100;
    var mode = 'one';
    var stage = h('div.cap-stage');
    var cam = h('div.cam', null, '<span class="rec">LIVE 640×480</span>');
    var side = h('div');
    stage.appendChild(h('div', null, [cam, h('div.cam-hint', { 'data-hint': '' })]));
    stage.appendChild(side);
    side.innerHTML = '<div class="small">مدة الثبات (heldFor) — يجب 7000ms</div><div class="meter"><span data-held></span></div><div class="small" style="margin-top:6px">المهلة الكلية — 40000ms</div><div class="meter t"><span data-total></span></div>' +
      '<div class="kv" style="margin-top:8px" data-kv></div><div class="samples" data-samples></div><div data-result></div>';
    var ctl = h('div.btn-row');
    root.appendChild(ctl); root.appendChild(stage);
    var st, timer = null;
    function reset() { clearInterval(timer); st = { t: 0, lastFace: 0, captureStart: null, lastSample: -Infinity, samples: [], cancelled: false, done: false, triedCpu: false }; drawCam(); draw('Hold still and look straight at the camera for 7 seconds.'); }
    function drawCam() {
      var heads = { one: [[115, 60, 80, 100]], none: [], two: [[60, 70, 70, 90], [180, 60, 70, 95]], far: [[140, 90, 36, 46]] }[mode];
      var widths = { one: 160, two: 140, far: 72 };
      cam.querySelectorAll('.head,.face').forEach(function (e) { e.remove(); });
      heads.forEach(function (hd) {
        cam.appendChild(h('div.head', { style: 'left:' + hd[0] + 'px;top:' + hd[1] + 'px;width:' + hd[2] + 'px;height:' + hd[3] + 'px' }));
        cam.appendChild(h('div.face' + (mode === 'far' ? '.small' : mode === 'two' ? '.extra' : ''), { style: 'left:' + (hd[0] - 6) + 'px;top:' + (hd[1] - 6) + 'px;width:' + (hd[2] + 12) + 'px;height:' + (hd[3] + 12) + 'px' }));
      });
      cam.setAttribute('data-width', widths[mode] || 0);
    }
    function vec() { var a = []; for (var i = 0; i < 12; i++) a.push(Math.random()); return a; }
    function draw(hint) {
      if (hint) root.querySelector('[data-hint]').textContent = hint;
      var held = st.captureStart === null ? 0 : st.lastFace - st.captureStart;
      root.querySelector('[data-held]').style.width = Math.min(100, held / CAPTURE_MS * 100) + '%';
      root.querySelector('[data-total]').style.width = Math.min(100, st.t / NO_FACE_TIMEOUT_MS * 100) + '%';
      var noFace = st.t - st.lastFace;
      root.querySelector('[data-kv]').innerHTML = '<span class="k">performance.now()-start</span><span class="v">' + Math.round(st.t) + ' ms</span><span class="k">captureStartTime</span><span class="v">' + (st.captureStart === null ? 'null' : Math.round(st.captureStart)) + '</span><span class="k">heldFor</span><span class="v">' + Math.round(held) + '</span><span class="k">samples.length</span><span class="v">' + st.samples.length + '</span><span class="k">detector</span><span class="v">' + (noFace > 1500 ? 'sensitive (512, 0.3)' : 'fast (416, 0.5)') + (st.triedCpu ? ' · backend=cpu' : '') + '</span>';
      root.querySelector('[data-samples]').innerHTML = st.samples.map(function (s, i) {
        return '<div class="sample' + (s.picked ? ' picked' : '') + '">#' + i + ' t=' + s.t + '<div class="bars">' + s.v.map(function (x) { return '<i style="height:' + Math.round(x * 100) + '%"></i>'; }).join('') + '</div></div>';
      }).join('');
    }
    function tick() {
      st.t += FRAME * SPEED / SPEED * 1; // one simulated frame = 100 ms of camera time
      if (st.cancelled) { stop('Error: "Face verification was cancelled." (code = cancelled) → runFaceCheck finally → stopCamera()', 'warn'); return; }
      var faces = mode === 'none' ? 0 : mode === 'two' ? 2 : 1;
      var width = +cam.getAttribute('data-width');
      if (st.t - st.lastFace > 5000 && !st.triedCpu) st.triedCpu = true;
      var face = faces === 1;
      if (face && width >= MIN_FACE_WIDTH) {
        st.lastFace = st.t;
        if (st.captureStart === null) st.captureStart = st.lastFace;
        var held = st.lastFace - st.captureStart;
        if (st.lastFace - st.lastSample >= SAMPLE_MS || held >= CAPTURE_MS) { st.samples.push({ t: Math.round(held), v: vec() }); st.lastSample = st.lastFace; }
        draw('Hold still: ' + Math.max(0, Math.ceil((CAPTURE_MS - held) / 1000)) + ' seconds remaining.');
        if (held >= CAPTURE_MS && st.samples.length >= 3) { finish(); return; }
      } else {
        st.captureStart = null; st.samples = []; st.lastSample = -Infinity;
        draw(faces > 1 ? 'Only one person should be in view. Restarting the 7-second capture.' : face ? 'Move a little closer to the camera.' : 'Look straight at the camera with light on your face. The 7-second capture will restart.');
      }
      if (st.t >= NO_FACE_TIMEOUT_MS) stop('Error: "No face detected. Make sure your face is well lit and fully in view, then try again." (code = noFace)', 'bad');
    }
    function finish() {
      clearInterval(timer); st.done = true;
      var n = st.samples.length, count = 8;
      if (n > count) for (var i = 0; i < count; i++) st.samples[Math.floor(i * (n - 1) / (count - 1))].picked = true; else st.samples.forEach(function (s) { s.picked = true; });
      draw('✓ return { descriptors: samples }');
      root.querySelector('[data-result]').innerHTML = '<div class="callout ok"><span class="ic">✓</span><div>' + md('اكتمل: ' + n + ' عينة. على السيرفر `CheckSamples` يقبل 3–14 ومدة ≥ 5000ms، ثم `PickSpreadSamples` يختار 8 (البرتقالية). JSON المرسل:') + '<pre class="ltr-block" style="font-size:12px;background:#0d1828;color:#cfe0f5;padding:8px;border-radius:8px;overflow:auto">' + esc('{ "token": "q3Zk…", "descriptors": [' + st.samples.slice(0, 2).map(function (s) { return '{ "t": ' + s.t + ', "v": [' + s.v.slice(0, 3).map(function (x) { return (x - 0.5).toFixed(3); }).join(', ') + ', … 128 ] }'; }).join(', ') + ', … ' + n + ' ], "replace": true }') + '</pre></div></div>';
    }
    function stop(text, kind) { clearInterval(timer); root.querySelector('[data-result]').innerHTML = '<div class="callout ' + (kind === 'bad' ? 'limit' : 'warn') + '"><span class="ic">!</span><div class="ltr-block">' + esc(text) + '</div></div>'; }
    function start() { reset(); root.querySelector('[data-result]').innerHTML = ''; timer = setInterval(tick, FRAME / SPEED); }
    function setMode(m) { mode = m; drawCam(); ctl.querySelectorAll('[data-m]').forEach(function (b) { b.classList.toggle('primary', b.getAttribute('data-m') === m); }); }
    ctl.appendChild(btn('▶ ابدأ الالتقاط', 'dark', start));
    [['one', 'وجه واحد قريب'], ['none', 'لا وجه'], ['two', 'شخص ثانٍ'], ['far', 'وجه بعيد (عرض < 110)']].forEach(function (m) {
      var b = btn(m[1], m[0] === 'one' ? 'primary' : '', function () { setMode(m[0]); }); b.setAttribute('data-m', m[0]); ctl.appendChild(b);
    });
    ctl.appendChild(btn('Cancel and close the camera', 'bad', function () { if (st) st.cancelled = true; }));
    reset();
  };

  // ================================================================== Pipeline visualization (frame → JSON)
  W.pipelineViz = function (root) {
    var steps = [
      { t: 'Camera Frame', w: 'Browser API', d: '`getUserMedia` ⇒ `<video>`. كل إطار صورة 640×480 بكسل. **لا يغادر المتصفح.**', draw: function () { var s = ''; for (var i = 0; i < 256; i++) { var g = 60 + Math.round(120 * Math.random()); s += '<i style="background:rgb(' + g + ',' + (g - 20) + ',' + (g - 40) + ')"></i>'; } return '<div class="tf"><div class="pix">' + s + '</div></div>'; } },
      { t: 'Canvas copy', w: 'Canvas API (ours)', d: '`context.drawImage(video, 0, 0, width, height)` — لتجنب الصورة السوداء على بعض الأجهزة.', draw: function () { return '<code>canvas 640×480</code>'; } },
      { t: 'Face Detection', w: 'face-api.js', d: '`detectAllFaces(canvas, detector)` ⇒ مربع لكل وجه + ثقة. نقبل وجهًا واحدًا بعرض ≥ 110.', draw: function () { return '<code>[{ box: { x: 212, y: 96, width: 168, height: 190 }, score: 0.93 }]</code>'; } },
      { t: 'Landmarks (68)', w: 'face-api.js', d: '`.withFaceLandmarks()` ⇒ 68 نقطة (عيون، أنف، فم، فك) لمحاذاة الوجه.', draw: function () { return '<code>[(231,150), (233,171), … 68 points]</code>'; } },
      { t: 'Descriptor (128)', w: 'face-api.js', d: '`.withFaceDescriptors()` ⇒ `face.descriptor`: Float32Array من 128 رقمًا.', draw: function () { var a = []; for (var i = 0; i < 128; i++) a.push(((Math.random() - 0.5) * 0.4).toFixed(2)); return '<code style="white-space:normal;word-break:break-all">[' + a.join(', ') + ']</code>'; } },
      { t: 'Multiple Samples', w: 'ours (captureFaceSamples)', d: 'عينة كل 700ms خلال 7 ثوانٍ متصلة ⇒ ~11 عينة `{ t, v }`.', draw: function () { return '<code>samples = [{t:0,v}, {t:700,v}, … {t:7016,v}]</code>'; } },
      { t: 'JSON', w: 'ours (runFaceCheck + postJson)', d: '`JSON.stringify({ token, descriptors, replace })` ⇒ POST `/Biometrics/FaceEnroll`.', draw: function () { return '<code>{"token":"q3Zk…","descriptors":[{"t":0,"v":[-0.08,0.12,…]},…],"replace":true}</code>'; } }
    ];
    var flow = h('div.flow'); var detail = h('div.flow-detail'); var i = 0;
    steps.forEach(function (s, k) { var el = h('div.step' + (s.w.indexOf('face-api') >= 0 ? '.lay-s' : s.w.indexOf('ours') >= 0 ? '.lay-h' : '.lay-b'), null, '<span class="lay">' + esc(s.w) + '</span><span class="lbl">' + esc(s.t) + '</span>'); el.addEventListener('click', function () { go(k); }); flow.appendChild(el); });
    function go(k) { i = k; flow.querySelectorAll('.step').forEach(function (e, j) { e.classList.toggle('on', j === k); e.classList.toggle('past', j < k); }); detail.innerHTML = '<b>' + esc(steps[k].t) + '</b> — ' + md(steps[k].d) + '<div style="margin-top:8px;direction:ltr">' + steps[k].draw() + '</div>'; }
    root.appendChild(flow);
    var c = h('div.stepper-ctl'); c.appendChild(btn('Next Step ←', 'primary', function () { go(Math.min(steps.length - 1, i + 1)); })); c.appendChild(btn('→ Previous Step', '', function () { go(Math.max(0, i - 1)); })); root.appendChild(c);
    root.appendChild(detail); go(0);
  };

  // ================================================================== PickSpreadSamples
  W.pickSpread = function (root) {
    var range = h('input', { type: 'range', min: 3, max: 14, value: 11 });
    var out = h('div.samples');
    var formula = h('div.small');
    root.appendChild(h('div.ctrl', null, ['<span>عدد العينات المستقبلة</span>', range, '<output data-n></output>']));
    root.appendChild(out); root.appendChild(formula);
    function draw() {
      var n = +range.value, count = 8, picked = [];
      if (n <= count) for (var k = 0; k < n; k++) picked.push(k);
      else for (var i = 0; i < count; i++) picked.push(Math.floor(i * (n - 1) / (count - 1)));
      root.querySelector('[data-n]').textContent = n;
      var html = '';
      for (var j = 0; j < n; j++) html += '<div class="sample' + (picked.indexOf(j) >= 0 ? ' picked' : '') + '">#' + j + '<br>t≈' + (j * 700) + '</div>';
      out.innerHTML = html;
      formula.innerHTML = md(n <= count ? '`all.Count <= count` ⇒ كل العينات تُحفظ (' + n + ').' : 'الفهارس `i * (' + n + ' - 1) / 7` (قسمة صحيحة) = `' + picked.join(', ') + '` ⇒ 8 صفوف في FaceTemplates.');
    }
    range.addEventListener('input', draw); draw();
  };

  // ================================================================== Data transformation (frame → row)
  W.transform = function (root) {
    var desc = []; for (var i = 0; i < 128; i++) desc.push(+((Math.random() - 0.5) * 0.36).toFixed(4));
    var hex = ''; for (var j = 0; j < 160; j++) hex += '0123456789ABCDEF'[Math.floor(Math.random() * 16)];
    var cards = [
      { h: 'Raw Camera Frame', w: 'المتصفح فقط · Browser API', blob: (function () { var s = ''; for (var i = 0; i < 128; i++) { var g = 70 + Math.round(110 * Math.random()); s += '<i style="background:rgb(' + g + ',' + (g - 25) + ',' + (g - 45) + ')"></i>'; } return '<div class="pix">' + s + '</div>'; })(), p: 'صورة 640×480 (≈ 300 ألف بكسل). **لا تُرسل ولا تُحفظ**.' },
      { h: 'Face Descriptor', w: 'face-api.js ⇒ JSON إلى السيرفر', blob: '<div class="blob">[' + desc.slice(0, 40).join(', ') + ', … 128]</div>', p: '128 رقم float. هذا فقط ما يُرسل في `descriptors[].v`.' },
      { h: 'Protected Template', w: 'السيرفر · ToBytes + Protect', blob: '<div class="blob">512 bytes ⇒ Protect ⇒ 0x' + hex + '…</div>', p: '`ToBytes`: 128×4 = 512 بايت ⇒ `protector.Protect`: تشفير + توقيع (أطول من 512).' },
      { h: 'Stored FaceTemplate Row', w: 'SQL Server · FaceTemplates', blob: '<div class="blob">Id=1009<br>UserId="3f2a…"<br>ProtectedTemplate=0x' + hex.slice(0, 40) + '…<br>CreatedAt=2026-11-28 10:20<br>LastUsedAt=NULL</div>', p: 'صف واحد لكل عينة مختارة (8). لا صورة.' }
    ];
    var grid = h('div.transform'); var i2 = -1;
    var els = cards.map(function (c) { var e = h('div.tf', null, '<span class="where">' + c.w + '</span><h5>' + c.h + '</h5>' + c.blob + '<p>' + md(c.p) + '</p>'); grid.appendChild(e); return e; });
    root.appendChild(grid);
    var ctl = h('div.stepper-ctl');
    function go(k) { i2 = k; els.forEach(function (e, j) { e.classList.toggle('on', j === k); e.classList.toggle('seen', j < k); }); }
    ctl.appendChild(btn('Next ←', 'primary', function () { go(Math.min(3, i2 + 1)); }));
    ctl.appendChild(btn('↻ Replay', '', function () { go(-1); var k = 0; var t = setInterval(function () { go(k++); if (k > 3) clearInterval(t); }, 900); }));
    root.appendChild(ctl);
    go(0);
  };

  // ================================================================== Password decision tree (SignInWithPasswordAsync)
  W.passwordTree = function (root) {
    var s = { exists: 'yes', pwd: 'yes', locked: 'no', confirmed: 'yes', active: 'yes', role: 'supplier', status: 'Pending', chosen: 'supplier', passwordOnly: 'yes', mustChange: 'no' };
    var inputs = h('div.tree-inputs');
    var F = [['exists', 'الحساب موجود', ['yes', 'no']], ['pwd', 'كلمة المرور صحيحة', ['yes', 'no']], ['locked', 'مقفل (LockoutEnd)', ['no', 'yes']], ['confirmed', 'EmailConfirmed', ['yes', 'no']], ['active', 'IsActive', ['yes', 'no']], ['role', 'الدور الحقيقي', ['supplier', 'internal']], ['status', 'Suppliers.Status', ['Pending', 'Approved', 'Rejected', 'Suspended']], ['chosen', 'اختيار المستخدم', ['supplier', 'other']], ['passwordOnly', 'SupplierPasswordOnly', ['yes', 'no']], ['mustChange', 'MustChangePassword', ['no', 'yes']]];
    F.forEach(function (f) {
      var sel = '<select data-k="' + f[0] + '">' + f[2].map(function (o) { return '<option' + (s[f[0]] === o ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select>';
      inputs.insertAdjacentHTML('beforeend', '<label>' + f[1] + ' ' + sel + '</label>');
    });
    var tree = h('div');
    root.appendChild(inputs); root.appendChild(tree);
    inputs.querySelectorAll('select').forEach(function (sel) { sel.addEventListener('change', function () { s[sel.getAttribute('data-k')] = sel.value; draw(); }); });
    function draw() {
      var nodes = [], end = null;
      function n(code, ok, note) { nodes.push({ code: code, ok: ok, note: note }); return ok; }
      (function () {
        if (!n('user = await users.FindByEmailAsync(email)', s.exists === 'yes', s.exists === 'yes' ? 'وُجد' : 'null')) { end = ['bad', '"rejected" → 401 "Invalid email or password."', 'لا Cookie']; return; }
        if (!n('CheckPasswordSignInAsync: CanSignInAsync (RequireConfirmedAccount)', s.confirmed === 'yes', s.confirmed === 'yes' ? 'مسموح' : 'NotAllowed')) { end = ['bad', '"rejected" → 401', 'Identity رفض قبل فحص كلمة المرور']; return; }
        if (!n('CheckPasswordSignInAsync: IsLockedOut', s.locked === 'no', s.locked === 'no' ? 'غير مقفل' : 'مقفل')) { end = ['bad', '"locked" → 423 "…Try again in N minutes."', 'حتى الكلمة الصحيحة']; return; }
        if (!n('CheckPasswordSignInAsync: password', s.pwd === 'yes', s.pwd === 'yes' ? 'Succeeded' : 'Failed → AccessFailedCount++')) { end = ['bad', '"rejected" → 401', '5 أخطاء ⇒ قفل 15 دقيقة']; return; }
        var isSupplier = s.role === 'supplier';
        var allowed = isSupplier ? (s.status === 'Pending' || s.status === 'Approved') : true;
        if (!n('IsActive && EmailConfirmed && supplierAllowed', s.active === 'yes' && allowed, 'IsActive=' + s.active + ', supplierAllowed=' + allowed)) { end = ['bad', '"rejected" → 401', 'كلمة المرور صحيحة لكن الحالة ترفض']; return; }
        var mismatch = (s.chosen === 'supplier' && !isSupplier) || (s.chosen === 'other' && isSupplier);
        if (!n('AccountType choice == real role', !mismatch, mismatch ? 'لا يطابق' : 'يطابق')) { end = ['bad', '"mismatch" → 409', 'لا أحد سجّل دخوله']; return; }
        if (isSupplier && s.status === 'Approved' && s.passwordOnly === 'yes') {
          n('5a: isSupplier && Approved && SupplierPasswordOnly', true, 'biometric.SignInAsync(PasswordStepMethod)');
          n('AccountAllowedAsync (re-check)', true, 'Approved ✓');
          end = ['ok', '"signedIn" → 200 { redirect: "' + (s.mustChange === 'yes' ? '/Identity/Account/FirstLoginPasswordChange' : '/Supplier') + '" }', 'Cookie + Claim supplier-password-step (RememberMe ignored)'];
          return;
        }
        n('5b: signInManager.SignInAsync(user, RememberMe)', true, 'Cookie عادية + AuditLog "SignIn"');
        var dest = s.mustChange === 'yes' ? '/Identity/Account/FirstLoginPasswordChange' : isSupplier ? '/Identity/Account/PendingApproval' : 'ReturnUrl or WorkspaceUrlAsync (e.g. /Admin)';
        n('6: destination', true, dest);
        end = ['ok', '"signedIn" → 200 { redirect: "' + dest + '" }', isSupplier ? 'Cookie بلا Claim ⇒ الـ Gate يمنع /Supplier' : 'Cookie عادية'];
      })();
      tree.innerHTML = nodes.map(function (x) { return '<div class="tree-node ' + (x.ok ? 'path' : 'end-bad') + '"><code>' + esc(x.code) + '</code> <span class="small">← ' + esc(x.note) + '</span></div>'; }).join('') +
        '<div class="tree-node ' + (end[0] === 'ok' ? 'end-ok' : 'end-bad') + '"><b class="ltr">' + esc(end[1]) + '</b><div class="small">' + esc(end[2]) + '</div></div>';
    }
    draw();
  };

  // ================================================================== Open redirect check (IsLocalUrl rules)
  W.openRedirect = function (root) {
    var input = h('input', { type: 'text', value: 'https://evil.example/login', style: 'width:100%;padding:8px 10px;border-radius:10px;border:1px solid #e2e6ee;font-family:var(--mono);direction:ltr' });
    var out = h('div', { style: 'margin-top:8px' });
    var ex = h('div.btn-row');
    ['/Supplier', '/Identity/Account/PendingApproval', 'https://evil.example', '//evil.example', '/\\evil.example', '~/Supplier', 'Supplier'].forEach(function (v) { ex.appendChild(btn('<span class="ltr">' + esc(v) + '</span>', 'sm', function () { input.value = v; check(); })); });
    function isLocal(u) {
      if (!u) return false;
      if (u[0] === '/') { if (u.length === 1) return true; return u[1] !== '/' && u[1] !== '\\'; }
      if (u[0] === '~' && u[1] === '/') { if (u.length === 2) return true; return u[2] !== '/' && u[2] !== '\\'; }
      return false;
    }
    function check() { var ok = isLocal(input.value.trim()); out.innerHTML = '<div class="callout ' + (ok ? 'ok' : 'limit') + '"><span class="ic">' + (ok ? '✓' : '✕') + '</span><div>' + md(ok ? '`IsLocalUrl` = true ⇒ يُستعمل كـ returnUrl.' : '`IsLocalUrl` = false ⇒ `LocalOrNull` يعيد null ⇒ يُتجاهل ويُستعمل Workspace الدور.') + '</div></div>'; }
    input.addEventListener('input', check);
    root.appendChild(input); root.appendChild(ex); root.appendChild(out);
    root.appendChild(h('div.small.muted', null, 'تقريب تعليمي لقواعد `IUrlHelper.IsLocalUrl` في ASP.NET Core.'));
    check();
  };

  // ================================================================== Cookie comparison timeline (face login)
  W.cookieCompare = function (root) {
    var steps = [
      { t: 'GET /Identity/Account/Login', br: [], mem: [], note: '`OnGetAsync` ⇒ `preAuth.End` (لا شيء).' },
      { t: 'POST ?handler=IdentityStart (email)', br: [['pre', '.Orange.SupplierPreAuth = 9xQ… (HttpOnly, Secure, Strict, 300s)']], mem: ['bio:challenge:9xQ… ⇒ { Purpose: "supplier-preauth", UserId: "3f2a…", ExpiresAt: +300s }'], note: '`PreAuth.Begin`. **ليس دخولًا**.' },
      { t: 'POST /Biometrics/FaceChallenge', br: [['pre', '.Orange.SupplierPreAuth = 9xQ…']], mem: ['bio:challenge:9xQ… (Peek: باقٍ)', 'bio:challenge:q3Z… ⇒ { Purpose: "face-login", UserId: "3f2a…", +90s }'], note: 'الحساب من `preAuth.UserId` ⇒ Token وجه.' },
      { t: 'POST /Biometrics/FaceLogin (success)', br: [['auth', '.AspNetCore.Identity.Application = CfDJ8… (claims + orange:biometric-auth-method=biometric-face)']], mem: ['q3Z… consumed (Consume)', '9xQ… removed (preAuth.End)'], note: '`SignInWithClaimsAsync` كتب Cookie الدخول، و `preAuth.End` حذف الـ PreAuth Cookie.' },
      { t: 'GET /Supplier', br: [['auth', '.AspNetCore.Identity.Application = CfDJ8…']], mem: [], note: '`ValidateCookieAsync` ✓ ⇒ `SupplierApprovalGate`: Approved + biometric-face ✓.' }
    ];
    var i = 0; var view = h('div');
    root.appendChild(view);
    var ctl = h('div.stepper-ctl');
    ctl.appendChild(btn('Next Step ←', 'primary', function () { i = Math.min(steps.length - 1, i + 1); draw(); }));
    ctl.appendChild(btn('→ Previous', '', function () { i = Math.max(0, i - 1); draw(); }));
    root.appendChild(ctl);
    function draw() {
      var s = steps[i];
      view.innerHTML = '<div class="small muted">الخطوة ' + (i + 1) + '/' + steps.length + '</div><h4 class="ltr" style="text-align:right">' + esc(s.t) + '</h4><div class="store"><div class="box"><h5>المتصفح: Cookies</h5>' +
        (s.br.length ? s.br.map(function (c) { return '<div class="cookie ' + c[0] + '">' + esc(c[1]) + '</div>'; }).join('') : '<div class="small muted">لا شيء</div>') +
        '</div><div class="box"><h5>ذاكرة السيرفر: ChallengeStore</h5>' + (s.mem.length ? s.mem.map(function (m) { return '<div class="row">' + esc(m) + '</div>'; }).join('') : '<div class="small muted">لا شيء</div>') + '</div></div><p>' + md(s.note) + '</p>';
    }
    draw();
  };

  // ================================================================== Match visualizer (a faithful port of FaceService.Match + CheckSamples' face checks)
  W.matchSim = function (root) {
    var N = 128;
    function gauss() { var u = 1 - Math.random(), v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
    function randVec(sd) { var a = new Array(N); for (var i = 0; i < N; i++) a[i] = gauss() * sd; return a; }
    function add(a, b, k) { return a.map(function (x, i) { return x + (k == null ? 1 : k) * b[i]; }); }
    function distance(a, b) { var s = 0; for (var i = 0; i < a.length; i++) { var d = a[i] - b[i]; s += d * d; } return Math.sqrt(s); }
    function closest(d, t) { var c = Infinity; t.forEach(function (x) { var v = distance(d, x); if (v < c) c = v; }); return c; }
    function average(live) { var a = new Array(N).fill(0); live.forEach(function (s) { for (var i = 0; i < N; i++) a[i] += s[i] / live.length; }); return a; }
    var A = randVec(0.09), C = randVec(0.09), B = add(A.map(function (x) { return x * 0.6; }), C.map(function (x) { return x * 0.8; }));
    var templates = [];
    for (var t = 0; t < 8; t++) templates.push(add(A, randVec(0.02)));
    var p = { mix: 0, noise: 0.02, thr: 0.5, n: 11 };
    var ctl = h('div');
    function slider(key, label, min, max, step, fmt) {
      var r = h('input', { type: 'range', min: min, max: max, step: step, value: p[key] });
      var o = h('output');
      var row = h('div.ctrl', null, ['<span>' + label + '</span>', r, o]);
      function upd() { p[key] = +r.value; o.textContent = fmt(p[key]); }
      r.addEventListener('input', function () { upd(); compute(); });
      upd(); ctl.appendChild(row);
      return { set: function (v) { r.value = v; upd(); } };
    }
    var sMix = slider('mix', 'الشخص أمام الكاميرا (0 = صاحب الحساب، 1 = شخص آخر)', 0, 1, 0.05, function (v) { return v.toFixed(2); });
    var sNoise = slider('noise', 'ضجيج الإطار (إضاءة / حركة)', 0.005, 0.05, 0.0025, function (v) { return v.toFixed(3); });
    var sThr = slider('thr', 'FaceMatchThreshold', 0.3, 0.7, 0.01, function (v) { return v.toFixed(2); });
    var sN = slider('n', 'عدد العينات الحية', 3, 14, 1, function (v) { return String(v); });
    var presets = h('div.btn-row');
    [['نفس الشخص', 0, 0.02], ['شخص آخر', 1, 0.02], ['شبيه جدًا', 0.5, 0.02], ['إضاءة سيئة', 0, 0.038]].forEach(function (x) {
      presets.appendChild(btn(x[0], 'sm', function () { sMix.set(x[1]); sNoise.set(x[2]); sThr.set(0.5); compute(); }));
    });
    presets.appendChild(btn('↻ عينات جديدة', 'sm', compute));
    var grid = h('div.match-grid');
    var chart = h('div.svg-wrap');
    var rules = h('div');
    grid.appendChild(h('div', null, [ctl, presets, chart]));
    grid.appendChild(rules);
    root.appendChild(grid);
    function compute() {
      var person = add(A, add(B, A, -1), p.mix);
      var live = []; for (var i = 0; i < p.n; i++) live.push(add(person, randVec(p.noise)));
      // CheckSamples (face part): largest pairwise distance.
      var largest = 0; for (var a = 0; a < live.length; a++) for (var b = a + 1; b < live.length; b++) largest = Math.max(largest, distance(live[a], live[b]));
      var best = live.map(function (s) { return closest(s, templates); });
      var matching = best.filter(function (d) { return d <= p.thr; }).length;
      var required = Math.max(3, Math.ceil(best.length * 0.6));
      var avg = best.length ? closest(average(live), templates) : Infinity;
      var checkOk = largest <= 0.55 && largest !== 0;
      var matched = best.length > 0 && matching >= required && avg <= p.thr;
      // Chart
      var W2 = 520, H2 = 220, maxD = 1.2, bw = (W2 - 60) / best.length;
      var svg = '<svg viewBox="0 0 ' + W2 + ' ' + H2 + '" style="direction:ltr">';
      function y(d) { return H2 - 30 - Math.min(d, maxD) / maxD * (H2 - 50); }
      best.forEach(function (d, i) { var x = 40 + i * bw; svg += '<rect x="' + (x + 3) + '" y="' + y(d) + '" width="' + (bw - 6) + '" height="' + (H2 - 30 - y(d)) + '" rx="4" fill="' + (d <= p.thr ? '#12a150' : '#d93a4a') + '" opacity=".85"/><text x="' + (x + bw / 2) + '" y="' + (y(d) - 4) + '" font-size="9" text-anchor="middle" fill="#34415a" class="mono">' + d.toFixed(2) + '</text><text x="' + (x + bw / 2) + '" y="' + (H2 - 14) + '" font-size="9" text-anchor="middle" fill="#5b6878" class="mono">#' + i + '</text>'; });
      svg += '<line x1="34" x2="' + (W2 - 10) + '" y1="' + y(p.thr) + '" y2="' + y(p.thr) + '" stroke="#ff7900" stroke-width="2" stroke-dasharray="6 4"/><text x="' + (W2 - 12) + '" y="' + (y(p.thr) - 5) + '" font-size="11" text-anchor="end" fill="#b35200" class="mono">threshold ' + p.thr.toFixed(2) + '</text>';
      svg += '<line x1="34" x2="' + (W2 - 10) + '" y1="' + y(avg) + '" y2="' + y(avg) + '" stroke="#2563eb" stroke-width="1.5"/><text x="' + (W2 - 12) + '" y="' + (y(avg) + 14) + '" font-size="11" text-anchor="end" fill="#2563eb" class="mono">average ' + (isFinite(avg) ? avg.toFixed(3) : '∞') + '</text>';
      svg += '<text x="8" y="14" font-size="10" fill="#5b6878" class="mono">best distance per live sample (ClosestDistance)</text></svg>';
      chart.innerHTML = svg;
      function rule(ok, html) { return '<div class="rule ' + (ok ? 'pass' : 'fail') + '"><span class="mark">' + (ok ? '✓' : '✕') + '</span><div>' + md(html) + '</div></div>'; }
      rules.innerHTML =
        rule(checkOk, '**CheckSamples (قبل Match)** — أكبر مسافة بين عينتين: `largest = ' + largest.toFixed(3) + (largest > 0.55 ? ' > 0.55` ⇒ "The captured samples are not all the same face…"' : ' <= 0.55` ✓')) +
        (checkOk ? rule(best.length > 0, '**عينات موجودة**: `bestDistances.Count = ' + best.length + '`') +
          rule(matching >= required, '**Rule 2** — `matchingSamples = ' + matching + '` ، `requiredSamples = max(3, ceil(' + best.length + ' * 0.6)) = ' + required + '`') +
          rule(avg <= p.thr, '**Rule 3** — `averageDistance = ' + avg.toFixed(3) + (avg <= p.thr ? ' <= ' : ' > ') + p.thr.toFixed(2) + '`') +
          '<div class="decision ' + (matched ? 'yes' : 'no') + '">' + (matched ? 'Match ✓ ⇒ BiometricResult.Ok' : 'No Match ✕ ⇒ "Face verification failed."') + '</div>'
          : '<div class="decision no">مرفوض قبل المقارنة</div>') +
        '<p class="small muted">' + md('القوالب: 8 Descriptors مصطنعة لـ «صاحب الحساب». بعد النجاح في الكود الحقيقي يأتي فحص الأهلية في `SignInAsync` (ليس هنا).') + '</p>';
    }
    compute();
  };

  // ================================================================== Call chain from the real code
  W.callChain = function (root, opts) {
    var graph = OA.callGraph();
    var seen = {};
    function walk(id, depth) {
      var f = OA.fn(id);
      if (!f) return '';
      var html = '<div class="ci"><a href="#/fn/' + encodeURIComponent(id) + '" class="gnode custom">' + esc(f.name) + '</a>';
      if (seen[id] || depth > 5) return html + (seen[id] ? ' <span class="small muted">(أعلاه)</span>' : '') + '</div>';
      seen[id] = true;
      var calls = graph.callees[id] || [];
      var builtins = calls.filter(function (c) { return c.type === 'builtin'; }).map(function (c) { return c.name; });
      if (builtins.length) html += ' <span class="small" style="color:#046b67">⟶ ' + esc(builtins.slice(0, 6).join(', ')) + (builtins.length > 6 ? '…' : '') + '</span>';
      calls.forEach(function (c) {
        if (c.type === 'custom') html += walk(c.id, depth + 1);
        if (c.type === 'http') html += '<div class="ci"><span class="badge b-browser">HTTP ' + esc(c.http) + '</span>' + walk(c.id, depth + 1) + '</div>';
      });
      return html + '</div>';
    }
    root.appendChild(h('div.chain-list', { html: walk(opts.root, 0) }));
    root.appendChild(h('div.small.muted', null, 'مستخرج تلقائيًا من الاستدعاءات الموجودة في الكود الحالي (برتقالي = كودنا، فيروزي = Built-in/Library، أزرق = طلب HTTP).'));
  };
})();
