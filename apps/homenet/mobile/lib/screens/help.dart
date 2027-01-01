import 'package:material_ui/material_ui.dart';

import '../page.dart';
import '../request_form.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'agents.dart';
import 'news.dart';

/// Topics and answers of the help center.
class HelpScreen extends StatefulWidget {
  const HelpScreen({super.key});

  @override
  State<HelpScreen> createState() => _HelpScreenState();
}

class _HelpScreenState extends State<HelpScreen> {
  static const _stickers = {
    'buying': 'sale',
    'leasing': 'rent',
    'listing': 'listing',
    'permits': 'guard',
    'visa': 'door',
    'account': 'profile',
  };

  String _query = '', _topic = '', _open = '';

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    return HnPage(
      title: state.t('Help center'),
      sticker: 'help',
      builder: (data) {
        final wanted = normalizeSearch(_query);
        final found = data.answers.where(
          (a) => (_topic.isEmpty || a.topic == _topic) && normalizeSearch('${a.q} ${a.a}').contains(wanted),
        );
        return [
          const SizedBox(height: 12),
          TextField(
            onChanged: (v) => setState(() => _query = v),
            decoration: InputDecoration(
              hintText: state.t('Search your question'),
              prefixIcon: Center(
                widthFactor: 1,
                heightFactor: 1,
                child: HnIcon('search', color: HnColors.of(context).action),
              ),
            ),
          ),
          const SizedBox(height: 16),
          Full(
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              physics: const BouncingScrollPhysics(),
              padding: const EdgeInsets.symmetric(horizontal: 20),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                spacing: 10,
                children: [
                  for (final t in data.topics)
                    Press(
                      selected: _topic == t.key,
                      onTap: () => setState(() => _topic = _topic == t.key ? '' : t.key),
                      child: AnimatedContainer(
                        duration: const Duration(milliseconds: 180),
                        width: 132,
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(
                          color: _topic == t.key ? HnColors.of(context).soft : Hn.fill,
                          borderRadius: HnColors.of(context).round,
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          spacing: 8,
                          children: [
                            Sticker(_stickers[t.key] ?? 'help', size: 34),
                            Text(t.title, style: const TextStyle(fontWeight: FontWeight.w600, height: 1.25)),
                          ],
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
          SectionTitle(state.t('Frequently asked questions')),
          if (found.isEmpty)
            Text(state.t('No answer found. Ask us directly below.'), style: const TextStyle(color: Hn.muted)),
          for (final a in found)
            Padding(
              key: ValueKey(a.q),
              padding: const EdgeInsets.only(bottom: 10),
              child: Tile(
                onTap: () => setState(() => _open = _open == a.q ? '' : a.q),
                child: AnimatedSize(
                  duration: const Duration(milliseconds: 220),
                  curve: Curves.easeOutCubic,
                  alignment: Alignment.topCenter,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    spacing: 10,
                    children: [
                      Row(
                        spacing: 10,
                        children: [
                          Expanded(
                            child: Text(a.q, style: const TextStyle(fontWeight: FontWeight.w600, height: 1.35)),
                          ),
                          HnIcon(_open == a.q ? 'up' : 'down', size: 16, color: Hn.muted),
                        ],
                      ),
                      if (_open == a.q) Text(a.a, style: const TextStyle(height: 1.55)),
                    ],
                  ),
                ),
              ),
            ),
          const SizedBox(height: 14),
          if (state.has('news'))
            Line(
              sticker: 'news',
              title: state.t('Read our guides'),
              onTap: () => go<void>(context, const NewsScreen()),
            ),
          Line(
            sticker: 'call',
            title: state.t('Contact HomeNet'),
            onTap: () => go<void>(context, const ContactScreen()),
          ),
          if (state.has('advisors'))
            Line(
              sticker: 'advisor',
              title: state.t('Find a verified advisor'),
              onTap: () => go<void>(context, const AgentsScreen()),
            ),
        ];
      },
    );
  }
}

class ContactScreen extends StatelessWidget {
  const ContactScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    return HnPage(
      title: state.t('Contact'),
      sticker: 'call',
      builder: (_) => [
        const SizedBox(height: 8),
        Text(
          '${state.t('Ask us about a home, a viewing, or placing your own home.')} ${state.t('We answer by email or phone.')}',
          style: const TextStyle(color: Hn.muted, height: 1.5),
        ),
        const SizedBox(height: 20),
        RequestForm(
          button: state.t('Send'),
          done: state.t('Your message is sent. You get an answer by email or phone.'),
          noteLabel: state.t('Your message'),
          noteHint: state.t('How can we help?'),
          about: (note) => {'propertyTitle': 'Contact', 'message': note.isEmpty ? 'Question from the app' : note},
        ),
        const SizedBox(height: 12),
        TextButton(onPressed: () => open(context, 'mailto:desk@homenet.ae'), child: const Text('desk@homenet.ae')),
      ],
    );
  }
}
