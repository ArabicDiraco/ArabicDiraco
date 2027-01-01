import 'dart:math';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../map.dart';
import '../models.dart';
import '../search.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';

/// Photo of a home as a round pin.
class PhotoPin extends StatelessWidget {
  const PhotoPin(this.property, {super.key, this.big = false});

  final Property property;
  final bool big;

  @override
  Widget build(BuildContext context) => AnimatedContainer(
    duration: const Duration(milliseconds: 180),
    padding: EdgeInsets.all(big ? 3 : 2.5),
    decoration: BoxDecoration(shape: BoxShape.circle, color: big ? Hn.ink : Colors.white),
    child: ClipOval(child: SizedBox.expand(child: Photo(property.images.firstOrNull))),
  );
}

/// What matters about a home in black blocks, with two dots towards its pin.
class MapFacts extends StatelessWidget {
  const MapFacts(this.property, {super.key});

  final Property property;

  static const size = Size(176, 158);

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final p = property;
    Widget block(String value, String name) => Container(
      width: double.infinity,
      height: 56,
      padding: const EdgeInsets.symmetric(horizontal: 12),
      decoration: BoxDecoration(color: Hn.ink, borderRadius: BorderRadius.circular(18)),
      child: FittedBox(
        fit: BoxFit.scaleDown,
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Text(value, style: heading(17).copyWith(color: Colors.white)),
            Text(name, style: const TextStyle(color: Color(0xffb4bac3), fontSize: 11.5)),
          ],
        ),
      ),
    );
    return Column(
      mainAxisAlignment: MainAxisAlignment.end,
      children: [
        block(state.price(p), state.t(p.isRent ? 'For rent' : 'For sale')),
        const SizedBox(height: 2),
        if (p.bedrooms > 0)
          block('${p.bedrooms}', state.t('Bedrooms'))
        else if (p.areaSqft > 0)
          block(state.t('{n} m²', {'n': state.number((p.areaSqft * 0.092903).round())}), state.t('Size')),
        const SizedBox(height: 3),
        for (final d in const [9.0, 6.0])
          Container(
            width: d,
            height: d,
            margin: const EdgeInsets.only(bottom: 2),
            decoration: const BoxDecoration(shape: BoxShape.circle, color: Hn.ink),
          ),
      ],
    );
  }
}

/// All homes on the map of Dubai. The cards at the bottom can be swiped; the map goes to the home that is in front.
class MapScreen extends StatefulWidget {
  const MapScreen({super.key, this.homes, this.chosen, this.tab = false});

  /// Without it all homes are shown.
  final List<Property>? homes;
  final Property? chosen;

  /// One of the tabs of the app: without a way back, with the kinds of homes at the top.
  final bool tab;

  @override
  State<MapScreen> createState() => _MapScreenState();
}

class _MapScreenState extends State<MapScreen> {
  late Property? _chosen = widget.chosen;
  CityMap? _map = CityMap.ready;
  Search _kind = const Search();
  PageController? _pager;

  /// The cards are on their way to a pin that was touched.
  bool _going = false;

  @override
  void initState() {
    super.initState();
    if (_map == null) CityMap.load().then((m) => mounted ? setState(() => _map = m) : null);
  }

  @override
  void dispose() {
    _pager?.dispose();
    super.dispose();
  }

  Future<void> _choose(Property p, int page) async {
    setState(() => _chosen = p);
    final pager = _pager;
    if (pager == null || !pager.hasClients) return;
    if (still(context)) return pager.jumpToPage(page);
    _going = true;
    await pager.animateToPage(page, duration: const Duration(milliseconds: 420), curve: Curves.easeInOutCubic);
    _going = false;
  }

  @override
  Widget build(BuildContext context) {
    final state = App.of(context), map = _map, screen = MediaQuery.sizeOf(context);
    final spots = <(Property, Offset, Offset)>[];
    if (map != null) {
      final homes = (widget.homes ?? state.homes).where(_kind.matches).toList();
      // From one side of the city to the other, so a swipe does not jump across it.
      homes.sort((a, b) => (map.find(a)?.at.dx ?? 0).compareTo(map.find(b)?.at.dx ?? 0));
      for (final p in homes) {
        final at = map.find(p)?.at;
        if (at == null) continue;
        // Homes that are close together stand around each other, so each can be touched.
        final n = spots.where((s) => (s.$2 - at).distance < 1500).length;
        spots.add((p, at, n == 0 ? Offset.zero : Offset.fromDirection(n * 1.25, 42.0 + n * 3)));
      }
    }
    // Only once the places are known, so the first card is the chosen home.
    if (map != null) {
      _pager ??= PageController(
        viewportFraction: 0.9,
        initialPage: max(0, spots.indexWhere((s) => s.$1.id == _chosen?.id)),
      );
    }
    final now = spots.where((s) => s.$1.id == _chosen?.id).firstOrNull;
    Offset center = CityMap.point(25.15, 55.22);
    var scale = 0.02;
    if (now != null) {
      (center, scale) = (now.$2, 0.11);
    } else if (spots.isNotEmpty) {
      var box = Rect.fromCenter(center: spots.first.$2, width: 1, height: 1);
      for (final s in spots) {
        box = box.expandToInclude(Rect.fromCenter(center: s.$2, width: 1, height: 1));
      }
      center = box.center;
      scale = min(
        (screen.width - 90) / max(box.width, 2000),
        (screen.height - 280) / max(box.height, 2000),
      ).clamp(0.007, 0.12);
    }
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.dark.copyWith(statusBarColor: Colors.transparent),
      child: Scaffold(
        body: map == null
            ? const ColoredBox(color: Color(0xfff0f0ee), child: SizedBox.expand())
            : Stack(
                children: [
                  Positioned.fill(
                    child: DubaiMap(
                      center: center,
                      scale: scale,
                      moving: true,
                      onTap: () => setState(() => _chosen = null),
                      pins: [
                        for (final (p, at, shift) in spots)
                          if (p.id != _chosen?.id) _pin(state, spots, p, at, shift),
                        if (now != null) ...[
                          _pin(state, spots, now.$1, now.$2, now.$3),
                          (
                            at: now.$2,
                            shift: now.$3,
                            // As high above the pin as below it, so its middle is the place of the home.
                            size: Size(MapFacts.size.width, MapFacts.size.height * 2 + 66),
                            child: IgnorePointer(
                              child: Align(
                                alignment: Alignment.topCenter,
                                child: SizedBox.fromSize(size: MapFacts.size, child: MapFacts(now.$1)),
                              ),
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                  if (widget.tab)
                    Positioned(
                      top: MediaQuery.paddingOf(context).top + 10,
                      left: 0,
                      right: 0,
                      child: SingleChildScrollView(
                        scrollDirection: Axis.horizontal,
                        padding: const EdgeInsets.symmetric(horizontal: 16),
                        child: Choices<String>(
                          scroll: true,
                          color: Colors.white,
                          value: _kind.tab,
                          options: {for (final t in Search.tabs.entries) t.key: state.t(t.value)},
                          onPick: (v) => setState(() {
                            _kind = Search(tab: v);
                            _chosen = null;
                            _pager?.dispose();
                            _pager = null;
                          }),
                        ),
                      ),
                    )
                  else
                    PositionedDirectional(
                      top: MediaQuery.paddingOf(context).top + 10,
                      start: 16,
                      child: RoundButton(
                        'back',
                        label: state.t('Back'),
                        color: Colors.white,
                        onTap: () => Navigator.pop(context),
                      ),
                    ),
                  PositionedDirectional(
                    bottom: 0,
                    start: 0,
                    end: 0,
                    child: SafeArea(
                      top: false,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Padding(padding: EdgeInsets.fromLTRB(12, 0, 12, 8), child: MapCredit()),
                          if (spots.isEmpty)
                            Padding(
                              padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
                              child: Tile(
                                child: Text(
                                  state.t('No properties match your current filters'),
                                  style: const TextStyle(fontWeight: FontWeight.w500),
                                ),
                              ),
                            )
                          else
                            MediaQuery.withClampedTextScaling(
                              maxScaleFactor: 1.2,
                              child: Builder(
                                builder: (context) => SizedBox(
                                  height: 36 + MediaQuery.textScalerOf(context).scale(94),
                                  child: PageView.builder(
                                    key: ValueKey(_kind.tab),
                                    controller: _pager,
                                    itemCount: spots.length,
                                    onPageChanged: (i) {
                                      if (_going) return;
                                      HapticFeedback.selectionClick();
                                      setState(() => _chosen = spots[i].$1);
                                    },
                                    itemBuilder: (context, i) => Padding(
                                      padding: const EdgeInsets.fromLTRB(5, 0, 5, 12),
                                      child: _Chosen(spots[i].$1, exact: map.find(spots[i].$1)!.exact),
                                    ),
                                  ),
                                ),
                              ),
                            ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
      ),
    );
  }

  MapPin _pin(AppState state, List<(Property, Offset, Offset)> spots, Property p, Offset at, Offset shift) {
    final big = p.id == _chosen?.id, side = big ? 62.0 : 46.0;
    return (
      at: at,
      shift: shift,
      size: Size.square(side),
      child: Press(
        key: ValueKey('pin-${p.id}'),
        label: '${p.title}, ${state.price(p)}',
        onTap: () => _choose(p, spots.indexWhere((s) => s.$1.id == p.id)),
        child: PhotoPin(p, big: big),
      ),
    );
  }
}

class _Chosen extends StatelessWidget {
  const _Chosen(this.property, {required this.exact});

  final Property property;
  final bool exact;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    return Press(
      onTap: () => openHome(context, property),
      child: Container(
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(HnColors.of(context).card)),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: 12,
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(16),
              child: Photo(property.images.firstOrNull, width: 104, height: double.infinity),
            ),
            Expanded(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  FittedBox(
                    fit: BoxFit.scaleDown,
                    child: Text(state.price(property), style: heading(17)),
                  ),
                  Text(
                    property.title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontWeight: FontWeight.w500, fontSize: 14.5),
                  ),
                  Text(
                    exact
                        ? state.place(property)
                        : state.t('Shown in the middle of {area}', {'area': property.neighborhood}),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(color: Hn.muted, fontSize: 12.5),
                  ),
                  const SizedBox(height: 6),
                  FittedBox(fit: BoxFit.scaleDown, child: Specs(property)),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Where the home is, on its own page. Shows nothing when the place is not known.
class MapSection extends StatefulWidget {
  const MapSection(this.property, {super.key});

  final Property property;

  @override
  State<MapSection> createState() => _MapSectionState();
}

class _MapSectionState extends State<MapSection> {
  CityMap? _map = CityMap.ready;

  @override
  void initState() {
    super.initState();
    if (_map == null) CityMap.load().then((m) => mounted ? setState(() => _map = m) : null);
  }

  @override
  Widget build(BuildContext context) {
    final state = App.of(context), p = widget.property, spot = _map?.find(p);
    if (spot == null) return const SizedBox();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SectionTitle(state.t('On the map')),
        Press(
          label: state.t('Open the map'),
          onTap: () => go<void>(context, MapScreen(chosen: p)),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(HnColors.of(context).radius < 10 ? 4 : 24),
            child: SizedBox(
              height: 330,
              child: Stack(
                children: [
                  Positioned.fill(
                    child: DubaiMap(
                      center: spot.at - const Offset(0, 700),
                      scale: 0.095,
                      pins: [
                        (at: spot.at, shift: Offset.zero, size: const Size.square(62), child: PhotoPin(p, big: true)),
                        (
                          at: spot.at,
                          shift: Offset.zero,
                          size: Size(MapFacts.size.width, MapFacts.size.height * 2 + 66),
                          child: Align(
                            alignment: Alignment.topCenter,
                            child: SizedBox.fromSize(size: MapFacts.size, child: MapFacts(p)),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const PositionedDirectional(bottom: 10, start: 10, child: MapCredit()),
                  const PositionedDirectional(top: 12, end: 12, child: _Round('expand')),
                ],
              ),
            ),
          ),
        ),
        if (!spot.exact)
          Padding(
            padding: const EdgeInsets.only(top: 10),
            child: Text(
              state.t('Shown in the middle of {area}', {'area': p.neighborhood}),
              style: const TextStyle(color: Hn.muted, fontSize: 13),
            ),
          ),
      ],
    );
  }
}

class _Round extends StatelessWidget {
  const _Round(this.icon);

  final String icon;

  @override
  Widget build(BuildContext context) => Container(
    width: 44,
    height: 44,
    alignment: Alignment.center,
    decoration: const BoxDecoration(color: Colors.white, shape: BoxShape.circle),
    child: HnIcon(icon, size: 20),
  );
}

/// A small piece of the map on the photo of a card; it opens the large one.
class MapThumb extends StatefulWidget {
  const MapThumb(this.property, {super.key, this.side = 76});

  final Property property;
  final double side;

  @override
  State<MapThumb> createState() => _MapThumbState();
}

class _MapThumbState extends State<MapThumb> {
  CityMap? _map = CityMap.ready;

  @override
  void initState() {
    super.initState();
    if (_map == null) CityMap.load().then((m) => mounted ? setState(() => _map = m) : null);
  }

  @override
  Widget build(BuildContext context) {
    final spot = _map?.find(widget.property);
    if (spot == null) return const SizedBox();
    return Press(
      label: App.of(context).t('Open the map'),
      onTap: () => go<void>(context, MapScreen(chosen: widget.property)),
      child: Container(
        width: widget.side,
        height: widget.side,
        padding: const EdgeInsets.all(3),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(widget.side * 0.3)),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(widget.side * 0.3 - 3),
          child: DubaiMap(
            center: spot.at,
            scale: 0.03,
            names: false,
            pins: [
              (
                at: spot.at,
                shift: Offset.zero,
                size: const Size.square(18),
                child: Container(
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: Hn.ink,
                    border: Border.all(color: Colors.white, width: 3),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
