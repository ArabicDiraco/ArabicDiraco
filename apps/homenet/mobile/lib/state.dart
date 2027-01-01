import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import 'package:intl/intl.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'models.dart';
import 'search.dart';
import 'texts.dart';

/// Address of the HomeNet site. Another one: `flutter run --dart-define=HOMENET_URL=http://10.0.2.2:3005`.
const site = String.fromEnvironment('HOMENET_URL', defaultValue: 'https://homenet.ae');

/// The number after the + in pubspec.yaml. The site is told, so Admin can ask older versions to update.
const appBuild = 9;

/// Why HomeNet does not let the app in: closed in Admin, or this version is too old.
typedef Gate = ({bool update, String text, String url});

/// What the site answered: the content, or a text for the visitor about what went wrong.
typedef Answered = ({Json data, String? error, int status});

typedef Upload = ({String name, List<int> bytes});

/// Language, content, saved homes and the signed-in member. Content of the last visit is kept for when there is no connection.
class AppState extends ChangeNotifier {
  AppState({http.Client? client}) : _http = client ?? http.Client();

  final http.Client _http;
  late SharedPreferences _store;

  /// The sign-in is kept in the locked storage of the phone. In a browser the browser keeps it.
  static const _safe = FlutterSecureStorage();
  static const _session = 'diraco_authentic_session', _pending = 'homenet_authentic_pending';
  final _cookies = <String, String>{};

  String lang = 'en';
  HomeNetData? data;
  bool loading = true;

  /// The last request failed; `data` may still hold an earlier copy.
  bool failed = false;

  /// HomeNet is closed in this country.
  bool closed = false;

  /// Set while the app may not come in.
  Gate? gate;

  /// If a part of the app is on in Admin.
  bool has(String part) => data?.app.has(part) ?? true;
  Set<String> saved = {};

  /// The signed-in member, once their data is here.
  Member? member;
  bool get signedIn => member != null;

  /// The tab at the bottom: home, saved, chats or account.
  int tab = 0;

  /// Counts taps on the tab that is open already; the page goes back to its top.
  final again = ValueNotifier(0);

  void openTab(int i) {
    if (i == tab) {
      again.value++;
      return;
    }
    tab = i;
    notifyListeners();
  }

  Look? get look => member?.look ?? data?.look;

  /// Homes without those of people this member blocked.
  List<Property> get homes {
    final gone = {for (final b in member?.blocked ?? const <Person>[]) b.id};
    return [
      for (final p in data?.properties ?? const <Property>[])
        if (!gone.contains(p.ownerId)) p,
    ];
  }

  /// A home that is online, or one of the member's own that is not.
  Property? home(String id) =>
      data?.property(id) ??
      [...?member?.listings, ...?member?.advised].where((p) => p.id == id || p.slug == id).firstOrNull;

  bool get arabic => lang == 'ar';

  Future<void> start(String deviceLanguage) async {
    _store = await SharedPreferences.getInstance();
    lang = _store.getString('lang') ?? (deviceLanguage == 'ar' ? 'ar' : 'en');
    saved = (_store.getStringList('saved') ?? []).toSet();
    try {
      final session = kIsWeb ? null : await _safe.read(key: _session);
      if (session != null) _cookies[_session] = session;
    } catch (_) {
      // Storage of an earlier phone cannot be opened: sign in again.
    }
    // The welcome pages wait a moment for what Admin wrote on them.
    welcomed = _store.getBool('welcomed') ?? false ? true : null;
    final wait = welcomed == null ? Timer(const Duration(milliseconds: 2500), _startWelcome) : null;
    notifyListeners();
    await refresh();
    wait?.cancel();
    _startWelcome();
  }

  /// If the pages on what the app does have been seen; not known before the phone is read.
  bool? welcomed;

  void _startWelcome() {
    if (welcomed != null) return;
    final pages = data?.app.welcome;
    welcomed = !has('welcome') || (pages != null && !pages.any((p) => data!.app.explains(p.id)));
    notifyListeners();
  }

  void welcome() {
    welcomed = true;
    _store.setBool('welcomed', true);
    notifyListeners();
  }

  Future<void> setLang(String value) async {
    if (value == lang) return;
    lang = value;
    data = null;
    unawaited(_store.setString('lang', value));
    await refresh();
  }

  Future<void> refresh() async {
    await Future.wait([_refreshContent(), if (kIsWeb || _cookies.containsKey(_session)) refreshMember()]);
  }

  Future<void> _refreshContent() async {
    final asked = lang;
    loading = true;
    data ??= _read(_store.getString('content_$asked'));
    notifyListeners();
    String? body;
    try {
      final res = await _http
          .get(Uri.parse('$site/api/homenet/app?lang=$asked'), headers: _version)
          .timeout(const Duration(seconds: 15));
      if (res.statusCode == 200) body = utf8.decode(res.bodyBytes);
      closed = res.statusCode == 451;
      if (asked == lang) gate = _gateOf(res.statusCode, res.bodyBytes);
      _asked = DateTime.now();
    } catch (_) {
      // No connection: the earlier copy stays.
    }
    // The language was changed while waiting.
    if (asked != lang) return;
    final fresh = _read(body);
    if (fresh != null) {
      data = fresh;
      unawaited(_store.setString('content_$asked', body!));
    }
    failed = fresh == null;
    loading = false;
    notifyListeners();
  }

  static const _version = {'x-homenet-app': '$appBuild'};

  /// When the content was last asked for.
  DateTime? _asked;

  /// Changes from Admin also come in while the app stays open.
  void refreshOld() {
    if (!loading && (_asked == null || DateTime.now().difference(_asked!) > const Duration(minutes: 5))) {
      unawaited(_refreshContent());
    }
  }

  static Gate? _gateOf(int status, List<int> body) {
    if (status != 503 && status != 426) return null;
    try {
      final j = jsonDecode(utf8.decode(body)) as Json;
      final code = j['code'];
      if (code != 'APP_CLOSED' && code != 'APP_UPDATE') return null;
      return (update: code == 'APP_UPDATE', text: '${j['error'] ?? ''}', url: '${j['url'] ?? ''}');
    } catch (_) {
      // Something between the app and the site answered.
      return null;
    }
  }

  HomeNetData? _read(String? body) {
    if (body == null) return null;
    try {
      return HomeNetData.fromJson(jsonDecode(body) as Json);
    } catch (_) {
      return null;
    }
  }

  void toggleSaved(String id) {
    _keepSaved(saved.contains(id) ? saved.difference({id}) : {...saved, id});
    if (signedIn) unawaited(call('POST', '/api/homenet/favorites', json: {'propertyId': id}));
  }

  void _keepSaved(Set<String> ids) {
    saved = ids;
    unawaited(_store.setStringList('saved', saved.toList()));
    notifyListeners();
  }

  // ---------- Asking the site ----------

  /// One request to the site, as the signed-in member when there is one.
  Future<Answered> call(
    String method,
    String path, {
    Object? json,
    List<(String, String)>? form,
    List<Upload>? photos,
    String photoField = 'photos',
  }) async {
    final uri = Uri.parse('$site$path');
    http.BaseRequest request;
    if (form != null) {
      final multi = http.MultipartRequest(method, uri);
      multi.files.addAll([
        for (final (name, value) in form) http.MultipartFile.fromString(name, value),
        for (final p in photos ?? const <Upload>[]) http.MultipartFile.fromBytes(photoField, p.bytes, filename: p.name),
      ]);
      request = multi;
    } else {
      final plain = http.Request(method, uri);
      if (json != null || method == 'POST') {
        plain.headers['content-type'] = 'application/json';
        plain.body = jsonEncode(json);
      }
      request = plain;
    }
    request.headers.addAll({
      ..._version,
      'accept': 'application/json',
      'accept-language': lang,
      if (!kIsWeb) 'origin': site,
      if (!kIsWeb && _cookies.isNotEmpty)
        'cookie': [for (final c in _cookies.entries) '${c.key}=${c.value}'].join('; '),
    });
    try {
      final res = await http.Response.fromStream(
        await _http.send(request).timeout(Duration(seconds: photos?.isNotEmpty == true ? 120 : 20)),
      );
      await _keepCookies(res.headers['set-cookie'] ?? '');
      if (_gateOf(res.statusCode, res.bodyBytes) case final shut?) {
        gate = shut;
        notifyListeners();
      }
      Object? data;
      try {
        data = jsonDecode(utf8.decode(res.bodyBytes));
      } catch (_) {
        // Not an answer of the app's own addresses.
      }
      final answer = data is Json ? data : <String, dynamic>{};
      if (res.statusCode < 300) return (data: answer, error: null, status: res.statusCode);
      if (res.statusCode == 401 && signedIn) _forget();
      return (
        data: answer,
        error: switch (answer['code']) {
          'GEO_BLOCKED' => t('HomeNet is not open in your country yet'),
          'GEO_REGISTRATION_RESTRICTED' => t('You can only place a home while you are in the UAE.'),
          _ => answer['error'] is String ? answer['error'] as String : t('Something went wrong. Please try again.'),
        },
        status: res.statusCode,
      );
    } catch (_) {
      return (data: <String, dynamic>{}, error: t('No connection. Check your internet and try again.'), status: 0);
    }
  }

  Future<void> _keepCookies(String header) async {
    for (final name in [_session, _pending]) {
      final value = RegExp('(?:^|[,;] ?)$name=([^;,]*)').firstMatch(header)?[1];
      if (value == null) continue;
      value.isEmpty ? _cookies.remove(name) : _cookies[name] = value;
      if (name == _session && !kIsWeb) {
        value.isEmpty ? await _safe.delete(key: _session) : await _safe.write(key: _session, value: value);
      }
    }
  }

  // ---------- The member ----------

  Future<void> refreshMember() async {
    final res = await call('GET', '/api/homenet/app/me');
    if (res.status == 401) return _forget();
    if (res.error != null) return;
    final first = !signedIn;
    member = Member.fromJson(res.data);
    if (first) {
      // Homes that were saved before signing in go to the account.
      final extra = data == null ? <String>{} : saved.difference(member!.favorites);
      for (final id in extra.where((id) => data!.property(id) != null)) {
        await call('POST', '/api/homenet/favorites', json: {'propertyId': id});
      }
      _keepSaved({...member!.favorites, ...extra});
    } else {
      _keepSaved(member!.favorites);
    }
  }

  /// A change by the member, after which their data is read again. The answer is what went wrong, or null.
  Future<String?> change(
    String method,
    String path, {
    Object? json,
    List<(String, String)>? form,
    List<Upload>? photos,
    String photoField = 'photos',
    bool content = false,
  }) async {
    final res = await call(method, path, json: json, form: form, photos: photos, photoField: photoField);
    if (res.error == null) await (content ? refresh() : refreshMember());
    return res.error;
  }

  /// Removes the account with everything in it. The answer is what went wrong, or null.
  Future<String?> deleteAccount() async {
    final res = await call('DELETE', '/api/homenet/app/me');
    if (res.error != null) return res.error;
    _forget();
    _keepSaved({});
    await refresh();
    return null;
  }

  Future<void> signOut() async {
    await call('POST', '/authentic/logout');
    _forget();
    _keepSaved({});
  }

  void _forget() {
    if (_cookies.remove(_session) != null) unawaited(_safe.delete(key: _session).catchError((_) {}));
    if (member == null) return;
    member = null;
    notifyListeners();
  }

  /// Sends a viewing or mortgage request to the HomeNet desk. True when it arrived.
  Future<bool> send(Map<String, Object?> request) async {
    try {
      final res = await _http
          .post(
            Uri.parse('$site/api/homenet/leads'),
            headers: {'content-type': 'application/json'},
            body: jsonEncode(request),
          )
          .timeout(const Duration(seconds: 15));
      return res.statusCode == 201;
    } catch (_) {
      return false;
    }
  }

  /// A text by its English wording, as on the site; changes made in Admin count here too.
  String t(String text, [Map<String, Object> vars = const {}]) {
    final own = data?.texts[text] ?? (arabic ? (arabicTexts[text] ?? text) : text);
    return own.replaceAllMapped(RegExp(r'\{(\w+)\}'), (m) => vars[m[1]]?.toString() ?? m[0]!);
  }

  /// "3 bed" / "3 غرف نوم". Arabic has up to six forms.
  String count(String noun, int n) {
    final forms = countTexts[noun]![lang]!;
    final form = arabic ? _arabicForm(n) : (n == 1 ? 'one' : 'other');
    final key = forms.containsKey(form) ? form : 'other';
    return (data?.texts['#$noun.$key'] ?? forms[key]!).replaceAll('{n}', '$n');
  }

  static String _arabicForm(int n) => switch (n) {
    0 => 'zero',
    1 => 'one',
    2 => 'two',
    _ when n % 100 >= 3 && n % 100 <= 10 => 'few',
    _ when n % 100 >= 11 => 'many',
    _ => 'other',
  };

  String number(num n, [int digits = 0]) =>
      NumberFormat.decimalPatternDigits(locale: 'en', decimalDigits: digits).format(n);

  String aed(num amount) => arabic ? '${number(amount)} درهم' : 'AED ${number(amount)}';

  String price(Property p) => switch (p.pricePeriod) {
    'month' => arabic ? '${aed(p.price)} / شهريًا' : '${aed(p.price)} / mo',
    'year' => arabic ? '${aed(p.price)} / سنويًا' : '${aed(p.price)} / yr',
    _ => aed(p.price),
  };

  /// "14:05" today, else the day.
  String moment(String iso) {
    final date = DateTime.tryParse(iso)?.toLocal();
    if (date == null) return '';
    final now = DateTime.now();
    final today = date.year == now.year && date.month == now.month && date.day == now.day;
    return today
        ? DateFormat('HH:mm', 'en').format(date)
        : (DateFormat('d MMM', lang)..useNativeDigits = false).format(date);
  }

  /// A short name for a search, to keep it by.
  /// What was read from the words of a search; empty when they are only words.
  String understood(Search s) {
    final read = s.understood;
    return read.beds == s.beds && read.min == s.min && read.max == s.max && read.tab == s.tab ? '' : searchName(read);
  }

  String searchName(Search s) => [
    t(Search.tabs[s.tab]!),
    if (s.query.trim().isNotEmpty) s.query.trim(),
    if (s.beds > 0) t('{n}+ beds', {'n': s.beds}),
    if (s.min > 0) t('AED {n}+', {'n': number(s.min)}),
    if (s.max > 0) t('Up to AED {n}', {'n': number(s.max)}),
  ].join(' · ');

  String place(Property p) => [p.neighborhood, p.city].where((x) => x.isNotEmpty).join(arabic ? '، ' : ', ');

  String day(String iso) {
    final date = DateTime.tryParse(iso);
    if (date == null) return iso;
    // Dubai is UTC+4 all year.
    final local = iso.length == 10 ? date : date.toUtc().add(const Duration(hours: 4));
    return (DateFormat('d MMMM y', lang)..useNativeDigits = false).format(local);
  }

  /// Address of a page of the site in the chosen language.
  String page(String path) => '$site/$lang$path';
}

/// Gives widgets the state and rebuilds them when it changes: `App.of(context)`.
class App extends InheritedNotifier<AppState> {
  const App({super.key, required AppState state, required super.child}) : super(notifier: state);

  static AppState of(BuildContext context) => context.dependOnInheritedWidgetOfExactType<App>()!.notifier!;

  /// Without being rebuilt; for timers and taps.
  static AppState read(BuildContext context) => context.getInheritedWidgetOfExactType<App>()!.notifier!;
}

/// Lower case and one spelling of Arabic letters, so "احياء" finds "أحياء". The same as on the site.
String normalizeSearch(String text) => text
    .toLowerCase()
    .replaceAll(RegExp('[\u064B-\u0652\u0640]'), '')
    .replaceAll(RegExp('[أإآ]'), 'ا')
    .replaceAll('ة', 'ه')
    .replaceAll('ى', 'ي')
    .trim();
