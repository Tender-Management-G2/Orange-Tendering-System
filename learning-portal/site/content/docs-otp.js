// Verify Email (OTP): VerifyEmailModel.

OA_DOC('Verify.Class', {
  idea: 'رأس صفحة التحقق: ثلاثة ثوابت `const` تحدد قواعد ثابتة لا تتغير أثناء التشغيل، والخدمات المحقونة. لاحظ أن الثابت `Purpose` يجب أن يطابق النص المستعمل في Register حرفيًا.',
  notes: [
    { m: 'private const string Purpose = "SupplierEmailOtp";', t: '`const` = قيمة ثابتة وقت الترجمة. نفس النص الذي مرّره `Register.OnPostAsync` إلى `GenerateUserTokenAsync`. لو اختلف حرف واحد لفشل التحقق دائمًا، لأن Identity يدخل الـ Purpose في حساب الرمز.', syn: ['const'] },
    { m: 'private const string InvalidCode = "The code is invalid or expired. Request a new code if needed.";', t: 'رسالة واحدة لكل أسباب الرفض (خاطئ، منتهٍ، محظور، حساب غير موجود) حتى لا يتعلم المهاجم شيئًا من اختلاف الرسائل.' },
    { m: 'private const string ResendNotice =', t: 'نفس الرد على «أعد الإرسال» سواء كان البريد مسجلًا أم لا، فلا تكشف الصفحة البريدات المسجلة (Account Enumeration).' },
    { m: 'private readonly SignInManager<ApplicationUser> signInManager;', t: '`SignInManager` خدمة Identity المسؤولة عن إنشاء Cookie الدخول. نحتاجها بعد نجاح الرمز.', syn: ['Generics'] }
  ]
});

OA_DOC('Verify.InputModel', {
  idea: 'حقلا الصفحة: البريد والرمز. الـ Attributes تُطبق قبل `OnPostAsync`.',
  notes: [
    { m: '[Required, RegularExpression("^[0-9]{6}$", ErrorMessage = "Enter the six-digit code.")]', t: 'الرمز يجب أن يكون 6 أرقام بالضبط. هذا فحص للشكل فقط؛ صحته يفحصها Identity.', syn: ['[RegularExpression]', '[Required]'] }
  ]
});

OA_DOC('Verify.OnGet', {
  idea: 'عند فتح الصفحة `GET /Identity/Account/VerifyEmail?email=...` يأخذ ASP.NET Core قيمة `email` من الـ Query String ويمررها كمعامل (Model Binding للمعاملات)، فيُملأ حقل البريد مسبقًا.',
  callers: 'يُستدعى عندما يتبع المتصفح الـ Redirect القادم من `Register.OnPostAsync` (`RedirectToPage("./VerifyEmail", new { email })`).',
  notes: [
    { m: 'public void OnGet(string? email)', t: '`void` هنا مقبول لأن الدالة لا تنتظر شيئًا ولا تختار نتيجة: ASP.NET Core يعرض الصفحة تلقائيًا بعدها. قارن مع `OnPostAsync` التي تحتاج `Task<IActionResult>`.', syn: ['void', '?'] },
    { m: 'Input.Email = email ?? string.Empty;', t: '`??` (Null-coalescing): إذا كان `email` = null ضع نصًا فارغًا.', syn: ['??'] }
  ]
});

OA_DOC('Verify.OnPostAsync', {
  idea: 'تفحص الرمز المكوّن من 6 أرقام. ترفض إن لم يكن هناك مورد ينتظر التحقق، أو انتهت 10 دقائق، أو وصلت المحاولات الخاطئة إلى 5. إذا كان الرمز صحيحًا: تفعّل الحساب، تبطل الرمز، تنشئ إشعارات للـ Admins وسجلات Audit في Transaction، ثم **تسجل دخول المورد** وتنقله إلى PendingApproval.',
  without: 'لن يكون هناك دليل أن البريد يخص المسجِّل. أي شخص يستطيع تسجيل شركة باسم بريد غيره.',
  callers: 'النموذج `<form method="post" asp-page="./VerifyEmail">` في `VerifyEmail.cshtml` يرسل POST عاديًا (ليس fetch).',
  stages: [
    { title: 'المورد والقواعد الزمنية', from: 'ApplicationUser? user = await FindPendingSupplierAsync();', to: 'return Page();', toN: 3 },
    { title: 'تحقق Identity من الرمز', from: 'bool codeIsCorrect = await users.VerifyUserTokenAsync', to: 'return Page();', toN: 4 },
    { title: 'Transaction: التفعيل + الإشعارات + Audit', from: 'await using var transaction = await db.Database.BeginTransactionAsync();', to: 'await transaction.CommitAsync();' },
    { title: 'تسجيل الدخول والانتقال', from: 'await signInManager.SignInAsync(user, false);', to: 'return RedirectToPage("./PendingApproval");' }
  ],
  notes: [
    { m: 'if (!ModelState.IsValid)', t: 'إن لم يكن البريد صالح الشكل أو الرمز ليس 6 أرقام: نعيد الصفحة دون أي استعلام.', syn: ['ModelState'] },
    { m: 'ApplicationUser? user = await FindPendingSupplierAsync();', t: '[[fn:Verify.FindPendingSupplierAsync]] تعيد الحساب فقط إذا كان **مورّدًا** و**لم يؤكد بريده بعد**؛ غير ذلك `null`.', syn: ['?', 'await'] },
    { m: 'if (user == null || user.EmailOtpSentAt == null)', t: '`||` = «أو» مع Short-circuit: إذا كان `user == null` لا يُقيَّم الشرط الثاني (وإلا انهار البرنامج). `EmailOtpSentAt == null` يعني لا يوجد رمز نشط.', syn: ['||', 'Short-circuit', '=='] },
    { m: 'bool expired = DateTime.UtcNow - user.EmailOtpSentAt.Value > TimeSpan.FromMinutes(10);', t: '**قاعدة الانتهاء التي كتبناها نحن**: طرح تاريخين يعطي `TimeSpan`. `.Value` يأخذ القيمة من `DateTime?` (آمن هنا لأننا فحصنا null). أكثر من 10 دقائق = منتهٍ.', syn: ['Nullable Reference Types', '.Value'] },
    { m: 'bool blocked = user.EmailOtpFailedAttempts >= 5;', t: '**حد المحاولات**: 5 رموز خاطئة تحظر الرمز الحالي.' },
    { m: 'bool codeIsCorrect = await users.VerifyUserTokenAsync(user, TokenOptions.DefaultEmailProvider, Purpose, Input.Code);', t: 'Identity يعيد حساب الرمز المتوقع من `SecurityStamp` الحساب + Purpose + الوقت، ويقارنه بما أدخله المستخدم. لهذا لا يكفي مقارنة نص الرمز بشيء محفوظ: **لا يوجد رمز محفوظ** في قاعدة البيانات أصلًا.', syn: ['await'] },
    { m: 'user.EmailOtpFailedAttempts++;', t: '`++` يزيد العدد بواحد. ثم `UpdateAsync` يحفظه في `AspNetUsers` فورًا (ليس داخل Transaction).', syn: ['++'] },
    { m: 'await users.UpdateAsync(user);', n: 1, t: 'UPDATE AspNetUsers SET EmailOtpFailedAttempts = … — الخطأ يُحتسب حتى لو أغلق المستخدم الصفحة.' },
    { m: 'await using var transaction = await db.Database.BeginTransactionAsync();', t: 'الرمز صحيح: كل ما يلي إما يحدث كاملًا أو لا يحدث.', syn: ['await using', 'Transactions'] },
    { m: 'user.EmailConfirmed = true;', t: '**هذا هو «تأكيد البريد»** — حقل Identity في `AspNetUsers`. مع `RequireConfirmedAccount = true` في Program.cs، Identity لا يسمح بالدخول قبل أن يصبح true.' },
    { m: 'user.IsActive = true;', t: 'حقل خاص بمشروعنا: الحساب أصبح نشطًا. (الشركة ما زالت Pending!)' },
    { m: 'user.EmailOtpSentAt = null;', t: 'لا رمز نشط بعد الآن.' },
    { m: 'IdentityResult updated = await users.UpdateAsync(user);', t: 'حفظ التغييرات الأربعة داخل الـ Transaction.' },
    { m: 'await users.UpdateSecurityStampAsync(user);', t: '`SecurityStamp` جديد ⇒ الرمز الذي استُعمل للتو لم يعد صالحًا (لأنه مبني على الـ Stamp القديم). هكذا يصبح استعمال الرمز **مرة واحدة**.' },
    { m: 'Models.Entities.Supplier supplier = await db.Suppliers.SingleAsync(s => s.Id == user.SupplierId);', t: 'نقرأ الشركة لنكتب اسمها في الإشعار. `SingleAsync` يرمي استثناءً إن لم توجد (يجب أن توجد).', syn: ['Lambda Expressions', 'LINQ'] },
    { m: 'IList<ApplicationUser> admins = await users.GetUsersInRoleAsync(SystemRoles.Admin);', t: 'كل من لديه دور Admin يحصل على إشعار «Supplier awaiting review». هنا فقط تدخل الشركة طابور المراجعة.', syn: ['Generics'] },
    { m: 'notification.Link = "/Admin/Suppliers/Review/" + supplier.Id;', t: 'رابط صفحة مراجعة الشركة عند الـ Admin.' },
    { m: 'registered.Action = "SupplierRegistered";', t: 'سجل Audit أول: تسجيل الشركة اكتمل.' },
    { m: 'verified.Action = "EmailVerified";', t: 'سجل Audit ثانٍ: البريد تأكد.' },
    { m: 'await db.SaveChangesAsync();', t: 'INSERT للإشعارات وسجلي Audit.', syn: ['SaveChangesAsync'] },
    { m: 'await transaction.CommitAsync();', t: 'كل شيء صار نهائيًا.', syn: ['Transactions'] },
    { m: 'await signInManager.SignInAsync(user, false);', t: '**هنا تُنشأ Authentication Cookie** (`.AspNetCore.Identity.Application`). `false` = غير دائمة (تنتهي بإغلاق المتصفح). لماذا ندخله الآن؟ لأن الخطوة التالية (تسجيل الوجه أو المفتاح) تحتاج أن يعرف السيرفر من هو بأمان، والصفحة التالية عليها `[Authorize(Roles = Supplier)]`. هذه الـ Cookie بلا Claim طريقة الدخول، لذلك `SupplierApprovalGate` لن يسمح بها لـ `/Supplier` حتى لو اعتُمدت الشركة.', syn: ['await', 'Authentication Cookies'] },
    { m: 'TempData.Orange(OrangeFeedback.Popup(', t: '`TempData` يحفظ رسالة لطلب واحد تالٍ (عبر Redirect) لتظهر كنافذة «Registration complete!».' },
    { m: 'return RedirectToPage("./PendingApproval");', t: '302 إلى PendingApproval.', syn: ['RedirectToPage'] }
  ],
  vars: [
    { s: 'رمز صحيح — صف AspNetUsers', rows: [
      ['EmailConfirmed', 'false', 'true', ''],
      ['IsActive', 'false', 'true', ''],
      ['EmailOtpSentAt', '2026-11-28 10:00:00', 'NULL', ''],
      ['EmailOtpFailedAttempts', '1', '0', ''],
      ['SecurityStamp', '"Q7K2…"', '"ZP4M…"', 'الرمز القديم صار باطلًا'],
      ['Cookie', '—', '.AspNetCore.Identity.Application', 'أُنشئت الآن']
    ]},
    { s: 'رمز خاطئ', rows: [
      ['codeIsCorrect', '—', 'false', ''],
      ['EmailOtpFailedAttempts', '2', '3', 'محفوظ فورًا بـ UpdateAsync'],
      ['النتيجة', '—', 'Page() + InvalidCode', '']
    ]}
  ],
  next: 'المتصفح يطلب `GET /Identity/Account/PendingApproval` ومعه الـ Cookie الجديدة ← [[fn:Pending.OnGetAsync]].',
  fail: [
    { c: '!ModelState.IsValid', r: 'Page() بأخطاء الحقول.' },
    { c: 'user == null || user.EmailOtpSentAt == null', r: 'Page() + `InvalidCode`. لا كتابة.' },
    { c: 'expired || blocked', r: 'Page() + `InvalidCode`. لا كتابة ولا يُحتسب خطأ إضافي. الحل: Resend.' },
    { c: '!codeIsCorrect', r: '`EmailOtpFailedAttempts++` + UpdateAsync + تسجيل تحذير + Page() + `InvalidCode`.' },
    { c: '!updated.Succeeded', r: 'throw ← لا catch في هذه الدالة ← صفحة خطأ؛ `await using` يلغي الـ Transaction.' }
  ],
  viva: {
    short: 'تتحقق من رمز البريد: يجب أن يكون الحساب موردًا لم يؤكد بعد، والرمز لم يتجاوز 10 دقائق ولا 5 محاولات خاطئة، و Identity يؤكد صحته. عند النجاح نفعّل الحساب، نغيّر SecurityStamp فيبطل الرمز، نشعر الـ Admins، نسجل Audit، ثم نسجل دخوله وننقله لـ PendingApproval.',
    long: 'الرمز ليس محفوظًا في قاعدة البيانات؛ Identity يولّده من SecurityStamp والغرض "SupplierEmailOtp" ويتحقق منه بإعادة الحساب. نحن أضفنا حولها قواعدنا: وقت الإرسال في `EmailOtpSentAt` لقاعدة 10 دقائق، وعدّاد `EmailOtpFailedAttempts` لحد 5. الرمز الخاطئ يُحسب ويُحفظ فورًا. الرمز الصحيح يفتح Transaction: EmailConfirmed و IsActive يصبحان true، العداد يتصفر، ثم UpdateSecurityStampAsync يجعل الرمز المستعمل غير صالح، ثم إشعار لكل Admin وسجلي Audit، ثم Commit. بعدها SignInAsync ينشئ Cookie لأن خطوة تسجيل الوجه تحتاج مستخدمًا موثوقًا، لكن الشركة تبقى Pending فلا يدخل الـ Workspace.',
    follow: [
      { q: 'هل الرمز محفوظ كنص في قاعدة البيانات؟', a: 'لا. يُشتق من SecurityStamp. لذلك لإبطاله نغيّر الـ Stamp.' },
      { q: 'لماذا نسجل دخوله قبل موافقة الـ Admin؟', a: 'ليتمكن من تسجيل وجهه أو مفتاحه بأمان في PendingApproval. الـ Middleware `SupplierApprovalGate` يمنعه من كل ما سوى ذلك حتى الاعتماد.' },
      { q: 'ماذا يحدث بعد 5 محاولات خاطئة؟', a: 'كل محاولة تُرفض بالرسالة نفسها. يمكنه طلب رمز جديد بعد 10 دقائق من آخر إرسال (قاعدة `stillBlocked` في Resend) فيتصفر العداد.' }
    ]
  }
});

OA_DOC('Verify.OnPostResendAsync', {
  idea: 'يرسل رمزًا جديدًا. يحترم انتظار دقيقة بين الرموز، وانتظار 10 دقائق بعد 5 أخطاء. يغيّر SecurityStamp (فيبطل الرمز السابق) ويصفّر العداد داخل Transaction، ولا يثبّت ذلك إلا إذا نجح البريد.',
  callers: 'النموذج الثاني في `VerifyEmail.cshtml`: `<form method="post" asp-page-handler="Resend">` → `?handler=Resend` → ASP.NET Core يختار `OnPost` + `Resend` + `Async`.',
  notes: [
    { m: 'public async Task<IActionResult> OnPostResendAsync(string email)', t: 'اسم الـ Handler: `OnPost` + **Resend** + `Async`. المعامل `email` يأتي من الحقل المخفي `<input type="hidden" name="email">`.', syn: ['Razor Pages Handlers'] },
    { m: 'ModelState.Clear();', t: 'هذا النموذج لا يرسل `Input.Code`، فستظهر أخطاء [Required] بلا معنى؛ نمسحها.' },
    { m: 'return RedirectToPage(new { email = email });', n: 1, t: '**Post/Redirect/Get**: نعيد التوجيه إلى الصفحة نفسها بـ GET، فإذا ضغط المستخدم Refresh لا يُعاد إرسال POST.', syn: ['RedirectToPage'] },
    { m: 'bool tooSoon = elapsed < TimeSpan.FromMinutes(1);', t: 'أقل من دقيقة منذ آخر رمز ⇒ لا رمز جديد (حماية من إغراق البريد).' },
    { m: 'bool stillBlocked = user.EmailOtpFailedAttempts >= 5 && elapsed < TimeSpan.FromMinutes(10);', t: 'بعد 5 أخطاء يجب الانتظار 10 دقائق من آخر إرسال قبل رمز جديد.', syn: ['&&'] },
    { m: 'TempData["Notice"] = ResendNotice;', n: 2, t: 'نفس الرسالة حتى عند الرفض، فلا يعرف المستخدم السبب الدقيق.' },
    { m: 'IdentityResult stamped = await users.UpdateSecurityStampAsync(user);', t: 'الـ Stamp الجديد يبطل الرمز السابق.' },
    { m: 'user.EmailOtpFailedAttempts = 0;', t: 'بداية جديدة للعداد مع الرمز الجديد.' },
    { m: 'string code = await users.GenerateUserTokenAsync(user, TokenOptions.DefaultEmailProvider, Purpose);', t: 'رمز جديد بنفس الـ Purpose، مبني على الـ Stamp الجديد.' },
    { m: 'await transaction.CommitAsync();', t: 'Commit **بعد** نجاح الإرسال.', syn: ['Transactions'] },
    { m: 'await transaction.RollbackAsync();', t: 'فشل البريد ⇒ نلغي الـ Stamp الجديد ⇒ **الرمز السابق يبقى صالحًا**. تصميم مدروس: المستخدم لا يخسر رمزه بسبب عطل البريد.', syn: ['Transactions'] }
  ],
  fail: [
    { c: 'string.IsNullOrWhiteSpace(email)', r: 'Page() بلا شيء.' },
    { c: 'user == null', r: 'Redirect + الرسالة العامة.' },
    { c: 'tooSoon || stillBlocked', r: 'Redirect + الرسالة العامة. لا رمز.' },
    { c: 'فشل SendEmailAsync', r: 'Rollback (يبقى الرمز القديم صالحًا) + "Could not send a new code" + Page().' }
  ],
  viva: { short: 'إعادة الإرسال تحترم دقيقة انتظار و10 دقائق بعد 5 أخطاء، تغيّر SecurityStamp فيبطل الرمز القديم، ولا تثبت التغيير إلا إذا نجح البريد؛ وإن فشل يبقى الرمز القديم صالحًا.' }
});

OA_DOC('Verify.FindPendingSupplierAsync', {
  idea: 'تعيد الحساب فقط إن كان «مورّدًا ينتظر تأكيد البريد». أي حساب آخر (موظف، أو مورد أكّد سابقًا) يُعامل كأنه غير موجود.',
  notes: [
    { m: 'if (user == null || user.SupplierId == null || user.EmailConfirmed)', t: 'ثلاثة أسباب للرفض بـ `||`. ترتيب Short-circuit يحمي من null.', syn: ['||', 'Short-circuit'] },
    { m: 'return user;', t: 'النوع المعاد `Task<ApplicationUser?>`: إما الحساب أو null.', syn: ['Task<T>', '?'] }
  ]
});

OA_DOC('VerifyView.Forms', {
  idea: 'نموذجان في الصفحة: الأول يرسل البريد والرمز إلى `OnPostAsync`، والثاني (Resend) يرسل البريد فقط إلى `OnPostResendAsync`.',
  notes: [
    { m: '<input asp-for="Input.Code" type="text" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" />', t: '`autocomplete="one-time-code"` يسمح للهاتف باقتراح الرمز من الرسائل. `pattern` و `maxlength` للراحة فقط؛ التحقق الحقيقي على السيرفر.' },
    { m: '<form method="post" asp-page-handler="Resend">', t: '`asp-page-handler="Resend"` يضيف `?handler=Resend` إلى عنوان الإرسال.', syn: ['Razor Pages Handlers'] },
    { m: '<input type="hidden" name="email" value="@Model.Input.Email" />', t: 'البريد ينتقل في حقل مخفي إلى المعامل `string email`.' }
  ]
});
