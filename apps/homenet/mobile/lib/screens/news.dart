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
      builder: (data) => [
        SectionTitle(state.t('Real estate news & insights')),
        for (final n in data.news)
          Padding(
            padding: const EdgeInsets.only(bottom: 20),
            child: HnCard(
              padding: EdgeInsets.zero,
              onTap: () => go(context, ArticleScreen(n.id)),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  AspectRatio(aspectRatio: 16 / 9, child: Photo(n.imageUrl)),
                  Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      spacing: 6,
                      children: [
                        if (n.example) Tag.example(state.t('Example')),
                        Text(n.title, style: heading(18)),
                        Text(n.summary, style: const TextStyle(color: Hn.muted, height: 1.5)),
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
          Semantics(header: true, child: Text(n.title, style: heading(25))),
          const SizedBox(height: 8),
          Text(
            [n.category, n.author, state.day(n.publishedAt)].where((x) => x.isNotEmpty).join(' · '),
            style: const TextStyle(color: Hn.muted, fontSize: 13),
          ),
          const SizedBox(height: 16),
          Text(n.summary, style: const TextStyle(fontWeight: FontWeight.w500, fontSize: 16, height: 1.6)),
          const SizedBox(height: 14),
          Text(n.body, style: const TextStyle(fontSize: 15.5, height: 1.7)),
        ];
      },
    );
  }
}
