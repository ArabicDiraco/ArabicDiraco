import 'package:material_ui/material_ui.dart';

import 'models.dart';
import 'state.dart';
import 'theme.dart';
import 'widgets.dart';

/// How a home is doing, for the member who placed it; the same words as on the site.
const listingStates = {
  'online': 'Online',
  'waiting': 'Waiting for approval',
  'refused': 'Not approved',
  'paused': 'Paused',
  'sold': 'Sold',
  'rented': 'Rented',
};

(Color, Color) _colors(String state) => switch (state) {
  'online' => (Hn.sky, Hn.navy),
  'waiting' => (Hn.wait, Hn.ink),
  'refused' => (Hn.wrong, Hn.wrongInk),
  _ => (Hn.fill, Hn.ink),
};

class StateTag extends StatelessWidget {
  const StateTag(this.state, {super.key});

  final String state;

  @override
  Widget build(BuildContext context) {
    final (background, color) = _colors(state);
    return Tag(App.of(context).t(listingStates[state] ?? 'Paused'), background: background, color: color);
  }
}

/// For the owner and the advisor of a home: why visitors do not see it, and what to do about it.
class StateNote extends StatelessWidget {
  const StateNote(this.property, {super.key});

  final Property property;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context), p = property;
    if (p.state == 'online') return const SizedBox.shrink();
    final (background, color) = _colors(p.state);
    final texts = switch (p.state) {
      'waiting' => [
        state.t('HomeNet is checking this home. Until it is approved, visitors cannot see it.'),
        if (p.permitNo.isEmpty) state.t('The permit number is still missing. Without it a home cannot go online.'),
      ],
      'refused' => [
        if (p.reviewNote.isNotEmpty) written(p.reviewNote),
        state.t('Visitors cannot see this home. Change it and save it to send it in again.'),
      ],
      'sold' => [state.t('This home is sold.')],
      'rented' => [state.t('This home is rented out.')],
      _ => [state.t('This home is paused, so visitors cannot see it.')],
    };
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      margin: const EdgeInsets.only(bottom: 16),
      decoration: BoxDecoration(color: background, borderRadius: HnColors.of(context).round),
      child: DefaultTextStyle.merge(
        style: TextStyle(color: color, height: 1.45),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          spacing: 6,
          children: [
            Text(
              state.t(listingStates[p.state] ?? 'Paused'),
              style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 16),
            ),
            for (final text in texts) Text(text),
          ],
        ),
      ),
    );
  }
}

/// The advertising permit of a home, with its QR code. Dubai asks for it on every advert.
class PermitSection extends StatelessWidget {
  const PermitSection(this.property, {super.key});

  final Property property;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context), p = property;
    final code = p.permitQr;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SectionTitle(state.t('Permit')),
        Row(
          spacing: 16,
          children: [
            if (code != null)
              Press(
                label: state.t('QR code of the permit'),
                onTap: () => open(context, p.permitUrl),
                child: Container(
                  padding: const EdgeInsets.all(2),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    border: Border.all(color: Hn.line),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: CustomPaint(size: const Size.square(112), painter: _Squares(code)),
                ),
              ),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                spacing: 4,
                children: [
                  Text(state.t('Permit number'), style: const TextStyle(color: Hn.muted, fontSize: 13)),
                  Text(p.permitNo, textDirection: TextDirection.ltr, style: heading(18)),
                  Text(
                    state.t('Permit of the Dubai Land Department (Trakheesi) for this advert.'),
                    style: const TextStyle(color: Hn.muted, fontSize: 13, height: 1.45),
                  ),
                ],
              ),
            ),
          ],
        ),
        if (p.permitUrl.isNotEmpty)
          LinkText(state.t('Check it at the Dubai Land Department'), () => open(context, p.permitUrl)),
      ],
    );
  }
}

/// The white edge of four squares belongs to the code: scanners need it.
class _Squares extends CustomPainter {
  const _Squares(this.code);

  final QrCode code;

  @override
  void paint(Canvas canvas, Size size) {
    final side = size.width / (code.size + 8);
    final ink = Paint()
      ..color = Hn.ink
      ..isAntiAlias = false;
    for (var y = 0; y < code.size; y++) {
      for (var x = 0; x < code.size; x++) {
        if (!code.dark(x, y)) continue;
        // Neighbours are drawn as one, so there are no lines between them.
        final from = x;
        while (x + 1 < code.size && code.dark(x + 1, y)) {
          x++;
        }
        canvas.drawRect(Rect.fromLTRB((from + 4) * side, (y + 4) * side, (x + 5) * side, (y + 5) * side), ink);
      }
    }
  }

  @override
  bool shouldRepaint(_Squares old) => old.code != code;
}

/// The number and the link of a permit, as fields.
class PermitFields extends StatelessWidget {
  const PermitFields({super.key, required this.number, required this.link});

  final TextEditingController number, link;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 20,
      children: [
        Labelled(
          state.t('Permit number (Trakheesi)'),
          TextField(
            controller: number,
            maxLength: 40,
            autocorrect: false,
            enableSuggestions: false,
            textDirection: TextDirection.ltr,
            decoration: const InputDecoration(counterText: ''),
          ),
        ),
        Labelled(
          state.t('Link in the QR code of the permit (optional)'),
          TextField(
            controller: link,
            maxLength: 400,
            autocorrect: false,
            enableSuggestions: false,
            keyboardType: TextInputType.url,
            textDirection: TextDirection.ltr,
            decoration: const InputDecoration(
              counterText: '',
              hintText: 'https://dubailand.gov.ae/…',
              hintTextDirection: TextDirection.ltr,
            ),
          ),
        ),
      ],
    );
  }
}

/// The advisor adds the permit of a home that chose them, in a panel.
class PermitForm extends StatefulWidget {
  const PermitForm(this.property, {super.key});

  final Property property;

  @override
  State<PermitForm> createState() => _PermitFormState();
}

class _PermitFormState extends State<PermitForm> {
  late final _number = TextEditingController(text: widget.property.permitNo);
  late final _link = TextEditingController(text: widget.property.permitUrl);
  bool _busy = false;
  String? _problem;

  @override
  void dispose() {
    _number.dispose();
    _link.dispose();
    super.dispose();
  }

  Future<void> _save(AppState state) async {
    setState(() => _busy = true);
    final problem = await state.change(
      'POST',
      '/api/homenet/app/me/listings/${Uri.encodeComponent(widget.property.id)}/permit',
      content: true,
      form: [('permitNo', _number.text), ('permitUrl', _link.text)],
    );
    if (!mounted) return;
    if (problem == null) return Navigator.pop(context, true);
    setState(() {
      _busy = false;
      _problem = problem;
    });
  }

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 16,
      children: [
        Row(
          children: [
            Expanded(child: Text(state.t('Permit'), style: heading(24))),
            const Sticker('guard', size: 46),
          ],
        ),
        Text(
          state.t(
            'Add the permit number of the Dubai Land Department. HomeNet then checks the home and puts it online.',
          ),
          style: const TextStyle(color: Hn.muted, height: 1.45),
        ),
        PermitFields(number: _number, link: _link),
        Problem(_problem),
        FilledButton(onPressed: _busy ? null : () => _save(state), child: Text(state.t(_busy ? 'Sending…' : 'Save'))),
      ],
    );
  }
}

/// Opens the panel, and says so when the permit is saved.
Future<void> addPermit(BuildContext context, Property p) async {
  final saved = await sheet<bool>(context, (_) => PermitForm(p));
  if (saved == true && context.mounted) say(context, App.read(context).t('Saved. HomeNet checks the home now.'));
}
