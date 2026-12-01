# دليل نشر تطبيق سكينة | SAKINA على GitHub + Supabase + Vercel وتحويله إلى APK

تم تجهيز التطبيق ليعمل تلقائياً مع **PostgreSQL + Storage في Supabase** عند النشر على **Vercel**، بينما يستخدم SQLite محلياً عند التشغيل على جهازك.

---

## الخطوة 1: تجهيز Supabase (قاعدة البيانات + التخزين)

1. افتح لوحة تحكم مشروعك في **Supabase**.
2. من **Project Settings -> Database** انسخ رابط الاتصال **Connection String (URI)** (اختر **Transaction Pooler / IPv4** مثل:
   `postgresql://postgres.[PROJECT-REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres`).
   > لا تقلق بشأن الجداول: عند أول طلب على Vercel سيقوم التطبيق بإنشاء جميع الجداول وزراعة المحتوى الأساسي (114 سورة، 99 اسماً، الأذكار، الأحاديث، القراء، إلخ) تلقائياً!
3. لحفظ صور صفحات **الصدقة الجارية** وملفات الإدارة بشكل دائم:
   - اذهب إلى **Storage** وأنشئ Bucket جديد باسم `sakina-uploads` واجعله **Public bucket**.
   - من **Project Settings -> API** انسخ:
     - `Project URL` (لـ `SUPABASE_URL`)
     - `service_role` secret key (لـ `SUPABASE_SERVICE_ROLE_KEY`)

---

## الخطوة 2: رفع الكود إلى GitHub

من داخل مجلد `sakina`:

```bash
git init
git add .
git commit -m "Initial SAKINA Islamic Web App"
git branch -M main
git remote add origin https://github.com/USERNAME/sakina.git
git push -u origin main
```

---

## الخطوة 3: النشر على Vercel

1. ادخل على **Vercel** واختر **Add New -> Project** ثم اربط مستودع `sakina` من GitHub.
2. قبل الضغط على **Deploy**، أضف متغيرات البيئة (**Environment Variables**):
   - `DATABASE_URL`: رابط PostgreSQL Pooler من Supabase.
   - `SAKINA_SECRET_KEY`: أي نص عشوائي طويل وآمن لتوقيع JWT (مثلاً 48 حرفاً).
   - `SUPABASE_URL`: رابط مشروعك في Supabase.
   - `SUPABASE_SERVICE_ROLE_KEY`: مفتاح `service_role` من Supabase.
   - `SUPABASE_STORAGE_BUCKET`: `sakina-uploads`
3. اضغط **Deploy**. سيتكفل [vercel.json](vercel.json) و[api/index.py](api/index.py) بتشغيل FastAPI وتقديم الواجهة.

---

## الخطوة 4: استخراج ملف الـ APK (و AAB لمتجر Google Play)

بعد حصولك على رابط Vercel (مثل `https://sakina-app.vercel.app`):

1. افتح موقع **PWABuilder** (`https://www.pwabuilder.com`).
2. أدخل رابط موقعك على Vercel واضغط **Start**.
3. اختر **Package for stores -> Android**.
4. حمّل حزمة الاندرويد، وستجد بداخلها:
   - `app-release-signed.apk` (للتثبيت المباشر على أي هاتف أندرويد).
   - `app-release-bundle.aab` (للرفع على Google Play).
   - `assetlinks.json` (لإزالة شريط المتصفح وجعله تطبيقاً بملء الشاشة).
5. لإزالة شريط المتصفح (TWA Verification):
   - انسخ محتوى ملف `assetlinks.json` الذي أعطاه لك PWABuilder.
   - أضفه في Vercel كمتغير بيئة باسم `ASSETLINKS_JSON` وأعد النشر (Redeploy).
   - سيخدمه التطبيق تلقائياً على `/.well-known/assetlinks.json`.
