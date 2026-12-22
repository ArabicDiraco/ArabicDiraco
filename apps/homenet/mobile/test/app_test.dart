import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:homenet/main.dart';
import 'package:homenet/page.dart';
import 'package:homenet/screens/market.dart';
import 'package:homenet/screens/mortgage.dart';
import 'package:homenet/screens/news.dart';
import 'package:homenet/screens/property.dart';
import 'package:homenet/screens/results.dart';
import 'package:homenet/search.dart';
import 'package:homenet/state.dart';
import 'package:homenet/theme.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Stands in for the site; `online` switches it off.
class Site {
  bool online = true;
  final requests = <Map<String, dynamic>>[];

  late final client = MockClient((request) async {
    if (!online) throw const SocketException('offline');
    if (request.method == 'POST') {
      requests.add(jsonDecode(request.body) as Map<String, dynamic>);
      return http.Response('{"id":"1"}', 201);
    }
    final lang = request.url.queryParameters['lang'];
    return http.Response.bytes(File('test/content/$lang.json').readAsBytesSync(), 200);
  });
}

void main() {
  late Site site;
  late AppState state;

  setUpAll(initializeDateFormatting);
  setUp(() {
    SharedPreferences.setMockInitialValues({});
    site = Site();
  });

  /// A small phone with larger letters.
  Future<void> open(WidgetTester tester, {String lang = 'en'}) async {
    tester.view.physicalSize = const Size(360 * 2, 640 * 2);
    tester.view.devicePixelRatio = 2;
    tester.platformDispatcher.textScaleFactorTestValue = 1.3;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearAllTestValues);
    state = AppState(client: site.client);
    await tester.pumpWidget(HomeNetApp(state));
    await state.start(lang);
    await tester.pumpAndSettle();
  }

  Future<void> scrollDown(WidgetTester tester) async {
    final list = find.byWidgetPredicate((w) => w is ListView && w.scrollDirection == Axis.vertical).hitTestable();
    for (var i = 0; i < 14; i++) {
      await tester.drag(list.last, const Offset(0, -500));
      await tester.pumpAndSettle();
    }
  }

  for (final lang in ['en', 'ar']) {
    testWidgets('every screen fits on a small phone in $lang', (tester) async {
      await open(tester, lang: lang);
      expect(state.lang, lang);
      for (final tab in ['Home', 'Advisors', 'Market', 'Saved', 'More']) {
        await tester.tap(find.descendant(of: find.byType(NavigationBar), matching: find.text(state.t(tab))));
        await tester.pumpAndSettle();
        if (tab != 'Saved' && tab != 'More') await scrollDown(tester);
      }
      final navigator = tester.state<NavigatorState>(find.byType(Navigator).first);
      for (final screen in [
        for (final p in state.data!.properties) PropertyScreen(p.id),
        const PropertyScreen('gone'),
        const MortgageScreen(price: 48000000),
        const ResultsScreen(Search(query: 'zzz')),
        const NewsScreen(),
        ArticleScreen(state.data!.news.first.id),
        const MarketScreen(),
      ]) {
        navigator.push(MaterialPageRoute<void>(builder: (_) => screen));
        await tester.pumpAndSettle();
        expect(find.byType(HnPage), findsWidgets);
        await scrollDown(tester);
        navigator.pop();
        await tester.pumpAndSettle();
      }
    });
  }

  testWidgets('a viewing request is checked and sent', (tester) async {
    await open(tester);
    final p = state.data!.properties.first;
    tester
        .state<NavigatorState>(find.byType(Navigator).first)
        .push(MaterialPageRoute<void>(builder: (_) => PropertyScreen(p.id)));
    await tester.pumpAndSettle();
    final page = find.byType(PropertyScreen);
    final send = find.descendant(of: page, matching: find.text('Plan a viewing'));
    await tester.scrollUntilVisible(
      send,
      300,
      scrollable: find.descendant(of: page, matching: find.byType(Scrollable)).first,
    );
    Finder field(int i) => find.descendant(of: page, matching: find.byType(TextFormField)).at(i);
    await tester.ensureVisible(send);
    await tester.pumpAndSettle();
    await tester.tap(send);
    await tester.pumpAndSettle();
    expect(site.requests, isEmpty);
    expect(find.text('Please enter your name.'), findsOneWidget);

    await tester.enterText(field(0), 'Test Person');
    await tester.enterText(field(1), 'test@example.com');
    site.online = false;
    await tester.ensureVisible(send);
    await tester.pumpAndSettle();
    await tester.tap(send);
    await tester.pumpAndSettle();
    expect(find.textContaining('was not sent'), findsOneWidget);

    site.online = true;
    await tester.ensureVisible(send);
    await tester.pumpAndSettle();
    await tester.tap(send);
    await tester.pumpAndSettle();
    expect(find.textContaining('has been sent'), findsOneWidget);
    expect(site.requests.single, containsPair('propertyId', p.id));
    expect(site.requests.single, containsPair('email', 'test@example.com'));
  });

  testWidgets('saved homes and content stay when the phone is offline', (tester) async {
    await open(tester);
    final p = state.data!.properties.first;
    state.toggleSaved(p.id);
    await tester.pumpAndSettle();

    site.online = false;
    await open(tester);
    expect(state.saved, {p.id});
    expect(state.data!.properties, isNotEmpty);
    expect(find.textContaining('No connection'), findsWidgets);
  });

  testWidgets('says so when there is nothing to show', (tester) async {
    site.online = false;
    await open(tester);
    expect(find.text('You are offline'), findsWidgets);
    site.online = true;
    await tester.tap(find.text('Try again').hitTestable());
    await tester.pumpAndSettle();
    expect(find.byType(SearchPanel), findsOneWidget);
  });

  testWidgets('colours, title and texts from Admin are used', (tester) async {
    await open(tester);
    final json = jsonDecode(File('test/content/en.json').readAsStringSync()) as Map<String, dynamic>;
    (json['look'] as Map<String, dynamic>).addAll({
      'panel': '#0f6e84',
      'title': 'Welcome home',
      'texts': {'Advisors': 'Our people'},
    });
    state = AppState(client: MockClient((_) async => http.Response.bytes(utf8.encode(jsonEncode(json)), 200)));
    await tester.pumpWidget(HomeNetApp(state));
    await state.start('en');
    await tester.pumpAndSettle();
    expect(find.text('Welcome home'), findsOneWidget);
    expect(find.text('Our people'), findsWidgets);
    expect(HnColors.of(tester.element(find.byType(SearchPanel))).panel, const Color(0xff0f6e84));
  });
}
