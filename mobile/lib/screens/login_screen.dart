import 'package:flutter/material.dart';
import '../api/auth_api.dart';
import '../api/tables_api.dart';
import '../l10n/l10n.dart';
import '../theme.dart';
import '../widgets/lang_picker.dart';
import '../widgets/premium.dart';
import 'forgot_password_screen.dart';
import 'lobby_screen.dart';
import 'register_screen.dart';
import 'solo_setup_screen.dart';

/// "Sair": forget the session saved on this device and go back to the login,
/// with nothing behind it to go back to.
Future<void> logOut(BuildContext context) async {
  final api = AuthApi();
  await api.logout();
  if (!context.mounted) return;
  Navigator.of(context).pushAndRemoveUntil(
    MaterialPageRoute(builder: (_) => LoginScreen(api: api)),
    (_) => false,
  );
}

/// Phone + password login. (OTP login remains available in the API for later.)
class LoginScreen extends StatefulWidget {
  final AuthApi api;
  final TablesApi? tablesApi;
  final String initialPhone;
  const LoginScreen({super.key, required this.api, this.tablesApi, this.initialPhone = ''});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _phone = TextEditingController();
  final _password = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _phone.text = widget.initialPhone;
  }

  Future<void> _login() async {
    final phone = _phone.text.trim();
    final password = _password.text;
    if (phone.isEmpty || password.isEmpty) {
      setState(() => _error = tr('Informe telefone e senha.', 'Enter your phone and password.', 'Ingresa tu teléfono y contraseña.'));
      return;
    }
    setState(() { _busy = true; _error = null; });
    try {
      final session = await widget.api.login(phone, password);
      if (!mounted) return;
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(
            builder: (_) => LobbyScreen(session: session, api: widget.tablesApi, authApi: widget.api)),
      );
    } on AuthException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Container(
        decoration: const BoxDecoration(gradient: Brand.obsidianGrad),
        child: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(28),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Center(child: LangPicker()),
                  const SizedBox(height: 20),
                  Image.asset('assets/brand/logo-symbol.png',
                      height: 104,
                      filterQuality: FilterQuality.high,
                      errorBuilder: (_, _, _) => const SizedBox(height: 8)),
                  const SizedBox(height: 14),
                  const _Wordmark(),
                  const SizedBox(height: 10),
                  Text(tr('Torneios Digitais de Cartas e Tabuleiro', 'Digital Card and Board Game Tournaments', 'Torneos Digitales de Cartas y Tablero'),
                      textAlign: TextAlign.center, style: Brand.caption),
                  const SizedBox(height: 44),
                  TextField(
                    key: const Key('phoneField'),
                    controller: _phone,
                    keyboardType: TextInputType.phone,
                    style: Brand.label,
                    decoration: InputDecoration(labelText: tr('Telefone', 'Phone', 'Teléfono'), hintText: '+5511999998888'),
                  ),
                  const SizedBox(height: 16),
                  TextField(
                    key: const Key('passwordField'),
                    controller: _password,
                    obscureText: true,
                    style: Brand.label,
                    onSubmitted: (_) => _busy ? null : _login(),
                    decoration: InputDecoration(labelText: tr('Senha', 'Password', 'Contraseña')),
                  ),
                  const SizedBox(height: 16),
                  GradientButton(tr('Entrar', 'Log in', 'Iniciar sesión'), key: const Key('loginBtn'), busy: _busy, onPressed: _login),
                  const SizedBox(height: 12),
                  TextButton(
                    key: const Key('forgotBtn'),
                    onPressed: () => Navigator.of(context).push(MaterialPageRoute(
                      builder: (_) => ForgotPasswordScreen(
                        api: widget.api,
                        tablesApi: widget.tablesApi,
                        initialPhone: _phone.text.trim(),
                      ),
                    )),
                    child: Text(tr('Esqueci minha senha', 'Forgot my password', 'Olvidé mi contraseña'), style: Brand.caption),
                  ),
                  TextButton(
                    onPressed: () => Navigator.of(context).push(MaterialPageRoute(
                      builder: (_) => RegisterScreen(api: widget.api, initialPhone: _phone.text.trim()),
                    )),
                    child: Text(tr('Não tem conta? Criar conta', 'No account? Create one', '¿No tienes cuenta? Crear cuenta'),
                        style: Brand.caption.copyWith(color: Brand.gold)),
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 16),
                    Text(_error!, key: const Key('errorText'),
                        textAlign: TextAlign.center, style: const TextStyle(color: Brand.danger)),
                  ],
                  const SizedBox(height: 32),
                  const _Divider(),
                  const SizedBox(height: 20),
                  GradientButton(
                    tr('Jogar sem conta  ▶', 'Play without an account  ▶', 'Jugar sin cuenta  ▶'),
                    key: const Key('guestBtn'),
                    variant: BtnVariant.gold,
                    onPressed: () => Navigator.of(context).push(
                      MaterialPageRoute(builder: (_) => const SoloSetupScreen()),
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(tr('Modo Solo — offline, contra bots, sem internet.', 'Solo mode — offline, against bots, no internet.', 'Modo solo — sin conexión, contra bots, sin internet.'),
                      textAlign: TextAlign.center, style: Brand.micro.copyWith(color: Brand.textTer)),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _Divider extends StatelessWidget {
  const _Divider();
  @override
  Widget build(BuildContext context) {
    return Row(children: [
      const Expanded(child: Divider(color: Color(0x33FFFFFF), thickness: 1)),
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: 12),
        child: Text(tr('ou', 'or', 'o'), style: Brand.micro.copyWith(color: Brand.textTer)),
      ),
      const Expanded(child: Divider(color: Color(0x33FFFFFF), thickness: 1)),
    ]);
  }
}

class _Wordmark extends StatelessWidget {
  const _Wordmark();
  @override
  Widget build(BuildContext context) {
    return RichText(
      textAlign: TextAlign.center,
      text: const TextSpan(
        style: TextStyle(fontSize: 40, fontWeight: FontWeight.w900, fontStyle: FontStyle.italic),
        children: [
          TextSpan(text: 'CAPA', style: TextStyle(color: Brand.crimson)),
          TextSpan(text: ' CONTEST', style: TextStyle(color: Brand.textPri)),
        ],
      ),
    );
  }
}
