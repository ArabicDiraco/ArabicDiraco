import 'dart:async';

import 'package:flutter_svg/flutter_svg.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../page.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'legal.dart';

/// True when the visitor is signed in, after asking them to sign in when needed.
Future<bool> signedIn(BuildContext context) async =>
    App.read(context).signedIn || (await go<bool>(context, const LoginScreen()) ?? false);

/// Sign in with AUTHENTIC: approve in that app on this phone, or scan the code with another one.
class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  static const _navy = Color(0xff112e40);

  Timer? _poll, _tick;
  bool _busy = false, _scan = false, _claimed = false;
  String? _problem, _code, _picture;
  DateTime _end = DateTime(0);

  @override
  void dispose() {
    _stop();
    super.dispose();
  }

  void _stop() {
    _poll?.cancel();
    _tick?.cancel();
  }

  Future<void> _start({required bool scan}) async {
    final state = App.read(context);
    _stop();
    setState(() {
      _busy = true;
      _problem = null;
    });
    final res = await state.call('POST', '/authentic/start', json: {'channel': scan ? 'qr' : 'app'});
    if (!mounted) return;
    final d = res.data;
    final link = Uri.tryParse('${d['appLink'] ?? ''}');
    final safe = link != null && (link.scheme == 'authentic' || link.scheme == 'https');
    final picture = d['dotCodeSvg'] ?? d['qrSvg'];
    if (res.error != null || (scan ? picture is! String : !safe)) {
      return _fail(switch (d['error']) {
        'authentic_not_configured' => state.t('Signing in is not switched on yet. Please come back later.'),
        'rate_limited' => state.t('Too many tries. Please wait two minutes.'),
        _ =>
          res.status == 0 || res.status == 451
              ? res.error!
              : state.t('Signing in does not work right now. Please try again later.'),
      });
    }
    setState(() {
      _busy = false;
      _claimed = false;
      _scan = scan;
      _code = '${d['displayCode'] ?? ''}';
      _picture = scan ? picture as String : null;
      _end = DateTime.tryParse('${d['expiresAt']}') ?? DateTime.now().add(const Duration(minutes: 2));
    });
    _tick = Timer.periodic(const Duration(seconds: 1), (_) => setState(() {}));
    _wait(state);
    if (!scan) {
      var opened = false;
      try {
        opened = await launchUrl(link!, mode: LaunchMode.externalApplication);
      } catch (_) {
        // Told below.
      }
      if (!opened && mounted) {
        _fail(
          state.t('The AUTHENTIC app is not on this phone. Install it, or scan the code with a phone that has it.'),
        );
      }
    }
  }

  void _wait(AppState state) => _poll = Timer(const Duration(milliseconds: 1500), () async {
    final res = await state.call('GET', '/authentic/status');
    if (!mounted || _code == null) return;
    switch (res.data['status']) {
      case 'approved':
        _stop();
        await state.refreshMember();
        if (!mounted) return;
        state.signedIn
            ? Navigator.of(context).pop(true)
            : _fail(state.t('Signing in does not work right now. Please try again later.'));
      case 'rejected':
        _fail(state.t('You rejected this in the AUTHENTIC app.'));
      case 'expired':
        _fail(state.t('The code has expired. Please start again.'));
      default:
        // Also when there is no connection for a moment.
        setState(() => _claimed = res.data['status'] == 'claimed');
        DateTime.now().isAfter(_end.add(const Duration(seconds: 20)))
            ? _fail(state.t('The code has expired. Please start again.'))
            : _wait(state);
    }
  });

  void _fail(String text) {
    _stop();
    setState(() {
      _busy = false;
      _code = null;
      _problem = text;
    });
  }

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    return Scaffold(
      body: SafeArea(
        child: Column(
          children: [
            const HnBar(),
            Expanded(
              child: Center(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.fromLTRB(24, 0, 24, 24),
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 460),
                    child: _code == null ? _welcome(state) : _waiting(state),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _welcome(AppState state) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      const Center(child: Sticker('signin', size: 96, loop: true)),
      const SizedBox(height: 14),
      Text(state.t('Sign in to HomeNet'), textAlign: TextAlign.center, style: heading(28)),
      const SizedBox(height: 22),
      for (final (i, (sticker, text)) in const [
        ('saved', 'Save homes and searches'),
        ('chat', 'Chat with sellers and agents'),
        ('sale', 'Sell or rent out your home'),
        ('paint', 'Give your home page your own style'),
      ].indexed)
        Appear(
          place: i + 1,
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 7),
            child: Row(
              spacing: 14,
              children: [
                Sticker(sticker, size: 32),
                Expanded(
                  child: Text(state.t(text), style: const TextStyle(fontWeight: FontWeight.w500, fontSize: 15.5)),
                ),
              ],
            ),
          ),
        ),
      const SizedBox(height: 22),
      Problem(_problem),
      const SizedBox(height: 12),
      FilledButton(
        style: FilledButton.styleFrom(backgroundColor: _navy),
        onPressed: _busy ? null : () => _start(scan: false),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          spacing: 10,
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(6),
              child: SvgPicture.asset('assets/authentic.svg', width: 26, height: 26, excludeFromSemantics: true),
            ),
            Flexible(child: Text(state.t(_busy ? 'One moment…' : 'Sign in with AUTHENTIC'))),
          ],
        ),
      ),
      TextButton(onPressed: _busy ? null : () => _start(scan: true), child: Text(state.t('Scan with another phone'))),
      const SizedBox(height: 6),
      const LegalNote(),
      const SizedBox(height: 6),
      Text(
        state.t('HomeNet uses your AUTHENTIC account from Arabic Diraco. There is no separate password.'),
        textAlign: TextAlign.center,
        style: const TextStyle(color: Hn.muted, fontSize: 13, height: 1.45),
      ),
    ],
  );

  Widget _waiting(AppState state) {
    final left = _end.difference(DateTime.now()).inSeconds.clamp(0, 5999);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 14,
      children: [
        if (_scan)
          Center(
            child: Container(
              width: 264,
              height: 264,
              padding: const EdgeInsets.all(8),
              child: SvgPicture.string(_picture!, semanticsLabel: state.t('AUTHENTIC code to scan')),
            ),
          )
        else
          Center(child: Sticker(_claimed ? 'visit' : 'call', key: ValueKey(_claimed), size: 96, loop: true)),
        Text(
          state.t(
            _claimed
                ? 'Almost there: approve it on your phone'
                : (_scan ? 'Scan this with the AUTHENTIC app' : 'Approve in the AUTHENTIC app'),
          ),
          textAlign: TextAlign.center,
          style: heading(22),
        ),
        Text(
          state.t('Check that the app shows this code:'),
          textAlign: TextAlign.center,
          style: const TextStyle(color: Hn.muted),
        ),
        Center(
          child: Tile(
            color: Hn.fill,
            padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 12),
            child: Text(_code!, textDirection: TextDirection.ltr, style: heading(30).copyWith(letterSpacing: 4)),
          ),
        ),
        Text(
          state.t('Expires in {time}', {'time': '${left ~/ 60}:${'${left % 60}'.padLeft(2, '0')}'}),
          textAlign: TextAlign.center,
          style: const TextStyle(color: Hn.muted),
        ),
        TextButton(
          onPressed: () {
            _stop();
            setState(() => _code = null);
          },
          child: Text(state.t('Cancel')),
        ),
      ],
    );
  }
}
