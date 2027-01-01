import 'dart:async';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';

import 'glass.dart';
import 'map.dart';
import 'screens/account.dart';
import 'screens/chats.dart';
import 'screens/gate.dart';
import 'screens/map.dart';
import 'screens/home.dart';
import 'screens/listing_form.dart';
import 'screens/saved.dart';
import 'screens/welcome.dart';
import 'state.dart';
import 'theme.dart';
import 'widgets.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Future.wait([initializeDateFormatting(), loadStickers()]);
  LicenseRegistry.addLicense(_fontLicences);
  final state = AppState();
  runApp(HomeNetApp(state));
  unawaited(CityMap.load());
  await state.start(WidgetsBinding.instance.platformDispatcher.locale.languageCode);
}

Stream<LicenseEntry> _fontLicences() async* {
  for (final (font, file) in [('Plus Jakarta Sans', 'jakarta'), ('Inter', 'inter'), ('IBM Plex Sans Arabic', 'plex')]) {
    yield LicenseEntryWithLineBreaks([font], await rootBundle.loadString('assets/licenses/$file.txt'));
  }
}

class HomeNetApp extends StatelessWidget {
  const HomeNetApp(this.state, {super.key});

  final AppState state;

  @override
  Widget build(BuildContext context) => App(
    state: state,
    child: Builder(
      builder: (context) {
        final state = App.of(context), look = state.look;
        return MaterialApp(
          title: 'HomeNet',
          debugShowCheckedModeBanner: false,
          theme: homeNetTheme(HnColors.parse(look?.panel, look?.action, square: look?.square ?? false)),
          locale: Locale(state.lang),
          supportedLocales: const [Locale('en'), Locale('ar')],
          localizationsDelegates: GlobalMaterialLocalizations.delegates,
          home: const _Front(),
          // The gate goes over every page.
          builder: (_, child) => Stack(
            children: [
              ExcludeSemantics(excluding: state.gate != null, child: child!),
              if (state.gate case final gate?) GateScreen(gate),
            ],
          ),
        );
      },
    ),
  );
}

/// The pages on what the app does, the first time; after that the app itself.
class _Front extends StatelessWidget {
  const _Front();

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    return AnimatedSwitcher(
      duration: Duration(milliseconds: still(context) ? 0 : 420),
      child: switch (state.welcomed) {
        null => ColoredBox(
          color: Hn.paper,
          child: Center(child: LogoPicture(state.lang)),
        ),
        false => WelcomeScreen(onDone: state.welcome),
        true => const Shell(),
      },
    );
  }
}

/// The tabs, and the glass bar at the bottom to go between them.
class Shell extends StatefulWidget {
  const Shell({super.key});

  @override
  State<Shell> createState() => _ShellState();
}

class _ShellState extends State<Shell> with WidgetsBindingObserver {
  static const _screens = [HomeScreen(), SavedScreen(), ChatsScreen(), AccountScreen(), MapScreen(tab: true)];
  static const _tabs = [
    ('home', 'Home'),
    ('heart', 'Saved'),
    ('chat', 'Messages'),
    ('person', 'Account'),
    ('pin', 'Map'),
  ];

  Timer? _news;

  /// The map is only made when it is opened.
  bool _mapped = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _news = Timer.periodic(const Duration(seconds: 40), (_) => _look());
  }

  @override
  void dispose() {
    _news?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState now) {
    if (now == AppLifecycleState.resumed) _look();
  }

  /// New messages, while the app is open.
  void _look() {
    if (WidgetsBinding.instance.lifecycleState case null || AppLifecycleState.resumed) {
      final state = App.read(context);
      if (state.signedIn) state.refreshMember();
      state.refreshOld();
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    _mapped |= state.tab == 4;
    // Messages and the map can be switched off in Admin.
    final shown = [0, if (state.has('map')) 4, 1, if (state.has('chat')) 2, 3];
    return PopScope(
      // Back goes to the home tab first.
      canPop: state.tab == 0,
      onPopInvokedWithResult: (popped, _) {
        if (!popped) state.openTab(0);
      },
      child: Scaffold(
        body: IndexedStack(
          index: state.tab,
          children: [
            for (final (i, screen) in _screens.indexed)
              TickerMode(enabled: i == state.tab, child: i < 4 || _mapped ? screen : const SizedBox()),
          ],
        ),
        // Pages go on behind the glass.
        extendBody: true,
        bottomNavigationBar: GlassTabBar(
          chosen: max(0, shown.indexOf(state.tab)),
          onChoose: (i) => state.openTab(shown[i]),
          tabs: [
            for (final (icon, label) in shown.map((i) => _tabs[i]))
              (icon: icon, label: state.t(label), count: icon == 'chat' ? (state.member?.unread ?? 0) : 0),
          ],
          addLabel: state.t('Place your home'),
          onAdd: state.has('place') ? () => go<void>(context, const ListingForm()) : null,
        ),
      ),
    );
  }
}
