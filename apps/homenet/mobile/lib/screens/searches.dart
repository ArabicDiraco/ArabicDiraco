import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../page.dart';
import '../search.dart';
import '../state.dart';
import '../widgets.dart';
import 'results.dart';

class SearchLine extends StatelessWidget {
  const SearchLine(this.search, {super.key});

  final SavedSearch search;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final s = Search.fromSaved(search);
    return Line(
      sticker: 'search',
      title: search.label,
      text: state.count('property', state.homes.where(s.matches).length),
      onTap: () => go<void>(context, ResultsScreen(s)),
    );
  }
}

class SearchesScreen extends StatelessWidget {
  const SearchesScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final searches = state.member?.searches ?? const [];
    return HnPage(
      title: state.t('Saved searches'),
      sticker: searches.isEmpty ? null : 'search',
      builder: (_) => searches.isEmpty
          ? [
              Message(
                sticker: 'search',
                title: state.t('No saved searches yet'),
                text: state.t('Search for a home and tap the heart at the top to keep that search here.'),
                action: state.t('Search homes'),
                onAction: () => go<void>(context, const ResultsScreen(Search())),
              ),
            ]
          : [
              const SizedBox(height: 12),
              for (final s in searches)
                Row(
                  key: ValueKey(s.id),
                  spacing: 10,
                  children: [
                    Expanded(child: SearchLine(s)),
                    RoundButton(
                      'trash',
                      label: state.t('Remove'),
                      onTap: () async {
                        final problem = await state.change(
                          'DELETE',
                          '/api/homenet/saved-searches?id=${Uri.encodeQueryComponent(s.id)}',
                        );
                        if (problem != null && context.mounted) say(context, problem);
                      },
                    ),
                  ],
                ),
            ],
    );
  }
}
