import 'package:material_ui/material_ui.dart';

import '../page.dart';
import '../scene.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';

/// The member's own home page: colours, picture, title and the order of the parts.
class StyleScreen extends StatefulWidget {
  const StyleScreen({super.key});

  @override
  State<StyleScreen> createState() => _StyleScreenState();
}

class _StyleScreenState extends State<StyleScreen> {
  late final _me = App.read(context).member!;
  late final _choice = {
    for (final k in ['theme', 'banner', 'corners', 'tab']) k: '${_me.style[k] ?? ''}',
  };
  late bool _shortcuts = _me.style['shortcuts'] != false;
  late final List<String> _on = [..._me.look.sections];
  late final List<String> _order = [
    ..._on,
    for (final s in _me.options('allSections'))
      if (!_on.contains(s.key)) s.key,
  ];
  late final _title = TextEditingController(text: '${_me.style['title'] ?? ''}');
  bool _busy = false;

  @override
  void dispose() {
    _title.dispose();
    super.dispose();
  }

  Future<void> _save(AppState state, Object? style) async {
    setState(() => _busy = true);
    final problem = await state.change('POST', '/api/homenet/app/me/style', json: style);
    if (!mounted) return;
    setState(() => _busy = false);
    say(context, problem ?? state.t('Your home page is saved.'));
    if (problem == null) {
      Navigator.of(context).popUntil((r) => r.isFirst);
      state.openTab(0);
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final names = {for (final s in _me.options('allSections')) s.key: s.label};
    Widget pick(String name, String key, String label, Widget child) => Press(
      selected: _choice[name] == key,
      onTap: () => setState(() => _choice[name] = key),
      child: Column(
        spacing: 6,
        children: [
          AnimatedContainer(
            duration: const Duration(milliseconds: 160),
            padding: const EdgeInsets.all(4),
            decoration: BoxDecoration(
              color: _choice[name] == key ? Hn.navy : const Color(0x00003268),
              borderRadius: BorderRadius.circular(20),
            ),
            child: ClipRRect(borderRadius: BorderRadius.circular(16), child: child),
          ),
          Text(label, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w500)),
        ],
      ),
    );
    Widget row(List<Widget> items) => Full(
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        physics: const BouncingScrollPhysics(),
        padding: const EdgeInsets.symmetric(horizontal: 16),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, spacing: 8, children: items),
      ),
    );

    return HnPage(
      title: state.t('My home page'),
      sticker: 'paint',
      bottom: BottomBar(
        child: FilledButton(
          onPressed: _busy
              ? null
              : () => _save(state, {
                  ..._choice,
                  'title': _title.text,
                  'shortcuts': _shortcuts,
                  'sections': [
                    for (final s in _order)
                      if (_on.contains(s)) s,
                  ],
                }),
          child: Text(state.t('Save my home page')),
        ),
      ),
      builder: (_) => [
        SectionTitle(state.t('Colours')),
        row([
          for (final t in _me.themes)
            pick(
              'theme',
              t.key,
              t.key == 'sunset' ? 'Standard' : t.label,
              SizedBox(
                width: 74,
                height: 74,
                child: Column(
                  children: [
                    Expanded(
                      flex: 3,
                      child: ColoredBox(color: HnColors.parse(t.panel, t.action).panel, child: const SizedBox.expand()),
                    ),
                    Expanded(
                      flex: 2,
                      child: ColoredBox(
                        color: HnColors.parse(t.panel, t.action).action,
                        child: const SizedBox.expand(),
                      ),
                    ),
                  ],
                ),
              ),
            ),
        ]),
        SectionTitle(state.t('Banner')),
        row([
          for (final b in _me.banners)
            pick(
              'banner',
              b.key,
              b.label,
              SizedBox(
                width: 148,
                height: 98,
                child: switch (b.src) {
                  'dubai' => const DubaiScene(),
                  '' => const ColoredBox(color: Hn.fill),
                  _ => Photo(b.src),
                },
              ),
            ),
        ]),
        const SizedBox(height: 26),
        Labelled(
          state.t('Your own title (optional)'),
          TextField(
            controller: _title,
            maxLength: 60,
            decoration: InputDecoration(counterText: '', hintText: state.t('e.g. Our search for a home by the sea')),
          ),
        ),
        const SizedBox(height: 20),
        Labelled(
          state.t('Corners'),
          Choices<String>(
            value: _choice['corners']!,
            options: {'round': state.t('Round'), 'square': state.t('Straight')},
            onPick: (v) => setState(() => _choice['corners'] = v),
          ),
        ),
        const SizedBox(height: 20),
        Labelled(
          state.t('Start with'),
          Choices<String>(
            value: _choice['tab']!,
            options: {for (final o in _me.options('tabs')) o.key: o.label},
            onPick: (v) => setState(() => _choice['tab'] = v),
          ),
        ),
        SectionTitle(state.t('On your home page')),
        _Switch(state.t('Shortcuts under the search box'), _shortcuts, (v) => setState(() => _shortcuts = v)),
        for (final (i, s) in _order.indexed)
          Row(
            key: ValueKey(s),
            spacing: 8,
            children: [
              Expanded(
                child: _Switch(
                  names[s] ?? s,
                  _on.contains(s),
                  // Search results appear in this part, so it always stays.
                  s == 'listings' ? null : (v) => setState(() => v ? _on.add(s) : _on.remove(s)),
                ),
              ),
              RoundButton(
                'up',
                label: state.t('Move {name} up', {'name': names[s] ?? s}),
                ink: i == 0 ? Hn.line : Hn.ink,
                onTap: i == 0 ? null : () => setState(() => _order.insert(i - 1, _order.removeAt(i))),
              ),
              RoundButton(
                'down',
                label: state.t('Move {name} down', {'name': names[s] ?? s}),
                ink: i == _order.length - 1 ? Hn.line : Hn.ink,
                onTap: i == _order.length - 1 ? null : () => setState(() => _order.insert(i + 1, _order.removeAt(i))),
              ),
            ],
          ),
        const SizedBox(height: 14),
        TextButton(onPressed: _busy ? null : () => _save(state, null), child: Text(state.t('Back to standard'))),
      ],
    );
  }
}

class _Switch extends StatelessWidget {
  const _Switch(this.label, this.on, this.change);

  final String label;
  final bool on;
  final ValueChanged<bool>? change;

  @override
  Widget build(BuildContext context) => Semantics(
    toggled: on,
    child: Press(
      onTap: change == null ? null : () => change!(!on),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 10),
        child: Row(
          spacing: 12,
          children: [
            AnimatedContainer(
              duration: const Duration(milliseconds: 180),
              width: 48,
              height: 30,
              padding: const EdgeInsets.all(3),
              alignment: on ? AlignmentDirectional.centerEnd : AlignmentDirectional.centerStart,
              decoration: BoxDecoration(
                color: on ? (change == null ? const Color(0xffa9c39a) : Hn.green) : Hn.line,
                borderRadius: BorderRadius.circular(99),
              ),
              child: const DecoratedBox(
                decoration: BoxDecoration(color: Colors.white, shape: BoxShape.circle),
                child: SizedBox.square(dimension: 24),
              ),
            ),
            Expanded(
              child: Text(label, style: const TextStyle(fontWeight: FontWeight.w500)),
            ),
          ],
        ),
      ),
    ),
  );
}
