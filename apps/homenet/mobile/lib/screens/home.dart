import 'package:material_ui/material_ui.dart';

import '../links.dart';
import '../models.dart';
import '../page.dart';
import '../search.dart';
import '../sky.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'agents.dart';
import 'results.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  Search _search = const Search();

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    return HnPage(
      logo: true,
      builder: (data) {
        final featured = data.properties.where((p) => p.featured).take(2).toList();
        final others = data.properties.where((p) => !featured.contains(p)).take(6);
        final agents = data.agents.take(4);
        return [
          Full(child: _Banner(data)),
          Transform.translate(
            offset: Offset(0, data.banner.isEmpty ? 0 : -Hn.radius),
            child: SearchPanel(
              search: _search,
              onChanged: (s) => setState(() => _search = s),
              onSubmit: () => go(context, ResultsScreen(_search)),
            ),
          ),
          if (data.shortcuts)
            for (final card in data.cards) _Shortcut(card),
          if (featured.isNotEmpty) ...[
            SectionTitle(state.t('Featured residences'), sub: state.t('Hand-picked by HomeNet')),
            for (final p in featured) PropertyCard(p),
          ],
          if (others.isNotEmpty) ...[
            SectionTitle(
              state.t('All properties'),
              action: state.t('See all'),
              onAction: () => go(context, const ResultsScreen(Search())),
            ),
            for (final p in others) PropertyCard(p),
          ],
          if (agents.isNotEmpty) ...[
            SectionTitle(
              state.t('Verified HomeNet advisors'),
              sub: state.t('Licensed real estate partners'),
              action: state.t('See all'),
              onAction: () => go(context, const AgentsScreen()),
            ),
            for (final a in agents) AgentCard(a),
          ],
        ];
      },
    );
  }
}

/// Dubai at this time of day, or the photo chosen in Admin.
class _Banner extends StatelessWidget {
  const _Banner(this.data);

  final HomeNetData data;

  @override
  Widget build(BuildContext context) {
    if (data.banner.isEmpty && data.title.isEmpty) return const SizedBox(height: 16);
    return SizedBox(
      height: data.banner.isEmpty ? null : 190,
      width: double.infinity,
      child: Stack(
        fit: data.banner.isEmpty ? StackFit.loose : StackFit.expand,
        children: [
          if (data.banner == 'dubai')
            Image.asset('assets/sky/${dubaiSky(DateTime.now())}.webp', fit: BoxFit.cover, excludeFromSemantics: true)
          else if (data.banner.isNotEmpty)
            Photo(data.banner),
          if (data.title.isNotEmpty)
            Align(
              alignment: AlignmentDirectional.bottomStart,
              child: Container(
                width: double.infinity,
                padding: const EdgeInsets.fromLTRB(16, 32, 16, 26),
                decoration: data.banner.isEmpty
                    ? null
                    : const BoxDecoration(
                        gradient: LinearGradient(
                          begin: Alignment.topCenter,
                          end: Alignment.bottomCenter,
                          colors: [Color(0x000a0e16), Color(0xb80a0e16)],
                        ),
                      ),
                child: Text(
                  data.title,
                  style: heading(24).copyWith(color: data.banner.isEmpty ? Hn.ink : Colors.white),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _Shortcut extends StatelessWidget {
  const _Shortcut(this.card);

  final HomeCard card;

  /// HomeNet's own cards; Admin can give them other words.
  static const _texts = {
    'advisors': ('Find a verified advisor', ''),
    'mortgage': ('Mortgage calculator', 'Estimate your AED monthly payment in Dubai'),
    'saved': ('Saved wishlist ({n})', 'Compare your favorite Dubai homes side by side'),
    'market': ('Dubai market insights', 'Real prices, rents and yields per area'),
  };

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final own = _texts[card.id] ?? ('', '');
    final title = card.title.isNotEmpty ? card.title : state.t(own.$1);
    final text = card.text.isNotEmpty
        ? card.text
        : card.id == 'advisors'
        ? state.count('specialist', state.data?.agents.length ?? 0)
        : state.t(own.$2);
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: HnCard(
        onTap: () => openPath(context, card.href),
        child: Row(
          spacing: 12,
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                spacing: 3,
                children: [
                  Text(
                    title.replaceAll('{n}', '${state.saved.length}'),
                    style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 15),
                  ),
                  if (text.isNotEmpty) Text(text, style: const TextStyle(color: Hn.muted, fontSize: 13)),
                ],
              ),
            ),
            card.image.isEmpty
                ? Sticker(card.sticker)
                : ClipRRect(borderRadius: BorderRadius.circular(8), child: Photo(card.image, width: 52, height: 52)),
          ],
        ),
      ),
    );
  }
}
