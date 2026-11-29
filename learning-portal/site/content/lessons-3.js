// Chapters 7–12: password login, face login, matching, architecture, syntax path, committee preparation.

OA_LESSON('c7-login-page', {
  title: 'صفحة Login: LoginModel والـ Handlers',
  sub: 'PageModel, InputModel, OnGetAsync, OnPostAsync مقابل OnPostCredentialsAsync',
  keywords: 'loginmodel pagemodel onget onpost credentials handler',
  sections: [
    { t: 'story', q: 'صفحة واحدة، ثلاث طرق دخول. كيف يعرف السيرفر أي طريقة يريد المستخدم؟', html: '<p>المستخدم يختار أولًا: <b>Email &amp; Password</b> أو <b>Face ID</b> أو <b>Fingerprint</b>. السكربت <code>supplier-login.js</code> يرسل إلى Handler مختلف حسب الاختيار (<code>?handler=Credentials</code> أو <code>?handler=IdentityStart</code>). بدون JavaScript، النموذج يرسل POST عاديًا إلى <code>OnPostAsync</code> وتعمل كلمة المرور فقط.</p>' },
    { t: 'table', h: 'Handlers صفحة Login', head: ['الطلب', 'Handler', 'الرد', 'يُستدعى من'], rows: [
      ['GET /Identity/Account/Login', '[[fn:Login.OnGetAsync]]', 'الصفحة', 'فتح الصفحة'],
      ['POST …/Login', '[[fn:Login.OnPostAsync]]', 'Redirect أو الصفحة', 'نموذج بلا JavaScript'],
      ['POST …?handler=Credentials', '[[fn:Login.OnPostCredentialsAsync]]', 'JSON + 200/401/409/423', '[[fn:login.signInWithPasswordOnPage]]'],
      ['POST …?handler=IdentityStart', '[[fn:Login.OnPostIdentityStartAsync]]', 'JSON ready/unavailable', '[[fn:login.startIdentityStep]]'],
      ['POST …?handler=Cancel', '[[fn:Login.OnPostCancel]]', 'JSON', '[[fn:login.endIdentityStep]]']
    ]},
    { t: 'fn', id: 'Login.Class' },
    { t: 'fn', id: 'Login.InputModel' },
    { t: 'fn', id: 'Login.OnGetAsync' },
    { t: 'fn', id: 'Login.OnPostAsync' },
    { t: 'fn', id: 'Login.OnPostCredentialsAsync' },
    { t: 'code', fn: 'LoginView.Form', h: 'الواجهة: Login.cshtml' },
    { t: 'fn', id: 'login.setUpLoginPage' },
    { t: 'fn', id: 'login.onLoginSubmit' },
    { t: 'fn', id: 'login.validateLoginFields' },
    { t: 'fn', id: 'login.postLoginHandler' },
    { t: 'fn', id: 'login.signInWithPasswordOnPage' }
  ]
});

OA_LESSON('c7-signin-password', {
  title: 'هل كلمة المرور الصحيحة تعني دائمًا الدخول؟',
  sub: 'SignInWithPasswordAsync كاملة: القفل، الحالة، نوع الحساب، الفرعان 5a و 5b',
  keywords: 'signinwithpasswordasync checkpasswordsigninasync lockout isactive emailconfirmed supplierstatus accounttype',
  sections: [
    { t: 'widget', w: 'passwordTree', h: 'Decision Tree: غيّر المعطيات وشاهد المسار الفعلي في الكود' },
    { t: 'fn', id: 'Login.SignInWithPasswordAsync' },
    { t: 'fn', id: 'Login.LockedOutMessage' },
    { t: 'callout', kind: 'info', html: '**Lockout**: `CheckPasswordSignInAsync(user, password, true)` — `true` = كل خطأ يزيد `AccessFailedCount`. عند 5 (Program.cs) يضبط Identity `LockoutEnd = الآن + 15 دقيقة`. أثناء القفل حتى الكلمة الصحيحة تعطي `IsLockedOut`. نفس العداد يزيد أيضًا مع فشل الوجه (`RegisterFailureAsync`).' },
    { t: 'callout', kind: 'key', html: '**`SupplierPasswordOnly`** ما زال موجودًا في `BiometricOptions` بقيمة افتراضية `true` (قرار المالك 2026-11-15). لو أصبح false: المورد المعتمد لن يمر من الفرع 5a، سيحصل على Cookie عادية بلا Claim، وسيحوله الـ Gate إلى PendingApproval حتى يدخل بالوجه أو البصمة.' },
    { t: 'sim', only: 'pwd', h: 'Execution Simulator: Password Login' }
  ]
});

OA_LESSON('c7-cookie-redirect', {
  title: 'إنشاء الـ Cookie والوجهة',
  sub: 'BiometricSignInService.SignInAsync, DestinationAsync, WorkspaceUrlAsync, IsLocalUrl',
  keywords: 'cookie signinasync destination redirect islocalurl open redirect workspace',
  sections: [
    { t: 'fn', id: 'Sign.Constants' },
    { t: 'fn', id: 'Sign.SignInAsync' },
    { t: 'fn', id: 'Sign.AccountAllowedAsync' },
    { t: 'fn', id: 'Sign.IsKnownMethod' },
    { t: 'fn', id: 'Sign.DestinationAsync' },
    { t: 'fn', id: 'Sign.WorkspaceUrlAsync' },
    { t: 'fn', id: 'Login.LocalOrNull' },
    { t: 'widget', w: 'openRedirect', h: 'جرّب IsLocalUrl: أي returnUrl يُقبل؟' },
    { t: 'code', fn: 'Program.Pipeline', h: 'ترتيب الـ Middleware' }
  ]
});

// ---------------------------------------------------------------- Chapter 8
OA_LESSON('c8-identity-start', {
  title: 'Face Login يبدأ بالبريد فقط: OnPostIdentityStartAsync',
  sub: 'لماذا بلا كلمة مرور؟ كيف يعرف السيرفر الحساب؟ ولماذا لا جلسة بعد؟',
  keywords: 'identitystart face login email preauth begin',
  sections: [
    { t: 'story', q: 'كيف يعرف السيرفر الحساب الذي يجب مقارنة الوجه به؟', html: '<p>المستخدم يكتب <b>بريده</b>. السيرفر يجد الحساب ويتأكد أنه مسموح ولديه قوالب، ثم يحفظ في ذاكرته: «المتصفح الذي يحمل Token X يحاول إثبات هوية الحساب Y» لمدة 5 دقائق. من الآن فصاعدًا كل طلب وجه يأخذ الحساب من هذه الذاكرة، <b>وليس من المتصفح</b>. البريد ليس إثباتًا؛ الوجه هو الإثبات.</p>' },
    { t: 'flow', title: 'Face Login كاملًا', steps: [
      { lay: 'b', lbl: 'Choose Face ID + email', txt: 'onLoginSubmit ⇒ startIdentityStep', fn: 'login.startIdentityStep' },
      { lay: 'h', lbl: 'OnPostIdentityStartAsync()', txt: 'Allowed? Templates?', fn: 'Login.OnPostIdentityStartAsync' },
      { lay: 's', lbl: 'SupplierPreAuth.Begin()', txt: 'Token ⇒ UserId (memory) + Cookie', fn: 'PreAuth.Begin' },
      { lay: 'b', lbl: 'runFaceLogin() → runFaceCheck()', txt: '', fn: 'login.runFaceLogin' },
      { lay: 'h', lbl: 'FaceChallenge()', txt: 'UserId من PreAuth ⇒ Token وجه', fn: 'Ctl.FaceChallenge' },
      { lay: 'b', lbl: 'captureFaceSamples()', txt: '7 ثوانٍ', fn: 'bio.captureFaceSamples' },
      { lay: 'h', lbl: 'FaceLogin()', txt: 'Throttle + PreAuth user', fn: 'Ctl.FaceLogin' },
      { lay: 's', lbl: 'VerifyLoginAsync() → Match()', txt: 'هوية', fn: 'Face.VerifyLoginAsync' },
      { lay: 's', lbl: 'BiometricSignInService.SignInAsync()', txt: 'أهلية + Cookie', fn: 'Sign.SignInAsync' },
      { lay: 'b', lbl: 'goToAfterSignIn(redirect)', txt: '/Supplier', fn: 'bio.goToAfterSignIn' }
    ]},
    { t: 'fn', id: 'login.startIdentityStep' },
    { t: 'fn', id: 'Login.OnPostIdentityStartAsync' },
    { t: 'callout', kind: 'warn', html: '**مورد Pending ومسار Face ID**: `OnPostIdentityStartAsync` تستدعي `AccountAllowedAsync` التي تشترط Approved. لذلك مورد Pending سجّل وجهه يرى عند Face ID: "Face ID is not available for this email…" — ولا تُفتح الكاميرا. يدخل بكلمة المرور إلى PendingApproval.' },
    { t: 'fn', id: 'Login.OnPostCancel' },
    { t: 'fn', id: 'login.endIdentityStep' },
    { t: 'fn', id: 'login.startStepExpiryTimer' }
  ]
});

OA_LESSON('c8-preauth', {
  title: 'SupplierPreAuth: خطوة الهوية (Pre-Authentication)',
  sub: 'PreAuth Cookie ≠ Authentication Cookie',
  keywords: 'supplierpreauth preauth cookie begin end peek httponly samesite',
  sections: [
    { t: 'widget', w: 'cookieCompare', h: 'Cookie هذه أم تلك؟ شاهد ما يملكه المتصفح والسيرفر في كل لحظة' },
    { t: 'fn', id: 'PreAuth.Class' },
    { t: 'fn', id: 'PreAuth.Begin' },
    { t: 'fn', id: 'PreAuth.CookieSettings' },
    { t: 'fn', id: 'PreAuth.UserId' },
    { t: 'fn', id: 'Challenge.Peek' },
    { t: 'fn', id: 'PreAuth.UserAsync' },
    { t: 'fn', id: 'PreAuth.End' },
    { t: 'fn', id: 'Challenge.Remove' },
    { t: 'table', h: 'متى تنتهي خطوة الهوية؟', head: ['الحدث', 'أين في الكود'], rows: [
      ['نجاح الدخول بالوجه', '`preAuth.End` في [[fn:Ctl.FaceLogin]]'],
      ['الحساب صار مقفلًا بعد فشل', '`preAuth.End` + `StepEnded()` في FaceLogin'],
      ['تطابق الوجه لكن الحساب غير مسموح', '`preAuth.End` قبل 401 restart'],
      ['المستخدم ضغط طريقة أخرى / ألغى', '[[fn:Login.OnPostCancel]]'],
      ['فتح صفحة Login من جديد', '[[fn:Login.OnGetAsync]]'],
      ['اختار Email & Password', '[[fn:Login.SignInWithPasswordAsync]] أول سطر'],
      ['مرت 300 ثانية', '`ExpiresAt` في ChallengeStore + `MaxAge` في الـ Cookie'],
      ['إعادة تشغيل التطبيق', 'الذاكرة (`IMemoryCache`) تُمسح']
    ]},
    { t: 'quiz', qs: [
      { q: 'بعد OnPostIdentityStartAsync، هل المستخدم مسجّل الدخول؟', o: ['نعم', 'لا، لديه PreAuth Cookie فقط', 'نعم لمدة 5 دقائق'], a: 1 },
      { q: 'لماذا `Peek` وليس `Consume` في `UserId()`؟', o: ['أسرع', 'لأن الخطوة نفسها تُستعمل في طلبين: FaceChallenge ثم FaceLogin', 'لا فرق'], a: 1 }
    ]}
  ]
});

OA_LESSON('c8-facelogin', {
  title: 'FaceChallenge() و FaceLogin()',
  sub: 'الحساب من الخطوة، Throttle، Lockout، والنتائج الفاشلة',
  keywords: 'facechallenge facelogin throttle lockout restart',
  sections: [
    { t: 'fn', id: 'login.runFaceLogin' },
    { t: 'fn', id: 'Ctl.FaceChallenge' },
    { t: 'fn', id: 'Ctl.FaceLogin' },
    { t: 'fn', id: 'Ctl.StepEnded' },
    { t: 'fn', id: 'Ctl.TooManyAttempts' },
    { t: 'fn', id: 'Throttle.IsBlocked' },
    { t: 'fn', id: 'Throttle.Failure' },
    { t: 'fn', id: 'Throttle.AccountKey' },
    { t: 'fn', id: 'Sign.RegisterFailureAsync' },
    { t: 'fn', id: 'login.loginBiometricFailed' },
    { t: 'sim', only: 'flogin', h: 'Execution Simulator: Face Login' }
  ]
});

// ---------------------------------------------------------------- Chapter 9
OA_LESSON('c9-verify', {
  title: 'VerifyLoginAsync(): استرجاع القوالب وفك حمايتها',
  sub: 'الـ Token، العينات، الحساب، Unprotect، ثم Match',
  keywords: 'verifyloginasync unprotect templates lastusedat',
  sections: [
    { t: 'fn', id: 'Face.VerifyLoginAsync' },
    { t: 'widget', w: 'dbJourney', opts: { stage: 'login' }, h: 'ما الذي يُقرأ ويُكتب في قاعدة البيانات أثناء Face Login؟' }
  ]
});

OA_LESSON('c9-match', {
  title: 'Match(): خوارزمية المطابقة التي كتبناها',
  sub: 'المسافة الإقليدية، Threshold، 60% من العينات، المتوسط',
  keywords: 'match distance euclidean threshold average samples',
  sections: [
    { t: 'story', q: 'هل نستخدم «الذكاء الاصطناعي» لنقرر إن كان الوجه مطابقًا؟', html: '<p>الذكاء الاصطناعي (face-api.js) يحوّل كل لقطة إلى <b>128 رقمًا</b>. أما <b>القرار</b> فكتبناه نحن في <code>Match()</code> بقواعد حسابية بسيطة يمكن شرحها على السبورة: مسافة إقليدية، عتبة 0.5، 60% من العينات، ومتوسط.</p>' },
    { t: 'widget', w: 'matchSim', h: 'Match Visualizer: نسخة تعليمية من نفس قواعد FaceService.Match', html: 'قيم الـ Descriptors هنا مصطنعة (مولّدة عشوائيًا بحجم 128). الحساب (Distance، ClosestDistance، Average، القواعد الثلاث) مطابق لكود C#.' },
    { t: 'fn', id: 'Face.Match' },
    { t: 'fn', id: 'Face.ClosestDistance' },
    { t: 'fn', id: 'Face.AverageDescriptor' },
    { t: 'fn', id: 'Face.Distance' },
    { t: 'code', fn: 'Model.FaceMatch' },
    { t: 'code', fn: 'Model.BiometricOptions', h: 'من أين يأتي الـ Threshold؟' },
    { t: 'callout', kind: 'limit', html: 'نجاح المطابقة **لا يثبت** أن الكاميرا رأت شخصًا حيًا. لا يوجد Liveness أو Anti-Spoofing في المشروع. صورة واضحة للشخص قد تعطي مسافات صغيرة.' },
    { t: 'quiz', qs: [
      { q: '11 عينة حية. كم عينة يجب أن تكون ≤ 0.5؟', o: ['3', '6', '7', '11'], a: 2, why: 'ceil(11 × 0.6) = ceil(6.6) = 7، وهو أكبر من MinSamples = 3.' },
      { q: '10 عينات قريبة جدًا لكن المتوسط 0.55. النتيجة؟', o: ['Match', 'No Match: القاعدة 3 فشلت', 'يعتمد على عدد القوالب'], a: 1 },
      { q: 'المسافة الأصغر تعني:', o: ['وجهان مختلفان أكثر', 'وجهان متشابهان أكثر'], a: 1 }
    ]}
  ]
});

OA_LESSON('c9-after-match', {
  title: 'بعد المطابقة: هوية ≠ أهلية ≠ جلسة',
  sub: 'لماذا قد يتطابق الوجه ولا يدخل المورد؟',
  keywords: 'identity verification authorization eligibility authentication session pending',
  sections: [
    { t: 'tiles', h: 'ثلاثة أسئلة مختلفة', cols: 3, items: [
      { h: '1. Identity Verification', html: '**هل هذا الوجه يطابق الحساب؟** [[fn:Face.VerifyLoginAsync]] + [[fn:Face.Match]].' },
      { h: '2. Account Eligibility', html: '**هل يحق لهذا الحساب الدخول الآن؟** [[fn:Sign.AccountAllowedAsync]]: نشط، غير مقفل، بلا 2FA، CanSignIn، شركة Approved.' },
      { h: '3. Authentication Session', html: '**هل أُنشئت جلسة؟** `SignInWithClaimsAsync` داخل [[fn:Sign.SignInAsync]] يكتب الـ Cookie.' }
    ]},
    { t: 'code', fn: 'Ctl.FaceLogin', h: 'الأسطر التي تفصل بين الثلاثة في FaceLogin', notes: [
      { m: 'BiometricResult result = await faces.VerifyLoginAsync(user, submission);', t: '**1. الهوية.**' },
      { m: 'bool signedIn = await signIn.SignInAsync(result.User, BiometricSignInService.FaceMethod, Ip());', t: '**2 + 3.** الأهلية أولًا داخل SignInAsync، ثم الجلسة.' },
      { m: 'message = "Face recognised, but your company is still awaiting administrator approval.";', t: 'الوجه تطابق (1 نجح) لكن الأهلية (2) فشلت بسبب Pending.' },
      { m: 'return Unauthorized(new { restart = true, error = message });', t: 'الرد للمتصفح: 401 + restart.' }
    ]},
    { t: 'callout', kind: 'warn', html: '**سيناريو «الوجه تطابق والشركة Pending» في الكود الحالي**: هذا الفرع موجود في `FaceLogin`، لكن الوصول إليه في الاستعمال العادي غير ممكن تقريبًا: (1) `OnPostIdentityStartAsync` ترفض Pending قبل فتح الكاميرا، (2) انتقالات الـ Admin لا تعيد شركة إلى Pending. لذلك هو **فحص دفاعي** (Defense in depth): إن تغيرت حالة الحساب بين الطلبين يُعاد فحصها. الحالة الواقعية الأقرب: الشركة **Suspended** بين بداية الخطوة والمطابقة ⇒ نفس المسار برسالة عامة. <span class="badge b-verify">Needs verification</span> إذا ظهرت طريقة أخرى لإعادة الحالة إلى Pending.' },
    { t: 'sim', only: 'flogin', start: 'flogin-pending', h: 'شاهد السيناريو خطوة بخطوة' }
  ]
});

// ---------------------------------------------------------------- Chapter 10
OA_LESSON('c10-e2e', {
  title: 'كل المسارات من البداية إلى النهاية',
  sub: 'Architecture Map و Call Graph و Simulator في مكان واحد',
  keywords: 'architecture end to end call graph',
  sections: [
    { t: 'callout', kind: 'info', html: 'افتح [[page:arch|Architecture Map]] للخريطة الكاملة القابلة للنقر، و [[page:sim|Execution Simulator]] لكل السيناريوهات (23 سيناريو).' },
    { t: 'widget', w: 'callChain', opts: { root: 'bio.enrollFace' }, h: 'Call Graph: من enrollFace() حتى FaceTemplates' },
    { t: 'widget', w: 'callChain', opts: { root: 'Ctl.FaceLogin' }, h: 'Call Graph: من FaceLogin() حتى إنشاء الجلسة' },
    { t: 'widget', w: 'callChain', opts: { root: 'Register.OnPostAsync' }, h: 'Call Graph: OnPostAsync في التسجيل' },
    { t: 'sim', h: 'كل السيناريوهات' }
  ]
});

OA_LESSON('c10-middleware', {
  title: 'ما يحدث في كل طلب: Middleware والتحقق من الـ Cookie',
  sub: 'UseAuthentication → ValidateCookieAsync → SupplierApprovalGate → [Authorize]',
  keywords: 'middleware pipeline validatecookie gate authorize',
  sections: [
    { t: 'flow', title: 'طلب GET /Supplier من مورد', steps: [
      { lay: 'b', lbl: 'GET /Supplier + Cookie', txt: '' },
      { lay: 'f', lbl: 'UseAuthentication', txt: 'فك الـ Cookie ⇒ User' },
      { lay: 'h', lbl: 'ValidateCookieAsync', txt: 'Stamp + حالة الحساب/الشركة', fn: 'Access.ValidateCookieAsync' },
      { lay: 'h', lbl: 'FirstLoginGate', txt: 'MustChangePassword؟' },
      { lay: 'h', lbl: 'SupplierApprovalGate', txt: 'Approved + method claim؟', fn: 'Gate.InvokeAsync' },
      { lay: 'f', lbl: 'UseAuthorization', txt: '[Authorize(Roles = Supplier)]' },
      { lay: 'h', lbl: 'Supplier area controller', txt: 'الصفحة' }
    ]},
    { t: 'code', fn: 'Program.Pipeline' },
    { t: 'fn', id: 'Access.ValidateCookieAsync' },
    { t: 'fn', id: 'Gate.InvokeAsync' }
  ]
});

// ---------------------------------------------------------------- Chapter 11
OA_LESSON('c11-syntax-path', {
  title: 'مسار Syntax: من أين أبدأ؟',
  sub: 'ترتيب مقترح لدروس اللغة المرتبطة بأسطر المشروع',
  keywords: 'syntax csharp javascript aspnet',
  sections: [
    { t: 'story', q: 'سطر مثل `public async Task<IActionResult> OnPostAsync()` فيه خمسة مفاهيم. من أين نبدأ؟', html: '<p>كل بطاقة في [[page:syntax|Syntax Academy]] فيها: التعريف ← سطر حقيقي من المشروع ← تفكيك السطر ← مثال بسيط ← ماذا لو تغيّر. اتبع هذا الترتيب:</p>' },
    { t: 'table', h: 'الترتيب المقترح', head: ['المرحلة', 'المفاهيم'], rows: [
      ['1. القراءة الأساسية C#', '[[syn:using]] [[syn:namespace]] [[syn:class]] [[syn:public]] [[syn:private]] [[syn:readonly]] [[syn:const]] [[syn:this]] [[syn:Constructor]]'],
      ['2. الأنواع والقيم الفارغة', '[[syn:?]] [[syn:Nullable Reference Types]] [[syn:null]] [[syn:??]] [[syn:?.]] [[syn:!]] [[syn:==]] [[syn:!=]]'],
      ['3. المنطق', '[[syn:&&]] [[syn:||]] [[syn:Short-circuit]] [[syn:return]] [[syn:throw]] [[syn:try / catch / finally]]'],
      ['4. غير المتزامن', '[[syn:async]] [[syn:await]] [[syn:Task<T>]] [[syn:IActionResult]] [[syn:await using]]'],
      ['5. البيانات', '[[syn:Lambda Expressions]] [[syn:LINQ]] [[syn:AnyAsync]] [[syn:SaveChangesAsync]] [[syn:Transactions]] [[syn:out]] [[syn:IOptions<T>]] [[syn:Generics]]'],
      ['6. ASP.NET Core', '[[syn:Razor Pages Handlers]] [[syn:MVC Controllers]] [[syn:[BindProperty]]] [[syn:[FromBody]]] [[syn:[Authorize]]] [[syn:[AllowAnonymous]]] [[syn:[ValidateAntiForgeryToken]]] [[syn:ModelState]] [[syn:Claims]] [[syn:Dependency Injection]]'],
      ['7. JavaScript', '[[syn:var]] [[syn:const (JS)]] [[syn:async/await (JS)]] [[syn:Promises]] [[syn:fetch]] [[syn:JSON.stringify]] [[syn:response.json()]] [[syn:getElementById]] [[syn:addEventListener]] [[syn:setTimeout]] [[syn:===]] [[syn:navigator.mediaDevices.getUserMedia]] [[syn:Canvas]] [[syn:CustomEvent]]']
    ]}
  ]
});

// ---------------------------------------------------------------- Chapter 12
OA_LESSON('c12-prep', {
  title: 'التحضير للجنة: كيف تعرض الجزء الخاص بك',
  sub: 'خطة عرض 5 دقائق، الأسئلة الأكثر احتمالًا، وما لا يجب قوله',
  keywords: 'viva committee presentation',
  sections: [
    { t: 'table', h: 'خطة عرض 5 دقائق (مقترحة)', head: ['الدقيقة', 'ماذا تعرض', 'افتح في Visual Studio'], rows: [
      ['0:00–1:00', 'الفصل بين Supplier و ApplicationUser، والحالات الأربع', '`ApplicationUser.cs`، `Supplier.cs`'],
      ['1:00–2:00', 'Transaction التسجيل و OTP عبر Identity', '`Register.cshtml.cs` (BeginTransactionAsync…CommitAsync)'],
      ['2:00–3:00', 'تسجيل الوجه: Challenge ⇒ 128 رقمًا ⇒ تشفير', '`biometric.js` (runFaceCheck)، `FaceService.EnrollAsync`'],
      ['3:00–4:00', 'Face Login: PreAuth ⇒ Match ⇒ SignInAsync', '`SupplierPreAuth.cs`، `FaceService.Match`'],
      ['4:00–5:00', 'الحدود بأمانة: لا Liveness، الذاكرة، Data Protection keys', '[[page:security|Security & Limitations]]']
    ]},
    { t: 'callout', kind: 'limit', html: '**جمل يجب تجنبها**: «النظام آمن 100%»، «الذكاء الاصطناعي يقرر»، «نحفظ صورة الوجه مشفرة»، «OTP محفوظ في قاعدة البيانات»، «لدينا Liveness Detection»، «كلمة المرور الصحيحة تكفي للدخول».' },
    { t: 'callout', kind: 'ok', html: '**جمل دقيقة**: «Identity يولّد الرمز من SecurityStamp ونحن نضيف 10 دقائق و5 محاولات»، «نحفظ 128 رقمًا مشفرة بـ Data Protection وليس صورة»، «القرار في Match التي كتبناها: مسافة إقليدية، عتبة 0.5، 60% والمتوسط»، «المطابقة تثبت الهوية فقط؛ الأهلية تُفحص بعدها».' },
    { t: 'callout', kind: 'info', html: 'كل الأسئلة بإجاباتها الأربع والدليل في [[page:viva|صفحة أسئلة اللجنة]]. وكل دالة أساسية فيها قسم H «كيف أشرحها للجنة».' }
  ]
});

OA_LESSON('c12-final-quiz', {
  title: 'الاختبار النهائي',
  sub: 'أسئلة تغطي كل الفصول',
  keywords: 'quiz final test',
  sections: [
    { t: 'quiz', title: 'الاختبار النهائي (15 سؤالًا)', qs: [
      { q: 'أول دالة تُنفذ عند الضغط على Register:', o: ['`OnPostAsync`', '`onRegistrationSubmit` في المتصفح', '`CreateAsync`'], a: 1 },
      { q: 'ما الذي يربط الحساب بالشركة؟', o: ['`Supplier.UserId`', '`ApplicationUser.SupplierId`', 'جدول وسيط'], a: 1 },
      { q: 'لماذا `SaveChangesAsync` قبل `CreateAsync`؟', o: ['للسرعة', 'للحصول على `supplier.Id`', 'لإنهاء الـ Transaction'], a: 1 },
      { q: 'رمز OTP يُبطل بعد استعماله عن طريق:', o: ['حذفه من جدول', '`UpdateSecurityStampAsync`', 'لا يُبطل'], a: 1 },
      { q: 'ما الذي يسمح لمورد Pending بفتح PendingApproval؟', o: ['`[AllowAnonymous]`', '`[Authorize(Roles = Supplier)]` + استثناء في `NeedsApprovedSupplier`', 'لا شيء'], a: 1 },
      { q: 'قيمة `replace` في PendingApproval:', o: ['false', 'true لأن مربع faceReplace غير موجود', 'يختارها السيرفر'], a: 1 },
      { q: 'لماذا يُطلب Challenge قبل الكاميرا؟', o: ['لتحميل النماذج', 'لفحص كلمة المرور ولمنع Replay بـ Token لمرة واحدة', 'لاختبار الشبكة'], a: 1 },
      { q: 'كم رقمًا في كل Descriptor؟', o: ['68', '128', '512'], a: 1, why: '68 هي النقاط المميزة (Landmarks)، و 512 عدد البايتات بعد `ToBytes`.' },
      { q: 'كم قالبًا يُحفظ من التسجيل غالبًا؟', o: ['كل العينات', '8 (`SamplesStored`)', '1'], a: 1 },
      { q: 'حماية القوالب:', o: ['Hash SHA-256', 'Data Protection (تشفير قابل للفك)', 'بلا حماية'], a: 1 },
      { q: 'في Face Login، من أين يأتي الحساب في `FaceLogin`؟', o: ['من JSON', 'من PreAuth Cookie ⇒ ChallengeStore', 'من الـ IP'], a: 1 },
      { q: 'Threshold الافتراضي:', o: ['0.3', '0.5', '0.6'], a: 1 },
      { q: 'مورد Pending يختار Face ID:', o: ['تُفتح الكاميرا ثم يُرفض', 'يُرفض في IdentityStart برسالة "not available"', 'يدخل PendingApproval'], a: 1 },
      { q: 'أين تُنشأ Cookie الدخول في Face Login؟', o: ['FaceChallenge', '`SignInWithClaimsAsync` داخل `BiometricSignInService.SignInAsync`', 'PreAuth.Begin'], a: 1 },
      { q: 'هل يوجد Liveness Detection؟', o: ['نعم في captureFaceSamples', 'نعم في CheckSamples', 'لا — حد معروف وموثق'], a: 2 }
    ]}
  ]
});
