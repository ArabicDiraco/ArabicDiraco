import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../page.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'login.dart';
import 'property.dart';
import 'report.dart';
import 'results.dart';
import '../search.dart';

class ChatsScreen extends StatelessWidget {
  const ChatsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final me = state.member;
    final chats = me?.chats ?? const <Chat>[];
    return HnPage(
      title: state.t('Messages'),
      sticker: chats.isEmpty ? null : 'chat',
      builder: (_) {
        if (me == null) {
          return [
            Message(
              sticker: 'chat',
              title: state.t('Chat with sellers and agents'),
              text: state.t('Sign in to ask about a home and to read the answers here.'),
              action: state.t('Sign in'),
              onAction: () => signedIn(context),
            ),
          ];
        }
        if (chats.isEmpty) {
          return [
            Message(
              sticker: 'chat',
              title: state.t('No messages yet'),
              text: state.t('Open a home from a private seller or an agent and tap Chat.'),
              action: state.t('Explore listings'),
              onAction: () => go<void>(context, const ResultsScreen(Search())),
            ),
          ];
        }
        return [
          const SizedBox(height: 12),
          for (final c in chats)
            Press(
              key: ValueKey(c.id),
              onTap: () => go<void>(context, ChatScreen(c.id)),
              child: Container(
                margin: const EdgeInsets.only(bottom: 10),
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(color: Hn.fill, borderRadius: HnColors.of(context).round),
                child: Row(
                  spacing: 14,
                  children: [
                    Avatar(c.other.avatarUrl, size: 58),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        spacing: 2,
                        children: [
                          Row(
                            spacing: 8,
                            children: [
                              Expanded(
                                child: Text(
                                  c.other.name,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 16),
                                ),
                              ),
                              Text(state.moment(c.at), style: const TextStyle(color: Hn.muted, fontSize: 12.5)),
                            ],
                          ),
                          Text(
                            c.home,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(color: Hn.muted, fontSize: 13),
                          ),
                          Row(
                            spacing: 8,
                            children: [
                              Expanded(
                                child: Text(
                                  c.mine ? '${state.t('You')}: ${written(c.last)}' : written(c.last),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(fontWeight: c.unread > 0 ? FontWeight.w600 : FontWeight.w400),
                                ),
                              ),
                              if (c.unread > 0) Count(c.unread),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
        ];
      },
    );
  }
}

class ChatScreen extends StatefulWidget {
  const ChatScreen(this.id, {super.key});

  final String id;

  @override
  State<ChatScreen> createState() => _ChatScreenState();
}

class _ChatScreenState extends State<ChatScreen> {
  final _text = TextEditingController();
  Timer? _timer;
  OpenChat? _open;
  String? _problem;
  bool _sending = false;

  /// The language of the problem depends on the state, so the first look is not in initState.
  bool _started = false;

  String get _path => '/api/homenet/app/me/chats/${Uri.encodeComponent(widget.id)}';

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    _read(first: true);
    _timer = Timer.periodic(const Duration(seconds: 4), (_) {
      if (WidgetsBinding.instance.lifecycleState case null || AppLifecycleState.resumed) _read();
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _text.dispose();
    super.dispose();
  }

  Future<void> _read({bool first = false}) async {
    final state = App.read(context);
    final res = await state.call('GET', _path);
    if (!mounted) return;
    if (res.error != null) {
      if (_open == null) setState(() => _problem = res.error);
      return;
    }
    final open = OpenChat.fromJson(res.data);
    final news = open.lines.length != _open?.lines.length;
    setState(() {
      _open = open;
      _problem = null;
    });
    // They are read now, so the number on the tab goes away.
    if (news && (first || open.chat.unread > 0)) unawaited(state.refreshMember());
  }

  Future<void> _send() async {
    final state = App.read(context), body = _text.text.trim();
    if (body.isEmpty || _sending) return;
    setState(() => _sending = true);
    final res = await state.call('POST', _path, json: {'body': body});
    if (!mounted) return;
    setState(() => _sending = false);
    if (res.error != null) return say(context, res.error!);
    _text.clear();
    await _read();
    unawaited(state.refreshMember());
  }

  Future<void> _block(AppState state, bool block) async {
    if (block &&
        !await sure(
          context,
          sticker: 'block',
          text: state.t('Block this person? You can no longer message each other and their homes are hidden.'),
          yes: state.t('Block'),
        )) {
      return;
    }
    final problem = await state.change(
      'POST',
      '/api/homenet/app/me/blocks',
      json: {'id': _open!.chat.other.id, 'blocked': block},
    );
    if (!mounted) return;
    if (problem != null) return say(context, problem);
    await _read();
  }

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final colors = HnColors.of(context);
    final open = _open;
    if (open == null) {
      return Scaffold(
        body: SafeArea(
          child: Column(
            children: [
              const HnBar(),
              Expanded(
                child: _problem == null
                    ? const Center(child: Sticker('chat', size: 80, loop: true))
                    : Message(
                        sticker: 'broken',
                        title: state.t('Messages'),
                        text: _problem!,
                        action: state.t('Try again'),
                        onAction: () => _read(first: true),
                      ),
              ),
            ],
          ),
        ),
      );
    }
    final home = state.home(open.chat.propertyId);
    final lines = open.lines.reversed.toList();
    return Scaffold(
      body: SafeArea(
        child: Column(
          children: [
            HnBar(
              middle: Row(
                spacing: 10,
                children: [
                  Avatar(open.chat.other.avatarUrl, size: 42),
                  Expanded(
                    child: Text(open.chat.other.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: heading(17)),
                  ),
                ],
              ),
              actions: [
                RoundButton(
                  'more',
                  label: state.t('More'),
                  onTap: () => sheet<void>(
                    context,
                    (sheetContext) => Column(
                      children: [
                        Line(
                          sticker: 'block',
                          title: state.t(open.blocked ? 'Unblock' : 'Block this person'),
                          onTap: () {
                            Navigator.pop(sheetContext);
                            _block(state, !open.blocked);
                          },
                        ),
                        Line(
                          sticker: 'help',
                          title: state.t('Report this chat'),
                          onTap: () {
                            Navigator.pop(sheetContext);
                            report(context, 'chat', open.chat.id);
                          },
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 4, 20, 8),
              child: Tile(
                padding: const EdgeInsets.all(10),
                onTap: home == null ? null : () => go<void>(context, PropertyScreen(home.id)),
                child: Row(
                  spacing: 12,
                  children: [
                    if (home != null)
                      ClipRRect(
                        borderRadius: BorderRadius.circular(10),
                        child: Photo(home.images.firstOrNull, width: 54, height: 44),
                      ),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            home?.title ?? open.chat.home,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontWeight: FontWeight.w600),
                          ),
                          Text(
                            home == null ? state.t('no longer online') : state.price(home),
                            style: const TextStyle(color: Hn.muted, fontSize: 13),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
            Expanded(
              child: ListView.builder(
                reverse: true,
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 8),
                itemCount: lines.length,
                itemBuilder: (context, i) {
                  final m = lines[i];
                  final together = i + 1 < lines.length && lines[i + 1].mine == m.mine;
                  return Align(
                    key: ValueKey(m.id),
                    alignment: m.mine ? AlignmentDirectional.centerEnd : AlignmentDirectional.centerStart,
                    child: Appear(
                      child: Container(
                        margin: EdgeInsets.only(top: together ? 4 : 12),
                        constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * 0.76),
                        padding: const EdgeInsets.fromLTRB(14, 9, 14, 8),
                        decoration: BoxDecoration(
                          color: m.mine ? colors.action : Hn.fill,
                          borderRadius: BorderRadiusDirectional.only(
                            topStart: const Radius.circular(18),
                            topEnd: const Radius.circular(18),
                            bottomStart: Radius.circular(m.mine ? 18 : 5),
                            bottomEnd: Radius.circular(m.mine ? 5 : 18),
                          ),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.end,
                          spacing: 2,
                          children: [
                            Text(
                              written(m.body),
                              style: TextStyle(fontSize: 15.5, height: 1.35, color: m.mine ? Colors.white : Hn.ink),
                            ),
                            Text(
                              state.moment(m.at),
                              style: TextStyle(fontSize: 11, color: m.mine ? const Color(0xd9ffffff) : Hn.muted),
                            ),
                          ],
                        ),
                      ),
                    ),
                  );
                },
              ),
            ),
            if (open.blocked)
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 14),
                child: Column(
                  children: [
                    Text(
                      state.t('You blocked this person. Unblock to write again.'),
                      textAlign: TextAlign.center,
                      style: const TextStyle(color: Hn.muted),
                    ),
                    TextButton(onPressed: () => _block(state, false), child: Text(state.t('Unblock'))),
                  ],
                ),
              )
            else
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 6, 20, 12),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  spacing: 8,
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _text,
                        minLines: 1,
                        maxLines: 5,
                        textCapitalization: TextCapitalization.sentences,
                        decoration: InputDecoration(hintText: state.t('Write a message…')),
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.only(bottom: 4),
                      child: RoundButton(
                        'send',
                        label: state.t('Send'),
                        color: colors.action,
                        ink: Colors.white,
                        onTap: _sending ? null : _send,
                      ),
                    ),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}

/// The first message to [person] about a home, in a panel; opens the conversation when it is sent.
Future<void> startChat(BuildContext context, Property p, String person) async {
  if (!await signedIn(context) || !context.mounted) return;
  final state = App.read(context);
  final existing = state.member!.chats.where((c) => c.propertyId == p.id && c.other.id == person).firstOrNull;
  final id = existing?.id ?? await sheet<String>(context, (_) => _FirstMessage(p));
  if (id != null && context.mounted) await go<void>(context, ChatScreen(id));
}

class _FirstMessage extends StatefulWidget {
  const _FirstMessage(this.property);

  final Property property;

  @override
  State<_FirstMessage> createState() => _FirstMessageState();
}

class _FirstMessageState extends State<_FirstMessage> {
  /// The owner and the advisor of the home already know that it is there.
  late final _own = switch (App.read(context).member) {
    final me? => widget.property.ownerId == me.id || me.advises(widget.property),
    null => false,
  };
  late final _text = TextEditingController(
    text: _own ? '' : App.read(context).t('Hello, is this home still available?'),
  );
  String? _problem;
  bool _busy = false;

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final state = App.read(context);
    setState(() => _busy = true);
    final res = await state.call(
      'POST',
      '/api/homenet/app/me/chats',
      json: {'propertyId': widget.property.id, 'body': _text.text},
    );
    if (res.error == null) await state.refreshMember();
    if (!mounted) return;
    if (res.error == null) return Navigator.pop(context, res.data['id'] as String?);
    setState(() {
      _busy = false;
      _problem = res.error;
    });
  }

  @override
  Widget build(BuildContext context) {
    final state = App.of(context), p = widget.property;
    final name = !_own
        ? ''
        : p.ownerId == state.member?.id
        ? state.data?.agent(p.agentId)?.name ?? ''
        : p.ownerName;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 14,
      children: [
        Row(
          children: [
            Expanded(
              child: Text(
                name.isEmpty ? state.t('Send a message') : state.t('Message to {name}', {'name': name}),
                style: heading(24),
              ),
            ),
            const Sticker('chat', size: 46),
          ],
        ),
        TextField(
          controller: _text,
          minLines: 3,
          maxLines: 6,
          textCapitalization: TextCapitalization.sentences,
          decoration: InputDecoration(hintText: state.t('Write a message…')),
        ),
        Problem(_problem),
        FilledButton(onPressed: _busy ? null : _send, child: Text(state.t(_busy ? 'Sending…' : 'Send'))),
      ],
    );
  }
}
