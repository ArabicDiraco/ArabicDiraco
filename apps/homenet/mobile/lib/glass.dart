import 'dart:math';
import 'dart:ui';

import 'package:flutter/physics.dart';
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import 'theme.dart';
import 'widgets.dart';

/// A pane of glass: what is behind it shows through soft and bright, and light catches its edge.
class Glass extends StatelessWidget {
  const Glass({super.key, required this.child});

  final Widget child;

  /// Colours behind the glass get stronger, so photos keep glowing through it.
  static const _vivid = ColorFilter.matrix([
    1.48, -0.43, -0.05, 0, 0, //
    -0.12, 1.17, -0.05, 0, 0, //
    -0.12, -0.43, 1.55, 0, 0, //
    0, 0, 0, 1, 0,
  ]);

  @override
  Widget build(BuildContext context) {
    // Solid for people who set their phone to more contrast.
    final solid = MediaQuery.highContrastOf(context);
    final shape = BorderRadius.circular(99);
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: shape,
        // Only around the glass, never seen through it.
        boxShadow: const [BoxShadow(color: Color(0x24001a38), blurRadius: 20, blurStyle: BlurStyle.outer)],
      ),
      child: ClipRRect(
        borderRadius: shape,
        child: BackdropFilter(
          filter: ImageFilter.compose(outer: ImageFilter.blur(sigmaX: 16, sigmaY: 16), inner: _vivid),
          child: CustomPaint(
            foregroundPainter: const _Edge(),
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [
                    Colors.white.withValues(alpha: solid ? 1 : 0.84),
                    Colors.white.withValues(alpha: solid ? 1 : 0.72),
                  ],
                ),
              ),
              child: child,
            ),
          ),
        ),
      ),
    );
  }
}

/// Light on the edge of the glass: bright at two corners, gone in between.
class _Edge extends CustomPainter {
  const _Edge();

  @override
  void paint(Canvas canvas, Size size) {
    final box = Offset.zero & size;
    canvas.drawRRect(
      RRect.fromRectAndRadius(box.deflate(0.7), Radius.circular(size.height / 2)),
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.4
        ..shader = const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xf2ffffff), Color(0x33ffffff), Color(0x33ffffff), Color(0xccffffff)],
          stops: [0, 0.35, 0.65, 1],
        ).createShader(box),
    );
  }

  @override
  bool shouldRepaint(_Edge old) => false;
}

typedef GlassTab = ({String icon, String label, int count});

/// Tabs in a bar of glass that floats over the page, with one round button next to it.
/// A drop marks the chosen tab; it can be dragged along the bar.
class GlassTabBar extends StatefulWidget {
  const GlassTabBar({
    super.key,
    required this.tabs,
    required this.chosen,
    required this.onChoose,
    required this.addLabel,
    required this.onAdd,
  });

  final List<GlassTab> tabs;
  final int chosen;
  final ValueChanged<int> onChoose;
  final String addLabel;

  /// Without it there is no round button.
  final VoidCallback? onAdd;

  static const height = 62.0;

  @override
  State<GlassTabBar> createState() => _GlassTabBarState();
}

class _GlassTabBarState extends State<GlassTabBar> with SingleTickerProviderStateMixin {
  /// Where the drop is, counted in tabs.
  late final _at = AnimationController.unbounded(vsync: this, value: widget.chosen.toDouble());
  bool _held = false;

  static final _spring = SpringDescription.withDampingRatio(mass: 1, stiffness: 420, ratio: 0.78);

  @override
  void didUpdateWidget(GlassTabBar old) {
    super.didUpdateWidget(old);
    if (old.chosen != widget.chosen) _settle(widget.chosen);
  }

  @override
  void dispose() {
    _at.dispose();
    super.dispose();
  }

  void _settle(int tab) => still(context)
      ? _at.value = tab.toDouble()
      : _at.animateWith(SpringSimulation(_spring, _at.value, tab.toDouble(), 0, snapToEnd: true));

  void _release() {
    if (!_held) return;
    setState(() => _held = false);
    final tab = _at.value.round().clamp(0, widget.tabs.length - 1);
    _settle(tab);
    if (tab != widget.chosen) widget.onChoose(tab);
  }

  @override
  Widget build(BuildContext context) {
    final colors = HnColors.of(context);
    final rtl = Directionality.of(context) == TextDirection.rtl;
    final last = widget.tabs.length - 1;
    // On phones with a bar for gestures the glass sits close to it.
    final below = max(12.0, MediaQuery.viewPaddingOf(context).bottom - 8);
    return Padding(
      padding: EdgeInsets.fromLTRB(12, 8, 12, below),
      child: Center(
        heightFactor: 1,
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 480),
          child: SizedBox(
            height: GlassTabBar.height,
            child: Row(
              spacing: 8,
              children: [
                Expanded(
                  child: Glass(
                    child: Padding(
                      padding: const EdgeInsets.all(4),
                      child: LayoutBuilder(
                        builder: (context, box) {
                          final wide = box.maxWidth / widget.tabs.length;
                          return GestureDetector(
                            onHorizontalDragStart: (_) => setState(() => _held = true),
                            onHorizontalDragUpdate: (d) {
                              final before = _at.value.round();
                              _at.value = (_at.value + (rtl ? -1 : 1) * d.primaryDelta! / wide)
                                  .clamp(0, last)
                                  .toDouble();
                              if (_at.value.round() != before) HapticFeedback.selectionClick();
                            },
                            onHorizontalDragEnd: (_) => _release(),
                            onHorizontalDragCancel: _release,
                            child: Stack(
                              children: [
                                AnimatedBuilder(
                                  animation: _at,
                                  builder: (context, _) {
                                    // The drop gets longer while it moves, like water.
                                    final stretch = min(_at.velocity.abs() * 1.1, wide * 0.28);
                                    return PositionedDirectional(
                                      start: _at.value * wide - stretch / 2,
                                      width: wide + stretch,
                                      top: 0,
                                      bottom: 0,
                                      child: AnimatedScale(
                                        scale: _held ? 1.07 : 1,
                                        duration: const Duration(milliseconds: 160),
                                        child: CustomPaint(
                                          foregroundPainter: const _Edge(),
                                          child: DecoratedBox(
                                            decoration: BoxDecoration(
                                              color: const Color(0x141c3450),
                                              borderRadius: BorderRadius.circular(99),
                                            ),
                                          ),
                                        ),
                                      ),
                                    );
                                  },
                                ),
                                Row(
                                  children: [
                                    for (final (i, tab) in widget.tabs.indexed)
                                      Expanded(
                                        child: Press(
                                          key: ValueKey('tab-${tab.icon}'),
                                          selected: i == widget.chosen,
                                          onTap: () => widget.onChoose(i),
                                          child: _Tab(tab, i == widget.chosen ? colors.action : Hn.muted),
                                        ),
                                      ),
                                  ],
                                ),
                              ],
                            ),
                          );
                        },
                      ),
                    ),
                  ),
                ),
                if (widget.onAdd != null)
                  SizedBox.square(
                    dimension: GlassTabBar.height,
                    child: Press(
                      label: widget.addLabel,
                      onTap: widget.onAdd,
                      child: DecoratedBox(
                        decoration: BoxDecoration(color: colors.panel, shape: BoxShape.circle),
                        child: Center(child: HnIcon('plus', size: 25, color: colors.panelInk)),
                      ),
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

class _Tab extends StatelessWidget {
  const _Tab(this.tab, this.color);

  final GlassTab tab;
  final Color color;

  @override
  Widget build(BuildContext context) => Column(
    mainAxisAlignment: MainAxisAlignment.center,
    spacing: 3,
    children: [
      Stack(
        clipBehavior: Clip.none,
        children: [
          HnIcon(tab.icon, size: 24, color: color),
          if (tab.count > 0) PositionedDirectional(top: -6, start: 14, child: Count(tab.count)),
        ],
      ),
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: 2),
        child: FittedBox(
          fit: BoxFit.scaleDown,
          child: Text(
            tab.label,
            maxLines: 1,
            textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.1),
            style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, height: 1.2, color: color),
          ),
        ),
      ),
    ],
  );
}
