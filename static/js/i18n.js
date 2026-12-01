export const I18N = {
  ar: {
    brand: 'سكينة',
    tagline: 'رفيقك إلى الطمأنينة',
    greetingMain: 'السلام عليكم، أهلاً بك في سكينة',
    nav: {
      home: 'الرئيسية',
      quran: 'القرآن',
      adhkar: 'الأذكار',
      prayer: 'الصلاة',
      charity_hub: 'الخير',
      tasbeeh: 'التسبيح',
      audio: 'الصوتيات',
      duas: 'الأدعية',
      hadith: 'الحديث',
      sunnah: 'السنن',
      names: 'أسماء الله الحسنى',
      stories: 'قصص الأنبياء',
      calendar: 'التقويم الهجري',
      ramadan: 'رمضان',
      friday: 'الجمعة',
      bedtime: 'وضع النوم',
      sadaqah: 'الصدقة الجارية',
      cards: 'بطاقات المشاركة',
      library: 'المفضلة والمكتبة',
      notifications: 'الإشعارات',
      profile: 'الملف الشخصي',
      settings: 'الإعدادات',
      admin: 'لوحة الإدارة',
      auth: 'الحساب',
    },
    prayers: {
      fajr: 'الفجر',
      sunrise: 'الشروق',
      dhuhr: 'الظهر',
      asr: 'العصر',
      maghrib: 'المغرب',
      isha: 'العشاء',
    },
  },
  en: {
    brand: 'SAKINA',
    tagline: 'Your Companion to Serenity',
    greetingMain: 'As-salamu alaykum, welcome to SAKINA',
    nav: {
      home: 'Home',
      quran: 'Quran',
      adhkar: 'Adhkar',
      prayer: 'Prayer',
      charity_hub: 'Goodness',
      tasbeeh: 'Tasbeeh',
      audio: 'Audio Library',
      duas: 'Duas',
      hadith: 'Hadith',
      sunnah: 'Daily Sunnah',
      names: '99 Names',
      stories: 'Stories',
      calendar: 'Hijri Calendar',
      ramadan: 'Ramadan',
      friday: 'Friday',
      bedtime: 'Bedtime Mode',
      sadaqah: 'Sadaqah Jariyah',
      cards: 'Sharing Cards',
      library: 'Favorites & Library',
      notifications: 'Notifications',
      profile: 'Profile',
      settings: 'Settings',
      admin: 'Admin Dashboard',
      auth: 'Account',
    },
    prayers: {
      fajr: 'Fajr',
      sunrise: 'Sunrise',
      dhuhr: 'Dhuhr',
      asr: 'Asr',
      maghrib: 'Maghrib',
      isha: 'Isha',
    },
  },
};

export function getTimeMessage(lang = 'ar') {
  const h = new Date().getHours();
  if (lang === 'en') {
    if (h >= 4 && h < 7) return 'Blessed Fajr dawn — start your day with remembrance and serenity.';
    if (h >= 7 && h < 12) return 'A peaceful morning — remember your Morning Adhkar and Duha prayer.';
    if (h >= 12 && h < 16) return 'Calm afternoon — take a quiet moment with a page of the Quran.';
    if (h >= 16 && h < 20) return 'Serene evening — time for Evening Adhkar and gratitude.';
    return 'Peaceful night — wind down with bedtime Adhkar and Witr prayer.';
  }
  if (h >= 4 && h < 7) return 'فجرٌ مبارك — ابدأ يومك بذكر الله ونور القرآن لتسكن روحك.';
  if (h >= 7 && h < 12) return 'صباحٌ مطمئن — لا تنسَ أذكار الصباح وركعتي الضحى بقلب حاضر.';
  if (h >= 12 && h < 16) return 'ظهيرة هادئة — خذ استراحة روحانية مع وردك اليومي من القرآن.';
  if (h >= 16 && h < 20) return 'مساءٌ عامر بالسكينة — حان وقت أذكار المساء والشكر على نعم الله.';
  return 'ليلةٌ هادئة — اختم يومك بأذكار النوم وصلاة الوتر والرضا بقضاء الله.';
}

export function t(lang, path) {
  const dict = I18N[lang] || I18N.ar;
  return path.split('.').reduce((acc, key) => (acc && acc[key] !== undefined ? acc[key] : path), dict);
}
