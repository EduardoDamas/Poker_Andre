import 'dart:convert';
import 'package:http/http.dart' as http;
import '../config.dart';
import '../l10n/l10n.dart';
import '../models/table_info.dart';
import 'auth_api.dart' show AuthException;

/// Client for the lobby endpoint. Requires the session JWT.
class TablesApi {
  final String baseUrl;
  final http.Client _client;

  TablesApi({String? baseUrl, http.Client? client})
      : baseUrl = baseUrl ?? AppConfig.apiBase,
        _client = client ?? LangClient();

  Future<List<TableInfo>> fetchTables(String token) async {
    final res = await _client.get(
      Uri.parse('$baseUrl/tables'),
      headers: {'Authorization': 'Bearer $token'},
    );
    if (res.statusCode == 401) throw AuthException(tr('Sessão expirada. Entre novamente.', 'Session expired. Please log in again.', 'Sesión expirada. Inicia sesión de nuevo.'));
    if (res.statusCode != 200) throw AuthException(tr('Não foi possível carregar as mesas.', 'Could not load the tables.', 'No se pudieron cargar las mesas.'));
    final list = jsonDecode(res.body) as List<dynamic>;
    return list.map((e) => TableInfo.fromJson(e as Map<String, dynamic>)).toList();
  }
}
