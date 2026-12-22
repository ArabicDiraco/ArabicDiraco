import 'package:material_ui/material_ui.dart';

import '../page.dart';
import '../search.dart';
import '../state.dart';
import '../widgets.dart';

class ResultsScreen extends StatefulWidget {
  const ResultsScreen(this.search, {super.key});

  final Search search;

  @override
  State<ResultsScreen> createState() => _ResultsScreenState();
}

class _ResultsScreenState extends State<ResultsScreen> {
  late Search _search = widget.search;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    return HnPage(
      title: state.t('Search homes'),
      builder: (data) {
        final found = data.properties.where(_search.matches).toList();
        return [
          const SizedBox(height: 16),
          SearchPanel(search: _search, onChanged: (s) => setState(() => _search = s)),
          if (found.isEmpty)
            Message(
              sticker: 'lost',
              title: state.t('No properties match your current filters'),
              text: state.t('Try widening your price range, switching Buy/Rent, or clearing the search term.'),
              action: state.t('Reset filters'),
              onAction: () => setState(() => _search = const Search()),
            )
          else ...[
            SectionTitle(state.count('property', found.length)),
            for (final p in found) PropertyCard(p),
          ],
        ];
      },
    );
  }
}
