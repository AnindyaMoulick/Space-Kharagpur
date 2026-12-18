import 'package:flutter/material.dart';
import '../theme/app_palette.dart';

enum StatusTone { good, warn, bad, muted }

/// Compact semantic status badge (e.g., Open, Closed, Paid, Pending).
class StatusPill extends StatelessWidget {
  const StatusPill({
    super.key,
    required this.label,
    required this.tone,
  });

  final String label;
  final StatusTone tone;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    final (bg, fg) = switch (tone) {
      StatusTone.good => (tokens.successBg, tokens.successFg),
      StatusTone.warn => (tokens.warningBg, tokens.warningFg),
      StatusTone.bad => (tokens.dangerBg, tokens.danger),
      StatusTone.muted => (tokens.surfaceMuted, tokens.textSecondary),
    };

    return Container(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.sm,
        vertical: 3,
      ),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(AppRadii.pill),
      ),
      child: Text(
        label,
        style: Theme.of(context).textTheme.labelSmall?.copyWith(color: fg),
      ),
    );
  }
}
