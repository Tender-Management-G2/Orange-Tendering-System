// Face Login: identity step, PreAuth, FaceChallenge/FaceLogin, VerifyLoginAsync, Match, throttle.

OA_DOC('login.startIdentityStep', {
  idea: 'المستخدم اختار Face ID وكتب بريده: ترسل **البريد والطريقة فقط** (بلا كلمة مرور) إلى `?handler=IdentityStart`. إن رد السيرفر `outcome: "ready"` فقد فُتحت خطوة الهوية لهذا الحساب؛ تبدأ مؤقت الانتهاء ثم `runFaceLogin()`.',
  notes: [
    { m: 'var formData = new FormData();', t: 'FormData فارغ نملؤه يدويًا (لا نرسل كلمة المرور).', syn: ['FormData'] },
    { m: "formData.append('Input.Email', email.value.trim());", t: 'الاسم `Input.Email` ليربطه Model Binding بـ `Input.Email` في `LoginModel`.' },
    { m: "var answer = await postLoginHandler('IdentityStart', formData, false);", t: '⇒ [[fn:Login.OnPostIdentityStartAsync]].' },
    { m: "if (!answer.response.ok || !answer.data || answer.data.outcome !== 'ready') {", t: 'أي شيء غير "ready" (409 unavailable، 429…) ⇒ رسالة السيرفر.', syn: ['!==', '||'] },
    { m: 'startStepExpiryTimer();', t: '[[fn:login.startStepExpiryTimer]]: الصفحة تعرف أن الخطوة تنتهي بعد 300 ثانية.' },
    { m: 'runFaceLogin();', t: '[[fn:login.runFaceLogin]].' }
  ]
});

OA_DOC('login.runFaceLogin', {
  idea: 'نفس `runFaceCheck` العامة بعناوين الدخول: `FaceChallenge` (بجسم فارغ — لا كلمة مرور ولا بريد؛ الحساب من Cookie الـ PreAuth) ثم `FaceLogin` مع `returnUrl`. النجاح ⇒ `goToAfterSignIn(result.redirect)`.',
  notes: [
    { m: "var result = await runFaceCheck('/Biometrics/FaceChallenge', {}, '/Biometrics/FaceLogin', { returnUrl: loginReturnUrl() });", t: '`{}` جسم فارغ: **لا يُرسل أي UserId**. السيرفر يعرف الحساب من الـ PreAuth Cookie.', syn: ['Objects'] },
    { m: "loginBiometricFailed(error, 'face');", t: '[[fn:login.loginBiometricFailed]].' }
  ]
});

OA_DOC('login.loginBiometricFailed', {
  idea: 'بعد فشل/إلغاء: إن قال السيرفر `restart` (انتهت الخطوة، قفل، استُعملت) ⇒ عودة لاختيار الطريقة؛ وإلا تلميح «اضغط Continue with Face ID لتحاول مجددًا» (الخطوة ما زالت حية).',
  notes: [{ m: 'if (error.restart) {', t: 'من `postJson`: `error.restart = Boolean(data && data.restart)`.' }]
});
OA_DOC('login.startStepExpiryTimer', { idea: 'مؤقت في المتصفح بمدة `data-expires-in` (300): عند انتهائه ينهي الخطوة ويعرض رسالة، قبل أن يرفضها السيرفر.', notes: [{ m: "var seconds = parseInt(document.getElementById('bio-root').getAttribute('data-expires-in') || '0', 10);", t: '`parseInt(نص, 10)` تحويل إلى رقم عشري.' }] });
OA_DOC('login.backToMethodChoice', { idea: 'تعيد الواجهة إلى «اختر طريقة» بعد أن أنهى السيرفر الخطوة.' });
OA_DOC('login.endIdentityStep', {
  idea: 'المستخدم ترك الخطوة (طريقة أخرى، نوع حساب آخر، انتهاء): يوقف الكاميرا، يعيد الواجهة، ويطلب من السيرفر إنهاء الـ PreAuth (`?handler=Cancel`).',
  notes: [{ m: "postLoginHandler('Cancel', new FormData(), false);", t: '⇒ [[fn:Login.OnPostCancel]]. بلا `await`: لا ننتظر الرد.' }]
});

OA_DOC('Login.OnPostIdentityStartAsync', {
  idea: '**بداية Face Login على السيرفر**: يستقبل البريد والطريقة فقط. يتحقق: الطريقة صحيحة، عنوان IP غير محظور، البريد صالح الشكل، الحساب موجود ومؤكد و**مسموح له بالدخول الآن** (`AccountAllowedAsync` ⇒ Approved للمورد)، وله قوالب وجه. إن نجح كل ذلك يبدأ `SupplierPreAuth` لهذا الحساب. **لا يُسجَّل أي دخول هنا.** أي فشل ⇒ نفس رسالة «Face ID is not available for this email».',
  without: 'كان على FaceLogin أن يقبل بريدًا أو UserId من المتصفح مع العينات — وهذا يسمح بتجربة وجه ضد أي حساب في طلب واحد.',
  callers: '`startIdentityStep(method)` في supplier-login.js ⇒ `POST Login?handler=IdentityStart`.',
  notes: [
    { m: 'public async Task<IActionResult> OnPostIdentityStartAsync(string? method)', t: '`method` يأتي من حقل النموذج `method` ("face" أو "fingerprint").', syn: ['Razor Pages Handlers'] },
    { m: 'preAuth.End(HttpContext);', t: 'أي خطوة سابقة في هذا المتصفح تنتهي أولًا.' },
    { m: 'bool face = method == "face";', t: 'تعبير منطقي يُخزن في متغير bool.', syn: ['=='] },
    { m: 'string ipKey = BiometricThrottle.IpKey(ip);', t: '[[fn:Throttle.IpKey]]: `"ip:127.0.0.1"`.' },
    { m: 'if (throttle.IsBlocked(ipKey) || !throttle.TryUse("identity-start:" + ipKey, 30))', t: '**Throttle**: IP عليه 10 إخفاقات في 10 دقائق ⇒ محظور. وأيضًا حد 30 بداية خطوة لكل IP في النافذة.', syn: ['||'] },
    { m: 'if (email.Length == 0 || !new EmailAddressAttribute().IsValid(email))', t: 'نستعمل نفس Attribute التحقق `[EmailAddress]` يدويًا.' },
    { m: 'ApplicationUser? user = await users.FindByEmailAsync(email);', t: '**كيف يعرف السيرفر الحساب المقصود؟** من البريد الذي كتبه المستخدم.' },
    { m: 'if (user != null && user.EmailConfirmed && await biometric.AccountAllowedAsync(user))', t: '**مهم**: [[fn:Sign.AccountAllowedAsync]] تشترط شركة Approved. لذلك **المورد Pending يتوقف هنا** ولا تُفتح كاميرته أصلًا.', syn: ['&&', 'Short-circuit'] },
    { m: 'ready = await db.FaceTemplates.AnyAsync(t => t.UserId == user.Id);', t: '**هل Face ID مسجلة؟** يكفي وجود صف واحد في `FaceTemplates`.' },
    { m: 'if (!ready || user == null)', t: 'أي سبب ⇒ رسالة موحّدة (409) — الصفحة لا تكشف هل البريد موجود أو هل الشركة Pending.' },
    { m: 'return new JsonResult(new { outcome = "unavailable", error = message }) { StatusCode = StatusCodes.Status409Conflict };', t: '409 + `outcome: "unavailable"`.' },
    { m: 'preAuth.Begin(HttpContext, user);', t: '[[fn:PreAuth.Begin]]: Token في الذاكرة مربوط بـ `user.Id` + Cookie `.Orange.SupplierPreAuth`. **لماذا لا ننشئ جلسة دخول فورًا؟** لأن معرفة البريد ليست إثباتًا؛ الإثبات هو الوجه في الخطوة التالية.' },
    { m: 'await biometric.AuditAsync(user.Id, "BiometricStepStarted", methodName, ip, "email");', t: 'Audit لبداية الخطوة.' },
    { m: 'return new JsonResult(new { outcome = "ready", method = method });', t: '200 + "ready".' }
  ],
  fail: [
    { c: 'method غير face/fingerprint', r: '400.' },
    { c: 'IP محظور أو تجاوز 30', r: '429 "Too many attempts…".' },
    { c: 'بريد غير صالح', r: '400.' },
    { c: 'حساب غير موجود / غير مؤكد / غير مسموح (Pending!) / بلا قوالب', r: '409 FaceUnavailable — نفس الرسالة للجميع.' }
  ],
  viva: {
    short: 'المستخدم يكتب بريده فقط. السيرفر يتأكد أن الحساب مسموح له بالدخول وله وجه مسجّل، ثم يفتح «خطوة هوية» قصيرة لهذا الحساب عبر SupplierPreAuth. لا جلسة دخول هنا؛ الدخول بعد مطابقة الوجه.',
    follow: [{ q: 'ماذا يرى مورد Pending؟', a: '"Face ID is not available for this email…" لأن `AccountAllowedAsync` تشترط Approved. يدخل بكلمة المرور إلى PendingApproval.' }]
  }
});

OA_DOC('PreAuth.Class', {
  idea: 'ثابتان: غرض الـ Challenge واسم الـ Cookie. الخدمة Singleton (نسخة واحدة) لأنها تستعمل `ChallengeStore` في الذاكرة. الاسم «Supplier» تاريخي: الموظفون يستعملونها أيضًا.',
  notes: [
    { m: 'public const string Purpose = "supplier-preauth";', t: 'Token الـ PreAuth لا يصلح كـ Token وجه والعكس.' },
    { m: 'public const string CookieName = ".Orange.SupplierPreAuth";', t: 'اسم Cookie الـ PreAuth — مختلف تمامًا عن Cookie الدخول `.AspNetCore.Identity.Application`.' }
  ]
});

OA_DOC('PreAuth.Begin', {
  idea: 'تبدأ خطوة الهوية: تحذف أي خطوة سابقة لهذا المتصفح، تنشئ Token عشوائيًا في `ChallengeStore` (غرض `supplier-preauth`، UserId، 300 ثانية)، وتضعه في Cookie HttpOnly.',
  notes: [
    { m: 'challenges.Remove(http.Request.Cookies[CookieName], Purpose);', t: 'خطوة ثانية في نفس المتصفح تستبدل الأولى.' },
    { m: 'string token = challenges.Create(Purpose, user.Id, options.PreAuthSeconds);', t: '**الربط بالحساب**: السيرفر يحفظ `token ⇒ user.Id`. المتصفح يحمل الـ Token فقط، ولا يعرف أي شيء آخر.' },
    { m: 'http.Response.Cookies.Append(CookieName, token, CookieSettings(TimeSpan.FromSeconds(options.PreAuthSeconds)));', t: '`Set-Cookie: .Orange.SupplierPreAuth=<token>; Max-Age=300; HttpOnly; Secure; SameSite=Strict`.' }
  ],
  viva: { short: 'Begin يحفظ في ذاكرة السيرفر أن هذا الـ Token يخص هذا الحساب لخمس دقائق، ويعطي المتصفح الـ Token في Cookie لا تقرؤها JavaScript.' }
});

OA_DOC('PreAuth.UserId', {
  idea: 'تقرأ Cookie الـ PreAuth وتسأل `ChallengeStore.Peek` (بلا حذف): هل هناك خطوة حية؟ لأي حساب؟',
  notes: [{ m: 'ChallengeEntry? entry = challenges.Peek(http.Request.Cookies[CookieName], Purpose);', t: '`Peek` وليس `Consume`: نفس الخطوة تخدم طلبين (FaceChallenge ثم FaceLogin).' }]
});
OA_DOC('PreAuth.UserAsync', { idea: 'مثل `UserId` ثم تحميل الحساب من قاعدة البيانات.', notes: [{ m: 'return await users.FindByIdAsync(userId);', t: 'Built-in.' }] });
OA_DOC('PreAuth.End', {
  idea: 'تنهي الخطوة: تحذفها من الذاكرة وتحذف الـ Cookie. تُستدعى عند النجاح، الإلغاء، القفل، فتح صفحة Login، أو اختيار كلمة المرور.',
  notes: [{ m: 'http.Response.Cookies.Delete(CookieName, CookieSettings(null));', t: 'Set-Cookie بتاريخ منتهٍ.' }]
});
OA_DOC('PreAuth.CookieSettings', {
  idea: 'إعدادات Cookie الـ PreAuth الأمنية.',
  notes: [
    { m: 'cookie.HttpOnly = true;', t: 'JavaScript لا تستطيع قراءتها (حماية من سرقتها بـ XSS).' },
    { m: 'cookie.Secure = true;', t: 'تُرسل عبر HTTPS فقط.' },
    { m: 'cookie.SameSite = SameSiteMode.Strict;', t: 'لا تُرسل أبدًا من صفحة موقع آخر.' },
    { m: 'cookie.MaxAge = lifetime;', t: '300 ثانية؛ أو null عند الحذف.' }
  ]
});

OA_DOC('Ctl.FaceChallenge', {
  idea: '**خطوة الدخول بالوجه الأولى**: `[AllowAnonymous]` لأن المستخدم غير مسجّل بعد. يقرأ الحساب من Cookie الـ PreAuth ويعطي Token لمرة واحدة بغرض `face-login` لهذا الحساب.',
  notes: [
    { m: '[AllowAnonymous, HttpPost, ValidateAntiForgeryToken]', t: '`[AllowAnonymous]` يلغي `[Authorize]` الموجود على الكلاس لهذا الـ Action فقط.', syn: ['[AllowAnonymous]', '[ValidateAntiForgeryToken]'] },
    { m: 'public IActionResult FaceChallenge()', t: 'ليست async: لا تنتظر قاعدة بيانات (الذاكرة فقط). ولا تستقبل أي Body.', syn: ['IActionResult'] },
    { m: 'if (throttle.IsBlocked(BiometricThrottle.IpKey(Ip())))', t: 'IP محظور ⇒ 429.' },
    { m: 'string? userId = preAuth.UserId(HttpContext);', t: '**الحساب من الـ PreAuth Cookie فقط**.' },
    { m: 'return StepEnded();', t: 'لا خطوة حية ⇒ 401 `restart: true`.' },
    { m: 'return Json(faces.CreateChallenge(FaceService.LoginPurpose, userId));', t: '`{ token, expiresInSeconds: 90 }` بغرض face-login.' }
  ]
});

OA_DOC('Ctl.FaceLogin', {
  idea: '**خطوة الدخول بالوجه الثانية**: الحساب من الـ PreAuth (لا من المتصفح). فحوص Throttle للـ IP والحساب، ثم `VerifyLoginAsync` (هوية). الفشل يُحسب نحو القفل؛ القفل ينهي الخطوة. النجاح ⇒ `signIn.SignInAsync` (أهلية + Cookie). إن تطابق الوجه لكن الحساب غير مسموح ⇒ 401 `restart` (ورسالة خاصة لو كانت الشركة Pending).',
  callers: 'ثاني `postJson` داخل `runFaceCheck` عندما يستدعيها `runFaceLogin()`.',
  stages: [
    { title: 'Throttle + الحساب من PreAuth', from: 'string ipKey = BiometricThrottle.IpKey(Ip());', to: 'return TooManyAttempts();', toN: 2 },
    { title: 'التحقق من الوجه', from: 'BiometricResult result = await faces.VerifyLoginAsync(user, submission);', to: 'return Unauthorized(new { error = result.Error ?? GenericFailure });' },
    { title: 'الأهلية وإنشاء الجلسة', from: 'bool signedIn = await signIn.SignInAsync(result.User, BiometricSignInService.FaceMethod, Ip());', to: 'return Unauthorized(new { restart = true, error = message });' },
    { title: 'النجاح', from: 'preAuth.End(HttpContext);', fromN: 3, to: 'return Json(new { succeeded = true, redirect = redirect });' }
  ],
  notes: [
    { m: '[AllowAnonymous, HttpPost, ValidateAntiForgeryToken, RequestSizeLimit(400_000)]', t: 'مجهول (لم يدخل بعد)، POST، Anti-Forgery، وحد 400KB.', syn: ['[AllowAnonymous]', '[ValidateAntiForgeryToken]'] },
    { m: 'public async Task<IActionResult> FaceLogin([FromBody] FaceSubmission submission)', t: 'نفس `FaceSubmission`: Token + Descriptors + ReturnUrl.', syn: ['[FromBody]'] },
    { m: 'if (throttle.IsBlocked(ipKey))', t: 'IP عليه 10 إخفاقات خلال 10 دقائق ⇒ 429.' },
    { m: 'ApplicationUser? user = await preAuth.UserAsync(HttpContext, users);', t: '**«The account is the one of the identity step, never one named by the browser»** — التعليق فوق السطر. حتى لو أرسل المهاجم UserId في الـ JSON فلا توجد خاصية تستقبله.' },
    { m: 'await signIn.RegisterFailureAsync(null, BiometricSignInService.FaceMethod, "no password step", Ip());', t: 'لا خطوة ⇒ Audit بلا حساب.' },
    { m: 'string accountKey = BiometricThrottle.AccountKey(user.Email);', t: '[[fn:Throttle.AccountKey]]: مفتاح Throttle للحساب (Hash للبريد).' },
    { m: 'BiometricResult result = await faces.VerifyLoginAsync(user, submission);', t: '**Identity Verification**: [[fn:Face.VerifyLoginAsync]] — هل هذا الوجه يطابق قوالب هذا الحساب؟' },
    { m: 'throttle.Failure(ipKey);', n: 2, t: 'فشل ⇒ +1 للـ IP و +1 للحساب في الـ Throttle (ذاكرة).' },
    { m: 'await signIn.RegisterFailureAsync(user, BiometricSignInService.FaceMethod, result.Error ?? "failed", Ip());', t: '+1 لعداد قفل Identity في قاعدة البيانات + Audit.' },
    { m: 'if (await signIn.IsLockedOutAsync(user))', t: 'وصل إلى 5 ⇒ مقفل: ننهي الخطوة ونطلب البدء من جديد.' },
    { m: 'return Unauthorized(new { error = result.Error ?? GenericFailure });', t: 'التعليق: مشاكل الالتقاط تُكتشف قبل المقارنة فآمن عرضها؛ عدم التطابق يبقى عامًا ("Face verification failed."). الخطوة ما زالت حية: يمكن المحاولة مجددًا (Token وجه جديد).' },
    { m: 'bool signedIn = await signIn.SignInAsync(result.User, BiometricSignInService.FaceMethod, Ip());', t: '**Account Eligibility + Authentication Session**: [[fn:Sign.SignInAsync]] تعيد فحص الأهلية ثم تنشئ الـ Cookie.' },
    { m: 'bool pending = false;', t: 'الوجه تطابق لكن الدخول رُفض: هل السبب أن الشركة Pending؟' },
    { m: 'message = "Face recognised, but your company is still awaiting administrator approval.";', t: '**سيناريو «الوجه تطابق والشركة Pending»**: رسالة صريحة لأن الشخص أثبت هويته. ملاحظة دقيقة: في الكود الحالي `OnPostIdentityStartAsync` يمنع Pending قبل هذا، وانتقالات الـ Admin لا تعيد شركة إلى Pending، فهذا الفرع **دفاعي** (Defense in depth) ونادر الوصول.' },
    { m: 'return Unauthorized(new { restart = true, error = message });', t: '401 + restart ⇒ الصفحة تعود لاختيار الطريقة.' },
    { m: 'throttle.Reset(ipKey);', t: 'نجاح ⇒ مسح عدادات الـ Throttle.' },
    { m: 'string redirect = await signIn.DestinationAsync(result.User, submission.ReturnUrl, Url);', t: 'الوجهة من السيرفر.' },
    { m: 'return Json(new { succeeded = true, redirect = redirect });', t: '200 `{ succeeded: true, redirect: "/Supplier" }` ومعها `Set-Cookie` الدخول.' }
  ],
  fail: [
    { c: 'IP أو حساب محظور', r: '429 TooManyAttempts.' },
    { c: 'لا PreAuth حي', r: 'Failure(ip) + Audit + 401 restart.' },
    { c: 'VerifyLoginAsync فشل', r: 'Failure(ip, account) + AccessFailed + Audit ⇒ مقفل؟ 401 restart : 401 { error }.' },
    { c: 'SignInAsync = false', r: 'End PreAuth + 401 restart + رسالة (Pending أو عامة).' }
  ],
  viva: {
    short: 'FaceLogin يأخذ الحساب من خطوة الهوية وليس من المتصفح، يتحقق من الوجه بـ VerifyLoginAsync، ثم يتحقق من الأهلية وينشئ الجلسة بـ SignInAsync. الإخفاقات تُحسب في Throttle ذاكرة وفي قفل Identity.',
    follow: [
      { q: 'ما الفرق بين Throttle والـ Lockout؟', a: 'Throttle في ذاكرة السيرفر لكل IP وكل حساب (10 في 10 دقائق) ويُمسح بإعادة التشغيل. Lockout من Identity في قاعدة البيانات لكل حساب (5 ⇒ 15 دقيقة) ويشمل كلمة المرور أيضًا.' },
      { q: 'هل يمكن تجربة وجه ضد حساب آخر بنفس الخطوة؟', a: 'لا. الـ Token مربوط بـ UserId الخطوة، و VerifyLoginAsync يرفض إن لم يطابق.' }
    ]
  }
});

OA_DOC('Face.VerifyLoginAsync', {
  idea: '**هل الوجه يطابق هذا الحساب؟** يستهلك Token الدخول، يفحص العينات، يتأكد أن الـ Token لنفس الحساب، يقرأ ويفك تشفير قوالب الحساب (مع ترقية القوالب القديمة)، يقارن بـ `Match`، ثم يحدّث `LastUsedAt`. لا ينشئ جلسة.',
  stages: [
    { title: 'Token + العينات + الحساب', from: 'ChallengeEntry? entry = challenges.Consume(submission.Token, LoginPurpose);', to: 'return BiometricResult.Fail(failed);', toN: 1 },
    { title: 'فك تشفير القوالب', from: 'List<FaceTemplate> rows = await db.FaceTemplates.Where(t => t.UserId == user.Id).ToListAsync();', to: 'return BiometricResult.Fail(ReEnrollRequired);' },
    { title: 'المقارنة', from: 'if (templates.Count == 0)', to: 'return BiometricResult.Fail(failed);', toN: 3 },
    { title: 'LastUsedAt', from: 'DateTime now = DateTime.UtcNow;', to: 'return BiometricResult.Ok(user);' }
  ],
  notes: [
    { m: 'public async Task<BiometricResult> VerifyLoginAsync(ApplicationUser? user, FaceSubmission submission)', t: '`user` من الـ PreAuth (قد يكون null).', syn: ['?'] },
    { m: 'const string failed = "Face verification failed.";', t: 'ثابت محلي داخل الدالة: رسالة عدم التطابق العامة.', syn: ['const'] },
    { m: 'ChallengeEntry? entry = challenges.Consume(submission.Token, LoginPurpose);', t: 'Token دخول، مرة واحدة، غير منتهٍ.' },
    { m: 'string? problem = CheckSamples(submission.Descriptors);', t: 'نفس فحوص التسجيل.' },
    { m: 'if (user == null || entry.UserId != user.Id)', t: 'Token لحساب آخر ⇒ فشل عام.' },
    { m: 'List<FaceTemplate> rows = await db.FaceTemplates.Where(t => t.UserId == user.Id).ToListAsync();', t: '**استرجاع القوالب**: كل صفوف الحساب (متتبعة لأننا سنعدل LastUsedAt).', syn: ['LINQ', 'Lambda Expressions'] },
    { m: 'byte[]? bytes = UnprotectWithCurrentKey(row.ProtectedTemplate);', t: '**فك الحماية**: [[fn:Face.UnprotectWithCurrentKey]] ⇒ 512 بايت أو null.' },
    { m: 'row.ProtectedTemplate = protector.Protect(bytes);', t: 'قالب قديم قُرئ بالمفاتيح القديمة ⇒ يُعاد تشفيره بالنطاق الحالي.' },
    { m: 'templates.Add(FromBytes(bytes));', t: '512 بايت ⇒ 128 float.' },
    { m: 'if (rows.Count > 0 && templates.Count == 0)', t: 'قوالب موجودة لكن لا يُفك أي منها ⇒ ليس «عدم تطابق» بل «أعد التسجيل» (رسالة واضحة).' },
    { m: 'FaceMatch match = Match(submission.Descriptors, templates);', t: '[[fn:Face.Match]].' },
    { m: 'if (!match.Matched)', t: 'لا تطابق ⇒ "Face verification failed."' },
    { m: 'row.LastUsedAt = now;', t: 'تحديث وقت آخر استعمال لكل القوالب.' },
    { m: 'return BiometricResult.Ok(user);', t: 'الهوية ثبتت (فقط الهوية).' }
  ],
  viva: { short: 'VerifyLoginAsync يجيب عن سؤال الهوية فقط: يتحقق من Token الدخول والعينات، يفك تشفير قوالب نفس الحساب ويقارنها بـ Match. إنشاء الجلسة ليس هنا.' }
});

OA_DOC('Face.Match', {
  idea: '**خوارزمية المطابقة التي كتبها فريقنا** (وليست من face-api.js). المدخلات: العينات الحية (≈11) والقوالب المحفوظة (≤10). ثلاث قواعد يجب أن تنجح كلها: (1) لكل عينة حية: أقرب مسافة إقليدية لأي قالب، (2) عدد العينات ذات المسافة ≤ Threshold (0.5) ≥ `max(3, ceil(60% من العينات))`، (3) **متوسط** العينات الحية (رقمًا برقم) قريب من أقرب قالب ≤ Threshold. المسافة الأصغر = وجه أشبه.',
  without: 'مقارنة عينة واحدة فقط كانت ستتأثر بإطار واحد سيئ (رفض خاطئ) أو محظوظ (قبول خاطئ).',
  stages: [
    { title: 'Rule 1: أفضل مسافة لكل عينة', from: 'List<double> bestDistances = new List<double>();', to: 'bestDistances.Add(ClosestDistance(sample.V, templates));' },
    { title: 'Rule 2: العدد المطلوب', from: 'int matchingSamples = 0;', to: 'requiredSamples = MinSamples;' },
    { title: 'Rule 3: المتوسط', from: 'double averageDistance = double.PositiveInfinity;', to: 'averageDistance = ClosestDistance(AverageDescriptor(live), templates);' },
    { title: 'القرار', from: 'FaceMatch match = new FaceMatch();', to: 'return match;' }
  ],
  notes: [
    { m: 'public FaceMatch Match(List<FaceDescriptorSample> live, List<float[]> templates)', t: 'دالة حسابية بحتة: لا قاعدة بيانات ولا شبكة. `List<float[]>` = قائمة مصفوفات، كل مصفوفة 128 رقمًا.', syn: ['List<T>', 'Arrays (C#)'] },
    { m: 'double threshold = options.FaceMatchThreshold;', t: '**Threshold** من الإعدادات: 0.5 افتراضيًا (`BiometricOptions`). أقصى مسافة مقبولة.' },
    { m: 'bestDistances.Add(ClosestDistance(sample.V, templates));', t: '[[fn:Face.ClosestDistance]]: لكل عينة، مسافتها إلى **أقرب** قالب.' },
    { m: 'if (distance <= threshold)', t: 'عينة «قريبة بما يكفي».' },
    { m: 'int requiredSamples = (int)Math.Ceiling(bestDistances.Count * 0.6);', t: '60% مقربة للأعلى: 11 × 0.6 = 6.6 ⇒ 7.', syn: ['Cast'] },
    { m: 'if (requiredSamples < MinSamples)', t: 'وعلى الأقل 3.' },
    { m: 'double averageDistance = double.PositiveInfinity;', t: 'قيمة ابتدائية «لا نهائية» = فشل إن لم توجد عينات.' },
    { m: 'averageDistance = ClosestDistance(AverageDescriptor(live), templates);', t: '[[fn:Face.AverageDescriptor]]: متوسط الـ 128 رقمًا عبر العينات (يقلل ضجيج الإطارات)، ثم مسافته لأقرب قالب.' },
    { m: 'match.Matched = bestDistances.Count > 0 && matchingSamples >= requiredSamples && averageDistance <= threshold;', t: '**القرار**: ثلاثة شروط بـ `&&` — كلها يجب أن تكون true.', syn: ['&&'] },
    { m: 'match.BestDistances = bestDistances;', t: 'التفاصيل تُعاد (تعرضها صفحة العرض التجريبي) لكن `VerifyLoginAsync` لا يرسلها للمتصفح.' }
  ],
  vars: [{ s: 'مثال تعليمي: نفس الشخص', rows: [
    ['bestDistances', '[]', '[0.31, 0.29, 0.35, 0.52, 0.33, 0.30, 0.28, 0.41, 0.36, 0.32, 0.30]', '11 عينة'],
    ['matchingSamples', '0', '10', 'كلها ≤ 0.5 ما عدا 0.52'],
    ['requiredSamples', '—', '7', 'ceil(6.6)'],
    ['averageDistance', '∞', '0.27', 'المتوسط أنقى من أي عينة'],
    ['Matched', 'false', 'true', '']
  ]}],
  viva: {
    short: 'Match تحسب لكل عينة حية أقرب مسافة إقليدية إلى القوالب المحفوظة. ننجح إذا كانت 60% من العينات على الأقل (وعلى الأقل 3) ضمن الـ Threshold 0.5، وكان متوسط العينات أيضًا ضمن الـ Threshold.',
    long: 'face-api.js يعطينا أرقامًا فقط؛ قرار «نفس الشخص أم لا» كتبناه نحن. Distance = جذر مجموع مربعات الفروق بين الـ 128 رقمًا. لكل عينة حية نأخذ أقرب قالب، لأن القوالب تمثل زوايا مختلفة للوجه. نعدّ العينات القريبة ونطلب 60% منها مع حد أدنى 3، حتى لا يكفي إطار محظوظ واحد. وأخيرًا نحسب متوسط العينات رقمًا برقم ونقارنه، لأن المتوسط يزيل ضجيج الإطارات الفردية. الشروط الثلاثة يجب أن تنجح.',
    follow: [
      { q: 'ما هو الـ Threshold؟', a: 'أقصى مسافة مقبولة، 0.5 افتراضيًا في `BiometricOptions.FaceMatchThreshold`. أصغر = أشد صرامة (رفض خاطئ أكثر)، أكبر = أسهل (قبول خاطئ أكثر).' },
      { q: 'هل المطابقة تثبت أن الشخص حي؟', a: 'لا. تثبت فقط أن الأرقام قريبة من القوالب. صورة واضحة للشخص قد تعطي أرقامًا قريبة.' }
    ]
  }
});

OA_DOC('Face.ClosestDistance', { idea: 'أصغر مسافة بين Descriptor واحد وكل القوالب.', notes: [{ m: 'double closest = double.PositiveInfinity;', t: 'نبدأ بلانهاية، وأي مسافة حقيقية أصغر منها.' }] });
OA_DOC('Face.AverageDescriptor', { idea: 'متوسط كل عينة حية رقمًا برقم: `average[i] = Σ V[i] / n`.', notes: [{ m: 'average[i] += sample.V[i] / live.Count;', t: 'نجمع كل قيمة مقسومة على العدد.' }] });
OA_DOC('Face.Distance', {
  idea: '**المسافة الإقليدية**: الجذر التربيعي لمجموع مربعات الفروق بين الـ 128 رقمًا. مثل المسافة بين نقطتين على الخريطة لكن بـ 128 بُعدًا.',
  notes: [
    { m: 'float difference = a[i] - b[i];', t: 'الفرق في البُعد i.' },
    { m: 'sum += difference * difference;', t: 'المربع (يجعل الفرق موجبًا ويكبّر الفروق الكبيرة).' },
    { m: 'return Math.Sqrt(sum);', t: 'الجذر.' }
  ]
});

OA_DOC('Throttle.IsBlocked', { idea: 'هل هذا المفتاح (IP أو حساب) وصل إلى `MaxFailuresPerWindow` (10) في النافذة الحالية؟', notes: [{ m: 'return count >= options.MaxFailuresPerWindow;', t: '10 افتراضيًا.' }] });
OA_DOC('Throttle.TryUse', { idea: 'يعدّ استعمالًا لعملية محدودة (مثل بداية خطوة الهوية) ويرفض عند الحد.', notes: [{ m: 'cache.Set(CacheKey(key), count + 1, TimeSpan.FromMinutes(options.FailureWindowMinutes));', t: 'النافذة 10 دقائق.' }] });
OA_DOC('Throttle.Failure', { idea: '+1 إخفاق للمفتاح داخل نافذة 10 دقائق (في الذاكرة).', notes: [{ m: 'lock (lockObject)', t: 'قراءة ثم كتابة بأمان مع الطلبات المتوازية.', syn: ['lock'] }] });
OA_DOC('Throttle.Reset', { idea: 'مسح عداد المفتاح بعد نجاح.' });
OA_DOC('Throttle.IpKey', { idea: 'مفتاح Throttle لعنوان IP.' });
OA_DOC('Throttle.AccountKey', { idea: 'مفتاح Throttle للحساب: أول 16 حرفًا من SHA-256 للبريد بعد التطبيع، فلا يُحفظ البريد كنص في الذاكرة.', notes: [{ m: 'byte[] hash = SHA256.HashData(Encoding.UTF8.GetBytes(normalized));', t: 'Hash (اتجاه واحد) — هنا مناسب لأننا نحتاج فقط «نفس المفتاح لنفس البريد».' }] });
