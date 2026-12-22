import 'package:material_ui/material_ui.dart';

import 'search.dart';
import 'screens/agents.dart';
import 'screens/market.dart';
import 'screens/mortgage.dart';
import 'screens/news.dart';
import 'screens/property.dart';
import 'screens/results.dart';
import 'screens/saved.dart';
import 'state.dart';
import 'widgets.dart';

/// Opens an address of the site (as set for a card in Admin) in the app, or on the web when the app has no such page.
void openPath(BuildContext context, String href) {
  final state = App.of(context);
  final uri = Uri.tryParse(href);
  final path = uri?.pathSegments ?? const [];
  final own = uri != null && !uri.hasScheme && href.startsWith('/') && !href.startsWith('//');
  final screen = !own
      ? null
      : switch (path) {
          [] => ResultsScreen(Search.fromQuery(uri.queryParameters)),
          ['agents'] => const AgentsScreen(),
          ['agents', final id] => AgentScreen(id),
          ['mortgage'] => const MortgageScreen(),
          ['market'] => const MarketScreen(),
          ['wishlist'] => const SavedScreen(),
          ['news'] => const NewsScreen(),
          ['news', final id] => ArticleScreen(id),
          ['properties', final id] => PropertyScreen(id),
          _ => null,
        };
  if (screen != null) {
    go(context, screen);
  } else {
    open(context, own ? state.page(href) : href);
  }
}
