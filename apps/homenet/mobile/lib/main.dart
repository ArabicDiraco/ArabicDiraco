import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';

import 'screens/account.dart';
import 'screens/agents.dart';
import 'screens/home.dart';
import 'screens/market.dart';
import 'screens/saved.dart';
import 'state.dart';
import 'theme.dart';
import 'widgets.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await initializeDateFormatting();
  LicenseRegistry.addLicense(_fontLicences);
  final state = AppState();
  runApp(HomeNetApp(state));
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
        final state = App.of(context);
        return MaterialApp(
          title: 'HomeNet',
          debugShowCheckedModeBanner: false,
          theme: homeNetTheme(HnColors.parse(state.data?.panel, state.data?.action)),
          locale: Locale(state.lang),
          supportedLocales: const [Locale('en'), Locale('ar')],
          localizationsDelegates: GlobalMaterialLocalizations.delegates,
          home: const Shell(),
        );
      },
    ),
  );
}

/// The five tabs at the bottom.
class Shell extends StatefulWidget {
  const Shell({super.key});

  @override
  State<Shell> createState() => _ShellState();
}

class _ShellState extends State<Shell> {
  int _tab = 0;

  static const _tabs = [
    ('home', 'Home', HomeScreen()),
    ('person', 'Advisors', AgentsScreen()),
    ('chart', 'Market', MarketScreen()),
    ('heart', 'Saved', SavedScreen()),
    ('menu', 'More', AccountScreen()),
  ];

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    return PopScope(
      // Back goes to the home tab first.
      canPop: _tab == 0,
      onPopInvokedWithResult: (popped, _) {
        if (!popped) setState(() => _tab = 0);
      },
      child: Scaffold(
        body: IndexedStack(index: _tab, children: [for (final (_, _, screen) in _tabs) screen]),
        bottomNavigationBar: DecoratedBox(
          decoration: const BoxDecoration(
            border: Border(top: BorderSide(color: Hn.line)),
          ),
          child: NavigationBar(
            selectedIndex: _tab,
            onDestinationSelected: (i) => setState(() => _tab = i),
            destinations: [
              for (final (icon, label, _) in _tabs)
                NavigationDestination(
                  icon: HnIcon(icon, size: 23, color: Hn.muted),
                  selectedIcon: HnIcon(icon, size: 23),
                  label: state.t(label),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
