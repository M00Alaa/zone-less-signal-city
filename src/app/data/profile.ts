/**
 * Single source of truth for every piece of content on the site, in English and Arabic.
 * All facts come from Mohamed's CV and his previous portfolio. Do not add skills, metrics,
 * employers or testimonials that are not real. Tech names stay in English in both languages.
 *
 * Images: `image` is a base path; the loader in app.config.ts appends "-<width>.webp".
 * Screenshots live in public/images/work/<name>-{640,1280,1920}.webp (1920x1072 source),
 * the photo in public/images/mohamed-alaa-{480,960}.webp (4:5). Regenerate with scripts/make-shots.py.
 */
import siteConfig from './site.config.json';
import type { L } from '../core/lang';

export const SITE = {
  url: siteConfig.siteUrl.replace(/\/$/, ''),
  contactForm: siteConfig.contactForm,
  cvPath: '/Mohamed_Alaa_Frontend_Developer_CV.pdf',
} as const;

export const PROFILE = {
  name: { en: 'Mohamed Alaa', ar: 'محمد علاء' },
  role: { en: 'Angular Frontend Developer', ar: 'مطوّر واجهات أمامية Angular' },
  tagline: {
    en: 'Angular frontends for SaaS and enterprise systems — from zero-to-launch builds to full rebuilds. 3+ years in production (Angular 12 through the latest release). Based in Cairo (UTC+2), available immediately for remote roles.',
    ar: 'واجهات Angular لمنصات SaaS وأنظمة المؤسسات، من البناء من الصفر حتى الإطلاق إلى إعادة البناء الكاملة. أكثر من 3 سنوات في بيئة الإنتاج (من Angular 12 حتى أحدث إصدار). مقيم في القاهرة (UTC+2)، ومتاح فورًا للعمل عن بُعد.',
  },
  joke: { en: 'Convincing Angular to behave since 2023.', ar: 'أُقنع Angular بأن يتصرّف بلطف منذ 2023.' },
  location: { en: 'Cairo, Egypt', ar: 'القاهرة، مصر' },
  timezone: 'UTC+2',
  email: 'mohamedalaa.ng@gmail.com',
  /** Base path of the portrait (see header comment). */
  photo: '/images/mohamed-alaa',
  links: {
    linkedin: 'https://www.linkedin.com/in/mohamed-alaa-8a386923b/',
    github: 'https://github.com/M00Alaa',
    x: 'https://x.com/MoAlaa03',
    xHandle: '@MoAlaa03',
  },
} as const;

export interface Stat {
  value: number;
  suffix: string;
  label: L;
}

export const STATS: readonly Stat[] = [
  { value: 3, suffix: '+', label: { en: 'years shipping Angular in production', ar: 'سنوات من تطوير Angular في بيئة الإنتاج' } },
  { value: 9, suffix: '', label: { en: 'featured projects, live or in use', ar: 'مشاريع مميزة، منشورة أو قيد الاستخدام' } },
  { value: 2, suffix: '', label: { en: 'companies where I was the sole frontend developer', ar: 'شركتان كنت فيهما المطوّر الوحيد للواجهة الأمامية' } },
  { value: 22, suffix: '', label: { en: 'latest Angular major in my toolbox (from 12 up)', ar: 'أحدث إصدار رئيسي من Angular أعمل به (بدءًا من 12)' } },
];

export type ProjectKind = 'saas' | 'website';

export interface Project {
  slug: string;
  name: L;
  type: L;
  year?: string;
  kind: ProjectKind;
  summary: L;
  bullets: L<readonly string[]>;
  stack: readonly string[];
  /** Only for links verified to work. Broken sites keep their entry but get no link. */
  url?: string;
  urlLabel?: string;
  caseStudy?: string;
  /** Card thumbnail (base path, see header comment). */
  image?: string;
  accent: 'cyan' | 'magenta' | 'blue';
}

const same = (s: string): L => ({ en: s, ar: s });

/** His 9 projects, exactly as listed on the CV. */
export const PROJECTS: readonly Project[] = [
  {
    slug: 'vult',
    name: same('Vult'),
    type: { en: 'Sports Academy Management SaaS', ar: 'منصة SaaS لإدارة الأكاديميات الرياضية' },
    kind: 'saas',
    summary: {
      en: 'Rebuilt the full Angular frontend of a multi-tenant academy platform: dashboards for players, subscriptions, payments, CRM and financial reports.',
      ar: 'أعدت بناء واجهة Angular الأمامية بالكامل لمنصة أكاديميات متعددة المستأجرين (multi-tenant): لوحات تحكم للاعبين والاشتراكات والمدفوعات وإدارة العملاء (CRM) والتقارير المالية.',
    },
    bullets: {
      en: [
        'Rebuilt the full Angular frontend of a multi-tenant academy platform, including dashboards for players, subscriptions, payments, CRM, and financial reports.',
        'Implemented role-based workflows, reusable API-connected components, and Arabic/English RTL interfaces; contributed selected Laravel backend features.',
      ],
      ar: [
        'إعادة بناء واجهة Angular الأمامية بالكامل لمنصة أكاديميات متعددة المستأجرين، بما في ذلك لوحات تحكم للاعبين والاشتراكات والمدفوعات وCRM والتقارير المالية.',
        'تنفيذ سير عمل قائم على الأدوار، ومكوّنات قابلة لإعادة الاستخدام مرتبطة بالـ APIs، وواجهات عربية/إنجليزية تدعم RTL، مع المساهمة في ميزات مختارة في الواجهة الخلفية بـ Laravel.',
      ],
    },
    stack: ['Angular 19', 'TypeScript', 'RxJS', 'Laravel', 'REST APIs', 'Bootstrap', 'SCSS'],
    url: 'https://system.govult.com/',
    urlLabel: 'system.govult.com',
    caseStudy: '/work/vult',
    image: '/images/work/vult-system-1',
    accent: 'cyan',
  },
  {
    slug: 'mawhoob',
    name: same('Mawhoob'),
    type: { en: 'Sports Talent Discovery Platform', ar: 'منصة لاكتشاف المواهب الرياضية' },
    kind: 'saas',
    summary: {
      en: 'Built the Angular frontend from scratch for players, parents and academies — talent registration, profiles, discovery and bookings, with SSR and RTL.',
      ar: 'بنيت واجهة Angular الأمامية من الصفر للاعبين وأولياء الأمور والأكاديميات: تسجيل المواهب والملفات الشخصية والاكتشاف والحجوزات، مع SSR ودعم RTL.',
    },
    bullets: {
      en: [
        'Built the Angular frontend from scratch for players, parents, and academies, including talent registration, profiles, discovery, and bookings.',
        'Implemented Angular SSR, authentication flows, responsive components, and Arabic/English RTL interfaces connected to REST APIs.',
      ],
      ar: [
        'بناء واجهة Angular الأمامية من الصفر للاعبين وأولياء الأمور والأكاديميات، بما في ذلك تسجيل المواهب والملفات الشخصية والاكتشاف والحجوزات.',
        'تنفيذ Angular SSR وتدفقات المصادقة ومكوّنات متجاوبة وواجهات عربية/إنجليزية تدعم RTL ومرتبطة بـ REST APIs.',
      ],
    },
    stack: ['Angular 19', 'TypeScript', 'RxJS', 'Angular SSR', 'NG-ZORRO', 'SCSS'],
    url: 'https://bemawhoob.com/',
    urlLabel: 'bemawhoob.com',
    caseStudy: '/work/mawhoob',
    image: '/images/work/mawhoob-1',
    accent: 'magenta',
  },
  {
    slug: 'pure-consulting',
    name: same('Pure Consulting'),
    type: { en: 'Corporate Website', ar: 'موقع شركة' },
    year: '2026',
    kind: 'website',
    summary: {
      en: 'Multilingual Angular website covering services, media, careers, internships and job opportunities, with Arabic/English RTL layouts.',
      ar: 'موقع Angular متعدد اللغات يشمل الخدمات والمركز الإعلامي والوظائف والتدريب وفرص العمل، بتخطيطات عربية/إنجليزية تدعم RTL.',
    },
    bullets: {
      en: [
        'Built a multilingual Angular website covering services, media, careers, internships, and job opportunities.',
        'Developed reusable components, opportunity pages, and Arabic/English RTL layouts with API integration.',
      ],
      ar: [
        'بناء موقع Angular متعدد اللغات يشمل الخدمات والمركز الإعلامي والوظائف والتدريب وفرص العمل.',
        'تطوير مكوّنات قابلة لإعادة الاستخدام وصفحات للفرص وتخطيطات عربية/إنجليزية تدعم RTL مع التكامل مع الـ APIs.',
      ],
    },
    stack: ['Angular 17', 'TypeScript', 'RxJS', 'SCSS', 'ngx-translate'],
    url: 'https://pure-consulting.com/',
    urlLabel: 'pure-consulting.com',
    image: '/images/work/pure-consulting-1',
    accent: 'blue',
  },
  {
    slug: 'zamalek-academy',
    name: { en: 'Zamalek Sports Academy', ar: 'أكاديمية الزمالك الرياضية' },
    type: { en: 'Academy Website', ar: 'موقع أكاديمية' },
    kind: 'website',
    summary: {
      en: 'Bilingual Angular website with academy programs, branches, schedules, membership plans and parent-facing pages, animated with GSAP and Lenis.',
      ar: 'موقع Angular ثنائي اللغة يعرض برامج الأكاديمية وفروعها ومواعيدها وخطط العضوية وصفحات موجهة لأولياء الأمور، مع حركات باستخدام GSAP وLenis.',
    },
    bullets: {
      en: [
        'Built a bilingual Angular website with academy programs, branches, schedules, membership plans, and parent-facing pages.',
        'Used reusable page components and GSAP/Lenis animations to build responsive public-facing sections.',
      ],
      ar: [
        'بناء موقع Angular ثنائي اللغة يعرض برامج الأكاديمية وفروعها ومواعيدها وخطط العضوية وصفحات موجهة لأولياء الأمور.',
        'استخدام مكوّنات صفحات قابلة لإعادة الاستخدام وحركات GSAP/Lenis لبناء أقسام عامة متجاوبة.',
      ],
    },
    stack: ['Angular 19', 'TypeScript', 'Bootstrap', 'SCSS', 'GSAP', 'Lenis'],
    url: 'https://zamalekacademy.com/',
    urlLabel: 'zamalekacademy.com',
    image: '/images/work/zamalek-academy-1',
    accent: 'cyan',
  },
  {
    slug: 'tcso',
    name: same('TCSO'),
    type: { en: 'Website & Content Management', ar: 'موقع ونظام إدارة محتوى' },
    year: '2024',
    kind: 'saas',
    summary: {
      en: 'Angular public website plus a CMS dashboard for services, products, projects, initiatives and company content.',
      ar: 'موقع Angular عام ولوحة تحكم لإدارة المحتوى (CMS) للخدمات والمنتجات والمشاريع والمبادرات ومحتوى الشركة.',
    },
    bullets: {
      en: [
        'Built an Angular public website and CMS dashboard for services, products, projects, initiatives, and company content.',
        'Created reusable admin forms and integrated content management workflows with backend APIs.',
      ],
      ar: [
        'بناء موقع Angular عام ولوحة تحكم CMS للخدمات والمنتجات والمشاريع والمبادرات ومحتوى الشركة.',
        'إنشاء نماذج إدارية قابلة لإعادة الاستخدام ودمج سير عمل إدارة المحتوى مع APIs الواجهة الخلفية.',
      ],
    },
    stack: ['Angular 12', 'TypeScript', 'RxJS', 'REST APIs', 'Bootstrap'],
    // No link: tcso.ai loads, but its content API answers HTTP 406, so most sections render empty.
    accent: 'magenta',
  },
  {
    slug: 'be-cake',
    name: same('Be-Cake'),
    type: { en: 'Courses & E-commerce Web App', ar: 'تطبيق ويب للدورات والتجارة الإلكترونية' },
    year: '2023',
    kind: 'saas',
    summary: {
      en: 'Angular storefront and admin pages for course catalogs, products, authentication, checkout and content management.',
      ar: 'متجر Angular وصفحات إدارية لكتالوج الدورات والمنتجات والمصادقة وإتمام الشراء وإدارة المحتوى.',
    },
    bullets: {
      en: ['Built Angular storefront and admin pages for course catalogs, products, authentication, checkout, and content management.'],
      ar: ['بناء متجر Angular وصفحات إدارية لكتالوج الدورات والمنتجات والمصادقة وإتمام الشراء وإدارة المحتوى.'],
    },
    stack: ['Angular 15', 'TypeScript', 'RxJS', 'REST APIs', 'Bootstrap'],
    url: 'https://be-cake.com/',
    urlLabel: 'be-cake.com',
    image: '/images/work/be-cake-1',
    accent: 'blue',
  },
  {
    slug: 'discovery',
    name: same('Discovery'),
    type: { en: 'Education & Booking Platform', ar: 'منصة تعليم وحجوزات' },
    year: '2023',
    kind: 'saas',
    summary: {
      en: 'Angular screens for bookings, dashboards, courses and content management with API-connected workflows.',
      ar: 'شاشات Angular للحجوزات ولوحات التحكم والدورات وإدارة المحتوى، مع سير عمل مرتبط بالـ APIs.',
    },
    bullets: {
      en: ['Developed Angular screens for bookings, dashboards, courses, and content management with API-connected workflows.'],
      ar: ['تطوير شاشات Angular للحجوزات ولوحات التحكم والدورات وإدارة المحتوى مع سير عمل مرتبط بالـ APIs.'],
    },
    stack: ['Angular 15', 'TypeScript', 'RxJS', 'REST APIs', 'Firebase'],
    url: 'https://discoveryast.com/',
    urlLabel: 'discoveryast.com',
    image: '/images/work/discoveryast-1',
    accent: 'cyan',
  },
  {
    slug: 'vult-website',
    name: same('Vult'),
    type: { en: 'Product Website', ar: 'موقع المنتج' },
    kind: 'website',
    summary: {
      en: 'The Vult product website, built with Angular SSR and Tailwind CSS: academy registration, pricing, partner inquiries and platform information.',
      ar: 'الموقع التعريفي لمنتج Vult، مبني بـ Angular SSR وTailwind CSS: تسجيل الأكاديميات والأسعار واستفسارات الشركاء ومعلومات المنصة.',
    },
    bullets: {
      en: ['Built the Vult product website with Angular SSR and Tailwind CSS, including pages for academy registration, pricing, partner inquiries, and platform information.'],
      ar: ['بناء موقع منتج Vult باستخدام Angular SSR وTailwind CSS، بما في ذلك صفحات تسجيل الأكاديميات والأسعار واستفسارات الشركاء ومعلومات المنصة.'],
    },
    stack: ['Angular', 'Angular SSR', 'Tailwind CSS'],
    url: 'https://www.govult.com/',
    urlLabel: 'govult.com',
    image: '/images/work/vult-site-1',
    accent: 'magenta',
  },
  {
    slug: 'amasi-tech',
    name: same('Amasi Tech'),
    type: { en: 'Company Website', ar: 'موقع شركة' },
    kind: 'website',
    summary: {
      en: 'Responsive company pages for digital services, solutions, products, company information and contact.',
      ar: 'صفحات متجاوبة للشركة تعرض الخدمات الرقمية والحلول والمنتجات ومعلومات الشركة والتواصل.',
    },
    bullets: {
      en: ['Developed responsive company pages for digital services, solutions, products, company information, and contact.'],
      ar: ['تطوير صفحات متجاوبة للشركة للخدمات الرقمية والحلول والمنتجات ومعلومات الشركة والتواصل.'],
    },
    stack: ['HTML', 'CSS', 'JavaScript'],
    url: 'https://www.amasi.tech/',
    urlLabel: 'amasi.tech',
    image: '/images/work/amasi-1',
    accent: 'blue',
  },
];

export interface ArchiveItem {
  name: string;
  note: L;
  stack: string;
  /** Only for links verified to work. */
  url?: string;
}

/**
 * Other real projects from the previous portfolio. Kept, but grouped quietly
 * so recruiters focus on the Angular products above. Entries whose site is down
 * (Arbon, Ad-Build, Toro Logistics) or has no public URL (iLearn) are listed without a link.
 */
export const ARCHIVE: readonly ArchiveItem[] = [
  { name: 'iLearn Portal', note: { en: 'E-learning platform: course delivery, enrollment, progress tracking', ar: 'منصة تعليم إلكتروني: تقديم الدورات والتسجيل ومتابعة التقدم' }, stack: 'Angular · TypeScript · REST' },
  // arbon.runasp.net loads but its API (arbon.somee.com) is down, so the app does not work: no link.
  { name: 'Arbon', note: { en: 'Bilingual deposit management system (Arabic/English)', ar: 'نظام ثنائي اللغة لإدارة الودائع (عربي/إنجليزي)' }, stack: 'Angular · SCSS · .NET API' },
  { name: 'Jusoor Hub', note: { en: 'Informational website for a community initiative', ar: 'موقع تعريفي لمبادرة مجتمعية' }, stack: 'HTML · CSS · Bootstrap', url: 'https://jusoorhub.com/' },
  { name: 'Genesis Branding Studio', note: { en: 'Showcase website for a branding studio', ar: 'موقع لعرض أعمال استوديو للهوية البصرية' }, stack: 'HTML · CSS · JS', url: 'https://genesisbrandingstudio.com/' },
  { name: 'Mave Portfolio', note: { en: 'Personal portfolio with smooth scrolling', ar: 'معرض أعمال شخصي بتمرير سلس' }, stack: 'HTML · Bootstrap · SCSS', url: 'https://mave-portfolio-website.vercel.app/' },
  // adbuild-fe.vercel.app returns 404: no link.
  { name: 'Ad-Build E-commerce', note: { en: 'Storefront with product listings, filters and checkout', ar: 'متجر إلكتروني بقوائم منتجات وفلاتر وإتمام شراء' }, stack: 'HTML · CSS · JS' },
  // torologistics.ca fails (TLS error / HTTP 500): no link.
  { name: 'Toro Logistics', note: { en: 'Corporate website for a Canadian logistics company', ar: 'موقع شركة لوجستيات كندية' }, stack: 'HTML · CSS' },
  { name: 'Munjiz', note: { en: 'Landing page and company site', ar: 'صفحة هبوط وموقع شركة' }, stack: 'HTML · CSS · JS', url: 'https://munjiz.vercel.app/' },
  { name: 'IntegrityEG', note: { en: 'Corporate website', ar: 'موقع شركة' }, stack: 'HTML · Bootstrap · LESS', url: 'https://www.integrityeg.com/' },
  { name: 'Eibla Electric', note: { en: 'Website for an electrical services company', ar: 'موقع لشركة خدمات كهربائية' }, stack: 'HTML · CSS', url: 'https://www.eiblaelectric.com/' },
];

export interface Job {
  company: L;
  role: L;
  period: L;
  where: L;
  summary: L;
  bullets: L<readonly string[]>;
  stack: readonly string[];
  links?: readonly { label: L; href: string }[];
}

export const EXPERIENCE: readonly Job[] = [
  {
    company: same('Amasi Tech'),
    role: { en: 'Frontend Developer', ar: 'مطوّر واجهات أمامية' },
    period: { en: 'Jan 2025 — Present', ar: 'يناير 2025 — حتى الآن' },
    where: { en: 'Remote · Saudi-based company', ar: 'عن بُعد · شركة مقرها السعودية' },
    summary: {
      en: 'Sole frontend developer across sports academy platforms, public websites and subscription tools, responsible for frontend implementation and REST API integration.',
      ar: 'المطوّر الوحيد للواجهة الأمامية عبر منصات الأكاديميات الرياضية والمواقع العامة وأدوات الاشتراكات، ومسؤول عن تنفيذ الواجهة الأمامية والتكامل مع REST APIs.',
    },
    bullets: {
      en: [
        'Rebuilt Vult’s Angular frontend and built Mawhoob’s frontend from scratch, covering dashboards, reusable components, and API-connected business workflows.',
        'Built a standalone subscription management frontend covering plans, registration, renewals, payment status, and admin workflows.',
        'Worked with backend, design, and product teams on requirements and implementation details; contributed selected Laravel backend features and API improvements in Vult.',
      ],
      ar: [
        'أعدت بناء واجهة Angular الأمامية لـ Vult وبنيت واجهة Mawhoob من الصفر، بما يشمل لوحات التحكم والمكوّنات القابلة لإعادة الاستخدام وسير عمل الأعمال المرتبط بالـ APIs.',
        'بنيت واجهة أمامية مستقلة لإدارة الاشتراكات تشمل الخطط والتسجيل والتجديد وحالة الدفع وسير العمل الإداري.',
        'عملت مع فرق الواجهة الخلفية والتصميم والمنتج على المتطلبات وتفاصيل التنفيذ، وساهمت في ميزات مختارة في الواجهة الخلفية بـ Laravel وتحسينات على الـ APIs في Vult.',
      ],
    },
    stack: ['Angular 19', 'TypeScript', 'RxJS', 'Angular SSR', 'REST APIs', 'SCSS', 'Laravel/PHP'],
    links: [
      { label: { en: 'Vult case study', ar: 'دراسة حالة Vult' }, href: '/work/vult' },
      { label: { en: 'Mawhoob case study', ar: 'دراسة حالة Mawhoob' }, href: '/work/mawhoob' },
    ],
  },
  {
    company: { en: 'El-Eshaam Company', ar: 'شركة El-Eshaam' },
    role: { en: 'Frontend Developer', ar: 'مطوّر واجهات أمامية' },
    period: { en: 'Jun 2024 — Jan 2025', ar: 'يونيو 2024 — يناير 2025' },
    where: { en: 'Egypt', ar: 'مصر' },
    summary: {
      en: 'Sole frontend developer on existing Angular applications for project and facility management.',
      ar: 'المطوّر الوحيد للواجهة الأمامية في تطبيقات Angular قائمة لإدارة المشاريع والمرافق.',
    },
    bullets: {
      en: [
        'Developed user and company management features and inspection workflows using reactive forms, search, pagination, and REST APIs.',
        'Improved dashboards with hierarchical filters, selection state handling, and API-connected data views.',
        'Built chat and conversation interfaces, maintained existing modules, and worked closely with backend developers.',
      ],
      ar: [
        'طوّرت ميزات إدارة المستخدمين والشركات وسير عمل التفتيش باستخدام Reactive Forms والبحث والتقسيم إلى صفحات وREST APIs.',
        'حسّنت لوحات التحكم بفلاتر هرمية وإدارة حالة التحديد وعروض بيانات مرتبطة بالـ APIs.',
        'بنيت واجهات الدردشة والمحادثات، وصنت الوحدات القائمة، وعملت عن قرب مع مطوّري الواجهة الخلفية.',
      ],
    },
    stack: ['Angular', 'TypeScript', 'RxJS', 'Reactive Forms', 'NG-ZORRO', 'Bootstrap', 'REST APIs'],
    links: [{ label: { en: 'El-Eshaam case study', ar: 'دراسة حالة El-Eshaam' }, href: '/work/el-eshaam' }],
  },
  {
    company: { en: 'Freelance', ar: 'عمل حر' },
    role: { en: 'Frontend Developer', ar: 'مطوّر واجهات أمامية' },
    period: { en: 'Jun 2023 — Jun 2024', ar: 'يونيو 2023 — يونيو 2024' },
    where: { en: 'Remote', ar: 'عن بُعد' },
    summary: {
      en: 'Websites and web applications for clients in logistics, education, e-commerce, and services, mainly using Angular and TypeScript.',
      ar: 'مواقع وتطبيقات ويب لعملاء في مجالات اللوجستيات والتعليم والتجارة الإلكترونية والخدمات، باستخدام Angular وTypeScript بشكل أساسي.',
    },
    bullets: {
      en: [
        'Developed dashboards and workflows for shipping operations, orders, bookings, products, and customer management.',
        'Handled frontend work independently, from UI components and forms to authentication, responsive layouts, and REST API integration.',
      ],
      ar: [
        'طوّرت لوحات تحكم وسير عمل لعمليات الشحن والطلبات والحجوزات والمنتجات وإدارة العملاء.',
        'توليت أعمال الواجهة الأمامية باستقلالية، من مكوّنات الواجهة والنماذج إلى المصادقة والتخطيطات المتجاوبة والتكامل مع REST APIs.',
      ],
    },
    stack: ['Angular', 'TypeScript', 'RxJS', 'JavaScript', 'REST APIs', 'Bootstrap', 'SCSS'],
  },
  {
    company: { en: 'Sahely Company', ar: 'شركة Sahely' },
    role: { en: 'Frontend Developer Intern', ar: 'متدرّب تطوير واجهات أمامية' },
    period: { en: 'Jan 2023 — May 2023', ar: 'يناير 2023 — مايو 2023' },
    where: { en: 'Egypt', ar: 'مصر' },
    summary: {
      en: 'Contributed to existing Angular interfaces and reusable components while working with Git and Agile workflows.',
      ar: 'ساهمت في واجهات Angular قائمة ومكوّنات قابلة لإعادة الاستخدام، مع العمل وفق Git ومنهجية Agile.',
    },
    bullets: { en: [], ar: [] },
    stack: ['Angular', 'Git', 'Agile'],
  },
];

export const EDUCATION: readonly { title: L; period: L; note: L }[] = [
  {
    title: { en: 'B.Sc. Computer Science, Menoufia University', ar: 'بكالوريوس علوم الحاسب، جامعة المنوفية' },
    period: same('2019 — 2024'),
    note: { en: 'Graduation project: Excellent', ar: 'مشروع التخرج: امتياز' },
  },
  {
    title: { en: 'Route Academy Training', ar: 'تدريب Route Academy' },
    period: { en: 'Jun 2022 — Apr 2023', ar: 'يونيو 2022 — أبريل 2023' },
    note: { en: 'Frontend Development & .NET', ar: 'تطوير الواجهات الأمامية و.NET' },
  },
];

export interface SkillGroup {
  title: L;
  items: L<readonly string[]>;
  note?: L;
}

export const SKILL_GROUPS: readonly SkillGroup[] = [
  {
    title: { en: 'Angular & state', ar: 'Angular وإدارة الحالة' },
    items: {
      en: ['Angular (12 → latest)', 'TypeScript', 'RxJS', 'Angular Signals', 'NgRx', 'SSR', 'Standalone components', 'OnPush / change detection', 'Reactive Forms', 'Route guards', 'Lazy loading'],
      ar: ['Angular (من 12 حتى أحدث إصدار)', 'TypeScript', 'RxJS', 'Angular Signals', 'NgRx', 'SSR', 'Standalone components', 'OnPush / change detection', 'Reactive Forms', 'Route guards', 'Lazy loading'],
    },
  },
  {
    title: { en: 'Architecture', ar: 'المعمارية' },
    items: {
      en: ['Modular Angular applications', 'Component design', 'Reusable UI components', 'Frontend modernization', 'Multi-tenant SaaS dashboards', 'Enterprise dashboards'],
      ar: ['تطبيقات Angular معيارية', 'تصميم المكوّنات', 'مكوّنات واجهة قابلة لإعادة الاستخدام', 'تحديث الواجهات الأمامية', 'لوحات تحكم SaaS متعددة المستأجرين', 'لوحات تحكم المؤسسات'],
    },
  },
  {
    title: { en: 'UI engineering', ar: 'هندسة الواجهات' },
    items: {
      en: ['RTL / i18n (Arabic & English)', 'JavaScript', 'HTML5', 'CSS3', 'SCSS', 'Responsive design', 'Angular Material', 'NG-ZORRO', 'Tailwind CSS', 'Bootstrap'],
      ar: ['RTL / i18n (العربية والإنجليزية)', 'JavaScript', 'HTML5', 'CSS3', 'SCSS', 'التصميم المتجاوب', 'Angular Material', 'NG-ZORRO', 'Tailwind CSS', 'Bootstrap'],
    },
  },
  {
    title: { en: 'Security & integration', ar: 'الأمان والتكامل' },
    items: {
      en: ['Authentication flows', 'RBAC', 'REST APIs', 'OpenAPI / Swagger', 'Firebase / Firestore', 'SignalR', 'WebSockets'],
      ar: ['تدفقات المصادقة', 'RBAC', 'REST APIs', 'OpenAPI / Swagger', 'Firebase / Firestore', 'SignalR', 'WebSockets'],
    },
  },
  {
    title: { en: 'Quality & performance', ar: 'الجودة والأداء' },
    items: {
      en: ['Frontend performance optimization', 'Rendering improvements', 'Unit testing', 'Code reviews'],
      ar: ['تحسين أداء الواجهات الأمامية', 'تحسينات التصيير (Rendering)', 'اختبارات الوحدات (Unit testing)', 'مراجعة الأكواد'],
    },
  },
  {
    title: { en: 'Delivery', ar: 'التسليم' },
    items: {
      en: ['CI/CD workflows', 'Docker', 'Git', 'GitHub', 'npm', 'Postman', 'Agile / Scrum'],
      ar: ['CI/CD workflows', 'Docker', 'Git', 'GitHub', 'npm', 'Postman', 'Agile / Scrum'],
    },
  },
];

export const SKILLS_SECONDARY: SkillGroup = {
  title: { en: 'Also worked with', ar: 'عملت أيضًا مع' },
  items: {
    en: ['Laravel / PHP (selected backend contributions)', 'Next.js (basic familiarity)'],
    ar: ['Laravel / PHP (مساهمات مختارة في الواجهة الخلفية)', 'Next.js (معرفة أساسية)'],
  },
  note: {
    en: 'Honest scope: I can contribute here and ramp up fast, but my depth is Angular.',
    ar: 'بصراحة: أستطيع المساهمة هنا والتعلّم بسرعة، لكن عمق خبرتي في Angular.',
  },
};

export const SKILL_EVIDENCE: readonly { name: string; href: string; text: L }[] = [
  { name: 'Vult', href: '/work/vult', text: { en: 'Angular 19 rebuild: multi-tenant dashboards, role-based workflows, RTL, selected Laravel contributions.', ar: 'إعادة بناء بـ Angular 19: لوحات تحكم متعددة المستأجرين، وسير عمل قائم على الأدوار، وRTL، ومساهمات مختارة في Laravel.' } },
  { name: 'Mawhoob', href: '/work/mawhoob', text: { en: 'Angular 19 from scratch with SSR, authentication, bookings and Arabic/English RTL.', ar: 'Angular 19 من الصفر مع SSR والمصادقة والحجوزات وواجهات عربية/إنجليزية تدعم RTL.' } },
  { name: 'El-Eshaam', href: '/work/el-eshaam', text: { en: 'Enterprise Angular: reactive forms, inspection workflows, hierarchical filters, dashboards and chat.', ar: 'Angular للمؤسسات: Reactive Forms وسير عمل التفتيش والفلاتر الهرمية ولوحات التحكم والمحادثات.' } },
];

export interface Screen {
  label: L;
  /** Real screenshot base path (see header comment). Without it, an anonymised frame is shown. */
  image?: string;
  /** Domain shown in the browser-window chrome. */
  domain?: string;
}

export interface CaseStudy {
  slug: string;
  name: string;
  kicker: L;
  intro: L;
  facts: readonly { label: L; value: L }[];
  context: L;
  built: L<readonly string[]>;
  engineering: L<readonly string[]>;
  stack: readonly string[];
  live?: { label: string; href: string };
  extraLinks?: readonly { label: L; href: string }[];
  privacyNote?: L;
  screens: readonly Screen[];
  next: string;
}

const ROLE_SOLE = { en: 'Sole frontend developer', ar: 'المطوّر الوحيد للواجهة الأمامية' };
const F = {
  role: { en: 'Role', ar: 'الدور' },
  company: { en: 'Company', ar: 'الشركة' },
  type: { en: 'Type', ar: 'النوع' },
  status: { en: 'Status', ar: 'الحالة' },
  period: { en: 'Period', ar: 'الفترة' },
};

export const CASE_STUDIES: readonly CaseStudy[] = [
  {
    slug: 'vult',
    name: 'Vult',
    kicker: { en: 'Case study · Full frontend rebuild', ar: 'دراسة حالة · إعادة بناء كاملة للواجهة الأمامية' },
    intro: {
      en: 'A multi-tenant SaaS that sports academies use to run their day-to-day operations. I rebuilt its entire Angular frontend as the sole frontend developer at Amasi Tech.',
      ar: 'منصة SaaS متعددة المستأجرين تستخدمها الأكاديميات الرياضية لإدارة عملياتها اليومية. أعدت بناء واجهتها الأمامية بالكامل بـ Angular بصفتي المطوّر الوحيد للواجهة الأمامية في Amasi Tech.',
    },
    facts: [
      { label: F.role, value: ROLE_SOLE },
      { label: F.company, value: { en: 'Amasi Tech (remote)', ar: 'Amasi Tech (عن بُعد)' } },
      { label: F.type, value: { en: 'Multi-tenant SaaS', ar: 'SaaS متعددة المستأجرين' } },
      { label: F.status, value: { en: 'Live in production', ar: 'تعمل في بيئة الإنتاج' } },
    ],
    context: {
      en: 'Academies need one place to manage players, subscriptions, payments, customer relationships and financial reporting, for several user roles and in both Arabic and English. The job was a full rebuild of the existing frontend while keeping the business working.',
      ar: 'تحتاج الأكاديميات إلى مكان واحد لإدارة اللاعبين والاشتراكات والمدفوعات وعلاقات العملاء والتقارير المالية، لعدة أدوار من المستخدمين وباللغتين العربية والإنجليزية. وكانت المهمة إعادة بناء كاملة للواجهة الأمامية القائمة مع استمرار سير العمل.',
    },
    built: {
      en: [
        'Dashboards for players, subscriptions, payments, CRM, and financial reports.',
        'Role-based workflows so each user role sees and does the right things.',
        'Reusable, API-connected components shared across the platform.',
        'Arabic/English interfaces with full RTL support.',
      ],
      ar: [
        'لوحات تحكم للاعبين والاشتراكات والمدفوعات وCRM والتقارير المالية.',
        'سير عمل قائم على الأدوار، بحيث يرى كل دور ويُنجز ما يخصه فقط.',
        'مكوّنات قابلة لإعادة الاستخدام ومرتبطة بالـ APIs، مشتركة عبر المنصة.',
        'واجهات عربية/إنجليزية مع دعم كامل لـ RTL.',
      ],
    },
    engineering: {
      en: [
        'Rebuilt the full Angular frontend (Angular 19, TypeScript, RxJS).',
        'Integrated the platform’s REST APIs throughout the new frontend.',
        'Contributed selected Laravel backend features and API improvements.',
        'Worked with backend, design and product on requirements and implementation details.',
      ],
      ar: [
        'إعادة بناء الواجهة الأمامية بالكامل (Angular 19 وTypeScript وRxJS).',
        'دمج REST APIs الخاصة بالمنصة في الواجهة الجديدة بالكامل.',
        'المساهمة في ميزات مختارة في الواجهة الخلفية بـ Laravel وتحسينات على الـ APIs.',
        'العمل مع فرق الواجهة الخلفية والتصميم والمنتج على المتطلبات وتفاصيل التنفيذ.',
      ],
    },
    stack: ['Angular 19', 'TypeScript', 'RxJS', 'REST APIs', 'Laravel', 'Bootstrap', 'SCSS'],
    live: { label: 'system.govult.com', href: 'https://system.govult.com/' },
    extraLinks: [{ label: { en: 'Product website: govult.com (Angular SSR + Tailwind)', ar: 'موقع المنتج: govult.com (Angular SSR + Tailwind)' }, href: 'https://www.govult.com/' }],
    screens: [
      { label: { en: 'Platform sign-in (Arabic, RTL)', ar: 'تسجيل الدخول إلى المنصة (بالعربية، RTL)' }, image: '/images/work/vult-system-1', domain: 'system.govult.com' },
      { label: { en: 'Product website: dashboard preview', ar: 'موقع المنتج: معاينة لوحة التحكم' }, image: '/images/work/vult-site-2', domain: 'govult.com' },
    ],
    next: 'mawhoob',
  },
  {
    slug: 'mawhoob',
    name: 'Mawhoob',
    kicker: { en: 'Case study · Built from zero to launch', ar: 'دراسة حالة · من الصفر حتى الإطلاق' },
    intro: {
      en: 'A sports talent discovery platform connecting players, parents and academies. I built the Angular frontend from scratch, server-side rendered and fully bilingual.',
      ar: 'منصة لاكتشاف المواهب الرياضية تربط اللاعبين وأولياء الأمور والأكاديميات. بنيت واجهتها الأمامية بـ Angular من الصفر، مع تصيير من جهة الخادم (SSR) ودعم كامل للغتين.',
    },
    facts: [
      { label: F.role, value: ROLE_SOLE },
      { label: F.company, value: { en: 'Amasi Tech (remote)', ar: 'Amasi Tech (عن بُعد)' } },
      { label: F.type, value: { en: 'Web platform with SSR', ar: 'منصة ويب مع SSR' } },
      { label: F.status, value: { en: 'Live', ar: 'منشورة' } },
    ],
    context: {
      en: 'Three audiences, one product: players register their talent, parents follow along, and academies discover and book. It had to be public-facing and searchable, which is why it uses Angular SSR, and it had to work in Arabic and English.',
      ar: 'ثلاث فئات ومنتج واحد: اللاعبون يسجّلون مواهبهم، وأولياء الأمور يتابعون، والأكاديميات تكتشف وتحجز. كان لا بد أن تكون المنصة عامة وقابلة للفهرسة في محركات البحث، ولهذا تستخدم Angular SSR، وأن تعمل بالعربية والإنجليزية.',
    },
    built: {
      en: [
        'Talent registration and player profiles.',
        'Discovery and booking flows for players, parents, and academies.',
        'Authentication flows.',
        'Responsive components and Arabic/English RTL interfaces.',
      ],
      ar: [
        'تسجيل المواهب والملفات الشخصية للاعبين.',
        'تدفقات الاكتشاف والحجز للاعبين وأولياء الأمور والأكاديميات.',
        'تدفقات المصادقة.',
        'مكوّنات متجاوبة وواجهات عربية/إنجليزية تدعم RTL.',
      ],
    },
    engineering: {
      en: [
        'Started the Angular 19 application from an empty repository.',
        'Angular SSR for fast, crawlable public pages.',
        'NG-ZORRO-based UI with custom SCSS.',
        'Every screen connected to REST APIs.',
      ],
      ar: [
        'بدأت تطبيق Angular 19 من مستودع فارغ.',
        'Angular SSR لصفحات عامة سريعة وقابلة للفهرسة.',
        'واجهة مبنية على NG-ZORRO مع SCSS مخصص.',
        'كل شاشة مرتبطة بـ REST APIs.',
      ],
    },
    stack: ['Angular 19', 'TypeScript', 'RxJS', 'Angular SSR', 'NG-ZORRO', 'SCSS', 'REST APIs'],
    live: { label: 'bemawhoob.com', href: 'https://bemawhoob.com/' },
    screens: [
      { label: { en: 'Landing page (SSR, Arabic)', ar: 'الصفحة الرئيسية (SSR، بالعربية)' }, image: '/images/work/mawhoob-1', domain: 'bemawhoob.com' },
      { label: { en: 'Platform features section', ar: 'قسم مزايا المنصة' }, image: '/images/work/mawhoob-2', domain: 'bemawhoob.com' },
    ],
    next: 'el-eshaam',
  },
  {
    slug: 'el-eshaam',
    name: 'El-Eshaam',
    kicker: { en: 'Case study · Enterprise workflows', ar: 'دراسة حالة · سير عمل المؤسسات' },
    intro: {
      en: 'Existing Angular enterprise applications for project and facility management. As the sole frontend developer, I extended them with new modules, workflows and integrations without breaking what was already there.',
      ar: 'تطبيقات Angular مؤسسية قائمة لإدارة المشاريع والمرافق. بصفتي المطوّر الوحيد للواجهة الأمامية، وسّعتها بوحدات وسير عمل وتكاملات جديدة دون المساس بما كان يعمل بالفعل.',
    },
    facts: [
      { label: F.role, value: ROLE_SOLE },
      { label: F.company, value: { en: 'El-Eshaam Company', ar: 'شركة El-Eshaam' } },
      { label: F.period, value: { en: 'Jun 2024 — Jan 2025', ar: 'يونيو 2024 — يناير 2025' } },
      { label: F.type, value: { en: 'Enterprise applications', ar: 'تطبيقات مؤسسية' } },
    ],
    context: {
      en: 'A mature codebase that real teams depended on every day. New features had to fit established patterns: form-heavy workflows, large data views and backend integrations.',
      ar: 'قاعدة أكواد ناضجة تعتمد عليها فرق حقيقية كل يوم. كان على الميزات الجديدة أن تنسجم مع الأنماط القائمة: سير عمل كثيف النماذج، وعروض بيانات كبيرة، وتكاملات مع الواجهة الخلفية.',
    },
    built: {
      en: [
        'User and company management modules with reactive forms, routes and detail views.',
        'Inspection workflows with dynamic forms, dependent fields, search, and pagination.',
        'Dashboards with hierarchical stakeholder filters and selection state handling.',
        'Chat and conversation interfaces integrated with backend services.',
      ],
      ar: [
        'وحدات لإدارة المستخدمين والشركات مع Reactive Forms ومسارات وصفحات تفاصيل.',
        'سير عمل للتفتيش بنماذج ديناميكية وحقول مترابطة وبحث وتقسيم إلى صفحات.',
        'لوحات تحكم بفلاتر هرمية لأصحاب المصلحة وإدارة حالة التحديد.',
        'واجهات دردشة ومحادثات متكاملة مع خدمات الواجهة الخلفية.',
      ],
    },
    engineering: {
      en: [
        'Maintained and extended existing Angular modules.',
        'Reactive Forms for complex, dependent form logic.',
        'API-connected data views with search and pagination.',
        'Worked closely with backend developers on requirements and integration.',
      ],
      ar: [
        'صيانة وحدات Angular القائمة وتوسيعها.',
        'Reactive Forms لمنطق نماذج معقّد ومترابط.',
        'عروض بيانات مرتبطة بالـ APIs مع البحث والتقسيم إلى صفحات.',
        'العمل عن قرب مع مطوّري الواجهة الخلفية على المتطلبات والتكامل.',
      ],
    },
    stack: ['Angular', 'TypeScript', 'RxJS', 'Reactive Forms', 'NG-ZORRO', 'Bootstrap', 'REST APIs'],
    privacyNote: {
      en: 'Internal enterprise software, so there is no public link and no screenshots: the screens are confidential.',
      ar: 'برمجيات مؤسسية داخلية، لذلك لا يوجد رابط عام ولا لقطات شاشة، فالشاشات سرية.',
    },
    screens: [
      { label: { en: 'Inspection workflow', ar: 'سير عمل التفتيش' } },
      { label: { en: 'Hierarchical filters', ar: 'الفلاتر الهرمية' } },
      { label: { en: 'Company management', ar: 'إدارة الشركات' } },
      { label: { en: 'Chat interface', ar: 'واجهة الدردشة' } },
    ],
    next: 'vult',
  },
];
