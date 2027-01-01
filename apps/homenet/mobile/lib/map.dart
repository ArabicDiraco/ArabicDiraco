import 'dart:convert';
import 'dart:math';
import 'dart:typed_data';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import 'models.dart';
import 'motion.dart';
import 'state.dart';
import 'theme.dart';

/// HomeNet's own map of Dubai. It is drawn by the app from open data that comes with it, so it works without a map
/// service and without a connection. `tool/make_map.py` makes the files.
class CityMap {
  CityMap._(this._squares, this.places);

  static CityMap? ready;
  static Future<CityMap>? _loading;
  static Future<CityMap> load() => _loading ??= _load();

  // The corners of the map, and its size in metres.
  static const _west = 54.98, _north = 25.34, _lngs = 0.5, _lats = 0.4;
  static const size = Size(50386, 44320);
  static const _columns = 25, _rows = 22;

  /// Required by the open licence of the data.
  static const credit = '© OpenStreetMap, Overture Maps';

  static Future<CityMap> _load() async {
    final bytes = await rootBundle.load('assets/map/dubai.bin');
    final squares = <int, _Square>{};
    for (var at = 0; at < bytes.lengthInBytes;) {
      final length = bytes.getUint32(at + 4, Endian.little);
      squares[bytes.getUint16(at, Endian.little)] = _Square(bytes, at + 8, at + 8 + length);
      at += 8 + length;
    }
    final places = [
      for (final p in jsonDecode(await rootBundle.loadString('assets/map/places.json')) as List) Place._(p as List),
    ];
    return ready = CityMap._(squares, places);
  }

  final Map<int, _Square> _squares;
  final List<Place> places;

  static Offset point(double lat, double lng) =>
      Offset((lng - _west) / _lngs * size.width, (_north - lat) / _lats * size.height);

  /// Where a home is: the exact place when it is known, otherwise the middle of its neighbourhood.
  ({Offset at, bool exact})? find(Property p) {
    if (p.lat != null && p.lng != null) {
      final at = point(p.lat!, p.lng!);
      if ((Offset.zero & size).contains(at)) return (at: at, exact: true);
    }
    final written = _plain(p.neighborhood), name = _short[written] ?? written;
    if (name.isEmpty) return null;
    Place? best;
    for (final place in places) {
      final names = [_plain(place.en), if (place.ar.isNotEmpty) _plain(place.ar)];
      if (names.contains(name)) return (at: place.at, exact: false);
      // "Dubai Hills Estate" is in "Dubai Hills"; the longest name says most.
      if (names.any((n) => n.length > 5 && '$name '.startsWith('$n ')) &&
          (best == null || place.en.length > best.en.length)) {
        best = place;
      }
    }
    return best == null ? null : (at: best.at, exact: false);
  }

  /// Short names that people use, by the name on the map.
  static const _short = {
    'difc': 'dubai international financial centre',
    'jlt': 'jumeirah lakes towers',
    'jvc': 'jumeirah village circle',
    'jvt': 'jumeirah village triangle',
    'jbr': 'jumeirah beach residence',
  };

  static String _plain(String s) => normalizeSearch(s).replaceAll(RegExp(r'\s*\(.*?\)'), '').trim();

  /// Land, water and roads inside [view], in metres; [scale] is how many points one metre takes.
  void paint(Canvas canvas, Rect view, double scale) {
    const w = 50386 / _columns, h = 44320 / _rows;
    final seen = [
      for (var j = max(0, view.top ~/ h); j <= min(_rows - 1, view.bottom ~/ h); j++)
        for (var i = max(0, view.left ~/ w); i <= min(_columns - 1, view.right ~/ w); i++) ?_squares[j * _columns + i],
    ];
    void areas(int layer, Color color) {
      final paint = Paint()..color = color;
      for (final s in seen) {
        if (s.paths[layer] case final path?) canvas.drawPath(path, paint);
      }
    }

    void roads(int layer, double width, Color color) {
      final paint = Paint()
        ..color = color
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round
        ..strokeWidth = width / scale;
      for (final s in seen) {
        if (s.paths[layer] case final path?) canvas.drawPath(path, paint);
      }
    }

    areas(1, const Color(0xffdbe8d3));
    areas(0, const Color(0xffb9d7e6));
    final near = (log(scale / 0.02) / ln2).clamp(0.0, 6.0);
    const road = Color(0xffffffff);
    if (scale > 0.045) roads(6, 0.7 + near * 0.55, road);
    if (scale > 0.018) roads(5, 0.8 + near * 0.8, road);
    if (scale > 0.008) roads(4, 1 + near * 1, road);
    roads(3, 1.3 + near * 1.2, road);
    roads(2, 1.7 + near * 1.4, const Color(0xfffbd9a0));
  }
}

class Place {
  Place._(List<dynamic> j)
    : en = j[0] as String,
      ar = j[1] as String,
      at = CityMap.point((j[2] as num).toDouble(), (j[3] as num).toDouble()),
      small = j[4] == 1;

  final String en, ar;
  final Offset at;
  final bool small;
}

/// Two kilometres of the map; its lines are made ready when it is first seen.
class _Square {
  _Square(this._bytes, this._from, this._to);

  final ByteData _bytes;
  final int _from, _to;

  late final Map<int, Path> paths = () {
    final paths = <int, Path>{};
    for (var at = _from; at < _to;) {
      final layer = _bytes.getUint8(at), n = _bytes.getUint16(at + 2, Endian.little);
      at += 4;
      final path = paths[layer] ??= Path()..fillType = PathFillType.evenOdd;
      for (var i = 0; i < n; i++, at += 4) {
        final x = _bytes.getUint16(at, Endian.little) / 65535 * CityMap.size.width;
        final y = _bytes.getUint16(at + 2, Endian.little) / 65535 * CityMap.size.height;
        i == 0 ? path.moveTo(x, y) : path.lineTo(x, y);
      }
      if (layer < 2) path.close();
    }
    return paths;
  }();
}

/// Something at a place on the map. The widget is centred on it.
/// [shift] moves it aside on the screen, for homes that are close together.
typedef MapPin = ({Offset at, Offset shift, Size size, Widget child});

/// The map with pins on it. It can be moved and zoomed when [moving] is on.
class DubaiMap extends StatefulWidget {
  const DubaiMap({
    super.key,
    required this.center,
    required this.scale,
    this.pins = const [],
    this.moving = false,
    this.names = true,
    this.onTap,
  });

  /// In metres from the top left corner of the map; see [CityMap.point].
  final Offset center;

  /// Points for one metre.
  final double scale;
  final List<MapPin> pins;
  final bool moving, names;
  final VoidCallback? onTap;

  @override
  State<DubaiMap> createState() => _DubaiMapState();
}

class _DubaiMapState extends State<DubaiMap> with SingleTickerProviderStateMixin {
  late Offset _center = widget.center;
  late double _scale = widget.scale;
  late final _fly = AnimationController(vsync: this, duration: const Duration(milliseconds: 520));
  double _startScale = 1;
  Offset _held = Offset.zero;
  CityMap? _map = CityMap.ready;

  @override
  void initState() {
    super.initState();
    if (_map == null) CityMap.load().then((m) => mounted ? setState(() => _map = m) : null);
  }

  @override
  void didUpdateWidget(DubaiMap old) {
    super.didUpdateWidget(old);
    if (old.center != widget.center || old.scale != widget.scale) _flyTo(widget.center, widget.scale);
  }

  @override
  void dispose() {
    _fly.dispose();
    super.dispose();
  }

  void _flyTo(Offset center, double scale) {
    if (still(context)) {
      return setState(() {
        _center = center;
        _scale = scale;
      });
    }
    final from = _center, before = _scale;
    void step() {
      final t = Curves.easeInOutCubic.transform(_fly.value);
      setState(() {
        _center = Offset.lerp(from, center, t)!;
        _scale = before * pow(scale / before, t);
      });
    }

    _fly
      ..stop()
      ..clearListeners()
      ..addListener(step)
      ..forward(from: 0);
  }

  @override
  Widget build(BuildContext context) {
    final map = _map;
    return LayoutBuilder(
      builder: (context, box) {
        final size = box.biggest, middle = size.center(Offset.zero);
        final aside = (0.05 / _scale).clamp(0.4, 1.0);
        Offset onMap(Offset p) => _center + (p - middle) / _scale;
        final body = ClipRect(
          child: Stack(
            fit: StackFit.expand,
            children: [
              RepaintBoundary(
                child: CustomPaint(painter: _MapPainter(map, _center, _scale, widget.names, App.of(context).arabic)),
              ),
              if (map != null)
                for (final pin in widget.pins)
                  Positioned(
                    left: middle.dx + (pin.at.dx - _center.dx) * _scale + pin.shift.dx * aside - pin.size.width / 2,
                    top: middle.dy + (pin.at.dy - _center.dy) * _scale + pin.shift.dy * aside - pin.size.height / 2,
                    width: pin.size.width,
                    height: pin.size.height,
                    child: pin.child,
                  ),
            ],
          ),
        );
        if (!widget.moving) {
          return widget.onTap == null
              ? body
              : GestureDetector(onTap: widget.onTap, behavior: HitTestBehavior.opaque, child: body);
        }
        return GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: widget.onTap,
          onScaleStart: (d) {
            _fly.stop();
            _startScale = _scale;
            _held = onMap(d.localFocalPoint);
          },
          onScaleUpdate: (d) => setState(() {
            _scale = (_startScale * d.scale).clamp(0.007, 1.0);
            // The place under the fingers stays under the fingers.
            final c = _held - (d.localFocalPoint - middle) / _scale;
            _center = Offset(c.dx.clamp(0, CityMap.size.width), c.dy.clamp(0, CityMap.size.height));
          }),
          child: body,
        );
      },
    );
  }
}

class _MapPainter extends CustomPainter {
  const _MapPainter(this.map, this.center, this.scale, this.names, this.arabic);

  final CityMap? map;
  final Offset center;
  final double scale;
  final bool names, arabic;

  static final _texts = <String, TextPainter>{};

  @override
  void paint(Canvas canvas, Size size) {
    canvas.drawRect(Offset.zero & size, Paint()..color = const Color(0xfff0f0ee));
    final map = this.map;
    if (map == null) return;
    final middle = size.center(Offset.zero);
    final view = Rect.fromCenter(center: center, width: size.width / scale, height: size.height / scale);
    canvas
      ..save()
      ..clipRect(Offset.zero & size)
      ..translate(middle.dx, middle.dy)
      ..scale(scale)
      ..translate(-center.dx, -center.dy);
    map.paint(canvas, view, scale);
    canvas.restore();
    if (!names) return;
    final taken = <Rect>[];
    for (final p in map.places) {
      if (!view.contains(p.at) || (p.small && scale < 0.07)) continue;
      final text = arabic && p.ar.isNotEmpty ? p.ar : p.en;
      final painter = _texts['$text${p.small}'] ??= TextPainter(
        text: TextSpan(
          text: text,
          style: TextStyle(
            fontFamily: 'Inter',
            fontFamilyFallback: const ['PlexArabic'],
            fontSize: p.small ? 10.5 : 12,
            fontWeight: p.small ? FontWeight.w500 : FontWeight.w600,
            color: Color(p.small ? 0xff7b838d : 0xff4c5663),
            shadows: const [
              Shadow(color: Colors.white, blurRadius: 3),
              Shadow(color: Colors.white, blurRadius: 3),
            ],
          ),
        ),
        textDirection: arabic && p.ar.isNotEmpty ? TextDirection.rtl : TextDirection.ltr,
        textAlign: TextAlign.center,
        maxLines: 2,
      )..layout(maxWidth: 110);
      final at = middle + (p.at - center) * scale;
      final box = Rect.fromCenter(center: at, width: painter.width + 14, height: painter.height + 10);
      if (taken.any(box.overlaps)) continue;
      taken.add(box);
      painter.paint(canvas, at - Offset(painter.width / 2, painter.height / 2));
    }
  }

  @override
  bool shouldRepaint(_MapPainter old) =>
      old.map != map || old.center != center || old.scale != scale || old.arabic != arabic;
}

/// The small text that says where the map comes from.
class MapCredit extends StatelessWidget {
  const MapCredit({super.key});

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
    decoration: BoxDecoration(color: const Color(0xccffffff), borderRadius: BorderRadius.circular(6)),
    child: const Text(
      CityMap.credit,
      textDirection: TextDirection.ltr,
      textScaler: TextScaler.noScaling,
      style: TextStyle(fontSize: 9.5, color: Hn.muted),
    ),
  );
}
