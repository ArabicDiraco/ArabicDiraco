import 'package:material_ui/material_ui.dart';

import '../page.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';

/// The privacy policy or the terms, the same text as on the site.
class LegalScreen extends StatelessWidget {
  const LegalScreen(this.page, {super.key});

  /// `privacy` or `terms`.
  final String page;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final name = state.t(page == 'privacy' ? 'Privacy policy' : 'Terms of use');
    return HnPage(
      title: name,
      builder: (data) {
        final legal = data.legal[page];
        return [
          const SizedBox(height: 6),
          if (legal != null) ...[
            if (legal.updated.isNotEmpty)
              Text(
                state.t('Last changed: {date}', {'date': state.day(legal.updated)}),
                style: const TextStyle(color: Hn.muted),
              ),
            const SizedBox(height: 16),
            for (final p in legal.parts)
              Padding(
                padding: const EdgeInsets.only(bottom: 26),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  spacing: 8,
                  children: [
                    Semantics(header: true, child: Text(p.title, style: heading(17))),
                    Text(p.text, style: const TextStyle(height: 1.6, fontSize: 15)),
                  ],
                ),
              ),
          ],
          LinkText(state.t('Read this on homenet.ae'), () => open(context, state.page('/$page'))),
        ];
      },
    );
  }
}

/// "By signing in you agree": both texts, one tap away.
class LegalNote extends StatelessWidget {
  const LegalNote({super.key});

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    return Column(
      children: [
        Text(
          state.t('By signing in you agree to the terms of use. Abuse and fake listings are not allowed.'),
          textAlign: TextAlign.center,
          style: const TextStyle(color: Hn.muted, fontSize: 13, height: 1.45),
        ),
        Wrap(
          alignment: WrapAlignment.center,
          spacing: 20,
          children: [
            LinkText(state.t('Terms of use'), () => go<void>(context, const LegalScreen('terms'))),
            LinkText(state.t('Privacy policy'), () => go<void>(context, const LegalScreen('privacy'))),
          ],
        ),
      ],
    );
  }
}
