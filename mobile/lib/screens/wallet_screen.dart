import 'package:flutter/material.dart';
import '../api/auth_api.dart';
import '../theme.dart';
import '../format.dart';
import '../l10n/l10n.dart';
import '../util/payment_link.dart';
import '../widgets/premium.dart';

/// Carteira — balance + Pix deposit/withdraw entry points (Phase 1: manual).
class WalletScreen extends StatefulWidget {
  final AuthSession session;
  final AuthApi authApi;
  WalletScreen({super.key, required this.session, AuthApi? authApi}) : authApi = authApi ?? AuthApi();

  @override
  State<WalletScreen> createState() => _WalletScreenState();
}

class _WalletScreenState extends State<WalletScreen> {
  int _balance = 0;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    widget.authApi.fetchBalance(widget.session.accessToken).then((b) {
      if (mounted) setState(() { _balance = b; _loading = false; });
    });
  }

  void _toast(String msg) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg)));
  }

  Future<void> _refreshBalance() async {
    final b = await widget.authApi.fetchBalance(widget.session.accessToken);
    if (mounted) setState(() => _balance = b);
  }

  // Ask for an amount in BRL, returns cents (or null if cancelled).
  Future<int?> _askAmountCents(String title) async {
    final ctrl = TextEditingController();
    return showDialog<int>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: Brand.surface,
        title: Text(title, style: Brand.h3),
        content: TextField(
          controller: ctrl,
          autofocus: true,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          style: Brand.money,
          decoration: InputDecoration(
              labelText: tr('Valor em R\$', 'Amount in R\$', 'Monto en R\$'), hintText: '50,00'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: Text(tr('Cancelar', 'Cancel', 'Cancelar'))),
          TextButton(
            onPressed: () {
              final raw = ctrl.text.trim().replaceAll('.', '').replaceAll(',', '.');
              final reais = double.tryParse(raw);
              Navigator.pop(ctx, reais == null ? null : (reais * 100).round());
            },
            child: Text(tr('Confirmar', 'Confirm', 'Confirmar')),
          ),
        ],
      ),
    );
  }

  Future<void> _deposit() async {
    final cents = await _askAmountCents(tr('Depositar', 'Deposit', 'Depositar'));
    if (cents == null || cents <= 0) return;
    try {
      // Mint a hosted checkout link and open it; the wallet is credited
      // automatically once the payment is confirmed (gateway webhook).
      final url = await widget.authApi.createCardDeposit(widget.session.accessToken, cents);
      if (!mounted) return;
      final ok = await openPaymentPage(context, url, title: tr('Depósito ${brl(cents)}', 'Deposit ${brl(cents)}', 'Depósito ${brl(cents)}'));
      if (!ok) {
        _toast(tr('Não foi possível abrir a página de pagamento.', 'Could not open the payment page.',
            'No se pudo abrir la página de pago.'));
        return;
      }
      _toast(tr('Após concluir o pagamento, seu saldo é creditado automaticamente.',
          'Once the payment is complete, your balance is credited automatically.',
          'Al completar el pago, tu saldo se acredita automáticamente.'));
    } catch (e) {
      _toast('$e');
    }
  }

  Future<void> _withdraw() async {
    final cents = await _askAmountCents(tr('Sacar via Pix', 'Withdraw via Pix', 'Retirar vía Pix'));
    if (cents == null || cents <= 0) return;
    if (!mounted) return;
    final keyCtrl = TextEditingController();
    final pixKey = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: Brand.surface,
        title: Text(tr('Chave Pix para recebimento', 'Pix key to receive', 'Clave Pix para recibir'), style: Brand.h3),
        content: TextField(
          controller: keyCtrl,
          autofocus: true,
          style: Brand.label,
          decoration: InputDecoration(
              labelText: tr('Chave Pix (CPF, e-mail, telefone…)', 'Pix key (CPF, email, phone…)',
                  'Clave Pix (CPF, e-mail, teléfono…)')),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: Text(tr('Cancelar', 'Cancel', 'Cancelar'))),
          TextButton(onPressed: () => Navigator.pop(ctx, keyCtrl.text.trim()), child: Text(tr('Solicitar', 'Request', 'Solicitar'))),
        ],
      ),
    );
    if (pixKey == null || pixKey.isEmpty) return;
    try {
      await widget.authApi.requestWithdrawal(widget.session.accessToken, cents, pixKey);
      await _refreshBalance();
      _toast(tr('Saque solicitado! O administrador fará o Pix manualmente.',
          'Withdrawal requested! The administrator will send the Pix manually.',
          '¡Retiro solicitado! El administrador hará el Pix manualmente.'));
    } catch (e) {
      _toast('$e');
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(tr('Carteira', 'Wallet', 'Billetera'))),
      body: Container(
        decoration: const BoxDecoration(gradient: Brand.obsidianGrad),
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            const SizedBox(height: 12),
            Center(child: Text(tr('Saldo', 'Balance', 'Saldo'), style: Brand.micro)),
            const SizedBox(height: 8),
            Center(
              child: _loading
                  ? const SizedBox(height: 40, child: Center(child: CircularProgressIndicator(color: Brand.gold)))
                  : Row(mainAxisSize: MainAxisSize.min, children: [
                      Container(
                        width: 26, height: 26,
                        decoration: const BoxDecoration(gradient: Brand.goldGrad, shape: BoxShape.circle),
                        child: const Center(child: Text(r'$', style: TextStyle(color: Brand.onGold, fontWeight: FontWeight.w800))),
                      ),
                      const SizedBox(width: 10),
                      Text(brl(_balance), style: Brand.display.copyWith(color: Brand.gold)),
                    ]),
            ),
            const SizedBox(height: 24),
            Row(children: [
              Expanded(child: GradientButton(tr('Depositar', 'Deposit', 'Depositar'), icon: Icons.south, variant: BtnVariant.gold, onPressed: _deposit)),
              const SizedBox(width: 12),
              Expanded(child: GradientButton(tr('Sacar', 'Withdraw', 'Retirar'), icon: Icons.north, variant: BtnVariant.glass, onPressed: _withdraw)),
            ]),
            const SizedBox(height: 28),
            SectionHeader(tr('Transações', 'Transactions', 'Transacciones')),
            const SizedBox(height: 12),
            GlassCard(
              child: Column(children: [
                _tx(Icons.emoji_events, tr('Saldo inicial', 'Starting balance', 'Saldo inicial'), brl(_balance), Brand.success),
                const Divider(color: Brand.border, height: 24),
                Text(tr('Histórico completo em breve.', 'Full history coming soon.', 'Historial completo pronto.'),
                    style: Brand.caption),
              ]),
            ),
            const SizedBox(height: 16),
            Text(
                tr(
                    'Depósitos com cartão são creditados automaticamente. Saques via Pix '
                        'são processados pelo administrador.',
                    'Card deposits are credited automatically. Pix withdrawals '
                        'are processed by the administrator.',
                    'Los depósitos con tarjeta se acreditan automáticamente. Los retiros vía Pix '
                        'los procesa el administrador.'),
                style: Brand.caption),
          ],
        ),
      ),
    );
  }

  Widget _tx(IconData icon, String label, String amount, Color color) => Row(children: [
        Icon(icon, color: color, size: 20),
        const SizedBox(width: 12),
        Expanded(child: Text(label, style: Brand.label)),
        Text(amount, style: Brand.money.copyWith(color: color, fontSize: 15)),
      ]);
}
