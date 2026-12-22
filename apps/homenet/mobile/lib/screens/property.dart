import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';

import '../models.dart';
import '../page.dart';
import '../request_form.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'agents.dart';
import 'market.dart';
import 'mortgage.dart';

class PropertyScreen extends StatelessWidget {
  const PropertyScreen(this.id, {super.key});

  /// Id or slug.
  final String id;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final p = state.data?.properties.where((p) => p.id == id || p.slug == id).firstOrNull;
    return HnPage(
      title: p == null ? state.t('Property not found') : state.place(p),
      actions: p == null
          ? null
          : [
              IconButton(
                tooltip: state.t('Copy link'),
                icon: const HnIcon('link'),
                onPressed: () async {
                  final messenger = ScaffoldMessenger.of(context);
                  await Clipboard.setData(ClipboardData(text: state.page('/properties/${p.slug}')));
                  messenger.showSnackBar(SnackBar(content: Text(state.t('Copied'))));
                },
              ),
              HeartButton(p),
              const SizedBox(width: 8),
            ],
      builder: (data) => p == null
          ? [
              Message(
                sticker: 'lost',
                title: state.t('Property not found'),
                text: state.t('This home may be sold or rented already.'),
              ),
            ]
          : _parts(context, state, data, p),
    );
  }

  List<Widget> _parts(BuildContext context, AppState state, HomeNetData data, Property p) {
    final sqm = (p.areaSqft * 0.092903).round();
    final perSqm = !p.isRent && sqm > 0 ? state.t('AED {n} / m²', {'n': state.number((p.price / sqm).round())}) : null;
    final agent = data.agent(p.agentId);
    final area = data.area(p.area);
    final similar = data.properties
        .where((o) => o.id != p.id && o.purpose == p.purpose && (o.category == p.category || o.city == p.city))
        .take(3);
    return [
      Full(child: _Gallery(p)),
      const SizedBox(height: 16),
      if (p.example)
        ExampleNote(
          state.t('This is an example to show how HomeNet works. This home, its price and its advisor are not real.'),
        ),
      PropertyTags(p),
      const SizedBox(height: 12),
      Semantics(header: true, child: Text(p.title, style: heading(25))),
      const SizedBox(height: 6),
      Text(p.address.isEmpty ? state.place(p) : p.address, style: const TextStyle(color: Hn.muted)),
      const SizedBox(height: 14),
      Text(state.price(p), style: heading(24)),
      Text(
        [state.t(p.isRent ? 'rental rate' : 'asking price'), ?perSqm].join(' · '),
        style: const TextStyle(color: Hn.muted, fontSize: 13),
      ),
      if (!p.isRent)
        LinkText(state.t('Calculate mortgage ›'), () => go(context, MortgageScreen(price: p.price.toDouble()))),
      if (p.description.isNotEmpty) ...[
        SectionTitle(state.t('Description')),
        Text(p.description, style: const TextStyle(height: 1.65, fontSize: 15)),
      ],
      SectionTitle(state.t('Characteristics')),
      Fact(state.t('Living area'), sizeText(state, p)),
      Fact(state.t('Bedrooms'), '${p.bedrooms}'),
      Fact(state.t('Bathrooms'), '${p.bathrooms}'),
      if (p.yearBuilt != null) Fact(state.t('Year built'), '${p.yearBuilt}'),
      if (p.neighborhood.isNotEmpty) Fact(state.t('Neighborhood'), p.neighborhood),
      Fact(state.t('City'), p.city),
      if (area != null) ...[
        SectionTitle(state.t('Real figures for {area}', {'area': area.name})),
        for (final (name, value, city) in [
          ('Price per sq ft', state.aed(area.price), state.aed(data.market.city.price)),
          ('Rent per sq ft a year', state.aed(area.rent), state.aed(data.market.city.rent)),
          ('Yield after service charge', '${state.number(area.net, 1)}%', '${state.number(data.market.city.net, 1)}%'),
        ])
          Fact(state.t(name), value, note: state.t('Dubai: {n}', {'n': city})),
        const SizedBox(height: 10),
        Text(
          state.t(
            'Averages of finished apartments, from {n} registered sales. Source: Taza (taza.ae), Dubai Land Department open data.',
            {'n': state.number(area.sales)},
          ),
          style: const TextStyle(color: Hn.muted, fontSize: 13, height: 1.5),
        ),
        LinkText(state.t('All areas and sources'), () => go(context, const MarketScreen())),
      ],
      if (p.amenities.isNotEmpty) ...[
        SectionTitle(state.t('Amenities & features')),
        Wrap(spacing: 8, runSpacing: 8, children: [for (final a in p.amenities) Tag(a, background: Hn.fill)]),
      ],
      const SizedBox(height: 32),
      if (agent != null)
        AgentCard(agent)
      else if (p.ownerId != null)
        HnCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: 10,
            children: [
              Text(state.t(p.isRent ? 'Private landlord' : 'Private seller'), style: heading(17)),
              Text(
                state.t('Phone number and chat are on the website, after you sign in.'),
                style: const TextStyle(color: Hn.muted),
              ),
              OutlinedButton(
                onPressed: () => open(context, state.page('/properties/${p.slug}')),
                child: Text(state.t('Open on the website')),
              ),
            ],
          ),
        ),
      const SizedBox(height: 16),
      HnCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: 8,
          children: [
            Text(state.t('Schedule a viewing'), style: heading(19)),
            Text(
              state.t(
                p.ownerId != null
                    ? 'Ask for a viewing. The seller and HomeNet receive your details.'
                    : 'Contact the listing advisor directly for a private tour or brochure.',
              ),
              style: const TextStyle(color: Hn.muted, height: 1.45),
            ),
            const SizedBox(height: 6),
            RequestForm(
              key: ValueKey(p.id),
              button: state.t('Plan a viewing'),
              done: state.t('Your viewing request has been sent to the HomeNet desk. We will contact you shortly.'),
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
        ),
      ),
      if (similar.isNotEmpty) ...[
        SectionTitle(state.t('Similar properties on HomeNet')),
        for (final s in similar) PropertyCard(s),
      ],
    ];
  }
}

class _Gallery extends StatefulWidget {
  const _Gallery(this.property);

  final Property property;

  @override
  State<_Gallery> createState() => _GalleryState();
}

class _GalleryState extends State<_Gallery> {
  int _at = 0;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final p = widget.property;
    final images = p.images.isEmpty ? [''] : p.images;
    return SizedBox(
      height: 270,
      child: Stack(
        children: [
          PageView.builder(
            itemCount: images.length,
            onPageChanged: (i) => setState(() => _at = i),
            itemBuilder: (context, i) => GestureDetector(
              onTap: () => go(context, _Viewer(images[i])),
              child: Photo(
                images[i],
                width: double.infinity,
                label: state.t('{title} photo {n}', {'title': p.title, 'n': i + 1}),
              ),
            ),
          ),
          if (images.length > 1)
            PositionedDirectional(
              bottom: 12,
              end: 12,
              child: ExcludeSemantics(
                child: Directionality(
                  textDirection: TextDirection.ltr,
                  child: Tag('${_at + 1} / ${images.length}', background: const Color(0xd6121417), color: Colors.white),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// One photo on the whole screen; pinch to zoom.
class _Viewer extends StatelessWidget {
  const _Viewer(this.src);

  final String src;

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: Colors.black,
    appBar: AppBar(backgroundColor: Colors.black, foregroundColor: Colors.white, shape: const Border()),
    body: InteractiveViewer(
      maxScale: 5,
      child: Center(child: Photo(src, width: double.infinity)),
    ),
  );
}
