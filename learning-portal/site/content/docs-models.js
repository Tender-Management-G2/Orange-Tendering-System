// Entities, request models, options, Program.cs configuration and DbContext.

OA_DOC('Entity.ApplicationUser', {
  idea: '**حساب الدخول**. يرث من `IdentityUser` (الذي يعطي جاهزًا: `Id`, `Email`, `UserName`, `PasswordHash`, `SecurityStamp`, `EmailConfirmed`, `LockoutEnd`, `AccessFailedCount`, `TwoFactorEnabled`…) ونضيف حقول مشروعنا. جدوله `AspNetUsers`.',
  notes: [
    { m: 'public class ApplicationUser : IdentityUser', t: 'الوراثة تجعل كل أعمدة Identity موجودة دون أن نكتبها.', syn: ['Inheritance', 'class'] },
    { m: 'public int? SupplierId { get; set; }', t: '**المفتاح الأجنبي** إلى `Suppliers.Id`. `int?` لأن الموظفين ليس لهم شركة (NULL).', syn: ['?', 'Foreign Key'] },
    { m: 'public Supplier? Supplier { get; set; }', t: 'Navigation Property: يسمح بكتابة `user.Supplier.Status` مع `Include`.' },
    { m: 'public bool IsActive { get; set; } = true;', t: 'حقلنا: التسجيل يضبطه false حتى تأكيد البريد.' },
    { m: 'public DateTime? EmailOtpSentAt { get; set; }', t: 'وقت إرسال آخر رمز (قاعدة 10 دقائق ودقيقة الانتظار).' },
    { m: 'public int EmailOtpFailedAttempts { get; set; }', t: 'عدد الرموز الخاطئة (حد 5). **الرمز نفسه غير محفوظ** — التعليق فوقها: Identity يولّده ويتحقق منه.' }
  ]
});

OA_DOC('Entity.Supplier', {
  idea: '**الشركة**. جدول `Suppliers`. `Status` هو حالة الاعتماد. `[Index(..., IsUnique = true)]` يمنع تكرار السجل التجاري على مستوى SQL Server.',
  notes: [
    { m: '[Index(nameof(RegistrationNumber), IsUnique = true)]', t: 'Unique Index: حماية ثانية بعد فحص `AnyAsync` في Register (يمنع سباق تسجيلين في اللحظة نفسها).', syn: ['nameof', 'Attributes'] },
    { m: 'public int Id { get; set; }', t: 'Primary Key (اصطلاح EF: خاصية اسمها Id) + Identity Column يولّده SQL Server.', syn: ['Primary Key'] },
    { m: 'public SupplierStatus Status { get; set; } = SupplierStatus.Pending;', t: 'القيمة الافتراضية Pending. تُخزن كنص.', syn: ['enum'] },
    { m: 'public ICollection<Document> Documents { get; set; } = new List<Document>();', t: 'علاقة واحد-إلى-متعدد: شركة لها مستندات كثيرة (`Documents.SupplierId`).' }
  ]
});

OA_DOC('Entity.SupplierStatus', { idea: 'حالات الشركة الأربع الموجودة فعلًا: Pending, Approved, Rejected, Suspended. لا توجد حالة أخرى.', notes: [{ m: 'public enum SupplierStatus { Pending, Approved, Rejected, Suspended }', t: '`enum` = مجموعة قيم مسماة. في SQL تُخزن نصًا ("Approved") بسبب اتفاقية `HaveConversion<string>()`.', syn: ['enum'] }] });

OA_DOC('Entity.FaceTemplate', {
  idea: 'صف واحد = Descriptor واحد (128 رقمًا) **مشفّر**. لا صورة ولا فيديو.',
  notes: [
    { m: '[Index(nameof(UserId))]', t: 'Index لتسريع `WHERE UserId = @id`.' },
    { m: 'public long Id { get; set; }', t: 'Primary Key `bigint`.', syn: ['Primary Key'] },
    { m: 'public string UserId { get; set; } = string.Empty;', t: 'Foreign Key إلى `AspNetUsers.Id` (نص 450).', syn: ['Foreign Key'] },
    { m: 'public byte[] ProtectedTemplate { get; set; } = [];', t: '`varbinary(max)`: ناتج `protector.Protect(ToBytes(V))`. `= []` Collection Expression = مصفوفة فارغة.', syn: ['Arrays (C#)'] },
    { m: 'public DateTime? LastUsedAt { get; set; }', t: 'يحدّث عند كل دخول ناجح بالوجه.' }
  ]
});

OA_DOC('Entity.AuditLog', {
  idea: 'سجل «من فعل ماذا ومتى». التعليق فوق الكلاس: **لا تُحفظ** فيه كلمات مرور ولا Tokens ولا بيانات حيوية.',
  notes: [{ m: 'public string? UserId { get; set; }', t: 'null للأفعال بلا حساب (مثل Face Login بلا خطوة).' }]
});
OA_DOC('Entity.Document', {
  idea: 'جدول واحد لكل الملفات المرفوعة؛ الملف نفسه خارج `wwwroot` و `StoragePath` يشير إليه. مستند المورد: `SupplierId` مضبوط و `DocumentType` مثل "CommercialRegistration".',
  notes: [
    { m: 'public string StoragePath { get; set; } = string.Empty;', t: 'المسار على القرص (App_Data/SupplierDocuments/GUID.pdf).' },
    { m: 'public int? SupplierId { get; set; }', t: 'المالك: الشركة. قيد `CK_Documents_ExactlyOneOwner` يفرض مالكًا واحدًا فقط.' }
  ]
});
OA_DOC('Roles.SystemRoles', { idea: 'أسماء الأدوار كثوابت نصية؛ نفس النص مخزن في `AspNetRoles.Name`.', notes: [{ m: 'public const string Supplier = "Supplier";', t: 'يُستعمل في `AddToRoleAsync` و `[Authorize(Roles = SystemRoles.Supplier)]`.', syn: ['const'] }] });

OA_DOC('Model.BiometricOptions', {
  idea: 'إعدادات الوجه والمفاتيح (قسم `"Biometric"` في appsettings). **القيم المكتوبة هنا هي الافتراضية**؛ ملف appsettings.Development.json في المشروع لا يغيّر إلا `PublicOrigin`.',
  notes: [
    { m: 'public double FaceMatchThreshold { get; set; } = 0.5;', t: 'Threshold المطابقة.' },
    { m: 'public int ChallengeSeconds { get; set; } = 90;', t: 'عمر Token الوجه.' },
    { m: 'public int PreAuthSeconds { get; set; } = 300;', t: 'عمر خطوة الهوية (5 دقائق).' },
    { m: 'public bool SupplierPasswordOnly { get; set; } = true;', t: 'مورد معتمد يدخل الـ Workspace بكلمة المرور.' },
    { m: 'public int MaxFaceTemplatesPerUser { get; set; } = 10;', t: 'حد القوالب.' },
    { m: 'public int MaxFailuresPerWindow { get; set; } = 10;', t: 'حد الـ Throttle.' },
    { m: 'public int FailureWindowMinutes { get; set; } = 10;', t: 'نافذة الـ Throttle.' }
  ]
});
OA_DOC('Model.BiometricResult', {
  idea: 'كائن نتيجة بسيط: نجاح (مع الحساب) أو فشل (مع رسالة). دالتان Static تصنعانه: `Fail(error)` و `Ok(user)` (Factory Methods).',
  notes: [{ m: 'public static BiometricResult Fail(string error)', t: '`static` Factory: `BiometricResult.Fail("…")` بدل كتابة ثلاثة أسطر في كل مكان.', syn: ['static'] }]
});
OA_DOC('Model.EnrollStartRequest', { idea: 'جسم JSON لطلب الـ Challenge في التسجيل: كلمة المرور فقط. التعليق: «لكي لا تستطيع جلسة مسروقة إضافة وجهها».', notes: [{ m: 'public string? Password { get; set; }', t: '`{ "password": "…" }`.' }] });
OA_DOC('Model.FaceDescriptorSample', { idea: 'عينة واحدة: `T` (ملي ثانية منذ بداية الالتقاط) و `V` (128 float).', notes: [{ m: 'public float[] V { get; set; } = [];', t: 'من JavaScript `v: Array.from(face.descriptor)`.' }] });
OA_DOC('Model.FaceSubmission', { idea: 'جسم `FaceEnroll` و `FaceLogin`: Token + Descriptors + Replace + ReturnUrl. **لا يوجد UserId**.', notes: [{ m: 'public List<FaceDescriptorSample> Descriptors { get; set; } = [];', t: 'قائمة العينات.' }, { m: 'public bool Replace { get; set; }', t: 'للتسجيل فقط.' }] });
OA_DOC('Model.FaceMatch', { idea: 'تفاصيل قرار المطابقة (للعرض التجريبي والتشخيص).' });
OA_DOC('Model.FaceChallengeResponse', { idea: 'رد الـ Challenge: `{ token, expiresInSeconds }`.' });

OA_DOC('Program.Identity', {
  idea: 'إعداد Identity والـ Cookie في `Program.cs`. هنا تُحدد قواعد مثل البريد المؤكد، القفل 5/15، الأدوار، وخصائص Cookie الدخول، والتحقق من الجلسة في كل طلب.',
  notes: [
    { m: 'builder.Services.AddDefaultIdentity<ApplicationUser>(options =>', t: 'يسجل `UserManager`, `SignInManager`, Cookie Authentication… لنوع `ApplicationUser`. `options => { … }` Lambda لإعداد الخيارات.', syn: ['Lambda Expressions', 'Dependency Injection'] },
    { m: 'options.SignIn.RequireConfirmedAccount = true;', t: 'Identity يرفض الدخول قبل `EmailConfirmed = true` (`CanSignInAsync`).' },
    { m: 'options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);', t: 'مدة القفل.' },
    { m: 'options.Lockout.MaxFailedAccessAttempts = 5;', t: '5 إخفاقات (كلمة مرور أو وجه أو مفتاح) ⇒ قفل.' },
    { m: '.AddRoles<IdentityRole>()', t: 'تفعيل الأدوار؛ تُكتب في الـ Cookie كـ Claims.' },
    { m: '.AddEntityFrameworkStores<ApplicationDbContext>();', t: 'Identity يخزن في نفس `ApplicationDbContext` (جداول AspNet*) — لذلك يشارك الـ Transaction.' },
    { m: 'builder.Services.Configure<SecurityStampValidatorOptions>(options => options.ValidationInterval = TimeSpan.Zero);', t: 'فحص الـ Security Stamp في **كل** طلب (وليس كل 30 دقيقة كالافتراضي).' },
    { m: 'options.Cookie.HttpOnly = true;', t: 'Cookie الدخول لا تقرؤها JavaScript.' },
    { m: 'options.Cookie.SecurePolicy = CookieSecurePolicy.Always;', t: 'HTTPS فقط.' },
    { m: 'options.Cookie.SameSite = SameSiteMode.Lax;', t: 'Lax: تُرسل في التنقل العادي من روابط خارجية لكن ليس في POST من مواقع أخرى.' },
    { m: 'options.ExpireTimeSpan = TimeSpan.FromHours(8);', t: '8 ساعات مع `SlidingExpiration` (تتجدد مع الاستخدام).' },
    { m: 'options.Events.OnValidatePrincipal = IdentityAccess.ValidateCookieAsync;', t: '[[fn:Access.ValidateCookieAsync]] تعمل في كل طلب.' },
    { m: 'builder.Services.AddTransient<IEmailSender>(services => services.GetRequiredService<SmtpEmailSender>());', t: 'هنا يُربط `IEmailSender` بتنفيذنا `SmtpEmailSender`.', syn: ['Interface', 'Dependency Injection'] }
  ]
});
OA_DOC('Program.Biometrics', { idea: 'سطر واحد يسجل كل خدمات الوجه والمفاتيح: [[fn:DI.AddBiometrics]].' });
OA_DOC('Program.Pipeline', {
  idea: 'ترتيب الـ Middleware مهم: `UseAuthentication` يقرأ الـ Cookie ويملأ `User`، ثم `FirstLoginGate`، ثم `SupplierApprovalGate` (يحتاج `User`)، ثم `UseAuthorization` (يطبق `[Authorize]`).',
  notes: [
    { m: 'app.UseAuthentication();', t: 'من الـ Cookie إلى `HttpContext.User`.' },
    { m: 'app.UseMiddleware<SupplierApprovalGate>();', t: '[[fn:Gate.InvokeAsync]].' },
    { m: 'app.UseAuthorization();', t: 'تطبيق `[Authorize]`.' }
  ]
});
OA_DOC('DI.AddBiometrics', {
  idea: 'Extension Method يسجل الخيارات، الـ Cache، Data Protection باسم تطبيق ثابت، إعدادات Passkeys، والخدمات (Singleton للتي تحفظ في الذاكرة، Scoped للتي تستعمل قاعدة البيانات).',
  notes: [
    { m: 'public static IServiceCollection AddBiometrics(this IServiceCollection services, IConfiguration configuration)', t: '`this` في المعامل الأول = Extension Method: نكتب `builder.Services.AddBiometrics(...)` كأنها دالة أصلية.', syn: ['Extension Methods', 'static'] },
    { m: 'services.Configure<BiometricOptions>(configuration.GetSection("Biometric"));', t: 'ربط قسم الإعدادات بالكلاس ⇒ `IOptions<BiometricOptions>`.', syn: ['IOptions<T>'] },
    { m: 'services.AddDataProtection().SetApplicationName("Orange-Tendering-System");', t: 'اسم ثابت لنطاق المفاتيح: كل نسخ المشروع على الجهاز تقرأ نفس القوالب. تغييره يجعل الوجوه المحفوظة غير مقروءة.' },
    { m: 'services.AddSingleton<ChallengeStore>();', t: 'Singleton: نسخة واحدة للتطبيق كله (الذاكرة مشتركة بين الطلبات).', syn: ['Dependency Injection'] },
    { m: 'services.AddScoped<FaceService>();', t: 'Scoped: نسخة لكل طلب HTTP (لأنها تستعمل DbContext الذي هو Scoped).' }
  ]
});
OA_DOC('Db.Context', { idea: '`ApplicationDbContext` يرث `IdentityDbContext<ApplicationUser>` فيحتوي جداول Identity (AspNetUsers، AspNetRoles، AspNetUserRoles…) بالإضافة إلى جداولنا (`DbSet`).', notes: [{ m: 'public DbSet<Supplier> Suppliers => Set<Supplier>();', t: '`DbSet<T>` = جدول. `=>` خاصية للقراءة فقط (Expression-bodied).', syn: ['Generics', 'Lambda Expressions'] }] });
OA_DOC('Db.DbSetsAuth', { idea: 'جداول الإشعارات والتدقيق وقوالب الوجه.' });
OA_DOC('Db.EnumConvention', { idea: 'اتفاقية: كل Enum يُخزن كنص (حتى 30 حرفًا)، فترى في SQL `Status = "Pending"` وليس رقمًا.', notes: [{ m: 'configurationBuilder.Properties<Enum>().HaveConversion<string>().HaveMaxLength(30);', t: 'Fluent API.', syn: ['enum'] }] });
OA_DOC('Db.SupplierRelations', {
  idea: 'تعريف العلاقة بـ Fluent API: الحساب له شركة واحدة (`HasOne`)، والشركة لها حسابات كثيرة (`WithMany`)، عبر `SupplierId`. ولازم لأن بين الجدولين علاقتين (الشركة، والـ Admin المراجع).',
  notes: [{ m: '.HasOne(u => u.Supplier).WithMany().HasForeignKey(u => u.SupplierId);', t: 'Fluent API بسلسلة استدعاءات (Method Chaining) و Lambdas.', syn: ['Lambda Expressions', 'Method Chaining', 'Foreign Key'] }]
});
OA_DOC('Migration.FaceTemplates', { idea: 'الـ Migration الذي أنشأ جدول `FaceTemplates` فعلًا: `Id bigint identity`, `UserId nvarchar(450)`, `ProtectedTemplate varbinary(max)`, `CreatedAt`, `LastUsedAt`، و Foreign Key إلى `AspNetUsers` مع `Restrict`.' });
