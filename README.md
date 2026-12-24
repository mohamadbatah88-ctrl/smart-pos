# نقطة البيع — دليل التشغيل

## تشغيل فوري
افتح `index.html`. المدير: **1234** — الكاشير: **0000** (غيّرهم من الإعدادات).
في هذا الوضع البيانات على الجهاز فقط، والمدير والكاشير يشتغلوا على نفس الجهاز.

## الرفع على GitHub Pages
1. repository جديد (مثلاً `pos`) ← uploading an existing file.
2. اسحب **محتويات** المجلد كلها، ومنها مجلدات `css` و`js` و`icons`.
3. Settings ← Pages ← Deploy from a branch ← main ← / (root) ← Save.

## ربط Firebase (مشروع جديد مستقل عن أي برنامج آخر)
1. Add project ← بدون Analytics.
2. Authentication ← Email/Password ← Enable. من Users أضف حساب المدير.
3. Authentication ← Settings ← User actions: اقفل **Enable create (sign-up)**.
4. Authentication ← Settings ← Authorized domains: أضف `اسمك.github.io`.
5. Firestore ← Create database ← Production mode (لا تفعّل Blaze).
6. Rules: الصق `firestore.rules` **بعد تغيير الإيميل** ← Publish.
7. في `js/config.js`: ضع المفاتيح، و`ADMIN_EMAIL` = إيميل المدير بحروف صغيرة.
8. ادخل بحساب المدير.

## إضافة كاشير
1. Firebase ← Authentication ← Add user.
2. في البرنامج: الموظفين ← + كاشير ← نفس الإيميل.

## الطابعة والباركود
- قارئ USB يعمل مباشرة (اضبط الكيبورد إنجليزي).
- في نافذة الطباعة: الطابعة الحرارية، Margins = None، وألغِ Headers and footers.

## ملاحظات قبل البيع
- صلاحيات الكاشير محمية بقواعد Firebase، لكن القواعد لا تعيد حساب أسعار الفاتورة: كاشير خبير تقنياً يقدر يتلاعب أو يطّلع على التكلفة. مناسب لكاشير موثوق.
- البيع من جهازين بدون إنترنت قد يجعل المخزون بالسالب؛ راجعه بعد رجوع النت.
- صدّر نسخة احتياطية أسبوعياً.
- لكل عميل مشروع Firebase ورابط منفصل.
