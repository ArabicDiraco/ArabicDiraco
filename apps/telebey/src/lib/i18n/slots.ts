export interface MediaSlot {
  key: string;
  name: string;
  original: string;
  /** Others that are ours too. They have their own version for phones and for the Arabic page. */
  choices?: { name: string; file: string }[];
}

/** Pictures and videos that Admin can swap. */
export const MEDIA_SLOTS: MediaSlot[] = [
  { key: 'home.banner', name: 'Home: behind the card', original: '/photos/personal-wide.webp', choices: [{ name: 'Photo on the sofa', file: '/photos/personal-wide.webp' }, { name: 'Film with the deals', file: '/film/wide.mp4' }] },
  { key: 'home.offer', name: 'Home: person in the ad, cut out', original: '/photos/offer-person.webp' },
  { key: 'home.offerapp', name: 'Home: app screen in the ad', original: '/app/offer.webp' },
  { key: 'home.pick', name: 'Home: sticker next to the SIM', original: '/stickers/hello.svg' },
  { key: 'home.internet', name: 'Home: home internet tile', original: '/stickers/wifi-up.svg' },
  { key: 'home.shop', name: 'Home: shop tile', original: '/stickers/call-me.svg' },
  { key: 'home.business', name: 'Home: business tile', original: '/stickers/paid.svg' },
  { key: 'plans.head', name: 'Plans: top picture', original: '/stickers/full-bars.svg' },
  { key: 'homenet.head', name: 'HomeNet: behind the card', original: '/scenes/homenet-wide.webp' },
  { key: 'business.head', name: 'Business: behind the card', original: '/photos/business-wide.webp', choices: [{ name: 'Photo of the office', file: '/photos/business-wide.webp' }, { name: 'Drawing', file: '/scenes/business-wide.webp' }] },
  { key: 'community.head', name: 'Community: top picture', original: '/stickers/typing.svg' },
  { key: 'mail.head', name: 'Support: top picture', original: '/stickers/call-me.svg' },
  { key: 'help.head', name: 'Help center: top picture', original: '/stickers/love.svg' },
  { key: 'countries.head', name: 'Countries: top picture', original: '/stickers/yalla.svg' },
  { key: 'about.head', name: 'About: top picture', original: '/stickers/hello.svg' },
  { key: 'app.signin', name: 'App: sign in', original: '/app/signin.webp' },
  { key: 'app.plans', name: 'App and home: plans', original: '/app/plans.webp' },
  { key: 'app.switch', name: 'App: switch on a SIM', original: '/app/switch.webp' },
  { key: 'app.data', name: 'App and home: my data', original: '/app/data.webp' },
  { key: 'app.use', name: 'App and home: data use', original: '/app/use.webp' },
  { key: 'app.shop', name: 'App and home: shop', original: '/app/shop.webp' },
  { key: 'app.help', name: 'App: help', original: '/app/help.webp' },
  { key: 'cloud.files', name: 'Cloud: files', original: '/app/cloudfiles.webp' },
  { key: 'cloud.send', name: 'Cloud: sending from a phone', original: '/app/cloudsend.webp' },
  { key: 'cloud.photos', name: 'Cloud: photos', original: '/app/cloudphotos.webp' },
  { key: 'cloud.share', name: 'Cloud: sharing', original: '/app/cloudshare.webp' },
  { key: 'cloud.ask', name: 'Cloud: asking for files', original: '/app/cloudask.webp' },
  { key: 'cloud.versions', name: 'Cloud: older versions', original: '/app/cloudversions.webp' }
];

/** Parts of the home page that Admin can hide. */
export const SECTIONS = [
  { key: 'home.banner', name: 'Banner' },
  { key: 'home.picker', name: 'Data picker' },
  { key: 'home.around', name: 'Sticker menu' },
  { key: 'home.offer', name: 'Ad with the app' },
  { key: 'home.countries', name: 'Country search' },
  { key: 'home.app', name: 'iPhone app' },
  { key: 'home.tiles', name: 'Home internet, shop and business' },
  { key: 'home.steps', name: 'Bring your own phone steps' },
  { key: 'home.questions', name: 'Questions' },
  { key: 'home.stickers', name: 'Stickers' },
  { key: 'home.bar', name: 'Bar at the bottom on phones, on every page' }
];
