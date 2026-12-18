import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../config/env.dart';
import 'app_palette.dart';

const _themePrefKey = 'space_kharagpur.theme_id';

/// Manages the active spiritual theme, persisted locally via SharedPreferences
/// and mirrored to `devotees.theme` when a user is signed in.
class ThemeController extends Notifier<AppThemeId> {
  @override
  AppThemeId build() {
    unawaited(_loadSavedTheme());
    return AppThemeId.nitai;
  }

  Future<void> _loadSavedTheme() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final saved = prefs.getString(_themePrefKey);
      if (saved != null) {
        state = AppThemeId.fromId(saved);
      }
    } catch (_) {
      // Ignore storage read failures (e.g., in restricted test sandboxes).
    }
  }

  void syncFromServer(String? serverThemeId) {
    if (serverThemeId == null || serverThemeId.isEmpty) return;
    final parsed = AppThemeId.fromId(serverThemeId);
    if (parsed != state) {
      state = parsed;
      unawaited(_persistLocal(parsed));
    }
  }

  Future<void> setTheme(AppThemeId next) async {
    state = next;
    await _persistLocal(next);
    if (!AppEnv.hasSupabaseConfig) return;
    try {
      final client = Supabase.instance.client;
      final userId = client.auth.currentUser?.id;
      if (userId != null) {
        await client
            .from('devotees')
            .update({'theme': next.id}).eq('id', userId);
      }
    } catch (_) {
      // Local persistence already succeeded; server sync will retry on next change.
    }
  }

  Future<void> _persistLocal(AppThemeId id) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_themePrefKey, id.id);
    } catch (_) {
      // Best-effort local cache.
    }
  }
}

final themeControllerProvider =
    NotifierProvider<ThemeController, AppThemeId>(ThemeController.new);
