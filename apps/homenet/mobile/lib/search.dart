import 'package:material_ui/material_ui.dart';

import 'models.dart';
import 'state.dart';
import 'theme.dart';

/// What the visitor is looking for. The choices are the same as on the site.
class Search {
  const Search({this.tab = 'all', this.query = '', this.beds = 0, this.min = 0, this.max = 0});

  /// From an address of the site, such as `/?purpose=rent&beds=2`.
  factory Search.fromQuery(Map<String, String> q) => Search(
    tab: switch ((q['purpose'], q['category'])) {
      ('buy' || 'rent', _) => q['purpose']!,
      (_, 'villa' || 'apartment' || 'office') => q['category']!,
      _ => 'all',
    },
    query: q['q'] ?? '',
    beds: (int.tryParse(q['beds'] ?? '') ?? 0).clamp(0, 4),
    min: _near(minPrices, q['minPrice']),
    max: _near(maxPrices, q['maxPrice']),
  );

  static int _near(List<int> choices, String? value) {
    final n = int.tryParse(value ?? '') ?? 0;
    return choices.contains(n) ? n : 0;
  }

  final String tab, query;
  final int beds, min, max;

  static const tabs = {
    'all': 'All',
    'buy': 'Buy',
    'rent': 'Rent',
    'villa': 'Villas',
    'apartment': 'Apartments',
    'office': 'Commercial',
  };
  static const minPrices = [0, 150000, 500000, 2000000, 5000000, 10000000];
  static const maxPrices = [0, 350000, 1500000, 5000000, 15000000, 25000000];

  Search copyWith({String? tab, String? query, int? beds, int? min, int? max}) => Search(
    tab: tab ?? this.tab,
    query: query ?? this.query,
    beds: beds ?? this.beds,
    min: min ?? this.min,
    max: max ?? this.max,
  );

  bool matches(Property p) {
    final right = switch (tab) {
      'buy' || 'rent' => p.purpose == tab,
      'villa' => p.category == 'villa' || p.category == 'house',
      'apartment' => p.category == 'apartment',
      'office' => p.category == 'office' || p.category == 'plot',
      _ => true,
    };
    return right &&
        p.bedrooms >= beds &&
        p.price >= min &&
        (max == 0 || p.price <= max) &&
        p.searchText.contains(normalizeSearch(query));
  }
}

/// The coloured search box of the home page.
class SearchPanel extends StatefulWidget {
  const SearchPanel({super.key, required this.search, required this.onChanged, this.onSubmit});

  final Search search;
  final ValueChanged<Search> onChanged;

  /// Shows a search button when set; without it the results below follow every change.
  final VoidCallback? onSubmit;

  @override
  State<SearchPanel> createState() => _SearchPanelState();
}

class _SearchPanelState extends State<SearchPanel> {
  late final _query = TextEditingController(text: widget.search.query);

  @override
  void didUpdateWidget(SearchPanel old) {
    super.didUpdateWidget(old);
    if (widget.search.query != _query.text) _query.text = widget.search.query;
  }

  @override
  void dispose() {
    _query.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final colors = HnColors.of(context);
    final s = widget.search;

    Widget choice(String label, int value, Map<int, String> options, ValueChanged<int> pick) => Expanded(
      child: Semantics(
        label: label,
        child: DropdownButtonFormField<int>(
          // Built again when the filters are reset.
          key: ValueKey('$label$value${state.lang}'),
          initialValue: value,
          isExpanded: true,
          decoration: const InputDecoration(contentPadding: EdgeInsets.symmetric(horizontal: 10, vertical: 10)),
          style: const TextStyle(color: Hn.ink, fontSize: 13, fontFamily: 'Inter', fontFamilyFallback: ['PlexArabic']),
          items: [
            for (final o in options.entries)
              DropdownMenuItem(
                value: o.key,
                child: Text(o.value, overflow: TextOverflow.ellipsis),
              ),
          ],
          onChanged: (v) => pick(v ?? 0),
        ),
      ),
    );

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: colors.panel,
        borderRadius: BorderRadius.circular(Hn.radius),
        boxShadow: Hn.shadow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 10,
        children: [
          Wrap(
            spacing: 2,
            children: [
              for (final tab in Search.tabs.entries)
                TextButton(
                  style: TextButton.styleFrom(
                    foregroundColor: s.tab == tab.key ? Hn.ink : colors.panelInk,
                    backgroundColor: s.tab == tab.key ? colors.soft : null,
                    minimumSize: const Size(0, 40),
                    padding: const EdgeInsets.symmetric(horizontal: 12),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                  ),
                  onPressed: () => widget.onChanged(s.copyWith(tab: tab.key)),
                  child: Semantics(selected: s.tab == tab.key, child: Text(state.t(tab.value))),
                ),
            ],
          ),
          TextField(
            controller: _query,
            textInputAction: TextInputAction.search,
            onChanged: (v) => widget.onChanged(s.copyWith(query: v)),
            onSubmitted: (_) => widget.onSubmit?.call(),
            decoration: InputDecoration(
              hintText: state.t('Search district, villa, apartment…'),
              prefixIcon: Icon(Icons.search, color: colors.action),
              suffixIcon: s.query.isEmpty
                  ? null
                  : IconButton(
                      tooltip: state.t('Clear search'),
                      icon: const Icon(Icons.close, size: 18),
                      onPressed: () => widget.onChanged(s.copyWith(query: '')),
                    ),
            ),
          ),
          Row(
            spacing: 8,
            children: [
              choice(state.t('Bedrooms'), s.beds, {
                0: state.t('Any beds'),
                for (var n = 1; n <= 4; n++) n: state.t('{n}+ beds', {'n': n}),
              }, (v) => widget.onChanged(s.copyWith(beds: v))),
            ],
          ),
          Row(
            spacing: 8,
            children: [
              choice(state.t('Minimum price'), s.min, {
                for (final n in Search.minPrices)
                  n: state.t(n == 0 ? 'From AED {n}' : 'AED {n}+', {'n': state.number(n)}),
              }, (v) => widget.onChanged(s.copyWith(min: v))),
              choice(state.t('Maximum price'), s.max, {
                for (final n in Search.maxPrices)
                  n: n == 0 ? state.t('No maximum') : state.t('Up to AED {n}', {'n': state.number(n)}),
              }, (v) => widget.onChanged(s.copyWith(max: v))),
            ],
          ),
          if (widget.onSubmit != null) FilledButton(onPressed: widget.onSubmit, child: Text(state.t('Search'))),
        ],
      ),
    );
  }
}
