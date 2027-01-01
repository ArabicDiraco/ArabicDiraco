import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../page.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';

class MarketScreen extends StatefulWidget {
  const MarketScreen({super.key});

  @override
  State<MarketScreen> createState() => _MarketScreenState();
}

class _MarketScreenState extends State<MarketScreen> {
  static final Map<String, (String, num Function(Figures))> _columns = {
    'net': ('Yield after service charge', (a) => a.net),
    'price': ('Price per sq ft', (a) => a.price),
    'rent': ('Rent per sq ft a year', (a) => a.rent),
    'charge': ('Service charge per sq ft', (a) => a.charge),
    'sales': ('Sales counted', (a) => a.sales),
  };

  String _sort = 'net';
  String _query = '';

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    String show(String key, Figures a) => switch (key) {
      'net' => '${state.number(a.net, 1)}%',
      'sales' => state.number(a.sales),
      _ => state.aed(_columns[key]!.$2(a)),
    };
    String quarter(String q) =>
        q.length != 6 ? q : state.t('Q{q} {year}', {'q': q.substring(5), 'year': q.substring(0, 4)});

    return HnPage(
      title: state.t('Market'),
      sticker: 'market',
      builder: (data) {
        final m = data.market;
        final value = _columns[_sort]!.$2;
        final areas = m.areas.where((a) => normalizeSearch(a.name).contains(normalizeSearch(_query))).toList()
          ..sort((a, b) => value(b).compareTo(value(a)));
        return [
          SectionTitle(state.t('What Dubai homes really cost')),
          Text(
            state.t(
              'Counted from {sales} registered sales and {contracts} rental contracts of finished apartments, {from} to {to}.',
              {
                'sales': state.number(m.city.sales),
                'contracts': state.number(m.city.contracts),
                'from': state.day(m.from),
                'to': state.day(m.to),
              },
            ),
            style: const TextStyle(color: Hn.muted, height: 1.55),
          ),
          const SizedBox(height: 16),
          _City(m),
          SectionTitle(state.t('Prices per area')),
          TextField(
            onChanged: (v) => setState(() => _query = v),
            decoration: InputDecoration(
              hintText: state.t('Find an area'),
              prefixIcon: Center(
                widthFactor: 1,
                heightFactor: 1,
                child: HnIcon('search', color: HnColors.of(context).action),
              ),
            ),
          ),
          const SizedBox(height: 10),
          Full(
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.fromLTRB(20, 4, 20, 14),
              child: Choices<String>(
                value: _sort,
                options: {for (final c in _columns.entries) c.key: state.t(c.value.$1)},
                onPick: (v) => setState(() => _sort = v),
                scroll: true,
              ),
            ),
          ),
          if (areas.isEmpty)
            Padding(padding: const EdgeInsets.all(16), child: Text(state.t('No area with that name.')))
          else
            for (final a in areas)
              ExpansionTile(
                key: PageStorageKey(a.name),
                tilePadding: EdgeInsets.zero,
                shape: const Border(),
                showTrailingIcon: false,
                // The bar shows how this area compares with the highest one.
                title: Column(
                  spacing: 7,
                  children: [
                    Row(
                      spacing: 12,
                      children: [
                        Expanded(
                          child: Text(a.name, style: const TextStyle(fontWeight: FontWeight.w500)),
                        ),
                        Text(show(_sort, a), style: const TextStyle(fontWeight: FontWeight.w600)),
                      ],
                    ),
                    ExcludeSemantics(
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(9),
                        child: LinearProgressIndicator(
                          value: value(areas.first) == 0 ? 0 : value(a) / value(areas.first),
                          minHeight: 6,
                          color: HnColors.of(context).panel,
                          backgroundColor: Hn.shade,
                        ),
                      ),
                    ),
                  ],
                ),
                children: [for (final c in _columns.entries) Fact(state.t(c.value.$1), show(c.key, a))],
              ),
          if (m.index.length > 1) ...[
            SectionTitle(state.t('Home prices since 2020')),
            Text(
              state.t(
                'Official price index for all homes, where the average of 2024 is 100. It rose {n}% from {from} to {to}.',
                {
                  'n': ((m.index.last.value / m.index.first.value - 1) * 100).round(),
                  'from': quarter(m.index.first.quarter),
                  'to': quarter(m.index.last.quarter),
                },
              ),
              style: const TextStyle(color: Hn.muted, height: 1.55),
            ),
            const SizedBox(height: 12),
            PriceChart(m.index, quarter: quarter),
            ExpansionTile(
              tilePadding: EdgeInsets.zero,
              shape: const Border(),
              showTrailingIcon: false,
              title: Text(
                state.t('Show the numbers'),
                style: TextStyle(color: HnColors.of(context).action, fontWeight: FontWeight.w600),
              ),
              children: [for (final p in m.index) Fact(quarter(p.quarter), state.number(p.value, 1))],
            ),
          ],
          SectionTitle(state.t('Where the numbers come from')),
          Text(
            '${state.t('Prices, rents, yields and service charges:')} Taza, dubai-net-rental-yields, CC BY 4.0. '
            '${state.t('Counted from open data of the Dubai Land Department. HomeNet added the Arabic names of the areas.')}',
            style: const TextStyle(color: Hn.muted, height: 1.55),
          ),
          _links(context, {
            'Taza': m.sources['publisher'],
            'dubai-net-rental-yields': m.sources['figures'],
            'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/',
          }),
          Text(
            '${state.t('Price index: Dubai Data and Statistics Establishment and Dubai Land Department, Dubai Open Data Licence,')} data.dubai (dubai-official-indices).',
            style: const TextStyle(color: Hn.muted, height: 1.55),
          ),
          _links(context, {'data.dubai': m.sources['records'], 'dubai-official-indices': m.sources['index']}),
          Text(
            state.t(
              'These publishers did not review or endorse HomeNet. The figures are averages from the past, not a valuation or advice.',
            ),
            style: const TextStyle(color: Hn.muted, height: 1.55),
          ),
        ];
      },
    );
  }

  Widget _links(BuildContext context, Map<String, String?> links) => Wrap(
    spacing: 18,
    children: [
      for (final e in links.entries)
        if (e.value case final url? when url.isNotEmpty) LinkText(e.key, () => open(context, url)),
    ],
  );
}

class _City extends StatelessWidget {
  const _City(this.market);

  final Market market;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final c = market.city;
    Widget number(String label, String value) => Expanded(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        spacing: 3,
        children: [
          Text(state.t(label), style: const TextStyle(fontSize: 13)),
          Text(value, style: heading(21).copyWith(color: Colors.white)),
        ],
      ),
    );
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(color: Hn.navy, borderRadius: BorderRadius.circular(24)),
      child: DefaultTextStyle.merge(
        style: const TextStyle(color: Colors.white),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          spacing: 16,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: 14,
              children: [
                number('Price per sq ft', state.aed(c.price)),
                number('Rent per sq ft a year', state.aed(c.rent)),
              ],
            ),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: 14,
              children: [
                number('Yield before service charge', '${state.number(c.gross, 1)}%'),
                number('Yield after service charge', '${state.number(c.net, 1)}%'),
              ],
            ),
            const SizedBox(height: 2),
            Text(state.t('Yield after service charge, by size'), style: const TextStyle(fontSize: 13)),
            for (final b in market.beds)
              Row(
                children: [
                  Expanded(child: Text(b.beds == 0 ? state.t('Studio') : state.count('bed', b.beds))),
                  Text('${state.number(b.net, 1)}%', style: const TextStyle(fontWeight: FontWeight.w600)),
                ],
              ),
          ],
        ),
      ),
    );
  }
}

/// One line from the first quarter to the last; touch it to read a quarter.
class PriceChart extends StatefulWidget {
  const PriceChart(this.points, {super.key, required this.quarter});

  final List<Quarter> points;
  final String Function(String) quarter;

  @override
  State<PriceChart> createState() => _PriceChartState();
}

class _PriceChartState extends State<PriceChart> {
  int? _at;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final points = widget.points;
    final shown = points[_at ?? points.length - 1];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      spacing: 8,
      children: [
        Text.rich(
          TextSpan(
            children: [
              TextSpan(text: state.number(shown.value, 1), style: heading(20)),
              TextSpan(
                text: '  ${widget.quarter(shown.quarter)}',
                style: const TextStyle(color: Hn.muted),
              ),
            ],
          ),
        ),
        LayoutBuilder(
          builder: (context, box) {
            void touch(Offset p) {
              final part = (p.dx - _ChartPainter.left) / (box.maxWidth - _ChartPainter.left - _ChartPainter.right);
              setState(() => _at = (part * (points.length - 1)).round().clamp(0, points.length - 1));
            }

            return Semantics(
              label: state.t('Home prices since 2020'),
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTapDown: (d) => touch(d.localPosition),
                onHorizontalDragUpdate: (d) => touch(d.localPosition),
                child: CustomPaint(
                  size: Size(box.maxWidth, 210),
                  painter: _ChartPainter(points, _at, HnColors.of(context).action),
                ),
              ),
            );
          },
        ),
      ],
    );
  }
}

class _ChartPainter extends CustomPainter {
  _ChartPainter(this.points, this.at, this.color);

  static const left = 34.0, right = 12.0, top = 8.0, bottom = 24.0;

  final List<Quarter> points;
  final int? at;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final values = points.map((p) => p.value);
    final low = (values.reduce(min) / 20).floor() * 20, high = (values.reduce(max) / 20).ceil() * 20;
    double x(int i) => left + i / (points.length - 1) * (size.width - left - right);
    double y(num v) => top + (high - v) / max(high - low, 1) * (size.height - top - bottom);
    void text(String t, Offset place, {bool end = false}) {
      final p = TextPainter(
        text: TextSpan(
          text: t,
          style: const TextStyle(fontFamily: 'Inter', color: Hn.muted, fontSize: 11),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      p.paint(canvas, place - Offset(end ? p.width : p.width / 2, p.height / 2));
    }

    final grid = Paint()..color = Hn.line;
    for (var v = low; v <= high; v += 20) {
      canvas.drawLine(Offset(left, y(v)), Offset(size.width - right, y(v)), grid);
      text('$v', Offset(left - 8, y(v)), end: true);
    }
    for (final (i, p) in points.indexed) {
      if (p.quarter.endsWith('Q1')) text(p.quarter.substring(0, 4), Offset(x(i), size.height - 8));
    }
    final line = Path()..moveTo(x(0), y(points.first.value));
    for (var i = 1; i < points.length; i++) {
      line.lineTo(x(i), y(points[i].value));
    }
    canvas.drawPath(
      line,
      Paint()
        ..color = color
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round,
    );
    final i = at ?? points.length - 1;
    if (at != null) canvas.drawLine(Offset(x(i), top), Offset(x(i), size.height - bottom), Paint()..color = Hn.muted);
    canvas.drawCircle(Offset(x(i), y(points[i].value)), 7, Paint()..color = Colors.white);
    canvas.drawCircle(Offset(x(i), y(points[i].value)), 5, Paint()..color = color);
  }

  @override
  bool shouldRepaint(_ChartPainter old) => old.at != at || old.color != color || old.points != points;
}
