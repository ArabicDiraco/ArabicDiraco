import { isOnline, type HomeNetProperty } from './homenetStore';

/** Who answers for a listing: its verified advisor, or else the member who placed it. */
export function contactOf(property: HomeNetProperty) {
  const advisor = property.agent?.verified ? property.agent : null;
  return { advisor, memberId: advisor ? (advisor.profileId ?? null) : (property.ownerId ?? null) };
}

/** Whom a member writes to about a home. Its owner and its advisor reach each other at any time, others while it is online. */
export function chatPartner(property: HomeNetProperty, me?: string): string | null {
  const { memberId } = contactOf(property);
  if (me && me === memberId) return property.ownerId && property.ownerId !== me ? property.ownerId : null;
  return isOnline(property) || (me && me === property.ownerId) ? memberId : null;
}
