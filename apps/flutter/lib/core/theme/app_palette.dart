import 'package:flutter/material.dart';

/// All 6 spiritual themes selectable in Settings and synced to `devotees.theme`.
enum AppThemeId {
  nitai('nitai', 'Nitai / Balarama'),
  nimai('nimai', 'Nimai'),
  caitanya('caitanya', 'Caitanya Mahaprabhu'),
  radharani('radharani', 'Radharani'),
  krishna('krishna', 'Krishna'),
  radhaShyamsundar('radha-shyamsundar', 'Radha Shyamsundar');

  const AppThemeId(this.id, this.displayName);

  final String id;
  final String displayName;

  static AppThemeId fromId(String? value) {
    for (final theme in AppThemeId.values) {
      if (theme.id == value) return theme;
    }
    return AppThemeId.nitai;
  }
}

/// Design spacing tokens (4 / 8 / 12 / 16 / 24 / 32 / 48).
abstract final class AppSpacing {
  static const double xs = 4;
  static const double sm = 8;
  static const double md = 12;
  static const double lg = 16;
  static const double xl = 24;
  static const double xxl = 32;
  static const double xxxl = 48;
}

/// Design corner radii tokens.
abstract final class AppRadii {
  static const double sm = 6;
  static const double md = 10;
  static const double lg = 16;
  static const double xl = 24;
  static const double pill = 999;
}

/// Semantic tag color pair (background + foreground) for Vaishnava Calendar.
@immutable
class TagColorPair {
  const TagColorPair({required this.background, required this.foreground});

  final Color background;
  final Color foreground;
}

/// Vaishnava calendar tag colors adapted for light and dark themes.
@immutable
class EventTagColors {
  const EventTagColors({
    required this.festival,
    required this.appearance,
    required this.disappearance,
    required this.ekadasi,
    required this.breakfast,
    required this.other,
  });

  final TagColorPair festival;
  final TagColorPair appearance;
  final TagColorPair disappearance;
  final TagColorPair ekadasi;
  final TagColorPair breakfast;
  final TagColorPair other;

  static const light = EventTagColors(
    festival: TagColorPair(
      background: Color(0xFFFBE1DE),
      foreground: Color(0xFFA3261A),
    ),
    appearance: TagColorPair(
      background: Color(0xFFFFE5C7),
      foreground: Color(0xFF8A4300),
    ),
    disappearance: TagColorPair(
      background: Color(0xFFECE6F2),
      foreground: Color(0xFF5A486E),
    ),
    ekadasi: TagColorPair(
      background: Color(0xFFDDF2E3),
      foreground: Color(0xFF1B6533),
    ),
    breakfast: TagColorPair(
      background: Color(0xFFDFEBFB),
      foreground: Color(0xFF1D4E8F),
    ),
    other: TagColorPair(
      background: Color(0xFFECECEC),
      foreground: Color(0xFF4A4A4A),
    ),
  );

  static const dark = EventTagColors(
    festival: TagColorPair(
      background: Color(0xFF4A2422),
      foreground: Color(0xFFF7ADA4),
    ),
    appearance: TagColorPair(
      background: Color(0xFF4A3418),
      foreground: Color(0xFFFFC680),
    ),
    disappearance: TagColorPair(
      background: Color(0xFF3A3346),
      foreground: Color(0xFFCDBDE2),
    ),
    ekadasi: TagColorPair(
      background: Color(0xFF1F3B2A),
      foreground: Color(0xFF93DBAB),
    ),
    breakfast: TagColorPair(
      background: Color(0xFF1E3350),
      foreground: Color(0xFFA2C8F6),
    ),
    other: TagColorPair(
      background: Color(0xFF3A3F48),
      foreground: Color(0xFFD3D7DD),
    ),
  );
}

/// Complete WCAG AA–verified color tokens exposed via `Theme.of(context).extension<AppColorTokens>()`.
@immutable
class AppColorTokens extends ThemeExtension<AppColorTokens> {
  const AppColorTokens({
    required this.themeId,
    required this.isDark,
    required this.header,
    required this.headerText,
    required this.section,
    required this.sectionText,
    required this.background,
    required this.surface,
    required this.surfaceMuted,
    required this.text,
    required this.textSecondary,
    required this.divider,
    required this.accent,
    required this.accentSoft,
    required this.button,
    required this.buttonText,
    required this.successBg,
    required this.successFg,
    required this.warningBg,
    required this.warningFg,
    required this.danger,
    required this.dangerBg,
    required this.eventTags,
  });

  final AppThemeId themeId;
  final bool isDark;
  final Color header;
  final Color headerText;
  final Color section;
  final Color sectionText;
  final Color background;
  final Color surface;
  final Color surfaceMuted;
  final Color text;
  final Color textSecondary;
  final Color divider;
  final Color accent;
  final Color accentSoft;
  final Color button;
  final Color buttonText;
  final Color successBg;
  final Color successFg;
  final Color warningBg;
  final Color warningFg;
  final Color danger;
  final Color dangerBg;
  final EventTagColors eventTags;

  static const Color _darkInk = Color(0xFF1A1A1A);

  static AppColorTokens forTheme(AppThemeId id) {
    switch (id) {
      case AppThemeId.nitai:
        return const AppColorTokens(
          themeId: AppThemeId.nitai,
          isDark: false,
          header: Color(0xFF3D84FF),
          headerText: _darkInk,
          section: Color(0xFF00CCFF),
          sectionText: _darkInk,
          background: Color(0xFFF7F9FC),
          surface: Color(0xFFFFFFFF),
          surfaceMuted: Color(0xFFF2F6FC),
          text: _darkInk,
          textSecondary: Color(0xFF4A4A4A),
          divider: Color(0xFFE2E5EA),
          accent: Color(0xFF1F5FD1),
          accentSoft: Color(0xFFE3EDFF),
          button: Color(0xFF1F5FD1),
          buttonText: Color(0xFFFFFFFF),
          successBg: Color(0xFFDFF5E3),
          successFg: Color(0xFF1E6B34),
          warningBg: Color(0xFFFFF1D6),
          warningFg: Color(0xFF8A5A00),
          danger: Color(0xFFB5341F),
          dangerBg: Color(0xFFFBE0DC),
          eventTags: EventTagColors.light,
        );
      case AppThemeId.nimai:
        return const AppColorTokens(
          themeId: AppThemeId.nimai,
          isDark: false,
          header: Color(0xFFF5CB1A),
          headerText: _darkInk,
          section: Color(0xFFFFE34D),
          sectionText: _darkInk,
          background: Color(0xFFFCEFAA),
          surface: Color(0xFFFFFBEA),
          surfaceMuted: Color(0xFFF7E7A0),
          text: _darkInk,
          textSecondary: Color(0xFF4A4A4A),
          divider: Color(0xFFE8D786),
          accent: Color(0xFF7A5800),
          accentSoft: Color(0xFFF5E08A),
          button: Color(0xFF7A5800),
          buttonText: Color(0xFFFFFFFF),
          successBg: Color(0xFFDFF5E3),
          successFg: Color(0xFF1E6B34),
          warningBg: Color(0xFFFFF1D6),
          warningFg: Color(0xFF8A5A00),
          danger: Color(0xFFB5341F),
          dangerBg: Color(0xFFFBE0DC),
          eventTags: EventTagColors.light,
        );
      case AppThemeId.caitanya:
        return const AppColorTokens(
          themeId: AppThemeId.caitanya,
          isDark: false,
          header: Color(0xFFFF9933),
          headerText: _darkInk,
          section: Color(0xFFFFA500),
          sectionText: _darkInk,
          background: Color(0xFFFCE9DA),
          surface: Color(0xFFFFFFFF),
          surfaceMuted: Color(0xFFFDEEE4),
          text: _darkInk,
          textSecondary: Color(0xFF6B4423),
          divider: Color(0xFFF2D7C4),
          accent: Color(0xFF9C4400),
          accentSoft: Color(0xFFFFE0BD),
          button: Color(0xFF9C4400),
          buttonText: Color(0xFFFFFFFF),
          successBg: Color(0xFFDFF5E3),
          successFg: Color(0xFF1E6B34),
          warningBg: Color(0xFFFFF1D6),
          warningFg: Color(0xFF8A5A00),
          danger: Color(0xFFB5341F),
          dangerBg: Color(0xFFFBE0DC),
          eventTags: EventTagColors.light,
        );
      case AppThemeId.radharani:
        return const AppColorTokens(
          themeId: AppThemeId.radharani,
          isDark: false,
          header: Color(0xFF6CB0FF),
          headerText: _darkInk,
          section: Color(0xFF87CEEB),
          sectionText: _darkInk,
          background: Color(0xFFFCEFAA),
          surface: Color(0xFFFFFBEA),
          surfaceMuted: Color(0xFFEEE9C8),
          text: _darkInk,
          textSecondary: Color(0xFF4A4A4A),
          divider: Color(0xFFE3D9A6),
          accent: Color(0xFF1F5FB0),
          accentSoft: Color(0xFFDCEBFF),
          button: Color(0xFF1F5FB0),
          buttonText: Color(0xFFFFFFFF),
          successBg: Color(0xFFDFF5E3),
          successFg: Color(0xFF1E6B34),
          warningBg: Color(0xFFFFF1D6),
          warningFg: Color(0xFF8A5A00),
          danger: Color(0xFFB5341F),
          dangerBg: Color(0xFFFBE0DC),
          eventTags: EventTagColors.light,
        );
      case AppThemeId.krishna:
        return const AppColorTokens(
          themeId: AppThemeId.krishna,
          isDark: true,
          header: Color(0xFFF5CB1A),
          headerText: _darkInk,
          section: Color(0xFFFFE34D),
          sectionText: _darkInk,
          background: Color(0xFF22252B),
          surface: Color(0xFF2A2E35),
          surfaceMuted: Color(0xFF323741),
          text: Color(0xFFFFFFFF),
          textSecondary: Color(0xFFB8BCC4),
          divider: Color(0xFF3A3F48),
          accent: Color(0xFFF5CB1A),
          accentSoft: Color(0xFF4A4224),
          button: Color(0xFFF5CB1A),
          buttonText: _darkInk,
          successBg: Color(0xFF1F3B2A),
          successFg: Color(0xFF93DBAB),
          warningBg: Color(0xFF4A3418),
          warningFg: Color(0xFFFFC680),
          danger: Color(0xFFFF8A7A),
          dangerBg: Color(0xFF4A2422),
          eventTags: EventTagColors.dark,
        );
      case AppThemeId.radhaShyamsundar:
        return const AppColorTokens(
          themeId: AppThemeId.radhaShyamsundar,
          isDark: true,
          header: Color(0xFF6CB0FF),
          headerText: _darkInk,
          section: Color(0xFF87CEEB),
          sectionText: _darkInk,
          background: Color(0xFF22252B),
          surface: Color(0xFF2A2E35),
          surfaceMuted: Color(0xFF323741),
          text: Color(0xFFFFFFFF),
          textSecondary: Color(0xFFB8BCC4),
          divider: Color(0xFF3A3F48),
          accent: Color(0xFF6CB0FF),
          accentSoft: Color(0xFF2B3D55),
          button: Color(0xFF6CB0FF),
          buttonText: _darkInk,
          successBg: Color(0xFF1F3B2A),
          successFg: Color(0xFF93DBAB),
          warningBg: Color(0xFF4A3418),
          warningFg: Color(0xFFFFC680),
          danger: Color(0xFFFF8A7A),
          dangerBg: Color(0xFF4A2422),
          eventTags: EventTagColors.dark,
        );
    }
  }

  @override
  AppColorTokens copyWith({
    AppThemeId? themeId,
    bool? isDark,
    Color? header,
    Color? headerText,
    Color? section,
    Color? sectionText,
    Color? background,
    Color? surface,
    Color? surfaceMuted,
    Color? text,
    Color? textSecondary,
    Color? divider,
    Color? accent,
    Color? accentSoft,
    Color? button,
    Color? buttonText,
    Color? successBg,
    Color? successFg,
    Color? warningBg,
    Color? warningFg,
    Color? danger,
    Color? dangerBg,
    EventTagColors? eventTags,
  }) {
    return AppColorTokens(
      themeId: themeId ?? this.themeId,
      isDark: isDark ?? this.isDark,
      header: header ?? this.header,
      headerText: headerText ?? this.headerText,
      section: section ?? this.section,
      sectionText: sectionText ?? this.sectionText,
      background: background ?? this.background,
      surface: surface ?? this.surface,
      surfaceMuted: surfaceMuted ?? this.surfaceMuted,
      text: text ?? this.text,
      textSecondary: textSecondary ?? this.textSecondary,
      divider: divider ?? this.divider,
      accent: accent ?? this.accent,
      accentSoft: accentSoft ?? this.accentSoft,
      button: button ?? this.button,
      buttonText: buttonText ?? this.buttonText,
      successBg: successBg ?? this.successBg,
      successFg: successFg ?? this.successFg,
      warningBg: warningBg ?? this.warningBg,
      warningFg: warningFg ?? this.warningFg,
      danger: danger ?? this.danger,
      dangerBg: dangerBg ?? this.dangerBg,
      eventTags: eventTags ?? this.eventTags,
    );
  }

  @override
  AppColorTokens lerp(ThemeExtension<AppColorTokens>? other, double t) {
    if (other is! AppColorTokens) return this;
    return AppColorTokens(
      themeId: t < 0.5 ? themeId : other.themeId,
      isDark: t < 0.5 ? isDark : other.isDark,
      header: Color.lerp(header, other.header, t) ?? header,
      headerText: Color.lerp(headerText, other.headerText, t) ?? headerText,
      section: Color.lerp(section, other.section, t) ?? section,
      sectionText: Color.lerp(sectionText, other.sectionText, t) ?? sectionText,
      background: Color.lerp(background, other.background, t) ?? background,
      surface: Color.lerp(surface, other.surface, t) ?? surface,
      surfaceMuted: Color.lerp(surfaceMuted, other.surfaceMuted, t) ?? surfaceMuted,
      text: Color.lerp(text, other.text, t) ?? text,
      textSecondary:
          Color.lerp(textSecondary, other.textSecondary, t) ?? textSecondary,
      divider: Color.lerp(divider, other.divider, t) ?? divider,
      accent: Color.lerp(accent, other.accent, t) ?? accent,
      accentSoft: Color.lerp(accentSoft, other.accentSoft, t) ?? accentSoft,
      button: Color.lerp(button, other.button, t) ?? button,
      buttonText: Color.lerp(buttonText, other.buttonText, t) ?? buttonText,
      successBg: Color.lerp(successBg, other.successBg, t) ?? successBg,
      successFg: Color.lerp(successFg, other.successFg, t) ?? successFg,
      warningBg: Color.lerp(warningBg, other.warningBg, t) ?? warningBg,
      warningFg: Color.lerp(warningFg, other.warningFg, t) ?? warningFg,
      danger: Color.lerp(danger, other.danger, t) ?? danger,
      dangerBg: Color.lerp(dangerBg, other.dangerBg, t) ?? dangerBg,
      eventTags: t < 0.5 ? eventTags : other.eventTags,
    );
  }
}

extension AppTokensContext on BuildContext {
  AppColorTokens get tokens =>
      Theme.of(this).extension<AppColorTokens>() ??
      AppColorTokens.forTheme(AppThemeId.nitai);
}
