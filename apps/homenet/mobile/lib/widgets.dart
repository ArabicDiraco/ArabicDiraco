import 'dart:math';

import 'package:material_ui/material_ui.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:url_launcher/url_launcher.dart';

import 'icons.dart';
import 'models.dart';
import 'motion.dart';
import 'screens/map.dart';
import 'screens/property.dart';
import 'state.dart';
import 'theme.dart';

export 'icons.dart';
export 'motion.dart';

/// Opens a web page, phone number or mail address outside the app.
Future<void> open(BuildContext context, String url) async {
  final problem = App.of(context).t('This cannot be opened on your phone.');
  final messenger = ScaffoldMessenger.of(context);
  var ok = false;
  try {
    ok = await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
  } catch (_) {
    // Shown below.
  }
  if (!ok) messenger.showSnackBar(SnackBar(content: Text(problem)));
}

Future<T?> go<T>(BuildContext context, Widget screen) =>
    Navigator.of(context).push(MaterialPageRoute<T>(builder: (_) => screen));

Future<void> call(BuildContext context, String phone) =>
    open(context, 'tel:${phone.replaceAll(RegExp(r'[^+\d]'), '')}');

void openHome(BuildContext context, Property p) => go<void>(context, PropertyScreen(p.id));

void say(BuildContext context, String text) => ScaffoldMessenger.of(context)
  ..hideCurrentSnackBar()
  ..showSnackBar(SnackBar(content: Text(text)));

/// A panel that comes up from the bottom, above the keyboard.
Future<T?> sheet<T>(BuildContext context, WidgetBuilder builder) => showModalBottomSheet<T>(
  context: context,
  isScrollControlled: true,
  useSafeArea: true,
  builder: (context) => Padding(
    padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
    child: SafeArea(
      top: false,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 44,
            height: 5,
            margin: const EdgeInsets.only(top: 10, bottom: 6),
            decoration: BoxDecoration(color: Hn.line, borderRadius: BorderRadius.circular(9)),
          ),
          Flexible(
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(20, 10, 20, 20),
              child: Center(
                child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 620), child: builder(context)),
              ),
            ),
          ),
        ],
      ),
    ),
  ),
);

/// Asks before something that cannot be undone.
Future<bool> sure(BuildContext context, {required String sticker, required String text, required String yes}) async {
  final state = App.of(context);
  return await sheet<bool>(
        context,
        (context) => Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: 14,
          children: [
            Center(child: Sticker(sticker, size: 72)),
            Text(text, textAlign: TextAlign.center, style: const TextStyle(fontSize: 16, height: 1.45)),
            const SizedBox(height: 2),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: Hn.red),
              onPressed: () => Navigator.pop(context, true),
              child: Text(yes),
            ),
            TextButton(onPressed: () => Navigator.pop(context, false), child: Text(state.t('Cancel'))),
          ],
        ),
      ) ??
      false;
}

/// A picture from the site. Drawings are SVG, photos are not.
class Photo extends StatelessWidget {
  const Photo(this.src, {super.key, this.width, this.height, this.label});

  final String? src;
  final double? width, height;
  final String? label;

  @override
  Widget build(BuildContext context) {
    final empty = Container(
      width: width,
      height: height,
      color: Hn.shade,
      alignment: Alignment.center,
      child: const HnIcon('home', color: Colors.white, size: 34),
    );
    final link = src ?? '';
    if (link.isEmpty) return empty;
    // The drawing of the site is made with CSS, which the app does not read; it brings its own picture of it.
    if (link.contains('/hero-neighborhood') && link.endsWith('.svg')) {
      return Image.asset(
        'assets/scene/neighborhood.webp',
        width: width,
        height: height,
        fit: BoxFit.cover,
        alignment: Alignment.bottomCenter,
        excludeFromSemantics: true,
      );
    }
    final url = link.startsWith('/') ? '$site$link' : link;
    if (url.endsWith('.svg')) {
      return SvgPicture.network(
        url,
        width: width,
        height: height,
        fit: BoxFit.cover,
        semanticsLabel: label,
        placeholderBuilder: (_) => empty,
        errorBuilder: (_, _, _) => empty,
      );
    }
    return Image.network(
      url,
      width: width,
      height: height,
      fit: BoxFit.cover,
      semanticLabel: label,
      frameBuilder: (context, child, frame, now) => now || still(context)
          ? child
          : Stack(
              fit: StackFit.passthrough,
              children: [
                if (frame == null) empty,
                AnimatedOpacity(
                  opacity: frame == null ? 0 : 1,
                  duration: const Duration(milliseconds: 260),
                  child: child,
                ),
              ],
            ),
      errorBuilder: (_, _, _) => empty,
    );
  }
}

class Avatar extends StatelessWidget {
  const Avatar(this.src, {super.key, this.size = 56});

  final String src;
  final double size;

  @override
  Widget build(BuildContext context) => ClipOval(
    child: Photo(src, width: size, height: size),
  );
}

/// A flat coloured area.
class Tile extends StatelessWidget {
  const Tile({
    super.key,
    required this.child,
    this.onTap,
    this.color = Hn.fill,
    this.padding = const EdgeInsets.all(18),
  });

  final Widget child;
  final VoidCallback? onTap;
  final Color color;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) {
    final box = Container(
      clipBehavior: Clip.antiAlias,
      padding: padding,
      decoration: BoxDecoration(color: color, borderRadius: HnColors.of(context).round),
      child: child,
    );
    return onTap == null ? box : Press(onTap: onTap, child: box);
  }
}

/// Lines that belong together, on one surface.
class Group extends StatelessWidget {
  const Group(this.children, {super.key});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Tile(
    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 7),
    child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children),
  );
}

/// Sticker, title and an arrow; the way to another page.
class Line extends StatelessWidget {
  const Line({super.key, required this.sticker, required this.title, this.text, this.count = 0, required this.onTap});

  final String sticker, title;
  final String? text;

  /// Something new, shown as a number.
  final int count;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Press(
    onTap: onTap,
    child: Padding(
      padding: const EdgeInsets.symmetric(vertical: 9),
      child: Row(
        spacing: 14,
        children: [
          Sticker(sticker, size: 34),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: 2,
              children: [
                Text(title, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 16)),
                if (text != null) Text(text!, style: const TextStyle(color: Hn.muted, fontSize: 13)),
              ],
            ),
          ),
          if (count > 0) Count(count),
          const HnIcon('next', size: 16, color: Hn.muted),
        ],
      ),
    ),
  );
}

class Count extends StatelessWidget {
  const Count(this.n, {super.key});

  final int n;

  @override
  Widget build(BuildContext context) => Container(
    constraints: const BoxConstraints(minWidth: 20),
    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
    decoration: BoxDecoration(color: Hn.red, borderRadius: BorderRadius.circular(99)),
    child: Text(
      n > 99 ? '99+' : '$n',
      textAlign: TextAlign.center,
      textScaler: TextScaler.noScaling,
      style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w700, height: 1.3),
    ),
  );
}

/// Round button with one icon.
class RoundButton extends StatelessWidget {
  const RoundButton(
    this.icon, {
    super.key,
    required this.label,
    required this.onTap,
    this.color = Hn.fill,
    this.ink = Hn.ink,
  });

  final String icon, label;
  final VoidCallback? onTap;
  final Color color, ink;

  @override
  Widget build(BuildContext context) => Press(
    label: label,
    onTap: onTap,
    child: Container(
      width: 44,
      height: 44,
      alignment: Alignment.center,
      decoration: BoxDecoration(color: color, shape: BoxShape.circle),
      child: HnIcon(icon, size: 20, color: ink),
    ),
  );
}

/// Choices next to each other; the chosen one is filled.
class Choices<T> extends StatelessWidget {
  const Choices({
    super.key,
    required this.options,
    required this.value,
    required this.onPick,
    this.scroll = false,
    this.color,
  });

  final Map<T, String> options;
  final T value;
  final ValueChanged<T> onPick;

  /// One line that scrolls to the side, in place of several lines.
  final bool scroll;

  /// Behind the choices that are not chosen.
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final chips = [
      for (final o in options.entries)
        Press(
          selected: o.key == value,
          onTap: () => onPick(o.key),
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 180),
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 11),
            decoration: BoxDecoration(
              color: o.key == value ? Hn.navy : (color ?? Hn.fill),
              borderRadius: BorderRadius.circular(HnColors.of(context).radius < 10 ? 4 : 99),
            ),
            child: Text(
              o.value,
              style: TextStyle(
                fontWeight: FontWeight.w600,
                fontSize: 14,
                color: o.key == value ? Colors.white : Hn.ink,
              ),
            ),
          ),
        ),
    ];
    return scroll
        ? SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            clipBehavior: Clip.none,
            child: Row(spacing: 8, children: chips),
          )
        : Wrap(spacing: 8, runSpacing: 8, children: chips);
  }
}

/// A name above a field.
class Labelled extends StatelessWidget {
  const Labelled(this.label, this.child, {super.key});

  final String label;
  final Widget child;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    spacing: 8,
    children: [
      Text(label, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
      child,
    ],
  );
}

/// Words that a person wrote may be in another language than the app. Every line then reads in its own direction, so the
/// full stop of an English sentence does not end up in front of it on an Arabic page.
String written(String text) =>
    text.split('\n').map((line) => line.trim().isEmpty ? line : '\u2068$line\u2069').join('\n');

/// What went wrong, above a button.
class Problem extends StatelessWidget {
  const Problem(this.text, {super.key});

  final String? text;

  @override
  Widget build(BuildContext context) => AnimatedSize(
    duration: const Duration(milliseconds: 200),
    child: text == null
        ? const SizedBox(width: double.infinity)
        : Semantics(
            liveRegion: true,
            child: Container(
              width: double.infinity,
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(color: Hn.wrong, borderRadius: HnColors.of(context).round),
              child: Text(text!, style: const TextStyle(color: Hn.wrongInk, height: 1.4)),
            ),
          ),
  );
}

class Tag extends StatelessWidget {
  const Tag(this.text, {super.key, this.background = Colors.white, this.color = Hn.ink});

  const Tag.example(this.text, {super.key}) : background = const Color(0xf2ffffff), color = Hn.muted;

  final String text;
  final Color background, color;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
    decoration: BoxDecoration(color: background, borderRadius: BorderRadius.circular(99)),
    child: Text(
      text,
      style: TextStyle(color: color, fontSize: 12, fontWeight: FontWeight.w600),
    ),
  );
}

class SectionTitle extends StatelessWidget {
  const SectionTitle(this.title, {super.key, this.sub, this.action, this.onAction});

  final String title;
  final String? sub, action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 34, bottom: 14),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: 4,
            children: [
              Semantics(header: true, child: Text(title, style: heading(22))),
              if (sub != null) Text(sub!, style: const TextStyle(color: Hn.muted, fontSize: 14)),
            ],
          ),
        ),
        if (action != null)
          Press(
            onTap: onAction,
            child: Padding(
              padding: const EdgeInsetsDirectional.fromSTEB(12, 12, 0, 12),
              child: Text(
                action!,
                style: TextStyle(color: HnColors.of(context).action, fontWeight: FontWeight.w600),
              ),
            ),
          ),
      ],
    ),
  );
}

/// Fills when a home is saved.
class HeartButton extends StatefulWidget {
  const HeartButton(this.property, {super.key, this.color = Colors.white});

  final Property property;
  final Color color;

  @override
  State<HeartButton> createState() => _HeartButtonState();
}

class _HeartButtonState extends State<HeartButton> with SingleTickerProviderStateMixin {
  late final _jump = AnimationController(vsync: this, duration: const Duration(milliseconds: 300));

  @override
  void dispose() {
    _jump.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final on = state.saved.contains(widget.property.id);
    return Press(
      label: state.t(on ? 'Remove from wishlist' : 'Save to wishlist'),
      onTap: () {
        if (!on && !still(context)) _jump.forward(from: 0);
        state.toggleSaved(widget.property.id);
      },
      child: SizedBox.square(
        dimension: 44,
        child: AnimatedBuilder(
          animation: _jump,
          builder: (context, _) {
            final t = _jump.value;
            return Stack(
              alignment: Alignment.center,
              clipBehavior: Clip.none,
              children: [
                DecoratedBox(
                  decoration: BoxDecoration(color: widget.color, shape: BoxShape.circle),
                  child: const SizedBox.expand(),
                ),
                Transform.scale(
                  scale: _jump.isAnimating ? 0.8 + 0.2 * Curves.easeOutBack.transform(t) : 1,
                  child: HnIcon(on ? 'heart' : 'heartline', color: on ? Hn.red : Hn.ink),
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}

/// Photos to swipe through, with dots.
class Photos extends StatefulWidget {
  const Photos(this.images, {super.key, this.controller, this.onPage, this.dots = 12, this.onTap, this.label});

  final List<String> images;
  final PageController? controller;
  final ValueChanged<int>? onPage;

  /// Space under the dots.
  final double dots;
  final ValueChanged<int>? onTap;
  final String Function(int i)? label;

  @override
  State<Photos> createState() => _PhotosState();
}

class _PhotosState extends State<Photos> {
  late int _at = widget.controller?.initialPage ?? 0;

  @override
  Widget build(BuildContext context) {
    final images = widget.images.isEmpty ? const [''] : widget.images;
    return Stack(
      fit: StackFit.expand,
      children: [
        PageView.builder(
          controller: widget.controller,
          physics: images.length == 1 ? const NeverScrollableScrollPhysics() : null,
          itemCount: images.length,
          onPageChanged: (i) {
            setState(() => _at = i);
            widget.onPage?.call(i);
          },
          itemBuilder: (context, i) {
            final photo = SizedBox.expand(child: Photo(images[i], label: widget.label?.call(i)));
            return widget.onTap == null ? photo : GestureDetector(onTap: () => widget.onTap!(i), child: photo);
          },
        ),
        if (images.length > 1)
          Positioned(
            left: 0,
            right: 0,
            bottom: widget.dots,
            child: ExcludeSemantics(
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                spacing: 5,
                children: [
                  for (var i = 0; i < min(images.length, 8); i++)
                    AnimatedContainer(
                      duration: const Duration(milliseconds: 200),
                      width: i == min(_at, 7) ? 18 : 6,
                      height: 6,
                      decoration: BoxDecoration(
                        color: i == min(_at, 7) ? Colors.white : const Color(0xa6ffffff),
                        borderRadius: BorderRadius.circular(9),
                      ),
                    ),
                ],
              ),
            ),
          ),
      ],
    );
  }
}

/// A home without a box around it: photos to swipe through, and the words under them. [from] names the list, so the photo
/// can fly to the page of the home.
class PropertyCard extends StatefulWidget {
  const PropertyCard(this.property, {super.key, this.from, this.wide = false});

  final Property property;
  final String? from;

  /// In a row that scrolls to the side; there the photo stays the same.
  final bool wide;

  @override
  State<PropertyCard> createState() => _PropertyCardState();
}

class _PropertyCardState extends State<PropertyCard> {
  int _photo = 0;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final p = widget.property, wide = widget.wide;
    final tag = widget.from == null ? null : '${widget.from}-${p.id}';
    final photo = wide
        ? SizedBox.expand(child: Photo(p.images.firstOrNull))
        : Photos(p.images, onPage: (i) => _photo = i);
    return Padding(
      padding: EdgeInsets.only(bottom: wide ? 0 : 30),
      child: Press(
        onTap: () => go<void>(context, PropertyScreen(p.id, hero: tag, photo: _photo)),
        child: ColoredBox(
          // Also the space between the words can be tapped.
          color: Hn.paper,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              AspectRatio(
                aspectRatio: wide ? 4 / 3 : 1.18,
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(HnColors.of(context).card),
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      tag == null ? photo : Hero(tag: tag, child: photo),
                      PositionedDirectional(top: 14, start: 14, end: 66, child: PropertyTags(p, onPhoto: true)),
                      PositionedDirectional(top: 10, end: 10, child: HeartButton(p)),
                    ],
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(4, 13, 4, 0),
                child: Row(
                  spacing: 12,
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(state.price(p), style: heading(wide ? 19 : 22)),
                          const SizedBox(height: 3),
                          Text(
                            p.title,
                            maxLines: wide ? 1 : 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontWeight: FontWeight.w500, fontSize: 15.5),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            state.place(p),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(color: Hn.muted, fontSize: 14),
                          ),
                          const SizedBox(height: 10),
                          Specs(p),
                        ],
                      ),
                    ),
                    if (state.has('map') && !wide) MapThumb(p, side: 72),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Beds, baths and size with their icons.
class Specs extends StatelessWidget {
  const Specs(this.property, {super.key});

  final Property property;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final p = property;
    Widget item(String icon, String text, String label) => Semantics(
      label: label,
      excludeSemantics: true,
      child: Row(
        mainAxisSize: MainAxisSize.min,
        spacing: 6,
        children: [
          HnIcon(icon, size: 17, color: Hn.muted),
          Text(text, style: const TextStyle(fontWeight: FontWeight.w500, fontSize: 14)),
        ],
      ),
    );
    return Wrap(
      spacing: 16,
      runSpacing: 4,
      children: [
        if (p.bedrooms > 0) item('bed', '${p.bedrooms}', state.count('bed', p.bedrooms)),
        if (p.bathrooms > 0) item('bath', '${p.bathrooms}', state.count('bath', p.bathrooms)),
        if (p.areaSqft > 0)
          item('size', state.t('{n} m²', {'n': state.number((p.areaSqft * 0.092903).round())}), sizeText(state, p)),
      ],
    );
  }
}

String sizeText(AppState state, Property p) =>
    state.t('{sqm} m² ({sqft} sq ft)', {'sqm': (p.areaSqft * 0.092903).round(), 'sqft': state.number(p.areaSqft)});

String capital(String text) => text.isEmpty ? text : text[0].toUpperCase() + text.substring(1);

class PropertyTags extends StatelessWidget {
  const PropertyTags(this.property, {super.key, this.onPhoto = false});

  final Property property;
  final bool onPhoto;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    return Wrap(
      spacing: 6,
      runSpacing: 6,
      children: [
        Tag(
          '${state.t(property.isRent ? 'For rent' : 'For sale')} · ${capital(state.t(property.category))}',
          background: onPhoto ? const Color(0xf2ffffff) : Hn.fill,
        ),
        if (property.example) Tag.example(state.t('Example')),
      ],
    );
  }
}

/// Sticker, title and text, for pages that are empty or could not load.
class Message extends StatelessWidget {
  const Message({
    super.key,
    required this.sticker,
    required this.title,
    required this.text,
    this.action,
    this.onAction,
  });

  final String sticker, title, text;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) => Center(
    child: SingleChildScrollView(
      padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 48),
      child: Column(
        spacing: 12,
        children: [
          Sticker(sticker, size: 96, loop: true),
          Text(title, style: heading(22), textAlign: TextAlign.center),
          Text(
            text,
            textAlign: TextAlign.center,
            style: const TextStyle(color: Hn.muted, height: 1.5),
          ),
          if (action != null)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: FilledButton(
                style: FilledButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 28)),
                onPressed: onAction,
                child: Text(action!),
              ),
            ),
        ],
      ),
    ),
  );
}

/// One line of a table: name on one side, value on the other.
class Fact extends StatelessWidget {
  const Fact(this.name, this.value, {super.key, this.note});

  final String name, value;
  final String? note;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(vertical: 9),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      spacing: 12,
      children: [
        Expanded(
          child: Text(name, style: const TextStyle(color: Hn.muted)),
        ),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(value, style: const TextStyle(fontWeight: FontWeight.w500)),
              if (note != null) Text(note!, style: const TextStyle(color: Hn.muted, fontSize: 12)),
            ],
          ),
        ),
      ],
    ),
  );
}

/// The note above made-up content.
class ExampleNote extends StatelessWidget {
  const ExampleNote(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: const EdgeInsets.all(14),
    margin: const EdgeInsets.only(bottom: 16),
    decoration: BoxDecoration(color: Hn.fill, borderRadius: HnColors.of(context).round),
    child: Text(text, style: const TextStyle(color: Hn.muted, height: 1.45, fontSize: 13)),
  );
}

/// Link inside a page.
class LinkText extends StatelessWidget {
  const LinkText(this.text, this.onTap, {super.key});

  final String text;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final color = HnColors.of(context).action;
    return Semantics(
      link: true,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 10),
          child: Text(
            text,
            style: TextStyle(color: color, fontWeight: FontWeight.w600),
          ),
        ),
      ),
    );
  }
}

class LogoPicture extends StatelessWidget {
  const LogoPicture(this.lang, {super.key, this.color});

  final String lang;

  /// One colour for the whole logo, on a dark picture.
  final Color? color;

  @override
  Widget build(BuildContext context) => SvgPicture.asset(
    'assets/logo/$lang.svg',
    height: lang == 'ar' ? 36 : 26,
    semanticsLabel: 'HomeNet',
    colorFilter: color == null ? null : ColorFilter.mode(color!, BlendMode.srcIn),
  );
}
