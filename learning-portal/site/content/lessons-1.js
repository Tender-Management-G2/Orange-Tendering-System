// Chapters 1–4: fundamentals, registration, email OTP, pending approval.

OA_LESSON('c1-big-picture', {
  title: 'الصورة الكبيرة: رحلة المورد من التسجيل إلى الدخول',
  sub: 'قبل أي سطر كود: ما المراحل، ومن ينفذ كل مرحلة، وأين تُحفظ البيانات؟',
  keywords: 'overview journey architecture',
  sections: [
    { t: 'story', q: 'ماذا يحدث منذ أن تفتح شركة جديدة صفحة التسجيل حتى تدخل مساحة عمل الموردين؟', html: '<p>المورد يمر بأربع محطات منفصلة، ولكل محطة حالة مختلفة في قاعدة البيانات. أهم فكرة في كل الموقع: <b>هذه الحالات ليست الشيء نفسه</b>.</p><p>1) <b>Registration</b> ينشئ الشركة <code>Supplier</code> (Pending) والحساب <code>ApplicationUser</code> (غير نشط) ويرسل رمزًا. 2) <b>Email OTP</b> يؤكد البريد ويفعّل الحساب ويسجل الدخول. 3) <b>PendingApproval</b> يسجل فيها وجهه وينتظر الـ Admin. 4) بعد <b>Approved</b> يدخل بكلمة المرور أو بالوجه إلى <code>/Supplier</code>.</p>' },
    { t: 'flow', title: 'الرحلة كاملة بالترتيب الحقيقي', intro: 'اضغط على أي مرحلة أو استخدم Next Step. كل مرحلة تشير إلى الدالة الحقيقية.', steps: [
      { lay: 'b', lbl: 'onRegistrationSubmit()', txt: 'المتصفح يرسل النموذج والملفات', fn: 'regjs.onRegistrationSubmit', d: 'معالج التسجيل في `supplier-registration.js` يرسل كل الحقول والملفات بـ `fetch` و `FormData`.' },
      { lay: 'h', lbl: 'RegisterModel.OnPostAsync()', txt: 'Supplier + User + Role + Documents في Transaction', fn: 'Register.OnPostAsync', d: 'ينشئ كل شيء في Transaction واحدة، يولّد OTP، يرسل البريد، Commit، ثم Redirect إلى VerifyEmail.' },
      { lay: 'h', lbl: 'VerifyEmailModel.OnPostAsync()', txt: 'EmailConfirmed = true + SignInAsync', fn: 'Verify.OnPostAsync', d: 'الرمز الصحيح يفعّل الحساب ويُنشئ Cookie الدخول ثم PendingApproval.' },
      { lay: 'h', lbl: 'PendingApprovalModel.OnGetAsync()', txt: 'تسجيل الوجه + انتظار الـ Admin', fn: 'Pending.OnGetAsync', d: 'الصفحة مسموحة لمورد Pending. فيها زر «Start face enrollment».' },
      { lay: 'b', lbl: 'enrollFace() → runFaceCheck()', txt: 'الكاميرا + 128 رقمًا لكل عينة', fn: 'bio.enrollFace', d: 'كلمة المرور ⇒ Challenge ⇒ الكاميرا ⇒ العينات ⇒ FaceEnroll.' },
      { lay: 's', lbl: 'FaceService.EnrollAsync()', txt: 'قوالب مشفرة في FaceTemplates', fn: 'Face.EnrollAsync', d: 'فحص العينات، اختيار 8، تشفير، حفظ.' },
      { lay: 'd', lbl: 'Admin: Pending → Approved', txt: 'قرار الـ Admin', fn: 'Review.Decide', d: 'الـ Admin يراجع المستندات ويعتمد الشركة. هذه خارج نطاق الدراسة لكن هي ما يغير `Suppliers.Status`.' },
      { lay: 'h', lbl: 'OnPostIdentityStartAsync()', txt: 'Face ID: البريد فقط ⇒ PreAuth', fn: 'Login.OnPostIdentityStartAsync', d: 'يفتح خطوة هوية لهذا الحساب لـ 5 دقائق.' },
      { lay: 'h', lbl: 'BiometricsController.FaceLogin()', txt: 'Match ⇒ SignInAsync ⇒ Cookie', fn: 'Ctl.FaceLogin', d: 'التحقق من الوجه ثم الأهلية ثم الجلسة.' },
      { lay: 'b', lbl: 'window.location → /Supplier', txt: 'مساحة عمل المورد', fn: 'bio.goToAfterSignIn', d: 'المتصفح ينتقل إلى الوجهة التي اختارها السيرفر.' }
    ]},
    { t: 'table', h: 'أربع حالات مختلفة — لا تخلط بينها أمام اللجنة', head: ['الحالة', 'أين تُحفظ؟', 'من يغيّرها؟', 'ماذا تعني؟'], rows: [
      ['**Email Verified**', '`AspNetUsers.EmailConfirmed` (و `IsActive`)', '[[fn:Verify.OnPostAsync]]', 'البريد يخص هذا الشخص. لا علاقة له باعتماد الشركة.'],
      ['**Face Enrolled**', 'صفوف في `FaceTemplates` لهذا `UserId`', '[[fn:Face.EnrollAsync]]', 'لدى الحساب قوالب وجه. لا يعني الدخول.'],
      ['**Supplier Approved**', '`Suppliers.Status = Approved`', 'الـ Admin ([[fn:Review.Decide]])', 'الشركة معتمدة. حالة للشركة وليست للحساب.'],
      ['**Signed In**', 'Cookie `.AspNetCore.Identity.Application` في المتصفح', '`SignInAsync` / `SignInWithClaimsAsync`', 'جلسة مصادقة لهذا الطلب. تُفحص في كل طلب.']
    ]},
    { t: 'widget', w: 'accessMatrix', h: 'جرّب بنفسك: غيّر الحالات وشاهد ما يسمح به الكود', html: 'اضغط على الحالات لتفعيلها أو إيقافها. النتائج محسوبة من القواعد الحقيقية في `SignInWithPasswordAsync` و `OnPostIdentityStartAsync` و `PendingApprovalModel` و `SupplierApprovalGate`.' },
    { t: 'quiz', qs: [
      { q: 'مورد أكّد بريده وسجّل وجهه، وشركته Pending. هل يستطيع فتح `/Supplier`؟', o: ['نعم، لأن البريد مؤكد', 'نعم، لأن الوجه مسجل', 'لا، `SupplierApprovalGate` يحوّله إلى PendingApproval', 'لا، لأن Identity يرفض كلمة مروره'], a: 2, why: 'الـ Gate يشترط شركة Approved وطريقة دخول مقبولة. البريد والوجه لا يكفيان.' },
      { q: 'أين يُحفظ «أن الشركة معتمدة»؟', o: ['`AspNetUsers.EmailConfirmed`', '`Suppliers.Status`', 'في الـ Cookie', '`FaceTemplates`'], a: 1, why: 'حالة الشركة في جدول الشركات، وتُقرأ من قاعدة البيانات في كل فحص.' }
    ]}
  ]
});

OA_LESSON('c1-identity-cookies', {
  title: 'Identity و Cookies: كيف يعرف السيرفر من أنت؟',
  sub: 'Authentication مقابل Authorization، وما هي Cookie الدخول فعلًا',
  keywords: 'identity cookie claims authentication authorization usermanager signinmanager',
  sections: [
    { t: 'story', q: 'HTTP لا يتذكر شيئًا بين طلب وآخر. فكيف يعرف السيرفر أنك سجلت الدخول قبل دقيقة؟', html: '<p>بعد نجاح الدخول يرسل السيرفر ترويسة <code>Set-Cookie</code>. المتصفح يحفظ الـ Cookie ويرسلها تلقائيًا مع كل طلب لاحق. ASP.NET Core يفك الـ Cookie (مشفرة وموقّعة) فيعيد بناء <b>ClaimsPrincipal</b>: هويتك وأدوارك. هذا ما تراه في الكود باسم <code>User</code>.</p>' },
    { t: 'tiles', h: 'مصطلحات أساسية', cols: 2, items: [
      { h: 'Authentication — من أنت؟', html: 'إثبات الهوية: كلمة مرور صحيحة، أو وجه مطابق. في الكود: `CheckPasswordSignInAsync`، `VerifyLoginAsync`.' },
      { h: 'Authorization — ماذا يحق لك؟', html: 'الصلاحيات بعد معرفة الهوية: `[Authorize(Roles = Supplier)]`، `SupplierApprovalGate`، `AccountAllowedAsync`.' },
      { h: 'ASP.NET Core Identity', html: 'مكتبة Microsoft الجاهزة لإدارة الحسابات: جداول `AspNet*`، Hash كلمات المرور، الأدوار، القفل، الرموز. نستعملها عبر خدمتين: **UserManager** (الحساب) و **SignInManager** (الجلسة).' },
      { h: 'Claims', html: 'معلومات داخل الـ Cookie: رقم الحساب، البريد، الأدوار، الـ SecurityStamp، وفي مشروعنا `orange:biometric-auth-method`.' }
    ]},
    { t: 'table', h: 'نوعا Cookies في مشروعنا', head: ['', 'Authentication Cookie', 'PreAuth Cookie'], rows: [
      ['الاسم', '`.AspNetCore.Identity.Application` (افتراضي Identity)', '`.Orange.SupplierPreAuth` ([[fn:PreAuth.Class]])'],
      ['من ينشئها', '`SignInManager.SignInAsync` / `SignInWithClaimsAsync`', '[[fn:PreAuth.Begin]]'],
      ['محتواها', 'هوية كاملة مشفرة (Claims)', 'Token عشوائي فقط؛ المعنى محفوظ في ذاكرة السيرفر'],
      ['هل تعني أنك داخل؟', '**نعم**', '**لا** — فقط «هذا المتصفح يحاول إثبات هوية حساب X»'],
      ['مدتها', '8 ساعات متجددة (Program.cs)', '300 ثانية'],
      ['الحماية', 'HttpOnly, Secure, SameSite=Lax', 'HttpOnly, Secure, SameSite=Strict']
    ]},
    { t: 'code', fn: 'Program.Identity', h: 'أين تُضبط هذه القواعد؟ Program.cs', html: 'هذا الكود الحقيقي. انقر على الأسطر البرتقالية.' },
    { t: 'callout', kind: 'key', html: '**أين تنشأ Authentication Cookie فعلًا؟** في ثلاثة أماكن فقط: `signInManager.SignInAsync` في [[fn:Verify.OnPostAsync]] بعد OTP، و `signInManager.SignInAsync` في [[fn:Login.SignInWithPasswordAsync]] (الفرع 5b)، و `signInManager.SignInWithClaimsAsync` في [[fn:Sign.SignInAsync]] (الوجه، المفتاح، المورد المعتمد بكلمة المرور).' },
    { t: 'fn', id: 'Access.ValidateCookieAsync' },
    { t: 'quiz', qs: [
      { q: 'هل `CheckPasswordSignInAsync` ينشئ Cookie؟', o: ['نعم دائمًا', 'لا، يتحقق فقط', 'فقط إن كان RememberMe'], a: 1, why: 'الاسم مضلل قليلًا: هو «تحقق» فقط. الإنشاء بـ `SignInAsync`.' },
      { q: 'Cookie الـ PreAuth تعني:', o: ['المستخدم مسجّل الدخول', 'خطوة هوية مؤقتة لحساب محدد بلا دخول', 'نسخة احتياطية من Cookie الدخول'], a: 1 }
    ]}
  ]
});

OA_LESSON('c1-layers', {
  title: 'الطبقات: Razor Page و Controller و Service',
  sub: 'من يستدعي من؟ وأين يعمل كل كود: المتصفح أم السيرفر؟',
  keywords: 'razor pages controller service dependency injection layers',
  sections: [
    { t: 'story', q: 'لماذا يوجد كود في `Register.cshtml.cs` وكود آخر في `BiometricsController.cs` وثالث في `FaceService.cs`؟', html: '<p>لكل طبقة مسؤولية: <b>الواجهة</b> (HTML + JavaScript في المتصفح) تجمع البيانات. <b>Razor Page Handler</b> أو <b>MVC Controller Action</b> يستقبل طلب HTTP ويقرر الاستجابة. <b>Service</b> فيه منطق قابل لإعادة الاستخدام (الوجه، قواعد الحساب). <b>Identity / EF Core</b> مكتبات جاهزة. <b>SQL Server</b> يحفظ.</p>' },
    { t: 'table', h: 'أمثلة حقيقية لكل طبقة', head: ['الطبقة', 'يعمل في', 'أمثلة من مشروعنا', 'نوعها'], rows: [
      ['Razor View (.cshtml)', 'السيرفر يولّد HTML', '`Register.cshtml`، `PendingApproval.cshtml`', 'Custom'],
      ['JavaScript', 'المتصفح', '[[fn:bio.enrollFace]]، [[fn:bio.captureFaceSamples]]، [[fn:login.startIdentityStep]]', 'Custom'],
      ['Razor Page Handler', 'السيرفر', '[[fn:Register.OnPostAsync]]، [[fn:Verify.OnPostAsync]]، [[fn:Login.OnPostIdentityStartAsync]]', 'Custom'],
      ['MVC Controller Action', 'السيرفر', '[[fn:Ctl.FaceEnrollChallenge]]، [[fn:Ctl.FaceLogin]]', 'Custom'],
      ['Service', 'السيرفر', '[[fn:Face.EnrollAsync]]، [[fn:Sign.SignInAsync]]، [[fn:PreAuth.Begin]]', 'Custom'],
      ['Middleware', 'السيرفر (كل طلب)', '[[fn:Gate.InvokeAsync]]', 'Custom'],
      ['Identity / EF Core', 'السيرفر', '`FindByEmailAsync`، `SaveChangesAsync`', 'Built-in'],
      ['face-api.js', 'المتصفح', '`detectAllFaces`', 'Library']
    ]},
    { t: 'tiles', h: 'Razor Pages Handlers مقابل MVC Controllers', items: [
      { h: 'Razor Page Handler', html: 'دالة داخل `PageModel` اسمها يحدد متى تُنفذ: `OnGet`، `OnPostAsync`، `OnPostResendAsync` (`?handler=Resend`)، `OnPostCredentialsAsync` (`?handler=Credentials`). الرابط = مسار الملف: `/Identity/Account/Login`.' },
      { h: 'MVC Controller Action', html: 'دالة `public` داخل Controller. الرابط من الـ Route الافتراضي `{controller}/{action}`: `BiometricsController.FaceLogin` ⇒ `/Biometrics/FaceLogin`. الـ Attributes تحدد القيود: `[HttpPost]`، `[AllowAnonymous]`.' }
    ]},
    { t: 'code', fn: 'DI.AddBiometrics', h: 'Dependency Injection: من أين تأتي `faces` و `signIn` و `preAuth`؟', html: 'كل Constructor يطلب خدماته، و ASP.NET Core يمررها لأنها مسجلة هنا. انتبه للفرق بين `AddSingleton` و `AddScoped`.' },
    { t: 'code', fn: 'Ctl.Class', h: 'مثال: Constructor الـ Controller' },
    { t: 'quiz', qs: [
      { q: 'ما الرابط الذي يصل إلى `OnPostResendAsync` في VerifyEmail؟', o: ['/VerifyEmail/Resend', 'POST /Identity/Account/VerifyEmail?handler=Resend', 'GET /Resend'], a: 1 },
      { q: 'لماذا `FaceService` مسجلة Scoped و `ChallengeStore` Singleton؟', o: ['لا فرق', 'FaceService تستعمل DbContext (لكل طلب)، و ChallengeStore تحفظ في ذاكرة مشتركة بين الطلبات', 'Singleton أسرع دائمًا'], a: 1 }
    ]}
  ]
});

OA_LESSON('c1-database', {
  title: 'قاعدة البيانات: الجداول الحقيقية والعلاقات',
  sub: 'Suppliers و AspNetUsers و FaceTemplates… وما معنى Primary Key و Foreign Key',
  keywords: 'database tables primary foreign key ef core code first',
  sections: [
    { t: 'story', q: 'Code First: من أين جاءت الجداول؟', html: '<p>نكتب كلاسات C# (Entities) مثل <code>Supplier</code> و <code>FaceTemplate</code>، ونعرّف <code>DbSet</code> في <code>ApplicationDbContext</code>، ثم EF Core يولد Migrations تنشئ الجداول في SQL Server. لذلك أصدق مصدر للـ Schema هو الكلاسات والـ Migrations.</p>' },
    { t: 'widget', w: 'schema', h: 'مخطط الجداول المرتبطة بالمصادقة (مستخرج من الكلاسات الحالية)', html: 'اضغط أي جدول لترى أعمدته وما الذي يكتبه فيه الكود. جداول `AspNet*` من Identity نفسه.' },
    { t: 'tiles', h: 'مفاهيم', cols: 3, items: [
      { h: 'Primary Key', html: 'عمود يميز كل صف: `Suppliers.Id` (int)، `AspNetUsers.Id` (نص GUID)، `FaceTemplates.Id` (bigint).' },
      { h: 'Foreign Key', html: 'عمود يشير إلى Primary Key جدول آخر: `AspNetUsers.SupplierId → Suppliers.Id`، `FaceTemplates.UserId → AspNetUsers.Id`.' },
      { h: '`Add` مقابل `SaveChangesAsync`', html: '`db.Suppliers.Add(x)` يضع الكائن في الذاكرة فقط. `SaveChangesAsync()` يرسل الـ INSERT فعلًا.' }
    ]},
    { t: 'code', fn: 'Entity.ApplicationUser' },
    { t: 'code', fn: 'Entity.Supplier' },
    { t: 'code', fn: 'Db.SupplierRelations' },
    { t: 'code', fn: 'Entity.FaceTemplate' },
    { t: 'code', fn: 'Migration.FaceTemplates', tech: true, h: 'الدليل من الـ Migration: كيف أُنشئ جدول FaceTemplates' },
    { t: 'callout', kind: 'info', html: '**Illustrative SQL — not the exact SQL generated by EF Core**: `SELECT COUNT(*) FROM FaceTemplates WHERE UserId = @p0` هو ما يعادل `db.FaceTemplates.CountAsync(t => t.UserId == user.Id)`. الـ SQL الحقيقي قد يختلف في الصياغة.' },
    { t: 'callout', kind: 'key', html: '**هل Identity يحفظ كلمة المرور؟** لا. يحفظ `PasswordHash`: نتيجة دالة Hash باتجاه واحد مع Salt. عند الدخول يحسب Hash لما كتبته ويقارن. لا يمكن استرجاع الكلمة من الـ Hash.' }
  ]
});

// ---------------------------------------------------------------- Chapter 2
OA_LESSON('c2-story', {
  title: 'ماذا يحدث عندما يضغط المورد Register؟',
  sub: 'القصة أولًا، ثم ترتيب التنفيذ من المتصفح حتى SQL Server',
  keywords: 'register registration flow',
  sections: [
    { t: 'story', q: 'المورد ملأ أربع خطوات وضغط «Send verification code». ما أول دالة تُنفذ؟', html: '<p><b>أول دالة: <code>onRegistrationSubmit(event)</code> في المتصفح</b>. تمنع الإرسال العادي، تتحقق من الخطوات، وترسل كل شيء بـ <code>fetch</code>. على السيرفر يبني ASP.NET Core كائن <code>RegisterModel</code> (Dependency Injection)، يملأ <code>Input</code> والملفات (Model Binding) ويطبق قواعد الـ Attributes، ثم يستدعي <code>OnPostAsync()</code>.</p>' },
    { t: 'flow', title: 'من الزر إلى SQL Server', steps: [
      { lay: 'b', lbl: 'submit event', txt: 'المستخدم يضغط الزر', d: 'المتصفح يطلق حدث `submit` على `#registerForm`.' },
      { lay: 'b', lbl: 'onRegistrationSubmit(event)', txt: 'preventDefault + validate + fetch', fn: 'regjs.onRegistrationSubmit' },
      { lay: 'b', lbl: 'POST multipart/form-data', txt: 'Input.* + 3 حقول ملفات + Anti-Forgery Token', d: 'الطلب يحمل كل الحقول والملفات في جسم واحد.' },
      { lay: 'f', lbl: 'Model Binding + Validation', txt: '[BindProperty] + Data Annotations ⇒ ModelState', fn: 'Register.InputModel', d: 'ASP.NET Core يملأ `Input` و `CommercialRegistrationCertificate`… ويتحقق من `[Required]`، `[EmailAddress]`… وتوضع الأخطاء في `ModelState` قبل تنفيذ الدالة. ويتحقق من Anti-Forgery تلقائيًا في Razor Pages.' },
      { lay: 'h', lbl: 'OnPostAsync()', txt: 'فحوص + تكرار + Transaction', fn: 'Register.OnPostAsync' },
      { lay: 'f', lbl: 'BeginTransactionAsync()', txt: 'EF Core يفتح Transaction', d: 'كل ما بعده على نفس `db`.' },
      { lay: 'd', lbl: 'INSERT Suppliers', txt: 'SaveChangesAsync #1 ⇒ supplier.Id', d: 'SQL Server يولّد Id.' },
      { lay: 'f', lbl: 'users.CreateAsync()', txt: 'Hash + INSERT AspNetUsers', d: 'Identity يستعمل نفس الـ DbContext.' },
      { lay: 'd', lbl: 'INSERT AspNetUserRoles', txt: 'AddToRoleAsync', d: 'دور Supplier.' },
      { lay: 'h', lbl: 'SaveDocumentAsync() × n', txt: 'ملفات على القرص + صفوف Documents', fn: 'Register.SaveDocumentAsync' },
      { lay: 'd', lbl: 'INSERT Documents + AuditLogs', txt: 'SaveChangesAsync #2' },
      { lay: 'f', lbl: 'GenerateUserTokenAsync()', txt: 'رمز 6 أرقام (غير محفوظ)' },
      { lay: 'n', lbl: 'SendEmailAsync()', txt: 'SMTP عبر MailKit', fn: 'Smtp.SendEmailAsync' },
      { lay: 'd', lbl: 'CommitAsync()', txt: 'كل شيء نهائي' },
      { lay: 'b', lbl: '302 → /VerifyEmail?email=…', txt: 'المتصفح ينتقل', d: '`response.redirected` في السكربت ⇒ `location.assign`.' }
    ]},
    { t: 'tiles', h: 'لماذا Supplier و ApplicationUser منفصلان؟', items: [
      { h: '`Supplier` = الشركة', html: 'اسم قانوني، سجل تجاري فريد، فئة، رقم ضريبي، عنوان، **حالة الاعتماد** (`Status`)، المستندات. يراجعها الـ Admin مرة واحدة.' },
      { h: '`ApplicationUser` = حساب الدخول', html: 'بريد، `PasswordHash`، `SecurityStamp`، قفل، `EmailConfirmed`، الأدوار، قوالب الوجه. شخص يسجل الدخول.' }
    ], html: 'الربط: `ApplicationUser.SupplierId` (Foreign Key) ⇒ `Suppliers.Id`. هذا يسمح أيضًا بأن يكون للشركة أكثر من حساب، وأن يكون للموظفين حسابات بلا شركة (`SupplierId = NULL`).' },
    { t: 'code', fn: 'RegisterView.Form', h: 'الواجهة: النموذج والحقول' },
    { t: 'fn', id: 'regjs.onRegistrationSubmit' }
  ]
});

OA_LESSON('c2-form-validation', {
  title: 'Model Binding و Validation',
  sub: '[BindProperty]، [Required]، IFormFile، ModelState.IsValid، AddModelError',
  keywords: 'bindproperty required emailaddress stringlength regularexpression iformfile modelstate',
  sections: [
    { t: 'story', q: 'كيف تصل قيمة `<input name="Input.Email">` إلى متغير C#؟', html: '<p><b>Model Binding</b>: ASP.NET Core يقرأ كل حقل في الطلب بالاسم. <code>Input.Email</code> ⇒ الخاصية <code>Email</code> داخل الخاصية <code>Input</code>، لأن <code>Input</code> عليها <code>[BindProperty]</code>. الملفات تُربط بنوع <code>IFormFile</code>. ثم تُفحص الـ Attributes، والأخطاء تُجمع في <code>ModelState</code>.</p>' },
    { t: 'fn', id: 'Register.Class' },
    { t: 'fn', id: 'Register.InputModel' },
    { t: 'table', h: 'كل Attribute والحقل الحقيقي الذي يستعمله', head: ['Attribute', 'الحقول', 'المعنى'], rows: [
      ['`[Required]`', 'FullName, Email, Password, ConfirmPassword, CompanyName, Category, RegistrationNumber, CompanyEmail, CompanyPhone, CompanyAddress', 'لا يقبل فارغًا. `TaxNumber` **ليس** Required.'],
      ['`[EmailAddress]`', 'Email, CompanyEmail', 'شكل البريد فقط.'],
      ['`[StringLength]`', 'FullName(150), Email(256), Password(8..100), CompanyName(200), Category(80), RegistrationNumber(80), TaxNumber(80), CompanyAddress(500)', 'الطول.'],
      ['`[Compare]`', 'ConfirmPassword', 'يساوي Password.'],
      ['`[RegularExpression]`', 'CompanyPhone: `^[0-9]{10}$`', '10 أرقام بالضبط.'],
      ['يدوي في OnPostAsync', 'Category ضمن القائمة، شهادة السجل إلزامية، الضريبية عند وجود رقم، ≥1 مستند قانوني، ≤7 ملفات، النوع والحجم', '`ModelState.AddModelError`']
    ]},
    { t: 'fn', id: 'Storage.IsAllowed' },
    { t: 'fn', id: 'Storage.ContentType' },
    { t: 'quiz', qs: [
      { q: 'المورد كتب رقمًا ضريبيًا ولم يرفع شهادة. أين يُكتشف ذلك؟', o: ['`[Required]` على TaxCertificate', 'في `OnPostAsync` بـ `AddModelError(nameof(TaxCertificate), …)`', 'في قاعدة البيانات'], a: 1 },
      { q: 'ملف `virus.exe` أعيدت تسميته `doc.pdf`. ماذا يحدث؟', o: ['يُقبل لأن الامتداد pdf', 'يُرفض لأن أول بايتاته ليست `%PDF-`', 'يُرفض لأن حجمه كبير'], a: 1, why: '`ContentType` تقارن التوقيع الحقيقي بالامتداد.' }
    ]}
  ]
});

OA_LESSON('c2-onpost', {
  title: 'OnPostAsync() كاملة، سطرًا بسطر',
  sub: 'أهم دالة في التسجيل: المراحل الثمانية بالترتيب الفعلي',
  keywords: 'onpostasync register handler',
  sections: [
    { t: 'callout', kind: 'info', html: 'استعمل أزرار المراحل فوق الكود (`1. استكمال تسجيل سابق` … `8. finally`) لتركيز الكود على مرحلة واحدة، ثم «الشرح التالي ←» للتنقل بين شروحات الأسطر. الكود كامل دائمًا.' },
    { t: 'fn', id: 'Register.OnPostAsync' },
    { t: 'fn', id: 'Register.AllUploadedFiles' },
    { t: 'fn', id: 'Register.IsExpectedRegistrationError' },
    { t: 'fn', id: 'Register.RegistrationErrorMessage' },
    { t: 'sim', only: 'reg', h: 'شاهد OnPostAsync تُنفذ: اختر سيناريو' }
  ]
});

OA_LESSON('c2-transaction', {
  title: 'الـ Transaction: كل شيء أو لا شيء',
  sub: 'لماذا عدة SaveChangesAsync داخل Transaction واحدة، وماذا يفعل Rollback و finally',
  keywords: 'transaction rollback commit savechanges finally files',
  sections: [
    { t: 'story', q: 'ماذا لو نجح إنشاء الشركة والحساب ثم فشل إرسال البريد؟', html: '<p>بدون Transaction: يبقى حساب لا يستطيع صاحبه تأكيده، ويمنعه من التسجيل من جديد لأن البريد «موجود». مع Transaction: <code>RollbackAsync</code> يلغي كل صفوف SQL، و <code>finally</code> يحذف الملفات من القرص. النتيجة كأن شيئًا لم يحدث، فيستطيع المحاولة مجددًا.</p>' },
    { t: 'widget', w: 'txSim', h: 'Transaction Visualizer: اختر مرحلة الفشل', html: 'الصناديق الوردية = عمليات SQL داخل الـ Transaction، الزرقاء = نظام الملفات (خارج الـ Transaction)، البنفسجية = الشبكة. شغّل النجاح أولًا، ثم جرّب «افشل هنا» على أي مرحلة.' },
    { t: 'tiles', h: 'لماذا يظهر SaveChangesAsync أكثر من مرة؟', items: [
      { h: 'SaveChangesAsync #1', html: 'لنحصل على `supplier.Id` من SQL Server (عمود Identity) قبل أن نضعه في `user.SupplierId` و `document.SupplierId`.' },
      { h: 'CreateAsync / AddToRoleAsync', html: 'Identity نفسه يستدعي SaveChanges داخليًا على **نفس** الـ DbContext، فيدخل في الـ Transaction.' },
      { h: 'SaveChangesAsync #2', html: 'يرسل صفوف Documents و AuditLogs المتراكمة.' },
      { h: 'CommitAsync', html: 'الوحيد الذي يجعل كل ذلك نهائيًا. قبله، لا أحد خارج هذا الاتصال يرى الصفوف (بعزل READ COMMITTED الافتراضي).' }
    ]},
    { t: 'callout', kind: 'warn', html: '**حد معروف (اكتبه بأمانة)**: البريد يُرسل **قبل** `CommitAsync`. إن فشل الـ Commit نفسه بعد الإرسال (نادر جدًا) فسيصل رمز لحساب لم يُحفظ. وأيضًا الـ Transaction تبقى مفتوحة أثناء اتصال SMTP (المهلة 30 ثانية في `SmtpEmailSender`).' },
    { t: 'code', fn: 'Register.OnPostAsync', h: 'أسطر الـ Transaction في الكود الحقيقي', notes: [
      { m: 'await using var transaction = await db.Database.BeginTransactionAsync();', t: 'بداية.' },
      { m: 'await db.SaveChangesAsync();   // INSERT Suppliers (gives supplier.Id)', t: 'SQL داخل الـ Transaction.' },
      { m: 'await transaction.RollbackAsync();', n: 1, t: 'Rollback عند فشل CreateAsync.' },
      { m: 'await transaction.CommitAsync();', t: 'Commit.' },
      { m: 'await transaction.RollbackAsync();', n: 2, t: 'Rollback في catch.' },
      { m: 'System.IO.File.Delete(path);', t: 'تنظيف الملفات (ليست جزءًا من الـ Transaction).' }
    ]},
    { t: 'fn', id: 'Storage.SaveAsync' },
    { t: 'fn', id: 'Smtp.SendEmailAsync' },
    { t: 'quiz', qs: [
      { q: 'بعد `SaveChangesAsync #1` وقبل Commit، هل الشركة محفوظة نهائيًا؟', o: ['نعم', 'لا، ما زالت داخل Transaction', 'نعم لكن بلا Id'], a: 1 },
      { q: 'من يحذف الملفات عند الفشل؟', o: ['RollbackAsync', 'SQL Server', 'كتلة `finally` بالاعتماد على `savedPaths` و `committed`'], a: 2 }
    ]}
  ]
});

OA_LESSON('c2-documents-db', {
  title: 'المستندات وقاعدة البيانات بعد التسجيل',
  sub: 'ماذا يوجد في كل جدول بعد نجاح Register؟',
  keywords: 'documents app_data supplierid database explorer',
  sections: [
    { t: 'widget', w: 'dbJourney', opts: { stage: 'register' }, h: 'Database Explorer: الصفوف التي يكتبها التسجيل (قيم افتراضية)' },
    { t: 'fn', id: 'Register.SaveDocumentAsync' },
    { t: 'code', fn: 'Entity.Document' },
    { t: 'callout', kind: 'info', html: '**لماذا نحفظ الملفات خارج قاعدة البيانات؟** هذا ما ينفذه المشروع: الملف في `App_Data/SupplierDocuments/<GUID>.pdf` (خارج `wwwroot` فلا رابط عام له)، والجدول يحفظ البيانات الوصفية فقط (الاسم، المسار، النوع، الحجم). قاعدة البيانات تبقى صغيرة، والملفات تُقرأ عبر كود يتحقق من الصلاحية.' },
    { t: 'code', fn: 'Entity.AuditLog' }
  ]
});

// ---------------------------------------------------------------- Chapter 3
OA_LESSON('c3-otp-concept', {
  title: 'كيف يعمل OTP عندنا؟',
  sub: 'Identity يولّد الرمز ونحن نضيف الوقت والعداد',
  keywords: 'otp totp purpose securitystamp email token',
  sections: [
    { t: 'story', q: 'هل الرمز 482913 محفوظ في جدول ما؟', html: '<p><b>لا.</b> <code>GenerateUserTokenAsync(user, "Email", "SupplierEmailOtp")</code> يحسب الرمز من <code>SecurityStamp</code> الحساب ورقمه والغرض ونافذة الوقت (TOTP). <code>VerifyUserTokenAsync</code> يعيد الحساب ويقارن. لهذا لا يكفي «مقارنة نص الرمز»: لا يوجد نص محفوظ أصلًا، والرمز صالح فقط مع الـ Stamp الحالي ونفس الغرض.</p>' },
    { t: 'flow', title: 'مسار البريد', steps: [
      { lay: 'h', lbl: 'Register: GenerateUserTokenAsync', txt: 'Purpose = "SupplierEmailOtp"', fn: 'Register.OnPostAsync' },
      { lay: 'n', lbl: 'SendEmailAsync', txt: 'الرمز في نص البريد', fn: 'Smtp.SendEmailAsync' },
      { lay: 'b', lbl: 'GET VerifyEmail?email=…', txt: 'OnGet يملأ البريد', fn: 'Verify.OnGet' },
      { lay: 'b', lbl: 'POST VerifyEmail', txt: 'Email + Code', fn: 'VerifyView.Forms' },
      { lay: 'h', lbl: 'OnPostAsync', txt: '10 دقائق؟ 5 أخطاء؟', fn: 'Verify.OnPostAsync' },
      { lay: 'f', lbl: 'VerifyUserTokenAsync', txt: 'صحيح أم لا' },
      { lay: 'd', lbl: 'EmailConfirmed = true', txt: 'Transaction + Stamp جديد' },
      { lay: 'f', lbl: 'SignInAsync', txt: 'Cookie الدخول' },
      { lay: 'b', lbl: '302 → PendingApproval', txt: '' }
    ]},
    { t: 'table', h: 'من يفعل ماذا؟', head: ['القاعدة', 'من ينفذها', 'أين'], rows: [
      ['توليد رمز 6 أرقام وربطه بالغرض', 'Identity (Built-in)', '`GenerateUserTokenAsync` / `VerifyUserTokenAsync`'],
      ['الانتهاء بعد 10 دقائق', '**نحن**', '`EmailOtpSentAt` في [[fn:Verify.OnPostAsync]]'],
      ['حد 5 محاولات خاطئة', '**نحن**', '`EmailOtpFailedAttempts`'],
      ['دقيقة بين الرموز، 10 دقائق بعد الحظر', '**نحن**', '[[fn:Verify.OnPostResendAsync]]'],
      ['إبطال الرمز بعد استعماله', 'نحن نستدعي Identity', '`UpdateSecurityStampAsync`'],
      ['نافذة صلاحية TOTP الداخلية', 'Identity', '<span class="badge b-verify">Needs verification</span> المدة الدقيقة تعتمد على إصدار Identity؛ قاعدتنا الصريحة هي 10 دقائق.']
    ]},
    { t: 'callout', kind: 'key', html: '**معنى Purpose**: نفس المستخدم يمكن أن يملك رموزًا لأغراض مختلفة (تأكيد بريد، تغيير رقم هاتف…). الغرض يدخل في حساب الرمز، فرمز «SupplierEmailOtp» لا يصلح لغرض آخر. لذلك `VerifyEmailModel.Purpose` يجب أن يساوي النص في Register حرفيًا.' },
    { t: 'fn', id: 'Verify.Class' },
    { t: 'fn', id: 'Verify.InputModel' },
    { t: 'fn', id: 'Verify.OnGet' }
  ]
});

OA_LESSON('c3-verify', {
  title: 'التحقق من الرمز: VerifyEmail.OnPostAsync',
  sub: 'صحيح، خاطئ، منتهٍ، محظور — وماذا يتغير في قاعدة البيانات',
  keywords: 'verify email otp emailconfirmed signin pendingapproval',
  sections: [
    { t: 'widget', w: 'otpSim', h: 'OTP Simulator: رمز تجريبي من ست خانات', html: 'لا يُرسل أي بريد. القواعد مأخوذة من `VerifyEmailModel`. راقب صف `AspNetUsers` وسجل التنفيذ أسفل الأزرار.' },
    { t: 'fn', id: 'Verify.FindPendingSupplierAsync' },
    { t: 'fn', id: 'Verify.OnPostAsync' },
    { t: 'callout', kind: 'key', html: '**لماذا SignInAsync بعد التحقق؟** الخطوة التالية (تسجيل الوجه أو الهاتف) تحتاج مستخدمًا معروفًا للسيرفر: `FaceEnrollChallenge` عليه `[Authorize]` ويأخذ الحساب من `User`. **ولماذا PendingApproval؟** لأن الشركة ما زالت Pending؛ الـ Gate لن يسمح بغير هذه الصفحة ومسارات التسجيل.' },
    { t: 'sim', only: 'otp', h: 'Execution Simulator: سيناريوهات OTP' }
  ]
});

OA_LESSON('c3-resend', {
  title: 'Resend: رمز جديد بأمان',
  sub: 'Post/Redirect/Get، الانتظار، وإبطال الرمز القديم',
  keywords: 'resend otp securitystamp rollback',
  sections: [
    { t: 'fn', id: 'Verify.OnPostResendAsync' },
    { t: 'code', fn: 'VerifyView.Forms', h: 'النموذجان في الصفحة' },
    { t: 'quiz', qs: [
      { q: 'فشل إرسال البريد أثناء Resend. هل يعمل الرمز القديم؟', o: ['لا، لأن SecurityStamp تغيّر', 'نعم، لأن Rollback ألغى تغيير SecurityStamp', 'لا يوجد رمز قديم'], a: 1 },
      { q: 'المستخدم أخطأ 5 مرات قبل 3 دقائق. ماذا يحدث عند Resend؟', o: ['رمز جديد فورًا', 'لا رمز (stillBlocked) لكن نفس الرسالة العامة', 'خطأ 500'], a: 1, why: '`stillBlocked = attempts >= 5 && elapsed < 10 min`.' }
    ]}
  ]
});

// ---------------------------------------------------------------- Chapter 4
OA_LESSON('c4-pending', {
  title: 'PendingApproval: أكثر من صفحة انتظار',
  sub: 'لماذا يصل المورد إليها، وما يستطيع فعله، وكيف ترتبط بتسجيل الوجه',
  keywords: 'pendingapproval authorize face enrollment data-enrolled-url',
  sections: [
    { t: 'story', q: 'لماذا يستطيع مورد شركته Pending فتح هذه الصفحة، ولا يستطيع فتح `/Supplier`؟', html: '<p>لأن الحماية على طبقتين: <code>[Authorize(Roles = SystemRoles.Supplier)]</code> على الصفحة يطلب فقط «مسجل الدخول بدور Supplier». أما <code>SupplierApprovalGate</code> فيمنع كل الصفحات المحمية و <code>/Supplier</code> إلا لشركة Approved — مع استثناء صريح لـ PendingApproval ومسارات التسجيل.</p>' },
    { t: 'fn', id: 'Pending.Class' },
    { t: 'fn', id: 'Pending.OnGetAsync' },
    { t: 'fn', id: 'PendingView.Panel' },
    { t: 'fn', id: 'Pending.OnGetEnrolledAsync' },
    { t: 'flow', title: 'بعد نجاح تسجيل الوجه والعودة', steps: [
      { lay: 'b', lbl: 'enrollFace(): success', txt: '"Face registered successfully."', fn: 'bio.enrollFace' },
      { lay: 'b', lbl: "getAttribute('data-enrolled-url')", txt: '/Identity/Account/PendingApproval?handler=Enrolled' },
      { lay: 'b', lbl: 'setTimeout 1750ms → location.href', txt: 'بعد رسوم النجاح' },
      { lay: 'h', lbl: 'OnGetEnrolledAsync()', txt: 'SignOutAsync', fn: 'Pending.OnGetEnrolledAsync' },
      { lay: 'b', lbl: '302 → /Identity/Account/Login', txt: 'رسالة "Identity enrolled"' }
    ]},
    { t: 'code', fn: 'PendingView.Scripts' }
  ]
});

OA_LESSON('c4-gate-states', {
  title: 'حالات المورد والحارس SupplierApprovalGate',
  sub: 'State Diagram للحالات الموجودة فعلًا، وما يسمح به كل منها',
  keywords: 'supplierstatus pending approved rejected suspended gate middleware state diagram',
  sections: [
    { t: 'widget', w: 'stateDiagram', h: 'State Diagram: حالات Supplier الأربع وانتقالاتها الحقيقية', html: 'الانتقالات مأخوذة من `SupplierReviewService.Decide` و `AdminService.ReviewSupplierAsync`. لا توجد حالة خامسة، ولا انتقال يعيد الشركة إلى Pending. اضغط أي حالة.' },
    { t: 'code', fn: 'Entity.SupplierStatus' },
    { t: 'code', fn: 'Admin.ReviewTransitions', tech: true },
    { t: 'fn', id: 'Gate.Class' },
    { t: 'fn', id: 'Gate.InvokeAsync' },
    { t: 'fn', id: 'Gate.NeedsApprovedSupplier' },
    { t: 'widget', w: 'accessMatrix', h: 'Access Matrix: ماذا يسمح الكود في كل حالة؟' },
    { t: 'quiz', qs: [
      { q: 'مورد Pending يرسل fetch إلى `/Biometrics/FaceEnroll`. هل يمنعه الـ Gate؟', o: ['نعم 403', 'لا، المسار ضمن PendingEnrollmentPaths', 'نعم يحوله إلى PendingApproval'], a: 1 },
      { q: 'مورد Suspended لديه Cookie قديمة. ماذا يحدث في طلبه التالي؟', o: ['يدخل حتى تنتهي الـ Cookie', '`ValidateCookieAsync` ترفض الـ Cookie وتسجّل خروجه', 'يُحوَّل إلى PendingApproval'], a: 1 }
    ]}
  ]
});
