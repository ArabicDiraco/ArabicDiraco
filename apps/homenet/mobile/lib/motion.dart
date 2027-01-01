import 'dart:math';

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_svg/flutter_svg.dart';

/// Movement in the app. Everything stands still for people who switched animations off on their phone.
bool still(BuildContext context) => MediaQuery.disableAnimationsOf(context);

typedef _Part = ({String svg, String kind, List<double> n});

final _stickers = <String, List<_Part>>{};

/// Reads the sticker pack once, so a sticker is there in the first frame.
Future<void> loadStickers() async {
  final manifest = await AssetManifest.loadFromAssetBundle(rootBundle);
  await Future.wait([
    for (final path in manifest.listAssets().where((a) => a.startsWith('assets/stickers/')))
      rootBundle.loadString(path).then((svg) => _stickers[path.split('/').last.split('.').first] = _parts(svg)),
  ]);
}

/// Splits a drawing at its marks. `<!--swing 48 16 9-->…<!--/-->` is a part that swings 9° around 48,16.
List<_Part> _parts(String svg) {
  final open = svg.substring(0, svg.indexOf('>') + 1);
  final body = svg.substring(open.length, svg.lastIndexOf('</svg>'));
  final parts = <_Part>[];
  void add(String inner, [String move = '']) {
    if (inner.trim().isEmpty) return;
    final words = move.split(' ');
    parts.add((svg: '$open$inner</svg>', kind: words.first, n: words.skip(1).map(double.parse).toList()));
  }

  var at = 0;
  for (final m in RegExp('<!--([^/].*?)-->(.*?)<!--/-->', dotAll: true).allMatches(body)) {
    add(body.substring(at, m.start));
    add(m[2]!, m[1]!);
    at = m.end;
  }
  add(body.substring(at));
  return parts;
}

/// A sticker of HomeNet's own pack. Its parts move once when it appears, or slowly all the time with [loop].
class Sticker extends StatefulWidget {
  const Sticker(this.name, {super.key, this.size = 52, this.loop = false});

  final String name;
  final double size;
  final bool loop;

  @override
  State<Sticker> createState() => _StickerState();
}

class _StickerState extends State<Sticker> with SingleTickerProviderStateMixin {
  late final _time = AnimationController(
    vsync: this,
    duration: Duration(milliseconds: widget.loop ? 3600 : 1500),
  );
  bool _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started || still(context)) return;
    _started = true;
    _time.repeat(count: widget.loop ? null : 1);
  }

  @override
  void dispose() {
    _time.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final size = widget.size, unit = size / 96;
    final parts = _stickers[widget.name] ?? _stickers['home'] ?? const [];
    return ExcludeSemantics(
      child: RepaintBoundary(
        child: SizedBox.square(
          dimension: size,
          child: Stack(
            children: [
              for (final p in parts)
                if (p.kind.isEmpty)
                  SvgPicture.string(p.svg, width: size, height: size)
                else
                  AnimatedBuilder(
                    animation: _time,
                    builder: (_, child) => _move(p, unit, child!),
                    child: SvgPicture.string(p.svg, width: size, height: size),
                  ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _move(_Part p, double unit, Widget child) {
    final turn = _time.value * 2 * pi;
    // Half of what the drawing allows keeps it calm.
    final wave = sin(turn) / 2, rise = (1 - cos(turn)) / 4;
    final n = p.n;
    Widget around(Matrix4 m) => Transform(transform: m, origin: Offset(n[0] * unit, n[1] * unit), child: child);
    return switch (p.kind) {
      'swing' => around(Matrix4.rotationZ(wave * n[2] * pi / 180)),
      'pop' => around(Matrix4.diagonal3Values(1 + rise * (n[2] - 1), 1 + rise * (n[2] - 1), 1)),
      'squash' => around(Matrix4.diagonal3Values(1 - rise * (1 - n[2]), 1, 1)),
      'bob' => Transform.translate(offset: Offset(n[0], n[1]) * rise * unit, child: child),
      'blink' => Opacity(opacity: 1 - rise * 0.8, child: child),
      _ => child,
    };
  }
}

/// Gets a little smaller under the finger.
class Press extends StatefulWidget {
  const Press({super.key, required this.child, required this.onTap, this.label, this.selected});

  final Widget child;
  final VoidCallback? onTap;
  final String? label;
  final bool? selected;

  @override
  State<Press> createState() => _PressState();
}

class _PressState extends State<Press> {
  bool _down = false;

  void _set(bool down) {
    if (mounted && widget.onTap != null) setState(() => _down = down);
  }

  @override
  Widget build(BuildContext context) => Semantics(
    button: widget.onTap != null,
    label: widget.label,
    selected: widget.selected,
    child: GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTapDown: (_) => _set(true),
      onTapCancel: () => _set(false),
      onTapUp: (_) => _set(false),
      onTap: widget.onTap == null
          ? null
          : () {
              HapticFeedback.selectionClick();
              widget.onTap!();
            },
      child: AnimatedScale(
        scale: _down ? 0.98 : 1,
        duration: Duration(milliseconds: _down ? 70 : 220),
        curve: _down ? Curves.easeOut : Curves.easeOut,
        child: widget.child,
      ),
    ),
  );
}

/// Slides up into place; parts further down follow a little later.
class Appear extends StatelessWidget {
  const Appear({super.key, this.place = 0, required this.child});

  final int place;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    if (still(context)) return child;
    final wait = min(place, 8) * 55, total = 420 + wait;
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: 1),
      duration: Duration(milliseconds: total),
      curve: Interval(wait / total, 1, curve: Curves.easeOutCubic),
      builder: (_, t, child) => Opacity(
        opacity: t,
        child: Transform.translate(offset: Offset(0, 12 * (1 - t)), child: child),
      ),
      child: child,
    );
  }
}

/// Grey shapes with a light passing over them, while something loads.
class Shimmer extends StatefulWidget {
  const Shimmer({super.key, required this.child});

  final Widget child;

  @override
  State<Shimmer> createState() => _ShimmerState();
}

class _ShimmerState extends State<Shimmer> with SingleTickerProviderStateMixin {
  late final _time = AnimationController(vsync: this, duration: const Duration(milliseconds: 1300));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    still(context) ? _time.stop() : _time.repeat();
  }

  @override
  void dispose() {
    _time.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: _time,
    child: widget.child,
    builder: (_, child) => ShaderMask(
      blendMode: BlendMode.srcATop,
      shaderCallback: (box) => LinearGradient(
        begin: Alignment(-2 + 4 * _time.value - 0.6, 0),
        end: Alignment(-2 + 4 * _time.value + 0.6, 0),
        colors: const [Color(0xffeff1f4), Color(0xfffafbfc), Color(0xffeff1f4)],
      ).createShader(box),
      child: child,
    ),
  );
}
