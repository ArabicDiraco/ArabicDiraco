import 'package:material_ui/material_ui.dart';

import '../state.dart';
import '../theme.dart';
import '../widgets.dart';

/// Tells the HomeNet desk that something is wrong. [about] is `home`, `member` or `chat`.
Future<void> report(BuildContext context, String about, String id) => sheet<void>(context, (_) => _Report(about, id));

class _Report extends StatefulWidget {
  const _Report(this.about, this.id);

  final String about, id;

  @override
  State<_Report> createState() => _ReportState();
}

class _ReportState extends State<_Report> {
  static const _reasons = [
    'Fraud or a fake listing',
    'Wrong price or details',
    'Insults, hate or threats',
    'Sexual content',
    'Spam',
    'Something else',
  ];

  final _note = TextEditingController();
  String _reason = '';
  String? _problem;
  bool _busy = false, _sent = false;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _send(AppState state) async {
    if (_reason.isEmpty) return setState(() => _problem = state.t('Choose what is wrong.'));
    setState(() {
      _busy = true;
      _problem = null;
    });
    final res = await state.call(
      'POST',
      '/api/homenet/app/report',
      json: {'about': widget.about, 'id': widget.id, 'reason': _reason, 'note': _note.text.trim()},
    );
    if (!mounted) return;
    setState(() {
      _busy = false;
      _problem = res.error;
      _sent = res.error == null;
    });
  }

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    if (_sent) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 14,
        children: [
          const Center(child: Sticker('sent', size: 84, loop: true)),
          Text(
            state.t('Thank you. We look at your report within 24 hours.'),
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 16, height: 1.5),
          ),
          FilledButton(onPressed: () => Navigator.pop(context), child: Text(state.t('Close'))),
        ],
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 16,
      children: [
        Text(state.t('What is wrong?'), style: heading(24)),
        Choices<String>(
          value: _reason,
          options: {for (final r in _reasons) r: state.t(r)},
          onPick: (v) => setState(() {
            _reason = v;
            _problem = null;
          }),
        ),
        if (widget.about == 'chat')
          Text(
            state.t('Our desk can then read the latest messages of this chat.'),
            style: const TextStyle(color: Hn.muted, height: 1.45),
          ),
        Labelled(
          state.t('Tell us more (optional)'),
          TextField(
            controller: _note,
            minLines: 2,
            maxLines: 5,
            maxLength: 1000,
            textCapitalization: TextCapitalization.sentences,
            decoration: const InputDecoration(counterText: ''),
          ),
        ),
        Problem(_problem),
        FilledButton(
          onPressed: _busy ? null : () => _send(state),
          child: Text(state.t(_busy ? 'Sending…' : 'Send report')),
        ),
      ],
    );
  }
}
