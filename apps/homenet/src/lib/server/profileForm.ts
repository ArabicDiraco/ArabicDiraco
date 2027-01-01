import { PROFILE_KINDS, saveProfile, type Profile, type ProfileKind } from './accountStore';
import { BAD_WORDS, hasBadWords } from './badWords';
import { deletePhotos, savePhotos } from './uploads';

/** Saves the profile form of the site or the app. The error is a translation key. */
export async function saveProfileForm(user: App.SessionUser, before: Profile, fd: FormData): Promise<string | null> {
  const text = (name: string, max: number) => String(fd.get(name) ?? '').trim().slice(0, max);
  const wanted = String(fd.get('kind')) as ProfileKind;
  const kind = PROFILE_KINDS.includes(wanted) ? wanted : 'buyer';
  const input = {
    kind,
    displayName: text('displayName', 60),
    bio: text('bio', 600),
    phone: text('phone', 30),
    agency: text('agency', 80),
    licenceNo: text('licenceNo', 40)
  };
  if (!input.displayName) return 'Please enter your name.';
  if (kind === 'agent' && (!input.agency || !input.licenceNo)) {
    return 'Agents need an agency name and a RERA licence number.';
  }
  if (hasBadWords(input.displayName, input.bio, input.agency)) return BAD_WORDS;
  const photos = await savePhotos(fd.getAll('avatar'), 1);
  if (!photos) return 'Please use a JPEG, PNG or WebP photo of at most 5 MB.';
  await saveProfile(user, { ...input, avatarUrl: photos[0] });
  if (photos[0]) await deletePhotos([before.avatarUrl]);
  return null;
}
