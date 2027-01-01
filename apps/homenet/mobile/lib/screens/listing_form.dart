import 'dart:typed_data';

import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../page.dart';
import '../permit.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'login.dart';

/// Photos from the phone, made smaller so they arrive quickly. Null when the phone gave no access.
Future<List<Upload>?> pickPhotos(int most) async {
  try {
    final picker = ImagePicker();
    const side = 1800.0, quality = 84;
    final files = most == 1
        ? [?await picker.pickImage(source: ImageSource.gallery, maxWidth: 800, maxHeight: 800, imageQuality: quality)]
        : await picker.pickMultiImage(maxWidth: side, maxHeight: side, imageQuality: quality);
    return [for (final f in files.take(most)) (name: 'photo.jpg', bytes: await f.readAsBytes())];
  } catch (_) {
    return null;
  }
}

/// Placing a home in six short steps, or changing one that is there on one page.
class ListingForm extends StatefulWidget {
  const ListingForm({super.key, this.listing});

  final Property? listing;

  @override
  State<ListingForm> createState() => _ListingFormState();
}

class _ListingFormState extends State<ListingForm> {
  static const _photosMost = 8;
  static const _titles = [
    'What do you offer?',
    'Where is it?',
    'What is it like?',
    'Add photos',
    'Price and description',
    'Permit',
  ];
  static const _stickers = ['home', 'plot', 'area', 'camera', 'listing', 'guard'];
  static const _kinds = {
    'villa': ('villa', 'Villa'),
    'apartment': ('tower', 'Apartment'),
    'house': ('home', 'House'),
    'office': ('office', 'Office'),
    'plot': ('plot', 'Plot'),
  };

  late final Property? _old = widget.listing;
  late String _purpose = _old?.purpose ?? 'buy';
  late String _category = _old?.category ?? 'villa';
  late String _period = _old?.pricePeriod == 'month' ? 'month' : 'year';
  late String _status = _old?.status ?? 'active';
  late String _agent = _old?.agentId ?? '';
  late int _beds = _old?.bedrooms ?? 2, _baths = _old?.bathrooms ?? 2, _kitchens = _old?.kitchens ?? 1;
  late final List<String> _kept = [
    for (final i in _old?.images ?? const <String>[])
      if (!i.startsWith('/homenet/art/')) i,
  ];
  final List<Upload> _new = [];

  late final _title = _field(_old?.title), _price = _field(_whole(_old?.price)), _place = _field(_old?.neighborhood);
  late final _address = _field(_old?.address),
      _size = _field(_whole(_old?.areaSqft)),
      _year = _field(_whole(_old?.yearBuilt));
  late final _extras = _field(_old?.amenities.join(', ')), _about = _field(_old?.description);
  late final _permitNo = _field(_old?.permitNo), _permitUrl = _field(_old?.permitUrl);
  final _fields = <TextEditingController>[];

  int _step = 0;
  bool _busy = false, _done = false;
  String? _problem;

  static String _whole(num? n) => n == null || n == 0 ? '' : '${n.round()}';
  TextEditingController _field(String? text) {
    final c = TextEditingController(text: text ?? '');
    _fields.add(c);
    return c;
  }

  @override
  void dispose() {
    for (final c in _fields) {
      c.dispose();
    }
    super.dispose();
  }

  int get _photos => _kept.length + _new.length;

  /// The parts on the screen: one at a time for a new home, all of them for one that is there.
  List<int> get _shown => _old == null ? [_step] : [for (var i = 0; i < _titles.length; i++) i];

  /// Digits of the keyboard, also Arabic ones, without spaces and commas.
  static String _digits(String text) =>
      text.replaceAllMapped(RegExp('[٠-٩]'), (m) => '${m[0]!.codeUnitAt(0) - 0x660}').replaceAll(RegExp(r'[^\d.]'), '');

  String? _missing(AppState state, int step) => switch (step) {
    1 when _place.text.trim().isEmpty => state.t('Please fill in the neighborhood.'),
    4 when _title.text.trim().isEmpty || (double.tryParse(_digits(_price.text)) ?? 0) <= 0 => state.t(
      'Please fill in the listing title and a valid price.',
    ),
    _ => null,
  };

  void _go(int step) {
    FocusScope.of(context).unfocus();
    setState(() {
      _step = step;
      _problem = null;
    });
  }

  Future<void> _next(AppState state) async {
    final missing = [for (final i in _shown) ?_missing(state, i)].firstOrNull;
    if (missing != null) return setState(() => _problem = missing);
    if (_shown.last < _titles.length - 1) return _go(_step + 1);
    if (!await signedIn(context) || !mounted) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _busy = true;
      _problem = null;
    });
    final old = _old;
    final problem = await state.change(
      'POST',
      old == null ? '/api/homenet/app/submit' : '/api/homenet/app/me/listings/${Uri.encodeComponent(old.id)}',
      content: true,
      photos: _new,
      form: [
        ('title', _title.text),
        ('purpose', _purpose),
        ('category', _category),
        ('price', _digits(_price.text)),
        ('pricePeriod', _period),
        ('neighborhood', _place.text),
        ('address', _address.text),
        ('bedrooms', '$_beds'),
        ('bathrooms', '$_baths'),
        ('kitchens', '$_kitchens'),
        ('areaSqft', _digits(_size.text)),
        ('yearBuilt', _digits(_year.text)),
        ('status', _status),
        ('agentId', _agent),
        ('amenities', _extras.text),
        ('description', _about.text),
        ('permitNo', _permitNo.text),
        ('permitUrl', _permitUrl.text),
        for (final url in _kept) ('keepImage', url),
      ],
    );
    if (!mounted) return;
    setState(() {
      _busy = false;
      _problem = problem;
      _done = problem == null;
    });
  }

  Future<void> _remove(AppState state) async {
    if (!await sure(
      context,
      sticker: 'broken',
      text: state.t('Delete this listing and its photos? This cannot be undone.'),
      yes: state.t('Delete listing'),
    )) {
      return;
    }
    final problem = await state.change(
      'DELETE',
      '/api/homenet/app/me/listings/${Uri.encodeComponent(_old!.id)}',
      content: true,
    );
    if (!mounted) return;
    problem == null ? Navigator.pop(context) : say(context, problem);
  }

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    if (!state.signedIn) {
      return Scaffold(
        body: SafeArea(
          child: Column(
            children: [
              const HnBar(),
              Expanded(
                child: Message(
                  sticker: 'listing',
                  title: state.t('Place your home'),
                  text: state.t(
                    'Sign in to place a listing. You can sell or rent out your own home, or list homes as an agent.',
                  ),
                  action: state.t('Sign in'),
                  onAction: () => signedIn(context),
                ),
              ),
            ],
          ),
        ),
      );
    }
    if (_done) {
      final now = _old == null ? 'waiting' : state.home(_old.id)?.state;
      return Scaffold(
        body: SafeArea(
          child: Message(
            sticker: now == 'waiting' ? 'sent' : 'home',
            title: state.t(_old == null ? 'Sent. We check your home now.' : 'Your changes are saved'),
            text: [
              state.t(switch (now) {
                'online' => 'Everyone can see it now. Questions and viewing requests come to you in the app.',
                'waiting' => 'Under “My listings” you see when it is online, or what you still have to change.',
                _ => 'It is not shown to visitors now. You can put it online again at any time.',
              }),
              if (now == 'waiting' && _permitNo.text.trim().isEmpty)
                state.t('The permit number is still missing. Without it a home cannot go online.'),
            ].join('\n\n'),
            action: state.t('Done'),
            onAction: () => Navigator.pop(context),
          ),
        ),
      );
    }

    final parts = [_kind, _where, _facts, _pictures, _words, _permit];
    final old = _old;
    return PopScope(
      canPop: _step == 0,
      onPopInvokedWithResult: (popped, _) {
        if (!popped) _go(_step - 1);
      },
      child: Scaffold(
        body: SafeArea(
          child: Column(
            children: [
              HnBar(
                title: old == null ? null : state.t('Edit listing'),
                middle: old != null
                    ? null
                    : Semantics(
                        label: state.t('Step {n} of {all}', {'n': _step + 1, 'all': parts.length}),
                        child: Row(
                          spacing: 5,
                          children: [
                            for (var i = 0; i < parts.length; i++)
                              Expanded(
                                child: AnimatedContainer(
                                  duration: const Duration(milliseconds: 260),
                                  height: 7,
                                  decoration: BoxDecoration(
                                    color: i <= _step ? HnColors.of(context).panel : Hn.line,
                                    borderRadius: BorderRadius.circular(9),
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ),
                actions: [
                  if (old != null)
                    RoundButton('trash', label: state.t('Delete listing'), ink: Hn.red, onTap: () => _remove(state)),
                ],
              ),
              Expanded(
                child: SingleChildScrollView(
                  key: ValueKey(_step),
                  padding: const EdgeInsets.fromLTRB(20, 6, 20, 24),
                  child: Center(
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 620),
                      child: Appear(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          spacing: 20,
                          children: [
                            if (old != null && old.state != 'online') StateNote(old),
                            for (final i in _shown) ...[
                              if (i > _shown.first) const SizedBox(height: 10),
                              Row(
                                children: [
                                  Expanded(child: Text(state.t(_titles[i]), style: heading(old == null ? 28 : 22))),
                                  Sticker(_stickers[i], size: old == null ? 52 : 40),
                                ],
                              ),
                              ...parts[i](state),
                            ],
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              ),
              BottomBar(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  spacing: 10,
                  children: [
                    Problem(_problem),
                    FilledButton(
                      onPressed: _busy ? null : () => _next(state),
                      child: Text(
                        state.t(
                          _busy
                              ? 'Sending…'
                              : old != null
                              ? 'Save changes'
                              : _step < parts.length - 1
                              ? 'Next'
                              : 'Send for approval',
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _pick(String sticker, String label, bool on, VoidCallback tap) => Press(
    selected: on,
    onTap: tap,
    child: AnimatedContainer(
      duration: const Duration(milliseconds: 180),
      padding: const EdgeInsets.fromLTRB(8, 16, 8, 14),
      decoration: BoxDecoration(
        color: on ? HnColors.of(context).soft : Hn.fill,
        borderRadius: HnColors.of(context).round,
      ),
      child: Column(
        spacing: 8,
        children: [
          Sticker(sticker, size: 44),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            spacing: 5,
            children: [
              if (on) const HnIcon('check', size: 15, color: Hn.navy),
              Flexible(
                child: Text(
                  label,
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontWeight: FontWeight.w600),
                ),
              ),
            ],
          ),
        ],
      ),
    ),
  );

  Widget _grid(List<Widget> items, int columns) => Column(
    spacing: 10,
    children: [
      for (var i = 0; i < items.length; i += columns)
        Row(
          spacing: 10,
          children: [
            for (var j = i; j < i + columns; j++) Expanded(child: j < items.length ? items[j] : const SizedBox()),
          ],
        ),
    ],
  );

  List<Widget> _kind(AppState state) => [
    _grid([
      _pick('sale', state.t('For sale'), _purpose == 'buy', () => setState(() => _purpose = 'buy')),
      _pick('rent', state.t('For rent'), _purpose == 'rent', () => setState(() => _purpose = 'rent')),
    ], 2),
    Text(state.t('Kind of home'), style: heading(18)),
    _grid([
      for (final k in _kinds.entries)
        _pick(k.value.$1, state.t(k.value.$2), _category == k.key, () => setState(() => _category = k.key)),
    ], 2),
    if (_old != null)
      Labelled(
        state.t('Listing status'),
        Choices<String>(
          value: _status,
          options: {
            'active': state.t('Online'),
            'pending': state.t('Paused'),
            'sold': state.t('Sold'),
            'rented': state.t('Rented'),
          },
          onPick: (v) => setState(() => _status = v),
        ),
      ),
  ];

  List<Widget> _where(AppState state) => [
    Labelled(
      state.t('Neighborhood'),
      TextField(
        controller: _place,
        maxLength: 80,
        textCapitalization: TextCapitalization.words,
        decoration: InputDecoration(hintText: state.t('Palm Jumeirah'), counterText: ''),
      ),
    ),
    Labelled(
      state.t('Street / Address'),
      TextField(
        controller: _address,
        maxLength: 160,
        textCapitalization: TextCapitalization.words,
        decoration: InputDecoration(hintText: state.t('Frond N, Crescent West'), counterText: ''),
      ),
    ),
  ];

  Widget _counter(AppState state, String sticker, String label, int value, int most, ValueChanged<int> change) => Row(
    spacing: 12,
    children: [
      Sticker(sticker, size: 36),
      Expanded(
        child: Text(state.t(label), style: const TextStyle(fontWeight: FontWeight.w500, fontSize: 16)),
      ),
      RoundButton(
        'minus',
        label: '${state.t(label)} −',
        onTap: value > 0 ? () => setState(() => change(value - 1)) : null,
      ),
      SizedBox(
        width: 30,
        child: Text('$value', textAlign: TextAlign.center, style: heading(19)),
      ),
      RoundButton(
        'plus',
        label: '${state.t(label)} +',
        onTap: value < most ? () => setState(() => change(value + 1)) : null,
      ),
    ],
  );

  List<Widget> _facts(AppState state) => [
    if (_category != 'plot') ...[
      _counter(state, 'bed', 'Bedrooms', _beds, 50, (v) => _beds = v),
      _counter(state, 'bath', 'Bathrooms', _baths, 50, (v) => _baths = v),
      _counter(state, 'kitchen', 'Kitchens', _kitchens, 20, (v) => _kitchens = v),
    ],
    Labelled(
      state.t('Area (sq ft)'),
      TextField(
        controller: _size,
        keyboardType: TextInputType.number,
        decoration: const InputDecoration(hintText: '1,850'),
      ),
    ),
    if (_category != 'plot')
      Labelled(
        state.t('Year built'),
        TextField(
          controller: _year,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(hintText: '2021'),
        ),
      ),
  ];

  List<Widget> _pictures(AppState state) {
    Widget photo(Widget image, VoidCallback remove, bool cover) => ClipRRect(
      borderRadius: HnColors.of(context).round,
      child: AspectRatio(
        aspectRatio: 4 / 3,
        child: Stack(
          fit: StackFit.expand,
          children: [
            image,
            if (cover) PositionedDirectional(bottom: 8, start: 8, child: Tag(state.t('Cover'))),
            PositionedDirectional(
              top: 6,
              end: 6,
              child: RoundButton(
                'close',
                label: state.t('Remove photo'),
                color: Colors.white,
                onTap: () => setState(remove),
              ),
            ),
          ],
        ),
      ),
    );
    return [
      Text(
        state.t('Photos (up to 8, the first one is the cover)'),
        style: const TextStyle(color: Hn.muted, height: 1.4),
      ),
      if (_photos > 0)
        _grid([
          for (final (i, url) in _kept.indexed) photo(Photo(url), () => _kept.remove(url), i == 0),
          for (final (i, file) in _new.indexed)
            photo(
              Image.memory(
                file.bytes is Uint8List ? file.bytes as Uint8List : Uint8List.fromList(file.bytes),
                fit: BoxFit.cover,
              ),
              () => _new.remove(file),
              _kept.isEmpty && i == 0,
            ),
        ], 2),
      if (_photos < _photosMost)
        Tile(
          color: Hn.sky,
          onTap: () async {
            final picked = await pickPhotos(_photosMost - _photos);
            if (!mounted) return;
            if (picked == null) {
              return say(context, state.t('HomeNet cannot open your photos. Allow it in the settings of your phone.'));
            }
            setState(() => _new.addAll(picked));
          },
          child: Column(
            spacing: 8,
            children: [
              const Sticker('camera', size: 48),
              Text(state.t('Choose photos'), style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 16)),
            ],
          ),
        ),
    ];
  }

  List<Widget> _words(AppState state) => [
    Labelled(
      state.t('Listing title'),
      TextField(
        controller: _title,
        maxLength: 120,
        textCapitalization: TextCapitalization.sentences,
        decoration: InputDecoration(
          hintText: state.t('e.g. Palm Jumeirah Signature Waterfront Villa'),
          counterText: '',
        ),
      ),
    ),
    Labelled(
      state.t(_purpose == 'rent' ? 'Rent (AED)' : 'Price (AED)'),
      TextField(
        controller: _price,
        keyboardType: TextInputType.number,
        style: heading(22),
        decoration: InputDecoration(hintText: _purpose == 'rent' ? '120,000' : '2,500,000'),
      ),
    ),
    if (_purpose == 'rent')
      Labelled(
        state.t('Rent is per'),
        Choices<String>(
          value: _period,
          options: {'year': state.t('Year'), 'month': state.t('Month')},
          onPick: (v) => setState(() => _period = v),
        ),
      ),
    Labelled(
      state.t('Description'),
      TextField(
        controller: _about,
        minLines: 4,
        maxLines: 10,
        maxLength: 4000,
        textCapitalization: TextCapitalization.sentences,
        decoration: InputDecoration(
          hintText: state.t('Describe architecture, finishes, views, and neighborhood…'),
          counterText: '',
        ),
      ),
    ),
    Labelled(
      state.t('Amenities (comma-separated)'),
      TextField(
        controller: _extras,
        maxLength: 600,
        decoration: InputDecoration(
          hintText: state.t('Private Pool, Sea View, Smart Home, Concierge'),
          counterText: '',
        ),
      ),
    ),
  ];

  Widget _hint(String text) => Text(text, style: const TextStyle(color: Hn.muted, height: 1.5));

  List<Widget> _permit(AppState state) {
    // The examples are not real people, and an agent is the advisor of their own homes.
    final advisors = [
      for (final a in state.data?.agents ?? const <Agent>[])
        if (!a.example) a,
    ];
    final agent = state.member?.agentId != null;
    return [
      PermitFields(number: _permitNo, link: _permitUrl),
      _hint(
        state.t(
          'Dubai asks for a permit number on every property advert. Your home goes online when the number is there and HomeNet approved it.',
        ),
      ),
      if (!agent)
        _hint(
          advisors.isEmpty
              ? state.t('No number yet? Leave it empty: a licensed broker can request it.')
              : state.t('No number yet? Leave it empty and choose an advisor below: a licensed broker can request it.'),
        ),
      if (!agent && advisors.isNotEmpty)
        Labelled(
          state.t('Who answers buyers?'),
          Column(
            children: [
              for (final (id, name, photo) in [
                ('', state.t('I sell it myself'), state.member!.avatarUrl),
                for (final a in advisors) (a.id, a.name, a.avatarUrl),
              ])
                Press(
                  selected: _agent == id,
                  onTap: () => setState(() => _agent = id),
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 180),
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: _agent == id ? HnColors.of(context).soft : HnColors.of(context).soft.withValues(alpha: 0),
                      borderRadius: HnColors.of(context).round,
                    ),
                    child: Row(
                      spacing: 12,
                      children: [
                        Avatar(photo, size: 42),
                        Expanded(
                          child: Text(name, style: const TextStyle(fontWeight: FontWeight.w500)),
                        ),
                        if (_agent == id) const HnIcon('check', size: 18, color: Hn.navy),
                      ],
                    ),
                  ),
                ),
            ],
          ),
        ),
      if (_old != null && _old.state != 'waiting' && _old.state != 'refused')
        _hint(
          state.t(
            'After a change HomeNet checks this home again before it is back online. A new price or status needs no check.',
          ),
        ),
    ];
  }
}
