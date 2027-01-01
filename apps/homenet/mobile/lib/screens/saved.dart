import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../page.dart';
import '../search.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'login.dart';
import 'results.dart';

/// Saved homes: of the account after signing in, otherwise on this phone.
class SavedScreen extends StatelessWidget {
  const SavedScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final homes = state.homes.where((p) => state.saved.contains(p.id)).toList();
    return HnPage(
      title: state.t('Saved'),
      sticker: homes.isEmpty ? null : 'saved',
      builder: (data) => homes.isEmpty
          ? [
              Message(
                sticker: 'saved',
                title: state.t('No saved homes yet'),
                text: state.t('Tap the heart on a home to keep it here.'),
                action: state.t('Explore listings'),
                onAction: () => go<void>(context, const ResultsScreen(Search())),
              ),
            ]
          : [
              const SizedBox(height: 14),
              if (!state.signedIn)
                Padding(
                  padding: const EdgeInsets.only(bottom: 20),
                  child: Tile(
                    color: Hn.sky,
                    onTap: () => signedIn(context),
                    child: Row(
                      spacing: 14,
                      children: [
                        const Sticker('signin', size: 36),
                        Expanded(
                          child: Text(
                            state.t('Sign in to find these homes back on every device.'),
                            style: const TextStyle(fontWeight: FontWeight.w500, height: 1.4),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              if (homes.length > 1) ...[
                Line(
                  sticker: 'compare',
                  title: state.t('Compare side by side'),
                  onTap: () => go<void>(context, const CompareScreen()),
                ),
                const SizedBox(height: 14),
              ],
              for (final p in homes) PropertyCard(p, key: ValueKey(p.id), from: 'wishlist'),
            ],
    );
  }
}

/// The saved homes in columns.
class CompareScreen extends StatelessWidget {
  const CompareScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final homes = state.homes.where((p) => state.saved.contains(p.id)).toList();
    String perSqm(Property p) {
      final sqm = p.areaSqft * 0.092903;
      return p.isRent || sqm < 1 ? '–' : state.t('AED {n} / m²', {'n': state.number((p.price / sqm).round())});
    }

    final facts = <(String, String Function(Property))>[
      ('Price', state.price),
      ('Neighborhood', (p) => p.neighborhood.isEmpty ? '–' : p.neighborhood),
      ('Living area', (p) => sizeText(state, p)),
      ('Price per m²', perSqm),
      ('Bedrooms', (p) => '${p.bedrooms}'),
      ('Bathrooms', (p) => '${p.bathrooms}'),
      ('Year built', (p) => p.yearBuilt == null ? '–' : '${p.yearBuilt}'),
    ];
    const width = 178.0;
    return HnPage(
      title: state.t('Compare'),
      sticker: 'compare',
      builder: (_) => [
        const SizedBox(height: 14),
        Full(
          child: SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            physics: const BouncingScrollPhysics(),
            padding: const EdgeInsets.symmetric(horizontal: 20),
            child: Table(
              defaultColumnWidth: const FixedColumnWidth(width),
              children: [
                TableRow(
                  children: [
                    for (final p in homes)
                      Padding(
                        padding: const EdgeInsetsDirectional.only(end: 12, bottom: 10),
                        child: Press(
                          onTap: () => openHome(context, p),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            spacing: 8,
                            children: [
                              ClipRRect(
                                borderRadius: HnColors.of(context).round,
                                child: Photo(p.images.firstOrNull, width: width, height: 126),
                              ),
                              Text(p.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: heading(15)),
                            ],
                          ),
                        ),
                      ),
                  ],
                ),
                for (final (i, (name, value)) in facts.indexed)
                  TableRow(
                    decoration: BoxDecoration(color: i.isEven ? Hn.fill : Hn.paper),
                    children: [
                      for (final p in homes)
                        Padding(
                          padding: const EdgeInsets.fromLTRB(12, 11, 12, 11),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            spacing: 2,
                            children: [
                              Text(state.t(name), style: const TextStyle(color: Hn.muted, fontSize: 12)),
                              Text(value(p), style: const TextStyle(fontWeight: FontWeight.w600)),
                            ],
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
