import 'package:material_ui/material_ui.dart';

import '../page.dart';
import '../search.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'login.dart';
import 'map.dart';

class ResultsScreen extends StatefulWidget {
  const ResultsScreen(this.search, {super.key, this.typing = false});

  final Search search;

  /// Opens the keyboard at once.
  final bool typing;

  @override
  State<ResultsScreen> createState() => _ResultsScreenState();
}

class _ResultsScreenState extends State<ResultsScreen> {
  late Search _search = widget.search;
  String _sort = 'new';
  bool _kept = false;

  static const _sorts = {'new': 'Newest', 'low': 'Lowest price', 'high': 'Highest price', 'size': 'Largest'};

  Future<void> _keep(AppState state) async {
    if (!await signedIn(context) || !mounted) return;
    final problem = await state.change(
      'POST',
      '/api/homenet/saved-searches',
      json: _search.toJson(state.searchName(_search)),
    );
    if (!mounted) return;
    say(context, problem ?? state.t('Search saved'));
    if (problem == null) setState(() => _kept = true);
  }

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    return HnPage(
      title: state.t('Search homes'),
      actions: [
        if (state.has('map'))
          RoundButton(
            'map',
            label: state.t('Open the map'),
            onTap: () => go<void>(context, MapScreen(homes: state.homes.where(_search.matches).toList())),
          ),
        if (!_kept) RoundButton('heartline', label: state.t('Save this search'), onTap: () => _keep(state)),
      ],
      builder: (data) {
        final found = state.homes.where(_search.matches).toList();
        switch (_sort) {
          case 'low':
            found.sort((a, b) => a.price.compareTo(b.price));
          case 'high':
            found.sort((a, b) => b.price.compareTo(a.price));
          case 'size':
            found.sort((a, b) => b.areaSqft.compareTo(a.areaSqft));
        }
        return [
          const SizedBox(height: 6),
          SearchPanel(
            search: _search,
            typing: widget.typing,
            onChanged: (s) => setState(() {
              _search = s;
              _kept = false;
            }),
          ),
          if (state.understood(_search) case final words when words.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text(
                state.t('Looking for: {words}', {'words': words}),
                style: const TextStyle(color: Hn.muted, fontSize: 14),
              ),
            ),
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
            Full(
              child: Padding(
                padding: const EdgeInsets.only(bottom: 18),
                child: SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(horizontal: 20),
                  child: Choices<String>(
                    value: _sort,
                    options: {for (final s in _sorts.entries) s.key: state.t(s.value)},
                    onPick: (v) => setState(() => _sort = v),
                    scroll: true,
                  ),
                ),
              ),
            ),
            for (final p in found) PropertyCard(p, key: ValueKey(p.id), from: 'found'),
          ],
        ];
      },
    );
  }
}
