import 'package:material_ui/material_ui.dart';

import '../page.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';

class NewsScreen extends StatelessWidget {
  const NewsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    return HnPage(
      title: state.t('News'),
      sticker: 'news',
      builder: (data) => [
        const SizedBox(height: 16),
        for (final n in data.news)
          Padding(
            padding: const EdgeInsets.only(bottom: 24),
            child: Press(
              onTap: () => go<void>(context, ArticleScreen(n.id)),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  AspectRatio(
                    aspectRatio: 16 / 9,
                    child: ClipRRect(borderRadius: HnColors.of(context).round, child: Photo(n.imageUrl)),
                  ),
                  Padding(
                    padding: const EdgeInsets.only(top: 12),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      spacing: 6,
                      children: [
                        if (n.example) Tag.example(state.t('Example')),
                        Text(written(n.title), style: heading(18)),
                        Text(written(n.summary), style: const TextStyle(color: Hn.muted, height: 1.5)),
                        Text(state.day(n.publishedAt), style: const TextStyle(color: Hn.muted, fontSize: 13)),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }
}

class ArticleScreen extends StatelessWidget {
  const ArticleScreen(this.id, {super.key});

  final String id;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    return HnPage(
      title: state.t('News'),
      builder: (data) {
        final n = data.news.where((n) => n.id == id).firstOrNull;
        if (n == null) {
          return [
            Message(
              sticker: 'lost',
              title: state.t('Page not found'),
              text: state.t('This article is no longer on HomeNet.'),
            ),
          ];
        }
        return [
          if (n.imageUrl.isNotEmpty)
            Full(
              child: AspectRatio(aspectRatio: 16 / 9, child: Photo(n.imageUrl)),
            ),
          const SizedBox(height: 18),
          if (n.example) Align(alignment: AlignmentDirectional.centerStart, child: Tag.example(state.t('Example'))),
          const SizedBox(height: 10),
          Semantics(header: true, child: Text(written(n.title), style: heading(25))),
          const SizedBox(height: 8),
          Text(
            [n.category, n.author, state.day(n.publishedAt)].where((x) => x.isNotEmpty).join(' · '),
            style: const TextStyle(color: Hn.muted, fontSize: 13),
          ),
          const SizedBox(height: 16),
          Text(written(n.summary), style: const TextStyle(fontWeight: FontWeight.w500, fontSize: 16, height: 1.6)),
          const SizedBox(height: 14),
          for (final part in articleParts(n.body))
            if (part.heading)
              Padding(
                padding: const EdgeInsets.only(top: 22, bottom: 4),
                child: Semantics(header: true, child: Text(written(part.text), style: heading(18))),
              )
            else
              Text(written(part.text), style: const TextStyle(fontSize: 15.5, height: 1.7)),
        ];
      },
    );
  }
}

/// The text of an article in parts, as on the site: a line that starts with "# " is a heading.
List<({bool heading, String text})> articleParts(String text) {
  final parts = <({bool heading, String text})>[];
  final lines = <String>[];
  void close() {
    final words = lines.join('\n').trim();
    if (words.isNotEmpty) parts.add((heading: false, text: words));
    lines.clear();
  }

  for (final line in text.split('\n')) {
    if (line.startsWith('# ') && line.length > 2) {
      close();
      parts.add((heading: true, text: line.substring(2).trim()));
    } else {
      lines.add(line);
    }
  }
  close();
  return parts;
}
