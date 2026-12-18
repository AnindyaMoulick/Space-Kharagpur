import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'core/routing/app_router.dart';
import 'core/theme/app_theme.dart';
import 'core/theme/theme_controller.dart';

/// Root Flutter application widget wired to the active spiritual theme and GoRouter.
class SpaceKharagpurApp extends ConsumerWidget {
  const SpaceKharagpurApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final themeId = ref.watch(themeControllerProvider);
    final router = ref.watch(appRouterProvider);

    return MaterialApp.router(
      title: 'Space Kharagpur',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.build(themeId),
      routerConfig: router,
    );
  }
}
