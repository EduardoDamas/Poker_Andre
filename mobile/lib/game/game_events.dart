import '../l10n/l10n.dart';
import 'game_snapshot.dart';

/// Turns server events into the next [GameSnapshot] for player [userId].
///
/// Pure functions, no socket: [SocketGameConnection] feeds them what arrives,
/// and tests feed them payloads directly.
class GameEvents {
  final String userId;
  final int defaultSeats;
  const GameEvents(this.userId, {this.defaultSeats = 8});

  /// A clean slate for a new hand (or a new table) that keeps the seats and
  /// everything the promotion bracket has told us so far.
  GameSnapshot _fresh(GameSnapshot s, {String street = 'preflop', List<String> holeCards = const []}) =>
      GameSnapshot(
        status: s.status,
        street: street,
        holeCards: holeCards,
        maxSeats: s.maxSeats,
        seats: s.seats,
        lobby: s.lobby,
        stage: s.stage,
        notice: s.notice,
        out: s.out,
        finished: s.finished,
        // Chips behind carry over; nothing is in front or in the pot yet.
        stacks: s.stacks,
      );

  /// The connection dropped, or a reconnect attempt failed. Once the player has
  /// been in, the app says it is reconnecting — it does, by itself, and the
  /// server keeps the seat for a while — instead of an error that looks final.
  /// A first connection that never worked is an error.
  GameSnapshot connectionLost(GameSnapshot s, {required bool wasConnected}) => wasConnected
      ? s.copyWith(status: ConnStatus.connecting, error: tr('Conexão perdida. Reconectando…', 'Connection lost. Reconnecting…', 'Conexión perdida. Reconectando…'))
      : s.copyWith(status: ConnStatus.error, error: tr('Falha de conexão.', 'Connection failed.', 'Error de conexión.'));

  /// The table went back to "waiting for players" (opponents withdrew — no
  /// walkover payout): clear any hand/result state, keep seats.
  GameSnapshot waiting(GameSnapshot s) => _fresh(s);

  /// New hole cards = a new hand: clear the previous hand's result/banner and
  /// board so the result text never overlaps live action buttons.
  GameSnapshot hole(GameSnapshot s, Map data) =>
      _fresh(s, holeCards: (data['cards'] as List).cast<String>());

  /// Seat occupancy for the round-table layout. `seats` is one entry per seat,
  /// null = empty. Absent players leave their seat empty; the rest are drawn.
  GameSnapshot tableState(GameSnapshot s, Map data) {
    final max = (data['maxSeats'] as num?)?.toInt() ?? defaultSeats;
    final raw = (data['seats'] as List?) ?? const [];
    final seats = raw.map<SeatInfo?>((e) {
      if (e == null) return null;
      final m = e as Map;
      final uid = '${m['userId']}';
      return SeatInfo(
        position: (m['position'] as num?)?.toInt() ?? 0,
        userId: uid,
        hasCards: m['hasCards'] == true,
        isMe: uid == userId,
      );
    }).toList();
    final stacks = _ints(data['stacks']);
    return s.copyWith(maxSeats: max, seats: seats, stacks: stacks.isEmpty ? null : stacks);
  }

  static Map<String, int> _ints(Object? raw) => raw is Map
      ? {for (final e in raw.entries) '${e.key}': (e.value as num?)?.toInt() ?? 0}
      : const {};

  /// Whose turn it is. On a promotion table the server acts for a player who
  /// runs out of time (`turnMs`), so the app can count it down.
  GameSnapshot gameState(GameSnapshot s, Map data, {DateTime? now}) {
    final acting = data['actingPlayerId'] as String?;
    final mine = acting == userId;
    final turnMs = (data['turnMs'] as num?)?.toInt();
    final deadline =
        mine && turnMs != null ? (now ?? DateTime.now()).add(Duration(milliseconds: turnMs)) : null;
    final next = s.copyWith(
      street: data['street'] as String? ?? s.street,
      board: (data['board'] as List? ?? const []).cast<String>(),
      actingPlayerId: acting,
      legalActions: (data['legalActions'] as List? ?? const []).cast<String>(),
      isMyTurn: mine,
      // Servers before the chips (and old payloads) send none: keep what we have.
      stacks: data['stacks'] is Map ? _ints(data['stacks']) : null,
      bets: data['stacks'] is Map ? _ints(data['bets']) : null,
      pot: (data['pot'] as num?)?.toInt(),
      folded: data['folded'] is List ? {...(data['folded'] as List).map((e) => '$e')} : null,
    );
    return _withDeadline(next, deadline);
  }

  GameSnapshot handResult(GameSnapshot s, Map data) {
    final payouts = (data['payouts'] as Map?) ?? const {};
    final mine = (payouts[userId] as num?)?.toInt() ?? 0;
    final tourn = data['tournament'] as Map?;

    String text;
    int? prizeCents;
    if (tourn != null) {
      // Money tournament hand.
      if (tourn['over'] == true) {
        final won = tourn['winnerId'] == userId;
        if (won) {
          prizeCents = (tourn['prizeCents'] as num?)?.toInt();
          text = tr(
              'Você venceu o torneio! 🏆\n'
                  'Você receberá o prêmio via Pix em até 24h.',
              'You won the tournament! 🏆\n'
                  "You'll get your prize via Pix within 24h.",
              '¡Ganaste el torneo! 🏆\n'
                  'Recibirás el premio por Pix en hasta 24 h.');
        } else {
          text = tr('Torneio encerrado. Mais sorte na próxima!', 'Tournament over. Better luck next time!',
              'Torneo terminado. ¡Más suerte la próxima!');
        }
      } else if (tourn['tableWinnerId'] != null) {
        // A promotion table played down to one: its winner goes on.
        text = tourn['tableWinnerId'] == userId
            ? tr('Você venceu sua mesa! 🎉', 'You won your table! 🎉', '¡Ganaste tu mesa! 🎉')
            : tr('Mesa encerrada.', 'Table over.', 'Mesa terminada.');
      } else {
        final remaining = (tourn['remaining'] as num?)?.toInt() ?? 0;
        text = mine > 0
            ? tr('Você venceu a mão! ($remaining jogadores restantes)', 'You won the hand! ($remaining players left)',
                '¡Ganaste la mano! (quedan $remaining jugadores)')
            : tr('Mão encerrada. ($remaining jogadores restantes)', 'Hand over. ($remaining players left)',
                'Mano terminada. (quedan $remaining jugadores)');
      }
    } else {
      text = mine > 0
          ? tr('Você ganhou $mine fichas!', 'You won $mine chips!', '¡Ganaste $mine fichas!')
          : tr('Mão encerrada.', 'Hand over.', 'Mano terminada.');
    }

    return _withDeadline(
      s.copyWith(
        street: 'complete',
        board: (data['board'] as List? ?? const []).cast<String>(),
        handComplete: true,
        isMyTurn: false,
        legalActions: const [],
        resultText: text,
        prizeCents: prizeCents,
        finished: tourn?['over'] == true,
        stacks: data['finalStacks'] is Map ? _ints(data['finalStacks']) : null,
        bets: const {},
        pot: 0,
        payouts: {
          for (final e in _ints(payouts).entries)
            if (e.value > 0) e.key: e.value,
        },
      ),
      null,
    );
  }

  /// `table:emote` — someone at the table reacted.
  GameSnapshot emote(GameSnapshot s, Map data) =>
      s.copyWith(emote: TableEmote('${data['userId']}', '${data['emote']}'));

  // --- Promotion bracket ---

  /// `promo:lobby` — places held, the minimum, and when it may start.
  GameSnapshot lobby(GameSnapshot s, Map data) => s.copyWith(
        lobby: PromoLobby(
          registered: (data['registered'] as num?)?.toInt() ?? 0,
          minPlayers: (data['minPlayers'] as num?)?.toInt() ?? 2,
          maxPlayers: (data['maxPlayers'] as num?)?.toInt() ?? 100,
          startsAt: DateTime.parse('${data['startsAt']}').toLocal(),
          startAnywayAt: data['startAnywayAt'] == null
              ? null
              : DateTime.parse('${data['startAnywayAt']}').toLocal(),
        ),
      );

  /// `tournament:table` — seated at a (new) table of the bracket.
  GameSnapshot movedToTable(GameSnapshot s, Map data) {
    final round = (data['round'] as num?)?.toInt() ?? 1;
    return GameSnapshot(
      status: s.status,
      lobby: s.lobby,
      stage: data['final'] == true
          ? tr('Mesa final', 'Final table', 'Mesa final')
          : tr('Rodada $round', 'Round $round', 'Ronda $round'),
    );
  }

  /// `tournament:advanced` — won their table; waiting for the others.
  GameSnapshot advanced(GameSnapshot s, Map data) {
    final left = (data['tablesLeft'] as num?)?.toInt() ?? 0;
    final wait = left <= 0
        ? tr('Preparando a próxima mesa…', 'Setting up the next table…', 'Preparando la próxima mesa…')
        : left == 1
            ? tr('Aguardando 1 mesa terminar…', 'Waiting for 1 table to finish…', 'Esperando que termine 1 mesa…')
            : tr('Aguardando $left mesas terminarem…', 'Waiting for $left tables to finish…',
                'Esperando que terminen $left mesas…');
    return s.copyWith(
        notice: '${tr('Você venceu sua mesa! 🎉', 'You won your table! 🎉', '¡Ganaste tu mesa! 🎉')}\n$wait');
  }

  /// `tournament:eliminated` — knocked out, with the place they finished in,
  /// and an invitation to keep playing (client, 2026-10-02).
  GameSnapshot eliminated(GameSnapshot s, Map data) {
    final place = (data['place'] as num?)?.toInt();
    final players = (data['players'] as num?)?.toInt();
    final where = place == null
        ? ''
        : players == null
            ? tr('\nVocê ficou em $placeº lugar.', '\nYou finished #$place.', '\nQuedaste en el puesto $place.')
            : tr('\nVocê ficou em $placeº lugar entre $players.', '\nYou finished #$place of $players.',
                '\nQuedaste en el puesto $place de $players.');
    return _withDeadline(
      s.copyWith(
        out: true,
        notice: tr('Você quase chegou lá!$where\nContinue competindo nos outros níveis!',
            'So close!$where\nKeep competing in the other levels!',
            '¡Casi lo logras!$where\n¡Sigue compitiendo en los otros niveles!'),
        isMyTurn: false,
      ),
      null,
    );
  }

  /// `tournament:champion` — the whole tournament is over.
  GameSnapshot champion(GameSnapshot s, Map data) {
    if (data['winnerId'] == userId || s.out) return s.copyWith(finished: true); // the result says it
    return s.copyWith(finished: true, notice: tr('O torneio terminou. Obrigado por participar!', 'The tournament is over. Thanks for playing!',
            'El torneo terminó. ¡Gracias por participar!'));
  }

  GameSnapshot _withDeadline(GameSnapshot s, DateTime? deadline) => GameSnapshot(
        status: s.status,
        error: s.error,
        street: s.street,
        board: s.board,
        holeCards: s.holeCards,
        actingPlayerId: s.actingPlayerId,
        legalActions: s.legalActions,
        isMyTurn: s.isMyTurn,
        handComplete: s.handComplete,
        resultText: s.resultText,
        prizeCents: s.prizeCents,
        maxSeats: s.maxSeats,
        seats: s.seats,
        lobby: s.lobby,
        stage: s.stage,
        notice: s.notice,
        out: s.out,
        finished: s.finished,
        turnDeadline: deadline,
        stacks: s.stacks,
        bets: s.bets,
        pot: s.pot,
        folded: s.folded,
        payouts: s.payouts,
        emote: s.emote,
      );
}
