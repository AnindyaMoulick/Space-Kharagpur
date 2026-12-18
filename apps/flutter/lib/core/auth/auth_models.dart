/// Domain models & pure helpers shared across Auth, Profile, and Yatra flows.

enum DevoteeGender {
  male('male'),
  female('female');

  const DevoteeGender(this.value);
  final String value;

  static DevoteeGender? fromValue(String? raw) {
    if (raw == 'male') return DevoteeGender.male;
    if (raw == 'female') return DevoteeGender.female;
    return null;
  }
}

/// Permission keys matching `public.permissions.key` in Supabase.
enum PermissionKey {
  manageSeva('manage_seva'),
  manageClasses('manage_classes'),
  manageDarshan('manage_darshan'),
  manageNotices('manage_notices'),
  manageEvents('manage_events'),
  viewEventReports('view_event_reports'),
  manageAttendance('manage_attendance'),
  managePrasadam('manage_prasadam'),
  manageYatras('manage_yatras');

  const PermissionKey(this.key);
  final String key;

  static PermissionKey? fromKey(String raw) {
    for (final item in PermissionKey.values) {
      if (item.key == raw) return item;
    }
    return null;
  }
}

/// Mirrors `public.devotees` row in Supabase.
class Devotee {
  const Devotee({
    required this.id,
    required this.name,
    required this.email,
    this.mobile,
    this.gender,
    this.dateOfBirth,
    this.spiritualGuide,
    this.avatarUrl,
    this.theme,
    this.isAdmin = false,
    this.removedAt,
  });

  final String id;
  final String name;
  final String email;
  final String? mobile;
  final DevoteeGender? gender;
  final String? dateOfBirth;
  final String? spiritualGuide;
  final String? avatarUrl;
  final String? theme;
  final bool isAdmin;
  final String? removedAt;

  bool get isRemoved => removedAt != null && removedAt!.isNotEmpty;

  /// Scrub legacy email-in-name values safely.
  String get safeName {
    final trimmed = name.trim();
    if (trimmed.isEmpty) return 'Devotee';
    if (trimmed.contains('@')) {
      final prefix = trimmed.split('@').first.trim();
      return prefix.isNotEmpty ? prefix : trimmed;
    }
    return trimmed;
  }

  /// Traditional address form: "FirstName Prabhu" / "FirstName Mataji".
  String get displayName {
    final clean = safeName;
    final first = clean.split(RegExp(r'\s+')).first;
    return switch (gender) {
      DevoteeGender.male => '$first Prabhu',
      DevoteeGender.female => '$first Mataji',
      null => clean,
    };
  }

  factory Devotee.fromJson(Map<String, dynamic> json) {
    return Devotee(
      id: json['id'] as String,
      name: (json['name'] as String?) ?? '',
      email: (json['email'] as String?) ?? '',
      mobile: json['mobile'] as String?,
      gender: DevoteeGender.fromValue(json['gender'] as String?),
      dateOfBirth: json['date_of_birth'] as String?,
      spiritualGuide: json['spiritual_guide'] as String?,
      avatarUrl: json['avatar_url'] as String?,
      theme: json['theme'] as String?,
      isAdmin: (json['is_admin'] as bool?) ?? false,
      removedAt: json['removed_at'] as String?,
    );
  }
}

/// Pure helpers for India 12-digit Aadhaar card numbers (stored without spaces).
abstract final class AadhaarHelper {
  static String normalize(String input) =>
      input.replaceAll(RegExp(r'[\s-]+'), '');

  static bool isValid(String input) =>
      RegExp(r'^\d{12}$').hasMatch(normalize(input));

  static String format(String? input) {
    if (input == null || input.isEmpty) return '';
    final digits = normalize(input);
    final buffer = StringBuffer();
    for (var i = 0; i < digits.length; i++) {
      if (i > 0 && i % 4 == 0) buffer.write(' ');
      buffer.write(digits[i]);
    }
    return buffer.toString();
  }
}
