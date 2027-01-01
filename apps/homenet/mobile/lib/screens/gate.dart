import 'package:material_ui/material_ui.dart';

import '../state.dart';
import '../theme.dart';
import '../villa.dart';
import '../widgets.dart';

/// In place of the app while Admin keeps it closed, or while this version is too old.
class GateScreen extends StatelessWidget {
  const GateScreen(this.gate, {super.key});

  final Gate gate;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    return Scaffold(
      backgroundColor: Hn.paper,
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // A long text scrolls, so the villa always has its place.
          ConstrainedBox(
            constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.6),
            child: SafeArea(
              bottom: false,
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(24, 14, 24, 16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  spacing: 14,
                  children: [
                    LogoPicture(state.lang),
                    const SizedBox(height: 10),
                    Text(
                      state.t(gate.update ? 'Time for the new version' : 'We are back soon'),
                      style: heading(34).copyWith(height: 1.12),
                    ),
                    Text(gate.text, style: const TextStyle(fontSize: 16, height: 1.45)),
                    Wrap(
                      spacing: 10,
                      runSpacing: 10,
                      children: [
                        if (gate.update && gate.url.startsWith('https://'))
                          FilledButton(onPressed: () => open(context, gate.url), child: Text(state.t('Update'))),
                        FilledButton(
                          style: FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: Hn.navy),
                          onPressed: state.loading ? null : state.refresh,
                          child: Text(state.t('Try again')),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
          const Expanded(child: VillaScene()),
        ],
      ),
    );
  }
}
