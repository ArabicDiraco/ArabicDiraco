export interface SimOffer {
  /** eSIMs in stock. */
  esims: number;
  /** A connected supplier makes eSIMs to order, for plans. */
  esimsToOrder: boolean;
  /** SIM cards in stock. Null when an order may wait for cards that still have to be imported. */
  cards: number | null;
}

/** Which kinds of SIM can be delivered for this many plans and other SIM products. */
export const simChoices = (offer: SimOffer, plans: number, others: number) => ({
  esim: offer.esims >= plans + others || (offer.esimsToOrder && offer.esims >= others),
  card: offer.cards === null || offer.cards >= plans + others
});
