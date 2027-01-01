import 'dart:typed_data';

import 'package:material_ui/material_ui.dart';

import '../page.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'listing_form.dart';

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  static const _kinds = {
    'buyer': ('search', 'Buyer or renter', 'Save homes and chat with sellers.'),
    'seller': ('home', 'Private seller or landlord', 'Sell or rent out your own home.'),
    'agent': ('advisor', 'Agent', 'List homes for clients, with an advisor page after approval.'),
  };

  late final _me = App.read(context).member!;
  late String _kind = _me.kind;
  late final _name = TextEditingController(text: _me.name), _phone = TextEditingController(text: _me.phone);
  late final _agency = TextEditingController(text: _me.agency), _licence = TextEditingController(text: _me.licenceNo);
  late final _bio = TextEditingController(text: _me.bio);
  Upload? _photo;
  String? _problem;
  bool _busy = false;

  @override
  void dispose() {
    for (final c in [_name, _phone, _agency, _licence, _bio]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save(AppState state) async {
    setState(() {
      _busy = true;
      _problem = null;
    });
    final problem = await state.change(
      'POST',
      '/api/homenet/app/me',
      content: true,
      photoField: 'avatar',
      photos: [?_photo],
      form: [
        ('kind', _kind),
        ('displayName', _name.text),
        ('phone', _phone.text),
        ('agency', _agency.text),
        ('licenceNo', _licence.text),
        ('bio', _bio.text),
      ],
    );
    if (!mounted) return;
    setState(() {
      _busy = false;
      _problem = problem;
    });
    if (problem != null) return;
    say(context, state.t('Your profile is saved.'));
    Navigator.pop(context);
  }

  Future<void> _delete(AppState state) async {
    if (!await sure(
          context,
          sticker: 'block',
          text: state.t(
            'Your profile, photos, listings, messages, saved homes and requests are removed at once. This cannot be undone.',
          ),
          yes: state.t('Delete account'),
        ) ||
        !mounted) {
      return;
    }
    setState(() => _busy = true);
    final problem = await state.deleteAccount();
    if (!mounted) return;
    if (problem != null) {
      return setState(() {
        _busy = false;
        _problem = problem;
      });
    }
    say(context, state.t('Your account is deleted.'));
    Navigator.of(context).popUntil((r) => r.isFirst);
  }

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final colors = HnColors.of(context);
    Widget field(
      String label,
      TextEditingController c,
      int most, {
      bool ltr = false,
      int lines = 1,
      TextInputType? type,
      String? hint,
    }) => Padding(
      padding: const EdgeInsets.only(top: 18),
      child: Labelled(
        state.t(label),
        TextField(
          controller: c,
          maxLength: most,
          maxLines: lines,
          keyboardType: type,
          textDirection: ltr ? TextDirection.ltr : null,
          decoration: InputDecoration(
            counterText: '',
            hintText: hint,
            hintTextDirection: ltr ? TextDirection.ltr : null,
          ),
        ),
      ),
    );
    return HnPage(
      title: state.t('Profile'),
      bottom: BottomBar(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: 10,
          children: [
            Problem(_problem),
            FilledButton(
              onPressed: _busy ? null : () => _save(state),
              child: Text(state.t(_busy ? 'Sending…' : 'Save changes')),
            ),
          ],
        ),
      ),
      builder: (_) => [
        const SizedBox(height: 10),
        Center(
          child: Press(
            label: state.t('Choose a photo'),
            onTap: () async {
              final picked = await pickPhotos(1);
              if (!mounted) return;
              if (picked == null) {
                return say(
                  this.context,
                  state.t('HomeNet cannot open your photos. Allow it in the settings of your phone.'),
                );
              }
              if (picked.isNotEmpty) setState(() => _photo = picked.first);
            },
            child: Stack(
              children: [
                _photo == null
                    ? Avatar(_me.avatarUrl, size: 112)
                    : ClipOval(
                        child: Image.memory(
                          Uint8List.fromList(_photo!.bytes),
                          width: 112,
                          height: 112,
                          fit: BoxFit.cover,
                        ),
                      ),
                PositionedDirectional(
                  bottom: 0,
                  end: 0,
                  child: Container(
                    padding: const EdgeInsets.all(9),
                    decoration: BoxDecoration(color: colors.panel, shape: BoxShape.circle),
                    child: HnIcon('camera', size: 18, color: colors.panelInk),
                  ),
                ),
              ],
            ),
          ),
        ),
        SectionTitle(state.t('I use HomeNet as')),
        for (final k in _kinds.entries)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Tile(
              color: _kind == k.key ? colors.soft : Hn.fill,
              padding: const EdgeInsets.all(12),
              onTap: () => setState(() => _kind = k.key),
              child: Row(
                spacing: 12,
                children: [
                  Sticker(k.value.$1, size: 36),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(state.t(k.value.$2), style: const TextStyle(fontWeight: FontWeight.w600)),
                        Text(state.t(k.value.$3), style: const TextStyle(color: Hn.muted, fontSize: 13)),
                      ],
                    ),
                  ),
                  if (_kind == k.key) const HnIcon('check', color: Hn.navy),
                ],
              ),
            ),
          ),
        if (_kind == 'agent')
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(
              state.t(
                _me.verified
                    ? 'Your agent page is approved. Changing your name, agency or licence number needs a new approval.'
                    : 'HomeNet checks your licence before your agent page is shown.',
              ),
              style: const TextStyle(color: Hn.muted, height: 1.45),
            ),
          ),
        field('Name', _name, 60),
        field('Phone number', _phone, 30, ltr: true, type: TextInputType.phone, hint: '+971 50 000 0000'),
        if (_kind == 'agent') ...[field('Agency', _agency, 80), field('RERA licence number', _licence, 40, ltr: true)],
        field('About you', _bio, 600, lines: 4),
        Padding(
          padding: const EdgeInsets.only(top: 12),
          child: Text(
            state.t('Your name, photo, phone number and text are public on your listings.'),
            style: const TextStyle(color: Hn.muted, fontSize: 13, height: 1.45),
          ),
        ),
        const SizedBox(height: 24),
        TextButton(
          style: TextButton.styleFrom(foregroundColor: Hn.red),
          onPressed: _busy ? null : () => _delete(state),
          child: Text(state.t('Delete account')),
        ),
      ],
    );
  }
}
