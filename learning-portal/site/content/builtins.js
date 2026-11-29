// Built-in (framework / browser) and third-party calls used by the code we teach.
// Described from the outside: what goes in, what comes out, and the limits. Not their internal implementation.
(function () {
  var B = window.OA_CONTENT.builtins;
  function add(name, org, io, desc, note, kind) { B[name] = { org: org, io: io, desc: desc, note: note || '', kind: kind || 'builtin' }; }

  // ---------------- ASP.NET Core Identity: UserManager<ApplicationUser>
  add('FindByEmailAsync', 'ASP.NET Core Identity · UserManager', 'string email → Task<ApplicationUser?>', 'يبحث عن حساب بالبريد. Identity يطبّع البريد (`NormalizedEmail` بأحرف كبيرة) ثم يقرأ من جدول `AspNetUsers`. يعيد `null` إذا لم يوجد.', 'هذا استعلام قراءة (SELECT) فقط.');
  add('FindByIdAsync', 'ASP.NET Core Identity · UserManager', 'string userId → Task<ApplicationUser?>', 'يقرأ الحساب بالمفتاح الأساسي `Id` من `AspNetUsers`.');
  add('CheckPasswordAsync', 'ASP.NET Core Identity · UserManager', '(user, password) → Task<bool>', 'يقارن كلمة المرور بالـ Hash المحفوظ في `PasswordHash`. **لا** يحسب محاولة فاشلة ولا يفحص القفل (بخلاف `CheckPasswordSignInAsync`).', 'في Register تُستعمل للتأكد أن من يكمل تسجيلًا سابقًا هو صاحبه.');
  add('CreateAsync', 'ASP.NET Core Identity · UserManager', '(user, password) → Task<IdentityResult>', 'يتحقق من قواعد كلمة المرور والبريد الفريد، يولّد `PasswordHash` (Hash مع Salt، لا يحفظ النص الأصلي) و `SecurityStamp`، ثم يضيف الصف إلى `AspNetUsers` ويستدعي SaveChanges على نفس الـ DbContext.', 'لأنه يستخدم نفس `ApplicationDbContext` (Scoped) فإن الـ INSERT يدخل في الـ Transaction المفتوحة.');
  add('AddToRoleAsync', 'ASP.NET Core Identity · UserManager', '(user, roleName) → Task<IdentityResult>', 'يضيف صفًا في `AspNetUserRoles` يربط `UserId` بـ `RoleId` الدور.');
  add('IsInRoleAsync', 'ASP.NET Core Identity · UserManager', '(user, roleName) → Task<bool>', 'يقرأ من قاعدة البيانات هل الحساب يملك هذا الدور (وليس من الـ Cookie).');
  add('GetUsersInRoleAsync', 'ASP.NET Core Identity · UserManager', 'roleName → Task<IList<ApplicationUser>>', 'كل الحسابات التي تملك الدور، مثل كل Admin لإرسال الإشعارات.');
  add('GetRolesAsync', 'ASP.NET Core Identity · UserManager', 'user → Task<IList<string>>', 'أسماء أدوار الحساب.');
  add('GetUserAsync', 'ASP.NET Core Identity · UserManager', 'ClaimsPrincipal User → Task<ApplicationUser?>', 'يأخذ `User` (هوية الطلب الحالي المقروءة من الـ Cookie)، يستخرج منه Claim الـ NameIdentifier (رقم الحساب)، ثم يقرأ الحساب من قاعدة البيانات. يعيد `null` إن لم يكن هناك مستخدم مسجّل أو حُذف الحساب.', '`User` بحرف كبير = خاصية جاهزة في Controller/PageModel. `user` بحرف صغير = متغير محلي نحن عرّفناه.');
  add('GetUserId', 'ASP.NET Core Identity · UserManager', 'ClaimsPrincipal → string?', 'يقرأ رقم الحساب من Claims الـ Cookie فقط، بدون استعلام قاعدة بيانات.');
  add('GenerateUserTokenAsync', 'ASP.NET Core Identity · UserManager', '(user, provider, purpose) → Task<string>', 'يطلب من Token Provider رمزًا. مع `TokenOptions.DefaultEmailProvider` ("Email") يولّد Identity رمز TOTP من 6 أرقام محسوبًا من `SecurityStamp` الحساب ورقم الحساب والغرض (Purpose). **الرمز لا يُحفظ في قاعدة البيانات**.', 'لهذا يكفي تغيير `SecurityStamp` لإبطال الرمز القديم.');
  add('VerifyUserTokenAsync', 'ASP.NET Core Identity · UserManager', '(user, provider, purpose, code) → Task<bool>', 'يعيد حساب الرمز المتوقع بالمعطيات نفسها (SecurityStamp + الغرض + نافذة الوقت) ويقارن. يعيد true أو false فقط، ولا يعدّ المحاولات (نحن نعدها في `EmailOtpFailedAttempts`).', 'نافذة صلاحية TOTP الداخلية لـ Identity مستقلة عن قاعدة الـ 10 دقائق التي كتبناها (Needs verification لمدتها الدقيقة في إصدار .NET المستعمل).');
  add('UpdateAsync', 'ASP.NET Core Identity · UserManager', 'user → Task<IdentityResult>', 'يحفظ تغييرات الحساب (UPDATE AspNetUsers) مع تحديث `ConcurrencyStamp`. ينفّذ SaveChanges داخليًا.');
  add('UpdateSecurityStampAsync', 'ASP.NET Core Identity · UserManager', 'user → Task<IdentityResult>', 'يولّد `SecurityStamp` جديدًا ويحفظه. أي رمز OTP بُني على القيمة القديمة يصبح غير صالح، وأي Cookie قديمة تفشل في فحص الـ Security Stamp.');
  add('GetPasskeysAsync', 'ASP.NET Core Identity (.NET 10) · UserManager', 'user → Task<IList<UserPasskeyInfo>>', 'قائمة مفاتيح المرور (Passkeys / WebAuthn) المسجلة للحساب.');
  add('IsLockedOutAsync', 'ASP.NET Core Identity · UserManager', 'user → Task<bool>', 'true إذا كان `LockoutEnd` في المستقبل.');
  add('AccessFailedAsync', 'ASP.NET Core Identity · UserManager', 'user → Task<IdentityResult>', 'يزيد `AccessFailedCount`؛ عند الوصول إلى `MaxFailedAccessAttempts` (5 في Program.cs) يضبط `LockoutEnd` بعد 15 دقيقة ويصفّر العداد.');
  add('ResetAccessFailedCountAsync', 'ASP.NET Core Identity · UserManager', 'user → Task<IdentityResult>', 'يصفّر عدد المحاولات الفاشلة بعد دخول ناجح.');
  add('GetLockoutEndDateAsync', 'ASP.NET Core Identity · UserManager', 'user → Task<DateTimeOffset?>', 'وقت انتهاء القفل، لعرض الدقائق المتبقية.');

  // ---------------- SignInManager
  add('CheckPasswordSignInAsync', 'ASP.NET Core Identity · SignInManager', '(user, password, lockoutOnFailure) → Task<SignInResult>', 'يفحص قبل كلمة المرور هل يسمح للحساب بالدخول (`CanSignInAsync`، مثل البريد المؤكد لأن `RequireConfirmedAccount = true`) وهل هو مقفل، ثم يقارن كلمة المرور. مع `true` تُحسب الكلمة الخاطئة نحو القفل. **لا ينشئ Cookie**.', 'النتيجة: `Succeeded` أو `IsLockedOut` أو `IsNotAllowed` أو فشل عادي.');
  add('SignInAsync', 'ASP.NET Core Identity · SignInManager', '(user, isPersistent) → Task', 'ينشئ `ClaimsPrincipal` من الحساب (Id، الاسم، الأدوار، SecurityStamp) ويطلب من Cookie Authentication كتابة Cookie الدخول `.AspNetCore.Identity.Application` في الاستجابة. `isPersistent = true` تجعلها تبقى بعد إغلاق المتصفح.', 'هذا هو المكان الذي «يصبح» فيه المستخدم مسجّل الدخول.');
  add('SignInWithClaimsAsync', 'ASP.NET Core Identity · SignInManager', '(user, isPersistent, IEnumerable<Claim>) → Task', 'مثل `SignInAsync` لكن يضيف Claims إضافية داخل الـ Cookie الموقّعة؛ نستعملها لوضع `orange:biometric-auth-method`.');
  add('SignOutAsync', 'ASP.NET Core Identity · SignInManager / HttpContext', '() → Task', 'يحذف Cookie الدخول (يرسل Set-Cookie بتاريخ منتهٍ).');
  add('CanSignInAsync', 'ASP.NET Core Identity · SignInManager', 'user → Task<bool>', 'يطبق خيارات `options.SignIn` (مثل البريد المؤكد). لا يعرف شيئًا عن حالة الشركة؛ هذه قاعدة مشروعنا.');

  // ---------------- EF Core
  add('SaveChangesAsync', 'Entity Framework Core · DbContext', '() → Task<int>', 'يرسل كل التغييرات التي يتتبعها الـ DbContext (Added/Modified/Deleted) إلى SQL Server كأوامر INSERT/UPDATE/DELETE، ويملأ المفاتيح المولّدة (مثل `supplier.Id`). إذا كانت هناك Transaction مفتوحة فالتغييرات تُنفذ داخلها ولا تصبح نهائية قبل Commit.');
  add('BeginTransactionAsync', 'Entity Framework Core · DatabaseFacade', '() → Task<IDbContextTransaction>', 'يفتح Database Transaction على اتصال الـ DbContext. كل الأوامر بعدها على هذا الـ DbContext تصبح جزءًا منها.');
  add('CommitAsync', 'Entity Framework Core · IDbContextTransaction', '() → Task', 'يجعل كل ما كُتب داخل الـ Transaction نهائيًا ومرئيًا للآخرين.');
  add('RollbackAsync', 'Entity Framework Core · IDbContextTransaction', '() → Task', 'يلغي كل ما كُتب داخل الـ Transaction. لا يلغي ما حدث خارج قاعدة البيانات (ملفات، بريد أُرسل).');
  add('AnyAsync', 'Entity Framework Core · LINQ', 'predicate → Task<bool>', 'يترجم إلى `SELECT CASE WHEN EXISTS(...)`؛ يعيد true إذا وُجد صف واحد على الأقل.');
  add('CountAsync', 'Entity Framework Core · LINQ', 'predicate → Task<int>', 'يترجم إلى `SELECT COUNT(*)`.');
  add('SingleAsync', 'Entity Framework Core · LINQ', 'predicate → Task<T>', 'يعيد الصف الوحيد المطابق؛ يرمي Exception إن لم يوجد أو وُجد أكثر من واحد.');
  add('SingleOrDefaultAsync', 'Entity Framework Core · LINQ', '→ Task<T?>', 'مثل `SingleAsync` لكن يعيد `null`/default إن لم يوجد صف.');
  add('ToListAsync', 'Entity Framework Core · LINQ', '→ Task<List<T>>', 'ينفذ الاستعلام ويعيد كل الصفوف في قائمة (ومتتبعة للتعديل إلا مع AsNoTracking).');
  add('ExecuteDeleteAsync', 'Entity Framework Core 7+ · LINQ', '→ Task<int>', 'ينفذ `DELETE` مباشرة في SQL Server بدون تحميل الصفوف ولا انتظار SaveChanges. داخل Transaction مفتوحة يبقى قابلًا للإلغاء.');
  add('ExecuteSqlInterpolatedAsync', 'Entity Framework Core · DatabaseFacade', 'FormattableString → Task<int>', 'ينفذ SQL مكتوبًا بيدنا؛ كل `{قيمة}` داخل `$"..."` تتحول إلى SQL Parameter، لذلك هو آمن من SQL Injection.');
  add('AsNoTracking', 'Entity Framework Core · LINQ', '→ IQueryable<T>', 'قراءة فقط: لا يتتبع الكيانات المعادة، أسرع ولا يمكن حفظ تعديلاتها بـ SaveChanges.');
  add('Where', 'LINQ (System.Linq / EF Core)', 'predicate → IQueryable<T>', 'فلترة. على `DbSet` تتحول إلى `WHERE` في SQL ولا تُنفذ حتى يأتي ToListAsync/AnyAsync…');
  add('Select', 'LINQ (System.Linq / EF Core)', 'projection → IQueryable<TResult>', 'اختيار أعمدة معيّنة فقط، مثل `s => (SupplierStatus?)s.Status`.');
  add('Include', 'Entity Framework Core · LINQ', 'navigation → IQueryable<T>', 'يحمّل الكيان المرتبط (JOIN) مثل `u => u.Supplier`.');
  add('Add', 'EF Core DbSet / List<T>', 'entity → void', 'على `DbSet` (مثل `db.Suppliers.Add`) يضع الكيان في حالة Added داخل الذاكرة فقط؛ **لا يرسل SQL** حتى `SaveChangesAsync`. على `List<T>` يضيف عنصرًا للقائمة.');
  add('AddRange', '.NET · List<T>', 'IEnumerable<T> → void', 'يضيف عدة عناصر إلى القائمة.');
  add('Set', 'Microsoft.Extensions.Caching.Memory · IMemoryCache', '(key, value, lifetime) → value', 'يخزن قيمة في ذاكرة السيرفر مع مدة انتهاء. تُفقد عند إعادة تشغيل التطبيق.');
  add('TryGetValue', 'IMemoryCache / Dictionary', '(key, out value) → bool', 'يقرأ القيمة إن وُجدت ويضعها في متغير `out`.');
  add('cache.Remove', 'Microsoft.Extensions.Caching.Memory · IMemoryCache', 'key → void', 'يحذف المفتاح من ذاكرة السيرفر.');

  // ---------------- ASP.NET Core MVC / Razor Pages results and helpers
  add('Page', 'ASP.NET Core Razor Pages · PageModel', '() → PageResult', 'يعيد عرض الصفحة نفسها (cshtml) مع `ModelState` وأخطائه. لا يحدث Redirect.');
  add('RedirectToPage', 'ASP.NET Core Razor Pages · PageModel', '(pageName, routeValues) → RedirectToPageResult', 'استجابة 302 إلى صفحة أخرى، مثل `./VerifyEmail?email=...`. المتصفح يرسل GET جديدًا.');
  add('LocalRedirect', 'ASP.NET Core MVC', 'localUrl → LocalRedirectResult', 'Redirect يرفض أي عنوان خارجي (يرمي Exception إن لم يكن محليًا).');
  add('Forbid', 'ASP.NET Core MVC', '() → ForbidResult', 'يرفض الطلب (403، أو صفحة Access Denied في Identity).');
  add('Challenge', 'ASP.NET Core MVC', '() → ChallengeResult', 'يطلب المصادقة: يحوّل المستخدم إلى صفحة Login.', 'لا علاقة له بـ Challenge الوجه في مشروعنا (Token لمرة واحدة).');
  add('Unauthorized', 'ASP.NET Core MVC · ControllerBase', 'object → UnauthorizedObjectResult', 'استجابة 401 مع جسم JSON (مثل `{ error: ... }`).');
  add('BadRequest', 'ASP.NET Core MVC · ControllerBase', 'object → BadRequestObjectResult', 'استجابة 400 مع جسم JSON.');
  add('Json', 'ASP.NET Core MVC · Controller', 'object → JsonResult', 'استجابة 200 بجسم JSON. أسماء الخصائص تتحول إلى camelCase (Token → token).');
  add('JsonResult', 'ASP.NET Core MVC', 'new JsonResult(object) { StatusCode }', 'نتيجة JSON نختار رمز حالتها بأنفسنا (401، 409، 423، 429).');
  add('StatusCode', 'ASP.NET Core MVC · ControllerBase', '(int, object) → ObjectResult', 'استجابة بأي رمز حالة، مثل 429 Too Many Requests.');
  add('Content', 'ASP.NET Core MVC · ControllerBase', '(string, contentType) → ContentResult', 'يعيد نصًا كما هو (هنا JSON جاهز من Identity).');
  add('View', 'ASP.NET Core MVC · Controller', 'model → ViewResult', 'يعرض View الـ Action.');
  add('IsLocalUrl', 'ASP.NET Core MVC · IUrlHelper', 'string? url → bool', 'true فقط لعنوان داخل الموقع مثل `/Supplier` (وليس `//evil.com` أو `https://evil.com`). أساس الحماية من Open Redirect.');
  add('AddModelError', 'ASP.NET Core MVC · ModelStateDictionary', '(key, message) → void', 'يضيف خطأ تحقق؛ المفتاح `string.Empty` يعني خطأ عامًا يظهر في Validation Summary. بعده يصبح `ModelState.IsValid = false`.');
  add('Clear', 'ModelStateDictionary', '() → void', 'يمسح كل أخطاء التحقق، مثل عند Resend حيث لا يُرسل حقل الرمز.');
  add('Url.Page', 'ASP.NET Core MVC · IUrlHelper', 'pageName → string', 'يبني رابط صفحة Razor (مثل `/Identity/Account/PendingApproval`).');
  add('FindFirstValue', 'System.Security.Claims · ClaimsPrincipal', 'claimType → string?', 'قيمة أول Claim بهذا النوع من هوية الطلب (من الـ Cookie)، مثل طريقة الدخول.');
  add('IsInRole', 'System.Security.Claims · ClaimsPrincipal', 'role → bool', 'يقرأ الدور من Claims الـ Cookie (بدون قاعدة بيانات).');
  add('Append', 'ASP.NET Core · IResponseCookies', '(name, value, CookieOptions) → void', 'يضيف ترويسة `Set-Cookie` إلى الاستجابة.');
  add('Cookies.Delete', 'ASP.NET Core · IResponseCookies', '(name, CookieOptions) → void', 'يرسل `Set-Cookie` بتاريخ منتهٍ ليحذف المتصفح الـ Cookie.');
  add('File.Delete', '.NET · System.IO.File', 'path → void', 'يحذف ملفًا من القرص. لا يرمي خطأً إن لم يكن الملف موجودًا.');
  add('SendEmailAsync', 'Microsoft.AspNetCore.Identity.UI.Services · IEmailSender', '(email, subject, html) → Task', 'واجهة (Interface) من Identity UI. في مشروعنا التنفيذ الفعلي هو `SmtpEmailSender` (MailKit) المسجّل في Program.cs.');
  add('SignOutAsync', 'ASP.NET Core Authentication', 'scheme → Task', 'يحذف Cookie هذا الـ Scheme.');
  add('LogInformation', 'Microsoft.Extensions.Logging · ILogger', '(template, args) → void', 'يكتب في سجل التطبيق (لا في قاعدة البيانات). القيم بين `{}` تُسجَّل كحقول منظمة.');
  add('LogWarning', 'Microsoft.Extensions.Logging · ILogger', '(template, args) → void', 'تحذير في سجل التطبيق.');
  add('LogError', 'Microsoft.Extensions.Logging · ILogger', '(exception, template) → void', 'خطأ مع تفاصيل الاستثناء في سجل التطبيق.');
  add('Protect', 'ASP.NET Core Data Protection · IDataProtector', 'byte[] → byte[]', 'يشفّر ويضيف رمز تحقق من السلامة (Authenticated Encryption). الناتج أطول من المدخل ويتضمن معرّف المفتاح. قابل للفك فقط بنفس الـ Purpose والمفاتيح.', 'تشفير قابل للعكس — ليس Hash.');
  add('Unprotect', 'ASP.NET Core Data Protection · IDataProtector', 'byte[] → byte[]', 'يفك التشفير؛ يرمي `CryptographicException` إذا لم يُعثر على المفتاح أو تغيّر الـ Purpose أو عُبث بالبيانات.');
  add('CreateProtector', 'ASP.NET Core Data Protection · IDataProtectionProvider', 'purpose → IDataProtector', 'ينشئ Protector خاصًا بغرض (Purpose) معيّن؛ ما يشفّره Protector لا يفكه Protector بغرض آخر.');
  add('GetBytes', '.NET · RandomNumberGenerator', 'int count → byte[]', 'بايتات عشوائية آمنة تشفيريًا (CSPRNG) لصنع Tokens لا يمكن تخمينها.');
  add('HashData', '.NET · SHA256', 'byte[] → byte[32]', 'بصمة SHA-256؛ هنا لتجنب حفظ البريد كنص في ذاكرة الـ Throttle.');
  add('WriteSingleLittleEndian', '.NET · BinaryPrimitives', '(Span<byte>, float) → void', 'يكتب رقم float في 4 بايت بترتيب Little-Endian.');
  add('ReadSingleLittleEndian', '.NET · BinaryPrimitives', 'ReadOnlySpan<byte> → float', 'يقرأ 4 بايت ويعيدها float.');
  add('Sqrt', '.NET · Math', 'double → double', 'الجذر التربيعي.');
  add('Ceiling', '.NET · Math', 'double → double', 'تقريب للأعلى: 6.6 → 7.');
  add('IsFinite', '.NET · float/double', 'value → bool', 'false لـ NaN أو ∞.');

  // ---------------- Browser APIs
  add('fetch', 'Browser API (Fetch)', '(url, { method, headers, body, credentials }) → Promise<Response>', 'يرسل طلب HTTP من JavaScript ويعيد Promise. لا يرمي خطأً عند 401/500؛ يجب فحص `response.ok` أو `response.status`.', '`credentials: \'same-origin\'` = أرسل Cookies الموقع نفسه.');
  add('json', 'Browser API · Response', '() → Promise<any>', 'يقرأ جسم الاستجابة ويحوّله من نص JSON إلى Object. يرمي خطأً إن لم يكن JSON صالحًا.');
  add('stringify', 'JavaScript · JSON', 'value → string', 'يحوّل Object إلى نص JSON لإرساله في body.');
  add('getUserMedia', 'Browser API · MediaDevices', '{ video, audio } → Promise<MediaStream>', 'يطلب إذن الكاميرا. يعمل فقط في Secure Context (https أو localhost). يرفض بـ `NotAllowedError` إذا رفض المستخدم.');
  add('play', 'Browser API · HTMLVideoElement', '() → Promise<void>', 'يبدأ تشغيل الفيديو (بث الكاميرا) في عنصر `<video>`.');
  add('getTracks', 'Browser API · MediaStream', '() → MediaStreamTrack[]', 'مسارات البث (هنا مسار الفيديو). استدعاء `stop()` على كل منها يطفئ ضوء الكاميرا.');
  add('stop', 'Browser API · MediaStreamTrack', '() → void', 'يوقف مسار الكاميرا نهائيًا.');
  add('drawImage', 'Browser API · CanvasRenderingContext2D', '(video, x, y, w, h) → void', 'ينسخ الإطار الحالي من الفيديو إلى الـ Canvas.');
  add('getContext', 'Browser API · HTMLCanvasElement', "('2d', options) → CanvasRenderingContext2D", 'أداة الرسم ثنائي الأبعاد على الـ Canvas.');
  add('createElement', 'Browser API · DOM', 'tagName → HTMLElement', 'ينشئ عنصرًا جديدًا (هنا canvas أو script) في الذاكرة.');
  add('querySelector', 'Browser API · DOM', 'cssSelector → Element | null', 'أول عنصر يطابق المحدد، أو null.');
  add('querySelectorAll', 'Browser API · DOM', 'cssSelector → NodeList', 'كل العناصر المطابقة.');
  add('getElementById', 'Browser API · DOM', 'id → HTMLElement | null', 'العنصر الذي يحمل هذا الـ id، أو null إن لم يوجد في الصفحة.');
  add('getAttribute', 'Browser API · DOM', 'name → string | null', 'قيمة Attribute مثل `data-enrolled-url`.');
  add('hasAttribute', 'Browser API · DOM', 'name → boolean', 'هل يحمل العنصر هذا الـ Attribute.');
  add('addEventListener', 'Browser API · DOM', '(eventName, callback) → void', 'يربط دالة تُنفذ عند حدث (click، submit…). الدالة تُمرَّر كـ Callback ولا تُنفذ الآن.');
  add('dispatchEvent', 'Browser API · DOM', 'Event → boolean', 'يطلق حدثًا مخصصًا؛ يعيد false إذا استدعى مستمعٌ `preventDefault()`.');
  add('setTimeout', 'Browser API', '(callback, ms) → id', 'ينفذ الدالة مرة واحدة بعد مدة. لا يوقف بقية الكود.');
  add('clearTimeout', 'Browser API', 'id → void', 'يلغي مؤقتًا لم يُنفذ بعد.');
  add('requestAnimationFrame', 'Browser API', 'callback → id', 'ينفذ الدالة قبل رسم الإطار التالي للشاشة (عادة ~60 مرة في الثانية).');
  add('matchMedia', 'Browser API', 'mediaQuery → MediaQueryList', 'يفحص تفضيلات الجهاز مثل `(prefers-reduced-motion: reduce)`.');
  add('now', 'Browser API · performance', '() → number', 'الوقت بالميلي ثانية بدقة عالية منذ فتح الصفحة؛ مناسب لقياس المدد.');
  add('preventDefault', 'Browser API · Event', '() → void', 'يمنع السلوك الافتراضي للمتصفح (هنا الإرسال العادي للنموذج).');
  add('from', 'JavaScript · Array', 'iterable → Array', '`Array.from(face.descriptor)` يحوّل `Float32Array` إلى مصفوفة عادية حتى يحوّلها JSON.stringify إلى `[0.1, -0.03, …]`.');
  add('push', 'JavaScript · Array', 'item → number', 'يضيف عنصرًا في نهاية المصفوفة.');
  add('round', 'JavaScript · Math', 'number → integer', 'تقريب لأقرب عدد صحيح.');
  add('max', 'JavaScript · Math', '(a, b) → number', 'الأكبر.');
  add('min', 'JavaScript · Math', '(a, b) → number', 'الأصغر.');
  add('ceil', 'JavaScript · Math', 'number → integer', 'تقريب للأعلى.');
  add('appendChild', 'Browser API · DOM', 'node → node', 'يضيف عنصرًا داخل عنصر آخر؛ إضافة `<script>` إلى `<head>` تجعل المتصفح يحمّله.');
  add('reload', 'Browser API · Location', '() → void', 'يعيد تحميل الصفحة.');
  add('Error', 'JavaScript', 'message → Error', 'ينشئ كائن خطأ؛ مع `throw` يقفز التنفيذ إلى أقرب `catch`.');
  add('Boolean', 'JavaScript', 'value → boolean', 'يحوّل أي قيمة إلى true/false.');
  add('remove', 'Browser API · DOMTokenList / Element', '…', 'إزالة Class من classList أو إزالة عنصر من الصفحة.');
  add('add', 'Browser API · DOMTokenList', 'className → void', 'إضافة Class.');
  add('FormData', 'Browser API', 'form → FormData', 'يجمع حقول النموذج وملفاته كما يرسلها المتصفح في Post عادي (multipart).');

  // ---------------- face-api.js (third-party)
  function lib(name, io, desc, note) { add(name, 'face-api.js (Third-party Library, wwwroot/lib/face-api)', io, desc, note, 'library'); }
  lib('detectAllFaces', '(canvas, TinyFaceDetectorOptions) → task', 'يبحث عن كل الوجوه في الصورة ويعيد مربع كل وجه ودرجة الثقة. نسلسل عليه `.withFaceLandmarks().withFaceDescriptors()`.', 'نحن نطلب «كل الوجوه» عمدًا حتى نعرف إن كان هناك أكثر من شخص.');
  lib('withFaceLandmarks', '→ task', 'يحدد 68 نقطة مميزة (العينان، الأنف، الفم، الفك) لكل وجه مكتشف، وتُستعمل لمحاذاة الوجه.');
  lib('withFaceDescriptors', '→ Promise<Array<{ detection, landmarks, descriptor }>>', 'يحسب لكل وجه `descriptor`: مصفوفة `Float32Array` من 128 رقمًا تمثل ملامح الوجه (Face Embedding). وجهان لشخص واحد يعطيان أرقامًا متقاربة (مسافة صغيرة).');
  lib('loadFromUri', 'folderUrl → Promise', 'يحمّل أوزان نموذج الشبكة العصبية من الخادم (`/lib/face-api/model`).');
  lib('TinyFaceDetectorOptions', '{ inputSize, scoreThreshold } → options', 'إعدادات كاشف الوجه الخفيف: `inputSize` أكبر = دقة أعلى وبطء أكثر؛ `scoreThreshold` أقل = يقبل وجوهًا أقل وضوحًا.');
  lib('detectSingleFace', '(input, options) → task', 'يكتشف وجهًا واحدًا (استعملناه فقط في التسخين على صورة فارغة).');
  lib('detectFaceLandmarks', 'input → Promise', 'النقاط المميزة مباشرة (للتسخين).');
  lib('computeFaceDescriptor', 'input → Promise<Float32Array>', 'الـ Descriptor مباشرة (للتسخين).');
  lib('setBackend', "'cpu' | 'webgl' → Promise<boolean>", 'من TensorFlow.js المضمّن في face-api: يغيّر مكان الحساب من كرت الشاشة (WebGL) إلى المعالج.');
  lib('getBackend', '() → string', 'اسم الـ Backend الحالي.');
  lib('ready', '() → Promise', 'ينتظر حتى يجهز الـ Backend.');
})();
