import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../core/auth/auth_controller.dart';
import '../../core/auth/auth_models.dart';
import '../../core/config/env.dart';
import '../../core/routing/app_router.dart';
import '../../core/theme/app_palette.dart';
import '../../core/theme/app_typography.dart';
import '../../core/widgets/app_avatar.dart';
import '../../core/widgets/app_card.dart';
import '../../core/widgets/app_section_header.dart';
import '../../core/widgets/status_pill.dart';

class _QuickAction {
  const _QuickAction({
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

const _quickActions = <_QuickAction>[
  _QuickAction(label: 'Seva', icon: Icons.volunteer_activism_outlined, route: '/seva'),
  _QuickAction(label: 'Daily Seva', icon: Icons.calendar_today_outlined, route: '/daily-seva'),
  _QuickAction(
    label: 'Check-in',
    icon: Icons.qr_code_scanner,
    route: '/check-in',
    requires: [PermissionKey.manageAttendance, PermissionKey.managePrasadam],
  ),
  _QuickAction(label: 'Classes', icon: Icons.play_circle_outline, route: '/classes'),
  _QuickAction(label: 'Darshan', icon: Icons.auto_awesome_outlined, route: '/darshan'),
  _QuickAction(label: 'Notices', icon: Icons.notifications_outlined, route: '/notices'),
  _QuickAction(label: 'Events', icon: Icons.event_outlined, route: '/calendar'),
  _QuickAction(label: 'Yatras', icon: Icons.map_outlined, route: '/yatras'),
  _QuickAction(label: 'Devotees', icon: Icons.people_outline, route: '/devotees'),
  _QuickAction(label: 'Message', icon: Icons.mail_outline, route: '/contact-admin'),
  _QuickAction(label: 'Profile', icon: Icons.person_outline, route: '/profile'),
  _QuickAction(
    label: 'Approvals',
    icon: Icons.verified_outlined,
    route: '/approvals',
    requires: [PermissionKey.manageSeva],
  ),
  _QuickAction(
    label: 'Forms',
    icon: Icons.assignment_outlined,
    route: '/forms',
    requires: [PermissionKey.manageEvents, PermissionKey.viewEventReports],
  ),
];

/// Home Dashboard: cohesive Material 3 reimplementation of the Space Kharagpur
/// vertical shelf scroll. Live Supabase feeds are wired in Milestone M2.
class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  Future<void> _openUrl(BuildContext context, String url) async {
    final uri = Uri.parse(url);
    final opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
    if (!opened && context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Could not open link.')),
      );
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tokens = context.tokens;
    final textTheme = Theme.of(context).textTheme;
    final devotee = ref.watch(devoteeProfileProvider).valueOrNull;
    final access = ref.watch(accessPolicyProvider);

    final visibleActions = _quickActions
        .where((a) => a.requires == null || access.canAny(a.requires!))
        .toList(growable: false);

    return Scaffold(
      body: CustomScrollView(
        slivers: [
          SliverAppBar(
            pinned: true,
            expandedHeight: 92,
            backgroundColor: tokens.header,
            foregroundColor: tokens.headerText,
            leading: IconButton(
              tooltip: 'Open navigation menu',
              icon: const Icon(Icons.menu),
              onPressed: () => AppShellScope.open(context),
            ),
            title: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  'Hare Krishna!',
                  style: textTheme.headlineSmall?.copyWith(
                    color: tokens.headerText,
                    fontSize: 20,
                  ),
                ),
                Text(
                  devotee?.displayName ?? 'Devotee',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: textTheme.labelLarge?.copyWith(
                    color: tokens.headerText,
                  ),
                ),
              ],
            ),
            actions: [
              IconButton(
                tooltip: 'Settings',
                icon: const Icon(Icons.settings_outlined),
                onPressed: () => context.push('/settings'),
              ),
              Padding(
                padding: const EdgeInsets.only(right: AppSpacing.md),
                child: InkWell(
                  customBorder: const CircleBorder(),
                  onTap: () => context.push('/profile'),
                  child: Semantics(
                    button: true,
                    label: 'Open your profile',
                    child: AppAvatar(
                      name: devotee?.safeName ?? 'Devotee',
                      imageUrl: devotee?.avatarUrl,
                      size: 34,
                    ),
                  ),
                ),
              ),
            ],
          ),
          SliverPadding(
            padding: const EdgeInsets.all(AppSpacing.lg),
            sliver: SliverList.list(
              children: [
                if (!AppEnv.hasSupabaseConfig) ...[
                  AppCard(
                    highlighted: true,
                    child: Row(
                      children: [
                        Icon(Icons.info_outline, color: tokens.accent),
                        const SizedBox(width: AppSpacing.md),
                        Expanded(
                          child: Text(
                            'Preview mode — pass --dart-define-from-file=.env.json to connect live Supabase data.',
                            style: textTheme.bodySmall,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: AppSpacing.lg),
                ],

                // Quick actions strip
                SizedBox(
                  height: 88,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    itemCount: visibleActions.length,
                    separatorBuilder: (_, __) =>
                        const SizedBox(width: AppSpacing.md),
                    itemBuilder: (context, index) {
                      final action = visibleActions[index];
                      return _QuickActionTile(
                        action: action,
                        onTap: () => context.go(action.route),
                      );
                    },
                  ),
                ),
                const SizedBox(height: AppSpacing.xl),

                // Darshan schedule status banner
                AppCard(
                  onTap: () => context.go('/darshan'),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Deity Darshan Schedule',
                              style: textTheme.headlineSmall,
                            ),
                            const SizedBox(height: AppSpacing.xs),
                            Text(
                              'Tap to view temple darshan timings and today\'s album.',
                              style: textTheme.bodySmall,
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: AppSpacing.md),
                      const StatusPill(label: 'Timings', tone: StatusTone.good),
                    ],
                  ),
                ),
                const SizedBox(height: AppSpacing.xl),

                // Announcements & Programs preview shelves (live data wired in M2)
                AppSectionHeader(
                  title: 'Announcements & Programs',
                  actionLabel: 'Notices',
                  onAction: () => context.go('/notices'),
                ),
                const SizedBox(height: AppSpacing.sm),
                AppCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Weekly Temple Programs',
                        style: textTheme.titleMedium,
                      ),
                      const SizedBox(height: AppSpacing.xs),
                      Text(
                        'Live announcements, weekly program schedules, and daily Deity Darshan photos will load here in Milestone M2.',
                        style: textTheme.bodySmall,
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: AppSpacing.xl),

                // Our Inspirations
                const AppSectionHeader(title: 'Our Inspirations'),
                const SizedBox(height: AppSpacing.sm),
                _InspirationCard(
                  name: 'A.C. Bhaktivedanta Swami Prabhupada',
                  role: 'Founder-Acharya, ISKCON',
                  quote:
                      'Carried Krishna consciousness from Vrindavan to the entire world at age 69, leaving behind a timeless library of transcendental books.',
                ),
                const SizedBox(height: AppSpacing.md),
                _InspirationCard(
                  name: 'Radhanath Swami',
                  role: 'Author & Spiritual Teacher',
                  quote:
                      'Dedicated his life to sharing devotion, compassion, and selfless service across communities worldwide.',
                ),
                const SizedBox(height: AppSpacing.xl),

                // Social links
                const AppSectionHeader(title: 'Connect with SPACE Kharagpur'),
                const SizedBox(height: AppSpacing.sm),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: () => _openUrl(
                          context,
                          'https://www.youtube.com/@SPACE_KHARAGPUR',
                        ),
                        icon: const Icon(Icons.play_arrow_rounded),
                        label: const Text('YouTube'),
                      ),
                    ),
                    const SizedBox(width: AppSpacing.md),
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: () => context.go('/classes'),
                        icon: const Icon(Icons.school_outlined),
                        label: const Text('Classes'),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.xxl),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _QuickActionTile extends StatelessWidget {
  const _QuickActionTile({required this.action, required this.onTap});

  final _QuickAction action;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    return SizedBox(
      width: 68,
      child: InkWell(
        borderRadius: BorderRadius.circular(AppRadii.md),
        onTap: onTap,
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Container(
              width: 50,
              height: 50,
              decoration: BoxDecoration(
                color: tokens.accentSoft,
                shape: BoxShape.circle,
                border: Border.all(color: tokens.divider),
              ),
              child: Icon(action.icon, color: tokens.accent, size: 24),
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(
              action.label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: Theme.of(context).textTheme.labelSmall?.copyWith(
                    color: tokens.text,
                  ),
              textAlign: TextAlign.center,
            ),
          ],
        ),
      ),
    );
  }
}

class _InspirationCard extends StatelessWidget {
  const _InspirationCard({
    required this.name,
    required this.role,
    required this.quote,
  });

  final String name;
  final String role;
  final String quote;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    final textTheme = Theme.of(context).textTheme;
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(name, style: textTheme.titleMedium),
          const SizedBox(height: 2),
          Text(role, style: textTheme.labelMedium?.copyWith(color: tokens.accent)),
          const SizedBox(height: AppSpacing.sm),
          Text(quote, style: AppTypography.verse(tokens)),
        ],
      ),
    );
  }
}
