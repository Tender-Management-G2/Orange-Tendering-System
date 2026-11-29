// Face ID in the browser: wwwroot/js/biometric.js

OA_DOC('bio.getAntiForgeryToken', {
  idea: 'تقرأ الـ Anti-Forgery Token الذي كتبه Razor في الصفحة (`@Html.AntiForgeryToken()` أو أي `<form method="post">`) حتى ترسله `postJson` في ترويسة الطلب.',
  notes: [
    { m: "var input = document.querySelector('input[name=\"__RequestVerificationToken\"]');", t: '`querySelector` يبحث بـ CSS Selector عن الحقل المخفي.', syn: ['querySelector', 'var'] },
    { m: "return '';", t: 'إن لم يوجد الحقل نعيد نصًا فارغًا؛ السيرفر سيرفض الطلب (400).' }
  ]
});

OA_DOC('bio.postJson', {
  idea: 'كل طلب من صفحات الوجه إلى السيرفر يمر من هنا: POST بجسم JSON + ترويسة Anti-Forgery + Cookies الموقع. إذا رد السيرفر بخطأ (4xx/5xx) **ترمي Error** برسالة السيرفر، مع `status` و `restart`. هكذا يكفي من يستدعيها أن يكتب `try/catch`.',
  without: '`fetch` وحدها لا ترمي خطأً عند 401؛ كان على كل دالة أن تفحص `response.ok` بنفسها.',
  notes: [
    { m: 'async function postJson(url, body) {', t: 'دالة `async`: تعيد Promise. من يستدعيها يكتب `await postJson(...)`.', syn: ['async/await (JS)', 'Promises'] },
    { m: 'var response = await fetch(url, {', t: '`fetch` (Browser API) يرسل الطلب. `await` ينتظر وصول الاستجابة دون تجميد الصفحة.', syn: ['fetch', 'await'] },
    { m: "credentials: 'same-origin',", t: 'أرسل Cookies الموقع: Cookie الدخول (في التسجيل) أو Cookie الـ PreAuth (في Face Login). بدونها لا يعرف السيرفر من أنت.' },
    { m: "headers: { 'Content-Type': 'application/json', 'RequestVerificationToken': getAntiForgeryToken() },", t: '`Content-Type: application/json` يخبر ASP.NET Core أن يقرأ الجسم كـ JSON في `[FromBody]`. `RequestVerificationToken` هي الترويسة التي يقبلها `[ValidateAntiForgeryToken]` للحماية من CSRF.', syn: ['Objects', '[ValidateAntiForgeryToken]'] },
    { m: 'body: JSON.stringify(body || {})', t: '`JSON.stringify` يحوّل Object إلى نص JSON. `body || {}`: إن لم يُمرَّر جسم أرسل `{}`.', syn: ['JSON.stringify', '||'] },
    { m: 'data = await response.json();', t: '`response.json()` يقرأ الجسم ويحوّله إلى Object. في `try` لأن بعض الأخطاء ليس لها JSON.', syn: ['response.json()', 'try/catch/finally (JS)'] },
    { m: 'if (!response.ok) {', t: '`response.ok` = true فقط لـ 200–299.', syn: ['!'] },
    { m: 'var error = new Error(message);', t: 'نبني Error ونضيف إليه خصائص (`status`، `restart`) — في JavaScript يمكن إضافة خصائص لأي Object.', syn: ['Objects'] },
    { m: 'error.restart = Boolean(data && data.restart);', t: '`restart = true` يرسله السيرفر عندما تنتهي خطوة الهوية (PreAuth): الصفحة يجب أن تعود للبداية.' },
    { m: 'throw error;', t: '`throw` يوقف الدالة ويقفز إلى أقرب `catch` عند من استدعاها (مثلًا `enrollFace`).', syn: ['throw'] },
    { m: 'return data;', t: 'النجاح: Object الاستجابة، مثل `{ token: "...", expiresInSeconds: 90 }`.', syn: ['return'] }
  ],
  viva: { short: 'دالة موحّدة للطلبات: ترسل JSON مع Anti-Forgery Token والـ Cookies، وتحوّل أي رد خطأ إلى Exception برسالة السيرفر حتى يتعامل معه من يستدعيها بـ try/catch.' }
});

OA_DOC('bio.Constants', {
  idea: 'ثوابت التقاط الوجه وحالة الصفحة. هذه القيم الحقيقية التي تبني عليها `captureFaceSamples` (والسيرفر يفحص ما يتوافق معها: 3–14 عينة ومدة ≥ 5 ثوانٍ).',
  notes: [
    { m: 'var CAPTURE_MS = 7000;', t: 'يجب رؤية الوجه **باستمرار** 7 ثوانٍ.' },
    { m: 'var SAMPLE_MS = 700;', t: 'عينة كل 0.7 ثانية ⇒ حوالي 11 عينة في 7 ثوانٍ (الأولى عند 0). السيرفر يقبل حتى 14 (`MaxSamples`).' },
    { m: 'var NO_FACE_TIMEOUT_MS = 40000;', t: 'المهلة الكلية: 40 ثانية لإيجاد الوجه وإكمال 7 ثوانٍ متصلة، وإلا خطأ `noFace`.' },
    { m: 'var MIN_FACE_WIDTH = 110;', t: 'عرض مربع الوجه ≥ 110 بكسل؛ الوجه البعيد يعطي Descriptor غير موثوق.' },
    { m: 'var faceModelsPromise = null;', t: 'Promise التحميل محفوظ حتى لا تُحمَّل النماذج مرتين.', syn: ['null', 'Promises'] },
    { m: 'var faceCaptureCancelled = false;', t: 'علم يغيّره زر الإلغاء؛ تقرؤه حلقة الالتقاط في كل إطار.' }
  ]
});

OA_DOC('bio.waitMilliseconds', { idea: 'تحوّل `setTimeout` (Callback) إلى Promise حتى نكتب `await waitMilliseconds(60)`.', notes: [{ m: 'return new Promise(function (resolve) {', t: '`new Promise` يغلّف عملية غير متزامنة؛ `resolve` تُستدعى عند الانتهاء.', syn: ['Promises', 'Callbacks'] }] });
OA_DOC('bio.waitForNextFrame', { idea: 'تنتظر الإطار التالي للشاشة (`requestAnimationFrame`) — تُستعمل عندما لم تصل صورة كاميرا جديدة بعد.', notes: [{ m: 'requestAnimationFrame(resolve);', t: 'المتصفح يستدعي `resolve` قبل رسم الإطار القادم.' }] });
OA_DOC('bio.loadScript', { idea: 'تحمّل ملف JavaScript (face-api.js) عند الحاجة فقط بإضافة `<script>` إلى `<head>`.', notes: [{ m: 'script.onerror = function () {', t: 'فشل التحميل ⇒ `reject` برسالة واضحة.', syn: ['Callbacks'] }] });

OA_DOC('bio.loadFaceModels', {
  idea: 'تحميل مرة واحدة: أول استدعاء يبدأ التحميل ويحفظ الـ Promise؛ أي استدعاء لاحق يعيد نفس الـ Promise. إذا فشل التحميل يُمسح المتغير ليمكن المحاولة مرة أخرى.',
  callers: 'يُستدعى مبكرًا من `preloadFaceModels()` عند فتح الصفحة، ثم من `runFaceCheck()` (غالبًا يكون قد انتهى).',
  notes: [
    { m: 'if (faceModelsPromise === null) {', t: '`===` مقارنة صارمة (النوع والقيمة).', syn: ['===', 'null'] },
    { m: 'faceModelsPromise = null; // a failed load can be tried again', t: 'داخل `.catch`: يعيد الحالة حتى لا يبقى Promise فاشل محفوظًا للأبد.' }
  ]
});

OA_DOC('bio.loadFaceModelsNow', {
  idea: 'تحمّل مكتبة face-api.js وثلاثة نماذج: **كاشف الوجه** (Tiny Face Detector)، **النقاط المميزة** (68 Landmarks)، **مولّد الـ Descriptor** (Face Recognition Net). ثم «تسخين» على صورة فارغة حتى لا تكون أول محاولة حقيقية بطيئة.',
  notes: [
    { m: 'if (!window.faceapi) {', t: 'المكتبة تعرّف متغيرًا عامًا `window.faceapi` عند تحميلها.' },
    { m: 'await nets.tinyFaceDetector.loadFromUri(modelFolder);', t: 'Library: يحمّل أوزان الكاشف من `/lib/face-api/model`. كل ما في `faceapi.*` من مكتبة خارجية، وليس من كودنا.' },
    { m: 'await nets.faceRecognitionNet.loadFromUri(modelFolder);', t: 'نموذج الـ 128 رقمًا.' },
    { m: "console.info('Face model warm-up skipped:', e);", t: 'فشل التسخين ليس خطيرًا؛ نسجّله فقط.' }
  ]
});

OA_DOC('bio.preloadFaceModels', { idea: 'تبدأ تحميل النماذج في الخلفية دون انتظار، وتسجل أي خطأ في الـ Console.', notes: [{ m: 'loadFaceModels().catch(function (error) {', t: 'لا `await`: «ابدأ ولا تنتظر». `.catch` يمنع خطأ Promise غير معالج.', syn: ['Promises'] }] });

OA_DOC('bio.startCamera', {
  idea: 'تفتح الكاميرا الأمامية وتعرضها في `<video id="faceVideo">`. تحوّل أخطاء المتصفح (رفض الإذن، لا كاميرا، الكاميرا مشغولة) إلى رسائل واضحة مع `code`.',
  notes: [
    { m: 'if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {', t: 'الكاميرا تعمل فقط في Secure Context (https أو localhost).', syn: ['navigator.mediaDevices.getUserMedia'] },
    { m: 'stream = await navigator.mediaDevices.getUserMedia({', t: '**Browser API**: يطلب إذن الكاميرا من المستخدم. يعيد `MediaStream`. الصورة تبقى في المتصفح؛ لا تُرسل إلى السيرفر.', syn: ['navigator.mediaDevices.getUserMedia', 'await'] },
    { m: "video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },", t: '`facingMode: \'user\'` = الكاميرا الأمامية. `ideal` اقتراح وليس شرطًا.' },
    { m: "if (e.name === 'NotAllowedError' || e.name === 'PermissionDeniedError') {", t: 'المستخدم رفض الإذن ⇒ `code = \'cameraDenied\'`.', syn: ['===', '||'] },
    { m: 'activeCameraStream = stream;', t: 'نحفظ البث حتى تستطيع `stopCamera` إطفاءه.' },
    { m: 'video.srcObject = stream;', t: 'يربط البث بعنصر الفيديو.' },
    { m: 'for (var i = 0; i < 50; i++) {', t: 'بعض الكاميرات تحتاج وقتًا قبل أول صورة: ننتظر حتى 50 × 60ms = 3 ثوانٍ.', syn: ['for'] }
  ],
  fail: [{ c: 'NotAllowedError', r: 'Error("Camera access was denied…") بـ code = cameraDenied ⇒ يصل إلى catch في enrollFace ⇒ رسالة حمراء. لم يُرسل `FaceEnroll` ولم يُستهلك الـ Token (سينتهي بعد 90 ثانية).' }]
});

OA_DOC('bio.stopCamera', {
  idea: 'تطفئ الكاميرا: توقف كل Track في البث (فينطفئ ضوء الكاميرا) وتفصل الفيديو.',
  notes: [{ m: 'tracks[i].stop();', t: '`MediaStreamTrack.stop()` Browser API.' }]
});
OA_DOC('bio.cancelledError', { idea: 'خطأ خاص بالإلغاء (`code = \'cancelled\'`) حتى تعرضه الواجهة بهدوء بلا رسالة حمراء.', notes: [{ m: "error.code = 'cancelled';", t: 'خاصية نضيفها نحن.' }] });

OA_DOC('bio.captureFaceSamples', {
  idea: 'قلب الالتقاط في المتصفح: حلقة تراقب الكاميرا حتى ترى **وجهًا واحدًا كبيرًا بما يكفي باستمرار لمدة 7 ثوانٍ**، وتجمع خلالها عينة كل 0.7 ثانية. كل عينة = `{ t: وقتها بالملي ثانية منذ بداية الثبات, v: 128 رقمًا }`. إذا اختفى الوجه أو ظهر شخص ثانٍ أو ابتعد، تبدأ الـ 7 ثوانٍ من جديد. بعد 40 ثانية بلا نجاح: خطأ.',
  without: 'لن يكون هناك ضمان أن العينات متتالية لنفس الوجه؛ كان السيرفر سيستقبل لقطات متقطعة أو لعدة أشخاص.',
  callers: 'تُستدعى من `runFaceCheck()` بعد فتح الكاميرا وتحميل النماذج.',
  stages: [
    { title: 'التحضير: الكواشف والـ Canvas', from: 'var faceapi = window.faceapi;', to: "showFaceHint('Hold still and look straight at the camera for 7 seconds.');" },
    { title: 'الحلقة والإلغاء والإطار الجديد', from: 'while (performance.now() - startTime < NO_FACE_TIMEOUT_MS) {', to: 'lastPictureTime = video.currentTime;' },
    { title: 'خطة بديلة: CPU', from: 'var timeWithoutFace = performance.now() - lastFaceTime;', to: "console.error('Could not switch to the CPU backend:', e);" },
    { title: 'الصورة → Canvas → face-api.js', from: 'var width = Math.min(video.videoWidth || 640, 640);', to: 'var faces = await faceapi.detectAllFaces(canvas, detector).withFaceLandmarks().withFaceDescriptors();' },
    { title: 'وجه واحد كافٍ: جمع العينات', from: 'if (face !== null && face.detection.box.width >= MIN_FACE_WIDTH) {', to: 'return { descriptors: samples };' },
    { title: 'فقدان الوجه: إعادة الـ 7 ثوانٍ', from: '// No face, several faces, or a face too far away', to: "showFaceHint('Look straight at the camera with light on your face. The 7-second capture will restart.');" },
    { title: 'المهلة', from: "var noFace = new Error('No face detected.", to: 'throw noFace;' }
  ],
  notes: [
    { m: 'async function captureFaceSamples(video, onFrame) {', t: 'مدخلات: عنصر `video` الذي يعرض الكاميرا، و `onFrame` اختياري (يستعمله العرض التجريبي فقط؛ هنا `null`). المخرَج: Promise بـ `{ descriptors: [...] }`.', syn: ['async/await (JS)', 'Callbacks'] },
    { m: 'var fastDetector = new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.5 });', t: 'كاشف سريع: صورة داخلية 416 بكسل، ويقبل الوجه إن كانت الثقة ≥ 0.5.', syn: ['Objects'] },
    { m: 'var sensitiveDetector = new faceapi.TinyFaceDetectorOptions({ inputSize: 512, scoreThreshold: 0.3 });', t: 'كاشف أكثر حساسية (ضوء خافت/وجه أبعد): 512 بكسل وثقة ≥ 0.3. يُستعمل بعد 1.5 ثانية بلا وجه.' },
    { m: "var canvas = document.createElement('canvas');", t: '**لماذا Canvas؟** التعليق فوقه: بعض كروت الشاشة تعطي صورة سوداء إذا مُرِّر الفيديو مباشرة إلى المكتبة. ننسخ كل إطار إلى Canvas ثنائي الأبعاد أولًا.', syn: ['Canvas'] },
    { m: "var context = canvas.getContext('2d', { willReadFrequently: true });", t: '`willReadFrequently` تلميح للمتصفح أننا سنقرأ البكسلات كثيرًا (أسرع).' },
    { m: 'var samples = [];', t: 'مصفوفة العينات المجمّعة.', syn: ['Arrays'] },
    { m: 'var startTime = performance.now();', t: 'بداية المهلة الكلية (40 ثانية). `performance.now()` وقت دقيق بالملي ثانية.' },
    { m: 'var captureStartTime = null;    // when the current 7-second hold began (null = not holding)', t: 'null = لا يوجد «ثبات» جارٍ الآن.', syn: ['null'] },
    { m: 'var lastSampleTime = -Infinity;', t: '`-Infinity` يضمن أن أول وجه يعطي عينة فورًا (أي فرق ≥ 700).' },
    { m: 'while (performance.now() - startTime < NO_FACE_TIMEOUT_MS) {', t: 'حلقة حتى 40 ثانية. داخلها `await` فلا تتجمد الصفحة.', syn: ['while'] },
    { m: 'if (faceCaptureCancelled) {', t: 'زر الإلغاء غيّر العلم ⇒ نرمي خطأ الإلغاء عند الإطار التالي.' },
    { m: 'if (video.currentTime === lastPictureTime) {', t: 'لم تصل صورة جديدة من الكاميرا ⇒ انتظر الإطار التالي و `continue`. هكذا تأتي كل عينة من إطار مختلف (السيرفر يرفض العينات المتطابقة تمامًا).', syn: ['===', 'continue'] },
    { m: 'if (timeWithoutFace > 5000 && !triedCpu) {', t: 'بعد 5 ثوانٍ بلا وجه: جرّب الحساب على المعالج (بعض كروت الشاشة تعطي نتائج خاطئة). مرة واحدة فقط.' },
    { m: 'context.drawImage(video, 0, 0, width, height);', t: 'نسخ الإطار الحالي إلى الـ Canvas بعرض ≤ 640.', syn: ['Canvas'] },
    { m: 'if (timeWithoutFace > 1500) {', t: '**متى تتبدل الحساسية؟** بعد 1.5 ثانية بلا وجه صالح.' },
    { m: 'var faces = await faceapi.detectAllFaces(canvas, detector).withFaceLandmarks().withFaceDescriptors();', t: '**هنا تعمل المكتبة (Third-party)**: تكتشف كل الوجوه، تحدد 68 نقطة لكل وجه، وتحسب لكل وجه `descriptor` من 128 رقمًا. نطلب **كل** الوجوه لنعرف إن كان هناك أكثر من شخص.', syn: ['await', 'Method Chaining'] },
    { m: 'if (faces.length === 1) {', t: '**وجه واحد فقط** يُقبل. صفر أو اثنان ⇒ `face` يبقى null.', syn: ['==='] },
    { m: 'if (face !== null && face.detection.box.width >= MIN_FACE_WIDTH) {', t: 'وجه واحد **و** عرضه ≥ 110 بكسل.', syn: ['!==', '&&'] },
    { m: 'if (captureStartTime === null) {', t: 'بداية «ثبات» جديد.' },
    { m: 'var heldFor = lastFaceTime - captureStartTime;', t: 'كم مضى من الثبات المتصل.' },
    { m: 'if (lastFaceTime - lastSampleTime >= SAMPLE_MS || heldFor >= CAPTURE_MS) {', t: 'خذ عينة إذا مرّت 0.7 ثانية على آخر عينة، **أو** اكتملت 7 ثوانٍ (لضمان عينة أخيرة عند النهاية).', syn: ['||'] },
    { m: 'samples.push({ t: Math.round(heldFor), v: Array.from(face.descriptor) });', t: '**العينة**: `t` = الوقت منذ بداية الثبات (0، ~700، ~1400…). `v` = `face.descriptor` (نوعه `Float32Array` من 128 رقمًا) محوّلًا بـ `Array.from` إلى مصفوفة عادية حتى يصبح JSON. الصورة نفسها **لا** تُحفظ ولا تُرسل.', syn: ['Arrays', 'Objects'] },
    { m: 'if (heldFor >= CAPTURE_MS && samples.length >= 3) {', t: 'اكتملت 7 ثوانٍ ومعنا ≥ 3 عينات ⇒ أعد النتيجة.' },
    { m: 'return { descriptors: samples };', t: 'شكل البيانات النهائي: `{ descriptors: [ { t: 0, v: [128] }, { t: 702, v: [128] }, … ] }` — نفس شكل `FaceDescriptorSample` في C# (`T`, `V`).', syn: ['return', 'Objects'] },
    { m: 'captureStartTime = null;', n: 2, t: '**إعادة البدء**: لا وجه، أو عدة وجوه، أو وجه بعيد ⇒ تُمسح العينات وتبدأ 7 ثوانٍ جديدة.' },
    { m: 'samples = [];', n: 2, t: 'تُحذف العينات السابقة كلها — يجب أن تكون متصلة.' },
    { m: "var noFace = new Error('No face detected.", t: 'انتهت 40 ثانية ⇒ خطأ `code = \'noFace\'`.', syn: ['throw'] }
  ],
  vars: [{ s: 'بعد 7 ثوانٍ ناجحة (قيم تعليمية)', rows: [
    ['captureStartTime', 'null', '1234.5', 'performance.now() عند أول وجه صالح'],
    ['samples.length', '0', '11', 't = 0, 700, 1400 … 7000 تقريبًا'],
    ['samples[0]', '—', '{ t: 0, v: [-0.08, 0.12, …128] }', ''],
    ['heldFor', '0', '7016', ''],
    ['النتيجة', '—', '{ descriptors: samples }', '']
  ]}],
  fail: [
    { c: 'faceCaptureCancelled', r: 'throw cancelledError() ⇒ `runFaceCheck` finally يطفئ الكاميرا ⇒ `showBiometricError` يمسح الرسالة بهدوء.' },
    { c: 'faces.length > 1', r: 'إعادة الـ 7 ثوانٍ + تلميح "Only one person should be in view…".' },
    { c: 'face.detection.box.width < 110', r: 'إعادة + "Move a little closer to the camera."' },
    { c: '40 ثانية بلا نجاح', r: 'throw Error("No face detected…") بـ code = noFace.' }
  ],
  viva: {
    short: 'الدالة تقرأ إطارات الكاميرا وتمررها لـ face-api.js. تقبل فقط إطارًا فيه وجه واحد كبير بما يكفي، وتحتاج 7 ثوانٍ متصلة، وتأخذ عينة كل 0.7 ثانية. كل عينة 128 رقمًا ووقتها. إذا انقطع الوجه تبدأ من جديد، وبعد 40 ثانية تفشل.',
    long: 'نحضّر كاشفين، سريع وحساس، و Canvas لأن بعض الأجهزة تعطي صورة سوداء إذا مررنا الفيديو مباشرة. في الحلقة: نتوقف إن ضغط المستخدم إلغاء، ونتخطى الإطار إن لم تصل صورة جديدة حتى تكون كل عينة من إطار مختلف. ننسخ الإطار للـ Canvas ونستدعي detectAllFaces مع Landmarks و Descriptors. إن وُجد وجه واحد عرضه 110 بكسل على الأقل نكمل الثبات ونأخذ عينة كل 700ms، وعند 7 ثوانٍ وثلاث عينات على الأقل نعيدها. غير ذلك نمسح العينات ونعيد. الدالة لا تثبت أن الشخص حي؛ صورة ثابتة أمام الكاميرا يمكن أن تمر، وهذا حد معروف في المشروع.',
    follow: [
      { q: 'لماذا 128 رقمًا؟', a: 'هذا ما يخرجه نموذج face-api.js للتعرف على الوجوه (Face Embedding). نحن لا نختار العدد؛ لكن السيرفر يفحص أن الطول 128 بالضبط.' },
      { q: 'هل هذه Liveness Detection؟', a: 'لا. الثبات 7 ثوانٍ ووجه واحد ليسا كشفًا للحياة. صورة أو فيديو للشخص قد ينجح. مذكور صراحة في تعليقات الكود.' }
    ]
  }
});

OA_DOC('bio.runFaceCheck', {
  idea: 'دالة **عامة** لكل عمليات الوجه: (1) اطلب Token من `challengeUrl`، (2) افتح الكاميرا وحمّل النماذج، (3) التقط العينات، (4) أرسل Token + العينات + `extraFields` إلى `submitUrl` وأعد الرد. نفس الدالة تخدم التسجيل والدخول لأن الفرق فقط في العناوين والحقول الإضافية.',
  callers: 'التسجيل: `enrollFace()` بـ `(\'/Biometrics/FaceEnrollChallenge\', {password}, \'/Biometrics/FaceEnroll\', {replace})`. الدخول: `runFaceLogin()` بـ `(\'/Biometrics/FaceChallenge\', {}, \'/Biometrics/FaceLogin\', {returnUrl})`. ومن PendingApproval للمورد المعتمد: `signInWithFaceFromSetupPage()`.',
  notes: [
    { m: 'async function runFaceCheck(challengeUrl, challengeBody, submitUrl, extraFields) {', t: 'أربعة مدخلات: عنوان طلب الـ Token، جسمه، عنوان الإرسال، وحقول تُضاف لجسم الإرسال.', syn: ['Functions', 'async/await (JS)'] },
    { m: "var video = document.getElementById('faceVideo');", t: 'عنصر الفيديو في الصفحة.', syn: ['getElementById'] },
    { m: 'faceCaptureCancelled = false;', t: 'نبدأ بلا إلغاء.' },
    { m: "tellIllustration('authstudio:face', { state: 'requesting' });", t: 'يخبر الرسوم المتحركة فقط بما يحدث (لا يقرر شيئًا).' },
    { m: 'var challenge = await postJson(challengeUrl, challengeBody);', t: '**الخطوة 1: الـ Token أولًا.** في التسجيل يتحقق السيرفر هنا من كلمة المرور؛ إن كانت خاطئة ترمي `postJson` خطأً **قبل فتح الكاميرا**. الرد: `{ token, expiresInSeconds: 90 }`.', syn: ['await'] },
    { m: 'await startCamera(video);', t: '**الخطوة 2** [[fn:bio.startCamera]].' },
    { m: 'await loadFaceModels(); // usually already loaded in the background', t: 'غالبًا جاهزة من التحميل المسبق.' },
    { m: 'var capture = await captureFaceSamples(video, null);', t: '**الخطوة 3** [[fn:bio.captureFaceSamples]] ⇒ `{ descriptors }`.' },
    { m: 'var body = { token: challenge.token, descriptors: capture.descriptors };', t: '**بناء جسم JSON**: الـ Token والعينات. يطابق `FaceSubmission` في C# (`Token`, `Descriptors`). ASP.NET Core يطابق الأسماء بدون حساسية لحالة الأحرف.', syn: ['Objects'] },
    { m: 'for (var name in extraFields) {', t: '`for...in` يمر على أسماء خصائص Object: يضيف `replace` (تسجيل) أو `returnUrl` (دخول) إلى الجسم.', syn: ['for'] },
    { m: 'var result = await postJson(submitUrl, body);', t: '**الخطوة 4**: إرسال إلى `FaceEnroll` أو `FaceLogin`. رد خطأ ⇒ Exception.' },
    { m: '} finally {', t: 'مهما حدث (نجاح، خطأ، إلغاء) تُطفأ الكاميرا.', syn: ['try/catch/finally (JS)'] },
    { m: 'stopCamera(video);', n: 3, t: 'الكاميرا تنطفئ دائمًا في النهاية.' }
  ],
  vars: [{ s: 'التسجيل (قيم تعليمية)', rows: [
    ['challengeUrl', '—', "'/Biometrics/FaceEnrollChallenge'", ''],
    ['challenge', 'undefined', "{ token: 'q3Zk…', expiresInSeconds: 90 }", ''],
    ['capture.descriptors.length', '—', '11', ''],
    ['body', '—', "{ token, descriptors, replace: true }", ''],
    ['result', '—', '{ succeeded: true }', '']
  ]}],
  viva: {
    short: 'runFaceCheck دالة عامة: تطلب Token لمرة واحدة، تفتح الكاميرا، تلتقط العينات، ثم ترسلها مع الـ Token. التسجيل والدخول يستعملانها بعناوين مختلفة.',
    follow: [{ q: 'لماذا نطلب Challenge قبل فتح الكاميرا؟', a: 'لسببين: في التسجيل تُفحص كلمة المرور فلا نفتح الكاميرا لمن لا يعرفها، ولأن الـ Token لمرة واحدة ومحدود الوقت يمنع إعادة إرسال طلب مسجّل سابقًا (Replay).' }]
  }
});

OA_DOC('bio.tellIllustration', {
  idea: 'ترسل CustomEvent إلى `#authStudio` حتى ترسم الرسوم المتحركة ما حدث. **لا تؤثر في المصادقة**؛ الصفحات بلا رسوم تتجاهلها.',
  notes: [{ m: 'studio.dispatchEvent(new CustomEvent(eventName, { detail: details }));', t: '`CustomEvent` حدث نعرّفه نحن، و `detail` بياناته.', syn: ['CustomEvent'] }]
});
OA_DOC('bio.prefersReducedMotion', {
  idea: 'تسأل المتصفح: هل طلب المستخدم تقليل الحركة (إعداد إمكانية الوصول)؟ تُستعمل لإلغاء التأخير قبل الانتقال.',
  notes: [{ m: "return window.matchMedia('(prefers-reduced-motion: reduce)').matches;", t: 'Media Query من JavaScript.' }]
});
OA_DOC('bio.goToAfterSignIn', {
  idea: 'بعد نجاح الدخول: تنتقل إلى العنوان الذي **اختاره السيرفر** (`redirect`)، مع تأخير صغير للرسوم. المتصفح لا يختار الوجهة.',
  notes: [{ m: 'window.location.href = redirect;', t: 'تغيير `location.href` يجعل المتصفح يفتح العنوان (GET) ومعه Cookie الدخول الجديدة.', syn: ['window.location'] }]
});
OA_DOC('bio.showBiometricStatus', { idea: 'تكتب سطر الحالة `#bio-status` بلون (info/success/danger).', notes: [{ m: 'box.textContent = text;', t: '`textContent` (وليس innerHTML) فلا يُفسَّر أي HTML في الرسالة.' }] });
OA_DOC('bio.showFaceHint', { idea: 'تكتب التلميح تحت الكاميرا `#faceHint`.' });
OA_DOC('bio.showCameraPanel', { idea: 'تُظهر أو تخفي لوحة الكاميرا؛ الإخفاء يخفي زر الإلغاء أيضًا.' });
OA_DOC('bio.showFaceCancelButton', { idea: 'تُظهر زر «Cancel and close the camera» أثناء الفحص.' });
OA_DOC('bio.setBiometricButtonsDisabled', {
  idea: 'تعطّل كل أزرار `#bio-root` أثناء العملية (منع ضغطتين)، ما عدا الأزرار التي تحمل `data-bio-keep` مثل الإلغاء.',
  notes: [{ m: "if (!buttons[i].hasAttribute('data-bio-keep')) {", t: 'استثناء زر الإلغاء.' }]
});
OA_DOC('bio.showBiometricError', {
  idea: 'تعرض الخطأ: الإلغاء يمسح الرسالة بهدوء؛ غيره يظهر بالأحمر ويُبلغ الرسوم (failed أو restart).',
  notes: [{ m: "if (error && error.code === 'cancelled') {", t: 'الإلغاء ليس خطأً حقيقيًا.' }]
});
OA_DOC('bio.enrollmentPassword', { idea: 'تقرأ قيمة `#bioPassword` أو نصًا فارغًا.', notes: [{ m: "var input = document.getElementById('bioPassword');", t: 'حقل «Current password» في PendingApproval.' }] });

OA_DOC('bio.enrollFace', {
  idea: 'ما يحدث عند الضغط على «Start face enrollment»: تقرأ كلمة المرور الحالية وخيار الاستبدال، تعطّل الأزرار، تستدعي `runFaceCheck` بعناوين التسجيل، ثم تعرض النجاح وتنتقل إلى `data-enrolled-url` (أو تعيد تحميل صفحة الإعدادات). منطق الواجهة فقط؛ القرار الأمني كله على السيرفر.',
  callers: '`setUpBiometricButtons()` تربطها: `faceEnrollButton.addEventListener(\'click\', enrollFace)`.',
  notes: [
    { m: 'async function enrollFace() {', t: 'دالة Event Handler غير متزامنة.', syn: ['async/await (JS)'] },
    { m: 'var password = enrollmentPassword();', t: '**من أين تُقرأ كلمة المرور؟** من الحقل `#bioPassword` عبر [[fn:bio.enrollmentPassword]].' },
    { m: 'if (!password) {', t: 'نص فارغ = falsy ⇒ رسالة ولا طلب.', syn: ['!', 'Truthy / Falsy'] },
    { m: "var replaceBox = document.getElementById('faceReplace');", t: 'مربع «استبدال» موجود في صفحة إعدادات الوجه فقط.' },
    { m: 'var replace = true;', t: '**معنى `replace`**: true = احذف العينات القديمة واحفظ الجديدة. في PendingApproval لا يوجد المربع، فتبقى true.' },
    { m: "if (!document.getElementById('authStudio')) {", t: 'صفحات بلا رسوم: أظهر الكاميرا فورًا.' },
    { m: 'setBiometricButtonsDisabled(true);', t: 'منع الضغط المتكرر.' },
    { m: "await runFaceCheck('/Biometrics/FaceEnrollChallenge', { password: password }, '/Biometrics/FaceEnroll', { replace: replace });", t: '**السطر الأهم**: نفس `runFaceCheck` العامة مع عناوين التسجيل. `{ password: password }` يصبح `EnrollStartRequest.Password` على السيرفر.', syn: ['await', 'Objects'] },
    { m: "var nextUrl = root.getAttribute('data-enrolled-url');", t: 'إلى أين بعد النجاح؟ في PendingApproval: `?handler=Enrolled` (يسجل الخروج ويعيد إلى Login).', syn: ['data-* attributes'] },
    { m: 'if (prefersReducedMotion()) {', t: 'بلا حركة ⇒ بلا تأخير.' },
    { m: 'setTimeout(function () { window.location.href = nextUrl; }, delay);', t: '`setTimeout`: نفّذ الدالة بعد 1750ms (لتنتهي رسوم النجاح). الدالة المجهولة Callback.', syn: ['setTimeout', 'Callbacks'] },
    { m: 'window.location.reload();', t: 'صفحة الإعدادات: أعد التحميل لترى العدد الجديد.' },
    { m: "showBiometricError(error, 'face');", t: '**catch**: أي خطأ من أي خطوة (كلمة مرور خاطئة 401، رفض الكاميرا، لا وجه، رد FaceEnroll 400) يصل هنا.' },
    { m: '} finally {', t: 'دائمًا: أخفِ الكاميرا وأعد تفعيل الأزرار.', syn: ['try/catch/finally (JS)'] }
  ],
  next: 'داخل `runFaceCheck` يذهب أول طلب إلى [[fn:Ctl.FaceEnrollChallenge]].',
  fail: [
    { c: '!password', r: 'رسالة "Enter your current password…" ولا طلب.' },
    { c: 'كلمة مرور خاطئة', r: 'السيرفر 401 ⇒ postJson يرمي ⇒ catch ⇒ "The password is not correct." — الكاميرا لم تُفتح.' },
    { c: 'رفض إذن الكاميرا', r: 'startCamera يرمي ⇒ catch ⇒ "Camera access was denied…".' },
    { c: 'FaceEnroll يرد 400', r: 'مثل "The captured samples are not all the same face…" ⇒ catch ⇒ رسالة حمراء.' }
  ],
  viva: {
    short: 'enrollFace هي معالج زر التسجيل: تقرأ كلمة المرور وخيار الاستبدال، ثم تستدعي runFaceCheck بعناوين التسجيل، وعند النجاح تنتقل إلى عنوان data-enrolled-url. كل التحقق الأمني على السيرفر.',
    follow: [{ q: 'لماذا try/catch/finally؟', a: 'try للخطوات، catch لعرض أي خطأ من السيرفر أو الكاميرا، finally لإعادة الأزرار وإخفاء الكاميرا في كل الحالات.' }]
  }
});

OA_DOC('bio.signInWithFaceFromSetupPage', {
  idea: 'مورد **معتمد** مسجّل بكلمة المرور على PendingApproval: يؤكد وجهه ليدخل الـ Workspace. نفس `runFaceCheck` بعناوين `FaceSetupChallenge` و `FaceSetupLogin`.',
  notes: [{ m: "var result = await runFaceCheck('/Biometrics/FaceSetupChallenge', { password: password }, '/Biometrics/FaceSetupLogin', { returnUrl: '/Supplier' });", t: 'مثال ثالث على أن `runFaceCheck` عامة.' }]
});

OA_DOC('bio.setUpBiometricButtons', {
  idea: 'تُنفَّذ عند `DOMContentLoaded`: تبحث عن الأزرار الموجودة في الصفحة الحالية وتربط كلًا منها بدالته. إن لم يوجد زر (null) لا تفعل شيئًا، لذلك يعمل الملف نفسه في عدة صفحات.',
  notes: [
    { m: "var faceEnrollButton = document.getElementById('btnFaceEnroll');", t: 'زر التسجيل في PendingApproval.', syn: ['getElementById'] },
    { m: "faceEnrollButton.addEventListener('click', enrollFace);", t: '**هنا يرتبط الزر بالدالة.** نمرر `enrollFace` بدون أقواس: نمرر الدالة نفسها (Callback) ولا ننفذها الآن.', syn: ['addEventListener', 'Callbacks'] },
    { m: 'preloadFaceModels();', t: 'ابدأ تحميل النماذج مبكرًا.' },
    { m: 'faceCaptureCancelled = true; // captureFaceSamples() stops at the next picture', t: 'زر الإلغاء يغيّر العلم فقط.' },
    { m: "window.addEventListener('pagehide', function () {", t: 'مغادرة الصفحة تطفئ الكاميرا دائمًا.' }
  ]
});
