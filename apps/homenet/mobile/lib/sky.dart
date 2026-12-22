import 'dart:math';

/// Which drawing of Dubai belongs to this moment: morning, day, evening or night, by the real sunrise and sunset there.
String dubaiSky(DateTime now) {
  // Dubai is UTC+4 all year.
  final local = now.toUtc().add(const Duration(hours: 4));
  final day = DateTime.utc(local.year, local.month, local.day).difference(DateTime.utc(local.year)).inDays + 1;
  final hour = local.hour + local.minute / 60;
  const rad = pi / 180;
  final tilt = -23.44 * cos(2 * pi * (day + 10) / 365) * rad;
  final half = acos(-tan(25.2 * rad) * tan(tilt)) / rad / 15;
  // The sun is highest at about 12:19 on the clock in Dubai.
  final rise = 12.32 - half, set = 12.32 + half;
  if (hour < rise - 0.7 || hour > set + 0.7) return 'night';
  if (hour < rise + 1) return 'morning';
  if (hour > set - 1) return 'evening';
  return 'day';
}
