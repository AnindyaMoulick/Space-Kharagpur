import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../core/routing/app_router.dart';
import '../../core/widgets/app_state_views.dart';

/// Clean placeholder screen for modules scheduled in upcoming milestones (M2–M7).
class ModulePlaceholderScreen extends StatelessWidget {
  const ModulePlaceholderScreen({
    super.key,
    required this.title,
    required this.milestone,
    required this.description,
    this.icon = Icons.construction_outlined,
  });

  final String title;
  final String milestone;
  final String description;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(title),
        leading: IconButton(
          tooltip: 'Open navigation menu',
          icon: const Icon(Icons.menu),
          onPressed: () => AppShellScope.open(context),
        ),
        actions: [
          IconButton(
            tooltip: 'Go to Home',
            icon: const Icon(Icons.home_outlined),
            onPressed: () => context.go('/'),
          ),
        ],
      ),
      body: AppEmptyView(
        icon: icon,
        title: '$title ($milestone)',
        subtitle: description,
        actionLabel: 'Back to Home',
        onAction: () => context.go('/'),
      ),
    );
  }
}
