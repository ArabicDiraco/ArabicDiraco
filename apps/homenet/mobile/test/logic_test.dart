import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:homenet/models.dart';
import 'package:homenet/screens/mortgage.dart';
import 'package:homenet/search.dart';
import 'package:homenet/sky.dart';
import 'package:homenet/state.dart';
import 'package:homenet/texts.dart';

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
    final link = Search.fromQuery(Uri.parse('/?purpose=rent&beds=2&minPrice=7').queryParameters);
    expect((link.tab, link.beds, link.min), ('rent', 2, 0));
  });

  test('Arabic numbers have their own word forms', () {
    final state = AppState()..lang = 'ar';
    expect([1, 2, 3, 11].map((n) => state.count('property', n)), ['عقار واحد', 'عقاران', '3 عقارات', '11 عقارًا']);
  });
}
