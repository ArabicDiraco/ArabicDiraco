import 'package:material_ui/material_ui.dart';

import 'search.dart';
import 'screens/agents.dart';
import 'screens/help.dart';
import 'screens/listing_form.dart';
import 'screens/market.dart';
import 'screens/mortgage.dart';
import 'screens/news.dart';
import 'screens/property.dart';
import 'screens/results.dart';
import 'screens/seller.dart';
import 'state.dart';
import 'widgets.dart';

/// Opens an address of the site (as set for a card in Admin) in the app, or on the web when the app has no such page.
void openPath(BuildContext context, String href) {
  final state = App.of(context);
  final uri = Uri.tryParse(href);
  final path = uri?.pathSegments ?? const [];
  final own = uri != null && !uri.hasScheme && href.startsWith('/') && !href.startsWith('//');
  // These are tabs of their own.
  final tab = own && path.length == 1 ? const {'wishlist': 1, 'account': 3, 'login': 3}[path.first] : null;
  if (tab != null) {
    Navigator.of(context).popUntil((r) => r.isFirst);
    return state.openTab(tab);
  }
  // A part that is switched off in Admin opens on the site.
  final screen = !own || !(state.data?.app.opens(href) ?? true)
      ? null
      : switch (path) {
          [] => ResultsScreen(Search.fromQuery(uri.queryParameters)),
          ['agents'] => const AgentsScreen(),
          ['agents', final id] => AgentScreen(id),
          ['mortgage'] => const MortgageScreen(),
          ['market'] => const MarketScreen(),
          ['contact'] => const ContactScreen(),
          ['submit'] => const ListingForm(),
          ['sellers', final id] => SellerScreen(id),
          ['news'] => const NewsScreen(),
          ['news', final id] => ArticleScreen(id),
          ['properties', final id] => PropertyScreen(id),
          _ => null,
        };
  if (screen != null) {
    go<void>(context, screen);
  } else {
    open(context, own ? state.page(href) : href);
  }
}
