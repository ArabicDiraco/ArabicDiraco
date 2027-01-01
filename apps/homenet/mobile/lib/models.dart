/// What the app gets from `/api/homenet/app`: everything in the chosen language.
library;

import 'dart:convert';
import 'dart:typed_data';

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

/// A QR code as the site made it: a square of [size] by [size], one bit each, row by row.
class QrCode {
  const QrCode(this.size, this._bits);

  static QrCode? read(Object? v) {
    if (v case {'size': final int size, 'bits': final String text}) {
      try {
        final bits = base64Decode(text);
        if (size > 0 && bits.length * 8 >= size * size) return QrCode(size, bits);
      } on FormatException {
        // The number and the link are shown without it.
      }
    }
    return null;
  }

  final int size;
  final Uint8List _bits;

  bool dark(int x, int y) {
    final i = y * size + x;
    return _bits[i >> 3] >> (7 - (i & 7)) & 1 == 1;
  }
}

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
      kitchens = _n(j['kitchens']).toInt(),
      areaSqft = _n(j['areaSqft']).toInt(),
      status = _s(j['status']),
      state = switch (_s(j['state'])) {
        '' => _s(j['status']) == 'active' ? 'online' : _s(j['status']),
        final own => own,
      },
      reviewNote = _s(j['reviewNote']),
      permitNo = _s(j['permitNo']),
      permitUrl = _s(j['permitUrl']),
      permitQr = QrCode.read(j['permitQr']),
      ownerName = _s(j['ownerName']),
      yearBuilt = j['yearBuilt'] is num ? (j['yearBuilt'] as num).toInt() : null,
      featured = j['featured'] == true,
      example = j['example'] == true,
      description = _s(j['description']),
      amenities = _strings(j['amenities']),
      images = _strings(j['images']),
      agentId = j['agentId'] as String?,
      ownerId = j['ownerId'] as String?,
      area = j['area'] as String?,
      lat = (j['lat'] as num?)?.toDouble(),
      lng = (j['lng'] as num?)?.toDouble(),
      searchText = _s(j['searchText']);

  final String id,
      slug,
      title,
      purpose,
      category,
      pricePeriod,
      city,
      neighborhood,
      address,
      description,
      status,
      searchText;

  /// How it is doing: online, waiting, refused, paused, sold or rented. Visitors only get homes that are online.
  final String state;

  /// Why HomeNet did not approve it, for its owner.
  final String reviewNote;

  /// Advertising permit of the Dubai Land Department, and the address in its QR code.
  final String permitNo, permitUrl;
  final QrCode? permitQr;

  /// Only for its advisor.
  final String ownerName;
  final num price;

  /// Only when the seller gave the exact place.
  final double? lat, lng;
  final int bedrooms, bathrooms, kitchens, areaSqft;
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

/// A member who sells or rents out a home, as everyone may see them.
class Seller {
  Seller.fromJson(Json j)
    : id = _s(j['id']),
      name = _s(j['displayName']),
      bio = _s(j['bio']),
      avatarUrl = _s(j['avatarUrl']),
      since = _s(j['createdAt']);

  final String id, name, bio, avatarUrl, since;
}

typedef WelcomePage = ({String id, String title, String text, String image});

/// What Admin decides about the app: HomeNet → Phone App. A site without these settings switches everything on.
class AppConfig {
  AppConfig.fromJson(Json j)
    : notice = _s(j['notice']),
      _off = {
        for (final p in (j['parts'] as Json? ?? {}).entries)
          if (p.value == false) p.key,
      },
      welcome = j['welcome'] is List
          ? _list(
              j['welcome'],
              (p) => (id: _s(p['id']), title: _s(p['title']), text: _s(p['text']), image: _s(p['image'])),
            )
          : null;

  /// Shown on the home page.
  final String notice;
  final Set<String> _off;

  /// Null: the app's own pages.
  final List<WelcomePage>? welcome;

  /// If a part is on: map, house, place, chat, advisors, mortgage, market, news or welcome.
  bool has(String part) => !_off.contains(part);

  /// If a welcome page is about something that is on.
  bool explains(String page) => has(switch (page) {
    'map' => 'map',
    'model' => 'house',
    _ => 'welcome',
  });

  /// If the page behind an address of the site is on.
  bool opens(String path) => switch (path.split(RegExp(r'[/?#]')).elementAtOrNull(1)) {
    'agents' => has('advisors'),
    'market' => has('market'),
    'mortgage' => has('mortgage'),
    'news' => has('news'),
    'submit' => has('place'),
    _ => true,
  };
}

/// How the home page looks. Members can choose their own.
class Look {
  Look.fromJson(Json j)
    : panel = _s(j['panel']),
      action = _s(j['action']),
      title = _s(j['title']),
      banner = _s(j['banner']),
      square = j['corners'] == 'square',
      tab = _s(j['tab']),
      shortcuts = j['shortcuts'] != false,
      sections = j['sections'] is List ? _strings(j['sections']) : const ['featured', 'listings', 'advisors'];

  final String panel, action, title;

  /// 'dubai' for the drawing that follows the time there, the address of a photo, or nothing.
  final String banner;
  final bool square, shortcuts;

  /// The search tab to start with.
  final String tab;
  final List<String> sections;
}

typedef Topic = ({String key, String title, String text});
typedef Answer = ({String topic, String q, String a});

typedef Legal = ({String updated, List<({String title, String text})> parts});

class HomeNetData {
  HomeNetData.fromJson(Json j) : this._(j, j['look'] as Json? ?? {});

  HomeNetData._(Json j, Json look)
    : properties = _list(j['properties'], Property.fromJson),
      agents = _list(j['agents'], Agent.fromJson),
      news = _list(j['news'], Article.fromJson),
      market = Market.fromJson(j['market'] as Json? ?? {}),
      look = Look.fromJson(look),
      app = AppConfig.fromJson(j['app'] as Json? ?? {}),
      sellers = _list(j['sellers'], Seller.fromJson),
      topics = _list(
        (j['help'] as Json?)?['topics'],
        (x) => (key: _s(x['key']), title: _s(x['title']), text: _s(x['text'])),
      ),
      answers = _list((j['help'] as Json?)?['faqs'], (x) => (topic: _s(x['topic']), q: _s(x['q']), a: _s(x['a']))),
      cards = _list(look['cards'], HomeCard.fromJson),
      legal = {
        for (final e in (j['legal'] as Json? ?? {}).entries)
          if (e.value case final Json page)
            e.key: (
              updated: _s(page['updated']),
              parts: _list(page['parts'], (x) => (title: _s(x['title']), text: _s(x['text']))),
            ),
      },
      texts = {
        for (final e in (look['texts'] as Json? ?? {}).entries)
          if (e.value is String) e.key: e.value as String,
      };

  final List<Property> properties;
  final List<Agent> agents;
  final List<Article> news;
  final Market market;

  /// Set in Admin → HomeNet → Look & Menu.
  final Look look;
  final AppConfig app;
  final List<Seller> sellers;
  final List<Topic> topics;
  final List<Answer> answers;
  final List<HomeCard> cards;

  /// Privacy policy and terms.
  final Map<String, Legal> legal;

  /// Texts changed in Admin, by their own English wording.
  final Map<String, String> texts;

  Property? property(String id) => properties.where((p) => p.id == id || p.slug == id).firstOrNull;
  Seller? seller(String? id) => sellers.where((s) => s.id == id).firstOrNull;
  Agent? agent(String? id) => agents.where((a) => a.id == id).firstOrNull;
  Figures? area(String? name) => market.areas.where((a) => a.name == name).firstOrNull;
}

typedef Option = ({String key, String label});

class SavedSearch {
  SavedSearch.fromJson(Json j)
    : id = _s(j['id']),
      label = _s(j['label']),
      purpose = _s(j['purpose']),
      category = _s(j['category']),
      query = _s(j['query']),
      beds = _n(j['minBeds']).toInt(),
      min = _n(j['minPrice']).toInt(),
      max = _n(j['maxPrice']).toInt();

  final String id, label, purpose, category, query;
  final int beds, min, max;
}

/// Someone who asked to see a home of this member.
class Viewing {
  Viewing.fromJson(Json j)
    : home = _s(j['propertyTitle']),
      name = _s(j['name']),
      email = _s(j['email']),
      phone = _s(j['phone']),
      message = _s(j['message']),
      date = _s(j['preferredDate']),
      sent = _s(j['createdAt']);

  final String home, name, email, phone, message, date, sent;
}

typedef Person = ({String id, String name, String avatarUrl});
Person _person(Object? v) {
  final j = v as Json? ?? {};
  return (id: _s(j['id']), name: _s(j['displayName']), avatarUrl: _s(j['avatarUrl']));
}

class Chat {
  Chat.fromJson(Json j)
    : id = _s(j['id']),
      propertyId = _s(j['propertyId']),
      home = _s(j['propertyTitle']),
      other = _person(j['other']),
      last = _s(j['lastMessage']),
      mine = j['lastFromMe'] == true,
      at = _s(j['lastMessageAt']),
      unread = _n(j['unread']).toInt();

  final String id, propertyId, home, last, at;
  final Person other;
  final bool mine;
  final int unread;
}

typedef ChatLine = ({String id, bool mine, String body, String at});

class OpenChat {
  OpenChat.fromJson(Json j)
    : chat = Chat.fromJson(j['conversation'] as Json),
      blocked = j['blockedByMe'] == true,
      lines = _list(
        j['messages'],
        (m) => (id: _s(m['id']), mine: m['mine'] == true, body: _s(m['body']), at: _s(m['createdAt'])),
      );

  final Chat chat;
  final bool blocked;
  final List<ChatLine> lines;
}

/// The signed-in member and everything that is theirs, from `/api/homenet/app/me`.
class Member {
  Member.fromJson(Json j) : this._(j, j['profile'] as Json, j['style'] as Json? ?? {});

  Member._(Json j, Json me, this.style)
    : id = _s(me['id']),
      kind = _s(me['kind']),
      name = _s(me['displayName']),
      bio = _s(me['bio']),
      phone = _s(me['phone']),
      avatarUrl = _s(me['avatarUrl']),
      agency = _s(me['agency']),
      licenceNo = _s(me['licenceNo']),
      agentId = (me['agent'] as Json?)?['id'] as String?,
      verified = (me['agent'] as Json?)?['verified'] == true,
      favorites = _strings(j['favorites']).toSet(),
      searches = _list(j['searches'], SavedSearch.fromJson),
      listings = _list(j['listings'], Property.fromJson),
      advised = _list(j['advised'], Property.fromJson),
      viewings = _list(j['requests'], Viewing.fromJson),
      chats = _list(j['chats'], Chat.fromJson),
      blocked = [for (final b in j['blocked'] as List? ?? []) _person(b)],
      phones = {for (final e in (j['phones'] as Json? ?? {}).entries) e.key: _s(e.value)};

  final String id, kind, name, bio, phone, avatarUrl, agency, licenceNo;
  final String? agentId;
  final bool verified;
  final Set<String> favorites;
  final List<SavedSearch> searches;
  final List<Property> listings;

  /// Homes of other members who chose this one as their advisor.
  final List<Property> advised;
  final List<Viewing> viewings;
  final List<Chat> chats;
  final List<Person> blocked;

  /// Phone numbers of sellers, by member id.
  final Map<String, String> phones;

  /// The chosen home page, and the choices there are.
  final Json style;

  bool advises(Property p) => advised.any((a) => a.id == p.id);

  int get unread => chats.fold(0, (sum, c) => sum + c.unread);

  List<({String key, String label, String panel, String action})> get themes => _list(
    style['themes'],
    (t) => (key: _s(t['key']), label: _s(t['label']), panel: _s(t['panel']), action: _s(t['action'])),
  );
  List<({String key, String label, String src})> get banners =>
      _list(style['banners'], (b) => (key: _s(b['key']), label: _s(b['label']), src: _s(b['src'])));
  List<Option> options(String name) => _list(style[name], (o) => (key: _s(o['key']), label: _s(o['label'])));

  Look get look {
    final theme = themes.where((t) => t.key == style['theme']).firstOrNull;
    final banner = banners.where((b) => b.key == style['banner']).firstOrNull;
    return Look.fromJson({...style, 'panel': theme?.panel, 'action': theme?.action, 'banner': banner?.src});
  }
}
