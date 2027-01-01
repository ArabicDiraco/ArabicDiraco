import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { bodyOf, cloudVisitor, no, problem, SIGN_IN, text } from '$lib/server/cloudDoor';
import { performCloudAction } from '$lib/server/cloudStore';
import { TOO_MANY, tooManyBy } from '$lib/server/limit';

export const POST: RequestHandler = async (event) => {
  const { user } = event.locals;
  if (!user) return no(SIGN_IN, 401);
  if (tooManyBy(user.id, 'cloud actions', 2000)) return no(TOO_MANY, 429);
  const b = await bodyOf(event);
  const { link, unlock } = cloudVisitor(event, text(b.link));
  try {
    return json(
      await performCloudAction(user, {
        action: String(b.action ?? ''),
        itemType: b.itemType === 'folder' || b.itemType === 'file' ? b.itemType : undefined,
        hash: text(b.hash),
        name: text(b.name),
        targetFolderHash: text(b.targetFolderHash),
        enabled: b.enabled === true,
        password: text(b.password),
        email: text(b.email),
        emails: text(b.emails),
        message: text(b.message),
        permission: b.permission === 'edit' ? 'edit' : 'view',
        // Left out means: leave it as it is.
        expiresAt: 'expiresAt' in b ? text(b.expiresAt) || null : undefined,
        maxDownloads: 'maxDownloads' in b ? Number(b.maxDownloads) || null : undefined,
        link: link ?? undefined,
        unlock
      })
    );
  } catch (err) {
    return problem(err);
  }
};
