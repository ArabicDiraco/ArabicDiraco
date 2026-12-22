import 'package:material_ui/material_ui.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:url_launcher/url_launcher.dart';

import 'models.dart';
import 'screens/property.dart';
import 'state.dart';
import 'theme.dart';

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

void go(BuildContext context, Widget screen) =>
    Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => screen));

/// HomeNet's own outline icons, the same drawings as on the site.
class HnIcon extends StatelessWidget {
  const HnIcon(this.name, {super.key, this.size = 20, this.color = Hn.ink, this.solid = false});

  final String name;
  final double size;
  final Color color;
  final bool solid;

  static const _paths = {
    'home': '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4Z"/>',
    'pin':
        '<path d="M12 21.5C8.2 17.6 5 14 5 10a7 7 0 0 1 14 0c0 4-3.2 7.6-7 11.5Z"/><circle cx="12" cy="10" r="2.6"/>',
    'heart': '<path d="M12 20.5C7 16.5 3 13 3 8.7A4.7 4.7 0 0 1 12 6.8a4.7 4.7 0 0 1 9 1.9c0 4.3-4 7.8-9 11.8Z"/>',
    'person': '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c0-4.5 3-7 7.5-7s7.5 2.5 7.5 7"/>',
    'chart': '<path d="M4 4v16h16M8 16v-3M12.5 16V9M17 16V6"/>',
    'menu': '<path d="M4 7h16M4 12h16M4 17h16"/>',
    'link': '<path d="M10 7H7a5 5 0 0 0 0 10h3M14 7h3a5 5 0 0 1 0 10h-3M9 12h6"/>',
  };

  @override
  Widget build(BuildContext context) => SvgPicture.string(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${solid ? '#000' : 'none'}" stroke="#000" '
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${_paths[name]}</svg>',
    width: size,
    height: size,
    colorFilter: ColorFilter.mode(color, BlendMode.srcIn),
  );
}

class Sticker extends StatelessWidget {
  const Sticker(this.name, {super.key, this.size = 52});

  static const _names = {'advisor', 'mortgage', 'saved', 'market', 'lost', 'offline', 'signin', 'broken', 'locked'};

  final String name;
  final double size;

  @override
  Widget build(BuildContext context) =>
      SvgPicture.asset('assets/stickers/${_names.contains(name) ? name : 'advisor'}.svg', width: size, height: size);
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
      color: Hn.fill,
      alignment: Alignment.center,
      child: const HnIcon('home', color: Hn.muted, size: 28),
    );
    final link = src ?? '';
    if (link.isEmpty) return empty;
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
      loadingBuilder: (_, child, progress) => progress == null ? child : empty,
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

/// White card with the soft shadow of the site.
class HnCard extends StatelessWidget {
  const HnCard({super.key, required this.child, this.onTap, this.padding = const EdgeInsets.all(16)});

  final Widget child;
  final VoidCallback? onTap;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(borderRadius: BorderRadius.circular(Hn.radius), boxShadow: Hn.shadow),
    child: Material(
      color: Colors.white,
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Hn.radius),
        side: const BorderSide(color: Hn.cardLine),
      ),
      child: InkWell(
        onTap: onTap,
        child: Padding(padding: padding, child: child),
      ),
    ),
  );
}

class Tag extends StatelessWidget {
  const Tag(this.text, {super.key, this.background = Colors.white, this.color = Hn.ink});

  const Tag.example(this.text, {super.key}) : background = Hn.example, color = const Color(0xff14213a);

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
    padding: const EdgeInsets.only(top: 32, bottom: 14),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: 4,
            children: [
              Semantics(header: true, child: Text(title, style: heading(21))),
              if (sub != null) Text(sub!, style: const TextStyle(color: Hn.muted, fontSize: 14)),
            ],
          ),
        ),
        if (action != null) TextButton(onPressed: onAction, child: Text(action!)),
      ],
    ),
  );
}

class HeartButton extends StatelessWidget {
  const HeartButton(this.property, {super.key});

  final Property property;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final on = state.saved.contains(property.id);
    return IconButton(
      tooltip: state.t(on ? 'Remove from wishlist' : 'Save to wishlist'),
      style: IconButton.styleFrom(backgroundColor: Colors.white, elevation: 2, shadowColor: Colors.black26),
      onPressed: () => state.toggleSaved(property.id),
      icon: HnIcon('heart', solid: on, color: on ? const Color(0xffe11d48) : Hn.ink),
    );
  }
}

class PropertyCard extends StatelessWidget {
  const PropertyCard(this.property, {super.key});

  final Property property;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final action = HnColors.of(context).action;
    final p = property;
    final agent = state.data?.agent(p.agentId);
    final from = agent != null
        ? (agent.agency.isEmpty ? agent.name : agent.agency)
        : (p.ownerId != null ? state.t('Private seller') : null);
    return Padding(
      padding: const EdgeInsets.only(bottom: 20),
      child: HnCard(
        padding: EdgeInsets.zero,
        onTap: () => go(context, PropertyScreen(p.id)),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Stack(
              children: [
                AspectRatio(aspectRatio: 16 / 10, child: Photo(p.images.firstOrNull)),
                PositionedDirectional(top: 12, start: 12, end: 64, child: PropertyTags(p, onPhoto: true)),
                PositionedDirectional(top: 6, end: 6, child: HeartButton(p)),
              ],
            ),
            Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                spacing: 5,
                children: [
                  Text(p.title, style: heading(17).copyWith(color: action)),
                  Text(state.place(p), style: const TextStyle(color: Hn.muted)),
                  Text(state.price(p), style: heading(18)),
                  Text(specs(state, p), style: const TextStyle(color: Hn.muted, fontSize: 13)),
                  if (from != null) ...[
                    const Divider(color: Hn.line, height: 14),
                    Text(
                      from,
                      style: TextStyle(color: action, fontWeight: FontWeight.w500, fontSize: 13),
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

String sizeText(AppState state, Property p) =>
    state.t('{sqm} m² ({sqft} sq ft)', {'sqm': (p.areaSqft * 0.092903).round(), 'sqft': state.number(p.areaSqft)});

String specs(AppState state, Property p) => [
  sizeText(state, p),
  if (p.bedrooms > 0) state.count('bed', p.bedrooms),
  state.count('bath', p.bathrooms),
].join(' · ');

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
          state.t(property.isRent ? 'For rent' : 'For sale'),
          background: const Color(0xd6121417),
          color: Colors.white,
        ),
        if (property.example) Tag.example(state.t('Example')),
        Tag(capital(state.t(property.category)), background: onPhoto ? Colors.white : Hn.fill),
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
          Sticker(sticker, size: 112),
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
                style: FilledButton.styleFrom(
                  backgroundColor: Hn.ink,
                  padding: const EdgeInsets.symmetric(horizontal: 24),
                ),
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
    padding: const EdgeInsets.symmetric(vertical: 11),
    decoration: const BoxDecoration(
      border: Border(bottom: BorderSide(color: Hn.line)),
    ),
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

/// The amber note above made-up content.
class ExampleNote extends StatelessWidget {
  const ExampleNote(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: const EdgeInsets.all(14),
    margin: const EdgeInsets.only(bottom: 16),
    decoration: BoxDecoration(color: const Color(0xfffff1d6), borderRadius: BorderRadius.circular(10)),
    child: Text(text, style: const TextStyle(color: Color(0xff14213a), height: 1.45)),
  );
}

/// Underlined link inside a page.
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
            style: TextStyle(color: color, decoration: TextDecoration.underline, decorationColor: color),
          ),
        ),
      ),
    );
  }
}

class LogoPicture extends StatelessWidget {
  const LogoPicture(this.lang, {super.key});

  final String lang;

  @override
  Widget build(BuildContext context) =>
      SvgPicture.asset('assets/logo/$lang.svg', height: lang == 'ar' ? 34 : 24, semanticsLabel: 'HomeNet');
}
