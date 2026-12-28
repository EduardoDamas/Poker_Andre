import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../api/auth_api.dart';
import '../config.dart';
import '../l10n/l10n.dart';
import '../theme.dart';
import '../widgets/lang_picker.dart';
import '../widgets/premium.dart';
import 'limits_screen.dart';
import 'login_screen.dart';

/// Configurações — local preferences + account actions.
class SettingsScreen extends StatefulWidget {
  /// Needed for the responsible-gaming screen (it reads the player's limits).
  /// Absent when opened from the table, where there is no session at hand.
  final AuthSession? session;
  const SettingsScreen({super.key, this.session});
  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  bool _sound = true;
  bool _haptics = true;
  bool _notifications = true;
  bool _animations = true;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(tr('Configurações', 'Settings', 'Configuración'))),
      body: Container(
        decoration: const BoxDecoration(
          gradient: Brand.obsidianGrad,
          image: DecorationImage(
            image: AssetImage('assets/environments/env-settings.webp'),
            fit: BoxFit.cover,
            colorFilter: ColorFilter.mode(Color(0x990A0A0B), BlendMode.srcOver),
          ),
        ),
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            // Changing language restarts the app from the splash, so it is
            // offered only here (from the profile), not from the table.
            if (widget.session != null) ...[
              _section(tr('Idioma', 'Language', 'Idioma')),
              const Align(alignment: Alignment.centerLeft, child: LangPicker()),
              const SizedBox(height: 16),
            ],
            _section(tr('Jogo', 'Game', 'Juego')),
            _toggle(tr('Som', 'Sound', 'Sonido'), _sound, (v) => setState(() => _sound = v)),
            _toggle(tr('Vibração', 'Vibration', 'Vibración'), _haptics, (v) => setState(() => _haptics = v)),
            _toggle(tr('Animações', 'Animations', 'Animaciones'), _animations, (v) => setState(() => _animations = v)),
            const SizedBox(height: 16),
            _section(tr('Notificações', 'Notifications', 'Notificaciones')),
            _toggle('Push', _notifications, (v) => setState(() => _notifications = v)),
            const SizedBox(height: 16),
            _section(tr('Jogo responsável', 'Responsible gaming', 'Juego responsable')),
            _link(tr('Regulamento dos torneios', 'Tournament rules', 'Reglamento de los torneos'), Icons.gavel_outlined,
                url: '${AppConfig.apiBase}/legal/regulamento?lang=${L10n.current.code}'),
            _link(tr('Autoexclusão e limites', 'Self-exclusion and limits', 'Autoexclusión y límites'), Icons.block_outlined, onTap: () {
              final session = widget.session;
              if (session == null) {
                _info(
                    tr('Autoexclusão e limites', 'Self-exclusion and limits', 'Autoexclusión y límites'),
                    tr('Abra pelo Perfil → Configurações para definir seus limites de depósito '
                            'ou ativar a autoexclusão.',
                        'Open Profile → Settings to set your deposit limits '
                            'or turn on self-exclusion.',
                        'Abre Perfil → Configuración para definir tus límites de depósito '
                            'o activar la autoexclusión.'));
                return;
              }
              Navigator.push(context,
                  MaterialPageRoute(builder: (_) => LimitsScreen(session: session)));
            }),
            const SizedBox(height: 16),
            _section(tr('Sobre', 'About', 'Acerca de')),
            _link(tr('Termos de uso', 'Terms of use', 'Términos de uso'), Icons.description_outlined,
                url: '${AppConfig.apiBase}/legal/termos?lang=${L10n.current.code}'),
            _link(tr('Privacidade', 'Privacy', 'Privacidad'), Icons.lock_outline,
                url: '${AppConfig.apiBase}/legal/privacidade?lang=${L10n.current.code}'),
            _link(tr('Versão ${AppConfig.appVersion}', 'Version ${AppConfig.appVersion}', 'Versión ${AppConfig.appVersion}'), Icons.info_outline),
            const SizedBox(height: 24),
            GradientButton(tr('Sair da conta', 'Log out', 'Cerrar sesión'),
                key: const Key('logoutBtn'),
                variant: BtnVariant.danger,
                icon: Icons.logout,
                onPressed: () => logOut(context)),
          ],
        ),
      ),
    );
  }

  Widget _section(String title) => Padding(
        padding: const EdgeInsets.only(bottom: 8, top: 4),
        child: Text(title.toUpperCase(), style: Brand.micro),
      );

  Widget _toggle(String label, bool value, ValueChanged<bool> onChanged) => Container(
        margin: const EdgeInsets.only(bottom: 8),
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
        decoration: BoxDecoration(color: Brand.surface, borderRadius: BorderRadius.circular(14), border: Border.all(color: Brand.border)),
        child: Row(children: [
          Expanded(child: Text(label, style: Brand.label)),
          Switch(value: value, onChanged: onChanged, activeThumbColor: Colors.white, activeTrackColor: Brand.crimson),
        ]),
      );

  Future<void> _openUrl(String url) async {
    final ok = await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
    if (!ok && mounted) {
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(tr('Não foi possível abrir o link.', 'Could not open the link.', 'No se pudo abrir el enlace.'))));
    }
  }

  void _info(String title, String body) => showDialog(
        context: context,
        builder: (ctx) => AlertDialog(
          backgroundColor: Brand.surface,
          title: Text(title, style: Brand.h3),
          content: Text(body, style: Brand.body),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: Text(tr('Entendi', 'Got it', 'Entendido'))),
          ],
        ),
      );

  Widget _link(String label, IconData icon, {String? url, VoidCallback? onTap}) => Container(
        margin: const EdgeInsets.only(bottom: 8),
        child: Material(
          color: Brand.surface,
          borderRadius: BorderRadius.circular(14),
          child: InkWell(
            borderRadius: BorderRadius.circular(14),
            onTap: onTap ?? (url != null ? () => _openUrl(url) : null),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
              decoration: BoxDecoration(borderRadius: BorderRadius.circular(14), border: Border.all(color: Brand.border)),
              child: Row(children: [
                Icon(icon, size: 20, color: Brand.textSec),
                const SizedBox(width: 12),
                Expanded(child: Text(label, style: Brand.label)),
                const Icon(Icons.chevron_right, color: Brand.textTer, size: 20),
              ]),
            ),
          ),
        ),
      );
}
