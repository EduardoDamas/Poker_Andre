import 'package:flutter/material.dart';
import '../api/auth_api.dart';
import '../api/limits_api.dart';
import '../format.dart';
import '../l10n/l10n.dart';
import '../theme.dart';
import '../widgets/premium.dart';

/// Jogo responsável — the player's own deposit ceilings and self-exclusion.
///
/// Lowering a ceiling takes effect immediately; raising one waits 24h, so the
/// screen shows any pending change and when it lands.
class LimitsScreen extends StatefulWidget {
  final AuthSession session;
  final LimitsApi limitsApi;
  LimitsScreen({super.key, required this.session, LimitsApi? limitsApi})
      : limitsApi = limitsApi ?? LimitsApi();

  @override
  State<LimitsScreen> createState() => _LimitsScreenState();
}

class _LimitsScreenState extends State<LimitsScreen> {
  PlayerLimits? _limits;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _error = null);
    try {
      final l = await widget.limitsApi.fetch(widget.session.accessToken);
      if (!mounted) return;
      setState(() => _limits = l);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = '$e');
    }
  }

  Future<void> _run(Future<PlayerLimits> Function() action, String done) async {
    setState(() => _busy = true);
    try {
      final l = await action();
      if (!mounted) return;
      setState(() => _limits = l);
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(done)));
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _editLimit(String title, String window, int? current) async {
    final ctrl = TextEditingController(
        text: current == null ? '' : (current / 100).toStringAsFixed(2).replaceAll('.', ','));
    final result = await showDialog<Object?>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: Brand.surface,
        title: Text(title, style: Brand.h3),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(
            controller: ctrl,
            autofocus: true,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            style: Brand.money,
            decoration: InputDecoration(
                labelText: tr('Valor em R\$', 'Amount in R\$', 'Monto en R\$'), hintText: '500,00'),
          ),
          const SizedBox(height: 10),
          Text(
            tr('Reduzir vale na hora. Aumentar só passa a valer 24 horas depois.',
                'Lowering takes effect now. Raising only takes effect 24 hours later.',
                'Reducir vale al instante. Aumentar solo vale 24 horas después.'),
            style: Brand.micro,
          ),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: Text(tr('Cancelar', 'Cancel', 'Cancelar'))),
          if (current != null)
            TextButton(
              onPressed: () => Navigator.pop(ctx, _remove),
              child: Text(tr('Remover limite', 'Remove limit', 'Quitar límite')),
            ),
          TextButton(
            onPressed: () {
              final raw = ctrl.text.trim().replaceAll('.', '').replaceAll(',', '.');
              final reais = double.tryParse(raw);
              if (reais == null || reais <= 0) return;
              Navigator.pop(ctx, (reais * 100).round());
            },
            child: Text(tr('Salvar', 'Save', 'Guardar')),
          ),
        ],
      ),
    );
    // null = dialog dismissed (do nothing); _remove = clear the limit.
    if (!mounted || result == null) return;
    final cents = identical(result, _remove) ? null : result as int;
    await _run(
      () => widget.limitsApi.save(
        widget.session.accessToken,
        dailyCents: window == 'daily' ? cents : keepLimit,
        weeklyCents: window == 'weekly' ? cents : keepLimit,
        monthlyCents: window == 'monthly' ? cents : keepLimit,
      ),
      cents == null
          ? tr('Limite removido.', 'Limit removed.', 'Límite eliminado.')
          : tr('Limite salvo.', 'Limit saved.', 'Límite guardado.'),
    );
  }

  Future<void> _selfExclude() async {
    final days = await showDialog<int?>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: Brand.surface,
        title: Text(tr('Autoexclusão', 'Self-exclusion', 'Autoexclusión'), style: Brand.h3),
        content: Text(
          tr(
              'Durante a pausa você não poderá depositar nem entrar em mesas a dinheiro. '
                  'Não é possível encurtar o período depois de confirmado.',
              'During the break you cannot deposit or join real-money tables. '
                  'The period cannot be shortened once confirmed.',
              'Durante la pausa no podrás depositar ni entrar en mesas con dinero. '
                  'No es posible acortar el período una vez confirmado.'),
          style: Brand.body,
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: Text(tr('Cancelar', 'Cancel', 'Cancelar'))),
          TextButton(onPressed: () => Navigator.pop(ctx, 7), child: Text(tr('7 dias', '7 days', '7 días'))),
          TextButton(onPressed: () => Navigator.pop(ctx, 30), child: Text(tr('30 dias', '30 days', '30 días'))),
          TextButton(onPressed: () => Navigator.pop(ctx, 90), child: Text(tr('90 dias', '90 days', '90 días'))),
        ],
      ),
    );
    if (days == null || !mounted) return;
    await _run(
      () => widget.limitsApi.selfExclude(widget.session.accessToken, days),
      tr('Autoexclusão ativada por $days dias.', 'Self-exclusion active for $days days.',
          'Autoexclusión activada por $days días.'),
    );
  }

  @override
  Widget build(BuildContext context) {
    final l = _limits;
    return Scaffold(
      appBar: AppBar(
          title: Text(tr('Autoexclusão e limites', 'Self-exclusion & limits', 'Autoexclusión y límites'))),
      body: Container(
        decoration: const BoxDecoration(gradient: Brand.obsidianGrad),
        child: _error != null
            ? Center(child: Padding(padding: const EdgeInsets.all(24), child: Text(_error!, style: Brand.body)))
            : l == null
                ? const Center(child: CircularProgressIndicator(color: Brand.crimson))
                : RefreshIndicator(
                    color: Brand.crimson,
                    backgroundColor: Brand.surface,
                    onRefresh: _load,
                    child: ListView(
                      padding: const EdgeInsets.all(20),
                      children: [
                        Text(
                          tr(
                              'Defina quanto você pode depositar em cada período. '
                                  'É você quem decide, e vale para a sua conta.',
                              'Set how much you can deposit in each period. '
                                  'You decide, and it applies to your account.',
                              'Define cuánto puedes depositar en cada período. '
                                  'Tú decides, y se aplica a tu cuenta.'),
                          style: Brand.body,
                        ),
                        const SizedBox(height: 16),
                        if (l.selfExcluded) _excludedBanner(l),
                        if (l.hasPending) _pendingBanner(l),
                        _limitTile(tr('Limite diário', 'Daily limit', 'Límite diario'), 'daily', l.dailyCents, l.usedDailyCents),
                        _limitTile(tr('Limite semanal', 'Weekly limit', 'Límite semanal'), 'weekly', l.weeklyCents, l.usedWeeklyCents),
                        _limitTile(tr('Limite mensal', 'Monthly limit', 'Límite mensual'), 'monthly', l.monthlyCents, l.usedMonthlyCents),
                        const SizedBox(height: 24),
                        Text(tr('PAUSA', 'BREAK', 'PAUSA'), style: Brand.micro),
                        const SizedBox(height: 8),
                        if (!l.selfExcluded)
                          GradientButton(tr('Ativar autoexclusão', 'Turn on self-exclusion', 'Activar autoexclusión'),
                              variant: BtnVariant.danger,
                              icon: Icons.block_outlined,
                              onPressed: _busy ? null : _selfExclude),
                        const SizedBox(height: 16),
                        Text(
                          tr(
                              'Se precisar de ajuda com jogo compulsivo, procure apoio profissional. '
                                  'Jogue com responsabilidade: maiores de 18 anos.',
                              'If you need help with compulsive gambling, seek professional support. '
                                  'Play responsibly: 18+ only.',
                              'Si necesitas ayuda con el juego compulsivo, busca apoyo profesional. '
                                  'Juega con responsabilidad: solo mayores de 18 años.'),
                          style: Brand.micro,
                        ),
                      ],
                    ),
                  ),
      ),
    );
  }

  Widget _excludedBanner(PlayerLimits l) => Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: Brand.surface,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: Brand.danger),
        ),
        child: Row(children: [
          const Icon(Icons.block_outlined, color: Brand.danger, size: 20),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              tr(
                  'Autoexclusão ativa até ${_date(l.selfExcludedUntil!)}. '
                      'Depósitos e mesas a dinheiro estão bloqueados.',
                  'Self-exclusion active until ${_date(l.selfExcludedUntil!)}. '
                      'Deposits and real-money tables are blocked.',
                  'Autoexclusión activa hasta el ${_date(l.selfExcludedUntil!)}. '
                      'Los depósitos y las mesas con dinero están bloqueados.'),
              style: Brand.caption,
            ),
          ),
        ]),
      );

  Widget _pendingBanner(PlayerLimits l) => Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: Brand.surface,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: Brand.gold),
        ),
        child: Row(children: [
          const Icon(Icons.schedule, color: Brand.gold, size: 20),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              tr(
                  'Aumento solicitado. Passa a valer em ${_date(l.pendingEffectiveAt!)} às '
                      '${_time(l.pendingEffectiveAt!)}. Até lá vale o limite atual.',
                  'Increase requested. It takes effect on ${_date(l.pendingEffectiveAt!)} at '
                      '${_time(l.pendingEffectiveAt!)}. Until then the current limit applies.',
                  'Aumento solicitado. Entra en vigor el ${_date(l.pendingEffectiveAt!)} a las '
                      '${_time(l.pendingEffectiveAt!)}. Hasta entonces vale el límite actual.'),
              style: Brand.caption,
            ),
          ),
        ]),
      );

  Widget _limitTile(String title, String window, int? cents, int used) => Container(
        margin: const EdgeInsets.only(bottom: 8),
        child: Material(
          color: Brand.surface,
          borderRadius: BorderRadius.circular(14),
          child: InkWell(
            borderRadius: BorderRadius.circular(14),
            onTap: _busy ? null : () => _editLimit(title, window, cents),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
              decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(14), border: Border.all(color: Brand.border)),
              child: Row(children: [
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(title, style: Brand.label),
                    const SizedBox(height: 3),
                    Text(
                      cents == null
                          ? tr('Sem limite · já depositado: ${brl(used)}',
                              'No limit · deposited so far: ${brl(used)}',
                              'Sin límite · ya depositado: ${brl(used)}')
                          : tr('${brl(cents)} · já usado: ${brl(used)}',
                              '${brl(cents)} · used so far: ${brl(used)}',
                              '${brl(cents)} · ya usado: ${brl(used)}'),
                      style: Brand.micro,
                    ),
                  ]),
                ),
                Text(
                    cents == null
                        ? tr('Definir', 'Set', 'Definir')
                        : tr('Alterar', 'Change', 'Cambiar'),
                    style: Brand.micro.copyWith(color: Brand.gold)),
                const Icon(Icons.chevron_right, color: Brand.textTer, size: 20),
              ]),
            ),
          ),
        ),
      );

  String _date(DateTime d) =>
      '${d.day.toString().padLeft(2, '0')}/${d.month.toString().padLeft(2, '0')}/${d.year}';
  String _time(DateTime d) =>
      '${d.hour.toString().padLeft(2, '0')}:${d.minute.toString().padLeft(2, '0')}';
}

/// "Remover limite" pops this, so a dismissed dialog (null) is never mistaken
/// for a request to clear the player's limit.
const Object _remove = Object();
