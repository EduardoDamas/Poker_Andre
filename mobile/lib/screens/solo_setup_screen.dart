import 'package:flutter/material.dart';
import '../api/auth_api.dart' show AuthSession;
import '../api/points_api.dart';
import '../engine/bot.dart';
import '../game/local_connection.dart';
import '../l10n/l10n.dart';
import '../theme.dart';
import '../format.dart';
import '../widgets/premium.dart';
import 'table_screen.dart';

/// Configure and start an offline solo match against AI bots.
class SoloSetupScreen extends StatefulWidget {
  /// When logged in, solo wins earn free points (reported to the server).
  final AuthSession? session;
  const SoloSetupScreen({super.key, this.session});
  @override
  State<SoloSetupScreen> createState() => _SoloSetupScreenState();
}

class _SoloSetupScreenState extends State<SoloSetupScreen> {
  int _bots = 1;
  BotDifficulty _difficulty = BotDifficulty.medium;
  int _level = 1;

  // Entry value (V.I.) per room level, in cents — from CAPACONTEST.pdf.
  static const _entryCentsByLevel = {
    1: 2000, 2: 4000, 3: 10000, 4: 20000, 5: 100000, 6: 200000, 7: 1000000,
  };

  void _start() {
    final connection = LocalGameConnection(
      botCount: _bots,
      difficulty: _difficulty,
      entryCents: _entryCentsByLevel[_level]!,
    );
    final session = widget.session;
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => TableScreen(
          connection: connection,
          title: tr('Solo vs Bots', 'Solo vs Bots', 'Solo vs Bots'),
          // Winning a solo hand earns free points (server caps per day).
          onHandWon: session == null
              ? null
              : () => PointsApi().reportSoloWin(session.accessToken),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(tr('Jogar com Bots', 'Play vs Bots', 'Jugar contra Bots'))),
      body: Container(
        decoration: const BoxDecoration(gradient: Brand.obsidianGrad),
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                gradient: const LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Brand.crimsonDeep, Brand.bg]),
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: Brand.crimson.withValues(alpha: 0.4)),
              ),
              child: Row(children: [
                const Icon(Icons.smart_toy_outlined, color: Brand.gold, size: 30),
                const SizedBox(width: 12),
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(tr('Modo Solo', 'Solo mode', 'Modo solo'), style: Brand.h2),
                  const SizedBox(height: 4),
                  Text(
                      tr('Jogue offline contra a IA. Sem internet, sem espera.',
                          'Play offline against the AI. No internet, no waiting.',
                          'Juega sin conexión contra la IA. Sin internet, sin espera.'),
                      style: Brand.caption),
                ])),
              ]),
            ),
            const SizedBox(height: 28),
            SectionHeader(tr('Número de bots', 'Number of bots', 'Número de bots')),
            const SizedBox(height: 12),
            // 1..7 opponents — 7 bots + you fill the 8-seat table.
            Row(
              children: List.generate(7, (i) {
                final n = i + 1;
                final sel = _bots == n;
                return Expanded(
                  child: GestureDetector(
                    onTap: () => setState(() => _bots = n),
                    child: Container(
                      margin: const EdgeInsets.symmetric(horizontal: 3),
                      height: 48,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        gradient: sel ? Brand.crimsonGrad : null,
                        color: sel ? null : Brand.surface,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: sel ? Brand.crimson : Brand.border),
                      ),
                      child: Text('$n',
                          style: Brand.h3
                              .copyWith(color: sel ? Colors.white : Brand.textSec)),
                    ),
                  ),
                );
              }),
            ),
            const SizedBox(height: 28),
            SectionHeader(tr('Nível da sala (inscrição → prêmio)', 'Room level (entry → prize)',
                'Nivel de la sala (inscripción → premio)')),
            const SizedBox(height: 12),
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: _entryCentsByLevel.entries.map((e) {
                  final sel = _level == e.key;
                  return GestureDetector(
                    onTap: () => setState(() => _level = e.key),
                    child: Container(
                      width: 92,
                      margin: const EdgeInsets.only(right: 10),
                      padding: const EdgeInsets.symmetric(vertical: 12),
                      decoration: BoxDecoration(
                        gradient: sel ? Brand.goldGrad : null,
                        color: sel ? null : Brand.surface,
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: sel ? Brand.gold : Brand.border),
                      ),
                      child: Column(children: [
                        Text(tr('Nível ${e.key}', 'Level ${e.key}', 'Nivel ${e.key}'),
                            style: TextStyle(
                                color: sel ? Brand.onGold : Brand.textSec,
                                fontWeight: FontWeight.w700, fontSize: 13)),
                        const SizedBox(height: 4),
                        Text(brl(e.value),
                            style: TextStyle(
                                color: sel ? Brand.onGold : Brand.textPri,
                                fontWeight: FontWeight.w800, fontSize: 14)),
                      ]),
                    ),
                  );
                }).toList(),
              ),
            ),
            const SizedBox(height: 28),
            SectionHeader(tr('Dificuldade', 'Difficulty', 'Dificultad')),
            const SizedBox(height: 12),
            _difficultyTile(BotDifficulty.easy, tr('Fácil', 'Easy', 'Fácil'),
                tr('Bots passivos, jogam frouxo', 'Passive bots, play loose', 'Bots pasivos, juegan flojo')),
            _difficultyTile(BotDifficulty.medium, tr('Médio', 'Medium', 'Medio'),
                tr('Jogam pela força da mão', 'Play by hand strength', 'Juegan según la fuerza de la mano')),
            _difficultyTile(BotDifficulty.hard, tr('Difícil', 'Hard', 'Difícil'),
                tr('Mais agressivos e seletivos', 'More aggressive and selective', 'Más agresivos y selectivos')),
            const SizedBox(height: 28),
            GradientButton(tr('Iniciar partida', 'Start game', 'Iniciar partida'), icon: Icons.play_arrow_rounded, onPressed: _start),
          ],
        ),
      ),
    );
  }

  Widget _difficultyTile(BotDifficulty d, String name, String desc) {
    final sel = _difficulty == d;
    return GestureDetector(
      onTap: () => setState(() => _difficulty = d),
      child: Container(
        margin: const EdgeInsets.only(bottom: 10),
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: Brand.surface,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: sel ? Brand.gold : Brand.border, width: sel ? 1.4 : 1),
        ),
        child: Row(children: [
          Icon(sel ? Icons.radio_button_checked : Icons.radio_button_off, color: sel ? Brand.gold : Brand.textTer, size: 20),
          const SizedBox(width: 12),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(name, style: Brand.label),
            const SizedBox(height: 2),
            Text(desc, style: Brand.caption),
          ])),
        ]),
      ),
    );
  }
}
