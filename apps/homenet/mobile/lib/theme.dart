import 'package:material_ui/material_ui.dart';

/// Colours and shapes of the HomeNet site.
abstract final class Hn {
  static const ink = Color(0xff121417);
  static const muted = Color(0xff6b7079);
  static const fill = Color(0xfff4f4f6);
  static const line = Color(0xffebecef);
  static const cardLine = Color(0xffeeeef1);
  static const navy = Color(0xff003268);
  static const example = Color(0xffffe3ae);
  static const radius = 14.0;
  static const shadow = [
    BoxShadow(color: Color(0x0a101218), blurRadius: 2, offset: Offset(0, 1)),
    BoxShadow(color: Color(0x0f101218), blurRadius: 24, offset: Offset(0, 8)),
  ];
}

/// The two colours that Admin can change.
class HnColors extends ThemeExtension<HnColors> {
  const HnColors({required this.panel, required this.action});

  /// Reads "#f7a100"; anything else gives the standard colours.
  factory HnColors.parse(String? panel, String? action) =>
      HnColors(panel: _hex(panel) ?? const Color(0xfff7a100), action: _hex(action) ?? const Color(0xff0071b3));

  final Color panel, action;
  Color get soft => Color.lerp(Colors.white, panel, 0.16)!;
  Color get panelInk => panel.computeLuminance() > 0.2 ? Hn.ink : Colors.white;

  static Color? _hex(String? v) =>
      v != null && RegExp(r'^#[0-9a-fA-F]{6}$').hasMatch(v) ? Color(int.parse('ff${v.substring(1)}', radix: 16)) : null;

  static HnColors of(BuildContext context) => Theme.of(context).extension<HnColors>()!;

  @override
  HnColors copyWith({Color? panel, Color? action}) =>
      HnColors(panel: panel ?? this.panel, action: action ?? this.action);

  @override
  HnColors lerp(HnColors? other, double t) => other == null
      ? this
      : HnColors(panel: Color.lerp(panel, other.panel, t)!, action: Color.lerp(action, other.action, t)!);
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
  OutlineInputBorder border(Color color, [double width = 1]) => OutlineInputBorder(
    borderRadius: BorderRadius.circular(8),
    borderSide: BorderSide(color: color, width: width),
  );
  final shape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(10));
  const label = TextStyle(
    fontFamily: 'Inter',
    fontFamilyFallback: ['PlexArabic'],
    fontSize: 15,
    fontWeight: FontWeight.w600,
  );
  return ThemeData(
    colorScheme: ColorScheme.fromSeed(seedColor: colors.action, primary: colors.action, surface: Colors.white),
    scaffoldBackgroundColor: Colors.white,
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
    appBarTheme: AppBarTheme(
      backgroundColor: Colors.white,
      surfaceTintColor: Colors.transparent,
      foregroundColor: Hn.ink,
      titleTextStyle: heading(18),
      shape: const Border(bottom: BorderSide(color: Hn.line)),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: colors.action,
        foregroundColor: Colors.white,
        minimumSize: const Size(0, 48),
        shape: shape,
        textStyle: label,
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: colors.action,
        side: BorderSide(color: colors.action),
        minimumSize: const Size(0, 48),
        shape: shape,
        textStyle: label,
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
      hintStyle: const TextStyle(color: Hn.muted, fontWeight: FontWeight.w400),
      border: border(const Color(0x24121417)),
      enabledBorder: border(const Color(0x24121417)),
      focusedBorder: border(colors.action, 2),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: Colors.white,
      surfaceTintColor: Colors.transparent,
      indicatorColor: colors.soft,
      height: 68,
      labelTextStyle: WidgetStateProperty.resolveWith((states) {
        final on = states.contains(WidgetState.selected);
        return TextStyle(
          fontSize: 12,
          fontWeight: on ? FontWeight.w600 : FontWeight.w500,
          color: on ? Hn.ink : Hn.muted,
        );
      }),
    ),
  );
}
