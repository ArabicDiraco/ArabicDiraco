import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:homenet/models.dart';
import 'package:homenet/permit.dart';
import 'package:homenet/screens/mortgage.dart';
import 'package:homenet/screens/news.dart';
import 'package:homenet/screens/property.dart';
import 'package:homenet/search.dart';
import 'package:homenet/sky.dart';
import 'package:homenet/state.dart';
import 'package:homenet/texts.dart';
import 'package:homenet/widgets.dart';

HomeNetData content(String lang) =>
    HomeNetData.fromJson(jsonDecode(File('test/content/$lang.json').readAsStringSync()) as Json);

void main() {
  test('every text in the app has an Arabic one', () {
    final missing = <String>{};
    for (final file in Directory('lib').listSync(recursive: true).whereType<File>()) {
      for (final m in RegExp(r"\bt\(\s*'((?:[^'\\]|\\.)+)'").allMatches(file.readAsStringSync())) {
        if (!arabicTexts.containsKey(m[1])) missing.add(m[1]!);
      }
    }
    expect(missing, isEmpty);
    expect(listingStates.values.where((t) => !arabicTexts.containsKey(t)), isEmpty);
  });

  test('the QR code of a permit arrives as a square with its three corners', () {
    final code = content('en').properties.firstWhere((p) => p.permitQr != null).permitQr!;
    for (final (left, top) in [(0, 0), (code.size - 7, 0), (0, code.size - 7)]) {
      for (var i = 0; i < 7; i++) {
        expect([code.dark(left + i, top), code.dark(left, top + i), code.dark(left + 3, top + 3)], [true, true, true]);
      }
      expect(code.dark(left + 1, top + 1), isFalse);
    }
    for (final wrong in [
      null,
      'x',
      <String, Object>{'size': 37, 'bits': 'AAAA'},
      <String, Object>{'size': 3, 'bits': '*'},
    ]) {
      expect(QrCode.read(wrong), isNull);
    }
  });

  test('words of a person keep their own reading direction, line by line', () {
    final text = written('Sea view.\n\nPool.');
    expect(text.split('\n'), ['\u2068Sea view.\u2069', '', '\u2068Pool.\u2069']);
    expect(written(''), '');
  });

  test('the sky follows sunrise and sunset in Dubai', () {
    String at(int month, int hour, [int minute = 0]) => dubaiSky(DateTime.utc(2026, month, 21, hour - 4, minute));
    expect(at(12, 5), 'night');
    expect(at(12, 7), 'morning');
    expect(at(12, 12), 'day');
    expect(at(12, 17, 15), 'evening');
    expect(at(12, 21), 'night');
    // In June the sun is up two hours longer.
    expect(at(6, 5, 30), 'morning');
    expect(at(6, 17, 15), 'day');
    expect(at(6, 19), 'evening');
  });

  test('a mortgage of 3.5 million', () {
    const loan = Loan(price: 3500000, down: 20, rate: 4.25, years: 25);
    expect(loan.amount, 2800000);
    expect(loan.monthly, closeTo(15168.67, 0.5));
    expect(loan.fees, 144200);
    expect(const Loan(price: 1200000, down: 0, rate: 0, years: 10).monthly, 10000);
  });

  test('search finds the same homes as the site', () {
    final en = content('en').properties, ar = content('ar').properties;
    expect(en.where(const Search().matches).length, en.length);
    expect(en.where(const Search(tab: 'rent').matches).every((p) => p.isRent), isTrue);
    expect(en.where(const Search(beds: 4, max: 15000000).matches).every((p) => p.bedrooms >= 4), isTrue);
    expect(ar.where(const Search(query: 'نخله').matches), isNotEmpty);
    expect(ar.where(const Search(query: 'palm').matches), isNotEmpty);
    expect(en.where(const Search(query: 'zzz').matches), isEmpty);
    void reads(String words, Search as) {
      final s = Search(query: words).understood;
      expect((s.tab, s.query, s.beds, s.min, s.max), (as.tab, as.query, as.beds, as.min, as.max), reason: words);
    }

    reads('3BR sea view under 5M', const Search(query: 'sea view', beds: 3, max: 5000000));
    reads(
      'Villa in Palm Jumeirah over 2,500,000 AED',
      const Search(tab: 'villa', query: 'palm jumeirah', min: 2500000),
    );
    reads(
      '2 bedroom apartment for rent up to 200k',
      const Search(tab: 'rent', query: 'apartment', beds: 2, max: 200000),
    );
    reads('فيلا ٤ غرف أقل من 15 مليون', const Search(tab: 'villa', beds: 4, max: 15000000));
    reads('palm', const Search(query: 'palm'));
    reads('office 3', const Search(tab: 'office', query: '3'));
    expect(const Search(query: '3 beds under 4m').toJson('x'), containsPair('maxPrice', 5000000));
    final link = Search.fromQuery(Uri.parse('/?purpose=rent&beds=2&min=500000&max=7').queryParameters);
    expect((link.tab, link.beds, link.min, link.max), ('rent', 2, 500000, 0));
  });

  test('Arabic numbers have their own word forms', () {
    final state = AppState()..lang = 'ar';
    expect([1, 2, 3, 11].map((n) => state.count('property', n)), ['عقار واحد', 'عقاران', '3 عقارات', '11 عقارًا']);
  });

  test('amenities get their sticker in both languages', () {
    for (final (en, ar, sticker) in [
      ('Private Pool', 'مسبح خاص', 'pool'),
      ('Sea View', 'إطلالة بحرية', 'balcony'),
      ('Pet Friendly', 'يسمح بالحيوانات الأليفة', 'pets'),
      ('LEED Gold', 'شهادة LEED الذهبية', null),
    ]) {
      expect([amenitySticker(en), amenitySticker(ar)], [sticker, sticker]);
      if (sticker != null) expect(File('assets/stickers/$sticker.svg').existsSync(), isTrue);
    }
  });

  test('a line of an article that starts with # is a heading, as on the site', () {
    expect(articleParts('Hello\n\n# One\nFirst line\nsecond #1\n\n# Two\n#three'), [
      (heading: false, text: 'Hello'),
      (heading: true, text: 'One'),
      (heading: false, text: 'First line\nsecond #1'),
      (heading: true, text: 'Two'),
      (heading: false, text: '#three'),
    ]);
    expect(articleParts(''), isEmpty);
  });

  test('every sticker in the code exists', () {
    final names = <String>{};
    for (final file in Directory('lib').listSync(recursive: true).whereType<File>()) {
      for (final m in RegExp(r"\b(?:Sticker\(|sticker: )'(\w+)'").allMatches(file.readAsStringSync())) {
        names.add(m[1]!);
      }
    }
    expect(names.where((n) => !File('assets/stickers/$n.svg').existsSync()), isEmpty);
  });
}
