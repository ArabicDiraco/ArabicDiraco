import 'dart:convert';
import 'dart:io';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:homenet/main.dart';
import 'package:homenet/map.dart';
import 'package:homenet/model3d.dart';
import 'package:homenet/permit.dart';
import 'package:homenet/request_form.dart';
import 'package:homenet/screens/account.dart';
import 'package:homenet/screens/agents.dart';
import 'package:homenet/screens/chats.dart';
import 'package:homenet/screens/help.dart';
import 'package:homenet/screens/house.dart';
import 'package:homenet/screens/legal.dart';
import 'package:homenet/screens/listing_form.dart';
import 'package:homenet/screens/login.dart';
import 'package:homenet/screens/map.dart';
import 'package:homenet/screens/market.dart';
import 'package:homenet/screens/mortgage.dart';
import 'package:homenet/screens/news.dart';
import 'package:homenet/screens/profile.dart';
import 'package:homenet/screens/property.dart';
import 'package:homenet/screens/results.dart';
import 'package:homenet/screens/searches.dart';
import 'package:homenet/screens/seller.dart';
import 'package:homenet/screens/style.dart';
import 'package:homenet/screens/welcome.dart';
import 'package:homenet/search.dart';
import 'package:homenet/state.dart';
import 'package:homenet/theme.dart';
import 'package:homenet/widgets.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Stands in for the site; `online` switches it off, `member` signs in. The answers in test/content come from the site.
class Site {
  bool online = true, member = false;

  /// Who is signed in: the owner Sara, or the advisor Lina.
  String who = 'member';

  /// Changes to what Admin set for the app, and the answer of a closed gate.
  Map<String, dynamic> app = {};
  (int, Map<String, dynamic>)? gate;
  final requests = <Map<String, dynamic>>[];

  late final client = MockClient((request) async {
    if (!online) throw const SocketException('offline');
    http.Response file(String name) => http.Response.bytes(File('test/content/$name.json').readAsBytesSync(), 200);
    final path = request.url.path;
    if (request.method == 'POST') {
      final json = request.headers['content-type']!.startsWith('application/json');
      final body = json ? jsonDecode(request.body) : null;
      requests.add({
        'path': path,
        'raw': json ? '' : utf8.decode(request.bodyBytes, allowMalformed: true),
        if (body is Map<String, dynamic>) ...body,
      });
      if (path == '/authentic/start') return http.Response('{"error":"authentic_not_configured"}', 503);
      return http.Response('{"id":"1"}', 201);
    }
    if (request.method == 'DELETE') {
      requests.add({'path': path, 'raw': 'DELETE'});
      return http.Response('{"ok":true}', 200);
    }
    if (path.contains('/app/me')) {
      if (!member) return http.Response('{"error":"Please sign in."}', 401);
      return file(path.contains('/chats/') ? 'chat' : who);
    }
    final lang = request.url.queryParameters['lang'];
    if (gate case (final status, final body)) return http.Response.bytes(utf8.encode(jsonEncode(body)), status);
    if (app.isEmpty) return file(lang!);
    final content = jsonDecode(utf8.decode(file(lang!).bodyBytes)) as Map<String, dynamic>;
    return http.Response.bytes(utf8.encode(jsonEncode({...content, 'app': app})), 200);
  });
}

void main() {
  late Site site;
  late AppState state;

  setUpAll(() => Future.wait([initializeDateFormatting(), loadStickers(), CityMap.load()]));
  setUp(() {
    SharedPreferences.setMockInitialValues({'welcomed': true});
    FlutterSecureStorage.setMockInitialValues({});
    site = Site();
  });

  /// A small phone with larger letters.
  Future<void> open(WidgetTester tester, {String lang = 'en', bool signedIn = false, bool moving = false}) async {
    if (signedIn) {
      site.member = true;
      FlutterSecureStorage.setMockInitialValues({'diraco_authentic_session': 'x'});
    }
    // Stickers never stop moving, so most tests ask for no motion, as the setting of the phone does.
    tester.platformDispatcher.accessibilityFeaturesTestValue = FakeAccessibilityFeatures(disableAnimations: !moving);
    tester.view.physicalSize = const Size(360 * 2, 640 * 2);
    tester.view.devicePixelRatio = 2;
    tester.platformDispatcher.textScaleFactorTestValue = 1.3;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearAllTestValues);
    state = AppState(client: site.client);
    await tester.pumpWidget(HomeNetApp(state));
    await state.start(lang);
    moving ? await tester.pump(const Duration(seconds: 1)) : await tester.pumpAndSettle();
  }

  Future<void> show(WidgetTester tester, Widget screen) async {
    tester.state<NavigatorState>(find.byType(Navigator).first).push(MaterialPageRoute<void>(builder: (_) => screen));
    await tester.pumpAndSettle();
  }

  Future<void> tap(WidgetTester tester, String text) async {
    await tester.ensureVisible(find.text(state.t(text)).last);
    await tester.pumpAndSettle();
    await tester.tap(find.text(state.t(text)).hitTestable().last);
    await tester.pumpAndSettle();
  }

  Future<void> scrollDown(WidgetTester tester) async {
    final list = find.byWidgetPredicate((w) => w is ListView && w.scrollDirection == Axis.vertical).hitTestable();
    for (var i = 0; i < 9 && list.evaluate().isNotEmpty; i++) {
      await tester.drag(list.last, const Offset(0, -500));
      await tester.pumpAndSettle();
    }
  }

  /// Scrolls down until it is on the screen.
  Future<Finder> reach(WidgetTester tester, Finder what) async {
    final list = find.byWidgetPredicate((w) => w is ListView && w.scrollDirection == Axis.vertical).hitTestable();
    for (var i = 0; i < 30 && what.hitTestable().evaluate().isEmpty; i++) {
      await tester.drag(list.last, const Offset(0, -250));
      await tester.pumpAndSettle();
    }
    return what.hitTestable();
  }

  for (final lang in ['en', 'ar']) {
    for (final signedIn in [false, true]) {
      testWidgets('every screen fits on a small phone in $lang, ${signedIn ? 'signed in' : 'as a guest'}', (
        tester,
      ) async {
        await open(tester, lang: lang, signedIn: signedIn);
        expect(state.lang, lang);
        expect(state.signedIn, signedIn);
        for (final tab in ['heart', 'chat', 'person', 'home']) {
          await tester.tap(find.byKey(ValueKey('tab-$tab')));
          await tester.pumpAndSettle();
          await scrollDown(tester);
        }
        final homes = state.data!.properties;
        for (final screen in <Widget>[
          if (signedIn) ...[
            ChatScreen(state.member!.chats.first.id),
            for (final p in state.member!.listings) ...[ListingForm(listing: p), PropertyScreen(p.id)],
            const ListingsScreen(),
            const ViewingsScreen(),
            const SearchesScreen(),
            const ProfileScreen(),
            const StyleScreen(),
            const BlockedScreen(),
          ] else ...[
            for (final p in homes) PropertyScreen(p.id),
            const PropertyScreen('gone'),
            const MortgageScreen(price: 48000000),
            const ResultsScreen(Search(query: 'zzz')),
            const ResultsScreen(Search(query: '3 bedrooms sea view under 5M')),
            const MapScreen(),
            MapScreen(chosen: homes.first),
            HouseScreen(homes.first),
            HouseScreen(homes.firstWhere((p) => p.category == 'office')),
            const NewsScreen(),
            ArticleScreen(state.data!.news.first.id),
            const MarketScreen(),
            const AgentsScreen(),
            AgentScreen(state.data!.agents.first.id),
            const HelpScreen(),
            const ContactScreen(),
            const LegalScreen('privacy'),
            const LegalScreen('terms'),
          ],
          SellerScreen(state.data!.sellers.first.id),
          const ListingForm(),
          const LoginScreen(),
        ]) {
          await show(tester, screen);
          await scrollDown(tester);
          tester.state<NavigatorState>(find.byType(Navigator).first).pop();
          await tester.pumpAndSettle();
        }
      });
    }
  }

  testWidgets('every part of the pages also shows while it moves', (tester) async {
    await open(tester, moving: true);
    for (var i = 0; i < 5; i++) {
      await tester.pump(const Duration(milliseconds: 400));
    }
    // The keyboard stays away until the visitor taps the search field.
    expect(tester.testTextInput.isVisible, isFalse);
    expect(find.byType(SearchPanel), findsOneWidget);
    await tester.drag(find.byType(ListView).first, const Offset(0, -900));
    await tester.pump(const Duration(milliseconds: 700));
    await tester.tap(find.byType(HeartButton).hitTestable().first);
    expect(state.saved, hasLength(1));
    await tester.pump(const Duration(milliseconds: 200));
    await tester.pump(const Duration(milliseconds: 700));
  });

  for (final lang in ['en', 'ar']) {
    testWidgets('the drop on the glass bar can be dragged to another tab in $lang', (tester) async {
      await open(tester, lang: lang);
      final from = tester.getCenter(find.byKey(const ValueKey('tab-home')));
      final to = tester.getCenter(find.byKey(const ValueKey('tab-chat')));
      await tester.dragFrom(from, to - from);
      await tester.pumpAndSettle();
      expect(state.tab, 2);
    });
  }

  testWidgets('a home is placed in six steps', (tester) async {
    await open(tester, signedIn: true);
    await tester.tap(find.bySemanticsLabel('Place your home'));
    await tester.pumpAndSettle();
    await tap(tester, 'For rent');
    await tap(tester, 'Next');
    await tap(tester, 'Next');
    expect(find.text('Please fill in the neighborhood.'), findsOneWidget);
    await tester.enterText(find.byType(TextField).first, 'Dubai Marina');
    for (var i = 0; i < 3; i++) {
      await tap(tester, 'Next');
    }
    await tap(tester, 'Next');
    expect(find.textContaining('valid price'), findsOneWidget);
    await tester.enterText(find.byType(TextField).at(0), 'Flat by the water');
    await tester.enterText(find.byType(TextField).at(1), '١٢٠,000');
    await tap(tester, 'Next');
    // Only real advisors can be chosen.
    expect(find.text('Lina Kareem'), findsOneWidget);
    expect(find.text('Layla Al-Mansoor'), findsNothing);
    expect(site.requests, isEmpty);
    await tester.enterText(find.byType(TextField).at(0), '71234');
    await tap(tester, 'Send for approval');
    expect(find.text('Sent. We check your home now.'), findsOneWidget);
    final sent = site.requests.single;
    expect(sent['path'], '/api/homenet/app/submit');
    for (final part in ['Dubai Marina', 'Flat by the water', '120000', 'rent', '71234']) {
      expect(sent['raw'], contains('\r\n\r\n$part\r\n'));
    }
  });

  testWidgets('an owner sees how the homes are doing and changes one that was sent back', (tester) async {
    await open(tester, signedIn: true);
    await show(tester, const ListingsScreen());
    for (final text in ['Not approved', 'Waiting for approval', 'The permit number is still missing', 'Online']) {
      expect(await reach(tester, find.textContaining(text)), findsOneWidget);
    }
    await tester.drag(find.byType(ListView).hitTestable().last, const Offset(0, 2000));
    await tester.pumpAndSettle();
    await tap(tester, 'Office with a view');
    expect(find.textContaining('show another building'), findsOneWidget);
    await tester.enterText(find.widgetWithText(TextField, 'Office with a view'), 'Office on Bay Square');
    await tap(tester, 'Save changes');
    expect(find.text('Your changes are saved'), findsOneWidget);
    final sent = site.requests.single;
    final home = state.member!.listings.firstWhere((p) => p.state == 'refused');
    expect(sent['path'], '/api/homenet/app/me/listings/${home.id}');
    for (final part in ['Office on Bay Square', home.permitNo, home.permitUrl, home.images.first]) {
      expect(sent['raw'], contains('\r\n\r\n$part\r\n'));
    }
  });

  testWidgets('an advisor adds the permit of a home and writes to its owner', (tester) async {
    site.who = 'advisor';
    await open(tester, signedIn: true);
    final home = state.member!.advised.single;
    await show(tester, const ListingsScreen());
    await tester.tap(await reach(tester, find.text(home.title)));
    await tester.pumpAndSettle();
    expect(await reach(tester, find.byType(StateNote)), findsOneWidget);
    await tester.tap(find.bySemanticsLabel('Chat'));
    await tester.pumpAndSettle();
    expect(find.text('Message to Sara Haddad'), findsOneWidget);
    await tester.tapAt(const Offset(180, 20));
    await tester.pumpAndSettle();
    await tap(tester, 'Add the permit number');
    await tester.enterText(find.byType(TextField).first, '7199887766');
    await tap(tester, 'Save');
    expect(find.text('Saved. HomeNet checks the home now.'), findsOneWidget);
    final sent = site.requests.single;
    expect(sent['path'], '/api/homenet/app/me/listings/${home.id}/permit');
    expect(sent['raw'], contains('\r\n\r\n7199887766\r\n'));
  });

  testWidgets('a visitor finds the permit on the page of a home', (tester) async {
    await open(tester);
    final home = state.data!.properties.firstWhere((p) => p.title == 'Sea view villa');
    await show(tester, PropertyScreen(home.id));
    expect(find.byType(StateNote), findsNothing);
    expect(await reach(tester, find.bySemanticsLabel('QR code of the permit')), findsOneWidget);
    expect(find.text('7123456789'), findsOneWidget);
  });

  testWidgets('a member reads a chat and answers', (tester) async {
    await open(tester, signedIn: true);
    await tester.tap(find.byKey(const ValueKey('tab-chat')));
    await tester.pumpAndSettle();
    await tap(tester, 'Omar');
    expect(find.textContaining('Thursday after 4'), findsWidgets);
    await tester.enterText(find.byType(TextField).last, 'See you then');
    await tester.tap(find.bySemanticsLabel('Send'));
    await tester.pumpAndSettle();
    expect(site.requests.single, containsPair('body', 'See you then'));
    // Closes the page, which stops asking for new messages.
    tester.state<NavigatorState>(find.byType(Navigator).first).pop();
    await tester.pumpAndSettle();
  });

  testWidgets('a member can report a chat, a person and a home', (tester) async {
    await open(tester, signedIn: true);
    Future<void> send(Map<String, String> about) async {
      await tap(tester, 'Send report');
      expect(find.text('Choose what is wrong.'), findsOneWidget);
      await tap(tester, 'Fraud or a fake listing');
      await tester.enterText(find.byType(TextField).last, 'Not real');
      await tap(tester, 'Send report');
      expect(find.textContaining('within 24 hours'), findsOneWidget);
      expect(site.requests.removeLast(), {
        'path': '/api/homenet/app/report',
        'raw': '',
        ...about,
        'reason': 'Fraud or a fake listing',
        'note': 'Not real',
      });
      await tap(tester, 'Close');
      tester.state<NavigatorState>(find.byType(Navigator).first).pop();
      await tester.pumpAndSettle();
    }

    final chat = state.member!.chats.first.id;
    await show(tester, ChatScreen(chat));
    await tester.tap(find.bySemanticsLabel('More'));
    await tester.pumpAndSettle();
    await tap(tester, 'Report this chat');
    await send({'about': 'chat', 'id': chat});

    // Not to report by oneself, but by a guest.
    final seller = state.member!.id;
    await show(tester, SellerScreen(seller));
    await scrollDown(tester);
    expect(find.text('Report this person'), findsNothing);
    site.member = false;
    await state.refreshMember();
    await tester.pumpAndSettle();
    await scrollDown(tester);
    await tap(tester, 'Report this person');
    await send({'about': 'member', 'id': seller});

    final home = state.data!.properties.first.id;
    await show(tester, PropertyScreen(home));
    await tester.tap(await reach(tester, find.text('Report this home')));
    await tester.pumpAndSettle();
    await send({'about': 'home', 'id': home});
  });

  testWidgets('a member can delete the account in the app', (tester) async {
    await open(tester, signedIn: true);
    await show(tester, const ProfileScreen());
    await scrollDown(tester);
    await tap(tester, 'Delete account');
    expect(find.textContaining('cannot be undone'), findsOneWidget);
    expect(site.requests, isEmpty);
    site.member = false;
    await tester.tap(find.text('Delete account').last);
    await tester.pumpAndSettle();
    expect(site.requests.single, {'path': '/api/homenet/app/me', 'raw': 'DELETE'});
    expect(state.signedIn, isFalse);
    expect(await const FlutterSecureStorage().read(key: 'diraco_authentic_session'), isNull);
    expect(find.byType(ProfileScreen), findsNothing);
  });

  testWidgets('says so when signing in is not switched on', (tester) async {
    await open(tester);
    await show(tester, const LoginScreen());
    await tap(tester, 'Sign in with AUTHENTIC');
    expect(find.textContaining('not switched on yet'), findsOneWidget);
  });

  testWidgets('a session that ended makes the member a guest', (tester) async {
    await open(tester, signedIn: true);
    site.member = false;
    await state.refreshMember();
    await tester.pumpAndSettle();
    expect(state.signedIn, isFalse);
    expect(await const FlutterSecureStorage().read(key: 'diraco_authentic_session'), isNull);
  });

  testWidgets('a viewing request is checked and sent', (tester) async {
    await open(tester);
    final p = state.data!.properties.firstWhere((p) => p.example);
    await show(tester, PropertyScreen(p.id));
    await tap(tester, 'Plan a viewing');
    final form = find.byType(RequestForm);
    final send = find.descendant(of: form, matching: find.text('Plan a viewing'));
    Finder field(int i) => find.descendant(of: form, matching: find.byType(TextFormField)).at(i);
    Future<void> press() async {
      await tester.ensureVisible(send);
      await tester.pumpAndSettle();
      await tester.tap(send);
      await tester.pumpAndSettle();
    }

    await press();
    expect(site.requests, isEmpty);
    expect(find.text('Please enter your name.'), findsOneWidget);

    await tester.enterText(field(0), 'Test Person');
    await tester.enterText(field(1), 'test@example.com');
    site.online = false;
    await press();
    expect(find.textContaining('was not sent'), findsOneWidget);

    site.online = true;
    await press();
    expect(find.textContaining('Your request is sent'), findsOneWidget);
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
      'texts': {'All properties': 'Our homes'},
    });
    state = AppState(client: MockClient((_) async => http.Response.bytes(utf8.encode(jsonEncode(json)), 200)));
    await tester.pumpWidget(HomeNetApp(state));
    await state.start('en');
    await tester.pumpAndSettle();
    expect(find.text('Welcome home'), findsOneWidget);
    expect(HnColors.of(tester.element(find.byType(SearchPanel))).panel, const Color(0xff0f6e84));
    await tester.scrollUntilVisible(find.text('Our homes'), 300, scrollable: find.byType(Scrollable).first);
  });

  for (final lang in ['en', 'ar']) {
    testWidgets('the first visit starts with what the app does, once, in $lang', (tester) async {
      SharedPreferences.setMockInitialValues({});
      await open(tester, lang: lang);
      expect(find.byType(WelcomeScreen), findsOneWidget);
      for (final button in ['Let’s start', 'Next', 'Next', 'Open HomeNet']) {
        await tester.tap(find.text(state.t(button)));
        await tester.pumpAndSettle();
      }
      expect(find.byType(WelcomeScreen), findsNothing);
      expect(find.byType(SearchPanel), findsOneWidget);
      await open(tester, lang: lang);
      expect(find.byType(WelcomeScreen), findsNothing);
    });
  }

  testWidgets('Admin closes the app, asks for a newer version and opens it again', (tester) async {
    await open(tester);
    site.gate = (503, {'code': 'APP_CLOSED', 'error': 'Back at noon'});
    await state.refresh();
    await tester.pump(const Duration(seconds: 1));
    expect(find.text('Back at noon'), findsOneWidget);
    expect(find.text('Update'), findsNothing);
    site.gate = (426, {'code': 'APP_UPDATE', 'error': 'New version', 'url': 'https://homenet.ae/app'});
    await tap(tester, 'Try again');
    await tester.pump(const Duration(seconds: 1));
    expect(find.text('Update'), findsOneWidget);
    site.gate = null;
    await tap(tester, 'Try again');
    await tester.pump(const Duration(seconds: 1));
    expect(state.gate, isNull);
    expect(find.text('Update'), findsNothing);
    // A fault of the server is not a closed app.
    site.gate = (503, {'error': 'busy'});
    await state.refresh();
    expect(state.gate, isNull);
  });

  testWidgets('parts that Admin switched off are gone', (tester) async {
    site.app = {
      'notice': 'Eid Mubarak from HomeNet',
      'parts': {'map': false, 'house': false, 'place': false, 'chat': false, 'mortgage': false, 'welcome': true},
      'welcome': <Object>[],
    };
    await open(tester);
    expect(find.text('Eid Mubarak from HomeNet'), findsOneWidget);
    expect(find.byKey(const ValueKey('tab-chat')), findsNothing);
    expect(find.byKey(const ValueKey('tab-person')), findsOneWidget);
    expect(find.bySemanticsLabel('Place your home'), findsNothing);
    expect(find.byType(MapThumb), findsNothing);
    await tester.tap(find.byKey(const ValueKey('tab-person')));
    await tester.pump(const Duration(seconds: 1));
    expect(state.tab, 3);
    expect(find.text('Mortgage calculator'), findsNothing);
  });

  testWidgets('words in the search bar open what fits', (tester) async {
    await open(tester);
    await tester.enterText(find.byType(TextField).first, 'villa with sea view under 5M');
    await tester.testTextInput.receiveAction(TextInputAction.search);
    await tester.pumpAndSettle();
    expect(find.byType(ResultsScreen), findsOneWidget);
    expect(find.textContaining('Up to AED 5,000,000'), findsOneWidget);
    expect(state.homes.where(const Search(query: 'villa with sea view under 5M').matches).length, 1);
  });

  testWidgets('swiping the cards on the map tab goes to another home, and a tab goes back to its top', (tester) async {
    await open(tester);
    await tester.tap(find.byKey(const ValueKey('tab-pin')));
    await tester.pumpAndSettle();
    expect(state.tab, 4);
    expect(find.byType(MapFacts), findsNothing);
    await tester.drag(find.byType(PageView).hitTestable().last, const Offset(-300, 0));
    await tester.pumpAndSettle();
    expect(find.byType(MapFacts), findsOneWidget);
    await tester.tap(find.text('Buy').hitTestable());
    await tester.pumpAndSettle();
    expect(find.byType(MapFacts), findsNothing);

    await tester.tap(find.byKey(const ValueKey('tab-home')));
    await tester.pumpAndSettle();
    final list = tester.widget<ListView>(find.byType(ListView).hitTestable().first).controller!;
    list.jumpTo(700);
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('tab-home')));
    await tester.pumpAndSettle();
    expect(list.offset, 0);
  });

  testWidgets('a photo on the map shows the home and opens it', (tester) async {
    await open(tester);
    await show(tester, const MapScreen());
    final p = state.homes.first;
    await tester.tap(find.byKey(ValueKey('pin-${p.id}')));
    await tester.pumpAndSettle();
    expect(find.byType(MapFacts), findsOneWidget);
    await tester.tap(find.text(p.title));
    await tester.pumpAndSettle();
    expect(find.byType(PropertyScreen), findsOneWidget);
  });

  testWidgets('the 3D home turns and goes to another floor', (tester) async {
    await open(tester);
    await show(tester, HouseScreen(state.homes.first));
    await tester.drag(find.byType(HouseView), const Offset(120, 60));
    await tester.pumpAndSettle();
    await tap(tester, 'Floor 2');
    expect(find.byKey(const ValueKey(1)), findsOneWidget);
  });
}
