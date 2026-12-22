/// What the app gets from `/api/homenet/app`: everything in the chosen language.
library;

typedef Json = Map<String, dynamic>;

String _s(Object? v) => v is String ? v : '';
num _n(Object? v) => v is num ? v : 0;
List<T> _list<T>(Object? v, T Function(Json) read) => v is List
    ? [
        for (final item in v)
          if (item is Json) read(item),
      ]
    : [];
List<String> _strings(Object? v) => v is List ? v.whereType<String>().toList() : [];

class Property {
  Property.fromJson(Json j)
    : id = _s(j['id']),
      slug = _s(j['slug']),
      title = _s(j['title']),
      purpose = _s(j['purpose']),
      category = _s(j['category']),
      price = _n(j['price']),
      pricePeriod = _s(j['pricePeriod']),
      city = _s(j['city']),
      neighborhood = _s(j['neighborhood']),
      address = _s(j['address']),
      bedrooms = _n(j['bedrooms']).toInt(),
      bathrooms = _n(j['bathrooms']).toInt(),
      areaSqft = _n(j['areaSqft']).toInt(),
      yearBuilt = j['yearBuilt'] is num ? (j['yearBuilt'] as num).toInt() : null,
      featured = j['featured'] == true,
      example = j['example'] == true,
      description = _s(j['description']),
      amenities = _strings(j['amenities']),
      images = _strings(j['images']),
      agentId = j['agentId'] as String?,
      ownerId = j['ownerId'] as String?,
      area = j['area'] as String?,
      searchText = _s(j['searchText']);

  final String id, slug, title, purpose, category, pricePeriod, city, neighborhood, address, description, searchText;
  final num price;
  final int bedrooms, bathrooms, areaSqft;
  final int? yearBuilt;
  final bool featured, example;
  final List<String> amenities, images;
  final String? agentId, ownerId;

  /// Name of the area in the market figures, for apartments in an area that has them.
  final String? area;

  bool get isRent => purpose == 'rent';
}

class Agent {
  Agent.fromJson(Json j)
    : id = _s(j['id']),
      name = _s(j['name']),
      agency = _s(j['agency']),
      role = _s(j['role']),
      phone = _s(j['phone']),
      email = _s(j['email']),
      avatarUrl = _s(j['avatarUrl']),
      city = _s(j['city']),
      bio = _s(j['bio']),
      licenceNo = _s(j['licenceNo']),
      profileId = j['profileId'] as String?,
      listings = _n(j['listingsCount']).toInt(),
      example = j['example'] == true;

  final String id, name, agency, role, phone, email, avatarUrl, city, bio, licenceNo;
  final String? profileId;
  final int listings;
  final bool example;
}

class Article {
  Article.fromJson(Json j)
    : id = _s(j['id']),
      title = _s(j['title']),
      category = _s(j['category']),
      summary = _s(j['summary']),
      body = _s(j['body']),
      imageUrl = _s(j['imageUrl']),
      author = _s(j['author']),
      publishedAt = _s(j['publishedAt']),
      example = j['example'] == true;

  final String id, title, category, summary, body, imageUrl, author, publishedAt;
  final bool example;
}

/// Figures per square foot in AED, yields in percent a year.
class Figures {
  Figures.fromJson(Json j)
    : name = _s(j['name']),
      beds = _n(j['beds']).toInt(),
      price = _n(j['price']),
      rent = _n(j['rent']),
      gross = _n(j['gross']),
      net = _n(j['net']),
      charge = _n(j['charge']),
      sales = _n(j['sales']).toInt(),
      contracts = _n(j['contracts']).toInt();

  final String name;
  final int beds, sales, contracts;
  final num price, rent, gross, net, charge;
}

typedef Quarter = ({String quarter, double value});

class Market {
  Market.fromJson(Json j)
    : areas = _list(j['areas'], Figures.fromJson),
      beds = _list(j['beds'], Figures.fromJson),
      city = Figures.fromJson(j['city'] as Json? ?? {}),
      from = _s((j['period'] as Json?)?['from']),
      to = _s((j['period'] as Json?)?['to']),
      index = _list(j['index'], (p) => (quarter: _s(p['quarter']), value: _n(p['value']).toDouble())),
      sources = {for (final e in (j['sources'] as Json? ?? {}).entries) e.key: _s(e.value)};

  final List<Figures> areas, beds;
  final Figures city;
  final String from, to;
  final List<Quarter> index;
  final Map<String, String> sources;
}

class HomeCard {
  HomeCard.fromJson(Json j)
    : id = _s(j['id']),
      title = _s(j['title']),
      text = _s(j['text']),
      href = _s(j['href']),
      sticker = _s(j['sticker']),
      image = _s(j['image']);

  final String id, title, text, href, sticker, image;
}

class HomeNetData {
  HomeNetData.fromJson(Json j) : this._(j, j['look'] as Json? ?? {});

  HomeNetData._(Json j, Json look)
    : properties = _list(j['properties'], Property.fromJson),
      agents = _list(j['agents'], Agent.fromJson),
      news = _list(j['news'], Article.fromJson),
      market = Market.fromJson(j['market'] as Json? ?? {}),
      panel = _s(look['panel']),
      action = _s(look['action']),
      title = _s(look['title']),
      banner = _s(look['banner']),
      shortcuts = look['shortcuts'] != false,
      cards = _list(look['cards'], HomeCard.fromJson),
      texts = {
        for (final e in (look['texts'] as Json? ?? {}).entries)
          if (e.value is String) e.key: e.value as String,
      };

  final List<Property> properties;
  final List<Agent> agents;
  final List<Article> news;
  final Market market;

  /// Set in Admin → HomeNet → Look & Menu.
  final String panel, action, title;

  /// 'dubai' for the drawing that follows the time there, the address of a photo, or nothing.
  final String banner;
  final bool shortcuts;
  final List<HomeCard> cards;

  /// Texts changed in Admin, by their own English wording.
  final Map<String, String> texts;

  Agent? agent(String? id) => agents.where((a) => a.id == id).firstOrNull;
  Figures? area(String? name) => market.areas.where((a) => a.name == name).firstOrNull;
}
