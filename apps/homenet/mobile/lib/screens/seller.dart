import 'package:material_ui/material_ui.dart';

import '../page.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'login.dart';
import 'profile.dart';
import 'report.dart';

Future<void> setBlocked(BuildContext context, String id, bool blocked) async {
  final state = App.read(context);
  final problem = await state.change('POST', '/api/homenet/app/me/blocks', json: {'id': id, 'blocked': blocked});
  if (problem != null && context.mounted) say(context, problem);
}

/// A member who sells or rents out homes.
class SellerScreen extends StatelessWidget {
  const SellerScreen(this.id, {super.key});

  final String id;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final me = state.member;
    final blocked = me?.blocked.any((b) => b.id == id) ?? false;
    return HnPage(
      title: state.t('Private seller'),
      builder: (data) {
        final s = data.seller(id);
        if (s == null) {
          return [
            Message(
              sticker: 'lost',
              title: state.t('Seller not found'),
              text: state.t('This seller has no homes on HomeNet now.'),
            ),
          ];
        }
        final homes = state.homes.where((p) => p.ownerId == id).toList();
        return [
          const SizedBox(height: 16),
          Center(child: Avatar(s.avatarUrl, size: 112)),
          const SizedBox(height: 14),
          Text(s.name, textAlign: TextAlign.center, style: heading(26)),
          const SizedBox(height: 4),
          Text(
            state.t('Member since {year}', {'year': s.since.length < 4 ? '' : s.since.substring(0, 4)}),
            textAlign: TextAlign.center,
            style: const TextStyle(color: Hn.muted),
          ),
          if (s.bio.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 16),
              child: Text(written(s.bio), style: const TextStyle(height: 1.6, fontSize: 15.5)),
            ),
          if (blocked)
            Padding(
              padding: const EdgeInsets.only(top: 20),
              child: Text(
                state.t('You blocked this person. Their homes are hidden and you cannot message each other.'),
                textAlign: TextAlign.center,
                style: const TextStyle(color: Hn.muted, height: 1.45),
              ),
            )
          else ...[
            SectionTitle(state.count('activeListing', homes.length)),
            for (final p in homes) PropertyCard(p, from: 'seller'),
          ],
          if (me?.id == id)
            TextButton(onPressed: () => go<void>(context, const ProfileScreen()), child: Text(state.t('Edit profile')))
          else
            TextButton(
              style: TextButton.styleFrom(foregroundColor: blocked ? null : Hn.red),
              onPressed: () async {
                if (!await signedIn(context) || !context.mounted) return;
                if (!blocked &&
                    !await sure(
                      context,
                      sticker: 'block',
                      text: state.t(
                        'Block this person? You can no longer message each other and their homes are hidden.',
                      ),
                      yes: state.t('Block'),
                    )) {
                  return;
                }
                if (context.mounted) await setBlocked(context, id, !blocked);
              },
              child: Text(state.t(blocked ? 'Unblock' : 'Block this person')),
            ),
          if (me?.id != id)
            TextButton(onPressed: () => report(context, 'member', id), child: Text(state.t('Report this person'))),
        ];
      },
    );
  }
}
