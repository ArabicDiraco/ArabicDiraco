import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../page.dart';
import '../permit.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'agents.dart';
import 'help.dart';
import 'legal.dart';
import 'listing_form.dart';
import 'login.dart';
import 'market.dart';
import 'mortgage.dart';
import 'news.dart';
import 'profile.dart';
import 'property.dart';
import 'searches.dart';
import 'seller.dart';
import 'style.dart';
import 'welcome.dart';

/// The member's own pages, the other pages of HomeNet, and the language.
class AccountScreen extends StatelessWidget {
  const AccountScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final me = state.member;
    Widget line(String sticker, String title, Widget screen, {int n = 0, String? text}) =>
        Line(sticker: sticker, title: state.t(title), text: text, count: n, onTap: () => go<void>(context, screen));
    return HnPage(
      builder: (_) => [
        if (me == null)
          Tile(
            color: Hn.fill,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: 14,
              children: [
                Row(
                  spacing: 12,
                  children: [
                    Expanded(child: Text(state.t('Sign in to HomeNet'), style: heading(24))),
                    const Sticker('signin', size: 64, loop: true),
                  ],
                ),
                Text(
                  state.t('Save homes, chat with sellers and place your own home.'),
                  style: const TextStyle(height: 1.45),
                ),
                FilledButton(onPressed: () => signedIn(context), child: Text(state.t('Sign in'))),
              ],
            ),
          )
        else ...[
          Press(
            onTap: () => go<void>(context, const ProfileScreen()),
            child: Row(
              spacing: 16,
              children: [
                Avatar(me.avatarUrl, size: 76),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    spacing: 3,
                    children: [
                      Text(state.t('Hello, {name}', {'name': me.name}), style: heading(24)),
                      Text(
                        state.t(switch (me.kind) {
                          'agent' => 'Agent',
                          'seller' => 'Private seller or landlord',
                          _ => 'Buyer or renter',
                        }),
                        style: const TextStyle(color: Hn.muted),
                      ),
                    ],
                  ),
                ),
                const HnIcon('edit', color: Hn.muted),
              ],
            ),
          ),
          const SizedBox(height: 22),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: 10,
            children: [
              for (final (sticker, title, screen, n, todo) in <(String, String, Widget, int, int)>[
                (
                  'listing',
                  'My listings',
                  const ListingsScreen(),
                  me.listings.length + me.advised.length,
                  // Homes that wait for the permit number of this advisor.
                  me.advised.where((p) => p.state == 'waiting' && p.permitNo.isEmpty).length,
                ),
                ('visit', 'Viewings', const ViewingsScreen(), me.viewings.length, 0),
                ('search', 'Searches', const SearchesScreen(), me.searches.length, 0),
              ])
                Expanded(
                  child: Tile(
                    color: Hn.fill,
                    padding: const EdgeInsets.fromLTRB(8, 14, 8, 12),
                    onTap: () => go<void>(context, screen),
                    child: Column(
                      spacing: 4,
                      children: [
                        Badge(isLabelVisible: todo > 0, label: Text('$todo'), child: Sticker(sticker, size: 36)),
                        Text('$n', style: heading(20)),
                        Text(
                          state.t(title),
                          textAlign: TextAlign.center,
                          style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w500),
                        ),
                      ],
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 16),
          Group([
            line('paint', 'My home page', const StyleScreen(), text: state.t('Your own colours, picture and title')),
            if (me.blocked.isNotEmpty) line('block', 'Blocked people', const BlockedScreen()),
          ]),
        ],
        SectionTitle(state.t('Discover')),
        _Grid([
          for (final (part, sticker, title, screen) in const <(String, String, String, Widget)>[
            ('advisors', 'advisor', 'Advisors', AgentsScreen()),
            ('market', 'market', 'Dubai market insights', MarketScreen()),
            ('mortgage', 'mortgage', 'Mortgage calculator', MortgageScreen()),
            ('news', 'news', 'News', NewsScreen()),
          ])
            if (state.has(part)) (sticker, state.t(title), screen),
        ]),
        const SizedBox(height: 22),
        Group([
          if (state.has('welcome'))
            line(
              'home',
              'How HomeNet works',
              WelcomeScreen(onDone: () => Navigator.of(context).popUntil((r) => r.isFirst)),
            ),
          line('help', 'Help center', const HelpScreen()),
          line('call', 'Contact', const ContactScreen()),
          line('locked', 'Privacy policy', const LegalScreen('privacy')),
          line('listing', 'Terms of use', const LegalScreen('terms')),
        ]),
        const SizedBox(height: 12),
        Tile(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          child: Row(
            spacing: 14,
            children: [
              const Sticker('language', size: 34),
              Expanded(
                child: Choices<String>(
                  value: state.lang,
                  color: Hn.paper,
                  options: const {'en': 'English', 'ar': 'العربية'},
                  onPick: state.setLang,
                ),
              ),
            ],
          ),
        ),
        if (me != null) ...[
          const SizedBox(height: 12),
          Group([
            Line(
              sticker: 'door',
              title: state.t('Sign out'),
              onTap: () async {
                if (await sure(
                  context,
                  sticker: 'door',
                  text: state.t('Sign out of HomeNet on this phone?'),
                  yes: state.t('Sign out'),
                )) {
                  await state.signOut();
                }
              },
            ),
          ]),
        ],
        const SizedBox(height: 34),
        Center(child: LogoPicture(state.lang)),
        TextButton(
          style: TextButton.styleFrom(foregroundColor: Hn.muted),
          onPressed: () => showLicensePage(context: context, applicationName: 'HomeNet'),
          child: Text(state.t('Licences')),
        ),
      ],
    );
  }
}

/// Large tiles, two next to each other.
class _Grid extends StatelessWidget {
  const _Grid(this.items);

  final List<(String, String, Widget)> items;

  @override
  Widget build(BuildContext context) => Column(
    spacing: 10,
    children: [
      for (var i = 0; i < items.length; i += 2)
        IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: 10,
            children: [
              for (var j = i; j < i + 2; j++)
                Expanded(
                  child: j >= items.length
                      ? const SizedBox()
                      : Tile(
                          padding: const EdgeInsets.all(14),
                          onTap: () => go<void>(context, items[j].$3),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            spacing: 14,
                            children: [
                              Sticker(items[j].$1, size: 46),
                              Text(
                                items[j].$2,
                                style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 15, height: 1.3),
                              ),
                            ],
                          ),
                        ),
                ),
            ],
          ),
        ),
    ],
  );
}

/// The member's own homes, and for an advisor the homes of others who chose them.
class ListingsScreen extends StatelessWidget {
  const ListingsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final own = state.member?.listings ?? const <Property>[];
    final advised = state.member?.advised ?? const <Property>[];
    final empty = own.isEmpty && advised.isEmpty;
    return HnPage(
      title: state.t('My listings'),
      sticker: empty ? null : 'listing',
      bottom: empty || !state.has('place')
          ? null
          : BottomBar(
              child: FilledButton(
                onPressed: () => go<void>(context, const ListingForm()),
                child: Text(state.t('Add a listing')),
              ),
            ),
      builder: (_) => empty
          ? [
              Message(
                sticker: 'listing',
                title: state.t('Your home could be here'),
                text: state.t('Place your home for sale or for rent in a few minutes.'),
                action: state.has('place') ? state.t('Add a listing') : null,
                onAction: () => go<void>(context, const ListingForm()),
              ),
            ]
          : [
              const SizedBox(height: 14),
              for (final p in own)
                _OwnHome(
                  p,
                  icon: 'edit',
                  onTap: () => go<void>(context, ListingForm(listing: p)),
                  key: ValueKey(p.id),
                ),
              if (advised.isNotEmpty) ...[
                SectionTitle(state.t('Homes that chose you as advisor')),
                Text(
                  state.t(
                    'Add the permit number of the Dubai Land Department. HomeNet then checks the home and puts it online.',
                  ),
                  style: const TextStyle(color: Hn.muted, height: 1.45),
                ),
                const SizedBox(height: 8),
                for (final p in advised)
                  _OwnHome(p, icon: 'next', onTap: () => go<void>(context, PropertyScreen(p.id)), key: ValueKey(p.id)),
              ],
            ],
    );
  }
}

/// A home with how it is doing, and what its owner or advisor still has to do.
class _OwnHome extends StatelessWidget {
  const _OwnHome(this.property, {super.key, required this.icon, required this.onTap});

  final Property property;
  final String icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context), p = property;
    final note = switch (p.state) {
      'refused' => p.reviewNote,
      'waiting' when p.permitNo.isEmpty => state.t(
        'The permit number is still missing. Without it a home cannot go online.',
      ),
      _ => '',
    };
    return Press(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 9),
        child: Row(
          spacing: 14,
          children: [
            ClipRRect(
              borderRadius: HnColors.of(context).round,
              child: Photo(p.images.firstOrNull, width: 104, height: 84),
            ),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                spacing: 4,
                children: [
                  Text(p.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: heading(16)),
                  Text(state.price(p), style: const TextStyle(color: Hn.muted)),
                  StateTag(p.state),
                  if (note.isNotEmpty)
                    Text(written(note), style: const TextStyle(color: Hn.muted, fontSize: 13, height: 1.4)),
                ],
              ),
            ),
            HnIcon(icon, color: Hn.muted, size: icon == 'next' ? 16 : 22),
          ],
        ),
      ),
    );
  }
}

/// People who asked to see a home of this member.
class ViewingsScreen extends StatelessWidget {
  const ViewingsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final asked = state.member?.viewings ?? const <Viewing>[];
    return HnPage(
      title: state.t('Viewing requests'),
      sticker: asked.isEmpty ? null : 'visit',
      builder: (_) => asked.isEmpty
          ? [
              Message(
                sticker: 'visit',
                title: state.t('No requests yet'),
                text: state.t('When someone asks for a viewing of your home, you see it here.'),
              ),
            ]
          : [
              const SizedBox(height: 14),
              for (final v in asked)
                Padding(
                  padding: const EdgeInsets.only(bottom: 14),
                  child: Tile(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      spacing: 6,
                      children: [
                        Text(v.name, style: heading(18)),
                        Text(v.home, style: const TextStyle(color: Hn.muted)),
                        if (v.date.isNotEmpty)
                          Text(
                            '${state.t('Preferred date')}: ${state.day(v.date)}',
                            style: const TextStyle(fontWeight: FontWeight.w600),
                          ),
                        if (v.message.isNotEmpty) Text(written(v.message), style: const TextStyle(height: 1.45)),
                        Text(state.day(v.sent), style: const TextStyle(color: Hn.muted, fontSize: 12.5)),
                        const SizedBox(height: 4),
                        Row(
                          spacing: 10,
                          children: [
                            if (v.phone.isNotEmpty)
                              Expanded(
                                child: FilledButton(
                                  onPressed: () => call(context, v.phone),
                                  child: Text(state.t('Call')),
                                ),
                              ),
                            if (v.email.isNotEmpty)
                              Expanded(
                                child: TextButton(
                                  style: TextButton.styleFrom(
                                    backgroundColor: Colors.white,
                                    minimumSize: const Size(0, 54),
                                  ),
                                  onPressed: () => open(context, 'mailto:${v.email}'),
                                  child: Text(state.t('Email')),
                                ),
                              ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
            ],
    );
  }
}

class BlockedScreen extends StatelessWidget {
  const BlockedScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final blocked = state.member?.blocked ?? const <Person>[];
    return HnPage(
      title: state.t('Blocked people'),
      sticker: 'block',
      builder: (_) => [
        const SizedBox(height: 14),
        if (blocked.isEmpty) Text(state.t('You have not blocked anyone.'), style: const TextStyle(color: Hn.muted)),
        for (final b in blocked)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Row(
              spacing: 14,
              children: [
                Avatar(b.avatarUrl, size: 48),
                Expanded(
                  child: Text(b.name, style: const TextStyle(fontWeight: FontWeight.w600)),
                ),
                TextButton(onPressed: () => setBlocked(context, b.id, false), child: Text(state.t('Unblock'))),
              ],
            ),
          ),
      ],
    );
  }
}
