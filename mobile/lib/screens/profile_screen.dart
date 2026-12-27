import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';
import '../api/auth_api.dart';
import '../api/points_api.dart';
import '../config.dart';
import '../theme.dart';
import '../format.dart';
import '../l10n/l10n.dart';
import '../widgets/premium.dart';
import 'points_screen.dart';
import 'login_screen.dart';
import 'settings_screen.dart';

/// Perfil — player identity, stats, and account actions.
class ProfileScreen extends StatefulWidget {
  final AuthSession session;
  final AuthApi authApi;
  ProfileScreen({super.key, required this.session, AuthApi? authApi}) : authApi = authApi ?? AuthApi();

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  Map<String, dynamic> _me = {};
  final _pointsApi = PointsApi();
  PointsStatus? _points;
  ({String code, int invited})? _referral;

  @override
  void initState() {
    super.initState();
    widget.authApi.fetchMe(widget.session.accessToken).then((m) {
      if (mounted) setState(() => _me = m);
    });
    _loadPoints();
    widget.authApi.fetchReferral(widget.session.accessToken).then((r) {
      if (mounted) setState(() => _referral = r);
    }).catchError((_) {
      // The card stays hidden if the code can't be read right now.
    });
  }

  Future<void> _loadPoints() async {
    try {
      final p = await _pointsApi.fetchStatus(widget.session.accessToken);
      if (mounted) setState(() => _points = p);
    } catch (_) {
      // Points stay hidden if the endpoint is unreachable.
    }
  }

  String _fmtPts(int n) =>
      n.toString().replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (m) => '.');

  String _maskPhone(String p) => p.length < 6 ? p : '${p.substring(0, p.length - 4).replaceAll(RegExp(r'\d'), '•')}${p.substring(p.length - 4)}';

  @override
  Widget build(BuildContext context) {
    final name = _me['displayName']?.toString() ?? widget.session.displayName;
    final phone = _me['phone']?.toString() ?? '';
    final balance = int.tryParse('${_me['balanceCents']}') ?? 0;
    final status = _me['status']?.toString() ?? 'ACTIVE';

    return Scaffold(
      appBar: AppBar(
        title: Text(tr('Perfil', 'Profile', 'Perfil')),
        actions: [
          IconButton(
            icon: const Icon(Icons.settings_outlined, color: Brand.textSec),
            onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => SettingsScreen(session: widget.session))),
          ),
        ],
      ),
      body: Container(
        decoration: const BoxDecoration(
          gradient: Brand.obsidianGrad,
          image: DecorationImage(
            image: AssetImage('assets/environments/env-profile.webp'),
            fit: BoxFit.cover,
            colorFilter: ColorFilter.mode(Color(0x990A0A0B), BlendMode.srcOver),
          ),
        ),
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            const SizedBox(height: 12),
            Center(
              child: Container(
                width: 92, height: 92,
                decoration: BoxDecoration(
                  gradient: Brand.crimsonGrad, shape: BoxShape.circle,
                  border: Border.all(color: Brand.gold, width: 2), boxShadow: Brand.glow(Brand.crimson)),
                child: Center(child: Text(name.isNotEmpty ? name[0].toUpperCase() : 'C',
                    style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 36))),
              ),
            ),
            const SizedBox(height: 14),
            Center(child: Text(name, style: Brand.h1)),
            const SizedBox(height: 4),
            Center(child: Text(_maskPhone(phone), style: Brand.caption)),
            const SizedBox(height: 8),
            Center(
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                decoration: BoxDecoration(gradient: Brand.goldGrad, borderRadius: BorderRadius.circular(999)),
                child: Row(mainAxisSize: MainAxisSize.min, children: [
                  const Icon(Icons.workspace_premium, size: 14, color: Brand.onGold),
                  const SizedBox(width: 5),
                  Text(tr('Membro', 'Member', 'Miembro'),
                      style: const TextStyle(color: Brand.onGold, fontWeight: FontWeight.w700, fontSize: 12)),
                ]),
              ),
            ),
            const SizedBox(height: 24),
            Row(children: [
              Expanded(child: _stat(tr('Saldo', 'Balance', 'Saldo'), brl(balance))),
              const SizedBox(width: 12),
              Expanded(child: _stat(tr('Status', 'Status', 'Estado'),
                  status == 'ACTIVE' ? tr('Ativo', 'Active', 'Activo') : status)),
            ]),
            const SizedBox(height: 12),
            if (_referral != null) ...[
              _InviteCard(code: _referral!.code, invited: _referral!.invited),
              const SizedBox(height: 12),
            ],
            Row(children: [
              Expanded(child: _stat(tr('Mãos', 'Hands', 'Manos'), '—')),
              const SizedBox(width: 12),
              Expanded(child: _stat(tr('Vitórias', 'Wins', 'Victorias'), '—')),
            ]),
            if (_points != null) ...[
              const SizedBox(height: 12),
              Row(children: [
                Expanded(child: _stat(tr('Pontos grátis', 'Free points', 'Puntos gratis'), _fmtPts(_points!.freePoints))),
                const SizedBox(width: 12),
                Expanded(child: _stat(tr('Pontos pagos', 'Paid points', 'Puntos pagados'), _fmtPts(_points!.paidPoints))),
              ]),
              const SizedBox(height: 12),
              GlassCard(
                padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 14),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    const Icon(Icons.local_fire_department, size: 18, color: Brand.gold),
                    const SizedBox(width: 6),
                    Text(
                        tr('Sequência: ${_points!.streakDays} dia(s)', 'Streak: ${_points!.streakDays} day(s)',
                            'Racha: ${_points!.streakDays} día(s)'),
                        style: Brand.label),
                    const Spacer(),
                    if (_points!.todaySpin != null)
                      Text(
                          _points!.todaySpin!.paidPoints > 0
                              ? tr('Hoje: +${_points!.todaySpin!.paidPoints} pagos',
                                  'Today: +${_points!.todaySpin!.paidPoints} paid',
                                  'Hoy: +${_points!.todaySpin!.paidPoints} pagados')
                              : tr('Hoje: +${_fmtPts(_points!.todaySpin!.freePoints)} grátis',
                                  'Today: +${_fmtPts(_points!.todaySpin!.freePoints)} free',
                                  'Hoy: +${_fmtPts(_points!.todaySpin!.freePoints)} gratis'),
                          style: Brand.micro.copyWith(color: Brand.champagne)),
                  ]),
                  if (_points!.nextMilestone != null) ...[
                    const SizedBox(height: 6),
                    Text(
                      _nextReward(_points!.nextMilestone!),
                      style: Brand.micro,
                    ),
                  ],
                ]),
              ),
              const SizedBox(height: 12),
              GradientButton(tr('Pontos e Roleta Diária', 'Points & Daily Wheel', 'Puntos y Ruleta Diaria'),
                  icon: Icons.casino_outlined, variant: BtnVariant.gold, onPressed: () async {
                await Navigator.push(
                    context,
                    MaterialPageRoute(
                        builder: (_) => PointsScreen(session: widget.session)));
                _loadPoints();
              }),
            ],
            const SizedBox(height: 24),
            GradientButton(tr('Sair', 'Log out', 'Cerrar sesión'),
                key: const Key('logoutBtn'),
                variant: BtnVariant.glass,
                icon: Icons.logout,
                onPressed: () => logOut(context)),
          ],
        ),
      ),
    );
  }

  String _nextReward(PointsMilestone m) {
    final paid = m.paidPoints > 0;
    final n = _fmtPts(paid ? m.paidPoints : m.freePoints);
    return tr(
      'Próxima recompensa: ${m.days} dias → $n ${paid ? 'pontos pagos' : 'pontos grátis'}',
      'Next reward: ${m.days} days → $n ${paid ? 'paid points' : 'free points'}',
      'Próxima recompensa: ${m.days} días → $n ${paid ? 'puntos pagados' : 'puntos gratis'}',
    );
  }

  Widget _stat(String label, String value) => GlassCard(
        padding: const EdgeInsets.symmetric(vertical: 16, horizontal: 12),
        child: Column(children: [
          Text(value, style: Brand.h3),
          const SizedBox(height: 4),
          Text(label, style: Brand.micro),
        ]),
      );
}

/// The player's own code to invite friends (client, 2026-10-14): copy it, or
/// send the invitation straight to WhatsApp with the code and the link.
class _InviteCard extends StatelessWidget {
  final String code;
  final int invited;
  const _InviteCard({required this.code, required this.invited});

  String get _message => tr(
      'Vem jogar no CAPA CONTEST comigo! Torneios de Poker valendo prêmio. '
          'Use meu código $code no cadastro. Assinando um plano, você começa os torneios pagos com mais fichas. '
          'Baixe o app: ${AppConfig.apiBase}/baixar — ou jogue no navegador: ${AppConfig.apiBase}/jogar/',
      'Come play CAPA CONTEST with me! Poker tournaments with real prizes. '
          'Use my code $code when you sign up. With a subscription plan you start paid tournaments with more chips. '
          'Get the app: ${AppConfig.apiBase}/baixar — or play in your browser: ${AppConfig.apiBase}/jogar/',
      '¡Ven a jugar CAPA CONTEST conmigo! Torneos de Póker con premios. '
          'Usa mi código $code al registrarte. Con un plan de suscripción empiezas los torneos pagados con más fichas. '
          'Descarga la app: ${AppConfig.apiBase}/baixar — o juega en el navegador: ${AppConfig.apiBase}/jogar/');

  Future<void> _whatsApp(BuildContext context) async {
    final uri = Uri.parse('https://wa.me/?text=${Uri.encodeComponent(_message)}');
    var ok = false;
    try {
      ok = await launchUrl(uri, mode: LaunchMode.externalApplication);
    } catch (_) {}
    if (!ok && context.mounted) {
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(tr('Não foi possível abrir o WhatsApp.',
              'Could not open WhatsApp.', 'No se pudo abrir WhatsApp.'))));
    }
  }

  Future<void> _copy(BuildContext context) async {
    await Clipboard.setData(ClipboardData(text: code));
    if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(tr('Código $code copiado.', 'Code $code copied.', 'Código $code copiado.'))));
    }
  }

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          const Icon(Icons.card_giftcard, size: 18, color: Brand.gold),
          const SizedBox(width: 6),
          Expanded(child: Text(tr('Convide amigos', 'Invite friends', 'Invita a amigos'), style: Brand.label, overflow: TextOverflow.ellipsis)),
          const SizedBox(width: 8),
          Flexible(
            child: Text(
              invited == 0
                  ? tr('Nenhum amigo ainda', 'No friends yet', 'Ningún amigo aún')
                  : invited == 1
                      ? tr('1 amigo cadastrado', '1 friend signed up', '1 amigo registrado')
                      : tr('$invited amigos cadastrados', '$invited friends signed up', '$invited amigos registrados'),
              key: const Key('invitedCount'),
              overflow: TextOverflow.ellipsis,
              style: Brand.micro.copyWith(color: Brand.champagne),
            ),
          ),
        ]),
        const SizedBox(height: 10),
        Row(children: [
          Text(tr('Seu código', 'Your code', 'Tu código'), style: Brand.micro),
          const SizedBox(width: 10),
          Expanded(
            child: FittedBox(
              fit: BoxFit.scaleDown,
              alignment: Alignment.centerLeft,
              child: SelectableText(code,
                  key: const Key('myReferralCode'),
                  style: Brand.h2.copyWith(color: Brand.gold, letterSpacing: 2)),
            ),
          ),
          IconButton(
            key: const Key('copyCode'),
            tooltip: tr('Copiar código', 'Copy code', 'Copiar código'),
            icon: const Icon(Icons.copy, color: Brand.textSec, size: 20),
            onPressed: () => _copy(context),
          ),
        ]),
        const SizedBox(height: 6),
        Text(
            tr('Quem se cadastrar com o seu código fica vinculado a você.',
                'Anyone who signs up with your code is linked to you.',
                'Quien se registre con tu código queda vinculado a ti.'),
            style: Brand.micro),
        const SizedBox(height: 12),
        GradientButton(tr('Convidar no WhatsApp', 'Invite on WhatsApp', 'Invitar por WhatsApp'),
            key: const Key('inviteWhatsApp'),
            icon: Icons.chat,
            variant: BtnVariant.gold,
            onPressed: () => _whatsApp(context)),
      ]),
    );
  }
}
