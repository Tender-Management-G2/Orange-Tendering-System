// Password login: LoginModel, supplier-login.js, and the shared account rules in BiometricSignInService.

OA_DOC('Login.Class', {
  idea: 'صفحة دخول واحدة لكل الحسابات. الثوابت رسائل موحّدة لا تكشف أي البريدات موجودة. ثماني خدمات محقونة: Identity (users, signInManager)، قاعدة البيانات، خطوة الهوية `SupplierPreAuth`، قواعد الحساب `BiometricSignInService`، الـ Throttle، الإعدادات، والـ Logger.',
  notes: [
    { m: 'public class LoginModel : PageModel', t: '`LoginModel` يرث `PageModel` (Razor Pages): لذلك لديه `ModelState` و `Page()` و `HttpContext` و `Url` جاهزة، و ASP.NET Core يربط Handlers مثل `OnPostCredentialsAsync` تلقائيًا.', syn: ['Inheritance', 'Razor Pages Handlers'] },
    { m: 'private const string Rejected = "Invalid email or password. Please try again.";', t: 'رسالة واحدة لبريد غير موجود وكلمة مرور خاطئة وحساب غير مسموح.' },
    { m: 'IOptions<BiometricOptions> biometricOptions,', t: '`IOptions<T>` نمط ASP.NET Core لقراءة قسم إعدادات (`"Biometric"` في appsettings) ككائن مكتوب الأنواع.', syn: ['IOptions<T>'] },
    { m: 'this.biometricOptions = biometricOptions.Value;', t: '`.Value` = الكائن الفعلي `BiometricOptions`.' }
  ]
});

OA_DOC('Login.InputModel', {
  idea: 'حقول النموذج. `AccountType` («supplier» أو «other») تفضيل من المستخدم فقط؛ السيرفر يقارنه بالدور الحقيقي بعد كلمة مرور صحيحة.',
  notes: [
    { m: '[Display(Name = "Remember me")]', t: '`RememberMe` ⇒ `isPersistent` في `SignInAsync`: Cookie تبقى بعد إغلاق المتصفح.' },
    { m: 'public string? AccountType { get; set; }', t: 'مجرد اختيار في الواجهة؛ لا يمنح أي صلاحية.' }
  ]
});

OA_DOC('Login.OnGetAsync', {
  idea: 'فتح صفحة الدخول: يحفظ `returnUrl` إن كان محليًا فقط، يمرر مدة خطوة الهوية للسكربت، يمسح Cookie الدخول الخارجي، و**ينهي أي خطوة Face/Fingerprint غير مكتملة**.',
  notes: [
    { m: 'public async Task OnGetAsync(string? returnUrl)', t: '`async Task` بلا نتيجة: الصفحة تُعرض تلقائيًا بعدها.', syn: ['Task<T>'] },
    { m: 'ReturnUrl = LocalOrNull(returnUrl);', t: '[[fn:Login.LocalOrNull]]: حماية Open Redirect.' },
    { m: 'BiometricStepSeconds = biometricOptions.PreAuthSeconds;', t: '300 ثانية افتراضيًا ⇒ `data-expires-in` في الصفحة.' },
    { m: 'preAuth.End(HttpContext);', t: '[[fn:PreAuth.End]]: فتح الصفحة من جديد = بداية جديدة.' }
  ]
});

OA_DOC('Login.OnPostAsync', {
  idea: 'POST عادي (عندما تكون JavaScript معطلة). يستدعي نفس `SignInWithPasswordAsync` ويرد بصفحة: Redirect عند النجاح أو الصفحة نفسها برسالة.',
  notes: [
    { m: 'string outcome = await SignInWithPasswordAsync();', t: 'نتيجة نصية: "signedIn" / "rejected" / "locked" / "mismatch".' },
    { m: 'return LocalRedirect(redirectUrl!);', t: '`!` لأن `redirectUrl` مضبوط حتمًا عند "signedIn".', syn: ['!'] },
    { m: 'if (ModelState.IsValid)', t: 'إن كانت الحقول نفسها غير صالحة تُعرض رسائلها بدل الرسالة العامة.' }
  ]
});

OA_DOC('Login.OnPostCredentialsAsync', {
  idea: 'نفس فحص كلمة المرور لكن لـ `supplier-login.js`: يرد بـ JSON ورمز حالة يدل على النتيجة: 200 signedIn، 423 locked، 409 mismatch، 401 rejected.',
  callers: '`signInWithPasswordOnPage()` ⇒ `postLoginHandler(\'Credentials\', new FormData(form))` ⇒ `?handler=Credentials`.',
  notes: [
    { m: 'public async Task<IActionResult> OnPostCredentialsAsync(string? returnUrl)', t: '**الفرق عن `OnPostAsync`**: الاسم `OnPost` + `Credentials` + `Async` ⇒ يُختار عند `?handler=Credentials`. يرد JSON بدل صفحة.', syn: ['Razor Pages Handlers'] },
    { m: 'return new JsonResult(new { outcome = "signedIn", redirect = redirectUrl });', t: 'السكربت ينتقل إلى `redirect` الذي اختاره السيرفر.', syn: ['Anonymous Object'] },
    { m: '{ StatusCode = StatusCodes.Status423Locked };', t: '423 = Locked. Object Initializer يضبط خاصية بعد الإنشاء.', syn: ['Object Initializer'] },
    { m: '{ StatusCode = StatusCodes.Status409Conflict };', n: 1, t: '409 = نوع الحساب لا يطابق الاختيار.' },
    { m: 'return new JsonResult(new { outcome = "rejected", error = Rejected }) { StatusCode = StatusCodes.Status401Unauthorized };', t: 'كل الحالات الأخرى 401 برسالة عامة.' }
  ]
});

OA_DOC('Login.OnPostCancel', { idea: 'المستخدم ترك خطوة Face/Fingerprint: ينهي الـ PreAuth.', notes: [{ m: 'preAuth.End(HttpContext);', t: 'حذف الـ Challenge والـ Cookie.' }] });

OA_DOC('Login.SignInWithPasswordAsync', {
  idea: '**قلب Password Login**. يجيب عن سؤال: «هل كلمة المرور الصحيحة تعني دائمًا السماح بالدخول؟» — **لا**. بعد كلمة مرور صحيحة يفحص: الحساب نشط، البريد مؤكد، حالة الشركة (Pending/Approved لمورد)، وتطابق نوع الحساب المختار مع الدور الحقيقي. ثم يختار نوع الجلسة: مورد معتمد ⇒ جلسة «password step» عبر `BiometricSignInService`؛ غيره ⇒ Cookie Identity عادية. وأخيرًا يحدد الوجهة.',
  stages: [
    { title: 'إيجاد الحساب', from: 'preAuth.End(HttpContext);', to: 'return "rejected";', toN: 2 },
    { title: 'كلمة المرور + القفل', from: 'var result = await signInManager.CheckPasswordSignInAsync(user, Input.Password, true);', to: 'return "rejected";', toN: 3 },
    { title: 'حالة الحساب والشركة', from: 'bool isSupplier = await users.IsInRoleAsync(user, SystemRoles.Supplier);', to: 'return "rejected";', toN: 4 },
    { title: 'نوع الحساب المختار', from: 'string chosen = (Input.AccountType ?? string.Empty).Trim().ToLowerInvariant();', to: 'return "mismatch";', toN: 2 },
    { title: '5a: مورد معتمد', from: 'if (isSupplier && supplierStatus == SupplierStatus.Approved && biometricOptions.SupplierPasswordOnly)', to: 'return "signedIn";', toN: 1 },
    { title: '5b: Cookie عادية + Audit', from: 'await signInManager.SignInAsync(user, Input.RememberMe);', to: 'await db.SaveChangesAsync();' },
    { title: '6: الوجهة', from: 'if (user.MustChangePassword)', to: 'return "signedIn";', toN: 2 }
  ],
  notes: [
    { m: 'private async Task<string> SignInWithPasswordAsync()', t: 'دالة خاصة يتشاركها الـ Handlers. تعيد `Task<string>` (نتيجة نصية) وتضع `redirectUrl` / `refusalMessage` في حقول الكلاس.', syn: ['private', 'Task<T>'] },
    { m: 'preAuth.End(HttpContext);', t: 'أي خطوة Face/Fingerprint مفتوحة تنتهي: المستخدم اختار كلمة المرور.' },
    { m: 'ApplicationUser? user = await users.FindByEmailAsync(Input.Email.Trim());', t: '**1. إيجاد الحساب** (Identity).', syn: ['?', 'await'] },
    { m: 'logger.LogWarning("Identity sign-in failed.");', n: 1, t: 'السجل لا يحتوي البريد ولا كلمة المرور.' },
    { m: 'var result = await signInManager.CheckPasswordSignInAsync(user, Input.Password, true);', t: '**2. كلمة المرور** (Built-in SignInManager). قبل المقارنة يفحص Identity: `CanSignInAsync` (البريد مؤكد لأن `RequireConfirmedAccount = true`) والقفل. `true` = الخطأ يُحسب: 5 أخطاء ⇒ قفل 15 دقيقة (Program.cs). **لا تُنشأ Cookie هنا**.', syn: ['var', 'await'] },
    { m: 'if (result.IsLockedOut)', t: 'مقفل ⇒ حتى كلمة المرور الصحيحة تُرفض، مع الدقائق المتبقية.' },
    { m: 'refusalMessage = LockedOutMessage(await users.GetLockoutEndDateAsync(user));', t: '[[fn:Login.LockedOutMessage]].' },
    { m: 'if (!result.Succeeded)', t: 'خطأ أو NotAllowed (بريد غير مؤكد) ⇒ "rejected".' },
    { m: 'bool isSupplier = await users.IsInRoleAsync(user, SystemRoles.Supplier);', t: '**3. الدور الحقيقي** من قاعدة البيانات (Identity)، لا من اختيار المستخدم.' },
    { m: 'supplierStatus = await db.Suppliers', t: 'حالة الشركة (إن وُجدت).' },
    { m: 'supplierAllowed = supplierStatus == SupplierStatus.Pending || supplierStatus == SupplierStatus.Approved;', t: 'مورد Pending **يُسمح له بالدخول بكلمة المرور** — ليصل إلى PendingApproval فقط. Rejected/Suspended ⇒ لا.' },
    { m: 'supplierAllowed = user.SupplierId == null;', t: 'غير مورد: يجب ألا يكون مربوطًا بشركة.' },
    { m: 'if (!user.IsActive || !user.EmailConfirmed || !supplierAllowed)', t: 'أي شرط يفشل ⇒ "rejected" بالرسالة العامة.', syn: ['||', '!'] },
    { m: 'string chosen = (Input.AccountType ?? string.Empty).Trim().ToLowerInvariant();', t: '**4.** `??` ثم Trim ثم أحرف صغيرة: تطبيع الاختيار.', syn: ['??'] },
    { m: 'if (chosen == "supplier" && !isSupplier)', t: 'اختار Supplier وهو موظف ⇒ "mismatch". **لا يُسجَّل الدخول** رغم صحة كلمة المرور.' },
    { m: 'if (isSupplier && supplierStatus == SupplierStatus.Approved && biometricOptions.SupplierPasswordOnly)', t: '**5a.** مورد معتمد و `SupplierPasswordOnly = true` (الافتراضي): جلسة بطريقة `supplier-password-step` يقبلها `SupplierApprovalGate` للـ Workspace.', syn: ['&&'] },
    { m: 'bool signedIn = await biometric.SignInAsync(user, BiometricSignInService.PasswordStepMethod, ip);', t: '[[fn:Sign.SignInAsync]] تعيد فحص `AccountAllowedAsync` وتنشئ الـ Cookie مع Claim الطريقة. ملاحظة: `RememberMe` لا يُستعمل في هذا الفرع (isPersistent = false).' },
    { m: 'redirectUrl = await biometric.DestinationAsync(user, ReturnUrl, Url);', t: '[[fn:Sign.DestinationAsync]]: تغيير كلمة المرور الأولى، أو returnUrl محلي، أو `/Supplier`.' },
    { m: 'await signInManager.SignInAsync(user, Input.RememberMe);', t: '**5b. هنا تُنشأ Authentication Cookie** للجميع ما عدا المورد المعتمد: Built-in يكتب `Set-Cookie: .AspNetCore.Identity.Application=…`. `RememberMe` ⇒ Cookie دائمة. لمورد Pending هذه Cookie **بلا** Claim طريقة.', syn: ['Authentication Cookies'] },
    { m: 'audit.Action = "SignIn";', t: 'سجل Audit للدخول.' },
    { m: 'redirectUrl = Url.Page("./FirstLoginPasswordChange");', t: '**6.** موظف جديد يجب أن يغيّر كلمة مروره أولًا.' },
    { m: 'redirectUrl = Url.Page("./PendingApproval");', t: 'مورد (هنا دائمًا Pending لأن المعتمد خرج في 5a) ⇒ PendingApproval.' },
    { m: 'redirectUrl = await biometric.WorkspaceUrlAsync(user);', t: 'موظف ⇒ Workspace دوره، مثل `/Admin`.' }
  ],
  vars: [
    { s: 'مورد Pending بكلمة مرور صحيحة', rows: [
      ['result.Succeeded', '—', 'true', ''], ['isSupplier', '—', 'true', ''], ['supplierStatus', 'null', 'Pending', ''],
      ['supplierAllowed', '—', 'true', ''], ['المسار', '—', '5b SignInAsync', 'Cookie بلا Claim طريقة'], ['redirectUrl', 'null', '"/Identity/Account/PendingApproval"', '']
    ]},
    { s: 'مورد Approved', rows: [
      ['supplierStatus', 'null', 'Approved', ''], ['المسار', '—', '5a biometric.SignInAsync', 'Claim = supplier-password-step'], ['redirectUrl', 'null', '"/Supplier"', '']
    ]}
  ],
  fail: [
    { c: '!ModelState.IsValid', r: '"rejected" (الحقول تُظهر رسائلها).' },
    { c: 'user == null', r: '"rejected" — نفس رسالة كلمة المرور الخاطئة.' },
    { c: 'result.IsLockedOut', r: '"locked" + الدقائق المتبقية (423).' },
    { c: '!result.Succeeded', r: '"rejected" + محاولة فاشلة محسوبة.' },
    { c: '!IsActive || !EmailConfirmed || !supplierAllowed', r: '"rejected".' },
    { c: 'نوع الحساب لا يطابق', r: '"mismatch" (409) بلا دخول.' },
    { c: 'biometric.SignInAsync = false', r: '"rejected".' }
  ],
  viva: {
    short: 'نجاح كلمة المرور لا يكفي. بعدها نفحص أن الحساب نشط ومؤكد البريد، وحالة الشركة، وتطابق نوع الحساب. المورد المعتمد يحصل على جلسة بطريقة password step مقبولة للـ Workspace، والمورد Pending يحصل على Cookie عادية ويُوجَّه إلى PendingApproval.',
    long: 'نبدأ بإنهاء أي خطوة هوية مفتوحة، ثم FindByEmailAsync. CheckPasswordSignInAsync يفحص القفل والسماح ثم كلمة المرور مع عدّ الخطأ، ولا ينشئ Cookie. بعدها نقرأ الدور الحقيقي وحالة الشركة: مورد Pending أو Approved مسموح، وغير المورد يجب ألا يكون مربوطًا بشركة، والحساب نشط ومؤكد. ثم نقارن اختيار Supplier/Other بالدور الحقيقي؛ عدم التطابق لا يسجل الدخول. إذا كان موردًا معتمدًا نستعمل BiometricSignInService.SignInAsync بطريقة supplier-password-step، وإلا SignInAsync العادي مع RememberMe و Audit. وأخيرًا الوجهة: تغيير كلمة المرور الأولى، أو PendingApproval للمورد، أو returnUrl محلي، أو Workspace الدور.',
    follow: [
      { q: 'ما الفرق بين CheckPasswordSignInAsync و SignInAsync؟', a: 'الأول يتحقق فقط (كلمة المرور + القفل + السماح) ويعيد نتيجة. الثاني ينشئ Cookie الدخول فعلًا. بينهما كتبنا قواعد مشروعنا.' },
      { q: 'لماذا رسالة واحدة لكل الأخطاء؟', a: 'حتى لا يعرف المهاجم إن كان البريد موجودًا (Account Enumeration).' }
    ]
  }
});

OA_DOC('Login.LocalOrNull', {
  idea: 'حماية من **Open Redirect**: يقبل `returnUrl` فقط إذا كان عنوانًا داخل موقعنا (`/Supplier`). أي عنوان خارجي (`https://evil.com`، `//evil.com`) يصبح null.',
  without: 'يستطيع مهاجم إرسال رابط دخول حقيقي من موقعنا `…/Login?returnUrl=https://fake-orange.com` فيُحوَّل الضحية بعد الدخول إلى موقع مزيف.',
  notes: [{ m: 'if (Url.IsLocalUrl(returnUrl))', t: '`IsLocalUrl` (Built-in) true فقط لعنوان يبدأ بـ `/` ولا يبدأ بـ `//` أو `/\\`.' }]
});

OA_DOC('Login.LockedOutMessage', {
  idea: 'رسالة القفل مع الدقائق المتبقية (على الأقل 1)، لأن الناس كانوا يكتبون كلمة المرور الصحيحة 15 دقيقة دون أن يعرفوا أنهم مقفلون.',
  notes: [{ m: 'minutes = (int)Math.Ceiling((lockoutEnd.Value - DateTimeOffset.UtcNow).TotalMinutes);', t: 'Cast إلى int بعد التقريب للأعلى.', syn: ['Cast'] }]
});

OA_DOC('LoginView.Form', {
  idea: 'النموذج `#account`: اختيار الطريقة (`name="method"`: password/face/fingerprint)، نوع الحساب، البريد، وكلمة المرور. `#bio-root` يحمل `data-return-url` و `data-expires-in` للسكربت.',
  notes: [
    { m: '<div class="as-panel-inner" id="bio-root" data-return-url="@Model.ReturnUrl" data-expires-in="@Model.BiometricStepSeconds">', t: 'Razor يكتب قيم الـ PageModel في Data Attributes.', syn: ['data-* attributes', 'Razor syntax'] },
    { m: '<form id="account" method="post" novalidate data-fv-skip>', t: 'بدون JavaScript يرسل POST عاديًا إلى `OnPostAsync`. مع JavaScript يعترضه `onLoginSubmit`.' },
    { m: '<input type="radio" name="method" value="face" />', t: 'اختيار Face ID: عندها يُخفى حقل كلمة المرور.' }
  ]
});

OA_DOC('login.postLoginHandler', {
  idea: 'تُرسل POST إلى `Login?handler=<handler>` مع مهلة 20 ثانية. إن رد السيرفر بـ 400/405 بلا JSON (Anti-Forgery Token قديم) وكان الطلب يبدأ دخولًا، تجلب Token جديدًا من الصفحة وتعيد المحاولة مرة واحدة.',
  notes: [
    { m: "url.searchParams.set('handler', handler);", t: '`?handler=Credentials` ⇒ ASP.NET Core يختار `OnPostCredentialsAsync`.', syn: ['Razor Pages Handlers'] },
    { m: 'var abort = new AbortController();', t: '`AbortController` يلغي `fetch` بعد المهلة.' },
    { m: "headers: { 'Accept': 'application/json', 'RequestVerificationToken': getAntiForgeryToken() }", t: 'Anti-Forgery في الترويسة. `body: formData` (ليس JSON) لأن Razor Pages يربط الحقول بالأسماء `Input.Email`…' },
    { m: "var canRenew = handler === 'Credentials' || handler === 'IdentityStart';", t: 'لا نجدد في منتصف خطوة (إعادة تحميل الصفحة تنهي الـ PreAuth).' },
    { m: "return { error: 'timeout' };", t: 'لا ترمي: تعيد Object يصف الخطأ.' }
  ]
});

OA_DOC('login.validateLoginFields', { idea: 'تحقق في المتصفح لتحسين التجربة (البريد بنمط بسيط، كلمة المرور غير فارغة عند الحاجة). السيرفر يعيد التحقق.', notes: [{ m: 'if (needPassword && !password.value) {', t: 'Face ID لا يحتاج كلمة مرور.' }] });

OA_DOC('login.signInWithPasswordOnPage', {
  idea: 'Email & Password بـ JavaScript: ترسل كل حقول النموذج إلى `?handler=Credentials`، ثم تقرأ `outcome` ورمز الحالة: signedIn ⇒ انتقال؛ 409 mismatch؛ 423 locked؛ 401 rejected؛ غير ذلك «الخدمة غير متاحة» (ولا تمسح ما كُتب).',
  notes: [
    { m: "var answer = await postLoginHandler('Credentials', new FormData(loginForm()), false);", t: '`new FormData(form)`: Input.Email, Input.Password, Input.RememberMe, Input.AccountType + Token.', syn: ['FormData'] },
    { m: "if (response.ok && data && data.outcome === 'signedIn' && data.redirect) {", t: 'أربعة شروط معًا قبل الانتقال.', syn: ['&&', '==='] },
    { m: 'goToAfterSignIn(data.redirect);', t: 'الوجهة من السيرفر.' },
    { m: "if (response.status === 409 && data && data.outcome === 'mismatch') {", t: 'كلمة المرور صحيحة لكن النوع خطأ: لا أحد سجّل دخوله.' },
    { m: "password.value = '';", n: 1, t: 'تُمسح كلمة المرور بعد القفل/الرفض.' }
  ]
});

OA_DOC('login.onLoginSubmit', {
  idea: 'معالج `submit` للنموذج: يمنع الإرسال العادي، يتحقق من الحقول، ثم يوزّع: كلمة المرور ⇒ `signInWithPasswordOnPage()`، الوجه/البصمة ⇒ `startIdentityStep(method)`.',
  notes: [
    { m: 'event.preventDefault(); // the script sends the form itself', t: 'بدونها يعيد المتصفح تحميل الصفحة.', syn: ['preventDefault'] },
    { m: "if (method === 'password') {", t: 'التفرّع الأساسي بين المسارين.', syn: ['==='] },
    { m: 'startIdentityStep(method);', t: '[[fn:login.startIdentityStep]].' }
  ]
});

OA_DOC('login.setUpLoginPage', {
  idea: 'تجهيز الصفحة عند التحميل: ربط الحقول، زر إظهار كلمة المرور، تغيير نوع الحساب والطريقة (كلاهما ينهي أي خطوة هوية)، و `submit` ⇒ `onLoginSubmit`. وتسترجع آخر اختيار من localStorage.',
  notes: [{ m: "form.addEventListener('submit', onLoginSubmit);", t: 'نقطة الربط بين الواجهة والسكربت.', syn: ['addEventListener'] }]
});

OA_DOC('Sign.Constants', {
  idea: 'أسماء طرق الدخول الثلاث التي تُكتب داخل الـ Cookie كـ Claim، واسم الـ Claim نفسه. `SupplierApprovalGate` و PendingApproval يقرآنه.',
  notes: [
    { m: 'public const string FaceMethod = "biometric-face";', t: 'دخول بالوجه.' },
    { m: 'public const string PasswordStepMethod = "supplier-password-step";', t: 'مورد معتمد بكلمة المرور.' },
    { m: 'public const string AuthenticationMethodClaim = "orange:biometric-auth-method";', t: 'نوع الـ Claim (اسم مخصص لمشروعنا).', syn: ['Claims'] }
  ]
});

OA_DOC('Sign.IsKnownMethod', { idea: 'true فقط للطرق الثلاث التي تكتبها هذه الخدمة — حماية من أي قيمة أخرى.', notes: [{ m: 'if (method == FaceMethod || method == PasskeyMethod || method == PasswordStepMethod)', t: 'ثلاث مقارنات بـ `||`.' }] });

OA_DOC('Sign.SignInAsync', {
  idea: '**نقطة الدخول الموحدة** لكل الطرق غير العادية (Face، Passkey، مورد معتمد بكلمة المرور): تعيد فحص قواعد الحساب، تصفّر المحاولات الفاشلة، تنشئ **Authentication Cookie** مع Claim الطريقة، وتكتب Audit. إذا لم يكن الحساب مسموحًا الآن تعيد false (حتى لو تطابق الوجه).',
  callers: '`FaceLogin` و `FaceSetupLogin` و `PasskeyLogin` في `BiometricsController`، و الفرع 5a في `SignInWithPasswordAsync`.',
  notes: [
    { m: 'if (!IsKnownMethod(method) || !await AccountAllowedAsync(user))', t: '**Authorization / Account Eligibility**: هل يحق لهذا الحساب الدخول الآن؟ [[fn:Sign.AccountAllowedAsync]] تشترط Approved للمورد. هذا الفحص يحدث **بعد** التحقق من الهوية (الوجه) وبشكل مستقل عنه.', syn: ['||', '!', 'await'] },
    { m: 'await AuditAsync(user.Id, "BiometricSignInDenied", method, ipAddress, "account not allowed to sign in");', t: 'Audit للرفض.' },
    { m: 'await users.ResetAccessFailedCountAsync(user);', t: 'دخول ناجح ⇒ تصفير عداد الإخفاقات (Built-in).' },
    { m: 'extraClaims.Add(new Claim(AuthenticationMethodClaim, method));', t: 'Claim = (نوع، قيمة) داخل الهوية.', syn: ['Claims'] },
    { m: 'await signInManager.SignInWithClaimsAsync(user, false, extraClaims);', t: '**Authentication Session**: هنا تُكتب الـ Cookie فعلًا (Built-in). `false` = غير دائمة. الـ Cookie موقّعة ومشفرة بـ Data Protection فلا يستطيع المتصفح تعديل الـ Claim.', syn: ['Authentication Cookies'] },
    { m: 'await AuditAsync(user.Id, "BiometricSignIn", method, ipAddress, null);', t: 'Audit للنجاح.' }
  ],
  viva: {
    short: 'بعد أن يثبت الوجه هوية الشخص، هذه الدالة تقرر إن كان الحساب يحق له الدخول الآن (Approved، نشط، غير مقفل) ثم تنشئ الـ Cookie مع Claim طريقة الدخول.',
    follow: [{ q: 'لماذا لا يكفي تطابق الوجه؟', a: 'التطابق يثبت «من أنت» فقط. الدخول يحتاج أيضًا «هل مسموح لك الآن» — شركة معتمدة، حساب نشط، غير مقفل، بلا 2FA.' }]
  }
});

OA_DOC('Sign.AccountAllowedAsync', {
  idea: '**من يحق له الدخول الآن؟** نشط، بلا TwoFactor (لا نتجاوز سياسة 2FA)، غير مقفل، `CanSignInAsync` (بريد مؤكد)، والمورد شركته **Approved**. موظف داخلي: بلا شركة، ودور Supplier بلا شركة مرفوض.',
  notes: [
    { m: 'if (user.TwoFactorEnabled)', t: 'حساب عليه 2FA يجب أن يمر بمسار Identity العادي؛ الوجه لا يتجاوزه.' },
    { m: 'if (await users.IsLockedOutAsync(user))', t: 'مقفل ⇒ لا.' },
    { m: 'if (!await signInManager.CanSignInAsync(user))', t: 'Built-in: البريد مؤكد (`RequireConfirmedAccount`).' },
    { m: 'return !isSupplier;', t: 'بلا شركة: مسموح فقط إن لم يكن دوره Supplier.' },
    { m: '.AnyAsync(s => s.Id == user.SupplierId && s.Status == SupplierStatus.Approved);', t: '**Approved فقط** — الفرق الجوهري عن `EnrollmentAllowedAsync`.' }
  ]
});

OA_DOC('Sign.RegisterFailureAsync', {
  idea: 'فشل الوجه/المفتاح يُحسب نحو **نفس قفل Identity** لكلمة المرور (`AccessFailedAsync`)، ويُكتب Audit. 5 إخفاقات (بأي طريقة) ⇒ قفل 15 دقيقة.',
  notes: [{ m: 'await users.AccessFailedAsync(user);', t: 'Built-in: يزيد `AccessFailedCount` في `AspNetUsers`، وعند 5 يضبط `LockoutEnd`.' }]
});
OA_DOC('Sign.IsLockedOutAsync', { idea: 'Wrapper يقبل null: null ⇒ false، وإلا `users.IsLockedOutAsync`.' });
OA_DOC('Sign.DestinationAsync', {
  idea: 'الوجهة بعد الدخول يقررها السيرفر: تغيير كلمة المرور الأولى، أو returnUrl **محلي**، أو Workspace الدور.',
  notes: [{ m: 'if (!string.IsNullOrEmpty(returnUrl) && returnUrl != "/" && url.IsLocalUrl(returnUrl))', t: 'حماية Open Redirect مرة أخرى.' }]
});
OA_DOC('Sign.WorkspaceUrlAsync', {
  idea: 'يحوّل أدوار المستخدم إلى رابط الـ Workspace (مثل `/Supplier`، `/Admin`). Sourcing Manager له الأولوية إذا كان للمستخدم عدة أدوار.',
  notes: [{ m: 'foreach (var workspace in WorkspaceNavigation.Workspaces)', t: 'قائمة الـ Workspaces المعرفة في المشروع.' }]
});
