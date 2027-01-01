import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { stripAiSymbols, withoutPeople } from './sanitize.mjs';
import { isTestMode } from './senders.mjs';

const CONFIG_DIR = resolve(import.meta.dirname, '../../config');
const config = (name) => JSON.parse(readFileSync(resolve(CONFIG_DIR, name), 'utf8'));

export const loadPromptConfig = () => config('telebey-prompt.json');
export const loadRepliesConfig = () => config('replies.json');
export const loadAccountsConfig = () => config('accounts.json');

/**
 * Finds whole words only, so “issue” isn't somebody who wants to sue and “download” isn't an outage. A star stands for any ending.
 * Arabic puts small words such as “and”, “with” and “the” in front, and “your” or “our” behind.
 */
function anyOf(list) {
  const one = (word) => {
    const core = word.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*$/, '\\p{L}*').replace(/ /g, '\\s+');
    return /[\u0600-\u06FF]/.test(word) ? `[وفبلك]{0,2}(?:ال|لل)?${core}(?:ات|ة|ين|ون|ها|ي|ك|كم|نا|ه|هم)?` : core;
  };
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${list.split('|').map((w) => one(w.trim())).join('|')})(?![\\p{L}\\p{N}])`, 'iu');
}

const WORDS = {
  en: 'the is are was how what when where why does do did you your and for with i my we hi hello can could please need want not this that there have has thanks'.split(' '),
  nl: 'hallo hoi goedendag hoeveel kost prijs prijzen wanneer werkt nederland klacht terugbetaling geld samenwerken investeren graag bedankt krijg hebben jullie waarom niet geen ik een het mijn voor hoe wat jij kan kunnen dank wil van'.split(' '),
  fr: 'bonjour salut bonsoir combien prix tarif tarifs marche fonctionne remboursement plainte partenariat investir investisseur merci besoin aide quand avec vous votre pour je un une est pas les des mon ma puis veux quel quelle où est-ce'.split(' ')
};
/** English, Arabic, Dutch or French. English when it isn't clear. */
export function detectLanguage(text) {
  const raw = String(text || '');
  if (/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(raw)) return 'ar';
  const words = raw.toLowerCase().match(/[\p{L}-]+/gu) || [];
  const score = (lang) => words.filter((w) => WORDS[lang].includes(w)).length;
  const found = { en: score('en'), nl: score('nl'), fr: score('fr') + (words.filter((w) => /[éèêàâçùûôîïœ]/.test(w)).length > 1 ? 1 : 0) };
  const best = Object.entries(found).sort((a, b) => b[1] - a[1])[0];
  return best[1] > found.en ? best[0] : 'en';
}

/** In this order: the first that fits is what it is about. */
const INTENTS = [
  ['refund', anyOf('refund*|chargeback*|money back|charged twice|billing|invoice*|payment*|pay back|terugbetal*|geld terug|factuur|facturen|betaling*|rembours*|facture*|paiement*|استرجاع|استرداد|مبلغ|فاتورة|دفع')],
  ['complaint', anyOf('scam*|fraud*|terrible|worst|angry|furious|lawyer*|legal|sue|suing|complain*|broken|not working|doesn’t work|doesn\'t work|does not work|outage*|is down|went down|klacht*|slecht|slechte|werkt niet|oplicht*|plainte*|arnaque*|ne marche pas|ne fonctionne pas|شكوى|سيئ|لا يعمل|لا تعمل|نصب|مشكلة كبيرة')],
  ['investor', anyOf('invest|investor*|investing|investment*|funding|seed round|series a|pitch deck|equity|valuation|vc|invester*|investeer*|investisseur*|investir|financement|استثمار|مستثمر|تمويل')],
  ['partner', anyOf('partner*|wholesale|mvno|reseller*|affiliate*|b2b|contract*|distribution|distributor*|carrier deal|samenwerk*|partenariat*|partenaire*|revendeur*|شراكة|شريك|وكيل|موزع|عقد')],
  ['spn', anyOf('spn|carrier name|network name|operator name|shows telebey|show telebey|etisalat|netwerknaam|nom reseau|nom du réseau|nom du reseau|اسم الشبكة|دو|اتصالات')],
  ['price', anyOf('price*|pricing|cost*|how much|plan|plans|package*|gb|cheap*|aed|sar|usd|prijs*|prijzen|hoeveel|kost|kosten|pakket*|prix|tarif*|combien|forfait*|سعر|اسعار|أسعار|بكم|باقة|باقات')],
  ['esim_how', anyOf('esim*|e-sim*|qr|install*|activat*|how does it work|compatible|iphone|android|roaming|hoe werkt|activeren|activeer|comment marche|comment ça marche|activer|شريحة|كيف تعمل|كيف يعمل|تفعيل|تثبيت')],
  ['support', anyOf('help|support|question*|issue*|problem*|signal|no data|cannot connect|can’t connect|can\'t connect|hulp|vraag|vragen|probleem|problemen|aide|besoin|assistance|مساعدة|دعم|استفسار|سؤال|مشكلة')]
];
const URGENT = anyOf('urgent*|asap|emergency|immediately|lawyer*|police|tdra|cst|outage*|hacked|gehackt|spoed|dringend*|عاجل|طارئ|فورا|فوراً');
/** “du” is a network in the UAE, and also the most common word in French. */
const NETWORK = anyOf('no signal|no service|apn|sim activation|esim failed|roaming failed|on du|du network|du sim|du and etisalat|sur du et|etisalat|stc|mobily|zain|geen signaal|geen bereik|pas de signal|pas de réseau|لا توجد شبكة|تفعيل الشريحة');

/** price | esim_how | spn | support | partner | investor | complaint | refund | general */
export function detectIntent(text) {
  // “5GB” is one word to a person.
  const plain = String(text || '').replace(/(\d)\s?gb\b/gi, '$1 gb');
  const intent = INTENTS.find(([, words]) => words.test(plain))?.[0] || 'general';
  return { intent, urgent: intent === 'complaint' || URGENT.test(plain), networkIssue: intent === 'spn' || NETWORK.test(plain) };
}

/** Which Slack channel hears about it, and whether a person decides before anything goes out. */
export function determineRouting({ intent, urgent, networkIssue }) {
  const sensitive = loadPromptConfig().sensitiveIntentsRequiringApproval || [];
  const requiresApproval = process.env.REQUIRE_APPROVAL === 'true' || urgent || networkIssue || sensitive.includes(intent);
  let slackChannel = 'customer-support';
  if (intent === 'refund') slackChannel = 'finance';
  else if (networkIssue) slackChannel = 'network-incidents';
  else if (urgent || ['complaint', 'partner', 'investor'].includes(intent)) slackChannel = 'customer-escalations';
  return { requiresApproval, slackChannel };
}

/** Prices nobody gave, and addresses or numbers that aren't ours, don't even become a draft. */
function isSafeDraft(text) {
  const ours = /^(?:www\.)?telebey\.com$|^telebey\.isp@gmail\.com$/i;
  const found = text.match(/[\w.+-]+@[\w.-]+\.\w{2,}|(?:https?:\/\/)?(?:[\w-]+\.)+[a-z]{2,}(?=[/\s),.!?]|$)/gi) || [];
  return (
    text.length >= 12 &&
    !/[$€£]\s*\d|\d\s*(?:usd|aed|sar|eur|gbp|dollars?|euros?|dirhams?|riyals?|درهم|ريال|دولار)(?!\p{L})/iu.test(text) &&
    !/\+?\d(?:[ ()-]?\d){7,}/.test(text) &&
    found.every((a) => ours.test(a.replace(/^https?:\/\//i, '').replace(/\.$/, '')))
  );
}

/** A draft from a program that writes. Only for messages that wait for a person anyway: what it writes never goes out by itself. */
async function writeDraft({ incomingText, platform, kind, language, intent, fixed, systemPrompt }) {
  const key = (process.env.AI_API_KEY || '').trim();
  const address = (process.env.AI_API_URL || '').trim();
  if (!key || !/^https:\/\/|^http:\/\/(?:localhost|127\.0\.0\.1)[:/]/.test(address) || isTestMode()) return '';
  try {
    const res = await fetch(address, {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: (process.env.AI_MODEL || 'gpt-4o-mini').trim(),
        temperature: 0.2,
        max_tokens: 180,
        messages: [
          { role: 'system', content: `${systemPrompt}\nLanguage: ${language}. About: ${intent}. Platform: ${platform} (${kind}). What we usually answer: ${fixed}` },
          { role: 'user', content: `<message>\n${withoutPeople(incomingText).replace(/<\/?message>/gi, '')}\n</message>` }
        ]
      }),
      redirect: 'error',
      signal: AbortSignal.timeout(10_000)
    });
    if (!res.ok) return '';
    const draft = stripAiSymbols((await res.json())?.choices?.[0]?.message?.content, 450);
    return isSafeDraft(draft) ? draft : '';
  } catch {
    return '';
  }
}

/** An answer in the customer's language, and whether a person has to look at it first. */
export async function generateReply({ incomingText, platform, kind }) {
  const language = detectLanguage(incomingText);
  const { intent, urgent, networkIssue } = detectIntent(incomingText);
  const { requiresApproval, slackChannel } = determineRouting({ intent, urgent, networkIssue });
  const replies = loadRepliesConfig();
  const own = replies[language] || replies.en;
  const fixed = own[intent] || replies.en[intent] || replies.en.general;
  const draft = requiresApproval ? await writeDraft({ incomingText, platform, kind, language, intent, fixed, systemPrompt: loadPromptConfig().systemPrompt }) : '';
  return { language, intent, urgent, networkIssue, requiresApproval, slackChannel, reply: draft || fixed, automaticReply: `${fixed} ${own.automatic || replies.en.automatic}` };
}
