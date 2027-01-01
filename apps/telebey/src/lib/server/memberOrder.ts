import { runsOrder } from './business';
import { ownedBy, type Member } from './ownEmail';
import { getOrder, listOrders, type ApiOrder } from './telebeyStore';

/** One of this member's own orders, or one of a company they run. Otherwise null. */
export async function memberOrder(id: string, user: Member | null | undefined): Promise<ApiOrder | null> {
  if (!user) return null;
  const own = (await listOrders(ownedBy(user))).find((o) => o.id === id);
  if (own) return own;
  const order = await getOrder(id);
  return order && (await runsOrder(order, user)) ? order : null;
}
