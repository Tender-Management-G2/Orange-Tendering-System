// Committee (viva) questions taken from the real implementation. Evidence links point to real lines.
(function () {
  var V = window.OA_CONTENT.viva;
  function Q(topic, q, simple, say, tech, ev, follow, mistake) { V.push({ topic: topic, q: q, simple: simple, say: say, tech: tech, ev: ev, follow: follow, mistake: mistake }); }
  function e(fn, m, n) { return { fn: fn, m: m, n: n }; }

  // ---------------------------------------------------------------- Registration
  Q('Registration', 'لماذا استخدمتم ASP.NET Core Identity؟',
    'لأنه يحل المشاكل الصعبة جاهزًا: Hash كلمات المرور، القفل، الأدوار، الرموز، والـ Cookies.',
    'استخدمنا Identity لأنه مكتبة Microsoft المختبرة لإدارة الحسابات؛ لا نكتب Hash كلمات المرور ولا القفل بأنفسنا، ونركز على قواعد مشروعنا مثل اعتماد المورد.',
    '`AddDefaultIdentity<ApplicationUser>` في Program.cs مع `RequireConfirmedAccount`، قفل 5/15، `AddRoles`، و `AddEntityFrameworkStores<ApplicationDbContext>`. نستعمل `UserManager` و `SignInManager`.',
    [e('Program.Identity', 'builder.Services.AddDefaultIdentity<ApplicationUser>(options =>'), e('Program.Identity', 'options.Lockout.MaxFailedAccessAttempts = 5;')],
    'ما الذي أضفتموه فوق Identity؟ — `ApplicationUser` بحقول (SupplierId, IsActive, EmailOtp*)، قواعد الحالة، الوجه، و PreAuth.',
    'القول إننا كتبنا تشفير كلمات المرور بأنفسنا.');
  Q('Registration', 'ما الفرق بين Supplier و ApplicationUser؟',
    'Supplier = الشركة. ApplicationUser = حساب شخص يسجل الدخول.',
    'فصلنا الشركة عن حساب الدخول: الشركة لها سجل تجاري وحالة اعتماد يراجعها الـ Admin، والحساب له بريد وكلمة مرور وقفل. يرتبطان بـ SupplierId.',
    '`Suppliers` (Id, RegistrationNumber unique, Status…) و `AspNetUsers` (يرث IdentityUser + SupplierId int?). العلاقة `HasOne(u => u.Supplier).WithMany().HasForeignKey(u => u.SupplierId)`.',
    [e('Entity.ApplicationUser', 'public int? SupplierId { get; set; }'), e('Db.SupplierRelations', '.HasOne(u => u.Supplier).WithMany().HasForeignKey(u => u.SupplierId);'), e('Register.OnPostAsync', 'user.SupplierId = supplier.Id;')],
    'هل يمكن أن يكون للشركة أكثر من حساب؟ — نعم بالتصميم (WithMany)، والتسجيل الحالي ينشئ حسابًا واحدًا.',
    'قول إن الحالة (Approved) محفوظة في الحساب.');
  Q('Registration', 'لماذا نحتاج Transaction في التسجيل؟',
    'حتى لا يُحفظ نصف التسجيل إذا فشل شيء.',
    'التسجيل يكتب في خمسة جداول ويرسل بريدًا. وضعنا كل الكتابة في Transaction واحدة ولا نثبتها إلا بعد نجاح البريد؛ وإذا فشل شيء نعمل Rollback ونحذف الملفات في finally.',
    '`await using var transaction = await db.Database.BeginTransactionAsync()` ⇒ … ⇒ `SendEmailAsync` ⇒ `CommitAsync`. `catch`: `RollbackAsync`. `finally`: `File.Delete` لكل `savedPaths` إذا `!committed`.',
    [e('Register.OnPostAsync', 'await using var transaction = await db.Database.BeginTransactionAsync();'), e('Register.OnPostAsync', 'await transaction.CommitAsync();'), e('Register.OnPostAsync', 'System.IO.File.Delete(path);')],
    'هل الـ Rollback يحذف الملفات؟ — لا، قاعدة البيانات فقط؛ الملفات يحذفها finally.',
    'القول إن SaveChangesAsync الأول يحفظ الشركة نهائيًا.');
  Q('Registration', 'لماذا نستدعي SaveChangesAsync أكثر من مرة؟',
    'الأولى لنحصل على رقم الشركة من قاعدة البيانات.',
    'نحتاج Id الشركة قبل إنشاء الحساب والمستندات، و SQL Server هو من يولّده؛ لذلك نحفظ الشركة أولًا. كل ذلك داخل نفس Transaction، فلا شيء نهائي حتى Commit.',
    'SaveChanges #1 ⇒ `supplier.Id` (Identity column). `CreateAsync`/`AddToRoleAsync` يحفظان داخليًا على نفس الـ DbContext. SaveChanges #2 ⇒ Documents + AuditLogs.',
    [e('Register.OnPostAsync', 'await db.SaveChangesAsync();   // INSERT Suppliers (gives supplier.Id)'), e('Register.OnPostAsync', 'await db.SaveChangesAsync();   // INSERT Documents + AuditLogs')],
    'لماذا تدخل عمليات Identity في الـ Transaction؟ — لأن `AddEntityFrameworkStores<ApplicationDbContext>` يجعل UserStore يستخدم نفس الـ DbContext (Scoped).',
    'الخلط بين SaveChanges و Commit.');
  Q('Registration', 'ماذا يحدث إذا فشل إرسال البريد؟',
    'يُلغى التسجيل كله ويستطيع المحاولة من جديد.',
    'SmtpEmailSender يرمي SmtpException، فنلتقطه ونعمل Rollback لكل الصفوف ونحذف الملفات ونعرض رسالة «Email delivery failed». لا يبقى حساب بلا تأكيد يمنع التسجيل.',
    '`SendEmailAsync` قبل `CommitAsync`؛ `IsExpectedRegistrationError` يشمل `SmtpException`؛ `RegistrationErrorMessage` يختار الرسالة.',
    [e('Register.OnPostAsync', 'if (exception is System.Net.Mail.SmtpException)'), e('Smtp.SendEmailAsync', 'throw new System.Net.Mail.SmtpException(status, exception.Message);')],
    'وما الحد المعروف؟ — البريد قبل Commit: فشل Commit النادر بعد الإرسال يعني رمزًا لحساب غير محفوظ.',
    'القول إن البريد يُرسل بعد Commit.');
  Q('Registration', 'لماذا نحفظ المستندات خارج قاعدة البيانات؟',
    'الملف على القرص، ووصفه في الجدول.',
    'هذا ما ينفذه المشروع: الملف في App_Data/SupplierDocuments باسم GUID خارج wwwroot فلا رابط عام له، وجدول Documents يحفظ الاسم والمسار والنوع والحجم. قاعدة البيانات تبقى خفيفة.',
    '`SupplierDocumentStorage.SaveAsync` ⇒ `Path.Combine(contentRoot, "App_Data", "SupplierDocuments")` + `Guid.NewGuid()`؛ `IsAllowed` يفحص التوقيع الحقيقي و 10MB.',
    [e('Storage.SaveAsync', 'var directory = Path.Combine(contentRoot, "App_Data", "SupplierDocuments");'), e('Storage.IsAllowed', 'return ContentType(header, ext) != null;')],
    'كيف تمنعون رفع ملف خبيث بامتداد pdf؟ — فحص أول البايتات (Magic Number).',
    'القول إن الملفات في wwwroot.');
  Q('Registration', 'هل كلمة المرور محفوظة في قاعدة البيانات؟',
    'لا، Hash فقط.',
    'Identity يحفظ PasswordHash: نتيجة Hash باتجاه واحد مع Salt. عند الدخول يحسب Hash لما كتبه المستخدم ويقارن. لا يمكن استرجاع الكلمة.',
    '`users.CreateAsync(user, Input.Password)` ⇒ `PasswordHasher` الافتراضي (PBKDF2) ⇒ `AspNetUsers.PasswordHash`.',
    [e('Register.OnPostAsync', 'IdentityResult created = await users.CreateAsync(user, Input.Password);')],
    'وما قواعد التعقيد؟ — الافتراضية في Identity (Program.cs لا يغيرها) + `StringLength(100, MinimumLength = 8)` عندنا.',
    'قول «مشفرة» (Encrypted) — الصحيح «Hashed».');

  // ---------------------------------------------------------------- OTP
  Q('OTP', 'كيف يعمل OTP عندنا؟ وهل هو رقم محفوظ في قاعدة البيانات؟',
    'Identity يولّد رقمًا من 6 خانات من بيانات الحساب، ولا يُحفظ.',
    'نطلب من Identity رمزًا بغرض «SupplierEmailOtp». Identity يحسبه من SecurityStamp الحساب والغرض والوقت، ولا يحفظه. عند التحقق يعيد الحساب ويقارن. نحن نحفظ فقط وقت الإرسال وعدد الأخطاء.',
    '`GenerateUserTokenAsync(user, TokenOptions.DefaultEmailProvider, "SupplierEmailOtp")` و `VerifyUserTokenAsync(..., Purpose, Input.Code)`. `EmailOtpSentAt` و `EmailOtpFailedAttempts` في ApplicationUser.',
    [e('Register.OnPostAsync', 'string code = await users.GenerateUserTokenAsync(user, TokenOptions.DefaultEmailProvider, "SupplierEmailOtp");'), e('Verify.OnPostAsync', 'bool codeIsCorrect = await users.VerifyUserTokenAsync(user, TokenOptions.DefaultEmailProvider, Purpose, Input.Code);'), e('Entity.ApplicationUser', 'public int EmailOtpFailedAttempts { get; set; }')],
    'كيف تبطلون الرمز بعد استعماله؟ — `UpdateSecurityStampAsync`.',
    'القول إن الرمز في جدول OTP.');
  Q('OTP', 'متى ينتهي الرمز؟ وماذا بعد خمس محاولات خاطئة؟',
    'بعد 10 دقائق، و5 أخطاء تحظره.',
    'قاعدتنا: إذا مر على الإرسال أكثر من 10 دقائق أو وصلت الأخطاء إلى 5 نرفض بالرسالة نفسها. بعد الحظر يمكن طلب رمز جديد بعد 10 دقائق من آخر إرسال، فيتصفر العداد.',
    '`expired = UtcNow - EmailOtpSentAt > 10 min`; `blocked = EmailOtpFailedAttempts >= 5`. Resend: `tooSoon < 1 min`, `stillBlocked = attempts >= 5 && elapsed < 10 min`.',
    [e('Verify.OnPostAsync', 'bool expired = DateTime.UtcNow - user.EmailOtpSentAt.Value > TimeSpan.FromMinutes(10);'), e('Verify.OnPostAsync', 'bool blocked = user.EmailOtpFailedAttempts >= 5;'), e('Verify.OnPostResendAsync', 'bool stillBlocked = user.EmailOtpFailedAttempts >= 5 && elapsed < TimeSpan.FromMinutes(10);')],
    'هل لـ Identity نافذة صلاحية خاصة؟ — نعم داخليًا (TOTP)، ومدتها الدقيقة Needs verification؛ قاعدتنا الصريحة 10 دقائق.',
    'قول إن الحظر يقفل الحساب كله — هو يحظر الرمز فقط.');
  Q('OTP', 'لماذا نستخدم Purpose؟',
    'حتى لا يصلح الرمز إلا لغرضه.',
    'الغرض يدخل في حساب الرمز؛ رمز تأكيد البريد للمورد لا يصلح لغرض آخر. لذلك الثابت Purpose في VerifyEmail يساوي النص في Register حرفيًا.',
    '`private const string Purpose = "SupplierEmailOtp";` في VerifyEmailModel.',
    [e('Verify.Class', 'private const string Purpose = "SupplierEmailOtp";')],
    'ماذا لو اختلف النصان؟ — كل الرموز ستفشل.', '');
  Q('OTP', 'لماذا يسجل النظام دخول المورد بعد التحقق؟ ولماذا PendingApproval؟',
    'ليستطيع تسجيل وجهه بأمان، والشركة ما زالت تنتظر.',
    'بعد التأكيد نسجل دخوله حتى يعرفه السيرفر في خطوة تسجيل الوجه (التي تحتاج [Authorize]). لكن الشركة Pending، فالـ Middleware يمنعه من كل شيء إلا PendingApproval ومسارات التسجيل.',
    '`signInManager.SignInAsync(user, false)` ⇒ `RedirectToPage("./PendingApproval")`. `SupplierApprovalGate.NeedsApprovedSupplier` يستثني الصفحة و `PendingEnrollmentPaths`.',
    [e('Verify.OnPostAsync', 'await signInManager.SignInAsync(user, false);'), e('Gate.NeedsApprovedSupplier', 'if (path.StartsWithSegments("/Identity/Account/PendingApproval", StringComparison.OrdinalIgnoreCase))')],
    'هل هذه الجلسة تفتح /Supplier لو اعتُمدت الشركة؟ — لا، لا تحمل Claim طريقة الدخول؛ يجب الدخول من جديد.',
    'الخلط بين «مسجل الدخول» و «معتمد».');

  // ---------------------------------------------------------------- Pending / Authorization
  Q('PendingApproval', 'لماذا المورد Pending لا يدخل Workspace؟ وكيف نمنعه؟',
    'Middleware يفحص حالة الشركة في كل طلب.',
    'SupplierApprovalGate يعمل بعد قراءة الـ Cookie: لأي مورد يفتح صفحة محمية أو /Supplier يتحقق من قاعدة البيانات أن الشركة Approved وأن الجلسة جاءت بطريقة مقبولة؛ وإلا يحوله إلى PendingApproval أو يرد 403.',
    '`app.UseMiddleware<SupplierApprovalGate>()` بين UseAuthentication و UseAuthorization. `approved` من `db.Users…Supplier.Status == Approved` و `methodAccepted` من الـ Claim.',
    [e('Gate.InvokeAsync', 'bool approved = await db.Users.AsNoTracking()'), e('Gate.InvokeAsync', 'context.Response.Redirect(context.Request.PathBase + "/Identity/Account/PendingApproval");'), e('Program.Pipeline', 'app.UseMiddleware<SupplierApprovalGate>();')],
    'وإذا أوقف الـ Admin الشركة أثناء جلسة؟ — `ValidateCookieAsync` في كل طلب ترفض الـ Cookie وتسجل الخروج.',
    'القول إن `[Authorize]` وحده يمنعه.');
  Q('PendingApproval', 'ما الفرق بين Email Verified و Face Enrolled و Supplier Approved و Signed In؟',
    'أربع حالات في أربعة أماكن.',
    'تأكيد البريد في AspNetUsers.EmailConfirmed، تسجيل الوجه صفوف في FaceTemplates، الاعتماد في Suppliers.Status بقرار Admin، وتسجيل الدخول Cookie في المتصفح. كل واحدة مستقلة.',
    'انظر جدول [[lesson:c1-big-picture]].',
    [e('Verify.OnPostAsync', 'user.EmailConfirmed = true;'), e('Face.EnrollAsync', 'db.FaceTemplates.Add(template);'), e('Review.Decide', 'company.Status = approve ? SupplierStatus.Approved : SupplierStatus.Rejected;')],
    'هل تسجيل الوجه يتطلب الاعتماد؟ — لا (EnrollmentAllowedAsync يقبل Pending)، لكن الدخول بالوجه يتطلبه.', '');
  Q('Authorization', 'كيف تحدد Roles وجهة المستخدم بعد الدخول؟',
    'كل دور له Workspace.',
    'بعد الدخول نقرأ أدوار المستخدم ونختار رابط Workspace المناسب من قائمة المشروع؛ Sourcing Manager له الأولوية عند تعدد الأدوار. المورد يذهب إلى /Supplier، والمورد Pending إلى PendingApproval.',
    '`WorkspaceUrlAsync`: `GetRolesAsync` + `WorkspaceNavigation.Workspaces`. `DestinationAsync` يفضّل `MustChangePassword` ثم returnUrl محلي.',
    [e('Sign.WorkspaceUrlAsync', 'IList<string> roles = await users.GetRolesAsync(user);'), e('Sign.DestinationAsync', 'if (!string.IsNullOrEmpty(returnUrl) && returnUrl != "/" && url.IsLocalUrl(returnUrl))')],
    'كيف تمنعون Open Redirect؟ — IsLocalUrl.', '');

  // ---------------------------------------------------------------- Face ID
  Q('Face ID', 'ما الفرق بين Face Enrollment و Face Login؟',
    'التسجيل يحفظ الوجه، والدخول يقارن به.',
    'في التسجيل المستخدم مسجل الدخول ويؤكد كلمة مروره، فنحفظ 8 قوالب مشفرة. في الدخول المستخدم غير مسجل؛ يكتب بريده فتُفتح خطوة هوية، ثم نقارن العينات الجديدة بالقوالب وننشئ الجلسة إن كان مسموحًا.',
    'نفس `runFaceCheck` و `captureFaceSamples` و `CheckSamples`. التسجيل: `FaceEnrollChallenge`/`FaceEnroll`/`EnrollAsync` (Purpose face-enroll). الدخول: `OnPostIdentityStartAsync`/`FaceChallenge`/`FaceLogin`/`VerifyLoginAsync`/`Match` (face-login).',
    [e('bio.enrollFace', "await runFaceCheck('/Biometrics/FaceEnrollChallenge', { password: password }, '/Biometrics/FaceEnroll', { replace: replace });"), e('login.runFaceLogin', "var result = await runFaceCheck('/Biometrics/FaceChallenge', {}, '/Biometrics/FaceLogin', { returnUrl: loginReturnUrl() });")],
    'لماذا نفس الدالة؟ — المنطق في المتصفح واحد؛ الأمان على السيرفر يختلف حسب العنوان.', '');
  Q('Face ID', 'لماذا نستخدم Challenge؟',
    'Token لمرة واحدة يمنع إعادة استخدام طلب قديم.',
    'قبل كل محاولة يعطي السيرفر Token عشوائيًا صالحًا 90 ثانية لمرة واحدة ولحساب وغرض محددين. لو سجّل أحدهم طلبًا سابقًا وأعاد إرساله فلن يُقبل.',
    '`ChallengeStore.Create` (24 بايت CSPRNG في IMemoryCache) و `Consume` (قراءة + حذف داخل lock + فحص Purpose و ExpiresAt). `EnrollAsync`/`VerifyLoginAsync` تفحص `entry.UserId`.',
    [e('Challenge.Create', 'string token = Base64Url.Encode(RandomNumberGenerator.GetBytes(24));'), e('Challenge.Consume', 'cache.Remove(CacheKey(token));'), e('Face.EnrollAsync', 'if (entry == null || entry.UserId != user.Id)')],
    'أين تُحفظ الـ Challenges؟ — في ذاكرة السيرفر؛ إعادة التشغيل تمسحها، وعدة سيرفرات تحتاج Cache مشتركًا.',
    'الخلط مع `Challenge()` في MVC (تحويل للـ Login).');
  Q('Face ID', 'ما هي Face Descriptor؟ ولماذا 128 قيمة؟',
    '128 رقمًا يصفون الوجه.',
    'Descriptor هو ناتج نموذج التعرف في face-api.js: متجه من 128 رقمًا. صورتان لنفس الشخص تعطيان متجهين متقاربين. الرقم 128 من تصميم النموذج، ونحن نتحقق أن الطول 128 بالضبط.',
    '`face.descriptor` (Float32Array) ⇒ `Array.from` ⇒ JSON `v`. السيرفر: `DescriptorLength = 128` في `CheckSamples`.',
    [e('bio.captureFaceSamples', 'samples.push({ t: Math.round(heldFor), v: Array.from(face.descriptor) });'), e('Face.Class', 'private const int DescriptorLength = 128;')],
    'هل يمكن إعادة بناء الوجه من الأرقام؟ — ليس هدف هذا التمثيل، لكنها بيانات حيوية حساسة ولذلك نشفرها.',
    'قول «128 نقطة على الوجه» — النقاط 68 (Landmarks)؛ الـ 128 أرقام.');
  Q('Face ID', 'لماذا نجمع عينات متعددة؟',
    'لأن لقطة واحدة قد تكون سيئة.',
    'نجمع عينة كل 0.7 ثانية خلال 7 ثوانٍ متصلة (~11)، ونحفظ 8 منها موزعة. عند الدخول نطلب أن تطابق 60% من العينات ويطابق متوسطها. هذا يقلل أثر إطار سيئ أو محظوظ.',
    '`CAPTURE_MS = 7000`, `SAMPLE_MS = 700`, `PickSpreadSamples(…, 8)`, قواعد `Match`.',
    [e('bio.Constants', 'var CAPTURE_MS = 7000;'), e('Face.PickSpreadSamples', 'int index = i * (all.Count - 1) / (count - 1);'), e('Face.Match', 'int requiredSamples = (int)Math.Ceiling(bestDistances.Count * 0.6);')],
    'هل الثبات 7 ثوانٍ يثبت أن الشخص حي؟ — لا.', '');
  Q('Face ID', 'أين تحفظ العينات؟ هل نخزن صور الوجه؟ كيف نحمي البيانات؟',
    'أرقام مشفرة في FaceTemplates، بلا صور.',
    'الصورة لا تغادر المتصفح. نرسل الأرقام فقط، ونحفظ كل عينة مختارة صفًا في FaceTemplates بعد تشفيرها بـ ASP.NET Core Data Protection. التشفير قابل للفك على السيرفر نفسه لأن المقارنة تحتاج الأرقام.',
    '`protector = dataProtection.CreateProtector("Orange.Biometric.FaceTemplate.v1")`؛ `protector.Protect(ToBytes(sample.V))` ⇒ `ProtectedTemplate varbinary(max)`. `SetApplicationName("Orange-Tendering-System")`.',
    [e('Face.EnrollAsync', 'template.ProtectedTemplate = protector.Protect(ToBytes(sample.V));'), e('Face.Class', 'this.protector = dataProtection.CreateProtector(TemplatePurpose);'), e('Entity.FaceTemplate', 'public byte[] ProtectedTemplate { get; set; } = [];')],
    'من يملك مفتاح فك التشفير؟ — Data Protection على السيرفر (مفاتيح في ملف المستخدم على Windows افتراضيًا). من يملك القرص والمفاتيح يستطيع الفك — حد معروف.',
    'قول «Hash» للقوالب أو «نحفظ الصورة مشفرة».');
  Q('Face ID', 'كيف تعمل المطابقة؟ وما هو Threshold؟',
    'نحسب المسافة بين الأرقام؛ الصغيرة = نفس الشخص.',
    'المطابقة كتبناها نحن: لكل عينة حية نحسب المسافة الإقليدية لأقرب قالب. ننجح إذا كانت 60% من العينات على الأقل (وثلاث على الأقل) مسافتها ≤ 0.5، وكان متوسط العينات أيضًا ≤ 0.5. الـ 0.5 هي الـ Threshold من الإعدادات.',
    '`FaceService.Match` ⇒ `ClosestDistance` ⇒ `Distance` (√Σ(aᵢ−bᵢ)²). `FaceMatchThreshold = 0.5` في `BiometricOptions`.',
    [e('Face.Match', 'match.Matched = bestDistances.Count > 0 && matchingSamples >= requiredSamples && averageDistance <= threshold;'), e('Face.Distance', 'return Math.Sqrt(sum);'), e('Model.BiometricOptions', 'public double FaceMatchThreshold { get; set; } = 0.5;')],
    'لماذا المتوسط؟ — يقلل ضجيج الإطارات الفردية.',
    'قول «face-api.js يقرر التطابق».');
  Q('Face ID', 'هل توجد Liveness Detection؟',
    'لا.',
    'لا. هذا قرار موثق في المشروع لأنه أكاديمي: صورة أو فيديو للشخص أمام الكاميرا قد ينجح. لدينا فحوص جودة (وجه واحد، 7 ثوانٍ، عينات من إطارات مختلفة، ليست نسخًا متطابقة) لكنها ليست كشفًا للحياة.',
    'تعليقات `FaceService` و `biometric.js` و `BiometricsController` تقول ذلك صراحة، والصفحة تخبر المستخدم.',
    [e('Face.CheckSamples', 'if (largest == 0)'), e('PendingView.Panel', '<p class="as-fine">Your camera image stays on this device.')],
    'كيف يمكن إضافتها؟ — تحدي حركة (رمش/التفات)، أو نماذج Anti-Spoofing، أو كاميرا عمق؛ غير منفذ.',
    'ادعاء أن الـ 7 ثوانٍ أو CheckSamples = Liveness.');
  Q('Face ID', 'ما الفرق بين Face API الجاهزة ومنطق FaceService الذي كتبناه؟',
    'المكتبة تعطي الأرقام، ونحن نقرر.',
    'face-api.js يكتشف الوجه ويحسب 128 رقمًا في المتصفح. كل ما بعد ذلك كتبناه: متى نأخذ العينة، Challenge، التحقق من العينات، الاختيار، التشفير، المطابقة، وقواعد الحساب.',
    'Library: `detectAllFaces().withFaceLandmarks().withFaceDescriptors()`. Custom: `captureFaceSamples`, `CheckSamples`, `PickSpreadSamples`, `Match`, `EnrollAsync`, `VerifyLoginAsync`.',
    [e('bio.captureFaceSamples', 'var faces = await faceapi.detectAllFaces(canvas, detector).withFaceLandmarks().withFaceDescriptors();'), e('Face.Match', 'public FaceMatch Match(List<FaceDescriptorSample> live, List<float[]> templates)')],
    '', '');

  // ---------------------------------------------------------------- Login
  Q('Login', 'هل نجاح كلمة المرور يعني الدخول مباشرة؟',
    'لا.',
    'بعد كلمة مرور صحيحة نفحص: الحساب نشط ومؤكد، المورد شركته Pending أو Approved، ونوع الحساب المختار يطابق الدور. ثم المورد المعتمد يحصل على جلسة خاصة، والمورد Pending على جلسة لا تفتح إلا PendingApproval.',
    '`SignInWithPasswordAsync`: خطوات 1–6؛ "rejected" / "locked" / "mismatch" / "signedIn".',
    [e('Login.SignInWithPasswordAsync', 'if (!user.IsActive || !user.EmailConfirmed || !supplierAllowed)'), e('Login.SignInWithPasswordAsync', 'if (chosen == "supplier" && !isSupplier)')],
    'وماذا عن القفل؟ — 5 أخطاء ⇒ 15 دقيقة، حتى الكلمة الصحيحة تُرفض.', '');
  Q('Login', 'ما الفرق بين CheckPasswordSignInAsync و SignInAsync؟',
    'الأول يتحقق، والثاني يُنشئ الجلسة.',
    'CheckPasswordSignInAsync يفحص كلمة المرور والقفل ويعد الأخطاء ويعيد نتيجة فقط. SignInAsync هو من يكتب Cookie الدخول. بينهما نضع قواعدنا.',
    'كلاهما SignInManager (Built-in).',
    [e('Login.SignInWithPasswordAsync', 'var result = await signInManager.CheckPasswordSignInAsync(user, Input.Password, true);'), e('Login.SignInWithPasswordAsync', 'await signInManager.SignInAsync(user, Input.RememberMe);')],
    'ما معنى true؟ — lockoutOnFailure.', '');
  Q('Login', 'ما هي Authentication Cookie؟ وأين تنشأ؟',
    'تذكرة الدخول التي يرسلها المتصفح مع كل طلب.',
    'Cookie مشفرة وموقعة تحمل هوية المستخدم وأدواره. تنشأ فقط عند SignInAsync أو SignInWithClaimsAsync: بعد OTP، بعد كلمة المرور، وبعد الوجه. إعداداتها HttpOnly و Secure و SameSite=Lax و 8 ساعات.',
    '`.AspNetCore.Identity.Application`. Program.cs `ConfigureApplicationCookie`. `ValidateCookieAsync` في كل طلب.',
    [e('Sign.SignInAsync', 'await signInManager.SignInWithClaimsAsync(user, false, extraClaims);'), e('Program.Identity', 'options.Cookie.SecurePolicy = CookieSecurePolicy.Always;')],
    'هل JavaScript تقرؤها؟ — لا، HttpOnly.', '');
  Q('Login', 'ما الفرق بين PreAuth Cookie و Cookie تسجيل الدخول؟',
    'الأولى «أحاول إثبات هويتي»، والثانية «أنا داخل».',
    'PreAuth Cookie تُنشأ بعد كتابة البريد في Face ID، وتحمل Token عشوائيًا فقط؛ السيرفر يتذكر لأي حساب لمدة 5 دقائق. لا تعطي أي صلاحية. Cookie الدخول تُنشأ فقط بعد مطابقة الوجه وفحص الأهلية.',
    '`.Orange.SupplierPreAuth` (HttpOnly, Secure, Strict, 300s) ⇒ `ChallengeStore` Purpose supplier-preauth. تُحذف بـ `preAuth.End`.',
    [e('PreAuth.Begin', 'http.Response.Cookies.Append(CookieName, token, CookieSettings(TimeSpan.FromSeconds(options.PreAuthSeconds)));'), e('Ctl.FaceLogin', 'ApplicationUser? user = await preAuth.UserAsync(HttpContext, users);')],
    'لماذا لا نقبل البريد أو UserId في طلب FaceLogin؟ — حتى لا يستطيع المتصفح اختيار الحساب الذي يُقارن به.', '');
  Q('Face Login', 'عندما يبدأ Face Login، كيف يعرف السيرفر الحساب الذي يقارن به الوجه؟',
    'من البريد الذي كُتب، محفوظًا في خطوة الهوية.',
    'OnPostIdentityStartAsync يجد الحساب بالبريد ويتحقق أنه مسموح وله وجه، ثم PreAuth.Begin يربط Token بالحساب في ذاكرة السيرفر. FaceChallenge و FaceLogin يقرآن الحساب من هذه الخطوة فقط.',
    '`preAuth.UserId(HttpContext)` ⇒ `ChallengeStore.Peek`.',
    [e('Login.OnPostIdentityStartAsync', 'preAuth.Begin(HttpContext, user);'), e('PreAuth.UserId', 'ChallengeEntry? entry = challenges.Peek(http.Request.Cookies[CookieName], Purpose);')],
    '', '');
  Q('Face Login', 'لماذا قد يتطابق الوجه ولا يدخل المورد؟',
    'لأن التطابق يثبت الهوية فقط، لا الأهلية.',
    'بعد المطابقة نعيد فحص الأهلية في BiometricSignInService.SignInAsync: نشط، غير مقفل، شركة Approved. إن فشلت نرد 401 ونطلب البدء من جديد. في الكود الحالي المورد Pending يُرفض أبكر عند بداية الخطوة، والفرع الخاص برسالة Pending في FaceLogin دفاعي.',
    '`signIn.SignInAsync` ⇒ `AccountAllowedAsync`. `FaceLogin`: `if (!signedIn)` ⇒ `restart = true`.',
    [e('Sign.SignInAsync', 'if (!IsKnownMethod(method) || !await AccountAllowedAsync(user))'), e('Ctl.FaceLogin', 'message = "Face recognised, but your company is still awaiting administrator approval.";'), e('Login.OnPostIdentityStartAsync', 'if (user != null && user.EmailConfirmed && await biometric.AccountAllowedAsync(user))')],
    'مثال واقعي؟ — أوقف الـ Admin الشركة بين بداية الخطوة والمطابقة.',
    'ادعاء أن المورد Pending يرى رسالة «Face recognised…» في الاستعمال العادي.');
  Q('Security', 'هل هناك Rate Limiting؟',
    'نعم: Throttle في الذاكرة + قفل Identity.',
    'لكل IP ولكل حساب نعد الإخفاقات: 10 في 10 دقائق ⇒ 429. وكل فشل وجه يُحسب أيضًا في قفل Identity: 5 ⇒ 15 دقيقة. وبداية الخطوة محدودة بـ 30 لكل IP في النافذة.',
    '`BiometricThrottle` (IMemoryCache) و `RegisterFailureAsync` ⇒ `AccessFailedAsync`.',
    [e('Throttle.IsBlocked', 'return count >= options.MaxFailuresPerWindow;'), e('Sign.RegisterFailureAsync', 'await users.AccessFailedAsync(user);'), e('Login.OnPostIdentityStartAsync', 'if (throttle.IsBlocked(ipKey) || !throttle.TryUse("identity-start:" + ipKey, 30))')],
    'حدودها؟ — في الذاكرة: تُمسح بإعادة التشغيل ولا تُشارك بين سيرفرات.', '');
})();
