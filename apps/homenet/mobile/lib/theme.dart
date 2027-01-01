import 'dart:math';
import 'dart:ui' show lerpDouble;

import 'package:cupertino_ui/cupertino_ui.dart' show CupertinoPageTransitionsBuilder;
import 'package:material_ui/material_ui.dart';

/// Colours and shapes of HomeNet: white pages, light grey surfaces and one colour, navy, for what can be tapped. The
/// photos, the stickers and the drawings bring the other colours.
abstract final class Hn {
  static const ink = Color(0xff121417);
  static const muted = Color(0xff666c76);

  /// Surfaces: they lie on [paper].
  static const fill = Color(0xfff3f4f6);

  /// On a surface: an empty photo, the rest of a bar.
  static const shade = Color(0xffe4e6ea);

  /// The ground of every page.
  static const paper = Colors.white;
  static const line = Color(0xffdfe2e7);
  static const navy = Color(0xff003268);

  /// In drawings only: the sun and the sea.
  static const sun = Color(0xfff7a100);
  static const sea = Color(0xff0071b3);
  static const red = Color(0xffd0342c);
  static const green = Color(0xff2f7d4f);

  /// Behind what belongs to the visitor: a second button, a chosen state.
  static const sky = Color(0xffe8eff6);

  /// Behind what still has to happen, and behind what went wrong.
  static const wait = Color(0xfffff1d6);
  static const wrong = Color(0xfffde8e4);
  static const wrongInk = Color(0xff8c1f0d);
}

/// What Admin, or a member for themselves, can change.
class HnColors extends ThemeExtension<HnColors> {
  const HnColors({required this.panel, required this.action, this.radius = 16});

  /// Reads "#c8553d". The standard colours of the site, and anything that is no colour, are navy in the app.
  factory HnColors.parse(String? panel, String? action, {bool square = false}) =>
      HnColors(panel: _own(panel, Hn.sun), action: _own(action, Hn.sea), radius: square ? 4 : 16);

  static Color _own(String? v, Color site) {
    final color = _hex(v);
    return color == null || color == site ? Hn.navy : color;
  }

  final Color panel, action;

  /// Roundness of photos, tiles and buttons.
  final double radius;
  BorderRadius get round => BorderRadius.circular(radius);

  /// Roundness of a card with a photo in it.
  double get card => radius < 10 ? 4 : 24;
  Color get soft => Color.lerp(Colors.white, panel, 0.1)!;
  Color get panelInk => panel.computeLuminance() > 0.2 ? Hn.ink : Colors.white;

  static Color? _hex(String? v) =>
      v != null && RegExp(r'^#[0-9a-fA-F]{6}$').hasMatch(v) ? Color(int.parse('ff${v.substring(1)}', radix: 16)) : null;

  static HnColors of(BuildContext context) => Theme.of(context).extension<HnColors>()!;

  @override
  HnColors copyWith({Color? panel, Color? action, double? radius}) =>
      HnColors(panel: panel ?? this.panel, action: action ?? this.action, radius: radius ?? this.radius);

  @override
  HnColors lerp(HnColors? other, double t) => other == null
      ? this
      : HnColors(
          panel: Color.lerp(panel, other.panel, t)!,
          action: Color.lerp(action, other.action, t)!,
          radius: lerpDouble(radius, other.radius, t)!,
        );
}

TextStyle heading(double size) => TextStyle(
  fontFamily: 'Jakarta',
  fontFamilyFallback: const ['PlexArabic', 'Inter'],
  fontSize: size,
  fontWeight: FontWeight.w600,
  height: 1.25,
  color: Hn.ink,
);

/// Letters as close together as on the site.
const _plain = TextStyle(letterSpacing: 0);

ThemeData homeNetTheme(HnColors colors) {
  OutlineInputBorder border([BorderSide side = BorderSide.none]) =>
      OutlineInputBorder(borderRadius: BorderRadius.circular(min(colors.radius, 14)), borderSide: side);
  final shape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(min(colors.radius, 15)));
  const label = TextStyle(
    fontFamily: 'Inter',
    fontFamilyFallback: ['PlexArabic'],
    fontSize: 16,
    fontWeight: FontWeight.w600,
  );
  const slide = CupertinoPageTransitionsBuilder();
  return ThemeData(
    colorScheme: ColorScheme.fromSeed(seedColor: colors.action, primary: colors.action, surface: Colors.white),
    scaffoldBackgroundColor: Hn.paper,
    splashFactory: NoSplash.splashFactory,
    highlightColor: Colors.transparent,
    fontFamily: 'Inter',
    fontFamilyFallback: const ['PlexArabic'],
    textTheme: const TextTheme(
      titleMedium: _plain,
      titleSmall: _plain,
      bodyLarge: _plain,
      bodyMedium: _plain,
      bodySmall: _plain,
      labelLarge: _plain,
      labelMedium: _plain,
    ),
    extensions: [colors],
    // Pages slide in from the side and can be swiped away, on both kinds of phone.
    pageTransitionsTheme: const PageTransitionsTheme(
      builders: {TargetPlatform.android: slide, TargetPlatform.iOS: slide, TargetPlatform.linux: slide},
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: colors.action,
        foregroundColor: Colors.white,
        minimumSize: const Size(0, 54),
        shape: shape,
        textStyle: label,
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        foregroundColor: colors.action,
        minimumSize: const Size(0, 48),
        shape: shape,
        textStyle: label.copyWith(fontSize: 15),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Hn.fill,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      hintStyle: const TextStyle(color: Hn.muted, fontWeight: FontWeight.w400),
      border: border(),
      enabledBorder: border(),
      errorBorder: border(const BorderSide(color: Hn.red, width: 2)),
      focusedBorder: border(BorderSide(color: colors.action, width: 2)),
    ),
    sliderTheme: SliderThemeData(
      trackHeight: 8,
      activeTrackColor: colors.panel,
      inactiveTrackColor: Hn.line,
      thumbColor: colors.action,
      activeTickMarkColor: Colors.transparent,
      inactiveTickMarkColor: Colors.transparent,
      overlayShape: SliderComponentShape.noOverlay,
      padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 16),
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: Hn.ink,
      elevation: 0,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
    ),
    bottomSheetTheme: const BottomSheetThemeData(
      backgroundColor: Hn.paper,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
    ),
  );
}
