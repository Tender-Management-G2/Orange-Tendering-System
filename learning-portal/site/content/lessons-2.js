// Chapters 5–6: face enrollment in the browser and on the server.

OA_LESSON('c5-enrollface', {
  title: 'الضغط على «Start face enrollment»: enrollFace()',
  sub: 'كيف يرتبط الزر بالدالة، ومن أين تُقرأ كلمة المرور، وماذا يعني replace',
  keywords: 'enrollface button click password replace try catch finally settimeout',
  sections: [
    { t: 'story', q: 'المورد كتب كلمة مروره وضغط الزر. ما مسار التنفيذ حتى قاعدة البيانات؟', html: '<p>المسار الحقيقي المستخرج من الكود: <code>click</code> ⇒ <code>enrollFace()</code> ⇒ <code>runFaceCheck()</code> ⇒ <code>postJson(\'/Biometrics/FaceEnrollChallenge\')</code> ⇒ <code>BiometricsController.FaceEnrollChallenge()</code> ⇒ <code>startCamera()</code> ⇒ <code>loadFaceModels()</code> ⇒ <code>captureFaceSamples()</code> ⇒ <code>postJson(\'/Biometrics/FaceEnroll\')</code> ⇒ <code>BiometricsController.FaceEnroll()</code> ⇒ <code>FaceService.EnrollAsync()</code> ⇒ <code>FaceTemplates</code> ⇒ <code>{ succeeded: true }</code>.</p>' },
    { t: 'flow', title: 'Face Enrollment من البداية إلى قاعدة البيانات', steps: [
      { lay: 'b', lbl: 'click #btnFaceEnroll', txt: 'رُبط في setUpBiometricButtons', fn: 'bio.setUpBiometricButtons' },
      { lay: 'b', lbl: 'enrollFace()', txt: 'password + replace', fn: 'bio.enrollFace' },
      { lay: 'b', lbl: 'runFaceCheck(…)', txt: 'العامة: 4 خطوات', fn: 'bio.runFaceCheck' },
      { lay: 'h', lbl: 'POST /Biometrics/FaceEnrollChallenge', txt: 'كلمة المرور ⇒ Token 90s', fn: 'Ctl.FaceEnrollChallenge' },
      { lay: 'b', lbl: 'startCamera(video)', txt: 'getUserMedia', fn: 'bio.startCamera' },
      { lay: 'b', lbl: 'loadFaceModels()', txt: 'face-api.js + 3 نماذج', fn: 'bio.loadFaceModels' },
      { lay: 'b', lbl: 'captureFaceSamples()', txt: '7 ثوانٍ ⇒ ~11 × 128', fn: 'bio.captureFaceSamples' },
      { lay: 'h', lbl: 'POST /Biometrics/FaceEnroll', txt: 'token + descriptors + replace', fn: 'Ctl.FaceEnroll' },
      { lay: 's', lbl: 'FaceService.EnrollAsync()', txt: 'Consume + CheckSamples + Protect', fn: 'Face.EnrollAsync' },
      { lay: 'd', lbl: 'INSERT FaceTemplates × 8', txt: 'داخل Transaction' },
      { lay: 'b', lbl: '{ succeeded: true } ⇒ data-enrolled-url', txt: 'انتقال', fn: 'Pending.OnGetEnrolledAsync' }
    ]},
    { t: 'fn', id: 'bio.setUpBiometricButtons' },
    { t: 'fn', id: 'bio.enrollFace' },
    { t: 'fn', id: 'bio.enrollmentPassword' },
    { t: 'fn', id: 'bio.setBiometricButtonsDisabled' },
    { t: 'fn', id: 'bio.prefersReducedMotion' },
    { t: 'callout', kind: 'info', html: '**فصل الواجهة عن المصادقة**: `setTimeout`، `prefersReducedMotion`، `tellIllustration`، تعطيل الأزرار… كلها تجربة مستخدم. لا شيء منها يقرر الأمان. لو حذفناها كلها يبقى النظام آمنًا بنفس الدرجة، لأن كل القرارات في `FaceEnrollChallenge` و `FaceEnroll` و `EnrollAsync`.' }
  ]
});

OA_LESSON('c5-runfacecheck', {
  title: 'runFaceCheck(): دالة واحدة للتسجيل والدخول',
  sub: 'المدخلات الأربعة، لماذا Challenge قبل الكاميرا، وكيف يُبنى JSON',
  keywords: 'runfacecheck challenge postjson json body extrafields',
  sections: [
    { t: 'widget', w: 'runFaceCheckModes', h: 'نفس الدالة، عناوين مختلفة', html: 'اختر الاستخدام لترى القيم الحقيقية التي تُمرَّر إلى `runFaceCheck` من كل مكان في المشروع.' },
    { t: 'fn', id: 'bio.runFaceCheck' },
    { t: 'fn', id: 'bio.postJson' },
    { t: 'fn', id: 'bio.getAntiForgeryToken' },
    { t: 'table', h: 'من JavaScript إلى C#: كيف تنتقل الـ Descriptors؟', head: ['JavaScript (biometric.js)', 'JSON على الشبكة', 'C# (FaceSubmission)'], rows: [
      ['`challenge.token`', '`"token": "q3Zk…"`', '`string Token`'],
      ['`capture.descriptors`', '`"descriptors": [{ "t": 0, "v": [ …128 ] }, …]`', '`List<FaceDescriptorSample> Descriptors` (`T`, `V`)'],
      ['`extraFields.replace`', '`"replace": true`', '`bool Replace`'],
      ['`extraFields.returnUrl`', '`"returnUrl": "/Supplier"`', '`string? ReturnUrl`']
    ], after: '`JSON.stringify` في المتصفح، و `[FromBody]` + System.Text.Json في السيرفر (لا يهتم بحالة الأحرف في الأسماء).' },
    { t: 'fn', id: 'bio.showBiometricError' }
  ]
});

OA_LESSON('c5-camera-library', {
  title: 'الكاميرا و face-api.js: ما الجاهز وما كتبناه',
  sub: 'startCamera, loadFaceModels, stopCamera — والفصل بين Browser API والمكتبة وكودنا',
  keywords: 'camera getusermedia face-api models stopcamera library',
  sections: [
    { t: 'table', h: 'من صنع ماذا؟', head: ['العملية', 'المصدر', 'ما يفعله كودنا حولها'], rows: [
      ['طلب إذن الكاميرا وفتح البث', '<span class="badge b-builtin">Browser API</span> `navigator.mediaDevices.getUserMedia`', '[[fn:bio.startCamera]]: يختار الكاميرا الأمامية، يحول الأخطاء لرسائل، ينتظر أول صورة حتى 3 ثوانٍ'],
      ['عرض الفيديو', '<span class="badge b-builtin">Browser API</span> `video.srcObject`, `video.play()`', ''],
      ['إطفاء الكاميرا', '<span class="badge b-builtin">Browser API</span> `track.stop()`', '[[fn:bio.stopCamera]] في `finally` وعند `pagehide`'],
      ['تحميل النماذج', '<span class="badge b-library">face-api.js</span> `loadFromUri`', '[[fn:bio.loadFaceModels]]: مرة واحدة + إعادة المحاولة + تسخين'],
      ['اكتشاف الوجه والنقاط و 128 رقمًا', '<span class="badge b-library">face-api.js</span> `detectAllFaces().withFaceLandmarks().withFaceDescriptors()`', '[[fn:bio.captureFaceSamples]]: وجه واحد، حجم أدنى، 7 ثوانٍ، عينة كل 0.7s، إعادة، مهلة'],
      ['نسخ الإطار', '<span class="badge b-builtin">Canvas API</span> `drawImage`', 'حل لمشكلة بعض كروت الشاشة'],
      ['قرار «نفس الشخص»', '<span class="badge b-custom">Custom</span>', '[[fn:Face.Match]] على السيرفر — ليس من المكتبة']
    ]},
    { t: 'fn', id: 'bio.startCamera' },
    { t: 'fn', id: 'bio.stopCamera' },
    { t: 'fn', id: 'bio.loadFaceModels' },
    { t: 'fn', id: 'bio.loadFaceModelsNow' },
    { t: 'fn', id: 'bio.preloadFaceModels' },
    { t: 'fn', id: 'bio.loadScript' },
    { t: 'callout', kind: 'info', html: 'لا تحتاج أمام اللجنة لشرح رياضيات الشبكة العصبية. يكفي: «face-api.js تكتشف الوجه، تحدد 68 نقطة، وتعطي 128 رقمًا يمثلون الوجه. صورتان لنفس الشخص تعطيان أرقامًا متقاربة. كودنا يقرر متى نأخذ العينة، وكيف نتحقق منها، وكيف نقارن.»' }
  ]
});

OA_LESSON('c5-capture', {
  title: 'captureFaceSamples(): من إطار الكاميرا إلى JSON',
  sub: 'Canvas، الكشف، وجه واحد، حجم أدنى، عينات متعددة، الوقت، الإعادة، المهلة، الإلغاء',
  keywords: 'capturefacesamples descriptor 128 samples canvas detection timeout cancel',
  sections: [
    { t: 'widget', w: 'captureSim', h: 'Capture Simulator: جرّب فقدان الوجه وظهور شخص ثانٍ', html: 'محاكاة للقواعد الحقيقية (`CAPTURE_MS = 7000`، `SAMPLE_MS = 700`، `MIN_FACE_WIDTH = 110`، `NO_FACE_TIMEOUT_MS = 40000`). الأرقام في العينات افتراضية للتعليم. الزمن مسرّع ×4.' },
    { t: 'widget', w: 'pipelineViz', h: 'Camera Frame → Face Detection → Landmarks → Descriptor (128) → Samples → JSON' },
    { t: 'code', fn: 'bio.Constants', h: 'الثوابت الحقيقية' },
    { t: 'fn', id: 'bio.captureFaceSamples' },
    { t: 'fn', id: 'bio.waitForNextFrame' },
    { t: 'fn', id: 'bio.cancelledError' },
    { t: 'callout', kind: 'limit', html: '**حد أمني صريح**: هذه العملية **لا تثبت Liveness ولا تمنع Spoofing**. وجه واحد ثابت 7 ثوانٍ يمكن أن يكون صورة أو فيديو على شاشة. تعليقات الكود نفسها تقول: «There is NO liveness check (owner decision for the academic project): a photo of the person can pass.» وصفحة PendingApproval تقول ذلك للمستخدم أيضًا.' },
    { t: 'quiz', qs: [
      { q: 'ظهر شخص ثانٍ في الثانية 5. ماذا يحدث؟', o: ['تُحذف العينة الأخيرة فقط', 'تُمسح كل العينات وتبدأ 7 ثوانٍ جديدة', 'يُرسل ما جُمع للسيرفر'], a: 1 },
      { q: 'لماذا `video.currentTime === lastPictureTime` ⇒ continue؟', o: ['لتوفير البطارية فقط', 'حتى تأتي كل عينة من إطار كاميرا مختلف (السيرفر يرفض العينات المتطابقة)', 'لأن face-api لا تعمل مرتين'], a: 1 },
      { q: 'ما شكل البيانات التي تعيدها الدالة؟', o: ['صورة Base64', '`{ descriptors: [{ t, v: [128 أرقام] }] }`', 'Descriptor واحد'], a: 1 }
    ]}
  ]
});

// ---------------------------------------------------------------- Chapter 6
OA_LESSON('c6-challenge', {
  title: 'FaceEnrollChallenge(): كلمة المرور ثم Token لمرة واحدة',
  sub: '[HttpPost], [ValidateAntiForgeryToken], [FromBody], GetUserAsync, PasswordConfirmedAsync, CreateChallenge',
  keywords: 'faceenrollchallenge challenge token antiforgery frombody password',
  sections: [
    { t: 'fn', id: 'Ctl.Class' },
    { t: 'fn', id: 'Ctl.FaceEnrollChallenge' },
    { t: 'fn', id: 'Ctl.PasswordConfirmedAsync' },
    { t: 'fn', id: 'Sign.EnrollmentAllowedAsync' },
    { t: 'fn', id: 'Sign.CheckPasswordAsync' },
    { t: 'fn', id: 'Face.CreateChallenge' },
    { t: 'fn', id: 'Challenge.Create' },
    { t: 'table', h: 'الطلب والاستجابة الحقيقيان (قيم افتراضية)', head: ['', 'المحتوى'], rows: [
      ['Request', '`POST /Biometrics/FaceEnrollChallenge` · Headers: `Content-Type: application/json`, `RequestVerificationToken: CfDJ8…` · Cookie: `.AspNetCore.Identity.Application=…` · Body: `{"password":"••••••••"}`'],
      ['Response 200', '`{"token":"q3ZkV9…(32 chars)","expiresInSeconds":90}`'],
      ['Response 401', '`{"error":"The password is not correct."}`']
    ]}
  ]
});

OA_LESSON('c6-faceenroll', {
  title: 'FaceEnroll(): استقبال العينات',
  sub: 'FaceSubmission, BiometricResult, RequestSizeLimit, EnrollmentAllowedAsync, AuditAsync',
  keywords: 'faceenroll facesubmission biometricresult requestsizelimit audit',
  sections: [
    { t: 'fn', id: 'Ctl.FaceEnroll' },
    { t: 'code', fn: 'Model.FaceSubmission' },
    { t: 'code', fn: 'Model.FaceDescriptorSample' },
    { t: 'code', fn: 'Model.BiometricResult' },
    { t: 'fn', id: 'Sign.AuditAsync' }
  ]
});

OA_LESSON('c6-enrollasync', {
  title: 'FaceService.EnrollAsync(): أهم منطق كتبناه للتسجيل',
  sub: 'Challenge، العينات، الاختيار، Replace، الحد الأقصى، Data Protection، Transaction',
  keywords: 'enrollasync consume checksamples pickspreadsamples protect transaction',
  sections: [
    { t: 'fn', id: 'Face.Class' },
    { t: 'fn', id: 'Face.EnrollAsync' },
    { t: 'fn', id: 'Challenge.Consume' },
    { t: 'fn', id: 'Face.CheckSamples' },
    { t: 'widget', w: 'pickSpread', h: 'PickSpreadSamples: أي العينات تُحفظ؟' },
    { t: 'fn', id: 'Face.PickSpreadSamples' },
    { t: 'fn', id: 'Face.RemoveTemplatesAsync' },
    { t: 'fn', id: 'Face.ToBytes' },
    { t: 'sim', only: 'enroll', h: 'Execution Simulator: تسجيل الوجه' }
  ]
});

OA_LESSON('c6-storage', {
  title: 'Raw Frame ≠ Descriptor ≠ Protected Template ≠ Row',
  sub: 'ماذا يُحفظ فعلًا، وكيف يُحمى، والفرق بين التشفير والـ Hash',
  keywords: 'data protection encryption hash template storage facetemplates',
  sections: [
    { t: 'widget', w: 'transform', h: 'أربعة أشكال للبيانات — اضغط Next' },
    { t: 'table', h: 'Data Protection (تشفير) مقابل Hashing', head: ['', 'قوالب الوجه', 'كلمة المرور'], rows: [
      ['الأداة', '`IDataProtector.Protect` / `Unprotect`', 'Identity `PasswordHasher` (داخل `CreateAsync` / `CheckPasswordSignInAsync`)'],
      ['قابل للعكس؟', '**نعم** بالمفتاح والغرض نفسيهما', '**لا** (اتجاه واحد)'],
      ['لماذا؟', 'المقارنة تحتاج الأرقام الأصلية لحساب المسافة', 'يكفي «تطابق تام»: نحسب Hash لما كتبه المستخدم ونقارن'],
      ['أين المفتاح؟', 'مفاتيح Data Protection (افتراضيًا في ملف المستخدم على Windows: `%LOCALAPPDATA%\\ASP.NET\\DataProtection-Keys`) باسم تطبيق ثابت', 'لا مفتاح؛ Salt مع كل Hash'],
      ['العمود', '`FaceTemplates.ProtectedTemplate` (varbinary)', '`AspNetUsers.PasswordHash` (نص)']
    ]},
    { t: 'widget', w: 'dbJourney', opts: { stage: 'enroll' }, h: 'FaceTemplates بعد التسجيل (قيم افتراضية)' },
    { t: 'fn', id: 'Face.FromBytes' },
    { t: 'fn', id: 'Face.UnprotectWithCurrentKey' },
    { t: 'code', fn: 'DI.AddBiometrics', h: 'اسم التطبيق الثابت لـ Data Protection', tech: true },
    { t: 'fn', id: 'Face.UnprotectWithOldKeys' },
    { t: 'fn', id: 'Face.OldProtectors' },
    { t: 'quiz', qs: [
      { q: 'هل يمكن رؤية وجه المورد من قاعدة البيانات؟', o: ['نعم، صورة مضغوطة', 'لا: أرقام مشفرة فقط، والأرقام نفسها ليست صورة', 'نعم بعد فك التشفير تظهر صورة'], a: 1 },
      { q: 'لماذا لا نستخدم Hash للقوالب؟', o: ['Hash بطيء', 'المطابقة تحسب مسافة بين الأرقام، والـ Hash يدمرها', 'Hash غير آمن'], a: 1 }
    ]}
  ]
});
