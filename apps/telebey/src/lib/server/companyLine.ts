import { notify } from './notices';
import { plain } from './plain';
import { getDb, type ApiSim } from './telebeyStore';

/** The name of a company as it can stand in an email to somebody else: words of a customer never become a link there. */
export const companyInMail = (name: string): string => plain(name, 60) || 'Your company';

/** Tells somebody that a company pays a line for them. */
export async function tellNewLine(sim: ApiSim): Promise<void> {
  const row = (await (await getDb()).execute({ sql: 'SELECT name FROM telebey_businesses WHERE id = ?', args: [sim.businessId] })).rows[0];
  if (!row || !sim.userEmail) return;
  await notify({ userId: sim.userId, userEmail: sim.userEmail }, 'companyLine', { company: companyInMail(String(row.name)) }, `companyLine:${sim.id}:${sim.userEmail}`, sim.id);
}
