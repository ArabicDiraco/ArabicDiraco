/** Questions and answers on the Help page. Also searched by the search bar. */
export interface HelpItem {
  q: string;
  a: string;
}

export const HELP: HelpItem[] = [
  {
    q: 'Where do I find my invoice number?',
    a: 'At the top of every DIRACO invoice, next to the date. It usually starts with INV-.'
  },
  {
    q: 'Which currencies can I pay in?',
    a: 'Euro (EUR), UAE dirham (AED) and US dollar (USD). Pay in the currency shown on your invoice.'
  },
  {
    q: 'Will I get a receipt?',
    a: 'Yes. After you confirm, you see a receipt with its own number. You can print it, and you find it again under My payments on the same device.'
  },
  {
    q: 'Can I pay part of an invoice?',
    a: 'Yes. Enter the amount you are paying now. Mention it in the note so our team can match it to the invoice.'
  },
  {
    q: 'I paid the wrong amount. What now?',
    a: 'Contact the DIRACO team with your receipt number. We will correct it with you.'
  },
  {
    q: 'Can I choose how my card looks?',
    a: 'Yes. Under Card, tap Design your own card. You can change the design of a virtual card whenever you like. A physical card is printed when you order it, so it keeps its design.'
  },
  {
    q: 'Is my payment safe?',
    a: 'Diraco Pay itself never asks for or stores card details. When online payments are switched on, the card step happens at a licensed payment provider.'
  }
];

/** Anchor of a question on the Help page, so search results can link straight to it. */
export function helpAnchor(index: number): string {
  return `q${index + 1}`;
}
