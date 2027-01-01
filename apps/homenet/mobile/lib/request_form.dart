import 'package:material_ui/material_ui.dart';

import 'state.dart';
import 'widgets.dart';

/// Name, email, phone and a note with a send button; used for viewings and mortgages.
class RequestForm extends StatefulWidget {
  const RequestForm({
    super.key,
    required this.button,
    required this.done,
    required this.noteLabel,
    required this.noteHint,
    required this.about,
    this.askDate = false,
  });

  final String button, done, noteLabel, noteHint;
  final bool askDate;

  /// What the request is about, with the visitor's note in it.
  final Map<String, Object?> Function(String note) about;

  @override
  State<RequestForm> createState() => _RequestFormState();
}

class _RequestFormState extends State<RequestForm> with AutomaticKeepAliveClientMixin {
  /// Keeps what was typed when the form is scrolled out of view.
  @override
  bool get wantKeepAlive => true;

  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _phone = TextEditingController();
  final _note = TextEditingController();
  DateTime? _date;
  bool _busy = false, _sent = false, _failed = false;

  bool _filled = false;

  /// What HomeNet already knows of a member does not have to be typed.
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final me = App.of(context).member;
    if (_filled || me == null) return;
    _filled = true;
    if (_name.text.isEmpty) _name.text = me.name;
    if (_phone.text.isEmpty) _phone.text = me.phone;
  }

  @override
  void dispose() {
    for (final c in [_name, _email, _phone, _note]) {
      c.dispose();
    }
    super.dispose();
  }

  String? get _isoDate => _date?.toIso8601String().substring(0, 10);

  Future<void> _send(AppState state) async {
    if (!_form.currentState!.validate()) return;
    setState(() => _busy = true);
    final ok = await state.send({
      'name': _name.text.trim(),
      'email': _email.text.trim(),
      'phone': _phone.text.trim(),
      'preferredDate': _isoDate,
      ...widget.about(_note.text.trim()),
    });
    if (!mounted) return;
    // The form is much taller than the answer: go to its top first, or the answer would be off the screen.
    if (ok) await Scrollable.ensureVisible(context, alignment: 0.2, duration: const Duration(milliseconds: 250));
    if (!mounted) return;
    setState(() {
      _busy = false;
      _sent = ok;
      _failed = !ok;
    });
  }

  Future<void> _pickDate() async {
    final now = DateTime.now();
    final day = await showDatePicker(
      context: context,
      firstDate: now,
      lastDate: now.add(const Duration(days: 180)),
      initialDate: _date,
    );
    if (day != null && mounted) setState(() => _date = day);
  }

  Widget _field(
    String label,
    TextEditingController controller,
    String hint, {
    TextInputType? type,
    String? autofill,
    String? Function(String)? check,
    int lines = 1,
  }) {
    // Mail addresses and numbers are read from left to right in Arabic too.
    final direction = type == TextInputType.emailAddress || type == TextInputType.phone ? TextDirection.ltr : null;
    return Labelled(
      label,
      TextFormField(
        controller: controller,
        keyboardType: type,
        maxLines: lines,
        autofillHints: autofill == null ? null : [autofill],
        textDirection: direction,
        validator: check == null ? null : (v) => check((v ?? '').trim()),
        decoration: InputDecoration(hintText: hint, hintTextDirection: direction),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    final state = App.of(context);
    if (_sent) {
      return Column(
        spacing: 12,
        children: [
          const Sticker('sent', size: 96, loop: true),
          Text(widget.done, textAlign: TextAlign.center, style: const TextStyle(fontSize: 16, height: 1.5)),
        ],
      );
    }
    return Form(
      key: _form,
      child: AutofillGroup(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: 16,
          children: [
            _field(
              state.t('Full name'),
              _name,
              state.t('Your full name'),
              type: TextInputType.name,
              autofill: AutofillHints.name,
              check: (v) => v.isEmpty ? state.t('Please enter your name.') : null,
            ),
            _field(
              state.t('Email address'),
              _email,
              'you@example.com',
              type: TextInputType.emailAddress,
              autofill: AutofillHints.email,
              check: (v) =>
                  RegExp(r'^\S+@\S+\.\S+$').hasMatch(v) ? null : state.t('Please enter a valid email address.'),
            ),
            _field(
              state.t('Phone number'),
              _phone,
              '+971 50 000 0000',
              type: TextInputType.phone,
              autofill: AutofillHints.telephoneNumber,
            ),
            if (widget.askDate)
              Labelled(
                state.t('Preferred date'),
                Press(
                  onTap: _pickDate,
                  child: InputDecorator(
                    decoration: const InputDecoration(),
                    child: Text(_date == null ? state.t('Choose a day') : state.day(_isoDate!)),
                  ),
                ),
              ),
            _field(widget.noteLabel, _note, widget.noteHint, lines: 3),
            Problem(_failed ? state.t('Your request was not sent. Check your connection and try again.') : null),
            FilledButton(
              onPressed: _busy ? null : () => _send(state),
              child: Text(_busy ? state.t('Sending…') : widget.button),
            ),
          ],
        ),
      ),
    );
  }
}
