import 'dart:convert';
import 'package:http/http.dart' as http;
import '../config.dart';
import '../l10n/l10n.dart';
import 'auth_api.dart' show AuthException;

/// Live poker at the partner (Evenbeter): whether it is on, and a link into
/// their lobby for this player. The money stays in the CAPA wallet — their
/// tables take the buy-in from it and give winnings back to it.
class EvenbetApi {
  final String baseUrl;
  final http.Client _client;

  EvenbetApi({String? baseUrl, http.Client? client})
      : baseUrl = baseUrl ?? AppConfig.apiBase,
        _client = client ?? LangClient();

  Map<String, String> _auth(String token) => {'Authorization': 'Bearer $token'};

  /// False when the server has no partner keys yet (or on any failure), so
  /// the lobby simply shows no live-poker entry.
  Future<bool> enabled(String token) async {
    try {
      final res = await _client
          .get(Uri.parse('$baseUrl/evenbet/status'), headers: _auth(token))
          .timeout(const Duration(seconds: 10));
      if (res.statusCode != 200) return false;
      return (jsonDecode(res.body) as Map<String, dynamic>)['enabled'] == true;
    } catch (_) {
      return false;
    }
  }

  /// The link to open their lobby (valid for this session only).
  Future<String> lobbyUrl(String token) async {
    final res = await _client.post(
      Uri.parse('$baseUrl/evenbet/session'),
      headers: {..._auth(token), 'Content-Type': 'application/json'},
      body: jsonEncode({'platform': 'web'}),
    );
    final body = res.body.isEmpty ? const {} : jsonDecode(res.body);
    if (res.statusCode == 200 && body is Map && body['url'] is String) return body['url'] as String;
    final msg = body is Map ? body['message'] : null;
    throw AuthException(msg is String
        ? msg
        : tr('Pôquer ao vivo indisponível no momento.', 'Live poker unavailable right now.',
            'Póker en vivo no disponible en este momento.'));
  }
}
