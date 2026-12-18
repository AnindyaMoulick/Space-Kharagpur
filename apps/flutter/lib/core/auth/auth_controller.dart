import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../config/env.dart';
import '../theme/theme_controller.dart';
import 'auth_models.dart';

/// Stream of Supabase auth state changes (emits null when Supabase isn't configured).
final authSessionProvider = StreamProvider<Session?>((ref) async* {
  if (!AppEnv.hasSupabaseConfig) {
    yield null;
    return;
  }
  final auth = Supabase.instance.client.auth;
  yield auth.currentSession;
  await for (final event in auth.onAuthStateChange) {
    yield event.session;
  }
});

/// Fetches or self-provisions the signed-in devotee row from `public.devotees`.
final devoteeProfileProvider = FutureProvider<Devotee?>((ref) async {
  if (!AppEnv.hasSupabaseConfig) return null;
  final session = ref.watch(authSessionProvider).valueOrNull;
  if (session == null) return null;

  final client = Supabase.instance.client;
  final existing = await client
      .from('devotees')
      .select()
      .eq('id', session.user.id)
      .maybeSingle();

  Devotee devotee;
  if (existing != null) {
    devotee = Devotee.fromJson(existing);
  } else {
    final meta = session.user.userMetadata ?? const <String, dynamic>{};
    final rawName = (meta['full_name'] ?? meta['name'] ?? '') as String;
    final rawGender = meta['gender'] as String?;
    final inserted = await client
        .from('devotees')
        .insert({
          'id': session.user.id,
          'name': rawName,
          'email': session.user.email ?? '',
          if (rawGender != null) 'gender': rawGender,
        })
        .select()
        .single();
    devotee = Devotee.fromJson(inserted);
  }

  ref.read(themeControllerProvider.notifier).syncFromServer(devotee.theme);
  return devotee;
});

/// Permission keys granted to the signed-in user via `my_permissions()` RPC.
final myPermissionsProvider = FutureProvider<Set<PermissionKey>>((ref) async {
  if (!AppEnv.hasSupabaseConfig) return const {};
  final devotee = await ref.watch(devoteeProfileProvider.future);
  if (devotee == null || devotee.isRemoved) return const {};
  if (devotee.isAdmin) return PermissionKey.values.toSet();

  final dynamic raw = await Supabase.instance.client.rpc('my_permissions');
  if (raw is! List) return const {};
  return raw
      .map((e) => PermissionKey.fromKey(e.toString()))
      .whereType<PermissionKey>()
      .toSet();
});

/// Access helper matching `useCan()` from the Expo app.
class AccessPolicy {
  const AccessPolicy({
    required this.isAdmin,
    required this.permissions,
  });

  final bool isAdmin;
  final Set<PermissionKey> permissions;

  bool can(PermissionKey key) => isAdmin || permissions.contains(key);

  bool canAny(Iterable<PermissionKey> keys) =>
      isAdmin || keys.any(permissions.contains);
}

final accessPolicyProvider = Provider<AccessPolicy>((ref) {
  final devotee = ref.watch(devoteeProfileProvider).valueOrNull;
  final perms = ref.watch(myPermissionsProvider).valueOrNull ?? const {};
  return AccessPolicy(
    isAdmin: (devotee?.isAdmin ?? false) && !(devotee?.isRemoved ?? false),
    permissions: perms,
  );
});

/// Auth actions: email/password sign-in, sign-up, and sign-out.
class AuthActions {
  const AuthActions();

  Future<void> signInWithEmail({
    required String email,
    required String password,
  }) async {
    await Supabase.instance.client.auth.signInWithPassword(
      email: email.trim(),
      password: password,
    );
  }

  Future<void> signUpWithEmail({
    required String name,
    required String email,
    required String password,
    required DevoteeGender gender,
  }) async {
    await Supabase.instance.client.auth.signUp(
      email: email.trim(),
      password: password,
      data: {
        'name': name.trim(),
        'full_name': name.trim(),
        'gender': gender.value,
      },
    );
  }

  Future<void> signOut() async {
    await Supabase.instance.client.auth.signOut();
  }
}

final authActionsProvider = Provider<AuthActions>((_) => const AuthActions());
