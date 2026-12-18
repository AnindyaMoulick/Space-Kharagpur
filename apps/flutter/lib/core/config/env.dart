/// Runtime configuration passed via `--dart-define` or `--dart-define-from-file=.env.json`.
abstract final class AppEnv {
  static const supabaseUrl = String.fromEnvironment('SUPABASE_URL');
  static const supabaseAnonKey = String.fromEnvironment('SUPABASE_ANON_KEY');
  static const publicWebUrl = String.fromEnvironment(
    'PUBLIC_WEB_URL',
    defaultValue: 'https://space-kharagpur.expo.app',
  );
  static const driveApiKey = String.fromEnvironment('DRIVE_API_KEY');
  static const darshanDriveFolder = String.fromEnvironment(
    'DARSHAN_DRIVE_FOLDER',
  );
  static const youtubeApiKey = String.fromEnvironment('YOUTUBE_API_KEY');
  static const youtubeChannelId = String.fromEnvironment('YOUTUBE_CHANNEL_ID');

  static bool get hasSupabaseConfig =>
      supabaseUrl.trim().isNotEmpty && supabaseAnonKey.trim().isNotEmpty;
}
