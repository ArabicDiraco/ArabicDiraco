import ar from '$lib/i18n/ar.json';
import { forgetPerson, onlyOwnerOf } from './business';
import { cloudIds, deleteCloudOf } from './cloudCare';
import { mailOn, sendMail } from './mail';
import { forgetEmails, isSure } from './ownEmail';
import { deleteDevices, whoSignedInWith } from './sessions';
import { giveLine, manageSim } from './simFlow';
import { forgetInSlack } from './slack/store';
import { listMessages } from './telebeySiteStore';
import { getDb, listOrders, listSims, logAudit } from './telebeyStore';

const GONE = 'deleted customer';

export interface Account {
  userId: string;
  /** The address is theirs for sure. */
  sure: boolean;
  /** Asked for it themselves, while signed in. */
  askedToDelete: boolean;
  lines: number;
  orders: number;
}

/** Everybody who signed in with this address. AUTHENTIC doesn't say whether it checked one, so it can be more than one person. */
export async function accountsOf(email: string): Promise<Account[]> {
  const db = await getDb();
  await listMessages(); // makes the website's tables if nobody has opened a page yet
  const rows = (await db.execute({
    sql: `SELECT user_id, 0 AS asked FROM telebey_user_profiles WHERE lower(email) = ?1
      UNION ALL SELECT user_id, 0 FROM telebey_sims WHERE lower(user_email) = ?1
      UNION ALL SELECT user_id, 0 FROM telebey_orders WHERE lower(user_email) = ?1
      UNION ALL SELECT user_id, 0 FROM telebey_homes WHERE lower(user_email) = ?1
      UNION ALL SELECT user_id, 0 FROM telebey_business_people WHERE email = ?1
      UNION ALL SELECT user_id, 0 FROM telebey_messages WHERE lower(account_email) = ?1
      UNION ALL SELECT user_id, status != 'resolved' FROM telebey_messages WHERE lower(email) = ?1 AND kind = 'delete'`,
    args: [email]
  })).rows;
  const ids = new Map<string, boolean>();
  for (const r of rows) if (r.user_id) ids.set(String(r.user_id), ids.get(String(r.user_id)) || Number(r.asked) === 1);
  for (const id of [...(await cloudIds(email)), ...(await whoSignedInWith(email))]) if (!ids.has(id)) ids.set(id, false);
  const [sims, orders] = await Promise.all([listSims(), listOrders()]);
  return Promise.all([...ids].map(async ([userId, askedToDelete]) => ({
    userId, sure: await isSure(userId, email), askedToDelete,
    lines: sims.filter((s) => s.userId === userId).length, orders: orders.filter((o) => o.userId === userId).length
  })));
}

/**
 * Blocks their lines, here and at the supplier, and removes everything that says who they are, with all their files in Cloud. Orders keep
 * their amounts, dates and payment references for the books. Their AUTHENTIC account isn't ours, so it stays.
 *
 * With more than one account on the address Admin has to say which, or somebody could have another person deleted.
 *
 * A line that a company pays stays with that company, without their name on it.
 */
export async function deleteCustomer(email: string, userId = ''): Promise<{ lines: number; orders: number } | null> {
  const db = await getDb();
  const accounts = await accountsOf(email);
  if (userId && !accounts.some((a) => a.userId === userId)) return null;
  if (!userId && accounts.length > 1) throw new Error('More than one account uses this address. Choose which one to delete.');
  const chosen = accounts.find((a) => a.userId === userId) ?? accounts[0];
  const ids = chosen ? [chosen.userId] : [];
  /** What has the address but no account goes along, unless the address is somebody else's. */
  const all = accounts.length < 2 || chosen.sure;

  const mine = (o: { userId: string | null; userEmail: string }) => (o.userId ? ids.includes(o.userId) : all && o.userEmail.toLowerCase() === email);
  const orders = (await listOrders()).filter(mine);
  const sims = (await listSims()).filter(mine);
  const wrote = await db.execute({ sql: 'SELECT 1 FROM telebey_messages WHERE lower(email) = ?1 UNION ALL SELECT 1 FROM telebey_business_people WHERE email = ?1 LIMIT 1', args: [email] });
  if (!ids.length && !orders.length && !sims.length && !wrote.rows.length) return null;

  const open = orders.find((o) => o.status === 'processing' || o.status === 'paid');
  if (open) {
    throw new Error(open.status === 'paid' ? `Order ${open.id} is paid but not sent. Send it or pay it back first.` : `Order ${open.id} is waiting for payment. Cancel it first.`);
  }
  const firm = (await onlyOwnerOf(ids, all ? email : '')).find((b) => b.lines > 0);
  if (firm) throw new Error(`Nobody else owns ${firm.name}, and it has ${firm.lines} lines, orders or addresses. Make somebody else the owner first, under Companies.`);

  // Nobody can start anything new while this runs.
  for (const id of ids) await deleteDevices(id);
  // A line that keeps running would belong to nobody.
  for (const sim of sims) {
    if (sim.businessId) await giveLine(sim.id, sim.businessId, null, 'admin');
    else if (sim.status !== 'blocked') await manageSim(sim.id, { action: 'block' }, 'admin');
  }

  const language = (await db.execute({ sql: 'SELECT language FROM telebey_user_profiles WHERE user_id = ?', args: [ids[0] ?? ''] })).rows[0]?.language;

  const loose = `(user_id IS NULL AND lower(user_email) = ?${all ? '' : ' AND 0'})`;
  const who = `(user_id = ? OR ${loose})`;
  const args = [ids[0] ?? '', email];
  const inMail = who.replaceAll('user_email', 'email');
  const each = (sql: string) => ids.map((id) => ({ sql, args: [id] }));
  const questions = (await db.execute({ sql: `SELECT id FROM telebey_messages WHERE ${inMail}`, args })).rows.map((r) => String(r.id));
  // Orders of a company say who each line is for, until the lines are there.
  const named = all ? (await listOrders()).filter((o) => o.items.some((i) => i.for?.some((p) => p?.email === email))) : [];
  await db.batch(
    [
      ...named.map((o) => ({
        sql: 'UPDATE telebey_orders SET items_json = ? WHERE id = ?',
        args: [JSON.stringify(o.items.map((i) => (i.for ? { ...i, for: i.for.map((p) => (p?.email === email ? null : p)) } : i))), o.id]
      })),
      { sql: `DELETE FROM telebey_homes WHERE business_id IS NULL AND ${who}`, args },
      { sql: `UPDATE telebey_homes SET user_id = NULL, user_email = '', user_name = '' WHERE ${who}`, args },
      { sql: `UPDATE telebey_sims SET user_id = NULL, user_email = '', user_name = '', nickname = '', activation_code = '' WHERE ${who}`, args },
      { sql: `UPDATE telebey_orders SET user_id = NULL, user_email = '', user_name = '', shipping_json = NULL WHERE ${who}`, args },
      { sql: `DELETE FROM telebey_notices WHERE ${who}`, args },
      { sql: `DELETE FROM telebey_messages WHERE ${inMail}`, args },
      // The log has the subject of a question, and people can type their name in it.
      ...questions.map((id) => ({ sql: "UPDATE telebey_audit_logs SET details = '' WHERE target = ? AND action <> 'UPDATE_MESSAGE'", args: [id] })),
      ...each('DELETE FROM telebey_user_profiles WHERE user_id = ?'),
      ...(all ? [{ sql: 'DELETE FROM telebey_waitlist WHERE email = ?', args: [email] }] : []),
      ...each('DELETE FROM telebey_wishlists WHERE user_id = ?'),
      // Posting is logged under their username, so this goes by post, before the posts are gone.
      ...each(`UPDATE telebey_audit_logs SET actor = '${GONE}' WHERE action = 'COMMUNITY_POST' AND target IN (SELECT id FROM telebey_community_posts WHERE user_id = ?)`),
      ...each('DELETE FROM telebey_community_group_members WHERE user_id = ?'),
      ...each('DELETE FROM telebey_community_follows WHERE follower_id = ?1 OR target_user_id = ?1'),
      ...each('DELETE FROM telebey_community_poll_votes WHERE user_id = ?1 OR post_id IN (SELECT id FROM telebey_community_posts WHERE user_id = ?1)'),
      ...each('DELETE FROM telebey_community_reports WHERE user_id = ?1 OR post_id IN (SELECT id FROM telebey_community_posts WHERE user_id = ?1)'),
      ...each('DELETE FROM telebey_community_likes WHERE user_id = ?1 OR post_id IN (SELECT id FROM telebey_community_posts WHERE user_id = ?1)'),
      ...each('DELETE FROM telebey_community_replies WHERE user_id = ?1 OR post_id IN (SELECT id FROM telebey_community_posts WHERE user_id = ?1)'),
      ...each('DELETE FROM telebey_community_posts WHERE user_id = ?'),
      // The log keeps what happened, not who it was.
      ...[...(all ? [email] : []), ...ids].flatMap((name) => [
        { sql: `UPDATE telebey_audit_logs SET actor = '${GONE}' WHERE lower(actor) = lower(?)`, args: [name] },
        { sql: `UPDATE telebey_audit_logs SET target = '${GONE}' WHERE lower(target) = lower(?)`, args: [name] },
        { sql: `UPDATE telebey_audit_logs SET details = replace(lower(details), lower(?1), '${GONE}') WHERE instr(lower(details), lower(?1)) > 0`, args: [name] }
      ])
    ],
    'write'
  );
  await forgetPerson(ids, all ? email : '');
  const files = await deleteCloudOf(ids, all ? email : '');
  await forgetEmails(ids, all ? email : '');
  await forgetInSlack(questions);
  await logAudit('admin', 'DELETE_CUSTOMER', GONE, `${sims.length} lines blocked, ${orders.length} orders kept without a name, ${files} files deleted`);

  if (all && mailOn() && /^\S+@\S+\.\S+$/.test(email)) {
    const say = (s: string) => (language === 'ar' ? ((ar as Record<string, string>)[s] ?? s) : s);
    void sendMail(email, say('Your Telebey account is deleted'), `${say('Your lines are off and your details are gone. We only kept what the law asks us to keep.')}\n\nTelebey`)
      .catch((err) => console.error('[mail]', err instanceof Error ? err.message : err));
  }
  return { lines: sims.length, orders: orders.length };
}
