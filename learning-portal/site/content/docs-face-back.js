// Face enrollment on the server: BiometricsController, FaceService, ChallengeStore, enrollment rules.

OA_DOC('Ctl.Class', {
  idea: 'Controller عادي في MVC (وليس Razor Page). `[Authorize]` على الكلاس = كل الـ Actions تحتاج مستخدمًا مسجّلًا، **إلا** التي عليها `[AllowAnonymous]` (Face Login وPasskey Login لأن المستخدم لم يسجّل دخوله بعد). الخدمات السبع محقونة في الـ Constructor.',
  notes: [
    { m: '[Authorize]', t: 'الافتراضي: مطلوب Cookie دخول. لذلك `FaceEnrollChallenge` و `FaceEnroll` لا يعملان إلا بعد VerifyEmail (أو Login).', syn: ['[Authorize]'] },
    { m: 'public class BiometricsController : Controller', t: 'يرث من `Controller`: يعطينا `Json()` و `Unauthorized()` و `User` و `HttpContext`. اسم الكلاس بدون "Controller" = جزء الرابط: `/Biometrics/...`.', syn: ['MVC Controllers', 'Routing'] },
    { m: 'private const string GenericFailure =', t: 'رسالة عامة للإخفاقات الحساسة حتى لا تكشف سبب الرفض.' },
    { m: 'private readonly FaceService faces;', t: 'خدمة الوجه (Scoped: نسخة لكل طلب).', syn: ['readonly'] },
    { m: 'private readonly SupplierPreAuth preAuth;', t: 'خطوة الهوية لـ Face Login (Singleton: نسخة واحدة للتطبيق).' }
  ]
});

OA_DOC('Ctl.FaceEnrollChallenge', {
  idea: '**خطوة التسجيل الأولى على السيرفر**: يتأكد من هوية المستخدم المسجّل، ومن أنه مسموح له بالتسجيل، ومن كلمة مروره الحالية؛ ثم يعطيه Token عشوائيًا لمرة واحدة لمدة 90 ثانية مربوطًا بحسابه وبغرض «face-enroll».',
  without: 'من يسرق جلسة مفتوحة (Cookie) يستطيع إضافة وجهه هو إلى الحساب. كلمة المرور الحالية تمنع ذلك.',
  callers: 'أول `postJson` داخل `runFaceCheck` عندما يستدعيها `enrollFace()`.',
  notes: [
    { m: '[HttpPost, ValidateAntiForgeryToken]', t: '`[HttpPost]` = يقبل POST فقط. `[ValidateAntiForgeryToken]` = يرفض (400) أي طلب بلا Anti-Forgery Token صحيح (الترويسة `RequestVerificationToken` من `postJson`). هذا يمنع موقعًا آخر من إرسال الطلب باسم المستخدم (CSRF).', syn: ['[HttpPost]', '[ValidateAntiForgeryToken]'] },
    { m: 'public async Task<IActionResult> FaceEnrollChallenge([FromBody] EnrollStartRequest request)', t: '`[FromBody]` = اقرأ جسم الطلب JSON وحوّله إلى كائن `EnrollStartRequest` (فيه خاصية واحدة `Password`). `{ "password": "…" }` ⇒ `request.Password`.', syn: ['[FromBody]', 'async', 'Task<T>', 'IActionResult'] },
    { m: 'ApplicationUser? user = await users.GetUserAsync(User);', t: '**الحساب يأتي من الـ Cookie وليس من الطلب**. `User` = الهوية المقروءة من Cookie الدخول؛ `GetUserAsync` يحمّل الصف من قاعدة البيانات.', syn: ['?', 'await', 'Claims'] },
    { m: 'if (user == null || !await PasswordConfirmedAsync(user, request.Password))', t: '**ترتيب التقييم**: أولًا `user == null`؛ إن كان true يتوقف (Short-circuit) ولا يُستدعى `PasswordConfirmedAsync` أصلًا. وإلا يُنتظر [[fn:Ctl.PasswordConfirmedAsync]] و `!` تعكس نتيجتها.', syn: ['||', '!', 'Short-circuit', 'await'] },
    { m: 'return Unauthorized(new { error = "The password is not correct." });', t: '401 مع JSON `{ "error": "…" }`. `postJson` تحوّله إلى Error فيظهر في الصفحة. لاحظ: الكلمة الخاطئة **تُحسب نحو قفل الحساب** (داخل `CheckPasswordSignInAsync`).', syn: ['Anonymous Object'] },
    { m: 'return Json(faces.CreateChallenge(FaceService.EnrollPurpose, user.Id));', t: '[[fn:Face.CreateChallenge]] تنشئ Token في ذاكرة السيرفر مربوطًا بـ `user.Id` والغرض `"face-enroll"`. `Json(...)` يعيد 200 مع `{ "token": "…", "expiresInSeconds": 90 }` (camelCase تلقائيًا).', syn: ['const'] }
  ],
  vars: [{ s: 'طلب صحيح', rows: [
    ['request.Password', '—', '"••••••••"', 'من JSON'],
    ['user', 'null', 'ApplicationUser { Id = "3f2a…", EmailConfirmed = true, IsActive = true }', ''],
    ['PasswordConfirmedAsync', '—', 'true', ''],
    ['Response', '—', '200 { token: "q3Zk…", expiresInSeconds: 90 }', '']
  ]}],
  next: 'المتصفح يفتح الكاميرا ويلتقط العينات ثم يرسل إلى [[fn:Ctl.FaceEnroll]].',
  fail: [
    { c: 'لا Anti-Forgery Token', r: '400 من الـ Filter قبل تنفيذ الدالة.' },
    { c: 'لا Cookie', r: '`[Authorize]` ⇒ تحويل/401 قبل الدالة.' },
    { c: 'user == null', r: '401 "The password is not correct."' },
    { c: 'EnrollmentAllowedAsync = false', r: '401 نفس الرسالة (حساب غير نشط، مقفل، شركة Rejected/Suspended…).' },
    { c: 'كلمة مرور خاطئة', r: '401 + محاولة فاشلة في Identity (5 = قفل 15 دقيقة).' }
  ],
  viva: {
    short: 'تتحقق من المستخدم المسجّل ومن كلمة مروره الحالية ومن أنه مسموح له بالتسجيل، ثم تعطيه Token لمرة واحدة لمدة 90 ثانية.',
    follow: [
      { q: 'ما وظيفة الـ Challenge؟', a: 'Token عشوائي (24 بايت) محفوظ في ذاكرة السيرفر، صالح لمرة واحدة ولغرض واحد ولحساب واحد ولـ 90 ثانية. يمنع إعادة إرسال طلب قديم مسجّل (Replay) ويربط العينات بالمحاولة الحالية.' },
      { q: 'هل يأتي UserId من المتصفح؟', a: 'لا. من الـ Cookie عبر `GetUserAsync(User)`.' }
    ]
  }
});

OA_DOC('Ctl.PasswordConfirmedAsync', {
  idea: 'دالة صغيرة تجمع شرطين: «هل يسمح لهذا الحساب بالتسجيل؟» ثم «هل كلمة المرور صحيحة؟». تُستعمل قبل أي تسجيل (وجه أو مفتاح).',
  notes: [
    { m: 'if (!await signIn.EnrollmentAllowedAsync(user))', t: '[[fn:Sign.EnrollmentAllowedAsync]]: نشط، بريد مؤكد، غير مقفل، وشركة Pending أو Approved.' },
    { m: 'return await signIn.CheckPasswordAsync(user, password);', t: '[[fn:Sign.CheckPasswordAsync]] — Wrapper حول `CheckPasswordSignInAsync` مع عدّ المحاولات.' }
  ]
});

OA_DOC('Ctl.FaceEnroll', {
  idea: '**خطوة التسجيل الثانية**: تستقبل العينات + الـ Token + `replace`، تعيد التحقق من أن الحساب مسموح، ثم تسلّم كل شيء إلى `FaceService.EnrollAsync`. تكتب Audit للنجاح أو الفشل، وترد بـ JSON.',
  callers: 'ثاني `postJson` داخل `runFaceCheck` (التسجيل).',
  notes: [
    { m: '[HttpPost, ValidateAntiForgeryToken, RequestSizeLimit(400_000)]', t: '`RequestSizeLimit(400_000)` = أقصى حجم للطلب 400KB. 14 عينة × 128 رقمًا كنص JSON أصغر بكثير؛ الحد يمنع إرسال طلبات ضخمة لإرهاق السيرفر.', syn: ['[ValidateAntiForgeryToken]', 'Attributes'] },
    { m: 'public async Task<IActionResult> FaceEnroll([FromBody] FaceSubmission submission)', t: '`FaceSubmission` = `{ Token, Descriptors: List<FaceDescriptorSample>, Replace, ReturnUrl }`. JSON من المتصفح `{ token, descriptors: [{t, v}], replace }` يُحوَّل إليه تلقائيًا.', syn: ['[FromBody]'] },
    { m: 'if (user == null || !await signIn.EnrollmentAllowedAsync(user))', t: 'إعادة الفحص (قد تكون الحالة تغيّرت خلال الثواني الماضية). Short-circuit: null ⇒ لا يُستدعى الفحص الثاني.', syn: ['||', 'Short-circuit', '!'] },
    { m: 'BiometricResult result = await faces.EnrollAsync(user, submission);', t: '**الانتقال إلى الخدمة** [[fn:Face.EnrollAsync]]. `BiometricResult` كائن نتيجة بسيط: `Succeeded` + `Error` + `User`. نستعمله بدل Exceptions للأخطاء المتوقعة.', syn: ['await'] },
    { m: 'await signIn.AuditAsync(user.Id, "BiometricEnrollFailed", "face", Ip(), result.Error);', t: '[[fn:Sign.AuditAsync]] يكتب صفًا في `AuditLogs` (بدون أي بيانات وجه).' },
    { m: 'return BadRequest(new { error = result.Error });', t: '400 مع رسالة مفهومة (مثل "Not enough face samples…").' },
    { m: 'return Json(new { succeeded = true });', t: '200 `{ "succeeded": true }` ⇒ `enrollFace` تعرض «Face registered successfully».' }
  ],
  fail: [
    { c: 'Body > 400KB', r: '413 قبل تنفيذ الدالة.' },
    { c: '!EnrollmentAllowedAsync', r: '401 GenericFailure.' },
    { c: '!result.Succeeded', r: 'Audit "BiometricEnrollFailed" + 400 { error }.' }
  ],
  viva: { short: 'FaceEnroll يستقبل العينات والـ Token، يعيد فحص أهلية الحساب، يسلّم العمل لـ FaceService.EnrollAsync، يكتب Audit، ويرد بنجاح أو 400 برسالة الخطأ.' }
});

OA_DOC('Ctl.FaceRemove', { idea: 'يحذف كل قوالب الوجه للمستخدم المسجّل ويكتب Audit.', notes: [{ m: 'await faces.RemoveTemplatesAsync(userId);', t: '`ExecuteDeleteAsync` مباشرة.' }] });
OA_DOC('Ctl.Ip', { idea: 'عنوان IP للعميل (لـ Audit والـ Throttle)، أو null.', notes: [{ m: 'return HttpContext.Connection.RemoteIpAddress.ToString();', t: 'خلف ngrok/Proxy يُصحَّح بـ `UseForwardedHeaders` في Program.cs.' }] });
OA_DOC('Ctl.TooManyAttempts', { idea: 'استجابة 429 Too Many Requests موحّدة عندما يحظر الـ Throttle عنوان IP أو حسابًا.' });
OA_DOC('Ctl.StepEnded', {
  idea: '401 مع `restart = true`: لا توجد خطوة هوية حية في هذا المتصفح (لم تبدأ، انتهت، أُلغيت، استُعملت). الصفحة تعود لاختيار الطريقة.',
  notes: [{ m: 'return Unauthorized(new { restart = true, error = "Your sign-in step ended.', t: '`restart` تقرؤه `postJson` إلى `error.restart`.' }]
});

OA_DOC('Face.Class', {
  idea: 'رأس `FaceService`: ثوابت الأغراض وحدود العينات، والخدمات. الـ Constructor ينشئ `IDataProtector` خاصًا بغرض ثابت؛ هو الذي يشفّر ويفك قوالب الوجه.',
  notes: [
    { m: 'private const string TemplatePurpose = "Orange.Biometric.FaceTemplate.v1";', t: 'غرض Data Protection. التعليق يحذر: تغييره يجعل كل الوجوه المحفوظة غير قابلة للقراءة.', syn: ['const'] },
    { m: 'public const string LoginPurpose = "face-login";', t: 'غرض Token الدخول بالوجه.' },
    { m: 'public const string EnrollPurpose = "face-enroll";', t: 'غرض Token التسجيل. Token تسجيل لا يصلح للدخول والعكس.' },
    { m: 'private const int DescriptorLength = 128;', t: 'كل عينة يجب أن تكون 128 رقمًا بالضبط.' },
    { m: 'private const int MinSamples = 3;', t: 'أقل عدد عينات مقبول، وأيضًا أقل عدد مطابقات مطلوب في `Match`.' },
    { m: 'private const int MaxSamples = 14;     // the browser sends one sample every 0.7 s for 7 s', t: 'أكثر عدد مقبول.' },
    { m: 'private const int SamplesStored = 8;   // more enrolled views of the face give fewer false rejections', t: 'عدد القوالب التي تُحفظ من كل تسجيل.' },
    { m: 'this.options = options.Value;', t: '`IOptions<BiometricOptions>` يغلّف الإعدادات؛ `.Value` يعطي الكائن الفعلي (Threshold، مدد الـ Challenge…).', syn: ['IOptions<T>'] },
    { m: 'this.protector = dataProtection.CreateProtector(TemplatePurpose);', t: 'Protector بغرض القوالب. Data Protection Built-in في ASP.NET Core.', syn: ['Dependency Injection'] }
  ]
});

OA_DOC('Face.CreateChallenge', {
  idea: 'Wrapper صغير: يطلب من `ChallengeStore` Token لغرض وحساب معيّنين بمدة `ChallengeSeconds` (90 افتراضيًا) ويغلّفه في `FaceChallengeResponse`.',
  notes: [
    { m: 'response.Token = challenges.Create(purpose, userId, options.ChallengeSeconds);', t: '[[fn:Challenge.Create]].' },
    { m: 'response.ExpiresInSeconds = options.ChallengeSeconds;', t: 'المتصفح يعرف المدة.' }
  ]
});
OA_DOC('Face.CountTemplatesAsync', { idea: 'عدد قوالب الوجه للحساب (قراءة فقط).', notes: [{ m: 'return await db.FaceTemplates.AsNoTracking().CountAsync(t => t.UserId == userId);', t: 'SELECT COUNT(*).' }] });
OA_DOC('Face.RemoveTemplatesAsync', { idea: 'يحذف كل قوالب الحساب بأمر DELETE مباشر.', notes: [{ m: 'return await db.FaceTemplates.Where(t => t.UserId == userId).ExecuteDeleteAsync();', t: '`ExecuteDeleteAsync` ينفذ `DELETE FROM FaceTemplates WHERE UserId = @id` فورًا (بدون SaveChanges). داخل Transaction في `EnrollAsync` يبقى قابلًا للإلغاء.', syn: ['LINQ'] }] });

OA_DOC('Face.EnrollAsync', {
  idea: '**منطق التسجيل الذي كتبناه**: (1) يستهلك الـ Token ويتأكد أنه للتسجيل ولنفس الحساب، (2) يفحص العينات (`CheckSamples`)، (3) يختار 8 عينات موزعة ويحترم الحد الأقصى للقوالب، (4) في Transaction: يحذف القديم إن كان `Replace`، ويحفظ كل عينة **مشفرة** صفًا في `FaceTemplates`.',
  without: 'العينات ستُحفظ بلا تحقق (أرقام عشوائية، وجوه مختلفة، طلب قديم مكرر) أو بلا تشفير.',
  callers: '`BiometricsController.FaceEnroll` بعد التأكد من أن الحساب مسموح.',
  stages: [
    { title: 'Token: صالح، للتسجيل، لنفس الحساب', from: 'ChallengeEntry? entry = challenges.Consume(submission.Token, EnrollPurpose);', to: 'return BiometricResult.Fail("The request expired. Try again.");' },
    { title: 'فحص العينات', from: 'string? problem = CheckSamples(submission.Descriptors);', to: 'return BiometricResult.Fail(problem);' },
    { title: 'الاختيار والحد الأقصى', from: 'int existing = 0;', to: 'return BiometricResult.Fail("You reached the maximum' },
    { title: 'Transaction + تشفير + حفظ', from: 'await using var transaction = await db.Database.BeginTransactionAsync();', to: 'return BiometricResult.Ok(user);' }
  ],
  notes: [
    { m: 'public async Task<BiometricResult> EnrollAsync(ApplicationUser user, FaceSubmission submission)', t: 'تعيد `Task<BiometricResult>`: لا ترمي Exception للأخطاء المتوقعة، بل تعيد `Fail(message)`.', syn: ['Task<T>', 'async'] },
    { m: 'ChallengeEntry? entry = challenges.Consume(submission.Token, EnrollPurpose);', t: '[[fn:Challenge.Consume]]: يقرأ الـ Token **ويحذفه** في خطوة واحدة (داخل lock). يعيد null إن كان مجهولًا، أو استُعمل، أو انتهت 90 ثانية، أو كان غرضه مختلفًا (مثلًا Token دخول). **مرة واحدة فقط**: محاولة ثانية بنفس الـ Token تفشل.', syn: ['?'] },
    { m: 'if (entry == null || entry.UserId != user.Id)', t: '**ربط الـ Token بالحساب**: Token صدر لحساب آخر لا يُقبل.', syn: ['||', '!='] },
    { m: 'string? problem = CheckSamples(submission.Descriptors);', t: '[[fn:Face.CheckSamples]] تعيد نص المشكلة أو null.' },
    { m: 'if (!submission.Replace)', t: 'بدون استبدال: نعدّ القوالب الموجودة لنحترم الحد الأقصى.' },
    { m: 'List<FaceDescriptorSample> samples = PickSpreadSamples(submission.Descriptors, SamplesStored);', t: '[[fn:Face.PickSpreadSamples]]: 8 عينات موزعة على مدة الالتقاط (الأولى… الأخيرة).' },
    { m: 'if (existing + samples.Count > options.MaxFaceTemplatesPerUser)', t: '`MaxFaceTemplatesPerUser = 10` افتراضيًا. بلا استبدال: 8 موجودة + 8 جديدة = 16 > 10 ⇒ رفض. مع الاستبدال `existing = 0`.' },
    { m: 'await using var transaction = await db.Database.BeginTransactionAsync();', t: 'الحذف والإضافة معًا أو لا شيء: لا يمكن أن يبقى المستخدم بلا وجه إذا فشل الحفظ بعد الحذف.', syn: ['await using', 'Transactions'] },
    { m: 'if (submission.Replace)', t: '**`Replace = true`**: احذف القديم أولًا.' },
    { m: 'await RemoveTemplatesAsync(user.Id);', t: '`DELETE` داخل الـ Transaction.' },
    { m: 'foreach (FaceDescriptorSample sample in samples)', t: 'صف لكل عينة مختارة.', syn: ['foreach'] },
    { m: 'template.ProtectedTemplate = protector.Protect(ToBytes(sample.V));', t: '**التحويل الأهم**: `sample.V` (128 float) ⇒ [[fn:Face.ToBytes]] (512 بايت) ⇒ `protector.Protect` (تشفير Data Protection مع رمز سلامة) ⇒ `byte[]` يُحفظ في العمود `ProtectedTemplate` (`varbinary(max)`). هذا **تشفير قابل للفك** (نحتاج الأرقام للمقارنة)، وليس Hash.', syn: ['Data Protection'] },
    { m: 'db.FaceTemplates.Add(template);', t: 'في الذاكرة حتى SaveChanges.', syn: ['Add'] },
    { m: 'await db.SaveChangesAsync();', t: 'INSERT لكل الصفوف (8 غالبًا).', syn: ['SaveChangesAsync'] },
    { m: 'await transaction.CommitAsync();', t: 'نهائي.', syn: ['Transactions'] },
    { m: 'return BiometricResult.Ok(user);', t: 'نجاح.' }
  ],
  vars: [{ s: 'تسجيل ناجح باستبدال (قيم تعليمية)', rows: [
    ['entry', '—', '{ Purpose: "face-enroll", UserId: "3f2a…", ExpiresAt: +90s }', 'ثم حُذف من الذاكرة'],
    ['problem', '—', 'null', 'العينات سليمة'],
    ['submission.Descriptors.Count', '11', '11', ''],
    ['samples.Count', '—', '8', 'indexes 0,1,2,4,5,7,8,10'],
    ['FaceTemplates (rows for user)', '8 قديمة', '8 جديدة', 'Replace حذف القديم'],
    ['ProtectedTemplate (one row)', '—', 'CfDJ8… (bytes, أطول من 512)', 'مشفّر']
  ]}],
  next: 'يعود `BiometricResult.Ok` إلى `FaceEnroll` ⇒ Audit "BiometricEnroll" ⇒ `{ succeeded: true }` ⇒ `enrollFace` تنتقل إلى `data-enrolled-url`.',
  fail: [
    { c: 'entry == null', r: '"The request expired. Try again." (منتهٍ/مستعمل/غرض آخر).' },
    { c: 'entry.UserId != user.Id', r: 'نفس الرسالة.' },
    { c: 'problem != null', r: 'رسالة CheckSamples (عدد، شكل، مدة، وجوه مختلفة، نسخ متطابقة).' },
    { c: 'existing + samples.Count > 10', r: '"You reached the maximum number of stored face samples…"' },
    { c: 'استثناء في DB', r: 'لا catch هنا ⇒ يصعد إلى ASP.NET Core (500)؛ `await using` يلغي الـ Transaction فيبقى القديم.' }
  ],
  viva: {
    short: 'EnrollAsync يستهلك Token التسجيل ويتأكد أنه لنفس الحساب، يفحص العينات، يختار 8 منها، ثم في Transaction يحذف القديم إن طُلب الاستبدال ويحفظ كل عينة مشفرة بـ Data Protection صفًا في FaceTemplates.',
    long: 'أولًا Consume: الـ Token يُقرأ ويُحذف معًا، فلا يمكن استخدامه مرتين، ويجب أن يكون غرضه face-enroll ومربوطًا بنفس UserId وغير منتهٍ. ثانيًا CheckSamples: من 3 إلى 14 عينة، كل واحدة 128 رقمًا محدودًا، مدة الالتقاط 5 ثوانٍ على الأقل بأوقات متزايدة، أكبر مسافة بين أي عينتين ≤ 0.55 (نفس الوجه) وليست صفرًا (ليست نسخًا). ثالثًا PickSpreadSamples يختار 8 موزعة، ونحترم حد 10 قوالب. أخيرًا Transaction: حذف القديم إن كان Replace، ثم لكل عينة ToBytes ثم Protect ثم صف جديد، SaveChanges و Commit.',
    follow: [
      { q: 'هل نحفظ صورة الوجه؟', a: 'لا. نحفظ أرقام الـ Descriptor فقط، مشفرة.' },
      { q: 'لماذا تشفير وليس Hash؟', a: 'المطابقة تحتاج حساب المسافة بين الأرقام، والـ Hash لا يمكن عكسه ولا تُحسب عليه مسافة. كلمة المرور تحتاج «تطابق تام» فقط فيكفيها Hash.' },
      { q: 'لماذا 8 عينات؟', a: 'التعليق في الكود: زوايا أكثر للوجه تعني رفضًا خاطئًا أقل عند الدخول.' }
    ]
  }
});

OA_DOC('Face.CheckSamples', {
  idea: 'كل شروط «العينات مقبولة» في مكان واحد (تُستعمل للتسجيل والدخول): العدد 3–14، كل Descriptor 128 رقمًا محدودًا (|v| ≤ 3)، الأوقات صالحة ومتزايدة ومدتها ≥ 5000ms، كل العينات لوجه واحد (أكبر مسافة ≤ 0.55)، وليست نسخًا متطابقة (أكبر مسافة ≠ 0). **لا يوجد Liveness**.',
  notes: [
    { m: 'private static string? CheckSamples(List<FaceDescriptorSample> samples)', t: '`static` لأنها لا تحتاج أي حقل من الكائن. تعيد نص المشكلة أو `null` = مقبولة.', syn: ['static', '?'] },
    { m: 'if (samples.Count < MinSamples || samples.Count > MaxSamples)', t: 'العدد بين 3 و 14.', syn: ['||'] },
    { m: 'if (sample.V.Length != DescriptorLength)', t: '128 بالضبط.' },
    { m: 'if (!float.IsFinite(value) || Math.Abs(value) > 3)', t: 'لا NaN ولا ∞ ولا أرقام كبيرة غير معقولة.' },
    { m: 'double captureLength = samples[samples.Count - 1].T - samples[0].T;', t: 'المدة من أول عينة لآخرها.' },
    { m: 'if (captureLength < 5000)', t: 'أقل من 5 ثوانٍ ⇒ رفض (المتصفح يلتقط 7).' },
    { m: 'if (samples[i].T <= samples[i - 1].T)', t: 'الأوقات يجب أن تتزايد.' },
    { m: 'double distance = Distance(samples[i].V, samples[j].V);', t: 'حلقتان متداخلتان: كل زوج (i, j). مع 11 عينة = 55 مقارنة.', syn: ['for'] },
    { m: 'if (largest > 0.55)', t: '**وجه واحد**: إن ابتعدت عينتان أكثر من 0.55 فهما على الأغلب لشخصين.' },
    { m: 'if (largest == 0)', t: '**ليست نسخًا**: الكاميرا الحقيقية تضيف ضجيجًا دائمًا؛ تطابق تام = أرقام مكررة صناعيًا (طلب مزور أو معاد).' },
    { m: 'return null;', n: 1, t: 'كل الشروط نجحت.', syn: ['null'] }
  ],
  viva: { short: 'CheckSamples تتحقق من شكل العينات وعددها ومدتها، وأنها لوجه واحد وليست نسخًا متطابقة. هي فحص جودة وسلامة طلب، وليست كشفًا للحياة.' }
});

OA_DOC('Face.PickSpreadSamples', {
  idea: 'تختار `count` عينات موزعة بالتساوي على الالتقاط (تشمل الأولى والأخيرة). مثال: 11 عينة و count = 8 ⇒ الفهارس `i*(11-1)/(8-1)` بقسمة صحيحة = 0,1,2,4,5,7,8,10.',
  notes: [
    { m: 'if (all.Count <= count)', t: 'أقل من 8 ⇒ خذها كلها.' },
    { m: 'int index = i * (all.Count - 1) / (count - 1);', t: 'قسمة أعداد صحيحة في C# تحذف الكسر: 3×10/7 = 30/7 = 4.', syn: ['Integer Division'] }
  ]
});

OA_DOC('Face.ToBytes', {
  idea: '128 رقم float ⇒ 512 بايت (4 بايت لكل رقم، Little-Endian)، وهو الشكل الذي يُشفَّر ويُحفظ.',
  notes: [
    { m: 'byte[] bytes = new byte[values.Length * 4];', t: '128 × 4 = 512.' },
    { m: 'BinaryPrimitives.WriteSingleLittleEndian(bytes.AsSpan(i * 4), values[i]);', t: 'يكتب الرقم i في البايتات من i×4.', syn: ['Span<T>'] }
  ]
});
OA_DOC('Face.FromBytes', { idea: 'العكس: 512 بايت ⇒ 128 float بعد فك التشفير.', notes: [{ m: 'values[i] = BinaryPrimitives.ReadSingleLittleEndian(bytes.AsSpan(i * 4));', t: 'قراءة كل 4 بايت.' }] });
OA_DOC('Face.UnprotectWithCurrentKey', {
  idea: 'يحاول فك القالب بالمفاتيح الحالية؛ عند الفشل يعيد null بدل أن ينهار.',
  notes: [{ m: 'catch (CryptographicException)', t: 'Data Protection يرمي هذا النوع إن لم يُعثر على المفتاح أو عُبث بالبيانات.', syn: ['try / catch / finally'] }]
});
OA_DOC('Face.UnprotectWithOldKeys', { idea: 'توافق مع قوالب قديمة شُفرت قبل 2026-11-15 بنطاق مفاتيح مختلف (اسم التطبيق كان مجلد التشغيل). يجرّب النطاقات القديمة واحدًا واحدًا.' });
OA_DOC('Face.OldProtectors', { idea: 'يبني (مرة واحدة لكل مجلد) قائمة Protectors بأسماء التطبيقات القديمة المحتملة لقراءة القوالب القديمة ثم إعادة تشفيرها بالنطاق الحالي. تفصيل توافق، ليس جزءًا أساسيًا من فكرة التسجيل.', notes: [{ m: 'lock (oldProtectorsLock)', t: '`lock` يمنع طلبين من بناء القائمة في الوقت نفسه.', syn: ['lock'] }] });

OA_DOC('Infra.ChallengeEntry', {
  idea: 'ما يُحفظ في الذاكرة لكل Challenge: الغرض، الحساب، ووقت الانتهاء. الـ Token نفسه هو مفتاح التخزين.',
  notes: [{ m: 'public DateTime ExpiresAt { get; set; }', t: 'يُفحص في `Consume` و `Peek` بالإضافة إلى مدة الـ Cache.' }]
});

OA_DOC('Challenge.Create', {
  idea: 'ينشئ Token عشوائيًا آمنًا (24 بايت ⇒ نص Base64Url) ويحفظ `ChallengeEntry` في `IMemoryCache` لمدة محددة. يعيد الـ Token للمتصفح.',
  notes: [
    { m: 'string token = Base64Url.Encode(RandomNumberGenerator.GetBytes(24));', t: '`RandomNumberGenerator` (CSPRNG) لا يمكن تخمينه، على عكس `Random`. 24 بايت = 192 بت.' },
    { m: 'cache.Set(CacheKey(token), entry, lifetime);', t: 'في ذاكرة السيرفر فقط: إعادة تشغيل التطبيق تمسح كل الـ Challenges، ومع عدة سيرفرات نحتاج Cache مشتركًا (مذكور في التعليق).' }
  ]
});

OA_DOC('Challenge.Consume', {
  idea: '**استخدام لمرة واحدة**: يقرأ الـ Challenge ويحذفه في خطوة واحدة محمية بـ `lock`، ثم يتأكد من الغرض والصلاحية. أي محاولة ثانية بنفس الـ Token تجد لا شيء.',
  notes: [
    { m: 'lock (lockObject)', t: '`lock`: طلبان متوازيان بنفس الـ Token لا يمكن أن يقرأاه معًا؛ أحدهما فقط ينجح.', syn: ['lock'] },
    { m: 'if (!cache.TryGetValue(CacheKey(token), out entry) || entry == null)', t: '`out entry`: الدالة تملأ المتغير `entry`. غير موجود ⇒ null.', syn: ['out', '||'] },
    { m: 'cache.Remove(CacheKey(token));', t: '**الحذف قبل فحص الغرض**: حتى Token استُعمل بغرض خاطئ يُحرق.' },
    { m: 'if (entry.Purpose != purpose || entry.ExpiresAt <= DateTime.UtcNow)', t: 'غرض آخر أو منتهٍ ⇒ null.' }
  ]
});

OA_DOC('Challenge.Peek', {
  idea: 'يقرأ Challenge **دون حذفه** — لخطوة تمتد عبر عدة طلبات، مثل `SupplierPreAuth` (FaceChallenge ثم FaceLogin يقرآنها معًا).',
  notes: [{ m: 'if (entry.Purpose != purpose || entry.ExpiresAt <= DateTime.UtcNow)', t: 'نفس فحوص Consume بلا حذف.' }]
});
OA_DOC('Challenge.Remove', { idea: 'ينهي Challenge مبكرًا (إلغاء، نجاح، قفل) بشرط أن يكون بنفس الغرض.' });

OA_DOC('Sign.EnrollmentAllowedAsync', {
  idea: '**من يحق له تسجيل وجه أو مفتاح؟** حساب نشط، بريده مؤكد، غير مقفل. لمورد: يجب أن تكون الشركة Pending أو Approved (هذا ما يسمح بالتسجيل أثناء انتظار الاعتماد). لموظف داخلي: بلا شركة.',
  notes: [
    { m: 'if (!user.IsActive || !user.EmailConfirmed)', t: 'حساب غير مفعّل أو بريد غير مؤكد ⇒ لا.', syn: ['||', '!'] },
    { m: 'if (!isSupplier && user.SupplierId == null)', t: 'موظف داخلي ⇒ نعم.' },
    { m: '.AnyAsync(s => s.Id == user.SupplierId && (s.Status == SupplierStatus.Pending || s.Status == SupplierStatus.Approved));', t: 'الأقواس تجمع `||` قبل `&&`. Pending مسموح للتسجيل (وليس للدخول).', syn: ['&&', '||', 'Lambda Expressions'] }
  ],
  viva: { short: 'التسجيل مسموح لـ Pending و Approved؛ الدخول بالوجه يحتاج Approved فقط (AccountAllowedAsync). لهذا يستطيع المورد تجهيز وجهه قبل الموافقة.' }
});

OA_DOC('Sign.CheckPasswordAsync', {
  idea: 'Wrapper صغير حول `SignInManager.CheckPasswordSignInAsync` مع `lockoutOnFailure = true`. **لماذا أضفناه؟** ليُفرض عدّ المحاولات (القفل) في كل تسجيل وجه/مفتاح من مكان واحد، وليرفض كلمة المرور الفارغة بسرعة.',
  notes: [
    { m: 'if (string.IsNullOrEmpty(password))', t: 'فارغة ⇒ false دون استدعاء Identity.' },
    { m: 'var result = await signInManager.CheckPasswordSignInAsync(user, password, true);', t: '`true` = الكلمة الخاطئة تُحسب نحو قفل 5 محاولات / 15 دقيقة. هذه الدالة **لا تنشئ Cookie**.', syn: ['var', 'await'] }
  ]
});

OA_DOC('Sign.AuditAsync', {
  idea: 'يكتب صف Audit واحدًا بـ INSERT مباشر. التعليق يشرح السبب: `SaveChanges` كان سيحفظ أيضًا أي كيان آخر يتتبعه الـ DbContext في هذا الطلب. `NewValues` JSON فيه الطريقة والتفاصيل والـ IP — بلا أي بيانات وجه.',
  notes: [
    { m: 'string newValues = JsonSerializer.Serialize(new { method = method, detail = detail, ip = ipAddress });', t: 'Anonymous Object ⇒ JSON.', syn: ['Anonymous Object'] },
    { m: 'await db.Database.ExecuteSqlInterpolatedAsync(', t: 'كل `{قيمة}` داخل `$"..."` تتحول إلى SQL Parameter، فهي آمنة من SQL Injection.', syn: ['String Interpolation'] }
  ]
});

OA_DOC('Ctl.FaceSetupChallenge', {
  idea: 'لمورد **معتمد** مسجّل بكلمة المرور على PendingApproval: Token دخول بالوجه بعد فحص الدور والـ Throttle والأهلية (`AccountAllowedAsync` = Approved) ووجود قوالب وكلمة المرور.',
  notes: [{ m: 'if (!await signIn.AccountAllowedAsync(user))', t: 'Approved مطلوب. لذلك مورد Pending لا يستطيع استعمال هذا المسار.' }]
});
OA_DOC('Ctl.FaceSetupLogin', {
  idea: 'يقارن الوجه مع قوالب المستخدم المسجّل حاليًا ويعيد إنشاء الجلسة بـ Claim `biometric-face` ثم يوجّهه إلى `/Supplier`.',
  notes: [{ m: 'bool signedIn = await signIn.SignInAsync(user, BiometricSignInService.FaceMethod, Ip());', t: 'Cookie جديدة بطريقة الوجه.' }]
});
