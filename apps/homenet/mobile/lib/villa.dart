import 'dart:math';
import 'dart:ui' as ui;

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

import 'motion.dart';

/// HomeNet's villa in blue, alive: every palm leaf bends in the wind, the pool glitters, lamps go on and off behind the
/// windows, birds pass and the camel looks around.
class VillaScene extends StatefulWidget {
  const VillaScene({super.key});

  @override
  State<VillaScene> createState() => _VillaSceneState();
}

class _VillaSceneState extends State<VillaScene> with SingleTickerProviderStateMixin {
  // One minute that repeats; everything in it moves a whole number of times.
  late final _time = AnimationController(vsync: this, duration: const Duration(minutes: 1), value: 0.3);
  ui.Image? _back, _front;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    Future<ui.Image> image(String name) async {
      final bytes = await rootBundle.load('assets/scene/welcome-$name.webp');
      final codec = await ui.instantiateImageCodec(bytes.buffer.asUint8List(bytes.offsetInBytes, bytes.lengthInBytes));
      return (await codec.getNextFrame()).image;
    }

    final [back, front] = await Future.wait([image('back'), image('front')]);
    if (!mounted) {
      back.dispose();
      front.dispose();
      return;
    }
    setState(() {
      _back = back;
      _front = front;
    });
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    still(context) ? _time.stop() : _time.repeat();
  }

  @override
  void dispose() {
    _time.dispose();
    _back?.dispose();
    _front?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => RepaintBoundary(
    child: AnimatedOpacity(
      opacity: _front == null ? 0 : 1,
      duration: Duration(milliseconds: still(context) ? 0 : 400),
      child: CustomPaint(size: Size.infinite, painter: _VillaPainter(_time, _back, _front)),
    ),
  );
}

class _VillaPainter extends CustomPainter {
  _VillaPainter(this.time, this.back, this.front) : super(repaint: time);

  final Animation<double> time;
  final ui.Image? back, front;

  // The part of the drawing of the site that is shown, in its own measures.
  static const _view = Rect.fromLTWH(1500, 120, 840, 947);
  static const _ground = Color(0xff5f87b4), _lamp = Color(0xffffcf6b);

  /// The leaves of a palm from its crown, as on the site: colour and one closed line of curves.
  static const _leaves = <(Color, List<double>)>[
    (Color(0xff154b85), [-30, -70, -96, -92, -150, -52, -100, -58, -52, -40, 0, 0]),
    (Color(0xff154b85), [-20, -60, -34, -104, -10, -146, 6, -100, 8, -54, 0, 0]),
    (Color(0xff154b85), [30, -70, 96, -92, 150, -52, 100, -58, 52, -40, 0, 0]),
    (Color(0xff1a5793), [-60, -40, -130, -30, -160, 34, -112, -4, -56, -10, 0, 0]),
    (Color(0xff1a5793), [-40, -70, -70, -110, -98, -116, -86, -70, -48, -26, 0, 0]),
    (Color(0xff1a5793), [60, -40, 130, -30, 160, 34, 112, -4, 56, -10, 0, 0]),
    (Color(0xff1a5793), [40, -70, 70, -110, 98, -116, 86, -70, 48, -26, 0, 0]),
    (Color(0xff2b66a3), [-46, -14, -98, 16, -108, 92, -80, 40, -44, 14, 0, 0]),
    (Color(0xff2b66a3), [46, -14, 98, 16, 108, 92, 80, 40, 44, 14, 0, 0]),
    (Color(0xff2b66a3), [10, -60, 26, -100, 58, -132, 54, -80, 32, -34, 0, 0]),
  ];

  /// The panes of the villa that have a lamp behind them: upstairs, the small one, downstairs.
  static const _rooms = [
    [Rect.fromLTRB(1574, 478, 1654, 602), Rect.fromLTRB(1662, 478, 1742, 602), Rect.fromLTRB(1750, 478, 1822, 602)],
    [Rect.fromLTRB(1981, 499, 2027, 599)],
    [
      Rect.fromLTRB(1500, 676, 1536, 862),
      Rect.fromLTRB(1544, 676, 1612, 862),
      Rect.fromLTRB(1620, 676, 1688, 862),
      Rect.fromLTRB(1696, 676, 1762, 862),
    ],
  ];

  double _wave(int times, [double start = 0]) => sin((time.value * times + start) * 2 * pi);

  @override
  void paint(Canvas canvas, Size size) {
    final back = this.back, front = this.front;
    if (back == null || front == null) return;
    final scale = size.width / _view.width;
    // The foot of the drawing stands above the button; the ground goes on below it.
    final foot = size.height - (size.height - 330).clamp(24.0, 104.0);
    canvas
      ..clipRect(Offset.zero & size)
      ..save()
      ..translate(0, foot - _view.height * scale)
      ..scale(scale)
      ..translate(-_view.left, -_view.top);
    void picture(ui.Image image) => canvas.drawImageRect(
      image,
      Offset.zero & Size(image.width.toDouble(), image.height.toDouble()),
      _view,
      Paint()..filterQuality = FilterQuality.medium,
    );
    _birds(canvas);
    picture(back);
    _lights(canvas);
    _palm(canvas, const Offset(2184, 410), 2170, 1.05, 0);
    _palm(canvas, const Offset(2274, 580), 2262, 0.75, 0.37);
    picture(front);
    _water(canvas);
    _camel(canvas);
    canvas
      ..restore()
      ..drawRect(Rect.fromLTRB(0, foot - 1, size.width, size.height), Paint()..color = _ground);
  }

  /// Gusts: calm, then stronger, never the same twice in the minute.
  double _wind(double start) =>
      0.35 + 0.5 * _wave(9, start) + 0.3 * _wave(14, start * 2) + 0.35 * _wave(4, start) * _wave(23, start);

  void _palm(Canvas canvas, Offset top, double foot, double scale, double start) {
    const ground = 872.0;
    final wind = _wind(start), lean = 15 * wind * scale, high = ground - top.dy;
    // The trunk bends more the higher it gets.
    Offset trunk(double t) => Offset(foot + (top.dx - foot) * t + lean * t * t, ground - high * t);
    final left = <Offset>[], right = <Offset>[];
    for (var i = 0; i <= 12; i++) {
      final t = i / 12, half = (15 - 6 * t) * scale;
      left.add(trunk(t) - Offset(half, 0));
      right.insert(0, trunk(t) + Offset(half, 0));
    }
    canvas.drawPath(Path()..addPolygon([...left, ...right], true), Paint()..color = const Color(0xff2b66a3));
    final ring = Paint()
      ..color = const Color(0xff124680)
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeWidth = 4 * scale;
    for (var i = 1; i <= 8; i++) {
      final at = trunk(i / 9), w = 12 * scale;
      canvas.drawPath(
        Path()
          ..moveTo(at.dx - w, at.dy)
          ..quadraticBezierTo(at.dx, at.dy + 7 * scale, at.dx + w, at.dy),
        ring,
      );
    }

    canvas
      ..save()
      ..translate(top.dx + lean, top.dy)
      ..scale(scale)
      ..rotate(wind * 0.035);
    for (final (i, (color, n)) in _leaves.indexed) {
      final side = n[4] < 0 ? -1.0 : 1.0;
      // Wind comes from the left: leaves on that side are lifted, the others are pressed down. Tips move most.
      final bend =
          wind * 0.15 + side * 0.07 * _wave(17 + i % 4, i * 0.13 + start) + 0.035 * _wave(41 + i % 3, i * 0.29);
      Offset at(int k) {
        final p = Offset(n[k], n[k + 1]), turn = bend * p.distance / 110;
        return Offset(p.dx * cos(turn) - p.dy * sin(turn), p.dx * sin(turn) + p.dy * cos(turn));
      }

      final (a, b, c, d, e) = (at(0), at(2), at(4), at(6), at(8));
      canvas.drawPath(
        Path()
          ..moveTo(0, 0)
          ..cubicTo(a.dx, a.dy, b.dx, b.dy, c.dx, c.dy)
          ..cubicTo(d.dx, d.dy, e.dx, e.dy, 0, 0),
        Paint()..color = color,
      );
    }
    final dates = Paint()..color = const Color(0xff4377ae);
    for (final (x, y, r) in const [
      (-20, 20, 10),
      (-10, 34, 10),
      (18, 20, 10),
      (10, 36, 9),
      (-24, 36, 8),
      (24, 36, 8),
    ]) {
      canvas.drawCircle(Offset(x + wind * y * 0.07, y.toDouble()), r.toDouble(), dates);
    }
    canvas.restore();
  }

  /// How far the lamp of a room is on, from 0 to 1.
  double _on(int room) => ((_wave(3, room * 0.31 + 0.1) + 0.45) * 2.2).clamp(0.0, 1.0);

  void _lights(Canvas canvas) {
    for (final (i, panes) in _rooms.indexed) {
      final on = _on(i);
      if (on == 0) continue;
      final all = panes.reduce((a, b) => a.expandToInclude(b));
      final light = Paint()
        ..shader = ui.Gradient.radial(all.center - Offset(0, all.height * 0.3), all.width * 0.7 + 30, [
          _lamp.withValues(alpha: on),
          _lamp.withValues(alpha: on * 0.55),
        ]);
      for (final p in panes) {
        canvas.drawRect(p, light);
      }
      // A soft glow on the wall around it.
      canvas.drawRect(
        all.inflate(16),
        Paint()
          ..color = _lamp.withValues(alpha: on * 0.2)
          ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 16),
      );
    }
    // The sky slides over the glass.
    canvas.save();
    canvas.clipPath(_rooms.expand((r) => r).fold(Path(), (path, pane) => path..addRect(pane)));
    final x = 1380 + (time.value * 6 % 1) * 1100;
    canvas.drawPath(
      Path()..addPolygon([Offset(x, 460), Offset(x + 46, 460), Offset(x - 114, 880), Offset(x - 160, 880)], true),
      Paint()..color = const Color(0x2effffff),
    );
    canvas.restore();
  }

  void _water(Canvas canvas) {
    canvas.save();
    canvas.clipPath(
      Path()..addPolygon(const [Offset(1448, 872), Offset(2080, 872), Offset(2106, 908), Offset(1420, 908)], true),
    );
    // The lamps downstairs, in the water.
    final on = _on(2);
    if (on > 0) {
      for (final p in _rooms[2]) {
        canvas.drawRect(
          Rect.fromLTRB(p.left + 6 * _wave(30, p.left), 872, p.right + 6 * _wave(26, p.left), 908),
          Paint()
            ..color = _lamp.withValues(alpha: on * 0.42)
            ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 5),
        );
      }
    }
    final line = Paint()
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round;
    for (var row = 0; row < 4; row++) {
      final y = 877.0 + row * 8.5;
      for (var i = 0; i < 9; i++) {
        final start = i * 0.37 + row * 0.21;
        final shine = 0.5 + 0.5 * _wave(20 + (i + row) % 5, start);
        final long = 16 + 34 * shine;
        // Each row goes its own way and comes back in on the other side.
        final x = 1400 + (i * 84 + row * 31 + time.value * 756 * (row.isEven ? 2 : -1)) % 756;
        final up = 2.2 * _wave(33, start);
        canvas.drawPath(
          Path()
            ..moveTo(x, y)
            ..quadraticBezierTo(x + long / 4, y - up, x + long / 2, y)
            ..quadraticBezierTo(x + long * 3 / 4, y + up, x + long, y),
          line
            ..strokeWidth = 2.6 + row * 0.5
            ..color = Color.fromRGBO(226, 240, 250, 0.2 + 0.65 * shine),
        );
      }
    }
    canvas.restore();
    // Sparks of light on it.
    for (var i = 0; i < 6; i++) {
      final shine = _wave(13 + i, i * 0.23);
      if (shine < 0.55) continue;
      final s = (shine - 0.55) * 24, at = Offset(1530.0 + i * 98, 880 + i * 11 % 24);
      canvas.drawPath(
        Path()
          ..moveTo(at.dx, at.dy - s)
          ..quadraticBezierTo(at.dx, at.dy, at.dx + s, at.dy)
          ..quadraticBezierTo(at.dx, at.dy, at.dx, at.dy + s)
          ..quadraticBezierTo(at.dx, at.dy, at.dx - s, at.dy)
          ..quadraticBezierTo(at.dx, at.dy, at.dx, at.dy - s),
        Paint()..color = const Color(0xffffffff),
      );
    }
  }

  void _birds(Canvas canvas) {
    final line = Paint()
      ..color = const Color(0xff2b66a3)
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeWidth = 4;
    for (final (i, (dx, dy)) in const [(0, 0), (-52, 24), (-60, -22), (-112, 40)].indexed) {
      final x = 1420.0 + (time.value * 2 % 1) * 1150 + dx, y = 250.0 + dy + 12 * _wave(5, i * 0.1);
      final flap = 9 * _wave(75, i * 0.27);
      canvas.drawPath(
        Path()
          ..moveTo(x - 17, y - flap)
          ..quadraticBezierTo(x - 7, y - 7, x, y)
          ..quadraticBezierTo(x + 7, y - 7, x + 17, y - flap),
        line,
      );
    }
  }

  void _camel(Canvas canvas) {
    const body = Color(0xff2f6aa7), dark = Color(0xff225b98), band = Color(0xffb9cde2);
    Paint line(Color color, double width) => Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeWidth = width;
    canvas
      ..save()
      ..translate(1846, 846);
    for (final (a, b) in const [
      (Offset(74, 98), Offset(70, 154)),
      (Offset(88, 100), Offset(90, 154)),
      (Offset(134, 100), Offset(130, 154)),
      (Offset(146, 96), Offset(152, 154)),
    ]) {
      canvas.drawLine(a, b, line(dark, 10));
    }
    // The tail swings from where it begins.
    canvas
      ..save()
      ..translate(155, 82)
      ..rotate(0.16 * _wave(18) + 0.1 * _wave(31))
      ..drawPath(
        Path()
          ..moveTo(0, 0)
          ..cubicTo(11, 10, 9, 24, 7, 36),
        line(dark, 6),
      )
      ..restore();
    canvas.drawPath(
      Path()
        ..moveTo(60, 72)
        ..cubicTo(74, 62, 84, 48, 98, 28)
        ..cubicTo(106, 16, 118, 24, 126, 48)
        ..cubicTo(132, 62, 152, 64, 156, 82)
        ..cubicTo(158, 102, 142, 108, 128, 108)
        ..lineTo(78, 108)
        ..cubicTo(62, 108, 54, 90, 60, 72),
      Paint()..color = body,
    );
    canvas
      ..drawLine(const Offset(84, 74), const Offset(131, 74), line(band, 5))
      ..drawLine(const Offset(84, 62), const Offset(128, 62), line(band, 5));
    // The neck follows the head, which nods and looks up now and then.
    final nod = Offset(3 * _wave(7), 5 * _wave(11) - 7 * max(0, _wave(4)));
    canvas.drawPath(
      Path()
        ..moveTo(32 + nod.dx, 26 + nod.dy)
        ..cubicTo(48 + nod.dx, 44 + nod.dy, 34, 84, 74, 80),
      line(body, 20),
    );
    canvas
      ..translate(nod.dx + 34, nod.dy + 26)
      ..rotate(0.09 * _wave(11, 0.1))
      ..translate(-34, -26)
      ..drawPath(
        Path()
          ..moveTo(40, 16)
          ..lineTo(38, 4)
          ..lineTo(30, 13)
          ..cubicTo(18, 10, 4, 18, 1, 27)
          ..cubicTo(0, 35, 8, 38, 18, 36)
          ..lineTo(40, 34)
          ..cubicTo(46, 28, 46, 20, 40, 16),
        Paint()..color = body,
      );
    final blink = _wave(12) > 0.985 ? 0.15 : 1.0;
    canvas
      ..drawOval(
        Rect.fromCenter(center: const Offset(24, 20), width: 6, height: 6 * blink),
        Paint()..color = const Color(0xff0a2c57),
      )
      ..restore();
  }

  @override
  bool shouldRepaint(_VillaPainter old) => old.back != back || old.front != front;
}
