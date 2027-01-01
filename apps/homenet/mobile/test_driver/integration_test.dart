import 'dart:io';

import 'package:integration_test/integration_test_driver_extended.dart';

/// Keeps the pictures of `integration_test/store_test.dart` in `build/store`.
Future<void> main() => integrationDriver(
  onScreenshot: (name, bytes, [args]) async {
    final file = File('build/store/$name.png');
    await file.create(recursive: true);
    await file.writeAsBytes(bytes);
    return true;
  },
);
