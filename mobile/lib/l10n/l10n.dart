import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

/// The app's three languages (client, 2026-12-24: Portuguese, English and
/// Spanish from the start).
enum AppLang { pt, en, es }

extension AppLangInfo on AppLang {
  /// Sent to the server as `X-Lang` so its messages come back in this language.
  String get code => name;

  /// How the language calls itself, for the picker.
  String get nativeName => switch (this) {
        AppLang.pt => 'Português',
        AppLang.en => 'English',
        AppLang.es => 'Español',
      };

  String get flag => switch (this) {
        AppLang.pt => '🇧🇷',
        AppLang.en => '🇺🇸',
        AppLang.es => '🇪🇸',
      };
}

/// The current language. Portuguese until [L10n.init] runs, so tests (which
/// never call main) keep seeing the Portuguese texts.
class L10n {
  static final ValueNotifier<AppLang> lang = ValueNotifier(AppLang.pt);
  static AppLang get current => lang.value;

  static const _prefKey = 'capa.lang';

  /// The language the player chose before, else the device's (pt, es or en;
  /// any other device language gets English).
  static Future<void> init() async {
    AppLang? saved;
    try {
      final p = await SharedPreferences.getInstance();
      saved = fromCode(p.getString(_prefKey));
    } catch (_) {
      // storage unavailable (private browser window): use the device language
    }
    lang.value = saved ?? fromCode(PlatformDispatcher.instance.locale.languageCode) ?? AppLang.en;
  }

  /// Switch language and remember it on this device.
  static Future<void> set(AppLang l) async {
    lang.value = l;
    try {
      final p = await SharedPreferences.getInstance();
      await p.setString(_prefKey, l.code);
    } catch (_) {}
  }

  static AppLang? fromCode(String? code) => switch (code?.toLowerCase()) {
        'pt' => AppLang.pt,
        'en' => AppLang.en,
        'es' => AppLang.es,
        _ => null,
      };
}

/// The text in the current language: `tr('Entrar', 'Log in', 'Entrar')`.
/// Portuguese first, as the app was written; the other two beside it so a
/// missing translation is a compile error, not a blank on screen.
String tr(String pt, String en, String es) => switch (L10n.current) {
      AppLang.pt => pt,
      AppLang.en => en,
      AppLang.es => es,
    };

/// An HTTP client that tells the server the player's language on every call.
class LangClient extends http.BaseClient {
  final http.Client _inner;
  LangClient([http.Client? inner]) : _inner = inner ?? http.Client();

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) {
    request.headers['X-Lang'] = L10n.current.code;
    return _inner.send(request);
  }

  @override
  void close() => _inner.close();
}
