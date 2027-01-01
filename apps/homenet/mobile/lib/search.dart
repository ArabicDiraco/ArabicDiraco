import 'package:material_ui/material_ui.dart';

import 'models.dart';
import 'state.dart';
import 'theme.dart';
import 'widgets.dart';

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
    min: _near(minPrices, q['min']),
    max: _near(maxPrices, q['max']),
  );

  factory Search.fromSaved(SavedSearch s) => Search(
    tab: s.purpose == 'buy' || s.purpose == 'rent' ? s.purpose : (tabs.containsKey(s.category) ? s.category : 'all'),
    query: s.query,
    beds: s.beds.clamp(0, 4),
    min: _near(minPrices, '${s.min}'),
    max: _near(maxPrices, '${s.max}'),
  );

  /// Prices are kept as one of the choices of the site, on the wide side.
  Map<String, Object> toJson(String label) {
    final s = understood;
    return {
      'label': label,
      'purpose': s.tab == 'buy' || s.tab == 'rent' ? s.tab : 'all',
      'category': s.tab == 'villa' || s.tab == 'apartment' || s.tab == 'office' ? s.tab : 'all',
      'query': s.query,
      'minBeds': s.beds.clamp(0, 4),
      'minPrice': minPrices.lastWhere((n) => n <= s.min),
      'maxPrice': s.max == 0 ? 0 : maxPrices.firstWhere((n) => n >= s.max, orElse: () => 0),
    };
  }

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

  /// Takes rooms, price and kind of home out of the words: "3 bedroom villa, sea view, under 5M" becomes villas with
  /// three bedrooms up to 5,000,000, and the words "sea view" stay.
  Search get understood {
    var text =
        ' ${_latinDigits(normalizeSearch(query)).replaceAll(RegExp(r'(?<=\d)[,٬](?=\d{3})'), '').replaceAll(RegExp('[،,;"“”?؟!]'), ' ')} ';
    var s = this;
    String? take(RegExp what) {
      final m = what.firstMatch(text);
      if (m == null) return null;
      text = text.replaceRange(m.start, m.end, ' ');
      return m.groupCount == 0 ? m[0] : m[1] ?? '';
    }

    const sum =
        r'(?:aed|dhs?|درهم)?\s*(\d+(?:\.\d+)?\s*(?:millions?|mln|mio|m|k|thousand|مليون|ملايين|الف|الاف)?)(?=\s)\s*(?:aed|dhs?|درهم)?';
    final max = take(
      RegExp(r'(?<=\s)(?:under|below|up to|less than|max(?:imum)?|within|اقل من|حتي|تحت|بحد اقصي)\s+' + sum),
    );
    final min = take(
      RegExp(
        r'(?<=\s)(?:over|above|from|more than|min(?:imum)?|at least|اكثر من|فوق|بحد ادني)\s+' +
            sum +
            r'(?!\s*(?:bed|br|غرف))',
      ),
    );
    if (max != null) s = s.copyWith(max: _sum(max));
    if (min != null) s = s.copyWith(min: _sum(min));
    final beds =
        take(RegExp(r'(?<=\s)(\d)\s*\+?\s*-?\s*(?:bedrooms?|beds?|brs?|bhk|غرف نوم|غرفه نوم|غرف|غرفه)(?=\s)')) ??
        (take(RegExp(r'(?<=\s)(?:غرفتي نوم|غرفتين نوم|غرفتين|غرفتا نوم)(?=\s)')) == null ? null : '2');
    if (beds != null) s = s.copyWith(beds: int.parse(beds));
    if (tab == 'all') {
      for (final (kind, words) in const [
        ('rent', 'for rent|to rent|rent|للايجار|ايجار'),
        ('buy', 'for sale|to buy|buy|sale|للبيع|شراء'),
        ('villa', 'villas?|houses?|فيلا|فلل'),
        ('apartment', 'apartments?|flats?|شقه|شقق'),
        ('office', 'offices?|مكتب|مكاتب'),
      ]) {
        // One kind is chosen; a second one stays a word to look for.
        if (s.tab == 'all' && take(RegExp('(?<=\\s)(?:$words)(?=\\s)')) != null) s = s.copyWith(tab: kind);
      }
    }
    text = text.replaceAll(
      RegExp(
        r'(?<=\s)(?:a|an|the|in|at|with|and|near|for|home|homes|me|i|want|show|find|في|مع|و|علي|اريد|منزل|منازل)(?=\s)',
      ),
      ' ',
    );
    return s.copyWith(query: text.trim().replaceAll(RegExp(r'\s+'), ' '));
  }

  static String _latinDigits(String s) => s.replaceAllMapped(RegExp('[٠-٩]'), (m) => '${m[0]!.codeUnitAt(0) - 0x660}');

  static int _sum(String text) {
    final n = double.parse(RegExp(r'[\d.]+').stringMatch(text)!);
    final unit = text.replaceAll(RegExp(r'[\d.\s]'), '');
    final times = switch (unit) {
      '' => 1,
      'k' || 'thousand' || 'الف' || 'الاف' => 1000,
      _ => 1000000,
    };
    return (n * times).round();
  }

  bool matches(Property p) => understood._fits(p);

  bool _fits(Property p) {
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
        query.split(' ').every(p.searchText.contains);
  }
}

/// The search bar: a white bar with a coloured tile, words in it, and a button for the filters. The kinds of home are
/// under it.
class SearchPanel extends StatefulWidget {
  const SearchPanel({super.key, required this.search, required this.onChanged, this.onSubmit, this.typing = false});

  /// Opens the keyboard at once.
  final bool typing;

  final Search search;
  final ValueChanged<Search> onChanged;

  /// Opens the results; without it the results below follow every change.
  final ValueChanged<Search>? onSubmit;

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

  Future<void> _filters() async {
    final picked = await sheet<Search>(context, (_) => _Filters(widget.search));
    if (picked != null && mounted) _choose(picked);
  }

  /// A filter or a kind of home: from the home page this goes to the results at once.
  void _choose(Search s) => widget.onSubmit == null ? widget.onChanged(s) : widget.onSubmit!(s);

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final colors = HnColors.of(context);
    final s = widget.search;
    final chosen = [s.beds, s.min, s.max].where((n) => n > 0).length;
    final square = colors.radius < 10;
    final tile = BorderRadius.circular(square ? 3 : 17);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          padding: const EdgeInsets.all(7),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(square ? 4 : 24),
            // Very soft: only so the bar lifts off the page.
            boxShadow: const [BoxShadow(color: Color(0x1f0b2a4a), blurRadius: 34, offset: Offset(0, 8))],
          ),
          child: Row(
            children: [
              Press(
                label: state.t('Search'),
                onTap: widget.onSubmit == null ? () => FocusScope.of(context).unfocus() : () => widget.onSubmit!(s),
                child: ClipRRect(
                  borderRadius: tile,
                  child: SizedBox(
                    width: 52,
                    height: 52,
                    child: ColoredBox(
                      color: colors.panel,
                      child: Center(child: HnIcon('search', color: colors.panelInk)),
                    ),
                  ),
                ),
              ),
              Expanded(
                child: TextField(
                  controller: _query,
                  autofocus: widget.typing,
                  textInputAction: TextInputAction.search,
                  onChanged: (v) => widget.onChanged(s.copyWith(query: v)),
                  onSubmitted: (v) => widget.onSubmit?.call(s.copyWith(query: v)),
                  decoration: InputDecoration(
                    filled: false,
                    isDense: true,
                    border: InputBorder.none,
                    enabledBorder: InputBorder.none,
                    focusedBorder: InputBorder.none,
                    contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
                    hintText: state.t('Ask: “villa under 5M”'),
                    hintMaxLines: 1,
                    suffixIconConstraints: const BoxConstraints(minWidth: 40, minHeight: 44),
                    suffixIcon: s.query.isEmpty
                        ? null
                        : Press(
                            label: state.t('Clear search'),
                            onTap: () => widget.onChanged(s.copyWith(query: '')),
                            child: const Center(widthFactor: 1, heightFactor: 1, child: HnIcon('close', size: 18)),
                          ),
                  ),
                ),
              ),
              Badge(
                isLabelVisible: chosen > 0,
                label: Text('$chosen'),
                backgroundColor: Hn.navy,
                child: Press(
                  label: state.t('Filters'),
                  onTap: _filters,
                  child: Container(
                    width: 52,
                    height: 52,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(color: Hn.fill, borderRadius: tile),
                    child: const HnIcon('filter'),
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          clipBehavior: Clip.none,
          child: Row(
            spacing: 4,
            children: [
              for (final tab in Search.tabs.entries)
                Press(
                  selected: s.tab == tab.key,
                  onTap: () => _choose(s.copyWith(tab: tab.key)),
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 180),
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 11),
                    decoration: BoxDecoration(
                      color: s.tab == tab.key ? Hn.navy : const Color(0x00003268),
                      borderRadius: BorderRadius.circular(square ? 3 : 99),
                    ),
                    child: Text(
                      state.t(tab.value),
                      style: TextStyle(fontWeight: FontWeight.w600, color: s.tab == tab.key ? Colors.white : Hn.muted),
                    ),
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }
}

/// Bedrooms and price, with the number of homes that are left.
class _Filters extends StatefulWidget {
  const _Filters(this.search);

  final Search search;

  @override
  State<_Filters> createState() => _FiltersState();
}

class _FiltersState extends State<_Filters> {
  late Search _s = widget.search;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final found = state.homes.where(_s.matches).length;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 20,
      children: [
        Row(
          children: [
            Expanded(child: Text(state.t('Filters'), style: heading(24))),
            const Sticker('filter', size: 42),
          ],
        ),
        Labelled(
          state.t('Bedrooms'),
          Choices<int>(
            value: _s.beds,
            options: {
              0: state.t('Any beds'),
              for (var n = 1; n <= 4; n++) n: state.t('{n}+ beds', {'n': n}),
            },
            onPick: (v) => setState(() => _s = _s.copyWith(beds: v)),
          ),
        ),
        Labelled(
          state.t('Minimum price'),
          Choices<int>(
            value: _s.min,
            options: {
              for (final n in Search.minPrices)
                n: n == 0 ? state.t('No minimum') : state.t('AED {n}+', {'n': state.number(n)}),
            },
            onPick: (v) => setState(() => _s = _s.copyWith(min: v)),
          ),
        ),
        Labelled(
          state.t('Maximum price'),
          Choices<int>(
            value: _s.max,
            options: {
              for (final n in Search.maxPrices)
                n: n == 0 ? state.t('No maximum') : state.t('Up to AED {n}', {'n': state.number(n)}),
            },
            onPick: (v) => setState(() => _s = _s.copyWith(max: v)),
          ),
        ),
        FilledButton(
          onPressed: () => Navigator.pop(context, _s),
          child: Text(state.t('Show {homes}', {'homes': state.count('property', found)})),
        ),
        if (_s.beds + _s.min + _s.max > 0)
          TextButton(
            onPressed: () => setState(() => _s = _s.copyWith(beds: 0, min: 0, max: 0)),
            child: Text(state.t('Reset filters')),
          ),
      ],
    );
  }
}
