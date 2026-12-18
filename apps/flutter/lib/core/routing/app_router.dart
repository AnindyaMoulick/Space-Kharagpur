import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../features/auth/login_screen.dart';
import '../../features/home/home_screen.dart';
import '../../features/placeholder/module_placeholder_screen.dart';
import '../../features/settings/settings_screen.dart';
import '../auth/auth_controller.dart';
import '../auth/auth_models.dart';
import '../config/env.dart';
import '../theme/app_palette.dart';
import '../widgets/app_avatar.dart';

class _DrawerItem {
  const _DrawerItem({
    required this.label,
    required this.icon,
    required this.route,
    this.requires,
  });

  final String label;
  final IconData icon;
  final String route;
  final List<PermissionKey>? requires;
}

const _drawerItems = <_DrawerItem>[
  _DrawerItem(label: 'Home', icon: Icons.home_outlined, route: '/'),
  _DrawerItem(label: 'Seva', icon: Icons.volunteer_activism_outlined, route: '/seva'),
  _DrawerItem(label: 'Daily Seva', icon: Icons.calendar_today_outlined, route: '/daily-seva'),
  _DrawerItem(label: 'Classes', icon: Icons.play_circle_outline, route: '/classes'),
  _DrawerItem(label: 'Darshan', icon: Icons.auto_awesome_outlined, route: '/darshan'),
  _DrawerItem(label: 'Notices', icon: Icons.notifications_outlined, route: '/notices'),
  _DrawerItem(label: 'Events', icon: Icons.event_outlined, route: '/calendar'),
  _DrawerItem(label: 'Yatras', icon: Icons.map_outlined, route: '/yatras'),
  _DrawerItem(label: 'Devotees', icon: Icons.people_outline, route: '/devotees'),
  _DrawerItem(label: 'Contact Admin', icon: Icons.mail_outline, route: '/contact-admin'),
  _DrawerItem(
    label: 'Approvals',
    icon: Icons.verified_outlined,
    route: '/approvals',
    requires: [PermissionKey.manageSeva],
  ),
  _DrawerItem(
    label: 'Events & Forms',
    icon: Icons.assignment_outlined,
    route: '/forms',
    requires: [PermissionKey.manageEvents, PermissionKey.viewEventReports],
  ),
  _DrawerItem(
    label: 'Check-in',
    icon: Icons.qr_code_scanner,
    route: '/check-in',
    requires: [PermissionKey.manageAttendance, PermissionKey.managePrasadam],
  ),
  _DrawerItem(label: 'Profile', icon: Icons.person_outline, route: '/profile'),
  _DrawerItem(label: 'Settings', icon: Icons.settings_outlined, route: '/settings'),
];

/// Lets child screens open the shell drawer without needing a global key.
class AppShellScope extends InheritedWidget {
  const AppShellScope({
    super.key,
    required this.openDrawer,
    required super.child,
  });

  final VoidCallback openDrawer;

  static void open(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<AppShellScope>();
    scope?.openDrawer();
  }

  @override
  bool updateShouldNotify(AppShellScope oldWidget) => false;
}

/// Persistent app drawer shell shared by every top-level section.
class AppDrawerShell extends ConsumerStatefulWidget {
  const AppDrawerShell({
    super.key,
    required this.currentPath,
    required this.child,
  });

  final String currentPath;
  final Widget child;

  @override
  ConsumerState<AppDrawerShell> createState() => _AppDrawerShellState();
}

class _AppDrawerShellState extends ConsumerState<AppDrawerShell> {
  final _scaffoldKey = GlobalKey<ScaffoldState>();

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    final devotee = ref.watch(devoteeProfileProvider).valueOrNull;
    final access = ref.watch(accessPolicyProvider);

    final items = _drawerItems
        .where((i) => i.requires == null || access.canAny(i.requires!))
        .toList(growable: false);

    return AppShellScope(
      openDrawer: () => _scaffoldKey.currentState?.openDrawer(),
      child: Scaffold(
        key: _scaffoldKey,
        drawer: Drawer(
          child: SafeArea(
            child: Column(
              children: [
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(AppSpacing.lg),
                  decoration: BoxDecoration(
                    color: tokens.header,
                    border: Border(bottom: BorderSide(color: tokens.divider)),
                  ),
                  child: Row(
                    children: [
                      AppAvatar(
                        name: devotee?.safeName ?? 'Space Kharagpur',
                        imageUrl: devotee?.avatarUrl,
                        size: 44,
                      ),
                      const SizedBox(width: AppSpacing.md),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Space Kharagpur',
                              style: Theme.of(context)
                                  .textTheme
                                  .titleMedium
                                  ?.copyWith(color: tokens.headerText),
                            ),
                            if (devotee != null)
                              Text(
                                devotee.displayName,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: Theme.of(context)
                                    .textTheme
                                    .bodySmall
                                    ?.copyWith(color: tokens.headerText),
                              ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
                Expanded(
                  child: ListView.builder(
                    padding:
                        const EdgeInsets.symmetric(vertical: AppSpacing.sm),
                    itemCount: items.length,
                    itemBuilder: (context, index) {
                      final item = items[index];
                      final selected = widget.currentPath == item.route;
                      return ListTile(
                        leading: Icon(
                          item.icon,
                          color:
                              selected ? tokens.accent : tokens.textSecondary,
                        ),
                        title: Text(
                          item.label,
                          style:
                              Theme.of(context).textTheme.bodyLarge?.copyWith(
                                    color:
                                        selected ? tokens.accent : tokens.text,
                                    fontWeight: selected
                                        ? FontWeight.w600
                                        : FontWeight.w400,
                                  ),
                        ),
                        selected: selected,
                        selectedTileColor: tokens.accentSoft,
                        onTap: () {
                          Navigator.of(context).pop();
                          if (!selected) context.go(item.route);
                        },
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
        ),
        body: widget.child,
      ),
    );
  }
}

final appRouterProvider = Provider<GoRouter>((ref) {
  final session = ref.watch(authSessionProvider).valueOrNull;

  return GoRouter(
    initialLocation: '/',
    redirect: (context, state) {
      if (!AppEnv.hasSupabaseConfig) return null;
      final isLogin = state.matchedLocation == '/login';
      if (session == null && !isLogin) return '/login';
      if (session != null && isLogin) return '/';
      return null;
    },
    routes: [
      GoRoute(
        path: '/login',
        builder: (_, __) => const LoginScreen(),
      ),
      ShellRoute(
        builder: (context, state, child) => AppDrawerShell(
          currentPath: state.matchedLocation,
          child: child,
        ),
        routes: [
          GoRoute(
            path: '/',
            builder: (_, __) => const HomeScreen(),
          ),
          GoRoute(
            path: '/settings',
            builder: (_, __) => const SettingsScreen(),
          ),
          GoRoute(
            path: '/profile',
            builder: (_, __) => const ModulePlaceholderScreen(
              title: 'Profile',
              milestone: 'M2',
              icon: Icons.person_outline,
              description:
                  'Avatar upload, phone number, DOB, spiritual guide, gender, and private 12-digit Aadhaar number.',
            ),
          ),
          GoRoute(
            path: '/seva',
            builder: (_, __) => const ModulePlaceholderScreen(
              title: 'Seva',
              milestone: 'M3',
              icon: Icons.volunteer_activism_outlined,
              description: 'Seva opportunities, applications, comments, and reports.',
            ),
          ),
          GoRoute(
            path: '/daily-seva',
            builder: (_, __) => const ModulePlaceholderScreen(
              title: 'Daily Seva',
              milestone: 'M3',
              icon: Icons.calendar_today_outlined,
              description: 'Daily shift schedule and My Bookings.',
            ),
          ),
          GoRoute(
            path: '/approvals',
            builder: (_, __) => const ModulePlaceholderScreen(
              title: 'Approvals',
              milestone: 'M3',
              icon: Icons.verified_outlined,
              description: 'Admin approval queue for pending seva volunteers.',
            ),
          ),
          GoRoute(
            path: '/yatras',
            builder: (_, __) => const ModulePlaceholderScreen(
              title: 'Yatras',
              milestone: 'M4',
              icon: Icons.map_outlined,
              description:
                  'Yatra registration (with Aadhaar card number only), family links, rooms, train tickets, and reports.',
            ),
          ),
          GoRoute(
            path: '/classes',
            builder: (_, __) => const ModulePlaceholderScreen(
              title: 'Classes',
              milestone: 'M5',
              icon: Icons.play_circle_outline,
              description: 'YouTube playlists and lecture player (YouTube-only).',
            ),
          ),
          GoRoute(
            path: '/darshan',
            builder: (_, __) => const ModulePlaceholderScreen(
              title: 'Deity Darshan',
              milestone: 'M5',
              icon: Icons.auto_awesome_outlined,
              description: 'Daily Google Drive Darshan archive, festival albums, and schedule.',
            ),
          ),
          GoRoute(
            path: '/calendar',
            builder: (_, __) => const ModulePlaceholderScreen(
              title: 'Vaishnava Calendar',
              milestone: 'M6',
              icon: Icons.event_outlined,
              description: 'Kharagpur festivals, Ekadasi dates, and break-fast timings.',
            ),
          ),
          GoRoute(
            path: '/forms',
            builder: (_, __) => const ModulePlaceholderScreen(
              title: 'Events & Forms',
              milestone: 'M6',
              icon: Icons.assignment_outlined,
              description: 'Event form builder, response viewer, and CSV export.',
            ),
          ),
          GoRoute(
            path: '/check-in',
            builder: (_, __) => const ModulePlaceholderScreen(
              title: 'Check-in',
              milestone: 'M6',
              icon: Icons.qr_code_scanner,
              description: 'Event entry and prasad QR pass scanner.',
            ),
          ),
          GoRoute(
            path: '/devotees',
            builder: (_, __) => const ModulePlaceholderScreen(
              title: 'Devotees',
              milestone: 'M7',
              icon: Icons.people_outline,
              description: 'Community directory and admin permissions management.',
            ),
          ),
          GoRoute(
            path: '/notices',
            builder: (_, __) => const ModulePlaceholderScreen(
              title: 'Notices',
              milestone: 'M7',
              icon: Icons.notifications_outlined,
              description: 'Temple announcements, reminders, and comment replies.',
            ),
          ),
          GoRoute(
            path: '/contact-admin',
            builder: (_, __) => const ModulePlaceholderScreen(
              title: 'Contact Admin',
              milestone: 'M7',
              icon: Icons.mail_outline,
              description: 'Direct private messages with temple admins.',
            ),
          ),
        ],
      ),
    ],
  );
});
