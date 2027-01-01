import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../page.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'help.dart';

class AgentsScreen extends StatelessWidget {
  const AgentsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    return HnPage(
      title: state.t('Advisors'),
      sticker: 'advisor',
      builder: (data) => [
        Text(state.count('specialist', data.agents.length), style: const TextStyle(color: Hn.muted)),
        const SizedBox(height: 18),
        for (final a in data.agents) AgentCard(a),
        const SizedBox(height: 16),
        Group([
          Line(
            sticker: 'help',
            title: state.t('Have a question?'),
            text: state.t('Help center'),
            onTap: () => go<void>(context, const HelpScreen()),
          ),
        ]),
      ],
    );
  }
}

class AgentCard extends StatelessWidget {
  const AgentCard(this.agent, {super.key});

  final Agent agent;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    return Press(
      onTap: () => go<void>(context, AgentScreen(agent.id)),
      child: Container(
        margin: const EdgeInsets.only(bottom: 10),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: Hn.fill, borderRadius: HnColors.of(context).round),
        child: Row(
          spacing: 14,
          children: [
            Avatar(agent.avatarUrl, size: 68),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                spacing: 3,
                children: [
                  Wrap(
                    spacing: 8,
                    runSpacing: 4,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      Text(agent.name, style: heading(16)),
                      if (agent.example) Tag.example(state.t('Example')),
                    ],
                  ),
                  Text(
                    agent.agency.isEmpty ? agent.role : agent.agency,
                    style: const TextStyle(color: Hn.muted, fontSize: 13),
                  ),
                  Text(state.count('activeListing', agent.listings), style: const TextStyle(fontSize: 13)),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class AgentScreen extends StatelessWidget {
  const AgentScreen(this.id, {super.key});

  final String id;

  @override
  Widget build(BuildContext context) {
    final state = App.of(context);
    final shown = state.data?.agent(id);
    // The numbers of examples are made up, and could be of a real person.
    final real = shown != null && !shown.example;
    return HnPage(
      title: state.t('Advisor'),
      bottom: !real || (shown.phone.isEmpty && shown.email.isEmpty)
          ? null
          : BottomBar(
              child: Row(
                spacing: 10,
                children: [
                  if (shown.email.isNotEmpty)
                    Expanded(
                      child: FilledButton(
                        style: FilledButton.styleFrom(backgroundColor: Hn.sky, foregroundColor: Hn.navy),
                        onPressed: () => open(context, 'mailto:${shown.email}'),
                        child: Text(state.t('Email')),
                      ),
                    ),
                  if (shown.phone.isNotEmpty)
                    Expanded(
                      child: FilledButton(onPressed: () => call(context, shown.phone), child: Text(state.t('Call'))),
                    ),
                ],
              ),
            ),
      builder: (data) {
        final a = data.agent(id);
        if (a == null) {
          return [
            Message(
              sticker: 'lost',
              title: state.t('Advisor not found'),
              text: state.t('This advisor is no longer on HomeNet.'),
            ),
          ];
        }
        final homes = state.homes.where((p) => p.agentId == a.id).toList();
        return [
          const SizedBox(height: 24),
          Center(child: Avatar(a.avatarUrl, size: 108)),
          const SizedBox(height: 14),
          Text(a.name, style: heading(24), textAlign: TextAlign.center),
          const SizedBox(height: 4),
          Text(
            [a.agency, a.city].where((x) => x.isNotEmpty).join(' · '),
            textAlign: TextAlign.center,
            style: const TextStyle(color: Hn.muted),
          ),
          const SizedBox(height: 16),
          if (a.example)
            ExampleNote(state.t('This is an example to show how HomeNet works. This advisor is not real.')),
          if (a.role.isNotEmpty) Text(a.role, style: const TextStyle(fontWeight: FontWeight.w600)),
          if (a.licenceNo.isNotEmpty)
            Text(state.t('RERA licence {n}', {'n': a.licenceNo}), style: const TextStyle(color: Hn.muted)),
          if (a.bio.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 8, bottom: 16),
              child: Text(written(a.bio), style: const TextStyle(height: 1.6, fontSize: 15)),
            ),
          SectionTitle(state.t('Active listings ({n})', {'n': homes.length})),
          if (homes.isEmpty)
            Text(
              state.t('No active properties currently assigned to this advisor.'),
              style: const TextStyle(color: Hn.muted),
            ),
          for (final p in homes) PropertyCard(p, from: 'agent'),
        ];
      },
    );
  }
}
