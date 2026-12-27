import 'dart:async';
import 'dart:convert';
import 'package:http/http.dart' as http;
import '../config.dart';
import '../l10n/l10n.dart';
import 'session_store.dart';

/// Result of a successful OTP verification.
class AuthSession {
  final String accessToken;
  final String userId;
  final String displayName;
  AuthSession({required this.accessToken, required this.userId, required this.displayName});
}

class AuthException implements Exception {
  final String message;
  AuthException(this.message);
  @override
  String toString() => message;
}

/// Thin client for the CAPA CONTEST auth endpoints.
///
/// baseUrl note: the Android emulator reaches the host machine at 10.0.2.2;
/// a physical device needs the host's LAN IP (e.g. http://192.168.x.x:3000).
class AuthApi {
  final String baseUrl;
  final http.Client _client;

  AuthApi({String? baseUrl, http.Client? client})
      : baseUrl = baseUrl ?? AppConfig.apiBase,
        _client = client ?? LangClient();

  Uri _u(String path) => Uri.parse('$baseUrl$path');

  /// Network timeout — fail fast with a clear message instead of spinning
  /// forever if the server is unreachable (e.g. wrong API_BASE).
  static const _timeout = Duration(seconds: 20);

  /// Wrap a request so a dead host / no internet surfaces as a clean
  /// AuthException rather than an endless loading spinner.
  Future<http.Response> _send(Future<http.Response> Function() req) async {
    try {
      return await req().timeout(_timeout);
    } on TimeoutException {
      throw AuthException(tr('Servidor não respondeu. Verifique sua conexão.', 'The server did not respond. Check your connection.', 'El servidor no respondió. Revisa tu conexión.'));
    } on http.ClientException {
      // Also covers a dead socket: package:http wraps SocketException in a
      // ClientException, so no dart:io here — the same code builds for the web.
      throw AuthException(tr('Sem conexão com o servidor.', 'No connection to the server.', 'Sin conexión con el servidor.'));
    }
  }

  /// A session from the server's answer, saved on this device for next time.
  Future<AuthSession> _keep(Map<String, dynamic> body) async {
    final user = body['user'] as Map<String, dynamic>;
    final session = AuthSession(
      accessToken: body['accessToken'] as String,
      userId: user['id'] as String,
      displayName: user['displayName'] as String,
    );
    await SessionStore.instance.save(session);
    return session;
  }

  /// The session saved on this device, if the server still takes it — so the
  /// player opens straight into the lobby. One the server refuses (older than
  /// 7 days, or the account blocked) is forgotten and they log in again. With
  /// no connection the saved one is used; the lobby says what is wrong.
  Future<AuthSession?> restoreSession() async {
    final saved = await SessionStore.instance.load();
    if (saved == null) return null;
    try {
      final res = await _client
          .get(_u('/auth/me'), headers: {'Authorization': 'Bearer ${saved.accessToken}'})
          .timeout(_timeout);
      final refused = res.statusCode == 401 || res.statusCode == 403;
      final me = res.statusCode == 200 ? jsonDecode(res.body) as Map<String, dynamic> : const {};
      if (refused || me['status'] == 'BLOCKED') {
        await SessionStore.instance.clear();
        return null;
      }
      final name = me['displayName'];
      return name is String && name != saved.displayName
          ? AuthSession(accessToken: saved.accessToken, userId: saved.userId, displayName: name)
          : saved;
    } catch (_) {
      return saved;
    }
  }

  /// "Sair": forget the session saved on this device.
  Future<void> logout() => SessionStore.instance.clear();

  /// Request a one-time login code for [phone] (E.164, e.g. +5511999998888).
  Future<void> requestOtp(String phone) async {
    final res = await _send(() => _client.post(
          _u('/auth/otp/request'),
          headers: {'Content-Type': 'application/json'},
          body: jsonEncode({'phone': phone}),
        ));
    if (res.statusCode == 429) {
      throw AuthException(tr('Muitas tentativas. Aguarde um minuto.', 'Too many requests. Please wait a minute.', 'Demasiados intentos. Espera un minuto.'));
    }
    if (res.statusCode != 200) {
      throw AuthException(tr('Não foi possível enviar o código. Confira o número.', 'Could not send the code. Check the number.', 'No se pudo enviar el código. Revisa el número.'));
    }
  }

  /// Verify [code] for [phone]; returns the session (JWT + user) on success.
  Future<AuthSession> verifyOtp(String phone, String code) async {
    final res = await _send(() => _client.post(
          _u('/auth/otp/verify'),
          headers: {'Content-Type': 'application/json'},
          body: jsonEncode({'phone': phone, 'code': code}),
        ));
    if (res.statusCode != 200) {
      throw AuthException(tr('Código inválido ou expirado.', 'Invalid or expired code.', 'Código inválido o vencido.'));
    }
    return _keep(jsonDecode(res.body) as Map<String, dynamic>);
  }

  /// Log in with phone + password; returns the session (JWT + user) on success.
  Future<AuthSession> login(String phone, String password) async {
    final res = await _send(() => _client.post(
          _u('/auth/login'),
          headers: {'Content-Type': 'application/json'},
          body: jsonEncode({'phone': phone, 'password': password}),
        ));
    if (res.statusCode != 200) {
      throw AuthException(tr('Telefone ou senha inválidos.', 'Invalid phone or password.', 'Teléfono o contraseña inválidos.'));
    }
    return _keep(jsonDecode(res.body) as Map<String, dynamic>);
  }

  /// "Esqueci minha senha", step 1: ask for a code. The answer is the same
  /// whether or not the number is registered, so nothing is leaked here.
  Future<void> requestPasswordReset(String phone) async {
    final res = await _send(() => _client.post(
          _u('/auth/password/forgot'),
          headers: {'Content-Type': 'application/json'},
          body: jsonEncode({'phone': phone}),
        ));
    if (res.statusCode == 429) {
      throw AuthException(tr('Muitas tentativas. Aguarde um minuto e tente de novo.', 'Too many attempts. Wait a minute and try again.', 'Demasiados intentos. Espera un minuto e inténtalo de nuevo.'));
    }
    if (res.statusCode != 200) {
      throw AuthException(tr('Não foi possível enviar o código. Confira o número.', 'Could not send the code. Check the number.', 'No se pudo enviar el código. Revisa el número.'));
    }
  }

  /// Step 2: the code sets [password] and returns the session already logged in.
  Future<AuthSession> resetPassword(String phone, String code, String password) async {
    final res = await _send(() => _client.post(
          _u('/auth/password/reset'),
          headers: {'Content-Type': 'application/json'},
          body: jsonEncode({'phone': phone, 'code': code, 'password': password}),
        ));
    if (res.statusCode == 400) {
      throw AuthException(tr('A senha precisa ter pelo menos 6 caracteres.', 'Password must be at least 6 characters.', 'La contraseña debe tener al menos 6 caracteres.'));
    }
    if (res.statusCode != 200) {
      throw AuthException(tr('Código inválido ou expirado.', 'Invalid or expired code.', 'Código inválido o vencido.'));
    }
    return _keep(jsonDecode(res.body) as Map<String, dynamic>);
  }

  /// Register a new account. Throws [AuthException] on validation errors.
  /// [password] is optional; when set, the user can log in with phone+password.
  /// [acceptedTerms] records that the player ticked the Termos + Privacidade box.
  /// [referralCode] is the agent's code, when the player has one.
  Future<void> register({
    required String phone,
    required String displayName,
    required String cpf,
    required String birthDate,
    String? password,
    bool acceptedTerms = false,
    String? referralCode,
  }) async {
    final res = await _send(() => _client.post(
          _u('/auth/register'),
          headers: {'Content-Type': 'application/json'},
          body: jsonEncode({
            'phone': phone,
            'displayName': displayName,
            'cpf': cpf,
            'birthDate': birthDate,
            if (password != null && password.isNotEmpty) 'password': password,
            'acceptedTerms': acceptedTerms,
            if (referralCode != null && referralCode.trim().isNotEmpty)
              'referralCode': referralCode.trim(),
          }),
        ));
    if (res.statusCode == 409) {
      final body = jsonDecode(res.body) as Map<String, dynamic>;
      final msg = '${body['message']}';
      if (msg.contains('phone')) throw AuthException(tr('Este telefone já está cadastrado.', 'This phone is already registered.', 'Este teléfono ya está registrado.'));
      if (msg.contains('cpf')) throw AuthException(tr('Este CPF já está cadastrado.', 'This CPF is already registered.', 'Este CPF ya está registrado.'));
      throw AuthException(tr('Conta já existente.', 'Account already exists.', 'La cuenta ya existe.'));
    }
    if (res.statusCode != 201) {
      final body = jsonDecode(res.body) as Map<String, dynamic>;
      throw AuthException('${body['message'] ?? tr('Erro ao cadastrar.', 'Sign-up failed.', 'Error al registrarte.')}');
    }
  }

  /// My code to invite friends (made by the server the first time) and how
  /// many signed up with it. Throws [AuthException] when unavailable.
  Future<({String code, int invited})> fetchReferral(String token) async {
    final res = await _send(() => _client.get(_u('/auth/referral'), headers: {'Authorization': 'Bearer $token'}));
    if (res.statusCode != 200) throw AuthException(tr('Código indisponível no momento.', 'Code unavailable right now.', 'Código no disponible por ahora.'));
    final body = jsonDecode(res.body) as Map<String, dynamic>;
    return (code: '${body['code']}', invited: (body['invited'] as num?)?.toInt() ?? 0);
  }

  /// Current wallet balance in cents (GET /auth/me). 0 on any error.
  Future<int> fetchBalance(String token) async {
    final me = await fetchMe(token);
    return int.tryParse('${me['balanceCents']}') ?? 0;
  }

  /// Declare an incoming Pix deposit (POST /wallet/deposit). The admin confirms
  /// it before the wallet is credited. [pixReference] is optional proof.
  Future<void> requestDeposit(String token, int amountCents, {String? pixReference}) async {
    final body = <String, dynamic>{'amountCents': amountCents};
    if (pixReference != null) body['pixReference'] = pixReference;
    final res = await _send(() => _client.post(
          _u('/wallet/deposit'),
          headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer $token'},
          body: jsonEncode(body),
        ));
    if (res.statusCode != 201 && res.statusCode != 200) {
      throw AuthException(tr('Não foi possível registrar o depósito.', 'Could not register the deposit.', 'No se pudo registrar el depósito.'));
    }
  }

  /// Start an automatic deposit via the payment gateway (InfinitePay checkout).
  /// Returns the hosted checkout URL to open in the browser; the wallet is
  /// credited automatically once the payment is confirmed (webhook).
  /// POST /payments/deposit.
  Future<String> createCardDeposit(String token, int amountCents) async {
    final res = await _send(() => _client.post(
          _u('/payments/deposit'),
          headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer $token'},
          body: jsonEncode({'amountCents': amountCents}),
        ));
    if (res.statusCode == 400) {
      throw AuthException(tr('Pagamento indisponível no momento.', 'Payment unavailable right now.', 'Pago no disponible por ahora.'));
    }
    if (res.statusCode != 201 && res.statusCode != 200) {
      throw AuthException(tr('Não foi possível iniciar o pagamento.', 'Could not start the payment.', 'No se pudo iniciar el pago.'));
    }
    final url = (jsonDecode(res.body) as Map<String, dynamic>)['url'] as String?;
    if (url == null || url.isEmpty) throw AuthException(tr('Link de pagamento indisponível.', 'Payment link unavailable.', 'Enlace de pago no disponible.'));
    return url;
  }

  /// Request a Pix withdrawal (POST /wallet/withdraw).
  Future<void> requestWithdrawal(String token, int amountCents, String pixKey) async {
    final res = await _send(() => _client.post(
          _u('/wallet/withdraw'),
          headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer $token'},
          body: jsonEncode({'amountCents': amountCents, 'pixKey': pixKey}),
        ));
    if (res.statusCode == 400) {
      throw AuthException(tr('Saldo insuficiente ou dados inválidos.', 'Insufficient balance or invalid details.', 'Saldo insuficiente o datos inválidos.'));
    }
    if (res.statusCode != 201 && res.statusCode != 200) {
      throw AuthException(tr('Não foi possível solicitar o saque.', 'Could not request the withdrawal.', 'No se pudo solicitar el retiro.'));
    }
  }

  /// Full profile + balance (GET /auth/me). Empty map on error.
  Future<Map<String, dynamic>> fetchMe(String token) async {
    try {
      final res = await _client
          .get(_u('/auth/me'), headers: {'Authorization': 'Bearer $token'})
          .timeout(_timeout);
      if (res.statusCode != 200) return {};
      return jsonDecode(res.body) as Map<String, dynamic>;
    } catch (_) {
      return {};
    }
  }
}
