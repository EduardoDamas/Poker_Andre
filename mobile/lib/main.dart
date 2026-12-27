import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'api/auth_api.dart';
import 'api/session_store.dart';
import 'l10n/l10n.dart';
import 'screens/splash_screen.dart';
import 'theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // Full-screen game: hide the system status/navigation bars everywhere.
  // "Sticky" brings them back only briefly on an edge swipe, then re-hides.
  SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
  // Stay logged in between launches (and page reloads on the web).
  SessionStore.instance = PrefsSessionStore();
  // The language chosen before on this device, else the device's.
  await L10n.init();
  runApp(CapaContestApp(api: AuthApi()));
}

class CapaContestApp extends StatelessWidget {
  final AuthApi api;
  const CapaContestApp({super.key, required this.api});

  @override
  Widget build(BuildContext context) {
    // A language change restarts the app from the splash (keyed by language),
    // so every screen is built again in the new language; the saved session
    // brings the player straight back to the lobby.
    return ValueListenableBuilder<AppLang>(
      valueListenable: L10n.lang,
      builder: (_, lang, _) => MaterialApp(
        key: ValueKey(lang),
        title: 'CAPA CONTEST',
        debugShowCheckedModeBanner: false,
        theme: buildCapaTheme(),
        home: SplashScreen(api: api),
      ),
    );
  }
}
