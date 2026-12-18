import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'app_palette.dart';

/// Builds the cohesive Material 3 TextTheme pairing Cormorant Garamond
/// (display/section headers) with Inter (cards, body, controls) and tabular
/// figures for counts and stats.
abstract final class AppTypography {
  static TextTheme buildTextTheme(AppColorTokens tokens) {
    final baseInter = GoogleFonts.interTextTheme();
    return baseInter.copyWith(
      displaySmall: GoogleFonts.cormorantGaramond(
        fontSize: 32,
        fontWeight: FontWeight.w600,
        height: 1.25,
        color: tokens.text,
      ),
      headlineMedium: GoogleFonts.cormorantGaramond(
        fontSize: 26,
        fontWeight: FontWeight.w600,
        height: 1.28,
        letterSpacing: 0.3,
        color: tokens.text,
      ),
      headlineSmall: GoogleFonts.cormorantGaramond(
        fontSize: 22,
        fontWeight: FontWeight.w600,
        height: 1.32,
        letterSpacing: 0.4,
        color: tokens.text,
      ),
      titleLarge: GoogleFonts.inter(
        fontSize: 18,
        fontWeight: FontWeight.w700,
        height: 1.35,
        color: tokens.text,
      ),
      titleMedium: GoogleFonts.inter(
        fontSize: 16,
        fontWeight: FontWeight.w600,
        height: 1.4,
        color: tokens.text,
      ),
      titleSmall: GoogleFonts.inter(
        fontSize: 14,
        fontWeight: FontWeight.w600,
        height: 1.35,
        color: tokens.text,
      ),
      bodyLarge: GoogleFonts.inter(
        fontSize: 15,
        fontWeight: FontWeight.w400,
        height: 1.5,
        color: tokens.text,
      ),
      bodyMedium: GoogleFonts.inter(
        fontSize: 14,
        fontWeight: FontWeight.w400,
        height: 1.45,
        color: tokens.text,
      ),
      bodySmall: GoogleFonts.inter(
        fontSize: 13,
        fontWeight: FontWeight.w400,
        height: 1.4,
        color: tokens.textSecondary,
      ),
      labelLarge: GoogleFonts.inter(
        fontSize: 14,
        fontWeight: FontWeight.w600,
        height: 1.25,
        color: tokens.text,
      ),
      labelMedium: GoogleFonts.inter(
        fontSize: 12,
        fontWeight: FontWeight.w600,
        height: 1.3,
        color: tokens.textSecondary,
      ),
      labelSmall: GoogleFonts.inter(
        fontSize: 11,
        fontWeight: FontWeight.w600,
        height: 1.25,
        color: tokens.textSecondary,
      ),
    );
  }

  /// Scripture / inspiration quotation style using Lora.
  static TextStyle verse(AppColorTokens tokens) => GoogleFonts.lora(
        fontSize: 16,
        fontWeight: FontWeight.w400,
        height: 1.55,
        color: tokens.text,
      );

  /// Numeric stat style with aligned tabular figures.
  static TextStyle numeric(AppColorTokens tokens, {double fontSize = 20}) =>
      GoogleFonts.inter(
        fontSize: fontSize,
        fontWeight: FontWeight.w700,
        color: tokens.text,
        fontFeatures: const [FontFeature.tabularFigures()],
      );
}
