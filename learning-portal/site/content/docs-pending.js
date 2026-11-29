// PendingApproval page, the SupplierApprovalGate middleware, cookie validation and the admin decision.

OA_DOC('Pending.Class', {
  idea: 'الصفحة محمية بـ `[Authorize(Roles = SystemRoles.Supplier)]`: يجب أن يكون الطلب مصحوبًا بـ Cookie دخول، وأن تحمل الهوية دور Supplier. الخصائص الأربع تُملأ في `OnGetAsync` ويقرأها الـ View ليقرر ما يعرض.',
  notes: [
    { m: '[Authorize(Roles = SystemRoles.Supplier)]', t: '`[Authorize]` من ASP.NET Core: بلا Cookie ⇒ تحويل إلى Login؛ مع Cookie بلا دور Supplier ⇒ Access Denied. **لا يفحص حالة الشركة** — هذا ما يجعل المورد Pending قادرًا على فتح هذه الصفحة.', syn: ['[Authorize]', 'Roles'] },
    { m: 'public int FaceTemplateCount { get; set; }', t: 'عدد صفوف `FaceTemplates` للحساب. إذا > 0 ⇒ الوجه مسجّل.' },
    { m: 'public bool CompanyApproved { get; set; }', t: 'هل `Suppliers.Status == Approved`؟ يغيّر العنوان والأزرار.' }
  ]
});

OA_DOC('Pending.OnGetAsync', {
  idea: 'تجهّز صفحة «ما بعد التحقق»: تعدّ وسائل الهوية المسجلة (وجه/مفتاح)، تقرأ حالة الشركة، وتقرر: مورد معتمد دخل بطريقة هوية معروفة ⇒ مباشرة إلى `/Supplier`؛ Pending أو Approved ⇒ اعرض الصفحة؛ Rejected أو Suspended ⇒ ممنوع.',
  callers: 'يصل المورد إليها بعد `VerifyEmail` (Redirect)، أو بعد Login بكلمة المرور لمورد Pending، أو عندما يحوّله `SupplierApprovalGate` من صفحة محمية.',
  notes: [
    { m: 'public async Task<IActionResult> OnGetAsync(bool faceRegistered = false)', t: '`bool faceRegistered = false` معامل اختياري بقيمة افتراضية؛ يأتي من `?faceRegistered=true` إن وُجد (تستعمله اختبارات AuthSmoke). التدفق الحالي بعد تسجيل الوجه في هذه الصفحة يذهب إلى `?handler=Enrolled` بدلًا منه.', syn: ['Optional Parameters'] },
    { m: 'ApplicationUser? user = await users.GetUserAsync(User);', t: '`User` (بحرف كبير) خاصية جاهزة في `PageModel` نوعها `ClaimsPrincipal`: هوية الطلب الحالي كما قرأها ASP.NET Core من الـ Cookie. `GetUserAsync` (Identity) يأخذ رقم الحساب من Claims ويقرأ الصف من `AspNetUsers`. `user` (بحرف صغير) متغيرنا المحلي.', syn: ['?', 'await', 'Claims'] },
    { m: 'if (user == null || user.SupplierId == null || !user.EmailConfirmed)', t: 'فحص دفاعي: الحساب يجب أن يكون حساب مورد مؤكّد البريد.', syn: ['||'] },
    { m: 'FaceTemplateCount = await db.FaceTemplates.CountAsync(t => t.UserId == user.Id);', t: 'SQL تقريبي: `SELECT COUNT(*) FROM FaceTemplates WHERE UserId = @id`.', syn: ['Lambda Expressions', 'LINQ'] },
    { m: 'PasskeyCount = (await users.GetPasskeysAsync(user)).Count;', t: 'عدد مفاتيح المرور (Fingerprint/Phone). الأقواس حول `await …` ضرورية لنأخذ `.Count` من النتيجة وليس من الـ Task.', syn: ['await'] },
    { m: 'SupplierStatus? status = await db.Suppliers.AsNoTracking()', t: 'قراءة حالة الشركة فقط. `AsNoTracking` لأننا لن نعدّلها.', syn: ['?', 'LINQ'] },
    { m: '.Select(s => (SupplierStatus?)s.Status)', t: 'Cast إلى `SupplierStatus?` حتى يعيد `SingleOrDefaultAsync` قيمة null (وليس `Pending` = أول قيمة في الـ Enum) إذا لم توجد الشركة.', syn: ['Cast', 'enum'] },
    { m: 'string? method = User.FindFirstValue(BiometricSignInService.AuthenticationMethodClaim);', t: 'طريقة الدخول المحفوظة داخل الـ Cookie: `biometric-face` أو `biometric-passkey` أو `supplier-password-step`، أو null إن كانت Cookie عادية (مثل التي ينشئها VerifyEmail).', syn: ['Claims'] },
    { m: 'if (CompanyApproved && BiometricSignInService.IsKnownMethod(method))', t: 'مورد معتمد ودخل بطريقة معروفة ⇒ لا داعي للبقاء هنا.', syn: ['&&'] },
    { m: 'return LocalRedirect("/Supplier");', t: '`LocalRedirect` لا يقبل إلا عنوانًا داخل الموقع.' },
    { m: 'if (status == SupplierStatus.Pending || status == SupplierStatus.Approved)', t: 'الحالتان المسموحتان لعرض الصفحة.', syn: ['||', 'enum'] },
    { m: 'return Forbid();', n: 2, t: 'Rejected أو Suspended ⇒ 403. (وفي الواقع `ValidateCookieAsync` يرفض Cookie هؤلاء قبل الوصول هنا.)' }
  ],
  vars: [{ s: 'مورد Pending سجّل وجهه للتو', rows: [
    ['FaceTemplateCount', '0', '8', 'بعد EnrollAsync'],
    ['PasskeyCount', '0', '0', ''],
    ['status', '—', 'Pending', ''],
    ['CompanyApproved', 'false', 'false', ''],
    ['method', '—', 'null', 'Cookie من VerifyEmail'],
    ['النتيجة', '—', 'Page()', 'العنوان: Pending Administrator Approval']
  ]}],
  fail: [
    { c: 'لا Cookie / ليس Supplier', r: '`[Authorize]` يمنع قبل تنفيذ الدالة (Login أو Access Denied).' },
    { c: 'user == null || SupplierId == null || !EmailConfirmed', r: 'Forbid().' },
    { c: 'status = Rejected / Suspended', r: 'Forbid().' }
  ],
  viva: {
    short: 'PendingApproval هي محطة المورد بعد تأكيد البريد: يسجل فيها وجهه أو مفتاحه وينتظر الـ Admin. يدخلها لأن `[Authorize]` يطلب دور Supplier فقط، بينما الـ Middleware يمنعه من الـ Workspace حتى تصبح الشركة Approved.',
    follow: [
      { q: 'ما الفرق بين حالة الحساب وحالة الشركة؟', a: 'الحساب في `AspNetUsers` (`EmailConfirmed`، `IsActive`، `LockoutEnd`). الشركة في `Suppliers.Status` (Pending/Approved/Rejected/Suspended). تأكيد البريد يغيّر الحساب فقط؛ اعتماد الـ Admin يغيّر الشركة فقط.' },
      { q: 'هل يستطيع تسجيل وجهه قبل الموافقة؟', a: 'نعم. `EnrollmentAllowedAsync` تسمح لـ Pending أو Approved، و `SupplierApprovalGate` يستثني مسارات التسجيل. لكن الدخول بالوجه يحتاج Approved.' }
    ]
  }
});

OA_DOC('Pending.OnGetEnrolledAsync', {
  idea: 'بعد نجاح تسجيل الوجه (أو الهاتف) في هذه الصفحة، يسجّل خروج المورد ويعيده إلى صفحة Login ليبدأ دخولًا جديدًا بطريقته المسجلة.',
  callers: '`enrollFace()` تقرأ `data-enrolled-url` من `#bio-root` وتنتقل إليه بعد النجاح: `/Identity/Account/PendingApproval?handler=Enrolled` ⇒ GET Handler اسمه `OnGet` + `Enrolled` + `Async`.',
  notes: [
    { m: 'await signInManager.SignOutAsync();', t: 'يحذف Cookie الدخول. الجلسة القديمة (التي أنشأها VerifyEmail بلا Claim طريقة) تنتهي.', syn: ['await'] },
    { m: 'return RedirectToPage("./Login");', t: 'إلى صفحة الدخول مع رسالة «Identity enrolled». الشركة إن كانت Pending سيدخل بكلمة المرور ويعود هنا؛ إن كانت Approved يستطيع الدخول بالوجه.' }
  ],
  viva: { short: 'بعد تسجيل الوجه نخرج المورد ونعيده إلى Login حتى تبدأ جلسة جديدة بطريقة الدخول الصحيحة، بدل الاستمرار بجلسة التحقق من البريد.' }
});

OA_DOC('PendingView.Panel', {
  idea: 'لوحة الصفحة: `#bio-root` يحمل `data-enrolled-url`، وحقل كلمة المرور `#bioPassword`، وبطاقة الوجه بزر `#btnFaceEnroll` الذي يربطه `biometric.js` بـ `enrollFace()`. الزر `#btnFaceSetupLogin` يظهر فقط إذا كان الوجه مسجلًا والشركة معتمدة.',
  notes: [
    { m: 'data-enrolled-url="/Identity/Account/PendingApproval?handler=Enrolled"', t: 'Data Attribute تقرؤه JavaScript بعد نجاح التسجيل لتعرف إلى أين تنتقل. وجوده يجعل `enrollFace()` تنتقل بدل أن تعيد تحميل الصفحة.', syn: ['data-* attributes'] },
    { m: '@Html.AntiForgeryToken()', t: 'يكتب حقلًا مخفيًا `__RequestVerificationToken`. `getAntiForgeryToken()` في biometric.js تقرؤه وترسله في ترويسة كل `postJson`، و `[ValidateAntiForgeryToken]` على السيرفر يتحقق منه.', syn: ['[ValidateAntiForgeryToken]'] },
    { m: '<input id="bioPassword" type="password" autocomplete="current-password" />', t: 'كلمة المرور الحالية: تُطلب قبل فتح الكاميرا (`FaceEnrollChallenge` يتحقق منها).' },
    { m: '@if (faceDone && Model.CompanyApproved)', t: 'Razor: شرط C# داخل HTML. زر «Verify face and enter workspace» يظهر للمورد المعتمد الذي سجّل وجهه.', syn: ['Razor syntax'] },
    { m: '<button id="btnFaceEnroll" type="button"', t: 'زر التسجيل؛ نصه «Start face enrollment» أو «Replace face samples».' },
    { m: '<button type="button" id="btnFaceCancel" class="as-secondary" data-bio-keep>Cancel and close the camera</button>', t: '`data-bio-keep` يجعل `setBiometricButtonsDisabled` يتركه مفعّلًا أثناء الالتقاط.' }
  ]
});

OA_DOC('PendingView.Scripts', {
  idea: 'ترتيب تحميل السكربتات: `biometric.js` أولًا (يعرّف `enrollFace` و `runFaceCheck`…) ثم سكربت الهاتف ثم الرسوم المتحركة.',
  notes: [{ m: '<script src="~/js/biometric.js" asp-append-version="true"></script>', t: '`asp-append-version` يضيف بصمة الملف إلى الرابط حتى لا يستعمل المتصفح نسخة قديمة مخزنة.' }]
});

OA_DOC('Gate.Class', {
  idea: 'قائمة المسارات التي يحتاجها مورد Pending لتسجيل وسيلة هويته؛ يسمح بها الـ Middleware رغم أن الشركة غير معتمدة.',
  notes: [
    { m: '"/Biometrics/FaceEnrollChallenge", "/Biometrics/FaceEnroll",', t: 'مسارا تسجيل الوجه. بدون هذا الاستثناء سيرد الـ Middleware بـ 403 على `fetch` من PendingApproval.' }
  ]
});

OA_DOC('Gate.InvokeAsync', {
  idea: 'Middleware يعمل في كل طلب بعد `UseAuthentication`. لمورد مسجّل الدخول يفتح صفحة محمية أو `/Supplier`: يسمح فقط إذا كانت الشركة Approved **و** الجلسة جاءت من Face أو Passkey أو (ما دام `SupplierPasswordOnly = true`) خطوة كلمة المرور لمورد معتمد. غير ذلك: GET ⇒ تحويل إلى PendingApproval، وغيره ⇒ 403.',
  without: 'أي مورد Pending سجّل دخوله بكلمة المرور يستطيع فتح `/Supplier` مباشرة.',
  callers: 'مسجّل في `Program.cs`: `app.UseMiddleware<SupplierApprovalGate>();` بين `UseAuthentication` و `UseAuthorization`.',
  notes: [
    { m: 'if (!NeedsApprovedSupplier(context))', t: '[[fn:Gate.NeedsApprovedSupplier]]: هل هذا الطلب يخص موردًا يفتح شيئًا محميًا؟ إن لا ⇒ مرّر الطلب كما هو `await next(context)`.' },
    { m: 'bool approved = await db.Users.AsNoTracking()', t: 'يقرأ من قاعدة البيانات (ليس من الـ Cookie) هل شركة الحساب Approved الآن.', syn: ['LINQ'] },
    { m: 'string? method = context.User.FindFirstValue(BiometricSignInService.AuthenticationMethodClaim);', t: 'Claim طريقة الدخول من الـ Cookie الموقّعة (لا يمكن للمتصفح تزويرها لأن الـ Cookie محمية بـ Data Protection).', syn: ['Claims'] },
    { m: 'methodAccepted = options.SupplierPasswordOnly;', t: 'قرار المالك (2026-11-15): مورد معتمد يدخل بكلمة المرور مقبول ما دام الإعداد true (الافتراضي).' },
    { m: 'context.Response.Redirect(context.Request.PathBase + "/Identity/Account/PendingApproval");', t: 'طلب صفحة ⇒ تحويل إلى PendingApproval. هذا سبب «لماذا أعود دائمًا إلى PendingApproval».' },
    { m: 'context.Response.StatusCode = StatusCodes.Status403Forbidden;', t: 'طلب fetch/POST ⇒ 403 مع نص يشرح السبب.' }
  ],
  viva: { short: 'SupplierApprovalGate هو الحارس: الـ `[Authorize]` يتحقق أنك مورد، والـ Gate يتحقق أن شركتك معتمدة وأن الجلسة جاءت بطريقة مقبولة. هو ما يمنع المورد Pending من الـ Workspace.' }
});

OA_DOC('Gate.NeedsApprovedSupplier', {
  idea: 'تقرر إن كان على الطلب أن يمر بفحص «مورد معتمد»: فقط لمستخدم مسجّل بدور Supplier يفتح Endpoint عليه `[Authorize]` (وليس `[AllowAnonymous]`) أو أي شيء تحت `/Supplier`، باستثناء PendingApproval و Logout ومسارات التسجيل.',
  notes: [
    { m: 'endpoint.Metadata.GetMetadata<IAuthorizeData>() != null &&', t: 'يقرأ Metadata الـ Endpoint: هل عليه `[Authorize]`؟', syn: ['Generics'] },
    { m: 'if (path.StartsWithSegments("/Identity/Account/PendingApproval", StringComparison.OrdinalIgnoreCase))', t: '**الاستثناء الذي يجيب عن السؤال**: PendingApproval لا تحتاج شركة معتمدة.' },
    { m: 'foreach (string allowedPath in PendingEnrollmentPaths)', t: 'مسارات تسجيل الوجه/المفتاح مستثناة أيضًا (مقارنة كاملة `Equals`).', syn: ['foreach'] }
  ]
});

OA_DOC('Access.ValidateCookieAsync', {
  idea: 'تعمل في **كل طلب** يحمل Cookie الدخول (حدث `OnValidatePrincipal` في Program.cs). أولًا فحص Identity للـ Security Stamp (`ValidationInterval = TimeSpan.Zero` أي كل مرة)، ثم تعيد قراءة الحساب والشركة من قاعدة البيانات: إن لم يعد مسموحًا (معطّل، بريد غير مؤكد، شركة Rejected/Suspended) ترفض الـ Cookie وتسجّل الخروج فورًا.',
  without: 'لو أوقف الـ Admin شركة، يبقى موظفها داخلًا حتى تنتهي الـ Cookie (8 ساعات).',
  notes: [
    { m: 'signInMethod = context.Principal.FindFirstValue(BiometricSignInService.AuthenticationMethodClaim);', t: 'نحفظ Claim طريقة الدخول قبل فحص الـ Stamp لأنه قد يبني هوية جديدة بدونها.' },
    { m: 'await stampValidator.ValidateAsync(context);', t: 'فحص Identity: إذا تغيّر `SecurityStamp` (تغيير كلمة مرور مثلًا) تُرفض الـ Cookie القديمة.' },
    { m: 'identity.AddClaim(new Claim(BiometricSignInService.AuthenticationMethodClaim, signInMethod!));', t: 'نعيد Claim الطريقة إلى الهوية الجديدة حتى لا يفقد المورد طريقته (وإلا حوّله الـ Gate إلى PendingApproval).', syn: ['!'] },
    { m: 'allowed = user.SupplierId != null && companyPendingOrApproved;', t: 'مورد: يكفي Pending أو Approved لإبقاء الجلسة (حتى يصل إلى PendingApproval).' },
    { m: 'context.RejectPrincipal();', t: 'رفض الهوية + `SignOutAsync` ⇒ المستخدم صار غير مسجّل.' }
  ]
});

OA_DOC('Review.Decide', {
  idea: 'قرار الـ Admin في شاشة مراجعة الموردين (Pending ⇒ Approved أو Rejected) داخل Transaction بعزل Serializable وقفل للصف. يشترط ملاحظات، وأن يكون البريد مؤكدًا، ووجود شهادة السجل التجاري على القرص قبل الاعتماد. يحدّث حالة المستندات، يكتب Audit، ويرسل إشعارًا لحسابات الشركة.',
  notes: [
    { m: 'TenderWorkflowService.Require(company?.Status == SupplierStatus.Pending, "This supplier is not awaiting a registration review.");', t: 'لا يُراجع إلا Pending.' },
    { m: 'company.Status = approve ? SupplierStatus.Approved : SupplierStatus.Rejected;', t: '**هنا فقط** تصبح الشركة Approved. `? :` عامل شرطي ثلاثي.', syn: ['?:'] }
  ]
});

OA_DOC('Admin.ReviewTransitions', {
  idea: 'الانتقالات المسموحة في خدمة الـ Admin الأخرى: Pending ⇒ Approved/Rejected، Approved ⇒ Suspended، Suspended/Rejected ⇒ Approved. لا يوجد انتقال يعيد الشركة إلى Pending.',
  notes: [{ m: '(supplier.Status == SupplierStatus.Approved &&', t: 'التعليق فوق الكتلة «Allowed status transitions» يصف القواعد.' }]
});
