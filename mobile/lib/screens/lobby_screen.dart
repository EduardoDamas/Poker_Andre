import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../api/auth_api.dart';
import '../api/evenbet_api.dart';
import '../api/points_api.dart';
import '../api/tables_api.dart';
import '../game/game_connection.dart';
import '../models/table_info.dart';
import '../format.dart';
import '../l10n/l10n.dart';
import '../theme.dart';
import '../widgets/lucky_wheel.dart';
import '../widgets/premium.dart';
import 'rankings_screen.dart';
import 'table_screen.dart';
import 'tournaments_screen.dart';
import 'wallet_screen.dart';
import 'profile_screen.dart';
import 'solo_setup_screen.dart';
import '../config.dart';

/// Premium lobby: hero header (balance + tier), quick-play, and room cards.
class LobbyScreen extends StatefulWidget {
  final AuthSession session;
  final TablesApi api;
  final AuthApi authApi;
  final EvenbetApi evenbetApi;
  LobbyScreen({super.key, required this.session, TablesApi? api, AuthApi? authApi, EvenbetApi? evenbetApi})
      : api = api ?? TablesApi(),
        authApi = authApi ?? AuthApi(),
        evenbetApi = evenbetApi ?? EvenbetApi();

  @override
  State<LobbyScreen> createState() => _LobbyScreenState();
}

class _LobbyScreenState extends State<LobbyScreen> {
  late Future<List<TableInfo>> _future;
  int _balance = 0;
  final _pointsApi = PointsApi();
  static bool _wheelOfferedThisSession = false;
  /// Live poker at the partner: shown only once the server has their keys.
  bool _livePoker = false;
  bool _openingLive = false;

  @override
  void initState() {
    super.initState();
    _future = widget.api.fetchTables(widget.session.accessToken);
    _fetchBalance();
    _offerDailyWheel();
    widget.evenbetApi.enabled(widget.session.accessToken).then((on) {
      if (mounted && on) setState(() => _livePoker = true);
    });
  }

  /// Their lobby opens in the browser; the buy-in comes from this wallet.
  Future<void> _openLivePoker() async {
    if (_openingLive) return;
    setState(() => _openingLive = true);
    try {
      final url = await widget.evenbetApi.lobbyUrl(widget.session.accessToken);
      await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
    } on AuthException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(
            content: Text(tr('Pôquer ao vivo indisponível no momento.', 'Live poker unavailable right now.',
                'Póker en vivo no disponible en este momento.'))));
      }
    } finally {
      if (mounted) setState(() => _openingLive = false);
      _fetchBalance();
    }
  }

  /// Daily check-in: when today's spin is still available, the wheel pops up
  /// automatically (once per app session — declining doesn't nag again).
  Future<void> _offerDailyWheel() async {
    if (_wheelOfferedThisSession) return;
    _wheelOfferedThisSession = true;
    try {
      final s = await _pointsApi.fetchStatus(widget.session.accessToken);
      if (!mounted || !s.canSpinToday) return;
      await showLuckyWheel(
        context,
        segments: s.wheel,
        spin: () => _pointsApi.spin(widget.session.accessToken),
      );
    } catch (_) {
      // Offline or points unavailable — the lobby works normally without it.
    }
  }

  void _reload() {
    setState(() => _future = widget.api.fetchTables(widget.session.accessToken));
    _fetchBalance();
  }

  void _fetchBalance() {
    widget.authApi.fetchBalance(widget.session.accessToken).then((b) {
      if (mounted) setState(() => _balance = b);
    });
  }

  Future<void> _open(TableInfo table) async {
    // A free promotion room (entry R$0) says so — nothing is charged, and the
    // prize is paid by CAPA. Paid rooms confirm the entry fee before charging.
    final free = table.entryCents == 0;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: Brand.surface,
        title: Text(table.name, style: Brand.h3),
        content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(free
                  ? tr('Inscrição grátis', 'Free registration', 'Inscripción gratis')
                  : tr('Inscrição: ${table.entryLabel}', 'Registration: ${table.entryLabel}',
                      'Inscripción: ${table.entryLabel}'),
              style: Brand.label.copyWith(color: Brand.gold)),
          const SizedBox(height: 8),
          Text(
            free
                ? tr(
                    'Promoção: você não paga nada para jogar. O vencedor recebe o prêmio '
                        'da promoção — assinantes ganham o dobro. O torneio começa no horário '
                        'marcado.',
                    'Promotion: you pay nothing to play. The winner gets the promotion '
                        'prize — subscribers win double. The tournament starts at the '
                        'scheduled time.',
                    'Promoción: no pagas nada para jugar. El ganador recibe el premio '
                        'de la promoción — los suscriptores ganan el doble. El torneo empieza '
                        'a la hora programada.')
                : tr(
                    'O valor é debitado da sua carteira ao entrar. O vencedor do '
                        'torneio recebe o prêmio conforme a ocupação da sala.',
                    'The amount is charged to your wallet when you join. The tournament '
                        'winner gets a prize based on how full the room is.',
                    'El valor se descuenta de tu billetera al entrar. El ganador del '
                        'torneo recibe el premio según la ocupación de la sala.'),
            style: Brand.caption,
          ),
          if (!free) ...[
            const SizedBox(height: 8),
            Text(tr('Seu saldo: ${brl(_balance)}', 'Your balance: ${brl(_balance)}', 'Tu saldo: ${brl(_balance)}'),
                style: Brand.caption),
          ],
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(tr('Cancelar', 'Cancel', 'Cancelar'))),
          TextButton(
            key: const Key('confirmJoinBtn'),
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(free
                ? tr('Entrar grátis', 'Join free', 'Entrar gratis')
                : tr('Entrar e pagar', 'Pay and join', 'Pagar y entrar')),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    if (_balance < table.entryCents) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(tr('Saldo insuficiente. Faça um depósito na Carteira.',
            'Insufficient balance. Make a deposit in your Wallet.',
            'Saldo insuficiente. Haz un depósito en la Billetera.'))));
      return;
    }

    final connection = SocketGameConnection(
      baseUrl: widget.api.baseUrl,
      token: widget.session.accessToken,
      userId: widget.session.userId,
      tableId: table.id,
      maxSeats: table.maxSeats,
      level: table.level, // tournament room → entry fee charged
    );
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => TableScreen(
          connection: connection,
          title: table.name,
          onShareWin: _shareWin, // "Compartilhar vitória" → Facebook + pontos
        ),
      ),
    ).then((_) {
      _reload();
      _fetchBalance();
    });
  }

  /// Opens the Facebook share dialog for the player's win, then claims the
  /// share reward (server grants it once per settled win). Returns the points
  /// awarded, or throws with the server's message.
  Future<int> _shareWin() async {
    final page = '${AppConfig.apiBase}/baixar';
    final quote = Uri.encodeComponent(
        tr('Acabei de vencer um torneio no CAPA CONTEST! Baixe e venha jogar: $page',
            'I just won a tournament on CAPA CONTEST! Download and come play: $page',
            '¡Acabo de ganar un torneo en CAPA CONTEST! Descárgalo y ven a jugar: $page'));
    await launchUrl(
      Uri.parse('https://www.facebook.com/sharer/sharer.php'
          '?u=${Uri.encodeComponent(page)}&quote=$quote'),
      mode: LaunchMode.externalApplication,
    );
    final res = await _pointsApi.claimShareWin(widget.session.accessToken);
    return res;
  }

  @override
  Widget build(BuildContext context) {
    final name = widget.session.displayName;
    return Scaffold(
      appBar: AppBar(
        // Keep the "Mesas" title (test anchor) but as a brand wordmark row.
        title: Text(tr('Mesas', 'Tables', 'Mesas')),
        actions: [
          IconButton(
            key: const Key('rankingsBtn'),
            icon: const Icon(Icons.emoji_events_outlined, color: Brand.gold),
            tooltip: tr('Ranking', 'Leaderboard', 'Clasificación'),
            onPressed: () => Navigator.push(
                context,
                MaterialPageRoute(
                    builder: (_) => RankingsScreen(session: widget.session))),
          ),
          IconButton(key: const Key('reloadBtn'), icon: const Icon(Icons.refresh, color: Brand.textSec), onPressed: _reload),
          const SizedBox(width: 4),
        ],
      ),
      body: Container(
        decoration: const BoxDecoration(
          gradient: Brand.obsidianGrad,
          image: DecorationImage(
            image: AssetImage('assets/environments/env-lobby-obsidian.webp'),
            fit: BoxFit.cover,
            colorFilter: ColorFilter.mode(Color(0x800A0A0B), BlendMode.srcOver),
          ),
        ),
        child: SafeArea(
          top: false,
          child: RefreshIndicator(
            color: Brand.crimson,
            backgroundColor: Brand.surface,
            onRefresh: () async => _reload(),
            child: ListView(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
              children: [
                _Header(name: name, balance: _balance),
                const SizedBox(height: 20),
                _FeaturedCard(onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                        builder: (_) => SoloSetupScreen(session: widget.session)))),
                if (_livePoker) ...[
                  const SizedBox(height: 12),
                  _LivePokerCard(busy: _openingLive, onTap: _openLivePoker),
                ],
                const SizedBox(height: 24),
                SectionHeader(tr('Salas (online)', 'Rooms (online)', 'Salas (en línea)')),
                const SizedBox(height: 12),
                FutureBuilder<List<TableInfo>>(
                  future: _future,
                  builder: (context, snap) {
                    if (snap.connectionState == ConnectionState.waiting) {
                      return const Padding(
                        padding: EdgeInsets.only(top: 40),
                        child: Center(child: CircularProgressIndicator(color: Brand.crimson)),
                      );
                    }
                    if (snap.hasError) {
                      return Padding(
                        padding: const EdgeInsets.only(top: 24),
                        child: Text('${snap.error}', key: const Key('lobbyError'), style: const TextStyle(color: Brand.danger)),
                      );
                    }
                    final tables = snap.data ?? [];
                    return Column(
                      children: [
                        for (final t in tables) ...[
                          _RoomCard(table: t, onOpen: () => _open(t)),
                          const SizedBox(height: 12),
                        ],
                      ],
                    );
                  },
                ),
              ],
            ),
          ),
        ),
      ),
      bottomNavigationBar: _BottomNav(session: widget.session, authApi: widget.authApi),
    );
  }
}

class _Header extends StatelessWidget {
  final String name;
  final int balance;
  const _Header({required this.name, required this.balance});
  @override
  Widget build(BuildContext context) {
    return Row(children: [
      Container(
        width: 44, height: 44,
        decoration: BoxDecoration(
          gradient: Brand.crimsonGrad, shape: BoxShape.circle, boxShadow: Brand.glow(Brand.crimson)),
        child: Center(child: Text(name.isNotEmpty ? name[0].toUpperCase() : 'C',
            style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 18))),
      ),
      const SizedBox(width: 12),
      Expanded(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(name, style: Brand.h3),
          Row(children: [
            const Icon(Icons.workspace_premium, size: 13, color: Brand.gold),
            const SizedBox(width: 4),
            Text(tr('Membro', 'Member', 'Miembro'), style: Brand.micro.copyWith(color: Brand.gold)),
          ]),
        ]),
      ),
      BalancePill(balance),
    ]);
  }
}

class _FeaturedCard extends StatelessWidget {
  final VoidCallback onTap;
  const _FeaturedCard({required this.onTap});
  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(
          gradient: const LinearGradient(
              begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Brand.crimsonDeep, Brand.bg]),
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: Brand.crimson.withValues(alpha: 0.4)),
          boxShadow: Brand.cardShadow,
        ),
        child: Row(children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(tr('JOGAR SOLO', 'PLAY SOLO', 'JUGAR SOLO'), style: Brand.micro.copyWith(color: Brand.gold)),
              const SizedBox(height: 6),
              const Text('Texas Hold’em vs Bots', style: Brand.h2),
              const SizedBox(height: 4),
              Text(tr('Offline, sem espera — jogue agora', 'Offline, no waiting — play now', 'Sin conexión, sin espera — juega ya'),
                  style: Brand.caption),
            ]),
          ),
          const SizedBox(width: 12),
          Container(
            width: 56, height: 56,
            decoration: BoxDecoration(
              color: Brand.bg.withValues(alpha: 0.4), shape: BoxShape.circle, border: Border.all(color: Brand.crimson)),
            child: const Icon(Icons.play_arrow_rounded, color: Colors.white, size: 32),
          ),
        ]),
      ),
    );
  }
}

/// Live poker at the partner (Evenbeter): cash tables and tournaments with
/// real players, paid from the CAPA wallet.
class _LivePokerCard extends StatelessWidget {
  final bool busy;
  final VoidCallback onTap;
  const _LivePokerCard({required this.busy, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      key: const Key('livePokerCard'),
      onTap: busy ? null : onTap,
      padding: const EdgeInsets.all(18),
      child: Row(children: [
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(tr('PÔQUER AO VIVO', 'LIVE POKER', 'PÓKER EN VIVO'), style: Brand.micro.copyWith(color: Brand.gold)),
            const SizedBox(height: 6),
            Text(tr('Mesas e torneios com jogadores reais', 'Tables and tournaments with real players',
                'Mesas y torneos con jugadores reales'), style: Brand.h3),
            const SizedBox(height: 4),
            Text(tr('Usa o saldo da sua carteira', 'Uses your wallet balance', 'Usa el saldo de tu billetera'),
                style: Brand.caption),
          ]),
        ),
        const SizedBox(width: 12),
        busy
            ? const SizedBox(width: 28, height: 28, child: CircularProgressIndicator(strokeWidth: 2.5))
            : const Icon(Icons.open_in_new, color: Brand.gold, size: 28),
      ]),
    );
  }
}

class _RoomCard extends StatelessWidget {
  final TableInfo table;
  final VoidCallback onOpen;
  const _RoomCard({required this.table, required this.onOpen});

  @override
  Widget build(BuildContext context) {
    final full = table.players >= table.maxSeats;
    return GlassCard(
      onTap: onOpen,
      padding: const EdgeInsets.all(14),
      child: Row(children: [
        LevelBadge(table.level),
        const SizedBox(width: 14),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(table.name, style: Brand.h3),
            const SizedBox(height: 3),
            // Keep "Entrada R$ X,XX" text (test anchor).
            Text(tr('Entrada ${table.entryLabel}', 'Entry ${table.entryLabel}', 'Entrada ${table.entryLabel}'),
                style: Brand.caption),
            const SizedBox(height: 8),
            Row(children: [
              FillDots(filled: table.players, total: table.maxSeats),
              const SizedBox(width: 8),
              Text('${table.players}/${table.maxSeats}', style: Brand.micro.copyWith(color: Brand.textSec)),
            ]),
          ]),
        ),
        const SizedBox(width: 10),
        full
            ? Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                decoration: BoxDecoration(color: Brand.surface2, borderRadius: BorderRadius.circular(12)),
                child: Text(tr('CHEIA', 'FULL', 'LLENA'), style: Brand.micro.copyWith(color: Brand.textSec)),
              )
            : const Icon(Icons.chevron_right, color: Brand.textTer),
      ]),
    );
  }
}

class _BottomNav extends StatelessWidget {
  final AuthSession session;
  final AuthApi authApi;
  const _BottomNav({required this.session, required this.authApi});

  @override
  Widget build(BuildContext context) {
    void go(Widget screen) => Navigator.push(context, MaterialPageRoute(builder: (_) => screen));

    Widget item(IconData icon, String label, bool active, VoidCallback? onTap) => Expanded(
          child: InkWell(
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 4),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(icon, size: 22, color: active ? Brand.crimson : Brand.textTer),
                  const SizedBox(height: 3),
                  Text(label, style: Brand.micro.copyWith(color: active ? Brand.crimson : Brand.textTer)),
                ],
              ),
            ),
          ),
        );

    return Container(
      decoration: const BoxDecoration(
        color: Brand.surface,
        border: Border(top: BorderSide(color: Brand.border)),
      ),
      padding: const EdgeInsets.only(top: 8, bottom: 16),
      child: Row(children: [
        item(Icons.grid_view_rounded, tr('Salas', 'Rooms', 'Salas'), true, null),
        item(Icons.emoji_events_outlined, tr('Torneios', 'Tournaments', 'Torneos'), false,
            () => go(TournamentsScreen(session: session, authApi: authApi))),
        item(Icons.account_balance_wallet_outlined, tr('Carteira', 'Wallet', 'Billetera'), false,
            () => go(WalletScreen(session: session, authApi: authApi))),
        item(Icons.person_outline, tr('Perfil', 'Profile', 'Perfil'), false,
            () => go(ProfileScreen(session: session, authApi: authApi))),
      ]),
    );
  }
}
