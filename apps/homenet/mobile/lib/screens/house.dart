import 'package:material_ui/material_ui.dart';

import '../model3d.dart';
import '../models.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';

HouseModel _model(Property p) =>
    HouseModel(p, Color.lerp(Hn.sun, Colors.white, 0.25)!, Color.lerp(Hn.sea, Colors.white, 0.35)!);

/// The home in 3D on its own page, with the large one behind the button.
class HouseSection extends StatefulWidget {
  const HouseSection(this.property, {super.key});

  final Property property;

  @override
  State<HouseSection> createState() => _HouseSectionState();
}

class _HouseSectionState extends State<HouseSection> {
  int _floor = 0;
  late HouseModel _house;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _house = _model(widget.property);
  }

  @override
  Widget build(BuildContext context) {
    final state = App.of(context), floors = _house.storeys;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SectionTitle(state.t('The home in 3D')),
        Container(
          height: 340,
          clipBehavior: Clip.antiAlias,
          decoration: BoxDecoration(
            color: Hn.fill,
            borderRadius: BorderRadius.circular(HnColors.of(context).radius < 10 ? 4 : 24),
          ),
          child: Stack(
            children: [
              Positioned.fill(child: HouseView(floors[_floor], key: ValueKey(_floor))),
              PositionedDirectional(
                top: 12,
                end: 12,
                child: RoundButton(
                  'expand',
                  label: state.t('Larger'),
                  color: Hn.paper,
                  onTap: () => go<void>(context, HouseScreen(widget.property, floor: _floor)),
                ),
              ),
              if (floors.length > 1)
                PositionedDirectional(
                  top: 14,
                  start: 14,
                  child: _Floors(floors.length, _floor, (i) => setState(() => _floor = i)),
                ),
            ],
          ),
        ),
        const SizedBox(height: 10),
        const _Impression(),
      ],
    );
  }
}

class _Impression extends StatelessWidget {
  const _Impression();

  @override
  Widget build(BuildContext context) => Text(
    App.of(context).t('An impression made from the rooms and size in this listing. The real layout can be different.'),
    style: const TextStyle(color: Hn.muted, fontSize: 13, height: 1.45),
  );
}

class _Floors extends StatelessWidget {
  const _Floors(this.count, this.now, this.onPick);

  final int count, now;
  final ValueChanged<int> onPick;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(3),
    decoration: BoxDecoration(color: Hn.shade, borderRadius: BorderRadius.circular(99)),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        for (var i = 0; i < count; i++)
          Press(
            selected: i == now,
            onTap: () => onPick(i),
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 180),
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
              decoration: BoxDecoration(
                color: i == now ? Hn.navy : Hn.navy.withValues(alpha: 0),
                borderRadius: BorderRadius.circular(99),
              ),
              child: Text(
                App.of(context).t('Floor {n}', {'n': i + 1}),
                textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.2),
                style: TextStyle(fontWeight: FontWeight.w600, fontSize: 13, color: i == now ? Colors.white : Hn.ink),
              ),
            ),
          ),
      ],
    ),
  );
}

/// The model on the whole screen: turn, tilt and zoom.
class HouseScreen extends StatefulWidget {
  const HouseScreen(this.property, {super.key, this.floor = 0});

  final Property property;
  final int floor;

  @override
  State<HouseScreen> createState() => _HouseScreenState();
}

class _HouseScreenState extends State<HouseScreen> {
  late int _floor = widget.floor;
  late HouseModel _house;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _house = _model(widget.property);
  }

  @override
  Widget build(BuildContext context) {
    final state = App.of(context), p = widget.property, floors = _house.storeys;
    return Scaffold(
      backgroundColor: Hn.paper,
      body: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
              child: Row(
                children: [
                  if (floors.length > 1)
                    Expanded(
                      child: FittedBox(
                        fit: BoxFit.scaleDown,
                        alignment: AlignmentDirectional.centerStart,
                        child: _Floors(floors.length, _floor, (i) => setState(() => _floor = i)),
                      ),
                    )
                  else
                    Expanded(child: Text(state.t('The home in 3D'), style: heading(20))),
                  const SizedBox(width: 12),
                  RoundButton(
                    'close',
                    label: state.t('Close'),
                    color: Colors.white,
                    onTap: () => Navigator.pop(context),
                  ),
                ],
              ),
            ),
            Expanded(child: HouseView(floors[_floor], key: ValueKey(_floor), free: true)),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(state.price(p), style: heading(27)),
                  const SizedBox(height: 8),
                  Specs(p),
                  const SizedBox(height: 12),
                  Text(
                    state.t('Turn it with one finger, zoom with two.'),
                    style: const TextStyle(fontWeight: FontWeight.w500),
                  ),
                  const SizedBox(height: 4),
                  const _Impression(),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
