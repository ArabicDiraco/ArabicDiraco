import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../page.dart';
import '../request_form.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';

/// The same sums as the calculator on the site.
class Loan {
  const Loan({required this.price, required this.down, required this.rate, required this.years});

  final double price, rate;

  /// Percent of the price.
  final int down;
  final int years;

  double get downPayment => price * down / 100;
  double get amount => max(0, price - downPayment);
  int get months => years * 12;
  double get monthly {
    final r = rate / 100 / 12;
    if (amount <= 0) return 0;
    if (r == 0) return amount / months;
    final growth = pow(1 + r, months);
    return amount * r * growth / (growth - 1);
  }

  double get interest => max(0, monthly * months - amount);
  int get principalShare => monthly > 0 ? (amount / (monthly * months) * 100).round() : 100;
  double get fees => price * 0.04 + 4200;
  double get income => monthly * 2.5;
}

class MortgageScreen extends StatefulWidget {
  const MortgageScreen({super.key, this.price});

  final double? price;

  @override
  State<MortgageScreen> createState() => _MortgageScreenState();
}

class _MortgageScreenState extends State<MortgageScreen> {
  static const _buyers = {'UAE National': 15, 'UAE Resident': 20, 'Non-Resident': 35};

  late double _price = widget.price ?? 3500000;
  String _buyer = 'UAE Resident';
  int _down = 20;
  double _rate = 4.25;
  int _years = 25;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final colors = HnColors.of(context);
    final loan = Loan(price: _price, down: _down, rate: _rate, years: _years);

    Widget slider(
      String label,
      String value,
      double at,
      double from,
      double to,
      double step,
      ValueChanged<double> change,
    ) => Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Wrap(
          alignment: WrapAlignment.spaceBetween,
          spacing: 8,
          children: [
            Text(label, style: const TextStyle(color: Hn.muted)),
            Text(value, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 16)),
          ],
        ),
        Slider(
          value: at.clamp(from, to),
          min: from,
          max: to,
          divisions: ((to - from) / step).round(),
          semanticFormatterCallback: (_) => '$label $value',
          onChanged: change,
        ),
      ],
    );

    return HnPage(
      title: state.t('Mortgage'),
      builder: (data) {
        final homes = data.properties.where((p) => !p.isRent && p.price <= _price * 1.05).take(3);
        return [
          SectionTitle(state.t('Calculate your Dubai mortgage')),
          HnCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: 14,
              children: [
                Text(state.t('Buyer profile (UAE Central Bank LTV)'), style: const TextStyle(color: Hn.muted)),
                Wrap(
                  spacing: 8,
                  children: [
                    for (final b in _buyers.entries)
                      ChoiceChip(
                        label: Text(state.t(b.key)),
                        selected: _buyer == b.key,
                        selectedColor: colors.soft,
                        onSelected: (_) => setState(() {
                          _buyer = b.key;
                          _down = b.value;
                        }),
                      ),
                  ],
                ),
                slider(
                  state.t('Dubai property price'),
                  state.aed(_price),
                  _price,
                  500000,
                  max(35000000, _price),
                  50000,
                  (v) => setState(() => _price = (v / 50000).round() * 50000),
                ),
                slider(
                  state.t('Down payment ({pct}%)', {'pct': _down}),
                  state.aed(loan.downPayment),
                  _down.toDouble(),
                  15,
                  80,
                  1,
                  (v) => setState(() => _down = v.round()),
                ),
                slider(
                  state.t('Interest rate'),
                  '${state.number(_rate, 2)}%',
                  _rate,
                  2,
                  9.5,
                  0.05,
                  (v) => setState(() => _rate = v),
                ),
                slider(
                  state.t('Loan term'),
                  state.count('year', _years),
                  _years.toDouble(),
                  5,
                  25,
                  1,
                  (v) => setState(() => _years = v.round()),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(color: Hn.navy, borderRadius: BorderRadius.circular(Hn.radius)),
            child: DefaultTextStyle.merge(
              style: const TextStyle(color: Colors.white),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: 6,
                children: [
                  Text(state.t('Estimated monthly payment')),
                  Text(state.aed(loan.monthly.round()), style: heading(30).copyWith(color: Colors.white)),
                  const SizedBox(height: 6),
                  ExcludeSemantics(
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(99),
                      child: LinearProgressIndicator(
                        value: loan.principalShare / 100,
                        minHeight: 8,
                        color: const Color(0xffff9400),
                        backgroundColor: const Color(0x55ffffff),
                      ),
                    ),
                  ),
                  Wrap(
                    spacing: 16,
                    children: [
                      Text(
                        state.t('Principal ({pct}%)', {'pct': loan.principalShare}),
                        style: const TextStyle(fontSize: 13),
                      ),
                      Text(
                        state.t('Interest ({pct}%)', {'pct': 100 - loan.principalShare}),
                        style: const TextStyle(fontSize: 13),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 8),
          Fact(state.t('Loan amount'), state.aed(loan.amount.round())),
          Fact(
            state.t('Total interest ({years})', {'years': state.count('year', _years)}),
            state.aed(loan.interest.round()),
          ),
          Fact(state.t('Est. DLD & trustee fees (4% + AED 4.2k)'), state.aed(loan.fees.round())),
          Fact(state.t('Recommended monthly income'), state.aed(loan.income.round())),
          const SizedBox(height: 24),
          HnCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: 8,
              children: [
                Text(state.t('Get mortgage pre-approval'), style: heading(19)),
                Text(
                  state.t('Request a tailored UAE bank rate quote and pre-approval call from our Dubai desk.'),
                  style: const TextStyle(color: Hn.muted, height: 1.45),
                ),
                const SizedBox(height: 6),
                RequestForm(
                  button: state.t('Request pre-approval'),
                  done: state.t(
                    'Your Dubai mortgage pre-approval request has been submitted. A HomeNet specialist will contact you shortly.',
                  ),
                  noteLabel: state.t('Notes (optional)'),
                  noteHint: state.t('Preferred Dubai district, fixed vs. variable rate…'),
                  about: (note) => {
                    'propertyTitle': 'Dubai Mortgage Calculation (AED ${_price.round()})',
                    'message': [
                      'Dubai mortgage pre-approval request ($_buyer)',
                      'Budget: AED ${_price.round()} · Down payment: $_down% · Term: $_years yrs',
                      if (note.isNotEmpty) 'Notes: $note',
                    ].join('\n'),
                  },
                ),
              ],
            ),
          ),
          if (homes.isNotEmpty) ...[
            SectionTitle(state.t('Dubai properties within your budget')),
            for (final p in homes) PropertyCard(p),
          ],
        ];
      },
    );
  }
}
