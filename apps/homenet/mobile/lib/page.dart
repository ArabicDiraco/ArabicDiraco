import 'package:material_ui/material_ui.dart';

import 'models.dart';
import 'state.dart';
import 'theme.dart';
import 'widgets.dart';

/// A screen with content from HomeNet: loads, refreshes when pulled down, and says so when there is no connection.
class HnPage extends StatelessWidget {
  const HnPage({super.key, this.title, this.logo = false, this.actions, required this.builder});

  final String? title;
  final bool logo;
  final List<Widget>? actions;

  /// The parts of the page from top to bottom. [Full] parts reach the edges of the screen.
  final List<Widget> Function(HomeNetData data) builder;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final data = state.data;
    return Scaffold(
      appBar: AppBar(title: logo ? const Logo() : Text(title ?? ''), centerTitle: false, actions: actions),
      body: data == null
          ? (state.loading
                ? const Center(child: CircularProgressIndicator())
                : Message(
                    sticker: 'offline',
                    title: state.t('You are offline'),
                    text: state.t('Check your internet connection and try again.'),
                    action: state.t('Try again'),
                    onAction: state.refresh,
                  ))
          : Column(
              children: [
                if (state.failed)
                  Container(
                    width: double.infinity,
                    color: Hn.example,
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                    child: Text(
                      state.t('No connection. You see what was saved at your last visit.'),
                      style: const TextStyle(fontSize: 13),
                    ),
                  ),
                Expanded(
                  child: RefreshIndicator(
                    onRefresh: state.refresh,
                    child: ListView(
                      padding: const EdgeInsets.only(bottom: 40),
                      children: [
                        for (final part in builder(data))
                          part is Full
                              ? part
                              : Center(
                                  child: ConstrainedBox(
                                    constraints: const BoxConstraints(maxWidth: 720),
                                    child: Padding(
                                      padding: const EdgeInsets.symmetric(horizontal: 16),
                                      child: SizedBox(width: double.infinity, child: part),
                                    ),
                                  ),
                                ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
    );
  }
}

/// Part of a page without space at the sides.
class Full extends StatelessWidget {
  const Full({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => child;
}

/// One logo per language.
class Logo extends StatelessWidget {
  const Logo({super.key});

  @override
  Widget build(BuildContext context) => LogoPicture(App.of(context).lang);
}
