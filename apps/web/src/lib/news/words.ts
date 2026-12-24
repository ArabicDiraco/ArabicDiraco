import type { Lang } from './articleView';

interface NewsWords {
  cover: string;
  latest: string;
  more: string;
  stories: string;
  subjects: string;
  page: (n: number, of: number) => string;
  previous: string;
  next: string;
  by: (name: string) => string;
  read: (publisher: string) => string;
  beginning: (publisher: string) => string;
  upNext: string;
  recommended: string;
  all: string;
  back: (subject: string | undefined) => string;
  minutes: (n: number) => string;
  none: string;
  noneText: string;
}

/** The words around the stories, in the language of the stories. */
export const newsWords: Record<Lang, NewsWords> = {
  en: {
    cover: 'Cover story',
    latest: 'Latest',
    more: 'More stories',
    stories: 'Stories',
    subjects: 'News sections',
    page: (n, of) => `Page ${n} of ${of}`,
    previous: 'Previous page',
    next: 'Next page',
    by: (name) => `By ${name}`,
    read: (publisher) => `Read the full story at ${publisher}`,
    beginning: (publisher) => `This is the beginning of a story by ${publisher}. It opens on their website.`,
    upNext: 'Up next',
    recommended: 'Recommended',
    all: 'See all',
    back: (subject) => `Back to ${subject || 'News'}`,
    minutes: (n) => `${n} min read`,
    none: 'No stories yet',
    noneText: 'There are no stories in this section right now.'
  },
  ar: {
    cover: 'الخبر الرئيسي',
    latest: 'آخر الأخبار',
    more: 'مزيد من الأخبار',
    stories: 'الأخبار',
    subjects: 'أقسام الأخبار',
    page: (n, of) => `صفحة ${n} من ${of}`,
    previous: 'الصفحة السابقة',
    next: 'الصفحة التالية',
    by: (name) => name,
    read: (publisher) => `اقرأ الخبر كاملًا على موقع ${publisher}`,
    beginning: (publisher) => `هذه بداية خبر من ${publisher}، ويُفتح النص الكامل على موقعهم.`,
    upNext: 'اقرأ أيضًا',
    recommended: 'قد يهمك أيضًا',
    all: 'عرض الكل',
    back: () => 'العودة إلى الأخبار',
    minutes: (n) => `مدة القراءة: ${n} د`,
    none: 'لا توجد أخبار الآن',
    noneText: 'لم تصلنا أخبار جديدة بعد. عُد بعد قليل.'
  }
};
