/// HomeNet Real Estate API configuration for the OnProperty Flutter app.
/// Connects to the Arabic Diraco HomeNet backend (defaults to local dev server).
class HomeNetApiConfig {
  static const String baseUrl = String.fromEnvironment(
    'HOMENET_API_URL',
    defaultValue: 'http://localhost:3000/api/homenet',
  );

  static String get properties => '$baseUrl/properties';
  static String property(String id) => '$baseUrl/properties/$id';
  static String get agents => '$baseUrl/agents';
  static String get leads => '$baseUrl/leads';
  static String get favorites => '$baseUrl/favorites';
  static String get stats => '$baseUrl/stats';
}
