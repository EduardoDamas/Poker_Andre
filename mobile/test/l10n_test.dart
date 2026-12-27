import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:capa_contest/api/auth_api.dart';
import 'package:capa_contest/l10n/l10n.dart';
import 'package:capa_contest/screens/login_screen.dart';
import 'package:capa_contest/theme.dart';

/// Portuguese, English and Spanish (client, 2026-12-24).
void main() {
  tearDown(() => L10n.lang.value = AppLang.pt);

  test('tr picks the current language; Portuguese by default', () {
    expect(L10n.current, AppLang.pt);
    expect(tr('Entrar', 'Log in', 'Iniciar sesión'), 'Entrar');
    L10n.lang.value = AppLang.en;
    expect(tr('Entrar', 'Log in', 'Iniciar sesión'), 'Log in');
    L10n.lang.value = AppLang.es;
    expect(tr('Entrar', 'Log in', 'Iniciar sesión'), 'Iniciar sesión');
  });

  test('language codes from the device or storage', () {
    expect(L10n.fromCode('pt'), AppLang.pt);
    expect(L10n.fromCode('EN'), AppLang.en);
    expect(L10n.fromCode('es'), AppLang.es);
    expect(L10n.fromCode('fr'), isNull);
    expect(L10n.fromCode(null), isNull);
  });

  test('a language chosen before wins over the device language', () async {
    SharedPreferences.setMockInitialValues({'capa.lang': 'es'});
    await L10n.init();
    expect(L10n.current, AppLang.es);
  });

  test('a choice is remembered on the device', () async {
    SharedPreferences.setMockInitialValues({});
    await L10n.set(AppLang.en);
    final p = await SharedPreferences.getInstance();
    expect(p.getString('capa.lang'), 'en');
  });

  test('every request tells the server the language (X-Lang)', () async {
    String? sent;
    final client = LangClient(MockClient((req) async {
      sent = req.headers['X-Lang'];
      return http.Response('{}', 200);
    }));
    await client.get(Uri.parse('http://x/tables'));
    expect(sent, 'pt');
    L10n.lang.value = AppLang.es;
    await client.get(Uri.parse('http://x/tables'));
    expect(sent, 'es');
  });

  Widget login() => MaterialApp(
        theme: buildCapaTheme(),
        home: LoginScreen(api: AuthApi(client: MockClient((_) async => http.Response('{}', 404)))),
      );

  testWidgets('the login screen in English, with the language picker', (tester) async {
    L10n.lang.value = AppLang.en;
    await tester.pumpWidget(login());
    expect(find.text('Log in'), findsOneWidget);
    expect(find.text('Forgot my password'), findsOneWidget);
    expect(find.byKey(const Key('lang_pt')), findsOneWidget);
    expect(find.byKey(const Key('lang_es')), findsOneWidget);
  });

  testWidgets('tapping a flag switches the language', (tester) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(login());
    expect(find.text('Entrar'), findsOneWidget);
    await tester.tap(find.byKey(const Key('lang_es')));
    await tester.pump();
    expect(L10n.current, AppLang.es);
  });
}
