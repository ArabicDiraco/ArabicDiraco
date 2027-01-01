/**
 * Arabic versions of the starting listings, advisors and news, by their exact English text.
 * Content added or changed in Admin has no entry here and is shown as it was written.
 */
export const contentAr: Record<string, string> = {
  // Places
  Dubai: 'دبي',
  'Palm Jumeirah': 'نخلة جميرا',
  'Dubai Hills Estate': 'دبي هيلز استيت',
  'Downtown Dubai': 'وسط مدينة دبي',
  DIFC: 'مركز دبي المالي العالمي',
  'Emirates Hills': 'تلال الإمارات',
  'Jumeirah Bay Island': 'جزيرة خليج جميرا',
  'Dubai Marina': 'دبي مارينا',
  'Arabian Ranches': 'المرابع العربية',
  'Frond N, Palm Jumeirah, Dubai': 'السعفة N، نخلة جميرا، دبي',
  'Parkway Vistas, Dubai Hills Estate, Dubai': 'باركواي فيستاس، دبي هيلز استيت، دبي',
  'Boulevard Plaza Residences, Downtown Dubai': 'بوليفارد بلازا ريزيدنسز، وسط مدينة دبي',
  'Gate Avenue South, DIFC, Dubai': 'جيت أفينيو الجنوبي، مركز دبي المالي العالمي، دبي',
  'Sector E, Emirates Hills, Dubai': 'القطاع E، تلال الإمارات، دبي',
  'Seafront Boulevard, Jumeirah Bay Island, Dubai': 'بوليفارد الواجهة البحرية، جزيرة خليج جميرا، دبي',
  'Marina Promenade, Dubai Marina': 'مارينا بروميناد، دبي مارينا',
  'Fairway Drive, Arabian Ranches, Dubai': 'فيرواي درايف، المرابع العربية، دبي',
  'Gate Village District, DIFC, Dubai': 'منطقة جيت فيليدج، مركز دبي المالي العالمي، دبي',

  // Listings
  'Palm Jumeirah Signature Waterfront Villa': 'فيلا فاخرة على الواجهة البحرية في نخلة جميرا',
  'Architectural waterfront villa with private beach frontage, infinity pool overlooking the Dubai Marina skyline, floor-to-ceiling glazing, smart home automation, and bespoke Italian marble finishes throughout.':
    'فيلا بتصميم معماري مميّز على الواجهة البحرية، مع شاطئ خاص ومسبح لا متناهٍ يطل على أفق دبي مارينا ونوافذ ممتدة من الأرض إلى السقف ونظام منزل ذكي وتشطيبات من الرخام الإيطالي المصمّم خصيصًا.',
  'Dubai Hills Estate Modern Glass Villa': 'فيلا زجاجية عصرية في دبي هيلز استيت',
  'Sun-drenched contemporary family villa overlooking the Dubai Hills championship golf course. Features a shaded courtyard pool, double-height living gallery, and landscaped private garden.':
    'فيلا عائلية عصرية مشمسة تطل على ملعب دبي هيلز للجولف. تضم مسبحًا في فناء مظلل وصالة معيشة بارتفاع طابقين وحديقة خاصة منسّقة.',
  'Downtown Dubai Skyline Duplex Apartment': 'شقة دوبلكس بإطلالة على أفق وسط مدينة دبي',
  'High-floor duplex with uninterrupted Burj Khalifa and Fountain views, wraparound terrace, chef-grade integrated kitchen, concierge service, and direct indoor access to Dubai Mall.':
    'دوبلكس في طابق مرتفع بإطلالات مفتوحة على برج خليفة والنافورة، مع شرفة محيطة ومطبخ مدمج بمستوى احترافي وخدمة كونسيرج وممر داخلي مباشر إلى دبي مول.',
  'DIFC Gate Avenue Executive Office Floor': 'طابق مكاتب تنفيذي في جيت أفينيو بمركز دبي المالي',
  'Turnkey headquarters floor in Dubai International Financial Centre. Includes glass boardrooms, reception lounge, dedicated server room, and 14 underground executive parking bays.':
    'طابق جاهز ليكون مقرًا رئيسيًا في مركز دبي المالي العالمي. يشمل قاعات اجتماعات زجاجية وصالة استقبال وغرفة خوادم مخصّصة و14 موقفًا تنفيذيًا تحت الأرض.',
  'Emirates Hills Private Garden Estate': 'قصر بحديقة خاصة في تلال الإمارات',
  'Refined contemporary residence in Dubai’s premier gated community featuring a sunlit terrace, private cinema, landscaped gardens, and resort-style pool overlooking Address Montgomerie.':
    'مسكن عصري راقٍ في أرقى المجمعات المسوّرة في دبي، يضم شرفة مشمسة وسينما خاصة وحدائق منسّقة ومسبحًا على طراز المنتجعات يطل على العنوان مونتغمري.',
  'Jumeirah Bay Island Courtyard Villa': 'فيلا بفناء داخلي في جزيرة خليج جميرا',
  'Contemporary coastal-modern villa crafted in limestone and warm cedar moments from Bulgari Resort Dubai, featuring a private majlis, shaded plunge pool, and dual gourmet + prep kitchens.':
    'فيلا ساحلية عصرية من الحجر الجيري وخشب الأرز الدافئ على بُعد لحظات من منتجع بولغري دبي، مع مجلس خاص ومسبح صغير مظلل ومطبخين رئيسي وتحضيري.',
  'Dubai Marina Harbour-View Loft': 'لوفت بإطلالة على مرسى دبي مارينا',
  'Bright corner residence with panoramic yacht harbour views, open-plan living, walk-in closets, and immediate access to Dubai Marina Walk and the tram.':
    'شقة زاوية مضيئة بإطلالات بانورامية على مرسى اليخوت، مع معيشة مفتوحة وغرف ملابس ووصول مباشر إلى ممشى دبي مارينا والترام.',
  'Arabian Ranches Golf-Course Family Home': 'منزل عائلي على ملعب الجولف في المرابع العربية',
  'Corner family villa overlooking the Arabian Ranches golf greens with generous shaded patio, community club access, and leading Dubai international schools nearby.':
    'فيلا عائلية زاوية تطل على ملاعب الجولف في المرابع العربية، مع فناء مظلل واسع وإمكانية استخدام نادي المجمع وقرب من أبرز المدارس الدولية في دبي.',
  'DIFC Boutique Investment Office Suite': 'جناح مكتبي استثماري في مركز دبي المالي',
  'Freehold commercial suite tailored for family offices, fintech founders, or wealth advisors in the heart of DIFC with panoramic Dubai skyline glazing.':
    'جناح تجاري بنظام التملّك الحر في قلب مركز دبي المالي العالمي، مناسب للمكاتب العائلية ومؤسسي شركات التقنية المالية ومستشاري الثروات، بواجهات زجاجية بانورامية على أفق دبي.',

  // Amenities
  'Private Beach': 'شاطئ خاص',
  'Infinity Pool': 'مسبح لا متناهٍ',
  'Smart Home': 'منزل ذكي',
  'Private Garage': 'مرآب خاص',
  'Sea View': 'إطلالة بحرية',
  '24/7 Security': 'أمن على مدار الساعة',
  'Golf View': 'إطلالة على الجولف',
  'Swimming Pool': 'مسبح',
  'Landscaped Garden': 'حديقة منسّقة',
  'Maid Room': 'غرفة خادمة',
  'Covered Parking': 'موقف مغطى',
  'Burj Khalifa View': 'إطلالة على برج خليفة',
  Concierge: 'كونسيرج',
  'Gym & Spa': 'نادٍ رياضي وسبا',
  Balcony: 'شرفة',
  'Valet Parking': 'خدمة صف السيارات',
  Boardrooms: 'قاعات اجتماعات',
  '24/7 Access': 'دخول على مدار الساعة',
  'Underground Parking': 'مواقف تحت الأرض',
  'Fiber Backbone': 'شبكة ألياف ضوئية',
  'LEED Gold': 'شهادة LEED الذهبية',
  'Gated Community': 'مجمع مسوّر',
  'Private Pool': 'مسبح خاص',
  'Home Cinema': 'سينما منزلية',
  'Driver Suite': 'جناح للسائق',
  'Security System': 'نظام أمني',
  'Private Majlis': 'مجلس خاص',
  'Marina Access': 'وصول إلى المرسى',
  'Plunge Pool': 'مسبح صغير',
  'Smart Climate': 'تكييف ذكي',
  'Solar Panels': 'ألواح شمسية',
  'Marina View': 'إطلالة على المارينا',
  'Pool & Gym': 'مسبح ونادٍ رياضي',
  Furnished: 'مفروش',
  'Pet Friendly': 'يسمح بالحيوانات الأليفة',
  'Community Pool': 'مسبح مشترك',
  Garden: 'حديقة',
  'Kids Play Area': 'منطقة ألعاب للأطفال',
  'Freehold DIFC': 'تملّك حر في مركز دبي المالي',
  'Executive Lounge': 'صالة تنفيذية',
  'High-Speed Fiber': 'ألياف ضوئية عالية السرعة',
  Security: 'أمن',
  Pool: 'مسبح',
  'Shared Pool': 'مسبح مشترك',
  Jacuzzi: 'جاكوزي',
  Sauna: 'ساونا',
  Gym: 'نادٍ رياضي',
  Parking: 'موقف سيارات',
  Garage: 'مرآب',
  Elevator: 'مصعد',
  Terrace: 'تراس',
  Unfurnished: 'غير مفروش',
  'Air Conditioning': 'تكييف',
  'Built-in Wardrobes': 'خزائن مدمجة',
  'Walk-in Closet': 'غرفة ملابس',
  "Maid's Room": 'غرفة خادمة',
  'Study Room': 'غرفة مكتب',
  'Storage Room': 'غرفة تخزين',
  'Laundry Room': 'غرفة غسيل',
  'Barbecue Area': 'منطقة شواء',
  'Beach Access': 'وصول إلى الشاطئ',
  'City View': 'إطلالة على المدينة',
  'Garden View': 'إطلالة على الحديقة',
  'Pool View': 'إطلالة على المسبح',
  'Near the Metro': 'قريب من المترو',
  'Near a School': 'قريب من مدرسة',

  // Advisors
  'Property Advisor': 'مستشار عقاري',
  'Layla Al-Mansoor': 'ليلى المنصور',
  'HomeNet Prime Dubai': 'هوم نت برايم دبي',
  'Senior Luxury Advisor · Palm Jumeirah': 'استشارات العقارات الفاخرة · نخلة جميرا',
  'Waterfront villas on Palm Jumeirah, Jumeirah Bay Island residences, and investment-grade Dubai off-plan portfolios.':
    'فلل الواجهة البحرية في نخلة جميرا ومساكن جزيرة خليج جميرا ومحافظ استثمارية لعقارات دبي على المخطط.',
  'Tariq Al-Harbi': 'طارق الحربي',
  'HomeNet Commercial Dubai': 'هوم نت التجارية دبي',
  'Commercial & DIFC Director': 'إدارة العقارات التجارية ومركز دبي المالي',
  'Grade-A freehold and leased office floors in DIFC, Business Bay, and Downtown Dubai.':
    'طوابق مكتبية من الفئة الأولى للتملّك الحر والإيجار في مركز دبي المالي العالمي والخليج التجاري ووسط مدينة دبي.',
  'Nadia Haddad': 'نادية حداد',
  'HomeNet Dubai Hills & Marina': 'هوم نت دبي هيلز ومارينا',
  'Private Client Specialist': 'خدمات العملاء الخاصة',
  'Dubai Hills Estate family villas, Dubai Marina waterfront apartments, and UAE Golden Visa acquisitions.':
    'فلل عائلية في دبي هيلز استيت وشقق على الواجهة البحرية في دبي مارينا وعقارات مؤهلة للإقامة الذهبية.',
  'Omar Farooq': 'عمر فاروق',
  'HomeNet Private Desk Dubai': 'مكتب هوم نت الخاص دبي',
  'Downtown & Emirates Hills Advisor': 'استشارات وسط المدينة وتلال الإمارات',
  'Burj Khalifa view penthouses, Emirates Hills estates, and turnkey executive rentals across Dubai.':
    'بنتهاوس بإطلالة على برج خليفة وقصور تلال الإمارات وإيجارات تنفيذية جاهزة في أنحاء دبي.',

  // News
  'HomeNet Research Desk': 'فريق أبحاث هوم نت',
  'Market Insights': 'رؤى السوق',
  'Dubai Market': 'سوق دبي',
  'Commercial Dubai': 'دبي التجارية',
  'Buyer Guide': 'دليل المشتري',
  'Investor Desk': 'ركن المستثمر',
  'Palm Jumeirah & Jumeirah Bay Villas Lead Dubai Demand in 2026': 'فلل نخلة جميرا وخليج جميرا تتصدّر الطلب في دبي عام 2026',
  'Waterfront villas in Dubai continue to attract long-term residents and family offices with AED 15M+ budgets.':
    'تواصل فلل الواجهة البحرية في دبي جذب المقيمين على المدى الطويل والمكاتب العائلية بميزانيات تتجاوز 15 مليون درهم.',
  'Prime waterfront inventory across Dubai remains tightly supplied as international relocations and infrastructure expansion lift residential demand.\n\nHomeNet Dubai advisors report sustained interest in turnkey 4- to 6-bedroom villas with private beach access, smart energy controls, and direct marina moorings.':
    'لا يزال المعروض من عقارات الواجهة البحرية الفاخرة في دبي محدودًا، مع ارتفاع الطلب السكني بفعل الانتقال الدولي وتوسّع البنية التحتية.\n\nويشير مستشارو هوم نت دبي إلى اهتمام مستمر بالفلل الجاهزة من 4 إلى 6 غرف نوم مع شاطئ خاص وأنظمة طاقة ذكية ومراسٍ مباشرة.',
  'DIFC & Business Bay Grade-A Offices Hit Record Occupancy': 'مكاتب الفئة الأولى في مركز دبي المالي والخليج التجاري تسجّل إشغالًا قياسيًا',
  'Financial institutions and regional headquarters drive strong leasing demand for fitted floors in DIFC.':
    'المؤسسات المالية والمقرات الإقليمية تدفع الطلب القوي على تأجير الطوابق المجهّزة في مركز دبي المالي العالمي.',
  'Firms establishing regional hubs in Dubai have compressed Grade-A office vacancy across DIFC and Downtown Dubai to multi-year lows.\n\nHomeNet Commercial tracks verified fitted floors with immediate handover across DIFC, Business Bay, and Dubai Media City.':
    'أدّت الشركات التي تؤسس مراكز إقليمية في دبي إلى خفض نسبة الشواغر في مكاتب الفئة الأولى بمركز دبي المالي العالمي ووسط المدينة إلى أدنى مستوياتها منذ سنوات.\n\nوتتابع هوم نت التجارية الطوابق المجهّزة والموثّقة الجاهزة للتسليم الفوري في مركز دبي المالي العالمي والخليج التجاري ومدينة دبي للإعلام.',
  'Buyer Guide: Dubai Hills Estate & Arabian Ranches Communities': 'دليل المشتري: مجمعات دبي هيلز استيت والمرابع العربية',
  'Comparing golf-course villas, international school proximity, and AED 2M+ UAE Golden Visa eligibility in Dubai.':
    'مقارنة بين فلل ملاعب الجولف والقرب من المدارس الدولية وشروط الإقامة الذهبية للعقارات من 2 مليون درهم في دبي.',
  'Master-planned Dubai villa communities combine greenery, golf courses, and direct highway links to Downtown Dubai and DXB airport.\n\nHomeNet compiles verified DLD service-charge schedules, floor plans, and rental yield benchmarks for every active Dubai listing.':
    'تجمع مجمعات الفلل المخططة في دبي بين المساحات الخضراء وملاعب الجولف والطرق السريعة المباشرة إلى وسط المدينة ومطار دبي الدولي.\n\nوتجمع هوم نت جداول رسوم الخدمات الموثّقة لدى دائرة الأراضي والمخططات ومؤشرات عوائد الإيجار لكل عقار نشط في دبي.',
  'Downtown Dubai vs. Dubai Marina: 2026 AED Rental Yields': 'وسط مدينة دبي أم دبي مارينا: عوائد الإيجار بالدرهم 2026',
  'Annual AED rental benchmarks, Ejari trends, and net yields for luxury apartments in Dubai’s top districts.':
    'مؤشرات الإيجار السنوي بالدرهم واتجاهات إيجاري وصافي العوائد للشقق الفاخرة في أبرز أحياء دبي.',
  'Both Downtown Dubai and Dubai Marina maintain strong annual occupancy backed by year-round tourism and corporate relocations.\n\nHomeNet advisors provide district-by-district AED yield comparisons and DLD transfer estimates for every apartment.':
    'يحافظ كل من وسط مدينة دبي ودبي مارينا على إشغال سنوي قوي تدعمه السياحة على مدار العام وانتقال الشركات.\n\nويقدّم مستشارو هوم نت مقارنات للعوائد بالدرهم لكل حي وتقديرات لرسوم نقل الملكية لكل شقة.'
};
