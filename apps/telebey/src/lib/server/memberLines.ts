import { managedBy, payersOf } from './business';
import { homesOfLines, placeName } from './homes';
import { ownedBy, type Member } from './ownEmail';
import { getSim, listSims, type ApiSim } from './telebeyStore';

/** A line as its owner may see it: not who we buy it from. */
export function forOwner({ supplier, ...sim }: ApiSim): Omit<ApiSim, 'supplier'> {
  return sim;
}

export interface MemberLine extends Omit<ApiSim, 'supplier'> {
  /** The address of a HomeNet line, otherwise empty. */
  place: string;
  /** The company that pays, and whether this member runs it. */
  payer: { name: string; mine: boolean } | null;
}

/** The lines on somebody's account, with what is known about them elsewhere. */
export async function memberLines(user: Member): Promise<MemberLine[]> {
  const sims = await listSims(ownedBy(user));
  const [homes, payers] = await Promise.all([homesOfLines(sims), payersOf(sims, user)]);
  return sims.map((s) => {
    const home = homes.get(s.id);
    return { ...forOwner(s), place: home ? placeName(home) : '', payer: payers.get(s.businessId ?? '') ?? null };
  });
}

/** One line this member may see: their own, or one of a company they run. `pays` is false when it's for their company to renew. */
export async function lineToRenew(id: string, user: Member): Promise<{ sim: ApiSim; pays: boolean } | null> {
  const own = (await listSims(ownedBy(user))).find((s) => s.id === id);
  const sim = own ?? (await getSim(id));
  if (!sim) return null;
  const runs = !!sim.businessId && (await managedBy(user)).some((b) => b.id === sim.businessId);
  return own || runs ? { sim, pays: !sim.businessId || runs } : null;
}
