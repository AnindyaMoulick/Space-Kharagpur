import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:space_kharagpur/core/auth/auth_models.dart';
import 'package:space_kharagpur/core/theme/app_palette.dart';
import 'package:space_kharagpur/core/theme/app_theme.dart';
import 'package:space_kharagpur/features/settings/settings_screen.dart';

void main() {
  group('AppThemeId and AppColorTokens', () {
    test('builds valid Material 3 themes for all 6 spiritual presets', () {
      for (final id in AppThemeId.values) {
        final tokens = AppColorTokens.forTheme(id);
        final themeData = AppTheme.build(id);
        expect(themeData.extension<AppColorTokens>()?.themeId, id);
        expect(
          themeData.brightness,
          tokens.isDark ? Brightness.dark : Brightness.light,
        );
      }
    });

    test('falls back to nitai for unknown theme IDs', () {
      expect(AppThemeId.fromId(null), AppThemeId.nitai);
      expect(AppThemeId.fromId('unknown'), AppThemeId.nitai);
      expect(AppThemeId.fromId('radha-shyamsundar'), AppThemeId.radhaShyamsundar);
    });
  });

  group('Devotee display name formatting', () {
    test('uses Prabhu for male and Mataji for female', () {
      const prabhu = Devotee(
        id: '1',
        name: 'Arjuna Das',
        email: 'arjuna@example.com',
        gender: DevoteeGender.male,
      );
      const mataji = Devotee(
        id: '2',
        name: 'Radhika Devi',
        email: 'radhika@example.com',
        gender: DevoteeGender.female,
      );
      expect(prabhu.displayName, 'Arjuna Prabhu');
      expect(mataji.displayName, 'Radhika Mataji');
    });

    test('scrubs legacy email-in-name values', () {
      const legacy = Devotee(
        id: '3',
        name: 'bhakta.ram@example.com',
        email: 'bhakta.ram@example.com',
      );
      expect(legacy.safeName, 'bhakta.ram');
    });
  });

  group('AadhaarHelper', () {
    test('normalizes, validates, and formats 12-digit Aadhaar numbers', () {
      expect(AadhaarHelper.normalize('1234 5678-9012'), '123456789012');
      expect(AadhaarHelper.isValid('1234 5678 9012'), isTrue);
      expect(AadhaarHelper.isValid('12345'), isFalse);
      expect(AadhaarHelper.format('123456789012'), '1234 5678 9012');
    });
  });

  testWidgets('SettingsScreen renders all 6 themes and switches selection', (
    tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          theme: AppTheme.build(AppThemeId.nitai),
          home: const SettingsScreen(),
        ),
      ),
    );

    expect(find.text('Theme of the App'), findsOneWidget);
    for (final id in AppThemeId.values) {
      expect(find.text(id.displayName), findsOneWidget);
    }

    await tester.tap(find.text(AppThemeId.krishna.displayName));
    await tester.pump();
    expect(find.byIcon(Icons.radio_button_checked), findsOneWidget);
  });
}
