/**
 * Insults, hate and sexual words that are refused in names, listings and messages. Whole words only, so ordinary
 * names and places are never refused. What gets past this can be reported by members and removed in Admin.
 */
const WORDS =
  'fuck fucks fucker fuckers fucking motherfucker shit bullshit bitch bitches cunt cunts whore whores slut sluts asshole assholes ' +
  'nigger niggers nigga faggot faggots kike paki retard porn porno pornhub blowjob dickhead cocksucker rapist ' +
  'شرموطة شرموط قحبة قحاب عاهرة منيوك منيك كسمك كسختك زبي طيزك متناك متناكة';

const plain = (text: string) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    // Marks above Arabic letters and the long stroke, used to get around a filter.
    .replace(/[\u064b-\u065f\u0640\u200b-\u200f]/g, '');

const words = new Set(plain(WORDS).split(' '));

export const hasBadWords = (...texts: string[]) =>
  texts.some((text) => plain(text).split(/[^\p{L}\p{N}]+/u).some((word) => words.has(word)));

export const BAD_WORDS = 'This text has words that are not allowed on HomeNet.';
