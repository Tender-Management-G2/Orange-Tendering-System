// Execution Simulator scenarios. Each step = a real line ({fn, m}) + what happens there, with made-up values.
(function () {
  var list = window.OA_CONTENT.scenarios;
  function S(fn, m, side, say, x) { var s = { fn: fn, m: m, side: side, say: say }; if (x) for (var k in x) s[k] = x[k]; return s; }
  function add(id, group, title, ok, steps) { list.push({ id: id, group: group, title: title, ok: ok, steps: steps }); }
  var R = 'Register.OnPostAsync';

  // ------------------------------------------------------------------ Registration
  function regStart() {
    return [
      S('regjs.onRegistrationSubmit', "var response = await fetch(form.action || location.href", 'client', 'المتصفح يرسل كل الحقول والملفات بـ `fetch` (`multipart/form-data`) ومعها Anti-Forgery Token.', { req: 'POST /Identity/Account/Register\nmultipart/form-data\nInput.FullName=Sara Ali · Input.Email=sara@acme.jo\nInput.Password=•••••••• · Input.CompanyName=Acme Trading\nInput.RegistrationNumber=CR-77881 · …\nCommercialRegistrationCertificate=cr.pdf\nLegalDocuments=license.pdf\n__RequestVerificationToken=CfDJ8…', cookie: [] }),
      S(R, 'public async Task<IActionResult> OnPostAsync()', 'server', 'قبل هذا السطر: ASP.NET Core أنشأ `RegisterModel` (DI)، وملأ `Input` والملفات (Model Binding)، وطبّق الـ Attributes. الآن يبدأ الـ Handler.', { vars: { 'Input.Email': '"sara@acme.jo"', 'Input.Category': '"IT"', 'ModelState.IsValid (attributes)': 'true' } }),
      S(R, 'ApplicationUser? pending = await users.FindByEmailAsync(Input.Email.Trim());', 'db', 'هل هذا شخص سجّل سابقًا ولم يؤكد؟ Identity يقرأ `AspNetUsers`.', { vars: { pending: 'null' } }),
      S(R, 'List<IFormFile> allFiles = AllUploadedFiles();', 'server', 'جمع الملفات في قائمة واحدة.', { vars: { 'allFiles.Count': '2' } })
    ];
  }
  function regChecksOk() {
    return [
      S('Storage.IsAllowed', 'return ContentType(header, ext) != null;', 'server', 'أول 8 بايتات = `%PDF-` والامتداد .pdf والحجم < 10MB ⇒ مقبول.', { vars: { 'IsAllowed(file)': 'true' } }),
      S(R, 'if (!ModelState.IsValid)', 'server', 'لا أخطاء ⇒ نكمل.', { vars: { 'ModelState.IsValid': 'true' } }),
      S(R, 'bool companyExists = await db.Suppliers.AnyAsync(s => s.RegistrationNumber == registrationNumber);', 'db', 'Illustrative SQL: `SELECT CASE WHEN EXISTS(SELECT 1 FROM Suppliers WHERE RegistrationNumber=@p) …`', { vars: { existingUser: 'null', companyExists: 'false' } })
    ];
  }
  function regTxStart() {
    return [
      S(R, 'await using var transaction = await db.Database.BeginTransactionAsync();', 'db', 'Transaction مفتوحة. كل ما يلي على نفس `db`.', { db: [['Transaction', 'BEGIN TRANSACTION (uncommitted rows are shown in blue)', 'chg']], vars: { savedPaths: '[]', committed: 'false' } }),
      S(R, 'db.Suppliers.Add(supplier);', 'server', '`Add` في الذاكرة فقط — لا SQL بعد.', { vars: { 'supplier.Status': 'Pending', 'supplier.Id': '0' } }),
      S(R, 'await db.SaveChangesAsync();   // INSERT Suppliers (gives supplier.Id)', 'db', 'INSERT داخل الـ Transaction؛ SQL Server يعيد Id.', { db: [['Suppliers', 'Id=42 · Acme Trading · CR-77881 · Status=Pending', 'tx']], vars: { 'supplier.Id': '42' } }),
      S(R, 'user.SupplierId = supplier.Id;', 'server', 'الربط بين الحساب والشركة.', { vars: { 'user.SupplierId': '42', 'user.IsActive': 'false' } }),
      S(R, 'IdentityResult created = await users.CreateAsync(user, Input.Password);', 'db', 'Identity: قواعد كلمة المرور + Hash + INSERT AspNetUsers (نفس الـ DbContext ⇒ داخل الـ Transaction).', { db: [['AspNetUsers', 'Id=3f2a… · sara@acme.jo · PasswordHash=AQAAAAIA… · EmailConfirmed=0 · IsActive=0 · SupplierId=42', 'tx']], vars: { 'created.Succeeded': 'true', 'user.Id': '"3f2a…"' } }),
      S(R, 'IdentityResult assigned = await users.AddToRoleAsync(user, SystemRoles.Supplier);', 'db', 'INSERT AspNetUserRoles.', { db: [['AspNetUserRoles', '(3f2a…, Supplier)', 'tx']], vars: { 'assigned.Succeeded': 'true' } }),
      S('Register.SaveDocumentAsync', 'var stored = await SupplierDocumentStorage.SaveAsync(file, environment.ContentRootPath);', 'server', 'الملف يُكتب على القرص الآن (خارج الـ Transaction!) ويُضاف مساره إلى `savedPaths`.', { db: [['File system', 'App_Data/SupplierDocuments/9c1e….pdf', 'new'], ['File system', 'App_Data/SupplierDocuments/5ab0….pdf', 'new']], vars: { savedPaths: '[9c1e….pdf, 5ab0….pdf]' } }),
      S('Register.SaveDocumentAsync', 'db.Documents.Add(document);', 'server', 'صف Document في الذاكرة.')
    ];
  }
  function regCatch(ex, msg) {
    return [
      S(R, 'catch (Exception exception)', 'server', 'القفز إلى catch.', { vars: { exception: ex } }),
      S(R, 'if (!IsExpectedRegistrationError(exception))', 'server', '`' + ex + '` من الأنواع المتوقعة ⇒ لا `throw;`.', { vars: { expected: 'true' } }),
      S(R, 'await transaction.RollbackAsync();', 'db', 'ROLLBACK: كل صفوف SQL داخل الـ Transaction تُلغى.', { n: 2, rollback: true }),
      S(R, 'ModelState.AddModelError(string.Empty, RegistrationErrorMessage(exception));', 'server', 'رسالة للمستخدم: ' + msg),
      S(R, 'System.IO.File.Delete(path);', 'server', '`finally` (يعمل حتى بعد return): `committed == false` ⇒ حذف كل الملفات المحفوظة.', { db: [['File system', '9c1e', 'gone'], ['File system', '5ab0', 'gone']] }),
      S(R, 'return Page();', 'server', 'الصفحة تُعرض بالرسالة. لا أثر في قاعدة البيانات ولا على القرص.', { n: 4, res: '200 OK (Register page + error message)', end: 'التنفيذ انتهى بـ `return Page()`.' })
    ];
  }
  add('reg-ok', 'reg', 'تسجيل ناجح', true, regStart().concat(regChecksOk(), regTxStart(), [
    S(R, 'await db.SaveChangesAsync();   // INSERT Documents + AuditLogs', 'db', 'SaveChanges #2: Documents + AuditLogs، ما زلنا داخل الـ Transaction.', { db: [['Documents', 'Id=310 · SupplierId=42 · CommercialRegistration · 9c1e….pdf', 'tx'], ['Documents', 'Id=311 · SupplierId=42 · BusinessLicense · 5ab0….pdf', 'tx'], ['AuditLogs', 'SupplierRegistrationStarted · Supplier · 42', 'tx']] }),
    S(R, 'string code = await users.GenerateUserTokenAsync(user, TokenOptions.DefaultEmailProvider, "SupplierEmailOtp");', 'db', 'Identity يحسب الرمز من SecurityStamp + Purpose. **لا يُحفظ**.', { vars: { code: '"482913"' } }),
    S(R, 'await emailSender.SendEmailAsync(email, "Verify your supplier email",', 'service', 'SmtpEmailSender (MailKit) يرسل البريد (في المحاكاة لا شيء يُرسل).', { to: 'service', call: 'SMTP' }),
    S(R, 'await transaction.CommitAsync();', 'db', 'COMMIT: الآن فقط صارت كل الصفوف نهائية.', { commit: true, db: [['Transaction', 'COMMIT', 'new']] }),
    S(R, 'committed = true;', 'server', '`finally` لن يحذف الملفات.', { vars: { committed: 'true' } }),
    S(R, 'return RedirectToPage("./VerifyEmail", new { email = email });', 'server', '302 إلى صفحة التحقق.', { res: '302 Found\nLocation: /Identity/Account/VerifyEmail?email=sara%40acme.jo' }),
    S('regjs.onRegistrationSubmit', 'location.assign(response.url);', 'client', '`fetch` تبع التحويل ⇒ `response.redirected` ⇒ المتصفح ينتقل.', { end: 'المورد في صفحة VerifyEmail ومعه رمز في بريده.' })
  ]));
  add('reg-dup', 'reg', 'بريد مكرر', false, regStart().concat([
    S('Storage.IsAllowed', 'return ContentType(header, ext) != null;', 'server', 'الملفات سليمة.'),
    S(R, 'if (!ModelState.IsValid)', 'server', 'لا أخطاء حقول.'),
    S(R, 'ApplicationUser? existingUser = await users.FindByEmailAsync(email);', 'db', 'يوجد حساب بهذا البريد مسبقًا.', { vars: { existingUser: 'ApplicationUser { Email="sara@acme.jo", EmailConfirmed=true }' } }),
    S(R, '"An account or company with these details already exists.', 'server', 'رسالة عامة (لا تقول هل البريد أم السجل).'),
    S(R, 'return Page();', 'server', 'لا Transaction فُتحت، لا كتابة.', { n: 2, res: '200 OK (Register page + "An account or company…")', end: 'توقف قبل أي كتابة.' })
  ]));
  add('reg-badfile', 'reg', 'مستند غير صالح', false, regStart().concat([
    S('Storage.IsAllowed', 'return ContentType(header, ext) != null;', 'server', 'الملف `license.pdf` أول بايتاته `4D 5A` (ملف تنفيذي) وليست `%PDF-` ⇒ false.', { vars: { 'IsAllowed(file)': 'false' } }),
    S(R, 'ModelState.AddModelError(nameof(LegalDocuments), "Documents must be PDF, PNG, or JPEG files of at most 10 MB each.");', 'server', 'خطأ مربوط بحقل المستندات.', { vars: { 'ModelState.IsValid': 'false' } }),
    S(R, 'if (!ModelState.IsValid)', 'server', 'يوجد خطأ.'),
    S(R, 'return Page();', 'server', 'عرض الخطأ تحت الحقل.', { n: 1, res: '200 OK (Register page + "Documents must be PDF, PNG, or JPEG…")', end: 'لا قاعدة بيانات، لا ملفات.' })
  ]));
  add('reg-dbfail', 'reg', 'فشل حفظ (DbUpdateException)', false, regStart().concat(regChecksOk(), regTxStart(), [
    S(R, 'await db.SaveChangesAsync();   // INSERT Documents + AuditLogs', 'db', 'SQL Server يرفض الحفظ (مثلًا انقطاع أو قيد) ⇒ `DbUpdateException`.', { vars: { exception: 'DbUpdateException' } })
  ], regCatch('DbUpdateException', '"Registration could not be completed. Check the application log and try again."')));
  add('reg-smtp', 'reg', 'فشل إرسال OTP (SMTP)', false, regStart().concat(regChecksOk(), regTxStart(), [
    S(R, 'await db.SaveChangesAsync();   // INSERT Documents + AuditLogs', 'db', 'Documents + AuditLogs داخل الـ Transaction.', { db: [['Documents', 'Id=310 · 9c1e….pdf', 'tx'], ['AuditLogs', 'SupplierRegistrationStarted', 'tx']] }),
    S(R, 'string code = await users.GenerateUserTokenAsync(user, TokenOptions.DefaultEmailProvider, "SupplierEmailOtp");', 'db', 'رمز جاهز.', { vars: { code: '"482913"' } }),
    S(R, 'await emailSender.SendEmailAsync(email, "Verify your supplier email",', 'service', 'خادم SMTP لا يرد ⇒ `SmtpEmailSender` يحول الخطأ إلى `SmtpException`.', { vars: { exception: 'SmtpException(GeneralFailure)' } }),
    S(R, 'logger.LogWarning("Supplier email delivery failed with SMTP status {Status}.", ((System.Net.Mail.SmtpException)exception).StatusCode);', 'server', 'تسجيل الحالة فقط (بدون محتوى البريد).')
  ], regCatch('SmtpException', '"Email delivery failed. Check the SMTP service settings and try again."')));

  // ------------------------------------------------------------------ Email OTP
  var V = 'Verify.OnPostAsync';
  function otpStart(user) {
    return [
      S('VerifyView.Forms', '<form method="post" asp-page="./VerifyEmail">', 'client', 'نموذج HTML عادي (ليس fetch).', { req: 'POST /Identity/Account/VerifyEmail\nInput.Email=sara@acme.jo&Input.Code=482913\n__RequestVerificationToken=CfDJ8…' }),
      S(V, 'if (!ModelState.IsValid)', 'server', 'البريد صالح والرمز 6 أرقام.'),
      S(V, 'ApplicationUser? user = await FindPendingSupplierAsync();', 'db', 'مورد لم يؤكد بريده.', { vars: { user: user } })
    ];
  }
  add('otp-ok', 'otp', 'رمز صحيح', true, otpStart('ApplicationUser { EmailConfirmed=false, EmailOtpSentAt=10:00, EmailOtpFailedAttempts=0 }').concat([
    S(V, 'bool expired = DateTime.UtcNow - user.EmailOtpSentAt.Value > TimeSpan.FromMinutes(10);', 'server', 'الآن 10:04 ⇒ 4 دقائق.', { vars: { expired: 'false' } }),
    S(V, 'bool blocked = user.EmailOtpFailedAttempts >= 5;', 'server', '', { vars: { blocked: 'false' } }),
    S(V, 'bool codeIsCorrect = await users.VerifyUserTokenAsync(user, TokenOptions.DefaultEmailProvider, Purpose, Input.Code);', 'db', 'Identity يعيد حساب الرمز ويقارن.', { vars: { codeIsCorrect: 'true' } }),
    S(V, 'await using var transaction = await db.Database.BeginTransactionAsync();', 'db', 'Transaction.'),
    S(V, 'user.EmailConfirmed = true;', 'server', 'تأكيد البريد + تفعيل الحساب + مسح حالة الرمز.', { vars: { 'user.EmailConfirmed': 'true', 'user.IsActive': 'true', 'user.EmailOtpSentAt': 'null', 'user.EmailOtpFailedAttempts': '0' } }),
    S(V, 'IdentityResult updated = await users.UpdateAsync(user);', 'db', 'UPDATE AspNetUsers.', { db: [['AspNetUsers', 'EmailConfirmed=1 · IsActive=1 · EmailOtpSentAt=NULL · Attempts=0', 'tx']] }),
    S(V, 'await users.UpdateSecurityStampAsync(user);', 'db', 'SecurityStamp جديد ⇒ الرمز 482913 لم يعد صالحًا.', { db: [['AspNetUsers', 'SecurityStamp Q7K2… → ZP4M…', 'tx']] }),
    S(V, 'IList<ApplicationUser> admins = await users.GetUsersInRoleAsync(SystemRoles.Admin);', 'db', 'كل الـ Admins.', { vars: { 'admins.Count': '2' } }),
    S(V, 'db.Notifications.Add(notification);', 'server', 'إشعار لكل Admin.', { db: [['Notifications', 'admin#1 · "Supplier awaiting review" · /Admin/Suppliers/Review/42', 'tx'], ['Notifications', 'admin#2 · …', 'tx']] }),
    S(V, 'await db.SaveChangesAsync();', 'db', 'Notifications + AuditLogs.', { db: [['AuditLogs', 'SupplierRegistered · Supplier · 42', 'tx'], ['AuditLogs', 'EmailVerified · ApplicationUser · 3f2a…', 'tx']] }),
    S(V, 'await transaction.CommitAsync();', 'db', 'نهائي.', { commit: true }),
    S(V, 'await signInManager.SignInAsync(user, false);', 'db', '**هنا تُنشأ Cookie الدخول** (بلا Claim طريقة).', { cookie: [['auth', '.AspNetCore.Identity.Application (Supplier role, no method claim)']] }),
    S(V, 'return RedirectToPage("./PendingApproval");', 'server', '302.', { res: '302 Found\nLocation: /Identity/Account/PendingApproval\nSet-Cookie: .AspNetCore.Identity.Application=CfDJ8…; HttpOnly; Secure; SameSite=Lax', end: 'البريد مؤكد ومسجّل الدخول، والشركة ما زالت Pending.' })
  ]));
  add('otp-wrong', 'otp', 'رمز خاطئ', false, otpStart('ApplicationUser { EmailOtpSentAt=10:00, EmailOtpFailedAttempts=1 }').concat([
    S(V, 'bool expired = DateTime.UtcNow - user.EmailOtpSentAt.Value > TimeSpan.FromMinutes(10);', 'server', '', { vars: { expired: 'false' } }),
    S(V, 'bool blocked = user.EmailOtpFailedAttempts >= 5;', 'server', '1 < 5.', { vars: { blocked: 'false' } }),
    S(V, 'bool codeIsCorrect = await users.VerifyUserTokenAsync(user, TokenOptions.DefaultEmailProvider, Purpose, Input.Code);', 'db', 'المستخدم كتب 482931 ⇒ false.', { vars: { codeIsCorrect: 'false' } }),
    S(V, 'user.EmailOtpFailedAttempts++;', 'server', '1 ⇒ 2.', { vars: { 'user.EmailOtpFailedAttempts': '2' } }),
    S(V, 'await users.UpdateAsync(user);', 'db', 'محفوظ فورًا (بلا Transaction).', { n: 1, db: [['AspNetUsers', 'EmailOtpFailedAttempts=2', 'chg']] }),
    S(V, 'ModelState.AddModelError(string.Empty, InvalidCode);', 'server', 'رسالة عامة.', { n: 3 }),
    S(V, 'return Page();', 'server', '', { n: 4, res: '200 OK (VerifyEmail + "The code is invalid or expired…")', end: 'يستطيع المحاولة مرة أخرى (حتى 5).' })
  ]));
  add('otp-expired', 'otp', 'رمز منتهٍ', false, otpStart('ApplicationUser { EmailOtpSentAt=10:00, EmailOtpFailedAttempts=0 }').concat([
    S(V, 'bool expired = DateTime.UtcNow - user.EmailOtpSentAt.Value > TimeSpan.FromMinutes(10);', 'server', 'الآن 10:12 ⇒ 12 دقيقة > 10.', { vars: { expired: 'true' } }),
    S(V, 'bool blocked = user.EmailOtpFailedAttempts >= 5;', 'server', '', { vars: { blocked: 'false' } }),
    S(V, 'ModelState.AddModelError(string.Empty, InvalidCode);', 'server', 'نفس الرسالة. **لا يُستدعى Identity ولا يُحتسب خطأ**.', { n: 2 }),
    S(V, 'return Page();', 'server', '', { n: 3, res: '200 OK (VerifyEmail + "The code is invalid or expired…")', end: 'الحل: Send a new code (Resend).' })
  ]));
  add('otp-blocked', 'otp', 'تجاوز المحاولات (5)', false, otpStart('ApplicationUser { EmailOtpSentAt=10:00, EmailOtpFailedAttempts=5 }').concat([
    S(V, 'bool expired = DateTime.UtcNow - user.EmailOtpSentAt.Value > TimeSpan.FromMinutes(10);', 'server', '10:05.', { vars: { expired: 'false' } }),
    S(V, 'bool blocked = user.EmailOtpFailedAttempts >= 5;', 'server', '5 ≥ 5.', { vars: { blocked: 'true' } }),
    S(V, 'ModelState.AddModelError(string.Empty, InvalidCode);', 'server', 'حتى الرمز الصحيح يُرفض الآن.', { n: 2 }),
    S(V, 'return Page();', 'server', '', { n: 3, res: '200 OK (VerifyEmail + "The code is invalid or expired…")' }),
    S('Verify.OnPostResendAsync', 'bool stillBlocked = user.EmailOtpFailedAttempts >= 5 && elapsed < TimeSpan.FromMinutes(10);', 'server', 'وإن طلب Resend الآن: `stillBlocked = true` (5 دقائق فقط) ⇒ لا رمز. بعد 10:10 يُسمح برمز جديد ويتصفر العداد.', { end: 'الحظر ينتهي بعد 10 دقائق من آخر إرسال.' })
  ]));

  // ------------------------------------------------------------------ Face enrollment
  var B = 'bio.enrollFace', RF = 'bio.runFaceCheck', CAP = 'bio.captureFaceSamples';
  function enrollStart() {
    return [
      S('PendingView.Panel', '<button id="btnFaceEnroll" type="button"', 'client', 'المورد على PendingApproval يضغط «Start face enrollment». `setUpBiometricButtons` ربط الزر بـ `enrollFace`.', { cookie: [['auth', '.AspNetCore.Identity.Application (from VerifyEmail)']] }),
      S(B, 'var password = enrollmentPassword();', 'client', 'كلمة المرور من `#bioPassword`.', { vars: { password: '"••••••••"' } }),
      S(B, 'var replace = true;', 'client', 'لا يوجد `#faceReplace` في هذه الصفحة ⇒ true.', { vars: { replace: 'true' } }),
      S(B, "await runFaceCheck('/Biometrics/FaceEnrollChallenge', { password: password }, '/Biometrics/FaceEnroll', { replace: replace });", 'client', 'الدالة العامة بعناوين التسجيل.'),
      S(RF, 'var challenge = await postJson(challengeUrl, challengeBody);', 'client', 'الـ Token أولًا (قبل الكاميرا).'),
      S('bio.postJson', "headers: { 'Content-Type': 'application/json', 'RequestVerificationToken': getAntiForgeryToken() },", 'client', 'JSON + Anti-Forgery + Cookie.', { req: 'POST /Biometrics/FaceEnrollChallenge\nContent-Type: application/json\nRequestVerificationToken: CfDJ8…\nCookie: .AspNetCore.Identity.Application=…\n{"password":"••••••••"}' }),
      S('Ctl.FaceEnrollChallenge', 'ApplicationUser? user = await users.GetUserAsync(User);', 'server', '`[ValidateAntiForgeryToken]` نجح. الحساب من الـ Cookie.', { vars: { user: 'ApplicationUser { Id="3f2a…", SupplierId=42 }' } }),
      S('Ctl.PasswordConfirmedAsync', 'if (!await signIn.EnrollmentAllowedAsync(user))', 'service', 'نشط، مؤكد، غير مقفل، الشركة Pending ⇒ مسموح.', { vars: { EnrollmentAllowed: 'true' }, to: 'service', call: 'EnrollmentAllowedAsync' })
    ];
  }
  function enrollChallengeOk() {
    return [
      S('Ctl.PasswordConfirmedAsync', 'return await signIn.CheckPasswordAsync(user, password);', 'db', '`CheckPasswordSignInAsync(…, true)` ⇒ صحيحة.', { vars: { PasswordConfirmed: 'true' } }),
      S('Ctl.FaceEnrollChallenge', 'return Json(faces.CreateChallenge(FaceService.EnrollPurpose, user.Id));', 'server', 'Token لمرة واحدة في الذاكرة.', { db: [['Server memory', 'bio:challenge:q3Zk… { face-enroll, 3f2a…, +90s }', 'new']], res: '200 OK\n{"token":"q3Zk…","expiresInSeconds":90}' }),
      S(RF, 'await startCamera(video);', 'client', 'الآن فقط تُفتح الكاميرا.', { vars: { 'challenge.token': '"q3Zk…"' } }),
      S('bio.startCamera', 'stream = await navigator.mediaDevices.getUserMedia({', 'client', 'المتصفح يطلب الإذن؛ المستخدم يوافق.', { vars: { activeCameraStream: 'MediaStream' } }),
      S(RF, 'await loadFaceModels(); // usually already loaded in the background', 'client', 'النماذج محمّلة مسبقًا.')
    ];
  }
  function captureOk(n) {
    return [
      S(CAP, 'var faces = await faceapi.detectAllFaces(canvas, detector).withFaceLandmarks().withFaceDescriptors();', 'client', 'face-api.js: وجه واحد بعرض 168px.', { vars: { 'faces.length': '1', 'face.detection.box.width': '168' } }),
      S(CAP, 'samples.push({ t: Math.round(heldFor), v: Array.from(face.descriptor) });', 'client', 'عينة كل 700ms.', { vars: { 'samples.length': String(n || 11), heldFor: '7016' } }),
      S(CAP, 'return { descriptors: samples };', 'client', '7 ثوانٍ و ≥ 3 عينات.'),
      S(RF, 'var body = { token: challenge.token, descriptors: capture.descriptors };', 'client', 'بناء الجسم + `replace`.', { vars: { body: '{ token, descriptors[' + (n || 11) + '], replace: true }' } })
    ];
  }
  function enrollSubmit() {
    return [
      S(RF, 'var result = await postJson(submitUrl, body);', 'client', 'الإرسال.', { req: 'POST /Biometrics/FaceEnroll\n{"token":"q3Zk…","descriptors":[{"t":0,"v":[-0.081,0.122,…128]},…11],"replace":true}' }),
      S('Ctl.FaceEnroll', 'if (user == null || !await signIn.EnrollmentAllowedAsync(user))', 'server', 'إعادة فحص الأهلية.'),
      S('Ctl.FaceEnroll', 'BiometricResult result = await faces.EnrollAsync(user, submission);', 'server', 'إلى الخدمة.', { to: 'service', call: 'EnrollAsync' })
    ];
  }
  add('enroll-ok', 'enroll', 'تسجيل ناجح', true, enrollStart().concat(enrollChallengeOk(), captureOk(), enrollSubmit(), [
    S('Face.EnrollAsync', 'ChallengeEntry? entry = challenges.Consume(submission.Token, EnrollPurpose);', 'service', 'Token صالح لنفس الحساب ⇒ يُحذف (مرة واحدة).', { db: [['Server memory', 'q3Zk', 'gone']], vars: { 'entry.UserId': '"3f2a…"' } }),
    S('Face.EnrollAsync', 'string? problem = CheckSamples(submission.Descriptors);', 'service', '11 عينة، 128 رقمًا، 7016ms، أكبر مسافة 0.31 (≤ 0.55، ≠ 0).', { vars: { problem: 'null' } }),
    S('Face.EnrollAsync', 'List<FaceDescriptorSample> samples = PickSpreadSamples(submission.Descriptors, SamplesStored);', 'service', 'الفهارس 0,1,2,4,5,7,8,10.', { vars: { 'samples.Count': '8', existing: '0 (Replace)' } }),
    S('Face.EnrollAsync', 'await using var transaction = await db.Database.BeginTransactionAsync();', 'db', 'Transaction.'),
    S('Face.EnrollAsync', 'await RemoveTemplatesAsync(user.Id);', 'db', '`Replace = true` ⇒ DELETE القديم (لا يوجد في أول تسجيل).'),
    S('Face.EnrollAsync', 'template.ProtectedTemplate = protector.Protect(ToBytes(sample.V));', 'service', '128 float ⇒ 512 byte ⇒ Protect ⇒ bytes مشفرة.', { vars: { 'ToBytes(sample.V).Length': '512', ProtectedTemplate: '0x09F0C1E8… (encrypted)' } }),
    S('Face.EnrollAsync', 'await db.SaveChangesAsync();', 'db', 'INSERT 8 صفوف.', { db: [['FaceTemplates', 'Id=1009..1016 · UserId=3f2a… · ProtectedTemplate=0x09F0… · CreatedAt=10:20', 'tx']] }),
    S('Face.EnrollAsync', 'await transaction.CommitAsync();', 'db', 'نهائي.', { commit: true }),
    S('Ctl.FaceEnroll', 'await signIn.AuditAsync(user.Id, "BiometricEnroll", "face", Ip(), null);', 'db', 'INSERT مباشر في AuditLogs (بلا بيانات وجه).', { db: [['AuditLogs', 'BiometricEnroll · {"method":"face","detail":null,"ip":"127.0.0.1"}', 'new']] }),
    S('Ctl.FaceEnroll', 'return Json(new { succeeded = true });', 'server', '', { res: '200 OK\n{"succeeded":true}' }),
    S(B, "var nextUrl = root.getAttribute('data-enrolled-url');", 'client', '"Face registered successfully." ثم الوجهة.', { vars: { nextUrl: '"/Identity/Account/PendingApproval?handler=Enrolled"' } }),
    S(B, 'setTimeout(function () { window.location.href = nextUrl; }, delay);', 'client', 'بعد 1750ms ⇒ OnGetEnrolledAsync ⇒ SignOut ⇒ Login.', { end: 'الوجه مسجل (8 قوالب مشفرة).' })
  ]));
  add('enroll-pwd', 'enroll', 'كلمة مرور خاطئة', false, enrollStart().concat([
    S('Ctl.PasswordConfirmedAsync', 'return await signIn.CheckPasswordAsync(user, password);', 'db', 'خاطئة ⇒ false، و Identity يزيد `AccessFailedCount`.', { vars: { PasswordConfirmed: 'false' }, db: [['AspNetUsers', 'AccessFailedCount 0 → 1', 'chg']] }),
    S('Ctl.FaceEnrollChallenge', 'return Unauthorized(new { error = "The password is not correct." });', 'server', '401.', { res: '401 Unauthorized\n{"error":"The password is not correct."}' }),
    S('bio.postJson', 'throw error;', 'client', '`response.ok = false` ⇒ Error برسالة السيرفر.'),
    S(B, "showBiometricError(error, 'face');", 'client', 'رسالة حمراء.', { end: '**الكاميرا لم تُفتح أبدًا.** 5 أخطاء ⇒ قفل الحساب 15 دقيقة.' })
  ]));
  add('enroll-camera', 'enroll', 'رفض الكاميرا', false, enrollStart().concat([
    S('Ctl.PasswordConfirmedAsync', 'return await signIn.CheckPasswordAsync(user, password);', 'db', 'صحيحة.'),
    S('Ctl.FaceEnrollChallenge', 'return Json(faces.CreateChallenge(FaceService.EnrollPurpose, user.Id));', 'server', '', { db: [['Server memory', 'bio:challenge:q3Zk… { face-enroll, +90s }', 'new']], res: '200 OK\n{"token":"q3Zk…","expiresInSeconds":90}' }),
    S('bio.startCamera', 'stream = await navigator.mediaDevices.getUserMedia({', 'client', 'المستخدم ضغط «Block».'),
    S('bio.startCamera', "if (e.name === 'NotAllowedError' || e.name === 'PermissionDeniedError') {", 'client', '`NotAllowedError`.', { vars: { 'problem.code': '"cameraDenied"' } }),
    S('bio.startCamera', 'throw problem;', 'client', '"Camera access was denied. Allow this site to use the camera, then try again."'),
    S(B, "showBiometricError(error, 'face');", 'client', '', { end: 'لا طلب FaceEnroll. الـ Token غير المستعمل ينتهي وحده بعد 90 ثانية.' })
  ]));
  add('enroll-noface', 'enroll', 'عدم اكتشاف وجه', false, enrollStart().concat(enrollChallengeOk(), [
    S(CAP, 'var faces = await faceapi.detectAllFaces(canvas, detector).withFaceLandmarks().withFaceDescriptors();', 'client', 'الغرفة مظلمة: 0 وجوه.', { vars: { 'faces.length': '0' } }),
    S(CAP, 'if (timeWithoutFace > 1500) {', 'client', 'بعد 1.5s: الكاشف الحساس (512، 0.3).', { vars: { detector: 'sensitive' } }),
    S(CAP, 'if (timeWithoutFace > 5000 && !triedCpu) {', 'client', 'بعد 5s: تجربة CPU مرة واحدة.', { vars: { triedCpu: 'true' } }),
    S(CAP, 'captureStartTime = null;', 'client', 'كل إطار بلا وجه يعيد الثبات.', { n: 2, vars: { 'samples.length': '0' } }),
    S(CAP, "var noFace = new Error('No face detected.", 'client', 'مرت 40 ثانية.'),
    S(CAP, 'throw noFace;', 'client', '`code = "noFace"`.'),
    S(RF, 'stopCamera(video);', 'client', '`finally` يطفئ الكاميرا.', { n: 3 }),
    S(B, "showBiometricError(error, 'face');", 'client', '"No face detected. Make sure your face is well lit…"', { end: 'لا طلب FaceEnroll.' })
  ]));
  add('enroll-multi', 'enroll', 'عدة وجوه', true, enrollStart().concat(enrollChallengeOk(), [
    S(CAP, 'samples.push({ t: Math.round(heldFor), v: Array.from(face.descriptor) });', 'client', 'بدأ الثبات: 5 عينات.', { vars: { 'samples.length': '5', heldFor: '2810' } }),
    S(CAP, 'var faces = await faceapi.detectAllFaces(canvas, detector).withFaceLandmarks().withFaceDescriptors();', 'client', 'دخل شخص ثانٍ: وجهان.', { vars: { 'faces.length': '2' } }),
    S(CAP, 'samples = [];', 'client', 'العينات الخمس تُحذف.', { n: 2, vars: { 'samples.length': '0', captureStartTime: 'null' } }),
    S(CAP, "showFaceHint('Only one person should be in view. Restarting the 7-second capture.');", 'client', 'التلميح.'),
    S(CAP, 'samples.push({ t: Math.round(heldFor), v: Array.from(face.descriptor) });', 'client', 'غادر الشخص الثاني: 7 ثوانٍ جديدة متصلة.', { vars: { 'samples.length': '11', heldFor: '7004' } }),
    S(CAP, 'return { descriptors: samples };', 'client', 'كل العينات لوجه واحد.'),
    S('Face.CheckSamples', 'if (largest > 0.55)', 'service', 'خط دفاع ثانٍ على السيرفر: لو اختلطت عينات شخصين لكانت المسافة > 0.55 ورُفض الطلب. هنا 0.29 ✓.', { vars: { largest: '0.29' }, end: 'يكمل مثل التسجيل الناجح.' })
  ]));
  add('enroll-expired', 'enroll', 'انتهاء Challenge', false, enrollStart().concat(enrollChallengeOk(), captureOk(), [
    S(RF, 'var result = await postJson(submitUrl, body);', 'client', 'مرت أكثر من 90 ثانية منذ الـ Token (تحميل نماذج بطيء + محاولات التقاط).', { req: 'POST /Biometrics/FaceEnroll\n{"token":"q3Zk…(issued 95 s ago)", …}' }),
    S('Ctl.FaceEnroll', 'BiometricResult result = await faces.EnrollAsync(user, submission);', 'server', '', { to: 'service', call: 'EnrollAsync' }),
    S('Face.EnrollAsync', 'ChallengeEntry? entry = challenges.Consume(submission.Token, EnrollPurpose);', 'service', 'الـ Cache لم يعد يحتوي الـ Token (أو `ExpiresAt <= UtcNow`) ⇒ null.', { vars: { entry: 'null' } }),
    S('Face.EnrollAsync', 'return BiometricResult.Fail("The request expired. Try again.");', 'service', ''),
    S('Ctl.FaceEnroll', 'await signIn.AuditAsync(user.Id, "BiometricEnrollFailed", "face", Ip(), result.Error);', 'db', '', { db: [['AuditLogs', 'BiometricEnrollFailed · "The request expired. Try again."', 'new']] }),
    S('Ctl.FaceEnroll', 'return BadRequest(new { error = result.Error });', 'server', '', { res: '400 Bad Request\n{"error":"The request expired. Try again."}' }),
    S(B, "showBiometricError(error, 'face');", 'client', '', { end: 'لا شيء حُفظ. المحاولة التالية تطلب Token جديدًا.' })
  ]));

  // ------------------------------------------------------------------ Face login
  var IS = 'Login.OnPostIdentityStartAsync', FL = 'Ctl.FaceLogin';
  function loginStart(allowed, note) {
    return [
      S('LoginView.Form', '<input type="radio" name="method" value="face" />', 'client', 'المستخدم يختار Face ID ويكتب بريده فقط.', { cookie: [] }),
      S('login.onLoginSubmit', 'startIdentityStep(method);', 'client', '`method = "face"`.'),
      S('login.startIdentityStep', "formData.append('Input.Email', email.value.trim());", 'client', 'البريد والطريقة فقط.'),
      S('login.startIdentityStep', "var answer = await postLoginHandler('IdentityStart', formData, false);", 'client', '', { req: 'POST /Identity/Account/Login?handler=IdentityStart\nInput.Email=sara@acme.jo&method=face\nRequestVerificationToken: CfDJ8…' }),
      S(IS, 'if (throttle.IsBlocked(ipKey) || !throttle.TryUse("identity-start:" + ipKey, 30))', 'server', 'IP غير محظور.'),
      S(IS, 'ApplicationUser? user = await users.FindByEmailAsync(email);', 'db', '', { vars: { user: 'ApplicationUser { Id="3f2a…" }' } }),
      S(IS, 'if (user != null && user.EmailConfirmed && await biometric.AccountAllowedAsync(user))', 'service', note, { vars: { AccountAllowed: allowed ? 'true' : 'false' } })
    ];
  }
  function loginReady() {
    return [
      S(IS, 'ready = await db.FaceTemplates.AnyAsync(t => t.UserId == user.Id);', 'db', '8 قوالب موجودة.', { vars: { ready: 'true' } }),
      S('PreAuth.Begin', 'string token = challenges.Create(Purpose, user.Id, options.PreAuthSeconds);', 'service', 'الذاكرة: Token ⇒ UserId لمدة 300s.', { db: [['Server memory', 'bio:challenge:9xQ… { supplier-preauth, 3f2a…, +300s }', 'new']] }),
      S('PreAuth.Begin', 'http.Response.Cookies.Append(CookieName, token, CookieSettings(TimeSpan.FromSeconds(options.PreAuthSeconds)));', 'service', '**Cookie الـ PreAuth — ليست دخولًا.**', { cookie: [['pre', '.Orange.SupplierPreAuth=9xQ… (HttpOnly, Secure, Strict, 300s)']] }),
      S(IS, 'return new JsonResult(new { outcome = "ready", method = method });', 'server', '', { res: '200 OK\n{"outcome":"ready","method":"face"}\nSet-Cookie: .Orange.SupplierPreAuth=9xQ…' }),
      S('login.runFaceLogin', "var result = await runFaceCheck('/Biometrics/FaceChallenge', {}, '/Biometrics/FaceLogin', { returnUrl: loginReturnUrl() });", 'client', 'جسم فارغ: لا UserId.'),
      S(RF, 'var challenge = await postJson(challengeUrl, challengeBody);', 'client', '', { req: 'POST /Biometrics/FaceChallenge\nCookie: .Orange.SupplierPreAuth=9xQ…\n{}' }),
      S('Ctl.FaceChallenge', 'string? userId = preAuth.UserId(HttpContext);', 'server', '`Peek` (بدون حذف).', { vars: { userId: '"3f2a…"' } }),
      S('Ctl.FaceChallenge', 'return Json(faces.CreateChallenge(FaceService.LoginPurpose, userId));', 'server', '', { db: [['Server memory', 'bio:challenge:k8Wd… { face-login, 3f2a…, +90s }', 'new']], res: '200 OK\n{"token":"k8Wd…","expiresInSeconds":90}' }),
      S(CAP, 'return { descriptors: samples };', 'client', 'نفس الالتقاط (7 ثوانٍ، 11 عينة).', { vars: { 'samples.length': '11' } }),
      S(RF, 'var result = await postJson(submitUrl, body);', 'client', '', { req: 'POST /Biometrics/FaceLogin\nCookie: .Orange.SupplierPreAuth=9xQ…\n{"token":"k8Wd…","descriptors":[…11],"returnUrl":""}' }),
      S(FL, 'ApplicationUser? user = await preAuth.UserAsync(HttpContext, users);', 'server', 'الحساب من الخطوة، **لا من المتصفح**.', { vars: { user: 'ApplicationUser { Id="3f2a…" }' } }),
      S(FL, 'BiometricResult result = await faces.VerifyLoginAsync(user, submission);', 'server', '', { to: 'service', call: 'VerifyLoginAsync' }),
      S('Face.VerifyLoginAsync', 'ChallengeEntry? entry = challenges.Consume(submission.Token, LoginPurpose);', 'service', 'Token دخول لنفس الحساب ⇒ مستهلك.', { db: [['Server memory', 'k8Wd', 'gone']] }),
      S('Face.VerifyLoginAsync', 'List<FaceTemplate> rows = await db.FaceTemplates.Where(t => t.UserId == user.Id).ToListAsync();', 'db', '8 صفوف.', { vars: { 'rows.Count': '8' } }),
      S('Face.VerifyLoginAsync', 'byte[]? bytes = UnprotectWithCurrentKey(row.ProtectedTemplate);', 'service', 'فك التشفير ⇒ 512 بايت ⇒ 128 float.', { vars: { 'templates.Count': '8' } })
    ];
  }
  function matchYes() {
    return [
      S('Face.Match', 'bestDistances.Add(ClosestDistance(sample.V, templates));', 'service', '', { vars: { bestDistances: '[0.31, 0.29, 0.35, 0.52, 0.33, 0.30, 0.28, 0.41, 0.36, 0.32, 0.30]' } }),
      S('Face.Match', 'match.Matched = bestDistances.Count > 0 && matchingSamples >= requiredSamples && averageDistance <= threshold;', 'service', '10 ≥ 7 و المتوسط 0.27 ≤ 0.5.', { vars: { matchingSamples: '10', requiredSamples: '7', averageDistance: '0.27', Matched: 'true' } }),
      S('Face.VerifyLoginAsync', 'row.LastUsedAt = now;', 'db', '', { db: [['FaceTemplates', 'LastUsedAt = 2026-12-02 09:14 (8 rows)', 'chg']] }),
      S(FL, 'bool signedIn = await signIn.SignInAsync(result.User, BiometricSignInService.FaceMethod, Ip());', 'server', 'الهوية ثبتت. الآن الأهلية + الجلسة.', { to: 'service', call: 'SignInAsync' })
    ];
  }
  add('flogin-ok', 'flogin', 'وجه مطابق + شركة Approved', true, loginStart(true, 'الشركة Approved ⇒ مسموح.').concat(loginReady(), matchYes(), [
    S('Sign.SignInAsync', 'if (!IsKnownMethod(method) || !await AccountAllowedAsync(user))', 'service', 'فحص الأهلية مرة أخرى ⇒ مسموح.', { vars: { allowed: 'true' } }),
    S('Sign.SignInAsync', 'await users.ResetAccessFailedCountAsync(user);', 'db', '', { db: [['AspNetUsers', 'AccessFailedCount → 0', 'chg']] }),
    S('Sign.SignInAsync', 'await signInManager.SignInWithClaimsAsync(user, false, extraClaims);', 'db', '**هنا تُنشأ Authentication Cookie** مع Claim الطريقة.', { cookie: [['pre', '.Orange.SupplierPreAuth=9xQ…'], ['auth', '.AspNetCore.Identity.Application (orange:biometric-auth-method=biometric-face)']], db: [['AuditLogs', 'BiometricSignIn · biometric-face', 'new']] }),
    S(FL, 'preAuth.End(HttpContext);', 'server', 'الخطوة انتهت: حذف من الذاكرة + حذف الـ Cookie.', { n: 3, cookie: [['auth', '.AspNetCore.Identity.Application (biometric-face)']], db: [['Server memory', '9xQ', 'gone']] }),
    S(FL, 'return Json(new { succeeded = true, redirect = redirect });', 'server', '', { res: '200 OK\n{"succeeded":true,"redirect":"/Supplier"}\nSet-Cookie: .AspNetCore.Identity.Application=CfDJ8…\nSet-Cookie: .Orange.SupplierPreAuth=; expires=1970…' }),
    S('bio.goToAfterSignIn', 'window.location.href = redirect;', 'client', '`/Supplier` ⇒ الـ Gate يقبل (Approved + biometric-face).', { end: 'المورد في الـ Workspace.' })
  ]));
  add('flogin-nomatch', 'flogin', 'وجه غير مطابق', false, loginStart(true, 'مسموح.').concat(loginReady(), [
    S('Face.Match', 'bestDistances.Add(ClosestDistance(sample.V, templates));', 'service', 'شخص آخر أمام الكاميرا.', { vars: { bestDistances: '[0.78, 0.81, 0.74, 0.69, 0.83, …]' } }),
    S('Face.Match', 'match.Matched = bestDistances.Count > 0 && matchingSamples >= requiredSamples && averageDistance <= threshold;', 'service', '0 < 7.', { vars: { matchingSamples: '0', requiredSamples: '7', averageDistance: '0.71', Matched: 'false' } }),
    S('Face.VerifyLoginAsync', 'if (!match.Matched)', 'service', '"Face verification failed."'),
    S(FL, 'throttle.Failure(ipKey);', 'server', 'Throttle للـ IP والحساب (ذاكرة).', { n: 2, db: [['Server memory', 'bio:throttle:ip:… = 1 · acct:5D3A… = 1', 'chg']] }),
    S('Sign.RegisterFailureAsync', 'await users.AccessFailedAsync(user);', 'db', 'عداد القفل في Identity.', { db: [['AspNetUsers', 'AccessFailedCount 0 → 1', 'chg'], ['AuditLogs', 'BiometricSignInFailed · Face verification failed.', 'new']] }),
    S(FL, 'if (await signIn.IsLockedOutAsync(user))', 'server', 'غير مقفل (1 < 5).'),
    S(FL, 'return Unauthorized(new { error = result.Error ?? GenericFailure });', 'server', 'الخطوة ما زالت حية.', { res: '401 Unauthorized\n{"error":"Face verification failed."}' }),
    S('login.loginBiometricFailed', 'showTryAgainHint();', 'client', '"Press Continue with Face ID to try again."', { end: 'لا جلسة. يمكن المحاولة مجددًا داخل نفس خطوة الـ 5 دقائق.' })
  ]));
  add('flogin-locked', 'flogin', 'حساب يصبح مقفلًا', false, loginStart(true, 'مسموح (AccessFailedCount = 4 من محاولات سابقة).').concat(loginReady(), [
    S('Face.Match', 'match.Matched = bestDistances.Count > 0 && matchingSamples >= requiredSamples && averageDistance <= threshold;', 'service', 'غير مطابق.', { vars: { Matched: 'false' } }),
    S('Sign.RegisterFailureAsync', 'await users.AccessFailedAsync(user);', 'db', '4 ⇒ 5 = `MaxFailedAccessAttempts` ⇒ Identity يضبط `LockoutEnd = now + 15 min`.', { db: [['AspNetUsers', 'AccessFailedCount → 0 · LockoutEnd = 09:29', 'chg']] }),
    S(FL, 'if (await signIn.IsLockedOutAsync(user))', 'server', 'مقفل الآن.', { vars: { locked: 'true' } }),
    S(FL, 'preAuth.End(HttpContext);', 'server', 'إنهاء الخطوة.', { n: 1, cookie: [], db: [['Server memory', '9xQ', 'gone']] }),
    S(FL, 'return StepEnded();', 'server', '', { n: 2, res: '401 Unauthorized\n{"restart":true,"error":"Your sign-in step ended. Choose Face ID or Fingerprint and enter your email again."}' }),
    S('login.loginBiometricFailed', 'backToMethodChoice(error.message);', 'client', 'العودة لاختيار الطريقة. أي محاولة الآن (كلمة مرور أو وجه) تُرفض 15 دقيقة: `AccountAllowedAsync` و `CheckPasswordSignInAsync` يريان القفل.', { end: 'مقفل 15 دقيقة.' })
  ]));
  add('flogin-pending', 'flogin', 'شركة Pending', false, loginStart(false, '`AccountAllowedAsync`: الشركة Pending ⇒ false. (`EnrollmentAllowedAsync` كانت تسمح بالتسجيل، أما الدخول فيحتاج Approved.)').concat([
    S(IS, 'if (!ready || user == null)', 'server', '`ready` بقي false.'),
    S(IS, 'return new JsonResult(new { outcome = "unavailable", error = message }) { StatusCode = StatusCodes.Status409Conflict };', 'server', 'نفس الرسالة لكل الأسباب.', { res: '409 Conflict\n{"outcome":"unavailable","error":"Face ID is not available for this email. Check the email, or sign in with Email & Password…"}' }),
    S('login.startIdentityStep', "if (!answer.response.ok || !answer.data || answer.data.outcome !== 'ready') {", 'client', 'الرسالة تظهر. **الكاميرا لم تُفتح**.'),
    S(FL, 'message = "Face recognised, but your company is still awaiting administrator approval.";', 'server', 'ملاحظة: هذا الفرع في FaceLogin **لا يُصل إليه هنا**. هو فحص دفاعي لو تغيرت الحالة بين IdentityStart و FaceLogin، وانتقالات الـ Admin لا تعيد شركة إلى Pending.', { end: 'المورد Pending يدخل بكلمة المرور ⇒ PendingApproval.' })
  ]));
  add('flogin-suspended', 'flogin', 'تطابق الوجه لكن الشركة أُوقفت', false, loginStart(true, 'Approved لحظة بدء الخطوة.').concat(loginReady(), matchYes(), [
    S('Sign.SignInAsync', 'if (!IsKnownMethod(method) || !await AccountAllowedAsync(user))', 'service', 'خلال الدقيقة الماضية أوقف الـ Admin الشركة (Approved ⇒ Suspended) ⇒ غير مسموح.', { vars: { allowed: 'false' } }),
    S('Sign.SignInAsync', 'await AuditAsync(user.Id, "BiometricSignInDenied", method, ipAddress, "account not allowed to sign in");', 'db', '', { db: [['AuditLogs', 'BiometricSignInDenied · account not allowed to sign in', 'new']] }),
    S('Sign.SignInAsync', 'return false;', 'service', '**الهوية ثبتت، لكن الأهلية فشلت ⇒ لا Cookie.**'),
    S(FL, 'pending = await db.Suppliers.AsNoTracking()', 'db', 'هل السبب Pending؟ لا (Suspended).', { vars: { pending: 'false' } }),
    S(FL, 'return Unauthorized(new { restart = true, error = message });', 'server', 'رسالة عامة.', { res: '401 Unauthorized\n{"restart":true,"error":"Sign-in failed. Check your details and account approval, then try again."}', cookie: [] }),
    S('login.loginBiometricFailed', 'backToMethodChoice(error.message);', 'client', '', { end: 'تطابق الوجه ≠ السماح بالدخول.' })
  ]));

  // ------------------------------------------------------------------ Password login
  var SP = 'Login.SignInWithPasswordAsync';
  function pwdStart(acct) {
    return [
      S('login.onLoginSubmit', 'signInWithPasswordOnPage();', 'client', 'Email & Password.', { cookie: [] }),
      S('login.signInWithPasswordOnPage', "var answer = await postLoginHandler('Credentials', new FormData(loginForm()), false);", 'client', '', { req: 'POST /Identity/Account/Login?handler=Credentials\nInput.Email=' + acct + '&Input.Password=••••••••\nInput.RememberMe=false&Input.AccountType=supplier' }),
      S('Login.OnPostCredentialsAsync', 'string outcome = await SignInWithPasswordAsync();', 'server', ''),
      S(SP, 'ApplicationUser? user = await users.FindByEmailAsync(Input.Email.Trim());', 'db', '', { vars: { user: 'ApplicationUser { Email="' + acct + '" }' } })
    ];
  }
  function pwdChecked(isSupplier, status, active) {
    return [
      S(SP, 'var result = await signInManager.CheckPasswordSignInAsync(user, Input.Password, true);', 'db', 'كلمة المرور صحيحة. **لا Cookie بعد.**', { vars: { 'result.Succeeded': 'true' } }),
      S(SP, 'bool isSupplier = await users.IsInRoleAsync(user, SystemRoles.Supplier);', 'db', '', { vars: { isSupplier: String(isSupplier), supplierStatus: status } }),
      S(SP, 'if (!user.IsActive || !user.EmailConfirmed || !supplierAllowed)', 'server', '', { vars: { 'user.IsActive': String(active), supplierAllowed: 'true' } })
    ];
  }
  add('pwd-ok', 'pwd', 'كلمة مرور صحيحة (Approved)', true, pwdStart('sara@acme.jo').concat(pwdChecked(true, 'Approved', true), [
    S(SP, 'if (isSupplier && supplierStatus == SupplierStatus.Approved && biometricOptions.SupplierPasswordOnly)', 'server', 'الفرع 5a.'),
    S(SP, 'bool signedIn = await biometric.SignInAsync(user, BiometricSignInService.PasswordStepMethod, ip);', 'server', '', { to: 'service', call: 'SignInAsync' }),
    S('Sign.SignInAsync', 'await signInManager.SignInWithClaimsAsync(user, false, extraClaims);', 'db', 'Cookie + Claim `supplier-password-step`.', { cookie: [['auth', '.AspNetCore.Identity.Application (supplier-password-step)']] }),
    S(SP, 'redirectUrl = await biometric.DestinationAsync(user, ReturnUrl, Url);', 'server', '', { vars: { redirectUrl: '"/Supplier"' } }),
    S('Login.OnPostCredentialsAsync', 'return new JsonResult(new { outcome = "signedIn", redirect = redirectUrl });', 'server', '', { res: '200 OK\n{"outcome":"signedIn","redirect":"/Supplier"}\nSet-Cookie: .AspNetCore.Identity.Application=…' }),
    S('login.signInWithPasswordOnPage', 'goToAfterSignIn(data.redirect);', 'client', '', { end: 'الـ Gate يقبل password-step ما دام `SupplierPasswordOnly = true`.' })
  ]));
  add('pwd-pending', 'pwd', 'كلمة مرور صحيحة (Pending)', true, pwdStart('sara@acme.jo').concat(pwdChecked(true, 'Pending', true), [
    S(SP, 'await signInManager.SignInAsync(user, Input.RememberMe);', 'db', 'الفرع 5b: Cookie عادية **بلا** Claim.', { cookie: [['auth', '.AspNetCore.Identity.Application (no method claim)']], db: [['AuditLogs', 'SignIn · ApplicationUser', 'new']] }),
    S(SP, 'redirectUrl = Url.Page("./PendingApproval");', 'server', '', { vars: { redirectUrl: '"/Identity/Account/PendingApproval"' } }),
    S('Login.OnPostCredentialsAsync', 'return new JsonResult(new { outcome = "signedIn", redirect = redirectUrl });', 'server', '', { res: '200 OK\n{"outcome":"signedIn","redirect":"/Identity/Account/PendingApproval"}' }),
    S('login.signInWithPasswordOnPage', 'goToAfterSignIn(data.redirect);', 'client', '', { end: 'مسجّل الدخول، لكن `/Supplier` ممنوع حتى الاعتماد.' })
  ]));
  add('pwd-wrong', 'pwd', 'كلمة مرور خاطئة', false, pwdStart('sara@acme.jo').concat([
    S(SP, 'var result = await signInManager.CheckPasswordSignInAsync(user, Input.Password, true);', 'db', 'خاطئة ⇒ `AccessFailedCount++`.', { vars: { 'result.Succeeded': 'false' }, db: [['AspNetUsers', 'AccessFailedCount 1 → 2', 'chg']] }),
    S(SP, 'if (!result.Succeeded)', 'server', ''),
    S(SP, 'return "rejected";', 'server', '', { n: 3 }),
    S('Login.OnPostCredentialsAsync', 'return new JsonResult(new { outcome = "rejected", error = Rejected }) { StatusCode = StatusCodes.Status401Unauthorized };', 'server', '', { res: '401 Unauthorized\n{"outcome":"rejected","error":"Invalid email or password. Please try again."}' }),
    S('login.signInWithPasswordOnPage', "if (response.status === 401 || (data && data.outcome === 'rejected')) {", 'client', 'الرسالة + مسح كلمة المرور.', { end: '5 أخطاء ⇒ قفل 15 دقيقة (423).' })
  ]));
  add('pwd-mismatch', 'pwd', 'نوع حساب غير مطابق', false, pwdStart('officer@orange.jo').concat(pwdChecked(false, 'null (no company)', true), [
    S(SP, 'string chosen = (Input.AccountType ?? string.Empty).Trim().ToLowerInvariant();', 'server', 'اختار Supplier.', { vars: { chosen: '"supplier"' } }),
    S(SP, 'if (chosen == "supplier" && !isSupplier)', 'server', 'موظف اختار Supplier.'),
    S(SP, 'return "mismatch";', 'server', '**لا تسجيل دخول** رغم صحة كلمة المرور.', { n: 1 }),
    S('Login.OnPostCredentialsAsync', '{ StatusCode = StatusCodes.Status409Conflict };', 'server', '', { n: 1, res: '409 Conflict\n{"outcome":"mismatch","error":"This account is not a supplier account. Choose Other User above, then sign in again."}' }),
    S('login.signInWithPasswordOnPage', "if (response.status === 409 && data && data.outcome === 'mismatch') {", 'client', 'التركيز على الخيار الآخر.', { end: 'لا Cookie.' })
  ]));
  add('pwd-inactive', 'pwd', 'حساب غير نشط', false, pwdStart('old@acme.jo').concat([
    S(SP, 'var result = await signInManager.CheckPasswordSignInAsync(user, Input.Password, true);', 'db', 'صحيحة.', { vars: { 'result.Succeeded': 'true' } }),
    S(SP, 'bool isSupplier = await users.IsInRoleAsync(user, SystemRoles.Supplier);', 'db', '', { vars: { isSupplier: 'true', supplierStatus: 'Approved' } }),
    S(SP, 'if (!user.IsActive || !user.EmailConfirmed || !supplierAllowed)', 'server', '`IsActive = false` (عطّله Admin).', { vars: { 'user.IsActive': 'false' } }),
    S(SP, 'logger.LogWarning("Identity sign-in denied by account state for user {UserId}.", user.Id);', 'server', ''),
    S(SP, 'return "rejected";', 'server', '', { n: 4 }),
    S('Login.OnPostCredentialsAsync', 'return new JsonResult(new { outcome = "rejected", error = Rejected }) { StatusCode = StatusCodes.Status401Unauthorized };', 'server', 'نفس رسالة كلمة المرور الخاطئة.', { res: '401 Unauthorized\n{"outcome":"rejected","error":"Invalid email or password. Please try again."}', end: 'كلمة مرور صحيحة ≠ دخول.' })
  ]));
})();
