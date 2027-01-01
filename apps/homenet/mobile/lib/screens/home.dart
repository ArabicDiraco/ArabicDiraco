import 'dart:math';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../glass.dart';
import '../links.dart';
import '../model3d.dart';
import '../models.dart';
import '../page.dart';
import '../scene.dart';
import '../search.dart';
import '../sky.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'agents.dart';
import 'house.dart';
import 'map.dart';
import 'property.dart';
import 'results.dart';
import 'searches.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  Search? _picked;
  final _scroll = ScrollController();

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    return HnPage(
      bar: false,
      controller: _scroll,
      over: state.look == null ? null : _Within(_scroll, _Banner.height(context, state.look!) + 40),
      builder: (data) {
        final look = state.look!;
        final search = _picked ?? Search(tab: Search.tabs.containsKey(look.tab) ? look.tab : 'all');
        final homes = state.homes;
        final featured = homes.where((p) => p.featured).take(6).toList();
        final others = homes.where((p) => !featured.contains(p)).take(8);
        final saved = homes.where((p) => state.saved.contains(p.id)).toList();
        final agents = data.agents.take(8).toList();
        return [
          Full(
            child: Stack(
              children: [
                _Banner(look),
                // The search bar lies over the edge of the picture.
                Padding(
                  padding: EdgeInsets.only(top: _Banner.height(context, look) - 44),
                  child: Center(
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 720),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 20),
                        child: SearchPanel(
                          search: search,
                          onChanged: (s) => setState(() => _picked = s),
                          onSubmit: (s) => go<void>(context, ResultsScreen(s)),
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
          ..._sections(context, state, data, featured, others, saved, agents),
        ];
      },
    );
  }

  /// The homes come first; the shortcuts are a small row under the first part.
  List<Widget> _sections(
    BuildContext context,
    AppState state,
    HomeNetData data,
    List<Property> featured,
    Iterable<Property> others,
    List<Property> saved,
    List<Agent> agents,
  ) {
    final look = state.look!;
    final parts = [
      for (final section in look.sections)
        switch (section) {
          'saved' when saved.isNotEmpty => [
            SectionTitle(state.t('Your saved homes'), action: state.t('See all'), onAction: () => state.openTab(1)),
            Full(child: _Row([for (final p in saved.take(6)) PropertyCard(p, from: 'saved', wide: true)])),
          ],
          'searches' when state.member?.searches.isNotEmpty ?? false => [
            SectionTitle(state.t('Your saved searches')),
            for (final s in state.member!.searches.take(3)) SearchLine(s),
          ],
          'featured' when featured.isNotEmpty => [
            SectionTitle(state.t('Featured residences')),
            Full(child: _Focus(featured)),
          ],
          'listings' when others.isNotEmpty => [
            SectionTitle(
              state.t('All properties'),
              action: state.t('See all'),
              onAction: () => go<void>(context, const ResultsScreen(Search())),
            ),
            for (final p in others) PropertyCard(p, from: 'home'),
          ],
          'advisors' when agents.isNotEmpty && state.has('advisors') => [
            SectionTitle(
              state.t('Verified HomeNet advisors'),
              action: state.t('See all'),
              onAction: () => go<void>(context, const AgentsScreen()),
            ),
            Full(child: _Advisors(agents)),
            const SizedBox(height: 12),
          ],
          _ => const <Widget>[],
        },
    ].where((p) => p.isNotEmpty).toList();
    final cards = data.cards.where((c) => data.app.opens(c.href)).toList();
    return [
      if (data.app.notice.isNotEmpty) _Notice(data.app.notice),
      ...?parts.firstOrNull,
      if (look.shortcuts && cards.isNotEmpty) Full(child: _Shortcuts(cards)),
      for (final p in parts.skip(1)) ...p,
    ];
  }
}

/// The search bar as a small pane of glass, once the large one has scrolled away.
class _Within extends StatelessWidget {
  const _Within(this.scroll, this.past);

  final ScrollController scroll;
  final double past;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    return Positioned(
      top: MediaQuery.paddingOf(context).top + 8,
      left: 16,
      right: 16,
      child: Later(
        controller: scroll,
        past: past,
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: Press(
              onTap: () => go<void>(context, const ResultsScreen(Search(), typing: true)),
              child: Glass(
                child: SizedBox(
                  height: 52,
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 18),
                    child: Row(
                      spacing: 12,
                      children: [
                        HnIcon('search', size: 20, color: HnColors.of(context).action),
                        Expanded(
                          child: Text(
                            state.t('Ask: “villa under 5M”'),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontWeight: FontWeight.w500, fontSize: 15.5),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// A message from Admin.
class _Notice extends StatelessWidget {
  const _Notice(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(top: 18),
    padding: const EdgeInsets.fromLTRB(14, 12, 16, 12),
    decoration: BoxDecoration(color: Hn.fill, borderRadius: HnColors.of(context).round),
    child: Row(
      spacing: 12,
      children: [
        const Sticker('news', size: 34),
        Expanded(
          child: Text(text, style: const TextStyle(fontWeight: FontWeight.w500, height: 1.4)),
        ),
      ],
    ),
  );
}

/// Homes next to each other; swipe to the side.
class _Row extends StatelessWidget {
  const _Row(this.children);

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final width = min(MediaQuery.sizeOf(context).width * 0.8, 360.0);
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      physics: const BouncingScrollPhysics(),
      padding: const EdgeInsets.symmetric(horizontal: 20),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        spacing: 14,
        children: [for (final c in children) SizedBox(width: width, child: c)],
      ),
    );
  }
}

class _Advisors extends StatelessWidget {
  const _Advisors(this.agents);

  final List<Agent> agents;

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
    scrollDirection: Axis.horizontal,
    physics: const BouncingScrollPhysics(),
    padding: const EdgeInsets.symmetric(horizontal: 20),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      spacing: 16,
      children: [
        for (final a in agents)
          Press(
            onTap: () => go<void>(context, AgentScreen(a.id)),
            child: SizedBox(
              width: 92,
              child: Column(
                spacing: 8,
                children: [
                  Avatar(a.avatarUrl, size: 84),
                  Text(
                    a.name,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    textAlign: TextAlign.center,
                    style: const TextStyle(fontWeight: FontWeight.w500, fontSize: 13.5),
                  ),
                ],
              ),
            ),
          ),
      ],
    ),
  );
}

/// Dubai at this time of day behind the logo, or the photo chosen for it.
class _Banner extends StatelessWidget {
  const _Banner(this.look);

  final Look look;

  static double height(BuildContext context, Look look) {
    final top = MediaQuery.paddingOf(context).top, title = look.title.isEmpty ? 0.0 : 38.0;
    // Without a picture: only the logo and the title.
    if (look.banner.isEmpty) return top + 108 + title * MediaQuery.textScalerOf(context).scale(1);
    return top + min(MediaQuery.sizeOf(context).width, 720.0) * 0.667 + 20 + title;
  }

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final top = MediaQuery.paddingOf(context).top;
    final drawn = look.banner == 'dubai', plain = look.banner.isEmpty;
    final dark = !plain && (!drawn || dubaiSky(DateTime.now()) == 'night');
    final title = look.title.isEmpty
        ? null
        : Text(look.title, style: heading(25).copyWith(color: dark ? Colors.white : Hn.ink));
    final head = Padding(
      padding: EdgeInsets.fromLTRB(20, top + 12, 20, 0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        spacing: 10,
        children: [
          LogoPicture(state.lang, color: dark ? Colors.white : null),
          ?title,
        ],
      ),
    );
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: (dark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark).copyWith(
        statusBarColor: Colors.transparent,
      ),
      child: plain
          ? Padding(padding: const EdgeInsets.only(bottom: 18), child: head)
          : SizedBox(
              // The sky goes on behind the clock, the logo and the title.
              height: height(context, look),
              child: Stack(
                clipBehavior: Clip.none,
                fit: StackFit.expand,
                children: [
                  if (drawn) const DubaiScene() else Photo(look.banner),
                  if (!drawn)
                    const DecoratedBox(
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          begin: Alignment.topCenter,
                          end: Alignment.center,
                          colors: [Color(0xa6051534), Color(0x00051534)],
                        ),
                      ),
                    ),
                  // The picture runs over into the page; the search bar lies on that edge.
                  const Positioned(
                    left: 0,
                    right: 0,
                    // One further, so no edge of the picture shows under it.
                    bottom: -1,
                    height: 130,
                    child: SizedBox.expand(
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          gradient: LinearGradient(
                            begin: Alignment.topCenter,
                            end: Alignment.bottomCenter,
                            colors: [Color(0x00ffffff), Color(0xb3ffffff), Hn.paper],
                            stops: [0, 0.6, 1],
                          ),
                        ),
                      ),
                    ),
                  ),
                  head,
                ],
              ),
            ),
    );
  }
}

/// The chosen homes, one at a time; the next one looks around the corner.
class _Focus extends StatefulWidget {
  const _Focus(this.homes);

  final List<Property> homes;

  @override
  State<_Focus> createState() => _FocusState();
}

class _FocusState extends State<_Focus> {
  PageController? _pager;
  double _room = 0;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final room = MediaQuery.sizeOf(context).width - 14;
    if (room == _room) return;
    _room = room;
    _pager?.dispose();
    _pager = PageController(viewportFraction: _width / room);
  }

  /// Of one card, with the space of 6 on each side.
  double get _width => widget.homes.length == 1 ? _room - 14 : min(_room * 0.9, 440);

  @override
  void dispose() {
    _pager?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final homes = widget.homes, pager = _pager!;
    final photo = (_width - 12) * 0.8;
    return MediaQuery.withClampedTextScaling(
      maxScaleFactor: 1.2,
      child: Builder(
        builder: (context) => Column(
          children: [
            SizedBox(
              height: photo + 40 + MediaQuery.textScalerOf(context).scale(96),
              child: Padding(
                padding: const EdgeInsetsDirectional.only(start: 14),
                child: PageView.builder(
                  controller: pager,
                  padEnds: false,
                  clipBehavior: Clip.none,
                  itemCount: homes.length,
                  itemBuilder: (context, i) =>
                      Padding(padding: const EdgeInsets.symmetric(horizontal: 6), child: _Large(homes[i], photo)),
                ),
              ),
            ),
            if (homes.length > 1)
              Padding(
                padding: const EdgeInsets.only(top: 14),
                child: AnimatedBuilder(
                  animation: pager,
                  builder: (context, _) {
                    final at = pager.hasClients && pager.position.haveDimensions ? pager.position : null;
                    final now = at == null || at.maxScrollExtent == 0
                        ? 0.0
                        : at.pixels / at.maxScrollExtent * (homes.length - 1);
                    return Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      spacing: 6,
                      children: [
                        for (var i = 0; i < homes.length; i++)
                          Container(
                            width: 6 + 16 * (1 - (now - i).abs().clamp(0.0, 1.0)),
                            height: 6,
                            decoration: BoxDecoration(
                              color: Color.lerp(Hn.navy, const Color(0xffcfd6de), (now - i).abs().clamp(0.0, 1.0)),
                              borderRadius: BorderRadius.circular(99),
                            ),
                          ),
                      ],
                    );
                  },
                ),
              ),
          ],
        ),
      ),
    );
  }
}

/// The photo, and under it the price, the 3D home and the map.
class _Large extends StatelessWidget {
  const _Large(this.property, this.photo);

  final Property property;
  final double photo;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context), p = property, square = HnColors.of(context).radius < 10;
    return Press(
      onTap: () => go<void>(context, PropertyScreen(p.id, hero: 'featured-${p.id}')),
      child: ColoredBox(
        color: Hn.paper,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            SizedBox(
              height: photo,
              child: ClipRRect(
                borderRadius: BorderRadius.circular(square ? 4 : 26),
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    Hero(tag: 'featured-${p.id}', child: Photo(p.images.firstOrNull)),
                    PositionedDirectional(
                      top: 14,
                      start: 14,
                      end: 70,
                      child: Wrap(
                        spacing: 6,
                        runSpacing: 6,
                        children: [
                          Tag(
                            '${state.t(p.isRent ? 'For rent' : 'For sale')} · ${capital(state.t(p.category))}',
                            background: const Color(0xf2ffffff),
                          ),
                          if (p.example) Tag.example(state.t('Example')),
                        ],
                      ),
                    ),
                    PositionedDirectional(top: 8, end: 8, child: HeartButton(p)),
                  ],
                ),
              ),
            ),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(4, 12, 4, 6),
                child: Row(
                  spacing: 10,
                  children: [
                    Expanded(
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          FittedBox(
                            fit: BoxFit.scaleDown,
                            child: Text(state.price(p), style: heading(22)),
                          ),
                          const SizedBox(height: 3),
                          Text(
                            p.title,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontWeight: FontWeight.w500, fontSize: 14.5),
                          ),
                          const SizedBox(height: 8),
                          FittedBox(fit: BoxFit.scaleDown, child: Specs(p)),
                        ],
                      ),
                    ),
                    if (state.has('house') && HouseModel.fits(p))
                      Press(
                        label: state.t('The home in 3D'),
                        onTap: () => go<void>(context, HouseScreen(p)),
                        child: Container(
                          width: 58,
                          height: 58,
                          decoration: BoxDecoration(
                            color: Hn.navy,
                            borderRadius: BorderRadius.circular(square ? 4 : 18),
                          ),
                          child: const Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              HnIcon('cube', size: 22, color: Colors.white),
                              Text(
                                '3D',
                                textScaler: TextScaler.noScaling,
                                style: TextStyle(color: Colors.white, fontSize: 11.5, fontWeight: FontWeight.w600),
                              ),
                            ],
                          ),
                        ),
                      ),
                    if (state.has('map')) MapThumb(p, side: 58),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// The cards of the site as one small row, so the homes stay in the middle of attention.
class _Shortcuts extends StatelessWidget {
  const _Shortcuts(this.cards);

  final List<HomeCard> cards;

  /// HomeNet's own cards; Admin can give them other words.
  static const _titles = {
    'advisors': 'Advisors',
    'mortgage': 'Mortgage calculator',
    'saved': 'Saved',
    'market': 'Dubai market insights',
  };

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      physics: const BouncingScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(20, 26, 20, 0),
      child: Row(
        spacing: 10,
        children: [
          for (final card in cards)
            Press(
              onTap: () => openPath(context, card.href),
              child: Container(
                padding: const EdgeInsetsDirectional.fromSTEB(10, 8, 18, 8),
                decoration: BoxDecoration(
                  color: Hn.fill,
                  borderRadius: BorderRadius.circular(HnColors.of(context).radius < 10 ? 4 : 99),
                ),
                child: Row(
                  spacing: 9,
                  children: [
                    card.image.isEmpty
                        ? Sticker(card.sticker, size: 34)
                        : ClipOval(child: Photo(card.image, width: 34, height: 34)),
                    Text(
                      (card.title.isNotEmpty ? card.title : state.t(_titles[card.id] ?? '')).replaceAll(
                        '{n}',
                        '${state.saved.length}',
                      ),
                      style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14.5),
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
