// Registration: RegisterModel, document storage, email sender, the page script.
// Every "m" is text copied from the real line; tools/verify.mjs checks that it still exists.

OA_DOC('Register.Class', {
  idea: 'هذا رأس الصفحة `RegisterModel`: الحقول الخاصة `private readonly` التي يملؤها الـ Constructor عبر Dependency Injection، والخصائص `[BindProperty]` التي يملؤها Model Binding من النموذج. لا يوجد هنا منطق تسجيل؛ المنطق في `OnPostAsync()`.',
  notes: [
    { m: 'public class RegisterModel : PageModel', t: '`RegisterModel` يرث (`:`) من `PageModel`، وهو الكلاس الأساسي لصفحات Razor في ASP.NET Core. منه نحصل جاهزًا على `ModelState` و `Page()` و `RedirectToPage()` و `User` و `TempData`.', syn: ['class', 'Inheritance'] },
    { m: 'private readonly ApplicationDbContext db;', t: '`private` = لا يراه أحد خارج الكلاس. `readonly` = تُعطى قيمته مرة واحدة في الـ Constructor ولا تتغير. `db` هو اتصالنا بقاعدة البيانات عبر EF Core.', syn: ['private', 'readonly'] },
    { m: 'private readonly UserManager<ApplicationUser> users;', t: '`UserManager<ApplicationUser>` خدمة جاهزة من Identity لإدارة الحسابات (إنشاء، كلمة مرور، أدوار، رموز). `<ApplicationUser>` هو Generic: نخبر الخدمة أي نوع مستخدم نستعمل. اسم المتغير عندنا `users`.', syn: ['Generics', 'UserManager'] },
    { m: 'private readonly IEmailSender emailSender;', t: '`IEmailSender` واجهة (Interface). الكلاس لا يعرف كيف يُرسل البريد؛ Program.cs يسجّل `SmtpEmailSender` كتنفيذ لها، فيحقنه ASP.NET Core هنا.', syn: ['Interface', 'Dependency Injection'] },
    { m: 'public RegisterModel(', t: 'الـ Constructor. لا أحد في مشروعنا يكتب `new RegisterModel(...)`: عند كل طلب للصفحة ينشئ ASP.NET Core الكائن ويمرر الخدمات المسجلة في `Program.cs` تلقائيًا. هذا هو **Dependency Injection**.', syn: ['Constructor', 'Dependency Injection'] },
    { m: 'this.db = db;', t: '`this.db` = الحقل الخاص بالكلاس، و `db` وحدها = المعامل القادم إلى الـ Constructor. نفس الاسم، لذلك نكتب `this.` لنميّز.', syn: ['this'] },
    { m: '[BindProperty]', t: '`[BindProperty]` Attribute يقول لـ ASP.NET Core: عند POST املأ هذه الخاصية من حقول النموذج. الحقل `<input name="Input.Email">` يذهب إلى `Input.Email`.', syn: ['[BindProperty]', 'Model Binding'] },
    { m: 'public InputModel Input { get; set; } = new InputModel();', t: 'Auto-Property مع قيمة ابتدائية: `= new InputModel()` يضمن أن `Input` ليس `null` حتى في GET.', syn: ['Property', 'Object Initializer'] },
    { m: 'public IFormFile? CommercialRegistrationCertificate { get; set; }', t: '`IFormFile` يمثل ملفًا مرفوعًا في طلب multipart. `?` تعني أنه قد يكون `null` إذا لم يختر المستخدم ملفًا، ولهذا يفحصه الكود يدويًا لاحقًا.', syn: ['IFormFile', '?'] },
    { m: 'public List<IFormFile> LegalDocuments { get; set; } = new List<IFormFile>();', t: 'حقل يقبل عدة ملفات (`multiple` في HTML) فيصبح `List`. قائمة فارغة وليست null.', syn: ['List<T>'] }
  ],
  viva: {
    short: 'هذا الكلاس هو صفحة التسجيل. يستقبل خدماته عبر Dependency Injection، و `[BindProperty]` تربط حقول النموذج والملفات بالخصائص تلقائيًا.',
    follow: [{ q: 'من ينشئ `RegisterModel`؟', a: 'ASP.NET Core، عند كل طلب، باستخدام حاوية الخدمات (DI). الخدمات مسجلة في `Program.cs` مثل `AddDbContext` و `AddDefaultIdentity` و `AddTransient<IEmailSender>`.' }]
  }
});

OA_DOC('Register.InputModel', {
  idea: 'كلاس داخلي (Nested Class) يجمع حقول النموذج النصية. الـ Attributes فوق كل خاصية هي قواعد تحقق (Data Annotations) تُطبَّق **قبل** تنفيذ `OnPostAsync` أثناء Model Binding، ونتيجتها تظهر في `ModelState.IsValid`.',
  notes: [
    { m: '[Required, StringLength(150)]', t: '`[Required]` = لا يقبل فارغًا. `[StringLength(150)]` = الحد الأعلى 150 حرفًا. أكثر من Attribute يُكتب بفاصلة داخل القوسين.', syn: ['[Required]', '[StringLength]'] },
    { m: '[Required, EmailAddress, StringLength(256)]', t: '`[EmailAddress]` يتحقق من شكل البريد فقط (وجود @ ونطاق)، ولا يتحقق أن البريد موجود فعلًا — هذا دور OTP.', syn: ['[EmailAddress]'] },
    { m: '[Required, StringLength(100, MinimumLength = 8), DataType(DataType.Password)]', t: 'كلمة المرور من 8 إلى 100 حرف. `DataType.Password` تلميح للواجهة فقط (حقل مخفي النص). قواعد التعقيد الحقيقية (رقم، حرف كبير، رمز…) يطبقها Identity داخل `CreateAsync` بإعداداته الافتراضية لأن Program.cs لا يغيّر `Password` options.', syn: ['[StringLength]', 'Named Arguments'] },
    { m: '[Required, Compare(nameof(Password)), DataType(DataType.Password)]', t: '`[Compare(nameof(Password))]` يشترط أن تساوي قيمة `ConfirmPassword` قيمة `Password`. `nameof(Password)` يعطي النص "Password" لكن يتحقق منه المترجم، فإذا غيّرنا اسم الخاصية لا ينكسر الكود بصمت.', syn: ['nameof', '[Compare]'] },
    { m: 'public string? TaxNumber { get; set; }', t: 'الرقم الضريبي اختياري: `string?` وبدون `[Required]`. لكن `OnPostAsync` يضيف قاعدة: إذا كُتب رقم ضريبي يجب رفع شهادة ضريبية.', syn: ['?'] },
    { m: 'RegularExpression(@"^[0-9]{10}$"', t: '`[RegularExpression]` يشترط نمطًا: `^` بداية، `[0-9]{10}` عشرة أرقام بالضبط، `$` نهاية. `@"..."` نص Verbatim لا يحتاج تهريب `\\`.', syn: ['[RegularExpression]', '@"verbatim"'] }
  ],
  viva: { short: 'هذه قواعد التحقق الأساسية على الحقول. تعمل تلقائيًا قبل الـ Handler، ونقرأ نتيجتها بـ `ModelState.IsValid`. القواعد التي لا يستطيعها Attribute (فئة صحيحة، ملفات، تكرار) نكتبها يدويًا في `OnPostAsync`.' }
});

OA_DOC('Register.OnPostAsync', {
  idea: 'هذه أهم دالة في التسجيل: يستدعيها ASP.NET Core عندما يصل `POST /Identity/Account/Register`. تتحقق من البيانات والملفات، تمنع التكرار، ثم تنشئ **في Transaction واحدة**: سجل الشركة `Supplier`، حساب الدخول `ApplicationUser`، الدور، صفوف المستندات، سجل Audit؛ ثم تولّد رمز OTP وترسله بالبريد، ولا تثبّت (Commit) شيئًا إلا بعد نجاح الإرسال.',
  without: 'لو لم تكن الـ Transaction موجودة، فقد يُنشأ سجل شركة بلا حساب، أو حساب بلا دور، أو تفشل رسالة البريد فيبقى حساب لا يستطيع صاحبه تأكيده ويمنعه من التسجيل مجددًا (لأن البريد صار «مكررًا»).',
  callers: 'لا يوجد في مشروعنا سطر C# يستدعيها: اسمها `OnPost` + `Async` هو اصطلاح Razor Pages، فيربطها ASP.NET Core تلقائيًا بطلب POST على الصفحة. الطلب يأتي من `fetch` في `onRegistrationSubmit()`.',
  stages: [
    { title: 'استكمال تسجيل سابق', from: 'if (!string.IsNullOrWhiteSpace(Input.Email) && !string.IsNullOrWhiteSpace(Input.Password))', to: 'return RedirectToPage("./VerifyEmail", new { email = Input.Email.Trim() });' },
    { title: 'فحوص إضافية + ModelState', from: 'if (!SupplierCategories.All.Contains(Input.Category))', to: 'return Page();', toN: 1 },
    { title: 'منع التكرار', from: 'string email = Input.Email.Trim();', to: 'return Page();', toN: 2 },
    { title: 'Transaction: Supplier + User + Role', from: 'List<string> savedPaths = new List<string>();', to: 'throw new InvalidOperationException("Could not assign Supplier role.");' },
    { title: 'المستندات + Audit', from: 'await SaveDocumentAsync(CommercialRegistrationCertificate!', to: 'await db.SaveChangesAsync();   // INSERT Documents + AuditLogs' },
    { title: 'OTP + البريد + Commit', from: 'string code = await users.GenerateUserTokenAsync', to: 'return RedirectToPage("./VerifyEmail", new { email = email });' },
    { title: 'catch: Rollback', from: 'catch (Exception exception)', to: 'return Page();', toN: 4 },
    { title: 'finally: حذف الملفات', from: 'finally', to: 'System.IO.File.Delete(path);' }
  ],
  notes: [
    { m: 'public async Task<IActionResult> OnPostAsync()', t: '`public` لأن ASP.NET Core يجب أن يستطيع استدعاءها. `async` لأنها تنتظر عمليات بطيئة (قاعدة بيانات، قرص، SMTP) دون حجز Thread. `Task<IActionResult>` = «وعد» بأن الدالة ستعيد لاحقًا نتيجة HTTP: إما `Page()` (عرض الصفحة بالأخطاء) أو `RedirectToPage(...)` (302). لا نستخدم `void` لأن ASP.NET Core يحتاج أن ينتظر انتهاء الدالة ويعرف ماذا يرسل للمتصفح.', syn: ['public', 'async', 'Task<T>', 'IActionResult'] },
    { m: 'if (!string.IsNullOrWhiteSpace(Input.Email) && !string.IsNullOrWhiteSpace(Input.Password))', t: '**الخطوة 1: هل هذا شخص سجّل سابقًا ولم يؤكد بريده؟** `!` تعني «ليس». `&&` تعني «و»، وهي Short-circuit: إذا كان البريد فارغًا لا يُفحص الشرط الثاني أصلًا. لاحظ أن هذا الفحص يحدث **قبل** `ModelState.IsValid`، لذلك يعمل حتى لو كانت حقول الشركة فارغة.', syn: ['!', '&&', 'Short-circuit'] },
    { m: 'ApplicationUser? pending = await users.FindByEmailAsync(Input.Email.Trim());', t: '`ApplicationUser?` = متغير قد يكون `null`. `await` يوقف هذه الدالة مؤقتًا حتى يعود الاستعلام من SQL Server، ثم يكمل. `FindByEmailAsync` من Identity (Built-in). `.Trim()` يحذف المسافات حول البريد.', syn: ['?', 'await', 'Trim'] },
    { m: 'if (pending != null && pending.SupplierId != null && !pending.EmailConfirmed &&', t: 'أربعة شروط يجب أن تتحقق كلها: يوجد حساب، وهو حساب مورد (له `SupplierId`)، ولم يؤكد بريده، **وكلمة المرور صحيحة** (`CheckPasswordAsync` في السطر التالي). الترتيب مهم: لو كان `pending == null` يتوقف التقييم فورًا فلا يحدث `NullReferenceException` عند `pending.SupplierId`.', syn: ['!=', '&&', 'Short-circuit', 'null'] },
    { m: 'return RedirectToPage("./VerifyEmail", new { email = Input.Email.Trim() });', t: 'يرجع 302 إلى صفحة التحقق: `/Identity/Account/VerifyEmail?email=...`. `new { email = ... }` كائن مجهول الاسم (Anonymous Object) يتحول إلى Query String. لا يُرسل رمز جديد هنا؛ المستخدم يضغط «Send a new code» إن احتاج. المستندات محفوظة سابقًا فلا تُرفع مجددًا.', syn: ['return', 'Anonymous Object', 'RedirectToPage'] },
    { m: 'if (!SupplierCategories.All.Contains(Input.Category))', t: '**الخطوة 2: فحوص لا يستطيعها Attribute.** الفئة يجب أن تكون من القائمة الثابتة `SupplierCategories.All` (لا نثق بقيمة القائمة المنسدلة القادمة من المتصفح لأنها قابلة للتعديل).', syn: ['!'] },
    { m: 'ModelState.AddModelError("Input.Category"', t: '`AddModelError(key, message)` يسجل خطأً مربوطًا بالحقل `Input.Category` فيظهر تحته في الصفحة. بعد أي خطأ يصبح `ModelState.IsValid` = false.', syn: ['ModelState'] },
    { m: 'if (CommercialRegistrationCertificate == null)', t: 'شهادة السجل التجاري إلزامية. لم نضع `[Required]` على `IFormFile?` بل فحصناها يدويًا برسالة واضحة.', syn: ['==', 'null'] },
    { m: 'if (!string.IsNullOrWhiteSpace(Input.TaxNumber) && TaxCertificate == null)', t: 'قاعدة شرطية: الشهادة الضريبية مطلوبة **فقط** إذا كُتب رقم ضريبي.', syn: ['&&'] },
    { m: 'List<IFormFile> allFiles = AllUploadedFiles();', t: 'يجمع الحقول الثلاثة في قائمة واحدة لفحص العدد (حتى 7) ونوع كل ملف. [[fn:Register.AllUploadedFiles]] دالة مساعدة خاصة بنا.', syn: ['List<T>'] },
    { m: 'if (!SupplierDocumentStorage.IsAllowed(file))', t: 'لكل ملف: [[fn:Storage.IsAllowed]] تفحص الامتداد، و**التوقيع الحقيقي للملف** (أول بايتات مثل `%PDF-`)، والحجم ≤ 10MB. أي لا يكفي إعادة تسمية `virus.exe` إلى `.pdf`.', syn: ['foreach', 'static method'] },
    { m: 'if (!ModelState.IsValid)', t: '`ModelState.IsValid` يجمع نتيجتين: أخطاء الـ Attributes (من Model Binding قبل الدالة) + الأخطاء التي أضفناها للتو. إذا وُجد خطأ: `return Page()` تعيد الصفحة نفسها بالأخطاء **ولا شيء يُكتب في قاعدة البيانات**.', syn: ['ModelState', 'return'] },
    { m: 'ApplicationUser? existingUser = await users.FindByEmailAsync(email);', t: '**الخطوة 3: منع التكرار.** هل يوجد أي حساب بهذا البريد (وليس فقط حساب مورد)؟', syn: ['await', '?'] },
    { m: 'bool companyExists = await db.Suppliers.AnyAsync(s => s.RegistrationNumber == registrationNumber);', t: '`s => s.RegistrationNumber == registrationNumber` تعبير Lambda: «لكل شركة s، هل رقمها يساوي الرقم المدخل؟». EF Core يحوّله إلى SQL تقريبي: `SELECT CASE WHEN EXISTS (SELECT 1 FROM Suppliers WHERE RegistrationNumber = @p) …`. هناك أيضًا Unique Index على `RegistrationNumber` في `Supplier.cs` كحماية ثانية.', syn: ['Lambda Expressions', 'AnyAsync', 'LINQ'] },
    { m: '"An account or company with these details already exists.', t: 'رسالة واحدة عامة لكلا الحالتين، فلا تكشف الصفحة إن كان البريد أم السجل هو المكرر.' },
    { m: 'List<string> savedPaths = new List<string>();', t: '**الخطوة 4: بداية العمل الحقيقي.** قائمة بمسارات الملفات التي ستُكتب على القرص، حتى نستطيع حذفها إن فشلت العملية. قاعدة البيانات تعرف كيف تتراجع (Rollback)، لكن القرص لا يعرف؛ لذلك نتذكر المسارات بأنفسنا.', syn: ['List<T>'] },
    { m: 'bool committed = false;', t: 'علم (Flag) يقرأه `finally`: إذا بقي `false` حتى النهاية تُحذف الملفات.', syn: ['bool'] },
    { m: 'await using var transaction = await db.Database.BeginTransactionAsync();', t: 'يفتح **Database Transaction**. `await using` يعني: عند الخروج من الدالة بأي طريقة (return أو exception) يُستدعى `DisposeAsync()` على الـ Transaction تلقائيًا؛ وإذا لم يكن قد حدث Commit فإن التخلص منها يلغي كل شيء. كل `SaveChangesAsync` ونداءات Identity بعدها تستخدم نفس `db` فتدخل في هذه الـ Transaction.', syn: ['await using', 'Transactions', 'var'] },
    { m: 'Models.Entities.Supplier supplier = new Models.Entities.Supplier();', t: 'نكتب الاسم الكامل `Models.Entities.Supplier` لأننا داخل مجلد Areas حيث الاسم القصير `Supplier` يعني Namespace المنطقة (Areas.Supplier) — التعليق فوق السطر يشرح هذا.', syn: ['namespace', 'new'] },
    { m: 'supplier.TaxNumber = Input.TaxNumber?.Trim();', t: '`?.` (Null-conditional): إذا كان `TaxNumber` = null فالنتيجة null بدل أن ينهار البرنامج عند `.Trim()`.', syn: ['?.'] },
    { m: 'supplier.Status = SupplierStatus.Pending;', t: 'كل شركة جديدة تبدأ **Pending**. لا يوجد في التسجيل أي طريق إلى Approved؛ ذلك قرار Admin لاحقًا. الـ Enum يُخزَّن في SQL كنص "Pending" (اتفاقية في `ApplicationDbContext`).', syn: ['enum'] },
    { m: 'db.Suppliers.Add(supplier);', t: '`Add` لا يرسل SQL! فقط يضع الكائن في ذاكرة الـ DbContext بحالة Added.', syn: ['Add', 'SaveChangesAsync'] },
    { m: 'await db.SaveChangesAsync();   // INSERT Suppliers (gives supplier.Id)', t: '**أول SaveChanges**: يرسل `INSERT INTO Suppliers`، ويعيد SQL Server قيمة `Id` (Identity Column) فيضعها EF Core في `supplier.Id`. نحتاج هذا الرقم الآن لنضعه في `user.SupplierId` وفي المستندات. لكنه **ليس نهائيًا**: ما زال داخل Transaction لم يُثبَّت.', syn: ['SaveChangesAsync', 'Transactions'] },
    { m: 'user.SupplierId = supplier.Id;', t: 'هذا هو **الربط**: حساب الدخول يشير إلى الشركة عبر المفتاح الأجنبي `SupplierId`.', syn: ['Foreign Key'] },
    { m: 'user.IsActive = false;', t: 'الحساب غير نشط حتى يُؤكد البريد. `SignInWithPasswordAsync` ترفض أي حساب `IsActive == false`.' },
    { m: 'user.EmailOtpSentAt = DateTime.UtcNow;', t: 'نحفظ وقت إرسال الرمز (بتوقيت UTC). `VerifyEmail` يستعمله لقاعدة الانتهاء بعد 10 دقائق ولقاعدة انتظار دقيقة قبل إعادة الإرسال. الرمز نفسه **لا** يُحفظ.' },
    { m: 'IdentityResult created = await users.CreateAsync(user, Input.Password);', t: '`CreateAsync` (Identity) يتحقق من قواعد كلمة المرور، يحسب `PasswordHash` (Hash + Salt) ويحفظ الصف في `AspNetUsers`. النص الأصلي لكلمة المرور لا يُحفظ أبدًا. النتيجة `IdentityResult` فيها `Succeeded` و `Errors`.', syn: ['await', 'IdentityResult'] },
    { m: 'foreach (IdentityError error in created.Errors)', t: 'إذا رفض Identity كلمة المرور (مثلًا ليس فيها رقم) ننقل كل رسالة خطأ إلى `ModelState` لتظهر للمستخدم.', syn: ['foreach'] },
    { m: 'await transaction.RollbackAsync();', n: 1, t: '`RollbackAsync` يلغي `INSERT Suppliers` الذي حدث قبل قليل. ثم `return Page()`؛ و `finally` سيعمل أيضًا (لا ملفات بعد).', syn: ['Transactions', 'return'] },
    { m: 'IdentityResult assigned = await users.AddToRoleAsync(user, SystemRoles.Supplier);', t: 'يضيف صفًا في `AspNetUserRoles`. `SystemRoles.Supplier` ثابت نصي "Supplier" من `Models/SystemRoles.cs`. هذا الدور هو ما تتحقق منه `[Authorize(Roles = SystemRoles.Supplier)]` في PendingApproval.', syn: ['const'] },
    { m: 'throw new InvalidOperationException("Could not assign Supplier role.");', t: '`throw` يقفز فورًا إلى `catch` بالأسفل. `InvalidOperationException` من الأنواع «المتوقعة» فيحدث Rollback ويعرض رسالة.', syn: ['throw', 'try / catch / finally'] },
    { m: 'await SaveDocumentAsync(CommercialRegistrationCertificate!, "CommercialRegistration", supplier, user, savedPaths);', t: '`!` بعد الاسم (Null-forgiving) تقول للمترجم «أنا متأكد أنه ليس null» — لأننا فحصنا ذلك في الخطوة 2. [[fn:Register.SaveDocumentAsync]] تكتب الملف على القرص وتضيف صف `Document` إلى الذاكرة.', syn: ['!'] },
    { m: 'AuditLog audit = new AuditLog();', t: 'سجل تدقيق: من فعل ماذا ومتى. `Action = "SupplierRegistrationStarted"`.', syn: ['new'] },
    { m: 'await db.SaveChangesAsync();   // INSERT Documents + AuditLogs', t: '**ثاني SaveChanges**: يرسل INSERT لكل صفوف `Documents` و `AuditLogs` المتراكمة. ما زلنا داخل نفس الـ Transaction؛ لذلك تعدد `SaveChangesAsync` لا يعني أن شيئًا صار نهائيًا.', syn: ['SaveChangesAsync', 'Transactions'] },
    { m: 'string code = await users.GenerateUserTokenAsync(user, TokenOptions.DefaultEmailProvider, "SupplierEmailOtp");', t: 'Identity يولّد رمزًا من 6 أرقام. `TokenOptions.DefaultEmailProvider` = مزوّد الرموز "Email" (TOTP). `"SupplierEmailOtp"` هو الـ **Purpose**: الرمز صالح لهذا الغرض فقط، ويجب أن يستخدم `VerifyEmail` الاسم نفسه بالضبط (هناك ثابت `Purpose`).', syn: ['await', 'string'] },
    { m: 'await emailSender.SendEmailAsync(email, "Verify your supplier email",', t: 'الإرسال الحقيقي ينفذه [[fn:Smtp.SendEmailAsync]] (MailKit). إذا فشل SMTP يرمي `SmtpException`، وإذا لم يكن SMTP مُعدًّا يرمي `InvalidOperationException` — وكلاهما «متوقع» فيحدث Rollback.', syn: ['await', 'Interface'] },
    { m: 'await transaction.CommitAsync();', t: '**هنا فقط** تصبح كل الصفوف نهائية: Supplier + AspNetUsers + AspNetUserRoles + Documents + AuditLogs دفعة واحدة. حدّ معروف: البريد يُرسل قبل الـ Commit؛ لو فشل الـ Commit نفسه بعد الإرسال (نادر) يصل للمستخدم رمز لحساب لم يُحفظ.', syn: ['Transactions'] },
    { m: 'committed = true;', t: 'نخبر `finally` ألا يحذف الملفات.' },
    { m: 'return RedirectToPage("./VerifyEmail", new { email = email });', t: '302 إلى `VerifyEmail?email=...`. سكربت الصفحة يرى `response.redirected` فينقل المتصفح إلى هذا العنوان.', syn: ['return', 'RedirectToPage'] },
    { m: 'catch (Exception exception)', t: 'أي خطأ رُمي داخل `try` يصل إلى هنا. `exception` متغير يحمل تفاصيله.', syn: ['try / catch / finally'] },
    { m: 'if (!IsExpectedRegistrationError(exception))', t: '[[fn:Register.IsExpectedRegistrationError]] تحدد الأنواع التي نعالجها (قاعدة بيانات، قرص، SMTP…). غيرها يُعاد رميه.' },
    { m: 'throw;', t: '`throw;` بدون متغير = أعد رمي **نفس** الاستثناء مع الـ Stack Trace الأصلي، فتظهر صفحة الخطأ. حتى هنا يعمل `finally`، ويتخلص `await using` من الـ Transaction فيُلغى كل شيء.', syn: ['throw'] },
    { m: 'await transaction.RollbackAsync();', n: 2, t: 'إلغاء كل ما كُتب في قاعدة البيانات خلال الـ try.', syn: ['Transactions'] },
    { m: 'if (exception is System.Net.Mail.SmtpException)', t: '`is` يفحص نوع الكائن. ثم `((SmtpException)exception).StatusCode` تحويل نوع (Cast) لقراءة رمز SMTP في السجل — دون تسجيل محتوى البريد.', syn: ['is', 'Cast'] },
    { m: 'ModelState.AddModelError(string.Empty, RegistrationErrorMessage(exception));', t: 'رسالة عامة مناسبة للحالة من [[fn:Register.RegistrationErrorMessage]] تظهر أعلى النموذج، ثم `return Page()`.' },
    { m: 'finally', t: '`finally` يُنفذ **دائمًا**: بعد return ناجح، بعد return Page()، وبعد throw. هنا يُستعمل لتنظيف نظام الملفات.', syn: ['try / catch / finally'] },
    { m: 'System.IO.File.Delete(path);', t: 'إذا لم يحدث Commit تُحذف كل الملفات التي كُتبت. هكذا يتطابق القرص مع قاعدة البيانات: لا ملفات يتيمة.', syn: ['foreach'] }
  ],
  vars: [
    { s: 'سيناريو النجاح (بعد تنفيذ الدالة)', rows: [
      ['Input.Email', '"sara@acme.jo"', '"sara@acme.jo"', 'مقروء من النموذج بـ Model Binding'],
      ['ModelState.IsValid', 'true', 'true', ''],
      ['existingUser', '—', 'null', 'لا يوجد حساب بهذا البريد'],
      ['companyExists', '—', 'false', ''],
      ['supplier.Id', '0', '42', 'بعد أول SaveChangesAsync'],
      ['user.Id', 'null', '"3f2a9c…"', 'Identity يولّد GUID نصي'],
      ['user.SupplierId', 'null', '42', 'الربط'],
      ['savedPaths', '[]', '["…\\App_Data\\SupplierDocuments\\9c1e….pdf", "…\\5ab0….pdf"]', ''],
      ['code', '—', '"482913"', 'يُرسل بالبريد ولا يُحفظ'],
      ['committed', 'false', 'true', 'فلا يحذف finally أي ملف']
    ]},
    { s: 'سيناريو فشل SMTP', rows: [
      ['supplier.Id', '0', '42 ثم يُلغى', 'Rollback يلغي الصف'],
      ['savedPaths', '[]', '[2 مسارات]', 'finally يحذفها'],
      ['exception', '—', 'SmtpException', 'IsExpectedRegistrationError = true'],
      ['committed', 'false', 'false', ''],
      ['النتيجة', '—', 'Page() + رسالة "Email delivery failed…"', 'لا يبقى أي أثر في DB أو القرص']
    ]}
  ],
  next: 'المتصفح ينتقل إلى `GET /Identity/Account/VerifyEmail?email=…` فيُنفذ [[fn:Verify.OnGet]] ليملأ حقل البريد، ثم ينتظر المستخدم الرمز. انظر [[lesson:c3-verify]].',
  fail: [
    { c: '!ModelState.IsValid', r: '`return Page()` بالأخطاء تحت الحقول. لم تُفتح Transaction، لا شيء في DB، لا ملفات.' },
    { c: 'existingUser != null || companyExists', r: '`return Page()` برسالة عامة. لا كتابة.' },
    { c: '!created.Succeeded', r: 'أخطاء Identity (قواعد كلمة المرور) في ModelState ← `RollbackAsync()` يلغي Supplier ← `return Page()` ← finally (لا ملفات بعد).' },
    { c: '!assigned.Succeeded', r: '`throw new InvalidOperationException` ← catch ← Rollback ← رسالة عامة ← finally يحذف أي ملفات.' },
    { c: 'IOException / DbUpdateException / SmtpException …', r: 'catch: Rollback، تسجيل في Log، `AddModelError` برسالة مناسبة، `return Page()`، ثم finally يحذف الملفات.' },
    { c: 'استثناء غير متوقع', r: '`throw;` يعيد رميه ← صفحة خطأ. finally يحذف الملفات، و `await using` يلغي الـ Transaction.' }
  ],
  viva: {
    short: 'OnPostAsync هي Handler التسجيل. تتحقق من الحقول والملفات وتمنع التكرار، ثم تنشئ الشركة والحساب والدور والمستندات والـ Audit في Transaction واحدة، وتولّد OTP عبر Identity وترسله، ولا تعمل Commit إلا بعد نجاح الإرسال. إذا فشل أي شيء يحدث Rollback وتُحذف الملفات.',
    long: 'تبدأ بحالة خاصة: إن كان الشخص سجّل سابقًا ولم يؤكد بريده وأدخل نفس كلمة المرور ننقله مباشرة لصفحة التحقق. ثم فحوص لا يستطيعها الـ Attribute: الفئة، الملفات الإلزامية، عدد الملفات ونوعها الحقيقي. ثم نمنع تكرار البريد أو السجل التجاري. بعدها نفتح Transaction: نضيف Supplier بحالة Pending ونعمل SaveChanges لنحصل على Id، ثم ننشئ ApplicationUser غير نشط ومربوط بـ SupplierId عبر `CreateAsync` الذي يحفظ Hash كلمة المرور، ثم الدور Supplier، ثم نحفظ الملفات في App_Data ونضيف صفوف Documents و AuditLog. بعد ذلك نولّد رمز OTP بغرض "SupplierEmailOtp" ونرسله، ثم Commit. أي استثناء متوقع يؤدي إلى Rollback ورسالة، و finally يحذف الملفات إن لم يحدث Commit.',
    follow: [
      { q: 'لماذا يوجد أكثر من `SaveChangesAsync`؟', a: 'الأول لنحصل على `supplier.Id` الذي يولّده SQL Server قبل إنشاء الحساب والمستندات. لكن كلها داخل Transaction واحدة؛ لا شيء نهائي حتى `CommitAsync()`.' },
      { q: 'هل Rollback يحذف الملفات؟', a: 'لا. Rollback لقاعدة البيانات فقط. الملفات نحذفها يدويًا في `finally` بالاعتماد على `savedPaths` و `committed`.' },
      { q: 'ماذا لو أُرسل البريد ثم فشل Commit؟', a: 'حدّ معروف (نادر): سيصل رمز لحساب لم يُحفظ. الكود يقلل المشكلة الأكبر (حساب محفوظ بلا بريد)، وهذا اختيار في الترتيب.' },
      { q: 'هل كلمة المرور محفوظة كنص؟', a: 'لا. `CreateAsync` يحفظ `PasswordHash` فقط (PBKDF2 مع Salt في Identity الافتراضي).' }
    ]
  }
});

OA_DOC('Register.AllUploadedFiles', {
  idea: 'دالة مساعدة صغيرة: تجمع الحقول الثلاثة (شهادة السجل، الشهادة الضريبية، المستندات القانونية) في قائمة واحدة حتى يُفحص العدد والنوع بحلقة واحدة.',
  notes: [
    { m: 'private List<IFormFile> AllUploadedFiles()', t: '`private` = تُستدعى من داخل `RegisterModel` فقط. تعيد `List<IFormFile>`.', syn: ['private', 'List<T>'] },
    { m: 'files.AddRange(LegalDocuments);', t: '`AddRange` يضيف كل عناصر قائمة أخرى دفعة واحدة.' }
  ]
});

OA_DOC('Register.SaveDocumentAsync', {
  idea: 'تحفظ ملفًا واحدًا في مجلد خاص على القرص، تسجّل مساره في `savedPaths` (للتنظيف عند الفشل)، وتضيف صف `Document` إلى الـ DbContext. الصف لا يُرسل لقاعدة البيانات هنا؛ يُرسل مع الـ SaveChanges الثاني في `OnPostAsync`.',
  without: 'بدونها سيتكرر نفس الكود ثلاث مرات (السجل، الضريبة، المستندات القانونية).',
  notes: [
    { m: 'private async Task SaveDocumentAsync(IFormFile file, string documentType, Models.Entities.Supplier supplier, ApplicationUser user, List<string> savedPaths)', t: '`async Task` بدون `<T>` = دالة غير متزامنة لا تعيد قيمة. القائمة `savedPaths` تُمرَّر كمرجع (List نوع مرجعي)، فإضافتها هنا تظهر في `OnPostAsync`.', syn: ['async', 'Task<T>', 'Reference Types'] },
    { m: 'var stored = await SupplierDocumentStorage.SaveAsync(file, environment.ContentRootPath);', t: '[[fn:Storage.SaveAsync]] تعيد Tuple `(Path, ContentType)`. `environment.ContentRootPath` = مجلد المشروع على السيرفر، والملفات تذهب إلى `App_Data/SupplierDocuments` خارج `wwwroot` فلا يمكن فتحها برابط مباشر.', syn: ['var', 'Tuple', 'await'] },
    { m: 'savedPaths.Add(stored.Path);', t: 'نتذكر المسار فورًا بعد الكتابة، حتى لو فشل شيء لاحقًا يحذفه `finally`.' },
    { m: 'document.SupplierId = supplier.Id;', t: 'المستند يخص الشركة (المفتاح الأجنبي `SupplierId`)، ولذلك احتجنا `supplier.Id` من أول SaveChanges.' },
    { m: 'document.FileName = Path.GetFileName(file.FileName);', t: '`Path.GetFileName` يأخذ الاسم فقط ويحذف أي مسار قد يرسله المتصفح. الاسم الأصلي للعرض فقط؛ الملف على القرص له اسم GUID.' },
    { m: 'document.VerificationStatus = DocumentVerificationStatus.Pending;', t: 'المستند ينتظر مراجعة Admin (Pending / Verified / Rejected).' },
    { m: 'db.Documents.Add(document);', t: 'في الذاكرة فقط حتى SaveChanges.', syn: ['Add'] }
  ]
});

OA_DOC('Register.IsExpectedRegistrationError', {
  idea: 'تحدد أنواع الأخطاء التي «نتوقعها» ونعالجها برسالة لطيفة وRollback. أي نوع آخر يُعاد رميه بـ `throw;` لتظهر صفحة الخطأ (حتى لا نخفي Bugs حقيقية).',
  notes: [
    { m: 'return exception is DbUpdateException', t: '`is` يفحص النوع، و `||` = «أو». `DbUpdateException` مثلًا عند خرق Unique Index (سباق تسجيلين بنفس السجل التجاري).', syn: ['is', '||'] }
  ]
});

OA_DOC('Register.RegistrationErrorMessage', {
  idea: 'تختار رسالة الخطأ المناسبة للمستخدم حسب السبب: صندوق البريد المحلي للتطوير لا يعمل، SMTP غير مُعد، فشل الإرسال، أو خطأ عام.',
  notes: [
    { m: 'bool deliveryFailed = exception is System.Net.Mail.SmtpException ||', t: 'فشل الإرسال = `SmtpException`، أو `InvalidOperationException` عندما لا يكون SMTP مُعدًّا (لأن `SmtpEmailSender.SendEmailAsync` يرمي هذا النوع عندها).', syn: ['||', 'is'] },
    { m: 'bool localMail = environment.IsDevelopment() && SmtpEmailSender.IsLocalInbox(configuration);', t: 'في بيئة التطوير قد نستخدم صندوق بريد محلي (`Smtp:Mode = LocalInbox`)؛ الرسالة تخبر المطور كيف يشغله.' }
  ]
});

OA_DOC('regjs.onRegistrationSubmit', {
  idea: 'أول دالة تُنفذ عند الضغط على زر الإرسال في معالج التسجيل. تمنع الإرسال العادي، تتحقق من كل خطوات المعالج في المتصفح، ثم ترسل النموذج كاملًا (حقول + ملفات) بـ `fetch`. المتصفح يتحقق لتحسين التجربة فقط؛ السيرفر يعيد التحقق من كل شيء.',
  callers: 'رُبطت في `setUpRegistrationPage()` بالسطر `form.addEventListener(\'submit\', onRegistrationSubmit, true)`؛ `true` = Capture، فتعمل قبل أي مستمع آخر في الصفحة.',
  notes: [
    { m: 'async function onRegistrationSubmit(event)', t: '`async function` في JavaScript = دالة يمكن أن تستخدم `await` وتعيد Promise. `event` كائن الحدث الذي يمرره المتصفح.', syn: ['async/await (JS)', 'Functions'] },
    { m: 'event.preventDefault();', t: 'يمنع المتصفح من الإرسال العادي (الذي يعيد تحميل الصفحة)، لأن السكربت سيرسل بنفسه.', syn: ['preventDefault'] },
    { m: 'if (!validateRegistrationStep(i)) {', t: 'يفحص كل خطوة قبل المراجعة؛ أول خطوة غير صحيحة توقف الإرسال (`return`).' },
    { m: "var response = await fetch(form.action || location.href, { method: 'POST', body: new FormData(form), credentials: 'same-origin' });", t: '`new FormData(form)` يجمع كل الحقول **والملفات** وأيضًا `__RequestVerificationToken` المخفي (Anti-Forgery) كما في Post عادي `multipart/form-data`. `form.action || location.href`: إن لم يكن للنموذج action نستعمل عنوان الصفحة. هذا الطلب يصل إلى [[fn:Register.OnPostAsync]].', syn: ['fetch', '||', 'FormData'] },
    { m: 'if (response.redirected && new URL(response.url).origin === location.origin) {', t: 'عند النجاح يرد السيرفر بـ 302 إلى VerifyEmail؛ `fetch` يتبع التحويل تلقائيًا فيصبح `response.redirected = true`. نتأكد أن العنوان من موقعنا نفسه (`===` مقارنة صارمة) ثم ننتقل إليه.', syn: ['===', '&&'] },
    { m: 'showServerValidation(await response.text());', t: 'إذا أعاد السيرفر `Page()` (200 مع HTML فيه أخطاء)، يقرأ السكربت HTML ويعرض رسائل الأخطاء في المعالج.' },
    { m: '} finally {', t: '`finally` يعيد الزر إلى حالته في كل الحالات.', syn: ['try/catch/finally (JS)'] }
  ],
  next: 'السيرفر يستقبل الطلب: Model Binding ثم [[fn:Register.OnPostAsync]].',
  viva: { short: 'هي دالة الواجهة: تتحقق محليًا من خطوات المعالج ثم ترسل كل الحقول والملفات بـ fetch و FormData. السيرفر هو صاحب القرار ويعيد التحقق من كل شيء.' }
});

OA_DOC('Storage.IsAllowed', {
  idea: 'تقرر إن كان الملف المرفوع مقبولًا: الحجم بين 1 بايت و 10MB، الاسم ≤ 260 حرفًا، الامتداد PDF/PNG/JPG/JPEG، **والتوقيع الحقيقي** في أول 8 بايتات يطابق الامتداد.',
  without: 'بدون فحص التوقيع يكفي تغيير اسم ملف تنفيذي إلى `.pdf` ليمر.',
  notes: [
    { m: 'if (file.Length is <= 0 or > MaxBytes', t: '`is <= 0 or > MaxBytes` نمط (Pattern Matching) حديث في C#: «إذا كان الطول ≤ 0 أو > الحد». `MaxBytes = 10 * 1024 * 1024`.', syn: ['Pattern Matching', 'const'] },
    { m: 'if (ext is not (".pdf" or ".png" or ".jpg" or ".jpeg")) return false;', t: '`is not (... or ...)` = ليس أيًا من هذه القيم.', syn: ['Pattern Matching'] },
    { m: 'Span<byte> header = stackalloc byte[8];', t: 'مصفوفة صغيرة من 8 بايتات على الـ Stack (أسرع ولا تحتاج Garbage Collector) لقراءة بداية الملف.', syn: ['Span<T>'] },
    { m: 'return ContentType(header, ext) != null;', t: '[[fn:Storage.ContentType]] تعيد نوع المحتوى إن طابق التوقيع الامتداد، أو null.' }
  ]
});

OA_DOC('Storage.SaveAsync', {
  idea: 'تكتب الملف على القرص باسم عشوائي (GUID) داخل `App_Data/SupplierDocuments` وتعيد المسار ونوع المحتوى. إن فشلت الكتابة تحذف الملف الناقص وتعيد رمي الخطأ.',
  notes: [
    { m: 'public static async Task<(string Path, string ContentType)> SaveAsync(IFormFile file, string contentRoot)', t: '`static` = تُستدعى بالكلاس مباشرة `SupplierDocumentStorage.SaveAsync(...)` بدون إنشاء كائن. ترجع **Tuple** باسمين `(Path, ContentType)`.', syn: ['static', 'Tuple', 'Task<T>'] },
    { m: 'var type = ContentType(header, ext) ?? throw new InvalidOperationException("Unsupported document format.");', t: '`??` = إذا كان الطرف الأيسر null استعمل الأيمن؛ وهنا الأيمن `throw`. أي: إن لم يطابق التوقيع ارمِ خطأ.', syn: ['??', 'throw'] },
    { m: 'var directory = Path.Combine(contentRoot, "App_Data", "SupplierDocuments");', t: 'المجلد خارج `wwwroot`، فالملفات ليست عامة على الإنترنت؛ تُقرأ فقط عبر كود يتحقق من الصلاحيات.' },
    { m: 'var path = Path.Combine(directory, Guid.NewGuid().ToString("N") + ext);', t: 'اسم عشوائي لا يمكن تخمينه، ويمنع تعارض الأسماء أو هجمات أسماء مثل `../../web.config`.' },
    { m: 'await using var output = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None);', t: '`FileMode.CreateNew` يفشل إن كان الملف موجودًا (لا كتابة فوق ملف آخر). `await using` يغلق الملف تلقائيًا.', syn: ['await using'] },
    { m: 'File.Delete(path);', t: 'تنظيف الملف الناقص ثم `throw;` لإعادة الخطأ إلى `OnPostAsync`.', syn: ['throw'] }
  ]
});

OA_DOC('Storage.ContentType', {
  idea: 'تقارن أول بايتات الملف (Magic Numbers) مع الامتداد: PDF يبدأ بـ `%PDF-`، PNG بالبايتات `137 80 78 71 13 10 26 10`، JPEG بـ `255 216 255`.',
  notes: [
    { m: 'if (ext == ".pdf" && header[..5].SequenceEqual("%PDF-"u8)) return "application/pdf";', t: '`header[..5]` = أول 5 بايتات (Range). `"%PDF-"u8` نص UTF-8 كبايتات. `SequenceEqual` يقارن بايتًا ببايت.', syn: ['Range', '&&'] }
  ]
});

OA_DOC('Smtp.IsConfigured', {
  idea: 'تفحص إعدادات SMTP (المضيف، المنفذ، المرسل، المستخدم/كلمة المرور) وتقرر إن كان الإرسال ممكنًا. الموقع التعليمي لا يعرض أي قيمة حقيقية من الإعدادات.',
  notes: [
    { m: 'if (IsLocalInbox(configuration))', t: 'وضع التطوير المحلي: مضيف Loopback بلا مستخدم ومع `AllowInsecureLoopback`.' }
  ]
});

OA_DOC('Smtp.SendEmailAsync', {
  idea: 'التنفيذ الحقيقي لـ `IEmailSender.SendEmailAsync` في مشروعنا (مسجّل في `Program.cs`). يبني رسالة MimeKit ويرسلها عبر MailKit مع TLS، ويحوّل أخطاء MailKit إلى `System.Net.Mail.SmtpException` لأن صفحات التسجيل تعالج هذا النوع.',
  callers: 'يُستدعى عبر الواجهة `emailSender.SendEmailAsync(...)` في Register و VerifyEmail (Resend).',
  notes: [
    { m: 'throw new InvalidOperationException("SMTP email delivery is not configured.");', t: 'إذا لم يكن SMTP مُعدًّا، يرمي `InvalidOperationException` → في التسجيل يُعتبر خطأ متوقعًا فيحدث Rollback.', syn: ['throw'] },
    { m: 'using var client = new SmtpClient { Timeout = 30_000 };', t: 'مهلة 30 ثانية لأن من يستدعي هذه الدالة يكون داخل Database Transaction؛ لا نريد أن نبقيها مفتوحة 100 ثانية (الافتراضي). `30_000` = 30000 (الشرطة السفلية للقراءة فقط).', syn: ['using', 'Object Initializer'] },
    { m: 'catch (Exception exception) when (exception is MailKit.ProtocolException', t: '`catch ... when (...)` = Exception Filter: لا يلتقط إلا الأنواع المذكورة.', syn: ['try / catch / finally'] },
    { m: 'throw new System.Net.Mail.SmtpException(status, exception.Message);', t: 'يحافظ على «العقد» مع من يستدعيه: يرمي دائمًا `SmtpException` عند فشل الشبكة/البروتوكول.' }
  ]
});

OA_DOC('RegisterView.Form', {
  idea: 'واجهة المعالج (4 خطوات في الصفحة نفسها). كل الحقول في `<form>` واحد، لذلك تصل كلها إلى السيرفر في طلب POST واحد. `asp-for` يربط كل حقل بخاصية في `RegisterModel` فيولّد `name="Input.Email"` وقواعد التحقق.',
  notes: [
    { m: '<form id="registerForm" method="post" enctype="multipart/form-data" novalidate data-fv-skip>', t: '`enctype="multipart/form-data"` ضروري لرفع الملفات. `novalidate` يوقف تحقق المتصفح الافتراضي لأن السكربت يعرض رسائله الخاصة. Razor يضيف تلقائيًا حقلًا مخفيًا `__RequestVerificationToken` داخل أي `<form method="post">`.', syn: ['[ValidateAntiForgeryToken]'] },
    { m: '<input asp-for="Input.Email" autocomplete="email" inputmode="email" />', t: 'Tag Helper `asp-for` يولّد `id="Input_Email" name="Input.Email" type="email"` وخصائص تحقق من الـ Attributes في `InputModel`.', syn: ['Tag Helpers'] },
    { m: '<input asp-for="CommercialRegistrationCertificate" type="file" accept=".pdf,.png,.jpg,.jpeg" />', t: '`accept` يقيّد ما يعرضه مربع اختيار الملفات فقط؛ ليس حماية. الحماية الحقيقية في `IsAllowed` على السيرفر.' },
    { m: '<input asp-for="LegalDocuments" type="file" multiple accept=".pdf,.png,.jpg,.jpeg" />', t: '`multiple` يسمح بعدة ملفات فيُربط بـ `List<IFormFile> LegalDocuments`.' }
  ]
});
