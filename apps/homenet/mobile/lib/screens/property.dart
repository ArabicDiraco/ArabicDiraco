import 'package:material_ui/material_ui.dart';
import 'package:share_plus/share_plus.dart';

import '../model3d.dart';
import '../models.dart';
import '../page.dart';
import '../permit.dart';
import '../request_form.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'agents.dart';
import 'chats.dart';
import 'house.dart';
import 'listing_form.dart';
import 'map.dart';
import 'market.dart';
import 'mortgage.dart';
import 'report.dart';
import 'seller.dart';

class PropertyScreen extends StatefulWidget {
  const PropertyScreen(this.id, {super.key, this.hero, this.photo = 0});

  /// Id or slug.
  final String id;

  /// Name of the photo that flies in from the list.
  final String? hero;

  /// The photo that was shown in the list.
  final int photo;

  @override
  State<PropertyScreen> createState() => _PropertyScreenState();
}

class _PropertyScreenState extends State<PropertyScreen> {
  final _scroll = ScrollController();

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final p = state.home(widget.id);
    if (p == null) {
      return HnPage(
        builder: (_) => [
          Message(
            sticker: 'lost',
            title: state.t('Property not found'),
            text: state.t('This home may be sold or rented already.'),
          ),
        ],
      );
    }
    final agent = state.data!.agent(p.agentId);
    final me = state.member;
    final mine = me != null && p.ownerId == me.id, advised = me != null && me.advises(p);
    // The advisor writes to the owner; others to whoever answers for the home.
    final person = agent == null || advised ? p.ownerId : agent.profileId;
    final chat = !state.has('chat') || person == null || person == me?.id
        ? null
        : Press(
            label: state.t('Chat'),
            onTap: () => startChat(context, p, person),
            child: Container(
              width: 54,
              height: 54,
              alignment: Alignment.center,
              decoration: BoxDecoration(color: Hn.sky, borderRadius: HnColors.of(context).round),
              child: const HnIcon('chat', color: Hn.navy),
            ),
          );
    return HnPage(
      bar: false,
      controller: _scroll,
      over: _Top(p, _scroll),
      bottom: BottomBar(
        child: mine || advised
            ? Row(
                spacing: 10,
                children: [
                  ?chat,
                  Expanded(
                    child: FilledButton(
                      onPressed: () => mine
                          ? go<void>(
                              context,
                              ListingForm(listing: me.listings.where((l) => l.id == p.id).firstOrNull ?? p),
                            )
                          : addPermit(context, p),
                      child: Text(
                        state.t(
                          mine
                              ? 'Edit listing'
                              : p.permitNo.isEmpty
                              ? 'Add the permit number'
                              : 'Change the permit number',
                        ),
                      ),
                    ),
                  ),
                ],
              )
            : Row(
                spacing: 10,
                children: [
                  // The price stays in sight.
                  Expanded(
                    flex: 4,
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        FittedBox(
                          fit: BoxFit.scaleDown,
                          child: Text(state.price(p), style: heading(18)),
                        ),
                        Text(
                          state.t(p.isRent ? 'For rent' : 'For sale'),
                          style: const TextStyle(color: Hn.muted, fontSize: 12.5),
                        ),
                      ],
                    ),
                  ),
                  ?chat,
                  Expanded(
                    flex: 5,
                    child: FilledButton(
                      style: FilledButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 12)),
                      onPressed: () => sheet<void>(context, (_) => _Viewing(p)),
                      child: FittedBox(fit: BoxFit.scaleDown, child: Text(state.t('Plan a viewing'))),
                    ),
                  ),
                ],
              ),
      ),
      builder: (data) => _parts(context, state, data, p),
    );
  }

  List<Widget> _parts(BuildContext context, AppState state, HomeNetData data, Property p) {
    final sqm = (p.areaSqft * 0.092903).round();
    final perSqm = !p.isRent && sqm > 0 ? state.t('AED {n} / m²', {'n': state.number((p.price / sqm).round())}) : null;
    final agent = data.agent(p.agentId);
    final seller = agent == null ? data.seller(p.ownerId) : null;
    final phone = state.member?.phones[p.ownerId];
    final area = data.area(p.area);
    final similar = state.homes
        .where((o) => o.id != p.id && o.purpose == p.purpose && (o.category == p.category || o.city == p.city))
        .take(3);
    return [
      Full(child: _Gallery(p, widget.hero, widget.photo)),
      if (p.state != 'online') StateNote(p),
      if (p.example)
        ExampleNote(
          state.t('This is an example to show how HomeNet works. This home, its price and its advisor are not real.'),
        ),
      Text(state.price(p), style: heading(28)),
      if (perSqm != null) Text(perSqm, style: const TextStyle(color: Hn.muted)),
      const SizedBox(height: 10),
      Semantics(
        header: true,
        child: Text(p.title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600, height: 1.35)),
      ),
      const SizedBox(height: 6),
      Row(
        spacing: 6,
        children: [
          HnIcon('pin', size: 16, color: HnColors.of(context).action),
          Expanded(
            child: Text(p.address.isEmpty ? state.place(p) : p.address, style: const TextStyle(color: Hn.muted)),
          ),
        ],
      ),
      const SizedBox(height: 20),
      _Facts(p),
      if (!p.isRent && state.has('mortgage'))
        Padding(
          padding: const EdgeInsets.only(top: 10),
          child: Group([
            Line(
              sticker: 'mortgage',
              title: state.t('What would I pay a month?'),
              onTap: () => go<void>(context, MortgageScreen(price: p.price.toDouble())),
            ),
          ]),
        ),
      if (p.description.isNotEmpty) ...[SectionTitle(state.t('Description')), _Words(p.description)],
      if (state.has('house') && HouseModel.fits(p)) HouseSection(p, key: ValueKey('house-${p.id}')),
      if (state.has('map')) MapSection(p, key: ValueKey('map-${p.id}')),
      if (area != null) ...[
        SectionTitle(state.t('Real figures for {area}', {'area': area.name})),
        Group([
          for (final (name, value, city) in [
            ('Price per sq ft', state.aed(area.price), state.aed(data.market.city.price)),
            ('Rent per sq ft a year', state.aed(area.rent), state.aed(data.market.city.rent)),
            (
              'Yield after service charge',
              '${state.number(area.net, 1)}%',
              '${state.number(data.market.city.net, 1)}%',
            ),
          ])
            Fact(state.t(name), value, note: state.t('Dubai: {n}', {'n': city})),
        ]),
        const SizedBox(height: 10),
        Text(
          state.t(
            'Averages of finished apartments, from {n} registered sales. Source: Taza (taza.ae), Dubai Land Department open data.',
            {'n': state.number(area.sales)},
          ),
          style: const TextStyle(color: Hn.muted, fontSize: 13, height: 1.5),
        ),
        if (state.has('market'))
          LinkText(state.t('All areas and sources'), () => go<void>(context, const MarketScreen())),
      ],
      if (p.amenities.isNotEmpty) ...[SectionTitle(state.t('Amenities & features')), _Amenities(p.amenities)],
      if (p.permitNo.isNotEmpty) PermitSection(p),
      if (agent != null) ...[
        SectionTitle(state.t('Advisor')),
        AgentCard(agent),
      ] else if (seller != null) ...[
        SectionTitle(state.t(p.isRent ? 'Private landlord' : 'Private seller')),
        Press(
          onTap: () => go<void>(context, SellerScreen(seller.id)),
          child: Tile(
            padding: const EdgeInsets.all(12),
            child: Row(
              spacing: 14,
              children: [
                Avatar(seller.avatarUrl, size: 60),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    spacing: 2,
                    children: [
                      Text(seller.name, style: heading(17)),
                      Text(
                        state.t('Member since {year}', {
                          'year': seller.since.length < 4 ? '' : seller.since.substring(0, 4),
                        }),
                        style: const TextStyle(color: Hn.muted, fontSize: 13),
                      ),
                    ],
                  ),
                ),
                if (phone != null)
                  RoundButton('phone', label: state.t('Call'), color: Hn.sky, onTap: () => call(context, phone)),
              ],
            ),
          ),
        ),
      ],
      if (state.member == null || (p.ownerId != state.member!.id && !state.member!.advises(p)))
        Center(
          child: Padding(
            padding: const EdgeInsets.only(top: 20),
            child: TextButton(onPressed: () => report(context, 'home', p.id), child: Text(state.t('Report this home'))),
          ),
        ),
      if (similar.isNotEmpty) ...[
        SectionTitle(state.t('Similar properties on HomeNet')),
        for (final s in similar) PropertyCard(s),
      ],
    ];
  }
}

/// Beds, baths, size and year, each with its sticker.
class _Facts extends StatelessWidget {
  const _Facts(this.property);

  final Property property;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final p = property;
    final facts = [
      if (p.bedrooms > 0) ('bed', '${p.bedrooms}', state.t('Bedrooms')),
      if (p.bathrooms > 0) ('bath', '${p.bathrooms}', state.t('Bathrooms')),
      if (p.areaSqft > 0)
        (
          'area',
          state.t('{n} m²', {'n': state.number((p.areaSqft * 0.092903).round())}),
          state.t('{n} sq ft', {'n': state.number(p.areaSqft)}),
        ),
      if (p.yearBuilt != null) ('year', '${p.yearBuilt}', state.t('Year built')),
    ];
    return Tile(
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 16),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          for (final (sticker, value, name) in facts)
            Expanded(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 4),
                child: Column(
                  spacing: 4,
                  children: [
                    Sticker(sticker, size: 34),
                    FittedBox(
                      fit: BoxFit.scaleDown,
                      child: Text(value, style: heading(17)),
                    ),
                    FittedBox(
                      fit: BoxFit.scaleDown,
                      child: Text(name, style: const TextStyle(color: Hn.muted, fontSize: 12.5)),
                    ),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// The description; a long one opens further when it is touched.
class _Words extends StatefulWidget {
  const _Words(this.text);

  final String text;

  @override
  State<_Words> createState() => _WordsState();
}

class _WordsState extends State<_Words> {
  late final _long = widget.text.length > 260;
  late bool _open = !_long;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      AnimatedSize(
        duration: Duration(milliseconds: still(context) ? 0 : 260),
        curve: Curves.easeOutCubic,
        alignment: Alignment.topCenter,
        child: Text(
          written(widget.text),
          maxLines: _open ? null : 5,
          overflow: _open ? null : TextOverflow.ellipsis,
          style: const TextStyle(height: 1.6, fontSize: 15),
        ),
      ),
      if (_long)
        Align(
          alignment: AlignmentDirectional.centerStart,
          child: LinkText(App.of(context).t(_open ? 'Show less' : 'Read more'), () => setState(() => _open = !_open)),
        ),
    ],
  );
}

/// The sticker that goes with an amenity, by its words in English or Arabic.
String? amenitySticker(String text) {
  final words = text.toLowerCase();
  for (final (sticker, parts) in const [
    ('pool', ['pool', 'مسبح']),
    ('beach', ['beach', 'marina access', 'شاطئ', 'المرسى']),
    ('balcony', ['view', 'balcony', 'terrace', 'إطلالة', 'شرفة', 'تراس']),
    ('parking', ['parking', 'garage', 'مواقف', 'موقف', 'مرآب', 'السيارات']),
    ('gym', ['gym', 'fitness', 'رياضي']),
    ('garden', ['garden', 'park', 'landscap', 'حديقة']),
    ('smart', ['smart', 'fiber', 'solar', 'wifi', 'wi-fi', 'internet', 'ذكي', 'ألياف', 'شمسية', 'إنترنت']),
    ('guard', ['security', 'gated', 'cctv', 'أمن', 'أمني', 'مسوّر', 'كاميرات']),
    ('concierge', ['concierge', 'reception', 'lounge', 'كونسيرج', 'استقبال', 'صالة']),
    ('sofa', ['furnish', 'majlis', 'cinema', 'مفروش', 'مجلس', 'سينما']),
    ('pets', ['pet', 'حيوانات']),
    ('kitchen', ['kitchen', 'مطبخ']),
    ('bed', ['maid', 'driver', 'خادمة', 'للسائق']),
  ]) {
    if (parts.any(words.contains)) return sticker;
  }
  return null;
}

/// Amenities with their stickers, two next to each other; those without one follow as words.
class _Amenities extends StatelessWidget {
  const _Amenities(this.names);

  final List<String> names;

  @override
  Widget build(BuildContext context) {
    final drawn = [
      for (final n in names)
        if (amenitySticker(n) case final sticker?) (sticker, n),
    ];
    final words = [
      for (final n in names)
        if (amenitySticker(n) == null) n,
    ];
    Widget item((String, String) a) => Row(
      spacing: 10,
      children: [
        Sticker(a.$1, size: 32),
        Expanded(
          child: Text(a.$2, style: const TextStyle(fontWeight: FontWeight.w500, height: 1.25)),
        ),
      ],
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      spacing: 14,
      children: [
        for (var i = 0; i < drawn.length; i += 2)
          Row(
            spacing: 12,
            children: [
              Expanded(child: item(drawn[i])),
              Expanded(child: i + 1 < drawn.length ? item(drawn[i + 1]) : const SizedBox()),
            ],
          ),
        for (final n in words)
          Row(
            spacing: 10,
            children: [
              const SizedBox(
                width: 44,
                child: Center(child: HnIcon('check', size: 18, color: Hn.green)),
              ),
              Expanded(
                child: Text(n, style: const TextStyle(fontWeight: FontWeight.w500)),
              ),
            ],
          ),
      ],
    );
  }
}

/// Asking for a viewing, in a panel.
class _Viewing extends StatelessWidget {
  const _Viewing(this.property);

  final Property property;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final p = property;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 16,
      children: [
        Row(
          children: [
            Expanded(child: Text(state.t('Schedule a viewing'), style: heading(24))),
            const Sticker('visit', size: 46),
          ],
        ),
        RequestForm(
          button: state.t('Plan a viewing'),
          done: state.t('Your request is sent. You get an answer by email or phone.'),
          noteLabel: state.t('Message'),
          noteHint: state.t('Ask about availability, floor plans, or financing…'),
          askDate: true,
          about: (note) => {
            'propertyId': p.id,
            'propertyTitle': p.title,
            'agentId': p.agentId,
            'message': note.isEmpty ? 'Interested in ${p.title}' : note,
          },
        ),
      ],
    );
  }
}

double _photoHeight(BuildContext context) =>
    (MediaQuery.sizeOf(context).height * 0.52).clamp(300.0, 560.0) + MediaQuery.paddingOf(context).top * 0.5;

/// Back, share and save; they stay while the page goes up, and get a ground once the photo is gone.
class _Top extends StatelessWidget {
  const _Top(this.property, this.scroll);

  final Property property;
  final ScrollController scroll;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context), p = property;
    final top = MediaQuery.paddingOf(context).top, end = _photoHeight(context) - top - 90;
    return Positioned(
      top: 0,
      left: 0,
      right: 0,
      child: AnimatedBuilder(
        animation: scroll,
        builder: (context, _) {
          final t = scroll.hasClients ? ((scroll.offset - end) / 50).clamp(0.0, 1.0) : 0.0;
          return Container(
            color: Hn.paper.withValues(alpha: t),
            padding: EdgeInsets.fromLTRB(16, top + 8, 16, 8),
            child: Row(
              spacing: 10,
              children: [
                RoundButton(
                  'back',
                  label: state.t('Back'),
                  color: Color.lerp(Colors.white, Hn.fill, t)!,
                  onTap: () => Navigator.of(context).maybePop(),
                ),
                Expanded(
                  child: ExcludeSemantics(
                    child: Opacity(
                      opacity: t,
                      child: Text(p.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: heading(16)),
                    ),
                  ),
                ),
                RoundButton(
                  'share',
                  color: Color.lerp(Colors.white, Hn.fill, t)!,
                  label: state.t('Share'),
                  onTap: () =>
                      SharePlus.instance.share(ShareParams(text: '${p.title}\n${state.page('/properties/${p.slug}')}')),
                ),
                HeartButton(p, color: Color.lerp(Colors.white, Hn.fill, t)!),
              ],
            ),
          );
        },
      ),
    );
  }
}

/// The photos at the top. The page lies over their lower edge like a sheet, goes up faster than they do, and pulling
/// it down makes them larger.
class _Gallery extends StatefulWidget {
  const _Gallery(this.property, this.hero, this.first);

  final Property property;
  final String? hero;
  final int first;

  @override
  State<_Gallery> createState() => _GalleryState();
}

class _GalleryState extends State<_Gallery> {
  late final _pager = PageController(initialPage: widget.first);

  @override
  void dispose() {
    _pager.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final p = widget.property;
    final height = _photoHeight(context), scroll = Scrollable.of(context).position;
    final photos = Photos(
      p.images,
      controller: _pager,
      dots: 44,
      onTap: (i) => go<void>(context, _Viewer(p.images.isEmpty ? const [''] : p.images, i)),
      label: (i) => state.t('{title} photo {n}', {'title': p.title, 'n': i + 1}),
    );
    return SizedBox(
      height: height,
      child: Stack(
        fit: StackFit.expand,
        children: [
          AnimatedBuilder(
            animation: scroll,
            child: widget.hero == null ? photos : Hero(tag: widget.hero!, child: photos),
            builder: (context, child) {
              final at = scroll.hasPixels && !still(context) ? scroll.pixels : 0.0;
              return ClipRect(
                clipBehavior: at > 0 ? Clip.hardEdge : Clip.none,
                child: Transform(
                  alignment: Alignment.bottomCenter,
                  transform: at > 0
                      ? Matrix4.translationValues(0, at * 0.35, 0)
                      : Matrix4.diagonal3Values(1 - at / height, 1 - at / height, 1),
                  child: child,
                ),
              );
            },
          ),
          PositionedDirectional(bottom: 62, start: 20, end: 20, child: PropertyTags(p, onPhoto: true)),
          const Positioned(
            left: 0,
            right: 0,
            bottom: -1,
            height: 29,
            child: DecoratedBox(
              decoration: BoxDecoration(
                color: Hn.paper,
                borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// The photos on the whole screen; pinch to zoom.
class _Viewer extends StatelessWidget {
  const _Viewer(this.images, this.first);

  final List<String> images;
  final int first;

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: Colors.black,
    body: Stack(
      children: [
        PageView(
          controller: PageController(initialPage: first),
          children: [
            for (final src in images)
              InteractiveViewer(
                maxScale: 5,
                child: Center(child: Photo(src, width: double.infinity)),
              ),
          ],
        ),
        SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Align(
              alignment: AlignmentDirectional.topStart,
              heightFactor: 1,
              child: RoundButton(
                'close',
                label: App.of(context).t('Close'),
                color: Colors.white,
                onTap: () => Navigator.pop(context),
              ),
            ),
          ),
        ),
      ],
    ),
  );
}
