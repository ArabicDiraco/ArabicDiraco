/**
 * The questions on /support. Every answer must be true of the website as it is now: change them together with the code.
 * `[text](/path)` becomes a link.
 */
export interface Question {
  topic: string;
  q: string;
  a: string;
}

export interface SupportTopic {
  key: string;
  name: string;
  /** What this kind of message is about, in the list above the form. */
  about: string;
}

export const TOPICS: SupportTopic[] = [
  { key: 'site', name: 'Using the site', about: 'Something is broken, or I can’t find something' },
  { key: 'news', name: 'News', about: 'A story, or a mistake in one' },
  { key: 'listen', name: 'Radio, podcasts and TV', about: 'A station, a show, a TV channel or a book' },
  { key: 'markets', name: 'Markets', about: 'Prices or practice investing' },
  { key: 'homenet', name: 'HomeNet', about: 'A home, or my own home on HomeNet' },
  { key: 'pay', name: 'Diraco Pay', about: 'Diraco Pay and banking' },
  { key: 'app', name: 'iPhone app', about: 'The iPhone app' },
  { key: 'privacy', name: 'Your data', about: 'My data, or a message I sent before' },
  { key: 'work', name: 'Work with us', about: 'Advertising, press or working together' }
];

export interface SiteFacts {
  canLogIn: boolean;
  hasStocks: boolean;
  /** Whether our own newsroom writes here, next to the publishers. */
  hasNewsroom: boolean;
}

export function questions({ canLogIn, hasStocks, hasNewsroom }: SiteFacts): Question[] {
  return [
    {
      topic: 'site',
      q: 'Do I need an account?',
      a: canLogIn
        ? 'No. You can read, listen, look up prices and practise investing without one. What you save then stays in your browser. With an account you also see it on your other devices, and you can comment and send messages.'
        : 'No. You can read, listen, look up prices and practise investing without one, and there is nothing to log in to at the moment. What you save stays in your browser.'
    },
    {
      topic: 'site',
      q: 'Does it cost anything?',
      a: 'No. Everything on this website is free, and there is nothing to buy here.'
    },
    {
      topic: 'site',
      q: 'Where do I find what I saved?',
      a: 'Stories, shows and books are under [Saved](/saved), stocks and coins in your [watchlist](/markets/watchlist), and homes under [Saved homes](/homenet/wishlist). Without an account they are only in the browser you saved them in. They are gone when you clear that browser’s data or used a private window.'
    },
    {
      topic: 'site',
      q: 'Is the website there in Arabic?',
      a: 'Not yet: the pages are in English. [News in Arabic](/news/category/arabic) is there, and so are [radio](/radio), [podcasts](/podcasts) and [TV](/tv) in Arabic. You can also search with Arabic words.'
    },
    {
      topic: 'site',
      q: 'Why can’t I open the website in another country?',
      a: 'The website is made for the United Arab Emirates. It also opens in most of Europe, Africa, America and Australia, but not in most other countries of Asia, such as India, China or Saudi Arabia. A VPN can make it look as if you are somewhere else: turn it off and try again.'
    },
    {
      topic: 'site',
      q: 'Someone asks me for a password, a code or money in the name of Diraco. Is that real?',
      a: 'No. We never ask for a password, a PIN, a card number or a code that was sent to you. Don’t answer and don’t pay, and tell us with the form on this page.'
    },
    {
      topic: 'news',
      q: 'Where does the news come from?',
      a: `From ${hasNewsroom ? 'our own newsroom and from ' : ''}publishers such as the BBC, Al Jazeera, CNBC, TechCrunch and CoinDesk. Of their stories we show the beginning. The button under it opens the whole story on their website. [Who makes it](/creators) names them all.`
    },
    {
      topic: 'news',
      q: 'How often is there new news?',
      a: 'We look for new stories every ten minutes.'
    },
    {
      topic: 'news',
      q: 'There is a mistake in a story. What can I do?',
      a: 'Look at the name above the story. If it is another publisher, tell them: only they can change it. If it is ours, write to us with the form on this page and put the address of the story in your message.'
    },
    {
      topic: 'listen',
      q: 'A station, an episode or a TV channel doesn’t play. What can I do?',
      a: 'Press play once more, and then try another one. If that one does play, the first has a problem of its own, and most of the time it is back later. If nothing plays, check the sound and the internet of your device. Does it go on? Tell us its name with the form on this page.'
    },
    {
      topic: 'listen',
      q: 'Can I go on where I stopped?',
      a: 'Yes. An episode or audiobook goes on where you stopped it. What you started is at the top of [Podcasts](/podcasts) and [Audio](/audio), and the books you are reading are at the top of [Books](/books). Only the browser you used knows this.'
    },
    {
      topic: 'listen',
      q: 'Does the sound go on when I open another page?',
      a: 'Yes, radio, podcasts and audiobooks play on while you read. TV stops when you leave its page.'
    },
    {
      topic: 'listen',
      q: 'Where do the radio, podcasts, TV and books come from?',
      a: 'From the people who make them. The sound of a station or podcast comes straight from its maker, and a TV channel from its own page on YouTube. The books are classics whose copyright has ended, and the audiobooks are read by volunteers. [Who makes it](/creators) names them all.'
    },
    {
      topic: 'listen',
      q: 'I make a podcast or have a radio station. Can it be here?',
      a: 'Yes, if everyone can listen to it for free. Send us its address with the form on this page. And if yours is here and you don’t want that, tell us and we take it off.'
    },
    {
      topic: 'markets',
      q: 'Are the prices real?',
      a: `Coins, currencies and gold: yes. Coins and gold can be a few minutes old, currencies get their new rate once a day. ${
        hasStocks
          ? 'Stocks on the Markets page are real closing prices of the last trading day.'
          : 'We don’t have real stock prices yet.'
      } Stocks and funds in [practice investing](/invest) have made-up prices that only move like real ones.`
    },
    {
      topic: 'markets',
      q: 'Can I buy shares or coins here?',
      a: 'No. You can practise with $10,000 that doesn’t exist: buy, sell and see how you did. No real money is involved and you can’t win or lose any.'
    },
    {
      topic: 'markets',
      q: 'Where is my practice account, and can I start again?',
      a: canLogIn
        ? 'On [your practice account](/invest/account). You can start again there at any time.'
        : 'On [your practice account](/invest/account). It is kept in this browser, and you can start again there at any time.'
    },
    {
      topic: 'markets',
      q: 'What does a gram of gold cost, and what is the dirham worth?',
      a: 'See [Currencies and gold](/markets/currencies). It shows the world market price. A shop, a bank or an exchange office adds its own costs.'
    },
    {
      topic: 'markets',
      q: 'Do you give advice about investing?',
      a: 'No. We show prices and news so that you can look things up. What you do with your money is your own decision; ask a licensed adviser if you are not sure.'
    },
    {
      topic: 'homenet',
      q: 'How do I ask about a home?',
      a: 'Open the home on [HomeNet](/homenet) and fill in the form next to it, or tell us what you are looking for. You get a number, and we answer by email.'
    },
    {
      topic: 'homenet',
      q: 'How do I put my own home on HomeNet?',
      a: 'With the form [Sell or rent out your home](/homenet/submit). Have the title deed ready: in Dubai a home may only be advertised with the owner’s permission and a permit of the Land Department.'
    },
    {
      topic: 'homenet',
      q: 'What does buying or renting in Dubai cost on top of the price?',
      a: 'That is explained in [HomeNet help](/homenet/agents). With the [mortgage calculator](/homenet/mortgage) you can work it out for your own home.'
    },
    {
      topic: 'pay',
      q: 'Can I open a bank account or get a card?',
      a: 'Not yet. Diraco Pay is a test version. It is not a licensed bank and no real money moves. You can see what it will be on [Online Banking](/Banking).'
    },
    {
      topic: 'pay',
      q: 'I made a card. When do I get it?',
      a: 'What you make on [Make your card](/Banking/card) is a design: you can save it as a picture or a video, or share it. It can’t pay, and it can’t be ordered while Diraco Pay is not open. The design stays in your own browser, so keep that browser if you want to use it later.'
    },
    {
      topic: 'app',
      q: 'Is there an app?',
      a: 'An iPhone app is on its way; [here you can see it](/app). Until then you can put this website on your home screen, and it opens like an app. On an iPhone: open it in Safari, tap the share button and choose “Add to Home Screen”. On an Android phone: open it in Chrome, tap the three dots and choose “Add to Home screen”. On an iPhone it keeps its own list of what you save, apart from Safari.'
    },
    {
      topic: 'privacy',
      q: 'What do you keep about me?',
      a: 'As little as we can: no advertising trackers, and we don’t sell data. What we do keep is on the page [Privacy](/privacy).'
    },
    {
      topic: 'privacy',
      q: 'How do I delete what I saved here?',
      a: 'In [Settings](/settings) you can delete what this browser keeps for Diraco. For a message you sent us, write to us and mention its number.'
    },
    {
      topic: 'work',
      q: 'Can I advertise, or work with you?',
      a: 'Write to us with the form on this page and choose “Work with us”. Tell us who you are and what you have in mind. About the company you can read more on [About](/about).'
    }
  ];
}

export type Piece = { text: string; href?: string };

/** An answer in pieces: plain text, and the links in it. Only addresses on this website become links. */
export function pieces(answer: string): Piece[] {
  const out: Piece[] = [];
  let from = 0;
  for (const m of answer.matchAll(/\[([^\]]+)\]\((\/(?!\/)[^)\s]*)\)/g)) {
    if (m.index > from) out.push({ text: answer.slice(from, m.index) });
    out.push({ text: m[1], href: m[2] });
    from = m.index + m[0].length;
  }
  if (from < answer.length) out.push({ text: answer.slice(from) });
  return out;
}

export const plainAnswer = (answer: string) => pieces(answer).map((p) => p.text).join('');
