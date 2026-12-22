import 'package:material_ui/material_ui.dart';

import '../state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'mortgage.dart';
import 'news.dart';

/// Account, tools and language. Signing in, chat and placing a home happen on the website.
class AccountScreen extends StatelessWidget {
  const AccountScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    Widget row(String label, VoidCallback onTap, {bool web = false}) => ListTile(
      contentPadding: EdgeInsets.zero,
      shape: const Border(bottom: BorderSide(color: Hn.line)),
      title: Text(state.t(label)),
      trailing: Icon(web ? Icons.open_in_new : Icons.chevron_right, size: 20, color: Hn.muted),
      onTap: onTap,
    );
    return Scaffold(
      appBar: AppBar(title: Text(state.t('More')), centerTitle: false),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 20, 16, 40),
        children: [
          HnCard(
            child: Row(
              spacing: 14,
              children: [
                ClipOval(child: Image.asset('assets/user.png', width: 60, height: 60, excludeFromSemantics: true)),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    spacing: 6,
                    children: [
                      Text(state.t('Your account'), style: heading(17)),
                      Text(
                        state.t('Sign in, chat and place your home on the website.'),
                        style: const TextStyle(color: Hn.muted, fontSize: 13),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          FilledButton(onPressed: () => open(context, state.page('/login')), child: Text(state.t('Sign in'))),
          const SizedBox(height: 14),
          row('Your account', () => open(context, state.page('/account')), web: true),
          row('Place your home', () => open(context, state.page('/submit')), web: true),
          row('Mortgage calculator', () => go(context, const MortgageScreen())),
          row('News', () => go(context, const NewsScreen())),
          row('Contact', () => open(context, state.page('/contact')), web: true),
          Padding(
            padding: const EdgeInsets.only(top: 28, bottom: 10),
            child: Text(state.t('Language'), style: heading(17)),
          ),
          SegmentedButton<String>(
            segments: const [
              ButtonSegment(value: 'en', label: Text('English')),
              ButtonSegment(value: 'ar', label: Text('العربية')),
            ],
            selected: {state.lang},
            showSelectedIcon: false,
            style: SegmentedButton.styleFrom(selectedBackgroundColor: HnColors.of(context).soft),
            onSelectionChanged: (s) => state.setLang(s.first),
          ),
          const SizedBox(height: 36),
          Center(child: LogoPicture(state.lang)),
          TextButton(
            onPressed: () => showLicensePage(context: context, applicationName: 'HomeNet'),
            child: Text(state.t('Licences')),
          ),
        ],
      ),
    );
  }
}
