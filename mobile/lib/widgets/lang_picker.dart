import 'package:flutter/material.dart';
import '../l10n/l10n.dart';
import '../theme.dart';

/// The three languages as flag chips; the current one is highlighted.
/// Choosing another restarts the app in that language (see main.dart).
class LangPicker extends StatelessWidget {
  const LangPicker({super.key});

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        for (final l in AppLang.values)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 4),
            child: _chip(l, l == L10n.current),
          ),
      ],
    );
  }

  Widget _chip(AppLang l, bool selected) => Material(
        color: selected ? Brand.crimson.withValues(alpha: 0.25) : Brand.surface,
        borderRadius: BorderRadius.circular(20),
        child: InkWell(
          key: Key('lang_${l.code}'),
          borderRadius: BorderRadius.circular(20),
          onTap: selected ? null : () => L10n.set(l),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: selected ? Brand.crimson : Brand.border),
            ),
            child: Text('${l.flag} ${l.code.toUpperCase()}', style: Brand.label),
          ),
        ),
      );
}
