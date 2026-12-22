import 'package:material_ui/material_ui.dart';

import '../page.dart';
import '../search.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'results.dart';

/// Homes saved on this phone.
class SavedScreen extends StatelessWidget {
  const SavedScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    return HnPage(
      title: state.t('Saved'),
      builder: (data) {
        final homes = data.properties.where((p) => state.saved.contains(p.id)).toList();
        if (homes.isEmpty) {
          return [
            Message(
              sticker: 'saved',
              title: state.t('Saved properties'),
              text: state.t('Your wishlist is empty. Save properties while browsing to compare them here.'),
              action: state.t('Explore listings'),
              onAction: () => go(context, const ResultsScreen(Search())),
            ),
          ];
        }
        return [
          SectionTitle(state.t('Saved properties'), sub: state.count('property', homes.length)),
          for (final p in homes) PropertyCard(p),
          Text(
            state.t('These homes are saved on this phone only.'),
            style: const TextStyle(color: Hn.muted, fontSize: 13),
          ),
        ];
      },
    );
  }
}
