import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import 'models.dart';
import 'state.dart';
import 'theme.dart';
import 'widgets.dart';

/// A screen with content from HomeNet: loads, refreshes when pulled down, and says so when there is no connection.
class HnPage extends StatefulWidget {
  const HnPage({
    super.key,
    this.title,
    this.sticker,
    this.actions = const [],
    this.bar = true,
    this.bottom,
    this.over,
    this.controller,
    required this.builder,
  });

  final String? title;

  /// Next to a large title, for pages that are a place of their own.
  final String? sticker;
  final List<Widget> actions;

  /// Without it the page starts at the very top, under the clock of the phone.
  final bool bar;

  /// Stays at the bottom while the page scrolls.
  final Widget? bottom;
  final ScrollController? controller;

  /// Lies on top of the page and does not scroll along.
  final Widget? over;

  /// The parts of the page from top to bottom. [Full] parts reach the edges of the screen.
  final List<Widget> Function(HomeNetData data) builder;

  @override
  State<HnPage> createState() => _HnPageState();
}

class _HnPageState extends State<HnPage> {
  DateTime? _shown;
  late final _own = ScrollController();
  ValueNotifier<int>? _again;

  ScrollController get _scroll => widget.controller ?? _own;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final again = App.read(context).again;
    if (again == _again) return;
    _again?.removeListener(_up);
    _again = again..addListener(_up);
  }

  @override
  void dispose() {
    _again?.removeListener(_up);
    _own.dispose();
    super.dispose();
  }

  void _up() {
    if (!mounted || !TickerMode.valuesOf(context).enabled || !_scroll.hasClients) return;
    still(context)
        ? _scroll.jumpTo(0)
        : _scroll.animateTo(0, duration: const Duration(milliseconds: 420), curve: Curves.easeOutCubic);
  }

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final data = state.data;
    // Parts come in once, when the page opens; not again while scrolling.
    if (data != null) _shown ??= DateTime.now();
    final entering = _shown != null && DateTime.now().difference(_shown!).inMilliseconds < 700;
    final large = widget.sticker != null || (widget.title != null && !Navigator.of(context).canPop());

    Widget page() {
      if (data == null) {
        if (state.loading) return const _Loading();
        return Message(
          sticker: state.closed ? 'locked' : 'offline',
          title: state.t(state.closed ? 'HomeNet is not open in your country yet' : 'You are offline'),
          text: state.t(
            state.closed
                ? 'We are open to visitors in the UAE and a number of other countries.'
                : 'Check your internet connection and try again.',
          ),
          action: state.t('Try again'),
          onAction: state.refresh,
        );
      }
      final parts = [
        if (large && widget.title != null)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Row(
              children: [
                Expanded(
                  child: Semantics(header: true, child: Text(widget.title!, style: heading(30))),
                ),
                if (widget.sticker != null) Sticker(widget.sticker!, size: 46),
              ],
            ),
          ),
        ...widget.builder(data),
      ];
      return RefreshIndicator(
        onRefresh: state.refresh,
        color: HnColors.of(context).action,
        backgroundColor: Colors.white,
        elevation: 0,
        child: ListView.builder(
          controller: _scroll,
          physics: const AlwaysScrollableScrollPhysics(parent: BouncingScrollPhysics()),
          // The end of the page stays free of what floats at the bottom.
          padding: EdgeInsets.only(bottom: 32 + (widget.bottom == null ? MediaQuery.paddingOf(context).bottom : 0)),
          itemCount: parts.length,
          itemBuilder: (context, i) {
            final part = parts[i];
            final inside = part is Full
                ? part
                : Center(
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 720),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 20),
                        child: SizedBox(width: double.infinity, child: part),
                      ),
                    ),
                  );
            return entering ? Appear(place: i, child: inside) : inside;
          },
        ),
      );
    }

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.dark.copyWith(statusBarColor: Colors.transparent),
      child: Scaffold(
        body: SafeArea(
          top: widget.bar || data == null,
          bottom: false,
          child: Column(
            children: [
              if (widget.bar || data == null) HnBar(title: large ? null : widget.title, actions: widget.actions),
              if (state.failed && data != null)
                ColoredBox(
                  color: Hn.fill,
                  child: SafeArea(
                    top: !widget.bar,
                    bottom: false,
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 9),
                      child: Row(
                        spacing: 10,
                        children: [
                          const Sticker('offline', size: 26),
                          Expanded(
                            child: Text(
                              state.t('No connection. You see what was saved at your last visit.'),
                              style: const TextStyle(fontSize: 13),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              Expanded(
                child: widget.over == null || data == null
                    ? page()
                    : Stack(
                        children: [
                          Positioned.fill(child: page()),
                          widget.over!,
                        ],
                      ),
              ),
              if (widget.bottom != null && data != null) widget.bottom!,
            ],
          ),
        ),
      ),
    );
  }
}

/// Back button, title and buttons at the top of a page.
class HnBar extends StatelessWidget {
  const HnBar({super.key, this.title, this.actions = const [], this.middle});

  final String? title;
  final List<Widget> actions;
  final Widget? middle;

  @override
  Widget build(BuildContext context) {
    final back = Navigator.of(context).canPop();
    if (!back && title == null && actions.isEmpty && middle == null) return const SizedBox(height: 8);
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 8),
      child: Row(
        spacing: 12,
        children: [
          if (back)
            RoundButton('back', label: App.of(context).t('Back'), onTap: () => Navigator.of(context).maybePop()),
          Expanded(
            child:
                middle ??
                (title == null
                    ? const SizedBox(height: 44)
                    : ConstrainedBox(
                        constraints: const BoxConstraints(minHeight: 44),
                        child: Align(
                          alignment: AlignmentDirectional.centerStart,
                          child: Semantics(
                            header: true,
                            child: Text(title!, maxLines: 1, overflow: TextOverflow.ellipsis, style: heading(19)),
                          ),
                        ),
                      )),
          ),
          ...actions,
        ],
      ),
    );
  }
}

/// Comes down at the top once the page [past] this point; for what should stay within reach.
class Later extends StatelessWidget {
  const Later({super.key, required this.controller, required this.past, required this.child});

  final ScrollController controller;
  final double past;
  final Widget child;

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: controller,
    child: child,
    builder: (context, child) {
      final on = controller.hasClients && controller.offset > past;
      final time = Duration(milliseconds: still(context) ? 0 : 240);
      return ExcludeSemantics(
        excluding: !on,
        child: IgnorePointer(
          ignoring: !on,
          child: AnimatedSlide(
            offset: Offset(0, on ? 0 : -0.6),
            duration: time,
            curve: Curves.easeOutCubic,
            child: AnimatedOpacity(opacity: on ? 1 : 0, duration: time, child: child),
          ),
        ),
      );
    },
  );
}

/// The buttons that stay at the bottom of a page.
class BottomBar extends StatelessWidget {
  const BottomBar({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: const BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      // White on white: very soft, only so the bar lifts off the page.
      boxShadow: [BoxShadow(color: Color(0x14001a38), blurRadius: 24, offset: Offset(0, -4))],
    ),
    child: SafeArea(
      top: false,
      child: Center(
        heightFactor: 1,
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 720),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 12),
            child: SizedBox(width: double.infinity, child: child),
          ),
        ),
      ),
    ),
  );
}

/// The shape of a page while its content is on the way.
class _Loading extends StatelessWidget {
  const _Loading();

  @override
  Widget build(BuildContext context) {
    Widget box(double height, [double part = 1]) => FractionallySizedBox(
      widthFactor: part,
      alignment: AlignmentDirectional.centerStart,
      child: Container(
        height: height,
        margin: const EdgeInsets.only(bottom: 12),
        decoration: BoxDecoration(color: Hn.fill, borderRadius: BorderRadius.circular(height > 60 ? 18 : 8)),
      ),
    );
    return Semantics(
      label: App.of(context).t('Loading'),
      child: Shimmer(
        child: ListView(
          physics: const NeverScrollableScrollPhysics(),
          padding: const EdgeInsets.all(20),
          children: [box(180), box(120), box(24, 0.5), box(230), box(18, 0.4), box(18, 0.8)],
        ),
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
