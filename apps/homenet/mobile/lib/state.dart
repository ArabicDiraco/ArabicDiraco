import 'dart:async';
import 'dart:convert';

import 'package:flutter/widgets.dart';
import 'package:http/http.dart' as http;
import 'package:intl/intl.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'models.dart';
import 'texts.dart';

/// Address of the HomeNet site. Another one: `flutter run --dart-define=HOMENET_URL=http://10.0.2.2:3005`.
const site = String.fromEnvironment('HOMENET_URL', defaultValue: 'https://homenet.ae');

/// Language, content and saved homes. Content of the last visit is kept for when there is no connection.
class AppState extends ChangeNotifier {
  AppState({http.Client? client}) : _http = client ?? http.Client();

  final http.Client _http;
  late SharedPreferences _store;

  String lang = 'en';
  HomeNetData? data;
  bool loading = true;

  /// The last request failed; `data` may still hold an earlier copy.
  bool failed = false;
  Set<String> saved = {};

  bool get arabic => lang == 'ar';

  Future<void> start(String deviceLanguage) async {
    _store = await SharedPreferences.getInstance();
    lang = _store.getString('lang') ?? (deviceLanguage == 'ar' ? 'ar' : 'en');
    saved = (_store.getStringList('saved') ?? []).toSet();
    await refresh();
  }

  Future<void> setLang(String value) async {
    if (value == lang) return;
    lang = value;
    data = null;
    unawaited(_store.setString('lang', value));
    await refresh();
  }

  Future<void> refresh() async {
    final asked = lang;
    loading = true;
    data ??= _read(_store.getString('content_$asked'));
    notifyListeners();
    String? body;
    try {
      final res = await _http.get(Uri.parse('$site/api/homenet/app?lang=$asked')).timeout(const Duration(seconds: 15));
      if (res.statusCode == 200) body = utf8.decode(res.bodyBytes);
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

  HomeNetData? _read(String? body) {
    if (body == null) return null;
    try {
      return HomeNetData.fromJson(jsonDecode(body) as Json);
    } catch (_) {
      return null;
    }
  }

  void toggleSaved(String id) {
    saved = saved.contains(id) ? saved.difference({id}) : {...saved, id};
    unawaited(_store.setStringList('saved', saved.toList()));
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
}

/// Lower case and one spelling of Arabic letters, so "احياء" finds "أحياء". The same as on the site.
String normalizeSearch(String text) => text
    .toLowerCase()
    .replaceAll(RegExp('[\u064B-\u0652\u0640]'), '')
    .replaceAll(RegExp('[أإآ]'), 'ا')
    .replaceAll('ة', 'ه')
    .replaceAll('ى', 'ي')
    .trim();
