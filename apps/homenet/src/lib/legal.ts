import type { Lang } from './i18n';

/**
 * Privacy and terms of HomeNet, for the site and the app. They describe what the code does: change them together with
 * what is stored about members (`deleteAccount` in accountStore.ts) or who gets to see it.
 */
export type LegalKey = 'privacy' | 'terms';
export interface LegalPage {
  title: string;
  updated: string;
  parts: { title: string; text: string }[];
}

export const LEGAL_UPDATED = '2026-12-23';
const updated = LEGAL_UPDATED;

export const LEGAL: Record<Lang, Record<LegalKey, LegalPage>> = {
  en: {
    privacy: {
      title: 'Privacy policy',
      updated,
      parts: [
        {
          title: 'Who we are',
          text: 'HomeNet (homenet.ae) is a service of Arabic Diraco in Dubai, United Arab Emirates. For questions about your data, write to desk@homenet.ae.'
        },
        {
          title: 'Without an account',
          text: 'You can look at homes without an account. Homes you save stay on your phone or in your browser. Your internet address is used to see which country you are in, because HomeNet is not open in every country. We look that up in a list on our own server, so no other company gets your address for it. We do not ask for your exact location.'
        },
        {
          title: 'With an account',
          text: 'You sign in with AUTHENTIC. We receive an account number and, when you share it, your email address and the name of your device. We store what you add yourself: your name, photo, phone number, text about you, agency and licence number, your listings with their permit numbers and photos, saved homes and searches, your messages, and the people you blocked. From photos we remove the place, the time and the camera.'
        },
        {
          title: 'When you send us a request',
          text: 'For a viewing, a question or a mortgage request we store your name, email address, phone number and message. For a viewing, the owner and the advisor of the home see them too. To stop abuse, we count for some minutes how many forms come from one internet address.'
        },
        {
          title: 'Who sees what',
          text: 'When you place a home or are an agent, your name, photo, text and phone number are public. Leave the phone number empty when you do not want that. The advisor that you choose for a home can see it before it is online. Messages are for you and the other person. When someone reports a chat, our desk can read its latest messages. We do not sell your data, we do not show advertisements, and we do not follow you in other apps or websites.'
        },
        {
          title: 'How long we keep it',
          text: 'We keep your data as long as you have an account. You can delete your account yourself under Account → Profile → Delete account. Your profile, photos, listings, saved homes and searches, messages and requests are then removed at once. Reports about abuse are kept for as long as we need them to keep HomeNet safe.'
        },
        {
          title: 'Your rights',
          text: 'You can see and change your data in your profile, ask us for a copy, or ask us to correct or remove it. Write to desk@homenet.ae.'
        }
      ]
    },
    terms: {
      title: 'Terms of use',
      updated,
      parts: [
        {
          title: 'Using HomeNet',
          text: 'HomeNet brings together people who offer a home in Dubai and people who look for one. By using HomeNet you agree to these terms. You must be 18 or older to have an account.'
        },
        {
          title: 'What you place',
          text: 'Only place a home that you own or may offer, with correct details, a real price and your own photos. Every home needs the permit number of the Dubai Land Department. HomeNet checks a home before it goes online and after a change, and can send it back. You stay responsible for the permit and the details. You keep the rights to your photos and texts, and allow HomeNet to show them.'
        },
        {
          title: 'No abuse',
          text: 'There is no tolerance for abuse or objectionable content. Not allowed are: fraud and fake listings, threats, hate, harassment, sexual content, spam, and personal details of others. You can report a home, a person or a chat, and block people. We look at reports within 24 hours, remove what is not allowed and close the account of those who do this.'
        },
        {
          title: 'Prices, maps and figures',
          text: 'The mortgage calculator, market figures, 3D homes and maps are there to give you an idea. They are not advice and not an offer. Always check the details of a home, the title deed and the costs before you sign or pay.'
        },
        {
          title: 'Buying and renting',
          text: 'HomeNet is not a party to an agreement between members. Payments do not go through HomeNet.'
        },
        {
          title: 'Ending',
          text: 'You can delete your account at any time. We can remove content or close an account that breaks these terms. The law of the United Arab Emirates as applied in Dubai applies to these terms.'
        }
      ]
    }
  },
  ar: {
    privacy: {
      title: 'سياسة الخصوصية',
      updated,
      parts: [
        {
          title: 'من نحن',
          text: 'هوم نت (homenet.ae) خدمة من درعكو العربية في دبي، الإمارات العربية المتحدة. للأسئلة عن بياناتك، راسلنا على desk@homenet.ae.'
        },
        {
          title: 'بدون حساب',
          text: 'يمكنك تصفّح المنازل بدون حساب. تبقى المنازل التي تحفظها على هاتفك أو في متصفحك. نستخدم عنوان الإنترنت الخاص بك لمعرفة البلد الذي أنت فيه، لأن هوم نت غير متاح في كل البلدان. نبحث عن ذلك في قائمة على خادمنا، فلا تحصل أي شركة أخرى على عنوانك لهذا الغرض. لا نطلب موقعك الدقيق.'
        },
        {
          title: 'مع حساب',
          text: 'تسجّل الدخول عبر AUTHENTIC. نستلم رقم حساب، وكذلك بريدك الإلكتروني واسم جهازك إذا شاركتهما. ونحفظ ما تضيفه بنفسك: اسمك وصورتك ورقم هاتفك ونبذة عنك والوكالة ورقم الرخصة، وإعلاناتك مع أرقام تصاريحها وصورها، والمنازل وعمليات البحث المحفوظة، ورسائلك، والأشخاص الذين حظرتهم. ونزيل من الصور المكان والوقت ونوع الكاميرا.'
        },
        {
          title: 'عندما ترسل إلينا طلبًا',
          text: 'لطلب معاينة أو سؤال أو تمويل نحفظ اسمك وبريدك الإلكتروني ورقم هاتفك ورسالتك. وفي طلب المعاينة يراها أيضًا مالك المنزل ومستشاره. ولمنع الإساءة نحسب لبضع دقائق عدد النماذج المرسلة من عنوان إنترنت واحد.'
        },
        {
          title: 'من يرى ماذا',
          text: 'عندما تنشر منزلًا أو تكون وسيطًا، يكون اسمك وصورتك ونبذتك ورقم هاتفك عامة. اترك رقم الهاتف فارغًا إذا كنت لا تريد ذلك. يمكن للمستشار الذي تختاره لمنزل أن يراه قبل نشره. الرسائل لك وللطرف الآخر. عندما يبلّغ أحد عن محادثة، يمكن لفريقنا قراءة آخر رسائلها. لا نبيع بياناتك، ولا نعرض إعلانات تجارية، ولا نتتبعك في تطبيقات أو مواقع أخرى.'
        },
        {
          title: 'مدة الاحتفاظ بها',
          text: 'نحتفظ ببياناتك ما دام لديك حساب. يمكنك حذف حسابك بنفسك من حسابي ← الملف الشخصي ← حذف الحساب. عندها يُحذف فورًا ملفك وصورك وإعلاناتك والمنازل وعمليات البحث المحفوظة ورسائلك وطلباتك. نحتفظ ببلاغات الإساءة ما دمنا نحتاجها للحفاظ على أمان هوم نت.'
        },
        {
          title: 'حقوقك',
          text: 'يمكنك الاطلاع على بياناتك وتغييرها في ملفك الشخصي، أو طلب نسخة منها، أو طلب تصحيحها أو حذفها. راسلنا على desk@homenet.ae.'
        }
      ]
    },
    terms: {
      title: 'شروط الاستخدام',
      updated,
      parts: [
        {
          title: 'استخدام هوم نت',
          text: 'يجمع هوم نت بين من يعرض منزلًا في دبي ومن يبحث عن منزل. باستخدامك هوم نت فإنك توافق على هذه الشروط. يجب أن يكون عمرك 18 عامًا أو أكثر ليكون لديك حساب.'
        },
        {
          title: 'ما تنشره',
          text: 'انشر فقط منزلًا تملكه أو يحق لك عرضه، مع تفاصيل صحيحة وسعر حقيقي وصور خاصة بك. يحتاج كل منزل إلى رقم تصريح من دائرة الأراضي والأملاك في دبي. يراجع هوم نت المنزل قبل نشره وبعد كل تغيير، ويمكنه إعادته إليك. تبقى أنت مسؤولًا عن التصريح والتفاصيل. تبقى حقوق صورك ونصوصك لك، وتسمح لهوم نت بعرضها.'
        },
        {
          title: 'لا للإساءة',
          text: 'لا تسامح مع الإساءة أو المحتوى المرفوض. يُمنع: الاحتيال والإعلانات الوهمية، والتهديد، والكراهية، والمضايقة، والمحتوى الجنسي، والرسائل المزعجة، والبيانات الشخصية للآخرين. يمكنك الإبلاغ عن منزل أو شخص أو محادثة، وحظر الأشخاص. ننظر في البلاغات خلال 24 ساعة، ونزيل ما هو ممنوع ونغلق حساب من يفعل ذلك.'
        },
        {
          title: 'الأسعار والخرائط والأرقام',
          text: 'حاسبة التمويل وأرقام السوق والمنازل ثلاثية الأبعاد والخرائط تعطيك فكرة فقط. وهي ليست نصيحة ولا عرضًا. تحقق دائمًا من تفاصيل المنزل وسند الملكية والتكاليف قبل أن توقّع أو تدفع.'
        },
        {
          title: 'الشراء والإيجار',
          text: 'هوم نت ليس طرفًا في أي اتفاق بين الأعضاء. ولا تمر المدفوعات عبر هوم نت.'
        },
        {
          title: 'الإنهاء',
          text: 'يمكنك حذف حسابك في أي وقت. ويمكننا إزالة المحتوى أو إغلاق حساب يخالف هذه الشروط. تخضع هذه الشروط لقانون دولة الإمارات العربية المتحدة المطبق في دبي.'
        }
      ]
    }
  }
};
