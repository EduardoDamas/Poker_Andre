import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'package:capa_contest/api/auth_api.dart';
import 'package:capa_contest/api/evenbet_api.dart';
import 'package:capa_contest/api/tables_api.dart';
import 'package:capa_contest/screens/lobby_screen.dart';
import 'package:capa_contest/theme.dart';

/// Live poker at the partner (Evenbeter): the lobby offers it only once the
/// server has their keys; the link comes from our server.
void main() {
  final session = AuthSession(accessToken: 'tok', userId: 'u1', displayName: 'Ana');
  final backend = MockClient((req) async => req.url.path == '/auth/me'
      ? http.Response(jsonEncode({'balanceCents': '0'}), 200)
      : http.Response('[]', 200));

  Widget lobby(EvenbetApi evenbet) => MaterialApp(
        theme: buildCapaTheme(),
        home: LobbyScreen(
          session: session,
          api: TablesApi(client: backend),
          authApi: AuthApi(client: backend),
          evenbetApi: evenbet,
        ),
      );

  EvenbetApi evenbetSaying(bool enabled) => EvenbetApi(
        client: MockClient((req) async {
          expect(req.headers['authorization'], 'Bearer tok');
          return http.Response(jsonEncode({'enabled': enabled}), 200);
        }),
      );

  testWidgets('no live-poker entry while the partner is not set up', (tester) async {
    await tester.pumpWidget(lobby(evenbetSaying(false)));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('livePokerCard')), findsNothing);
  });

  testWidgets('the entry shows once the server has the partner keys', (tester) async {
    await tester.pumpWidget(lobby(evenbetSaying(true)));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('livePokerCard')), findsOneWidget);
    expect(find.text('PÔQUER AO VIVO'), findsOneWidget);
  });

  test('the lobby link comes from our server; its refusal is shown as sent', () async {
    final ok = EvenbetApi(client: MockClient((req) async {
      expect(req.url.path, '/evenbet/session');
      return http.Response(jsonEncode({'url': 'https://lobby.test/?a=1'}), 200);
    }));
    expect(await ok.lobbyUrl('tok'), 'https://lobby.test/?a=1');

    final refused = EvenbetApi(client: MockClient((_) async => http.Response(
        jsonEncode({'statusCode': 403, 'message': 'Conta bloqueada.'}), 403,
        headers: {'content-type': 'application/json; charset=utf-8'})));
    expect(() => refused.lobbyUrl('tok'), throwsA(isA<AuthException>().having((e) => e.message, 'message', 'Conta bloqueada.')));
  });
}
