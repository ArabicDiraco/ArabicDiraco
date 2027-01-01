import 'dart:math';

import 'package:material_ui/material_ui.dart';

import 'models.dart';
import 'motion.dart';
import 'state.dart';
import 'theme.dart';

/// A block in a home: where it starts, how large it is, and its colour. All in metres.
class Block {
  const Block(this.x, this.y, this.z, this.w, this.d, this.h, this.color, {this.flat = false});

  final double x, y, z, w, d, h;
  final Color color;

  /// Lies on the floor, under everything else.
  final bool flat;
}

typedef RoomName = ({String name, Offset at});
typedef Storey = ({List<Block> blocks, List<RoomName> rooms, Size size});

/// Makes a furnished home from what a listing says: rooms, size and what is there. It is an impression, because a
/// listing has no floor plan.
class HouseModel {
  HouseModel(this.home, this.accent, this.second);

  final Property home;
  final Color accent, second;

  static bool fits(Property p) => p.category == 'office' || (p.category != 'plot' && p.bedrooms > 0);

  static const _wall = Color(0xfff4f1ec), _floor = Color(0xffe9dfd0), _wood = Color(0xffc9a77c);
  static const _white = Color(0xfffcfcfb), _tiles = Color(0xffdde6ec), _stone = Color(0xffe4e2de);
  static const _glass = Color(0x66a9cde0), _leaf = Color(0xff7d9f6b), _dark = Color(0xff3c4a5c);
  static const _high = 1.25, _thick = 0.16, _hall = 1.7;

  bool _has(List<String> words) => home.amenities.any((a) => words.any(a.toLowerCase().contains));
  bool get _villa => home.category == 'villa' || home.category == 'house';

  late final List<Storey> storeys = () {
    final beds = home.bedrooms.clamp(0, 9), baths = home.bathrooms.clamp(1, 9), kitchens = home.kitchens.clamp(1, 3);
    final total = home.areaSqft > 0 ? home.areaSqft * 0.092903 : 60.0 + beds * 30;
    if (home.category == 'office') {
      return [
        _storey(total, const ['desks', 'desks', 'meeting'], const ['meeting', 'kitchen', 'bath', 'desks']),
      ];
    }
    final two = _villa && beds >= 3;
    final below = !two ? beds : (beds >= 4 ? 1 : 0), above = beds - below;
    final bathsBelow = !two ? baths : 1, bathsAbove = baths - bathsBelow;
    return [
      _shared(
        total / (two ? 2 : 1),
        ['living', 'dining'],
        [for (var i = 0; i < kitchens; i++) 'kitchen', if (two) 'stairs'],
        below,
        bathsBelow,
        garden: _villa,
      ),
      if (two) _shared(total / 2, [], ['stairs'], above, bathsAbove),
    ];
  }();

  /// Puts each bedroom and bathroom in the row that has most space left.
  Storey _shared(double sqm, List<String> front, List<String> back, int beds, int baths, {bool garden = false}) {
    double long(List<String> row) => row.fold(0, (sum, r) => sum + _weight(r));
    for (var i = 0; i < beds; i++) {
      (long(front) <= long(back) ? front : back).add('bed');
    }
    for (var i = 0; i < baths; i++) {
      final row = long(back) <= long(front) ? back : front;
      row.insert(min(1, row.length), 'bath');
    }
    return _storey(sqm, front, back, garden: garden);
  }

  static double _weight(String kind) => switch (kind) {
    'living' || 'desks' => 3,
    'dining' || 'bed' || 'meeting' => 2.2,
    'kitchen' => 2,
    'stairs' => 1.1,
    _ => 1.3,
  };

  Storey _storey(double sqm, List<String> front, List<String> back, {bool garden = false}) {
    final blocks = <Block>[], rooms = <RoomName>[];
    double long(List<String> row) => row.fold(0, (sum, r) => sum + _weight(r));
    final width = max(sqrt(sqm.clamp(45, 240) * 1.35), max(long(front), long(back)) * 1.55);
    final deep = max(sqm.clamp(45, 240) / width, 9.2);
    final row = (deep - _hall) / 2;

    blocks.add(Block(-_thick, -_thick, -0.3, width + 2 * _thick, deep + 2 * _thick, 0.3, _floor, flat: true));
    for (final (kinds, isFront) in [(back, false), (front, true)]) {
      var x = 0.0;
      for (final (i, kind) in kinds.indexed) {
        final w = _weight(kind) / long(kinds) * width;
        // Measured from the outside wall inwards, so both rows can use the same furniture.
        void put(double u, double v, double z, double bw, double bd, double h, Color c, {bool flat = false}) {
          if (bw <= 0 || bd <= 0) return;
          blocks.add(Block(x + u, isFront ? deep - v - bd : v, z, bw, bd, h, c, flat: flat));
        }

        _outside(put, w, kind);
        // The wall to the hall, with a door in it.
        final door = w / 2 - 0.5;
        for (final (from, to)
            in kind == 'living' || kind == 'dining' ? const <(double, double)>[] : [(0.0, door), (door + 1, w)]) {
          _long(from, to, (a, b) => put(a, row - _thick / 2, 0, b - a, _thick, _high, _wall));
        }
        // The wall to the next room. Living and dining are one space.
        final open = kind == 'living' && i + 1 < kinds.length && kinds[i + 1] == 'dining';
        if (i + 1 < kinds.length && !open) {
          _long(0, row, (a, b) => put(w - _thick / 2, a, 0, _thick, b - a, _high, _wall));
        }
        _furnish(kind, w, row, put);
        rooms.add((
          name: switch (kind) {
            'living' => 'Living room',
            'dining' => 'Dining room',
            'kitchen' => 'Kitchen',
            'bed' => 'Bedroom',
            'bath' => 'Bathroom',
            'stairs' => 'Stairs',
            'desks' => 'Workspace',
            _ => 'Meeting room',
          },
          at: Offset(x + w / 2, isFront ? deep - row * 0.62 : row * 0.62),
        ));
        x += w;
      }
    }
    // Both ends.
    for (final x in [-_thick, width]) {
      _long(-_thick, deep + _thick, (a, b) => blocks.add(Block(x, a, 0, _thick, b - a, _high, _wall)));
    }
    var ground = deep;
    if (garden && _has(const ['pool', 'garden', 'beach', 'مسبح', 'حديق', 'شاطئ'])) {
      ground += 5.2;
      blocks.add(
        Block(-_thick, deep + _thick, -0.3, width + 2 * _thick, 5.2, 0.24, const Color(0xffdcd5c8), flat: true),
      );
      if (_has(const ['pool', 'مسبح'])) {
        blocks.add(
          Block(width * 0.18, deep + 1.5, -0.05, width * 0.52, 2.7, 0.03, const Color(0xff7cbcd6), flat: true),
        );
        for (var i = 0; i < 2; i++) {
          blocks.add(Block(width * 0.76 + i * 1.1, deep + 1.9, 0, 0.7, 1.8, 0.28, i == 0 ? accent : _white));
        }
      }
      for (var i = 0; i < 4; i++) {
        _plant(blocks, 0.4 + i * (width - 1.2) / 3, deep + 4.5);
      }
    } else if (_has(const ['balcony', 'view', 'terrace', 'شرف', 'إطلال'])) {
      ground += 1.9;
      final w = width * 0.5;
      blocks.add(Block(0, deep + _thick, -0.3, w, 1.8, 0.26, _stone, flat: true));
      _long(0, w, (a, b) => blocks.add(Block(a, deep + 1.86, 0, b - a, 0.06, 0.8, _glass)));
      blocks.add(Block(w * 0.3, deep + 0.7, 0, 0.7, 0.7, 0.4, accent));
      blocks.add(Block(w * 0.3 + 1.5, deep + 0.7, 0, 0.7, 0.7, 0.4, accent));
      _plant(blocks, 0.3, deep + 0.9);
    }
    return (blocks: blocks, rooms: rooms, size: Size(width, ground));
  }

  /// Long walls are made of short parts, so what stands in front of them is drawn over them.
  static void _long(double from, double to, void Function(double a, double b) part) {
    final n = max(1, ((to - from) / 0.8).round());
    for (var i = 0; i < n; i++) {
      part(from + (to - from) * i / n, from + (to - from) * (i + 1) / n);
    }
  }

  void _outside(
    void Function(double, double, double, double, double, double, Color, {bool flat}) put,
    double w,
    String kind,
  ) {
    // A window in the middle: low wall with glass on it.
    final window = kind == 'bath' || kind == 'stairs' ? 0.7 : w * 0.56;
    final from = (w - window) / 2;
    _long(0, from, (a, b) => put(a, -_thick, 0, b - a, _thick, _high, _wall));
    _long(from, from + window, (a, b) {
      put(a, -_thick, 0, b - a, _thick, 0.45, _wall);
      put(a, -_thick * 0.7, 0.45, b - a, 0.05, _high - 0.45, _glass);
    });
    _long(from + window, w, (a, b) => put(a, -_thick, 0, b - a, _thick, _high, _wall));
  }

  static void _plant(List<Block> blocks, double x, double y) => blocks
    ..add(Block(x, y, 0, 0.4, 0.4, 0.35, const Color(0xffd9d2c6)))
    ..add(Block(x - 0.08, y - 0.08, 0.35, 0.56, 0.56, 0.55, _leaf));

  void _furnish(
    String kind,
    double w,
    double d,
    void Function(double, double, double, double, double, double, Color, {bool flat}) put,
  ) {
    final soft = Color.lerp(accent, Colors.white, 0.35)!;
    switch (kind) {
      case 'bed':
        final bw = min(1.8, w * 0.52), u = (w - bw) / 2;
        put(u - 0.45, 0.9, 0, bw + 0.9, 2, 0.02, soft, flat: true);
        put(u, 0.12, 0, bw, 0.12, 0.85, _wood);
        put(u, 0.24, 0, bw, 2, 0.32, _white);
        put(u, 0.95, 0.32, bw, 1.32, 0.1, accent);
        put(u + bw * 0.07, 0.34, 0.32, bw * 0.4, 0.42, 0.14, _white);
        put(u + bw * 0.53, 0.34, 0.32, bw * 0.4, 0.42, 0.14, _white);
        for (final s in [u - 0.52, u + bw + 0.08]) {
          if (s > 0.1 && s + 0.44 < w - 0.1) put(s, 0.15, 0, 0.44, 0.42, 0.42, _wood);
        }
        if (d > 3.5) put(0.12, d - 0.75, 0, min(w * 0.3, 1.6), 0.55, 1.15, _white);
      case 'living':
        final sw = min(3.0, w * 0.55), u = w * 0.16;
        put(u - 0.2, 0.7, 0, sw + 0.6, 2.4, 0.02, soft, flat: true);
        put(u, 0.35, 0, sw, 0.85, 0.36, second);
        put(u, 0.3, 0.36, sw, 0.22, 0.34, second);
        put(u, 1.2, 0, 0.85, 1.1, 0.36, second);
        put(u + 0.12, 0.55, 0.36, 0.5, 0.4, 0.14, accent);
        put(u + sw - 0.65, 0.55, 0.36, 0.5, 0.4, 0.14, accent);
        put(u + 1.4, 1.65, 0, 1.1, 0.65, 0.3, _wood);
        put(u + 0.4, d - 0.75, 0, 1.9, 0.38, 0.4, _wood);
        put(u + 0.55, d - 0.6, 0.4, 1.6, 0.06, 0.7, _dark);
      case 'dining':
        final tw = min(2.0, w * 0.5), u = (w - tw) / 2, v = d * 0.36;
        put(u - 0.4, v - 0.6, 0, tw + 0.8, 2.15, 0.02, soft, flat: true);
        for (var i = 0; i < 3; i++) {
          final c = u + 0.12 + i * (tw - 0.62) / 2;
          put(c, v - 0.42, 0, 0.4, 0.4, 0.45, accent);
          put(c, v + 0.95, 0, 0.4, 0.4, 0.45, accent);
        }
        put(u, v, 0, tw, 0.95, 0.68, _wood);
      case 'kitchen':
        _long(0.12, w - 0.75, (a, b) => put(a, 0.1, 0, b - a, 0.6, 0.82, _white));
        put(w * 0.3, 0.2, 0.82, 0.6, 0.4, 0.03, _dark);
        put(w - 0.75, 0.1, 0, 0.65, 0.65, 1.2, const Color(0xffcfd6dc));
        if (d > 3.2 && w > 2.6) {
          put(w * 0.25, 1.75, 0, w * 0.45, 0.7, 0.82, second);
          for (final u in [w * 0.32, w * 0.52]) {
            put(u, 2.55, 0, 0.35, 0.35, 0.55, accent);
          }
        }
      case 'bath':
        put(0.1, 0.05, 0, w - 0.2, d - 0.2, 0.015, _tiles, flat: true);
        put(0.12, 0.12, 0, min(w - 0.3, 1.6), 0.72, 0.46, _white);
        put(0.22, 0.22, 0.46, min(w - 0.5, 1.4), 0.52, 0.02, const Color(0xffa9d3e4));
        put(w - 0.6, d * 0.42, 0, 0.45, 0.7, 0.7, _white);
        put(0.15, d * 0.52, 0, 0.62, 0.42, 0.4, _white);
      case 'stairs':
        for (var i = 0; i < 9; i++) {
          put(
            0.25,
            0.2 + i * (d - 1.3) / 9,
            0,
            w - 0.5,
            (d - 1.3) / 9,
            1.2 - i * 0.12,
            i.isEven ? _wood : const Color(0xffd4b48b),
          );
        }
      case 'desks':
        final n = max(1, (w / 2.1).floor());
        for (var i = 0; i < n; i++) {
          final u = 0.5 + i * (w - 0.8) / n;
          for (final v in [0.7, if (d > 4) 2.7]) {
            put(u, v, 0, 1.4, 0.7, 0.66, _wood);
            put(u + 0.4, v + 0.1, 0.66, 0.6, 0.05, 0.36, _dark);
            put(u + 0.45, v + 0.85, 0, 0.48, 0.48, 0.48, i.isEven ? accent : second);
          }
        }
      case 'meeting':
        final tw = max(1.2, w * 0.5), u = (w - tw) / 2, v = d * 0.3;
        put(u - 0.4, v - 0.6, 0, tw + 0.8, 2.3, 0.02, soft, flat: true);
        put(u, v, 0, tw, 1.05, 0.68, _wood);
        for (var i = 0; i < 3; i++) {
          final c = u + 0.1 + i * (tw - 0.6) / 2;
          put(c, v - 0.45, 0, 0.4, 0.4, 0.48, second);
          put(c, v + 1.08, 0, 0.4, 0.4, 0.48, second);
        }
    }
  }
}

/// The model, which turns with a finger. With [free] it can also be tilted and zoomed.
class HouseView extends StatefulWidget {
  const HouseView(this.storey, {super.key, this.free = false, this.names = true, this.turning = false});

  final Storey storey;
  final bool free, names;

  /// Keeps turning slowly by itself.
  final bool turning;

  @override
  State<HouseView> createState() => _HouseViewState();
}

class _HouseViewState extends State<HouseView> with SingleTickerProviderStateMixin {
  static const _start = -0.55;
  double _yaw = _start, _tilt = 0.95, _zoom = 1, _zoomBefore = 1;
  late final _time = AnimationController(
    vsync: this,
    duration: Duration(milliseconds: widget.turning ? 40000 : 1100),
  );
  bool _begun = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_begun || still(context)) return;
    _begun = true;
    widget.turning ? _time.repeat() : _time.forward();
  }

  @override
  void dispose() {
    _time.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final drawing = AnimatedBuilder(
      animation: _time,
      builder: (context, _) {
        final entry = widget.turning
            ? _time.value * 2 * pi
            : (_begun ? (1 - Curves.easeOutCubic.transform(_time.value)) * 0.9 : 0.0);
        return CustomPaint(
          size: Size.infinite,
          painter: _HousePainter(
            widget.storey,
            _yaw + entry,
            _tilt,
            _zoom,
            widget.names ? [for (final r in widget.storey.rooms) state.t(r.name)] : const [],
            state.arabic,
          ),
        );
      },
    );
    final view = Semantics(
      label: state.t('3D model of the home'),
      image: true,
      child: RepaintBoundary(child: drawing),
    );
    if (widget.turning) return view;
    void turn(double by) => _yaw -= by * 0.009;
    return widget.free
        ? GestureDetector(
            behavior: HitTestBehavior.opaque,
            onScaleStart: (_) => _zoomBefore = _zoom,
            onScaleUpdate: (d) => setState(() {
              turn(d.focalPointDelta.dx);
              _tilt = (_tilt + d.focalPointDelta.dy * 0.006).clamp(0.4, pi / 2);
              _zoom = (_zoomBefore * d.scale).clamp(0.7, 3.5);
            }),
            child: view,
          )
        : GestureDetector(
            behavior: HitTestBehavior.opaque,
            onHorizontalDragUpdate: (d) => setState(() => turn(d.delta.dx)),
            child: view,
          );
  }
}

class _HousePainter extends CustomPainter {
  _HousePainter(this.storey, this.yaw, this.tilt, this.zoom, this.names, this.arabic);

  final Storey storey;
  final double yaw, tilt, zoom;
  final List<String> names;
  final bool arabic;

  static Color _shade(Color c, double light) => Color.from(
    alpha: c.a,
    red: (c.r * light).clamp(0, 1),
    green: (c.g * light).clamp(0, 1),
    blue: (c.b * light).clamp(0, 1),
  );

  @override
  void paint(Canvas canvas, Size size) {
    final c = cos(yaw), s = sin(yaw), up = cos(tilt), flat = sin(tilt);
    final mx = storey.size.width / 2, my = storey.size.height / 2;
    // The same size from every side, so turning does not make it grow and shrink.
    final across = sqrt(mx * mx + my * my) * 2;
    final scale = min(size.width / (across * 0.9), size.height / (across * flat * 0.86 + 1.6)) * zoom;
    final middle = size.center(const Offset(0, 6));
    Offset at(double x, double y, double z) {
      final dx = x - mx, dy = y - my;
      return middle + Offset(dx * c - dy * s, (dx * s + dy * c) * flat - z * up) * scale;
    }

    double depth(Block b) {
      final dx = b.x + b.w / 2 - mx, dy = b.y + b.d / 2 - my;
      return (dx * s + dy * c) * up + (b.z + b.h / 2) * flat;
    }

    final paint = Paint();
    void face(Color color, List<Offset> p) => canvas.drawPath(Path()..addPolygon(p, true), paint..color = color);
    void draw(Block b) {
      final x1 = b.x + b.w, y1 = b.y + b.d, z1 = b.z + b.h;
      // Only sides that are turned towards the viewer.
      if (s > 0) face(_shade(b.color, 0.84), [at(x1, b.y, b.z), at(x1, y1, b.z), at(x1, y1, z1), at(x1, b.y, z1)]);
      if (s < 0) face(_shade(b.color, 0.84), [at(b.x, b.y, b.z), at(b.x, y1, b.z), at(b.x, y1, z1), at(b.x, b.y, z1)]);
      if (c > 0) face(_shade(b.color, 0.92), [at(b.x, y1, b.z), at(x1, y1, b.z), at(x1, y1, z1), at(b.x, y1, z1)]);
      if (c < 0) face(_shade(b.color, 0.92), [at(b.x, b.y, b.z), at(x1, b.y, b.z), at(x1, b.y, z1), at(b.x, b.y, z1)]);
      face(b.color, [at(b.x, b.y, z1), at(x1, b.y, z1), at(x1, y1, z1), at(b.x, y1, z1)]);
    }

    // A soft shadow under the home.
    canvas.drawPath(
      Path()..addPolygon([
        at(-0.4, -0.4, -0.7),
        at(2 * mx + 0.6, -0.4, -0.7),
        at(2 * mx + 0.6, 2 * my + 0.6, -0.7),
        at(-0.4, 2 * my + 0.6, -0.7),
      ], true),
      Paint()
        ..color = const Color(0x2e1c2a3c)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 14),
    );
    storey.blocks.where((b) => b.flat).forEach(draw);
    final rest = [
      for (final b in storey.blocks)
        if (!b.flat) (depth(b), b),
    ]..sort((a, b) => a.$1.compareTo(b.$1));
    for (final (_, b) in rest) {
      draw(b);
    }

    final taken = <Rect>[];
    for (final (i, name) in names.indexed) {
      final p = at(storey.rooms[i].at.dx, storey.rooms[i].at.dy, 1);
      final text = TextPainter(
        text: TextSpan(
          text: name,
          style: const TextStyle(
            fontFamily: 'Inter',
            fontFamilyFallback: ['PlexArabic'],
            fontSize: 10.5,
            fontWeight: FontWeight.w600,
            color: Hn.ink,
          ),
        ),
        textDirection: arabic ? TextDirection.rtl : TextDirection.ltr,
      )..layout();
      final box = Rect.fromCenter(center: p, width: text.width + 14, height: text.height + 7);
      if (!taken.any(box.overlaps)) {
        taken.add(box);
        canvas.drawRRect(
          RRect.fromRectAndRadius(box, const Radius.circular(99)),
          Paint()..color = const Color(0xd9ffffff),
        );
        text.paint(canvas, p - Offset(text.width / 2, text.height / 2));
      }
      text.dispose();
    }
  }

  @override
  bool shouldRepaint(_HousePainter old) =>
      old.yaw != yaw ||
      old.tilt != tilt ||
      old.zoom != zoom ||
      old.storey != storey ||
      old.names.join() != names.join();
}
