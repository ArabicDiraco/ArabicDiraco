import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../map.dart';
import '../model3d.dart';
import '../models.dart';
import '../state.dart';
import '../theme.dart';
import '../villa.dart';
import '../widgets.dart';
import 'map.dart';

/// Four pages on what the app does. They come once, before the first visit, and are also in the account.
class WelcomeScreen extends StatefulWidget {
  const WelcomeScreen({super.key, required this.onDone});

  final VoidCallback onDone;

  @override
  State<WelcomeScreen> createState() => _WelcomeScreenState();
}

class _WelcomeScreenState extends State<WelcomeScreen> {
  static const _texts = {
    'villa': (
      'Find your home',
      'Villas, apartments and offices in Dubai, to buy or to rent. Say what you want in your own words and see what fits.',
    ),
    'map': ('See where it is', 'The homes are on our own map of Dubai. Touch a photo to see the price and the rooms.'),
    'model': ('Walk around it in 3D', 'Turn the home with your finger and look at every floor, before you go there.'),
    'ways': (
      'Talk, visit, or place your own',
      'Send the owner or advisor a message, plan a viewing, and put your own home online.',
    ),
  };

  /// The pages as Admin wants them, with the app's own texts where nothing was filled in. The list stays the same
  /// while it is shown.
  late final _pages = _choose(App.read(context).data?.app);

  static List<WelcomePage> _choose(AppConfig? app) => [
    for (final p in app?.welcome ?? [for (final id in _texts.keys) (id: id, title: '', text: '', image: '')])
      if (_texts.containsKey(p.id) && (app?.explains(p.id) ?? true)) p,
  ];

  final _pager = PageController();
  int _page = 0;

  @override
  void dispose() {
    _pager.dispose();
    super.dispose();
  }

  void _next() {
    if (_page >= _pages.length - 1) return widget.onDone();
    still(context)
        ? _pager.jumpToPage(_page + 1)
        : _pager.nextPage(duration: const Duration(milliseconds: 480), curve: Curves.easeInOutCubic);
  }

  @override
  Widget build(BuildContext context) {
    final state = App.of(context), last = _page >= _pages.length - 1;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.dark.copyWith(statusBarColor: Colors.transparent),
      child: Scaffold(
        backgroundColor: Hn.paper,
        body: Stack(
          children: [
            Positioned.fill(
              child: PageView(
                controller: _pager,
                onPageChanged: (i) => setState(() => _page = i),
                children: [
                  for (final p in _pages)
                    _Page(
                      title: p.title.isEmpty ? state.t(_texts[p.id]!.$1) : p.title,
                      text: p.text.isEmpty ? state.t(_texts[p.id]!.$2) : p.text,
                      mark: p.id == 'villa',
                      picture: switch (p.id) {
                        _ when p.image.isNotEmpty => _Foot(child: Photo(p.image)),
                        'villa' => const _Villa(),
                        'map' => const _Homes(),
                        'model' => const _Model(),
                        _ => const _Ways(),
                      },
                    ),
                ],
              ),
            ),
            PositionedDirectional(
              top: MediaQuery.paddingOf(context).top + 12,
              start: 24,
              end: 12,
              child: Row(
                children: [
                  LogoPicture(state.lang),
                  const Spacer(),
                  if (!last)
                    TextButton(
                      onPressed: widget.onDone,
                      style: TextButton.styleFrom(foregroundColor: Hn.ink),
                      child: Text(state.t('Skip')),
                    ),
                ],
              ),
            ),
            PositionedDirectional(
              bottom: MediaQuery.paddingOf(context).bottom + 18,
              start: 20,
              end: 20,
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 460),
                  child: Column(
                    spacing: 14,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        spacing: 6,
                        children: [
                          for (var i = 0; i < _pages.length; i++)
                            AnimatedContainer(
                              duration: const Duration(milliseconds: 260),
                              width: i == _page ? 26 : 8,
                              height: 8,
                              decoration: BoxDecoration(
                                color: i == _page ? Colors.white : const Color(0x80ffffff),
                                borderRadius: BorderRadius.circular(99),
                              ),
                            ),
                        ],
                      ),
                      Press(
                        onTap: _next,
                        child: Container(
                          height: 62,
                          decoration: BoxDecoration(color: Hn.paper, borderRadius: BorderRadius.circular(99)),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            spacing: 12,
                            children: [
                              Text(
                                state.t(
                                  last
                                      ? 'Open HomeNet'
                                      : _page == 0
                                      ? 'Let’s start'
                                      : 'Next',
                                ),
                                style: heading(17),
                              ),
                              const HnIcon('arrow'),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Large words above, a picture that fills the rest.
class _Page extends StatelessWidget {
  const _Page({required this.title, required this.text, required this.picture, this.mark = false});

  final String title, text;
  final Widget picture;
  final bool mark;

  @override
  Widget build(BuildContext context) {
    final small = MediaQuery.sizeOf(context).height < 700;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: EdgeInsets.fromLTRB(24, MediaQuery.paddingOf(context).top + (small ? 66 : 92), 24, 0),
          child: MediaQuery.withClampedTextScaling(
            maxScaleFactor: 1.15,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: 14,
              children: [
                Semantics(
                  header: true,
                  child: ConstrainedBox(
                    // The mark stands behind the last word, not alone on a line.
                    constraints: BoxConstraints(maxWidth: mark ? 290 : double.infinity),
                    child: Text.rich(
                      TextSpan(
                        children: [
                          TextSpan(text: title),
                          if (mark)
                            const WidgetSpan(
                              alignment: PlaceholderAlignment.middle,
                              child: Padding(
                                padding: EdgeInsetsDirectional.only(start: 8),
                                child: CustomPaint(size: Size(34, 38), painter: _Roofs()),
                              ),
                            ),
                        ],
                      ),
                      style: heading(small ? 34 : 46).copyWith(height: 1.08, letterSpacing: -0.5),
                    ),
                  ),
                ),
                Text(text, style: const TextStyle(fontSize: 16, height: 1.45)),
              ],
            ),
          ),
        ),
        const SizedBox(height: 18),
        Expanded(child: picture),
      ],
    );
  }
}

/// Three roofs on top of each other, next to the first title.
class _Roofs extends CustomPainter {
  const _Roofs();

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width, paint = Paint()..color = Hn.navy;
    for (var i = 0; i < 3; i++) {
      final y = i * 12.5;
      canvas.drawPath(
        Path()..addPolygon([
          Offset(w / 2, y),
          Offset(w, y + 12),
          Offset(w - 9, y + 12),
          Offset(w / 2, y + 5.5),
          Offset(9, y + 12),
          Offset(0, y + 12),
        ], true),
        paint,
      );
    }
  }

  @override
  bool shouldRepaint(_Roofs old) => false;
}

/// Makes the lower part navy, so the button and the dots stand on it.
class _Foot extends StatelessWidget {
  const _Foot({required this.child, this.high = 210});

  final Widget child;
  final double high;

  @override
  Widget build(BuildContext context) => Stack(
    fit: StackFit.expand,
    children: [
      child,
      Align(
        alignment: Alignment.bottomCenter,
        child: IgnorePointer(
          child: SizedBox(
            height: high,
            width: double.infinity,
            child: const DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [Color(0x00003268), Color(0xd9003268), Hn.navy],
                  stops: [0, 0.62, 1],
                ),
              ),
            ),
          ),
        ),
      ),
    ],
  );
}

class _Villa extends StatelessWidget {
  const _Villa();

  @override
  Widget build(BuildContext context) => const _Foot(high: 150, child: VillaScene());
}

class _Homes extends StatelessWidget {
  const _Homes();

  @override
  Widget build(BuildContext context) {
    final state = App.of(context), map = CityMap.ready;
    final spots = <(Property, Offset)>[];
    if (map != null) {
      for (final p in state.homes) {
        final spot = map.find(p)?.at;
        if (spot != null && spots.every((s) => (s.$2 - spot).distance > 2200)) spots.add((p, spot));
      }
    }
    return _Foot(
      child: ClipRRect(
        borderRadius: const BorderRadius.vertical(top: Radius.circular(34)),
        child: Stack(
          children: [
            Positioned.fill(
              child: DubaiMap(
                center: CityMap.point(25.112, 55.19),
                scale: 0.0215,
                pins: [
                  for (final (p, at) in spots)
                    (at: at, shift: Offset.zero, size: const Size.square(54), child: PhotoPin(p)),
                ],
              ),
            ),
            const PositionedDirectional(top: 14, start: 18, child: MapCredit()),
          ],
        ),
      ),
    );
  }
}

class _Model extends StatefulWidget {
  const _Model();

  @override
  State<_Model> createState() => _ModelState();
}

class _ModelState extends State<_Model> {
  static final _home = Property.fromJson(const {
    'category': 'villa',
    'bedrooms': 4,
    'bathrooms': 3,
    'kitchens': 1,
    'areaSqft': 3200,
    'amenities': ['Pool', 'Garden'],
  });
  late HouseModel _house;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _house = HouseModel(_home, Color.lerp(Hn.sun, Colors.white, 0.25)!, Color.lerp(Hn.sea, Colors.white, 0.35)!);
  }

  @override
  Widget build(BuildContext context) => _Foot(
    child: Padding(
      padding: const EdgeInsets.only(bottom: 96),
      child: HouseView(_house.storeys.first, names: false, turning: true),
    ),
  );
}

class _Ways extends StatelessWidget {
  const _Ways();

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    return _Foot(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(24, 6, 24, 130),
        child: FittedBox(
          alignment: Alignment.topCenter,
          fit: BoxFit.scaleDown,
          child: SizedBox(
            width: 342,
            child: Column(
              spacing: 14,
              children: [
                for (final (i, (sticker, title)) in const [
                  ('chat', 'Chat with the owner or advisor'),
                  ('visit', 'Pick a day for a viewing'),
                  ('listing', 'Place your home with photos'),
                ].indexed)
                  Container(
                    margin: EdgeInsetsDirectional.only(start: i * 18, end: 36 - i * 18),
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(24)),
                    child: Row(
                      spacing: 14,
                      children: [
                        Sticker(sticker, size: 52, loop: true),
                        Expanded(child: Text(state.t(title), style: heading(16))),
                      ],
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
