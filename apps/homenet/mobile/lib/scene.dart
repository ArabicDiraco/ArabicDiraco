import 'dart:math';

import 'package:flutter/widgets.dart';

import 'motion.dart';
import 'sky.dart';

/// HomeNet's drawing of Dubai at the time it is there now: palms sway, the boat sails, clouds pass, stars twinkle.
class DubaiScene extends StatefulWidget {
  const DubaiScene({super.key, this.now});

  final DateTime? now;

  /// Width and height of the drawing. Above it the sky goes on.
  static const size = Size(1200, 800);

  static const skies = {
    'morning': [Color(0xffbfdbf2), Color(0xffd9dcdc), Color(0xfff3dec6)],
    'day': [Color(0xffd3ecfa), Color(0xffe6f4fc), Color(0xffeef7fc)],
    'evening': [Color(0xffa3a8d7), Color(0xffc8aeb2), Color(0xffedb38d)],
    'night': [Color(0xff051534), Color(0xff0c264b), Color(0xff133663)],
  };

  @override
  State<DubaiScene> createState() => _DubaiSceneState();
}

class _DubaiSceneState extends State<DubaiScene> with SingleTickerProviderStateMixin {
  late final _time = AnimationController(vsync: this, duration: const Duration(seconds: 60));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    still(context) ? _time.stop() : _time.repeat();
    _load();
  }

  /// The time of day whose parts are all here; the drawing then appears in one go.
  String? _ready;

  Future<void> _load() async {
    final sky = dubaiSky(widget.now ?? DateTime.now());
    if (_ready == sky) return;
    await Future.wait([
      for (final part in const ['city', 'villa', 'palm1', 'palm2', 'palm3', 'boat', 'front'])
        precacheImage(AssetImage('assets/scene/$sky-$part.webp'), context),
    ]);
    if (mounted) setState(() => _ready = sky);
  }

  @override
  void dispose() {
    _time.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final sky = dubaiSky(widget.now ?? DateTime.now());
    final night = sky == 'night';
    return LayoutBuilder(
      builder: (context, box) {
        // As wide as the screen, with its foot at the bottom.
        final unit = box.maxWidth / DubaiScene.size.width;
        final top = box.maxHeight - DubaiScene.size.height * unit;
        // How often something happens in the minute that repeats.
        double wave(int times, [double start = 0]) => sin((_time.value * times + start) * 2 * pi);

        Widget layer(String name, List<double> at, [Matrix4 Function()? move, Alignment? around]) {
          final image = Image.asset(
            'assets/scene/$sky-$name.webp',
            fit: BoxFit.fill,
            gaplessPlayback: true,
            excludeFromSemantics: true,
          );
          return Positioned(
            left: at[0] * unit,
            top: top + at[1] * unit,
            width: (at[2] - at[0]) * unit,
            height: (at[3] - at[1]) * unit,
            child: move == null
                ? image
                : AnimatedBuilder(
                    animation: _time,
                    child: image,
                    builder: (_, child) => Transform(transform: move(), alignment: around, child: child),
                  ),
          );
        }

        Widget cloud(double height, double scale, double start) => AnimatedBuilder(
          animation: _time,
          child: CustomPaint(size: Size(90 * scale, 30 * scale), painter: _Cloud(night)),
          builder: (_, child) => Positioned(
            left: ((_time.value + start) % 1) * (box.maxWidth + 120) - 110,
            top: max(0, top) + height,
            child: child!,
          ),
        );

        Matrix4 sway(int times, double start, double by) => Matrix4.skewX(wave(times, start) * by);

        return ClipRect(
          child: RepaintBoundary(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: DubaiScene.skies[sky]!,
                ),
              ),
              child: AnimatedOpacity(
                opacity: _ready == null ? 0 : 1,
                duration: const Duration(milliseconds: 350),
                child: Stack(
                  children: [
                    if (night) ...[
                      // The drawing's own stars, and the same ones higher up, taking turns.
                      for (final (lift, start) in [(0.0, 0.0), (260.0, 0.5)])
                        Positioned(
                          left: 90 * unit,
                          top: top + (16 - lift) * unit,
                          width: 1096 * unit,
                          height: 390 * unit,
                          child: AnimatedBuilder(
                            animation: _time,
                            child: Image.asset(
                              'assets/scene/night-stars.webp',
                              fit: BoxFit.fill,
                              excludeFromSemantics: true,
                            ),
                            builder: (_, child) => Opacity(opacity: 0.7 + 0.3 * wave(15, start), child: child),
                          ),
                        ),
                      layer('sun', const [21, 122, 148, 249], () => Matrix4.translationValues(0, wave(6) * 3, 0)),
                    ],
                    if (sky == 'day')
                      layer(
                        'sun',
                        const [415, 45, 554, 184],
                        () => Matrix4.diagonal3Values(1 + wave(12) * 0.05, 1 + wave(12) * 0.05, 1),
                        Alignment.center,
                      ),
                    cloud(16, 1, 0.12),
                    cloud(48, 0.7, 0.62),
                    layer('city', [0, night ? 41 : 46, 1200, 721]),
                    layer('boat', const [133, 525, 221, 626], () {
                      final m = Matrix4.translationValues(wave(2) * 9, wave(14).abs() * -1.5, 0);
                      return m..rotateZ(wave(14) * 0.035);
                    }, Alignment.bottomCenter),
                    layer('palm1', const [0, 292, 213, 653], () => sway(13, 0, 0.055), Alignment.bottomCenter),
                    layer('villa', const [427, 318, 1013, 650]),
                    layer('palm2', const [919, 193, 1172, 655], () => sway(12, 0.3, 0.05), Alignment.bottomCenter),
                    layer('palm3', const [1023, 353, 1200, 655], () => sway(15, 0.6, 0.055), Alignment.bottomCenter),
                    layer('front', const [0, 358, 1200, 800]),
                  ],
                ),
              ),
            ),
          ),
        );
      },
    );
  }
}

class _Cloud extends CustomPainter {
  const _Cloud(this.night);

  final bool night;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()..color = night ? const Color(0x1fffffff) : const Color(0xd9ffffff);
    final h = size.height, w = size.width;
    canvas.drawPath(
      Path()
        ..addRRect(RRect.fromLTRBR(0, h * 0.5, w, h, Radius.circular(h / 4)))
        ..addOval(Rect.fromCircle(center: Offset(w * 0.36, h * 0.52), radius: h * 0.48))
        ..addOval(Rect.fromCircle(center: Offset(w * 0.62, h * 0.6), radius: h * 0.36)),
      paint,
    );
  }

  @override
  bool shouldRepaint(_Cloud old) => old.night != night;
}
