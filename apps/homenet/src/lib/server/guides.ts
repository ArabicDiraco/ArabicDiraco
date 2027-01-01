/**
 * The guides a database starts with; from then on they are edited in Admin.
 * Every fact was looked up in December 2026 with the Dubai Land Department and in the laws of Dubai: Resolution 30 of 2013
 * (registration fee), Law 8 of 2007 (escrow accounts), Law 26 of 2007 and Law 33 of 2008 (renting), Decree 43 of 2013 (rent).
 */
export interface Guide {
  id: string;
  slug: string;
  title: string;
  category: string;
  summary: string;
  body: string;
  imageUrl: string;
  ar: { title: string; category: string; summary: string; body: string };
}

export const GUIDES: Guide[] = [
  {
    id: 'hng_real_advert',
    slug: 'is-this-property-advert-real',
    title: 'Is this property advert real? Four checks',
    category: 'Safety',
    summary: 'Four quick checks before you visit a home or pay anything.',
    imageUrl: '/homenet/art/home-ranches.svg',
    body: `# 1. Look for the permit number
Every property advert in Dubai needs a permit of the Dubai Land Department (Trakheesi). On HomeNet the number is on the page of the home. Do you see an advert somewhere else without a number? Then be careful.

# 2. Scan the QR code
The QR code on an advert opens the permit at the Dubai Land Department itself. Check that it is about the same home and the same agency, and that the home is not sold or rented yet.

# 3. Check the broker
Brokers in Dubai need a licence. Ask for the licence number and look it up in the Dubai REST app of the Dubai Land Department. In the same app you can check if a title deed is real.

# 4. Visit before you pay
Never pay to keep a home that you have not seen. Is the price far below that of similar homes, or does someone want your money today? Then stop.

# Is something wrong?
Choose "Report this home" on the page of the home. HomeNet looks at every report within 24 hours.`,
    ar: {
      title: 'هل هذا الإعلان العقاري حقيقي؟ أربع خطوات للتأكد',
      category: 'الأمان',
      summary: 'أربع خطوات سريعة قبل أن تعاين منزلًا أو تدفع أي مبلغ.',
      body: `# 1. ابحث عن رقم التصريح
يحتاج كل إعلان عقاري في دبي إلى تصريح من دائرة الأراضي والأملاك (تراخيصي). تجد الرقم على هوم نت في صفحة المنزل. هل رأيت في مكان آخر إعلانًا بلا رقم؟ كن حذرًا.

# 2. امسح رمز QR
يفتح رمز QR الموجود على الإعلان التصريح لدى دائرة الأراضي والأملاك نفسها. تأكد من أنه يخص المنزل نفسه والوكالة نفسها، وأن المنزل لم يُبع أو يُؤجَّر بعد.

# 3. تحقق من الوسيط
يحتاج الوسطاء في دبي إلى رخصة. اطلب رقم الرخصة وابحث عنه في تطبيق دبي ريست (Dubai REST) التابع لدائرة الأراضي والأملاك. ويمكنك في التطبيق نفسه التحقق من صحة سند الملكية.

# 4. عاين المنزل قبل أن تدفع
لا تدفع أبدًا لحجز منزل لم تره. هل السعر أقل بكثير من أسعار المنازل المشابهة، أو يطلب منك أحدهم أن تدفع اليوم؟ توقّف.

# هل هناك خطأ ما؟
اختر «الإبلاغ عن هذا المنزل» في صفحة المنزل. تراجع هوم نت كل بلاغ خلال 24 ساعة.`
    }
  },
  {
    id: 'hng_buying',
    slug: 'buying-a-home-in-dubai',
    title: 'Buying a home in Dubai, step by step',
    category: 'Buying',
    summary: 'From the sale contract to the title deed, and what you pay on top of the price.',
    imageUrl: '/homenet/art/villa-palm.svg',
    body: `# 1. Know what it costs
The Dubai Land Department asks 4% of the price to register the sale. By law the buyer and the seller share this fee, unless they agree otherwise. In practice the buyer often pays all of it.

The office that does the transfer asks AED 4,000 plus VAT for a home of AED 500,000 or more, and AED 2,000 plus VAT for a cheaper one. An agent usually asks about 2% of the price. With a mortgage you also pay 0.25% of the loan to register it, and the costs of the bank.

# 2. Sign the sale contract
The buyer and the seller sign the contract of the Dubai Land Department, known as Form F. It says the price, the date and who pays which costs. The buyer usually gives a cheque of 10% of the price as a deposit. The agent or the transfer office keeps it until the end.

# 3. Get the letter of the developer
In the areas where everyone may buy, the developer has to confirm that nothing is left to pay on the home. This letter is called the NOC. The seller asks for it in the Dubai REST app.

# 4. Transfer the home
Both sides go to a transfer office of the Dubai Land Department (a registration trustee) with their Emirates ID or passport. The buyer pays the rest of the price and the fees. The Dubai Land Department then makes a new title deed in the name of the buyer. From that moment the home is yours.

# Is the home still being built?
Check with the Dubai Land Department that the project is registered. Pay only into the escrow account of the project: the developer can use that money for this project only. Ask for the number of the account before you sign.

# Check it before you sign
Fees and rules can change. This guide was checked in December 2026. Look at dubailand.gov.ae before you decide, and ask a lawyer when you are not sure.`,
    ar: {
      title: 'شراء منزل في دبي خطوة بخطوة',
      category: 'الشراء',
      summary: 'من عقد البيع إلى سند الملكية، وما تدفعه إضافةً إلى السعر.',
      body: `# 1. اعرف التكاليف
تطلب دائرة الأراضي والأملاك في دبي 4% من السعر لتسجيل البيع. وبحسب القانون يتقاسم المشتري والبائع هذا الرسم ما لم يتفقا على غير ذلك، لكن المشتري كثيرًا ما يدفعه كاملًا.

ويطلب المكتب الذي يُتم نقل الملكية 4,000 درهم مع ضريبة القيمة المضافة للمنزل الذي يبلغ سعره 500,000 درهم أو أكثر، و2,000 درهم مع الضريبة للمنزل الأقل سعرًا. ويطلب الوسيط عادةً نحو 2% من السعر. ومع التمويل العقاري تدفع أيضًا 0.25% من قيمة القرض لتسجيله، إضافةً إلى تكاليف البنك.

# 2. وقّع عقد البيع
يوقّع المشتري والبائع عقد دائرة الأراضي والأملاك المعروف باسم النموذج F. ويُذكر فيه السعر والموعد ومن يدفع كل تكلفة. ويقدّم المشتري عادةً شيكًا بنسبة 10% من السعر كعربون، يحتفظ به الوسيط أو مكتب نقل الملكية حتى النهاية.

# 3. احصل على خطاب المطوّر
في المناطق التي يحق للجميع الشراء فيها، يجب أن يؤكد المطوّر أنه لم يبقَ أي مبلغ مستحق على المنزل. ويُسمى هذا الخطاب شهادة عدم الممانعة (NOC)، ويطلبها البائع في تطبيق دبي ريست (Dubai REST).

# 4. انقل الملكية
يذهب الطرفان إلى مكتب أمين التسجيل التابع لدائرة الأراضي والأملاك ومعهما الهوية الإماراتية أو جواز السفر. ويدفع المشتري بقية السعر والرسوم، ثم تُصدر الدائرة سند ملكية جديدًا باسم المشتري. ومن تلك اللحظة يصبح المنزل لك.

# هل ما زال المنزل قيد البناء؟
تأكد لدى دائرة الأراضي والأملاك من أن المشروع مسجّل. وادفع فقط في حساب الضمان الخاص بالمشروع، إذ لا يحق للمطوّر استخدام هذه الأموال إلا لهذا المشروع. واطلب رقم الحساب قبل أن توقّع.

# تحقق قبل أن توقّع
قد تتغير الرسوم والقواعد. راجعنا هذا الدليل في ديسمبر 2026. اطّلع على موقع dubailand.gov.ae قبل أن تقرر، واسأل محاميًا إن لم تكن متأكدًا.`
    }
  },
  {
    id: 'hng_renting',
    slug: 'renting-a-home-in-dubai',
    title: 'Renting a home in Dubai, step by step',
    category: 'Renting',
    summary: 'What to check before you sign, what you pay, and what counts when the contract is renewed.',
    imageUrl: '/homenet/art/tower-marina.svg',
    body: `# 1. Check who rents it out
Visit the home first. Then ask for a copy of the title deed and for the ID of the owner. Does someone else sign for the owner? Ask to see the power of attorney.

# 2. Know what you pay
Next to the rent, owners usually ask for a deposit: about 5% of the yearly rent for an empty home and about 10% for a furnished one. This is a habit, not a law, so the contract decides. An agent asks a fee as well. Ask how much it is before you visit.

Put in the contract how many payments there are, who pays for repairs, and when you get the deposit back. Take photos of every room on the day you get the keys.

# 3. Register the contract (Ejari)
Every tenancy contract has to be in Ejari, the register of the Dubai Land Department. Usually the owner or the agent does this. You can also start it yourself in the Dubai REST app; the owner then has to approve it. Keep the certificate: you need it when there is a dispute.

# 4. When the contract is renewed
An owner who wants a higher rent has to tell you at least 90 days before the contract ends. The rental index of the Dubai Land Department shows if that is allowed. Is your rent at most 10% below the average for similar homes? Then it stays the same. It never goes up by more than 20%.

# 5. When you have to leave
An owner who wants to sell the home or live in it has to give you 12 months' notice, through a notary public or by registered mail.

# A dispute?
Talk to each other first. If that does not help, the Rental Disputes Center of the Dubai Land Department decides.

# Check it before you sign
Rules can change. This guide was checked in December 2026. Look at dubailand.gov.ae before you decide.`,
    ar: {
      title: 'استئجار منزل في دبي خطوة بخطوة',
      category: 'الإيجار',
      summary: 'ما الذي تتحقق منه قبل التوقيع، وما الذي تدفعه، وما الذي يهم عند تجديد العقد.',
      body: `# 1. تحقق ممن يؤجّر المنزل
عاين المنزل أولًا، ثم اطلب نسخة من سند الملكية وهوية المالك. هل يوقّع شخص آخر نيابةً عن المالك؟ اطلب رؤية الوكالة القانونية.

# 2. اعرف ما الذي تدفعه
إضافةً إلى الإيجار يطلب المالك عادةً مبلغ تأمين: نحو 5% من الإيجار السنوي للمنزل غير المفروش ونحو 10% للمفروش. هذا عُرف وليس قانونًا، لذلك فالعقد هو الذي يحدد. ويطلب الوسيط أيضًا رسومًا، فاسأل عن قيمتها قبل المعاينة.

اكتب في العقد عدد الدفعات، ومن يدفع تكلفة الإصلاحات، ومتى تستعيد مبلغ التأمين. والتقط صورًا لكل غرفة يوم استلام المفاتيح.

# 3. سجّل العقد (إيجاري)
يجب تسجيل كل عقد إيجار في إيجاري، وهو سجل دائرة الأراضي والأملاك. يقوم بذلك عادةً المالك أو الوسيط. ويمكنك أيضًا أن تبدأ التسجيل بنفسك في تطبيق دبي ريست (Dubai REST)، وعلى المالك أن يوافق عليه. احتفظ بالشهادة، فأنت تحتاجها عند حدوث نزاع.

# 4. عند تجديد العقد
على المالك الذي يريد إيجارًا أعلى أن يخبرك قبل 90 يومًا على الأقل من انتهاء العقد. ويوضح مؤشر الإيجارات لدى دائرة الأراضي والأملاك إن كان ذلك مسموحًا. هل يقل إيجارك عن متوسط المنازل المشابهة بنسبة لا تتجاوز 10%؟ إذن يبقى كما هو. ولا يرتفع أبدًا بأكثر من 20%.

# 5. عندما يكون عليك المغادرة
على المالك الذي يريد بيع المنزل أو السكن فيه أن يرسل إليك إشعارًا قبل 12 شهرًا، عن طريق الكاتب العدل أو البريد المسجّل.

# هل هناك نزاع؟
تحدّثا معًا أولًا. وإن لم ينفع ذلك، يفصل في الأمر مركز فض المنازعات الإيجارية التابع لدائرة الأراضي والأملاك.

# تحقق قبل أن توقّع
قد تتغير القواعد. راجعنا هذا الدليل في ديسمبر 2026. اطّلع على موقع dubailand.gov.ae قبل أن تقرر.`
    }
  },
  {
    id: 'hng_golden_visa',
    slug: 'golden-visa-with-a-home-in-dubai',
    title: 'A Golden Visa with your home in Dubai',
    category: 'Golden Visa',
    summary: 'When your home counts for a residence visa of ten years, and what you need for it.',
    imageUrl: '/homenet/art/tower-downtown.svg',
    body: `# What is it?
The Golden Visa is a residence visa of the United Arab Emirates. People who own property can get it for ten years, and renew it after that.

# When does your home count?
Your property has to be worth AED 2 million or more. That can be one home or several homes together, as long as they are in your own name. A mortgage is allowed: the bank then gives you a letter about the loan.

# What do you need?
Your title deed, your passport, and health insurance for you and your family. You have to be in the UAE when you apply. The Dubai Land Department tells you which other papers it wants to see.

# Can your family come along?
Yes. You can bring your husband or wife, your children and your parents.

# Where do you apply?
At the Dubai Land Department. HomeNet does not arrange visas, and an owner or agent cannot promise you one.

# Check it before you buy
Rules can change. This guide was checked in December 2026. Look at dubailand.gov.ae before you buy a home for the visa.`,
    ar: {
      title: 'الإقامة الذهبية مع منزلك في دبي',
      category: 'الإقامة الذهبية',
      summary: 'متى يؤهلك منزلك لإقامة مدتها عشر سنوات، وما الذي تحتاجه لذلك.',
      body: `# ما هي؟
الإقامة الذهبية هي تأشيرة إقامة في دولة الإمارات العربية المتحدة. يمكن لمالكي العقارات الحصول عليها لمدة عشر سنوات ثم تجديدها.

# متى يُحتسب منزلك؟
يجب أن تبلغ قيمة عقارك مليوني درهم أو أكثر. ويمكن أن يكون منزلًا واحدًا أو عدة منازل معًا، ما دامت باسمك. والتمويل العقاري مسموح: يعطيك البنك عندئذٍ خطابًا بشأن القرض.

# ماذا تحتاج؟
سند الملكية وجواز السفر وتأمينًا صحيًا لك ولعائلتك. ويجب أن تكون داخل الدولة عند تقديم الطلب. وتخبرك دائرة الأراضي والأملاك بالأوراق الأخرى المطلوبة.

# هل يمكن لعائلتك أن تأتي معك؟
نعم. يمكنك إحضار زوجك أو زوجتك وأبنائك ووالديك.

# أين تقدّم الطلب؟
لدى دائرة الأراضي والأملاك في دبي. لا ترتّب هوم نت التأشيرات، ولا يمكن لأي مالك أو وسيط أن يعدك بها.

# تحقق قبل أن تشتري
قد تتغير القواعد. راجعنا هذا الدليل في ديسمبر 2026. اطّلع على موقع dubailand.gov.ae قبل أن تشتري منزلًا من أجل الإقامة.`
    }
  }
];
