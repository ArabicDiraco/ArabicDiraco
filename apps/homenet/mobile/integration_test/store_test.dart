import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:homenet/main.dart';
import 'package:homenet/screens/account.dart';
import 'package:homenet/screens/legal.dart';
import 'package:homenet/screens/login.dart';
import 'package:homenet/screens/property.dart';
import 'package:homenet/screens/results.dart';
import 'package:homenet/search.dart';
import 'package:homenet/state.dart';
import 'package:homenet/widgets.dart';
import 'package:integration_test/integration_test.dart';
import 'package:intl/date_symbol_data_local.dart';

/// Opens the app on a phone or simulator with the content of `tool/test_site.py`, and takes the pictures for the stores:
/// `flutter drive --driver test_driver/integration_test.dart --target integration_test/store_test.dart
/// --dart-define=HOMENET_URL=http://localhost:3005`
void main() {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('the app runs, in English and Arabic', (tester) async {
    await Future.wait([initializeDateFormatting(), loadStickers()]);
    final state = AppState();
    await tester.pumpWidget(HomeNetApp(state));
    await state.start('en');
    state.welcome();

    // The stickers never stand still, so there is no moment when everything has settled.
    Future<void> wait([int ms = 3000]) async {
      for (var t = 0; t < ms; t += 100) {
        await tester.pump(const Duration(milliseconds: 100));
      }
    }

    NavigatorState pages() => tester.state<NavigatorState>(find.byType(Navigator).first);
    Future<void> screen(String name, Widget page) async {
      go<void>(pages().context, page).ignore();
      await wait();
      await binding.takeScreenshot(name);
      pages().popUntil((r) => r.isFirst);
      await wait(700);
    }

    for (final lang in ['en', 'ar']) {
      await state.setLang(lang);
      expect(state.data, isNotNull, reason: 'content of the test site');
      state.openTab(0);
      await wait(5000);
      await binding.takeScreenshot('$lang-1-home');
      await tester.tap(find.byKey(const ValueKey('tab-pin')));
      await wait();
      await binding.takeScreenshot('$lang-2-map');
      await tester.tap(find.byKey(const ValueKey('tab-home')));
      await screen('$lang-3-detail', PropertyScreen(state.homes.first.id));
      await screen('$lang-4-results', const ResultsScreen(Search(tab: 'rent')));
      await tester.tap(find.byKey(const ValueKey('tab-person')));
      await wait();
      expect(find.byType(AccountScreen), findsOneWidget);
      await binding.takeScreenshot('$lang-5-account');
      await screen('$lang-6-login', const LoginScreen());
      await screen('$lang-7-privacy', const LegalScreen('privacy'));
    }
    expect(tester.takeException(), isNull);
  });
}
