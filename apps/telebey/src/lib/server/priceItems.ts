import { listProducts } from '$lib/server/telebeySiteStore';
import { listPlans, type ApiOrderItem, type SimType } from '$lib/server/telebeyStore';

/** Products in the Plans category are SIMs, so they come out of the SIM stock. */
export const isSimProduct = (p: { category: string }) => p.category === 'Plans';

/**
 * Rebuilds a member's cart from the live catalogue. The browser only gets to say which
 * items and how many; names and prices always come from the database.
 */
export async function priceItems(input: unknown, simType: SimType): Promise<ApiOrderItem[]> {
  if (!Array.isArray(input) || input.length === 0) throw new Error('Your cart is empty.');
  if (input.length > 50) throw new Error('That is too many different items for one order.');

  const [plans, products] = await Promise.all([listPlans(false), listProducts(false)]);
  const wanted = new Map<string, number>();
  for (const line of input) {
    const id = String(line?.id ?? '');
    const quantity = Number(line?.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) throw new Error('Choose a quantity between 1 and 99.');
    wanted.set(id, (wanted.get(id) ?? 0) + quantity);
  }

  return [...wanted].map(([id, quantity]) => {
    const plan = plans.find((p) => p.id === id && p.kind === 'plan');
    if (plan) {
      return { id, productName: plan.name, variantName: `${plan.dataLabel}, ${plan.validityDays} days`, unitPrice: plan.priceCents, quantity, simType };
    }
    const product = products.find((p) => p.id === id);
    if (!product) throw new Error('Something in your cart is no longer sold. Remove it and try again.');
    if (isSimProduct(product)) {
      return { id, productName: product.name, variantName: 'Prepaid SIM', unitPrice: product.priceCents, quantity, image: product.image, simType };
    }
    if (product.stock < quantity) throw new Error(`Only ${product.stock} of ${product.name} left in stock.`);
    return { id, productName: product.name, variantName: product.category, unitPrice: product.priceCents, quantity, image: product.image };
  });
}
