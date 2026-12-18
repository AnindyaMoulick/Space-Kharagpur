import { Link, type Href } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useCan, useProfile } from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { usePullToRefresh } from "../../../hooks/usePullToRefresh";
import { yatraStyles } from "../../../components/yatra/shared";

type Section = { key: string; label: string; hint: string; icon: string; href: Href; admin?: boolean };

const SECTIONS: Section[] = [
  { key: "list", label: "Yatras", hint: "Upcoming and past yatras", icon: "🗺️", href: "/yatras/list" },
  { key: "my", label: "My Yatras", hint: "Your registration, room and seat", icon: "🧳", href: "/yatras/my" },
  { key: "register", label: "Registration", hint: "Register yourself and family", icon: "📝", href: "/yatras/register" },
  { key: "family", label: "My Family", hint: "Link family members", icon: "👨‍👩‍👧", href: "/yatras/family" },
  {
    key: "registrations",
    label: "Registration List",
    hint: "Everyone registered, payments",
    icon: "📋",
    href: "/yatras/registrations",
    admin: true,
  },
  { key: "rooms", label: "Rooms", hint: "Rooms and who stays where", icon: "🛏️", href: "/yatras/rooms", admin: true },
  { key: "tickets", label: "Train Tickets", hint: "PNRs, coaches and seats", icon: "🚆", href: "/yatras/tickets", admin: true },
  { key: "reports", label: "Reports", hint: "Share, CSV and print", icon: "📊", href: "/yatras/reports", admin: true },
];

export default function YatraHome() {
  const refreshControl = usePullToRefresh();
  const { devotee } = useProfile();
  const isYatraAdmin = useCan().can("manage_yatras");
  const sections = SECTIONS.filter((s) => !s.admin || isYatraAdmin);
  const profileIncomplete = devotee && (!devotee.mobile?.trim() || !devotee.date_of_birth || !devotee.spiritual_guide?.trim());

  return (
    <ScrollView style={yatraStyles.screen} contentContainerStyle={yatraStyles.content} refreshControl={refreshControl}>
      <View style={styles.grid}>
        {sections.map((s) => (
          <Link key={s.key} href={s.href} asChild>
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [styles.tile, s.admin && styles.tileAdmin, pressed && styles.pressed]}
            >
              <View style={styles.iconCircle}>
                <Text style={styles.icon}>{s.icon}</Text>
              </View>
              <Text style={styles.tileLabel}>{s.label}</Text>
              <Text style={styles.tileHint}>{s.hint}</Text>
            </Pressable>
          </Link>
        ))}
      </View>

      {isYatraAdmin ? <Text style={styles.adminNote}>Highlighted sections are visible to yatra organisers only.</Text> : null}

      {profileIncomplete ? (
        <Link href="/profile" asChild>
          <Pressable style={({ pressed }) => [yatraStyles.card, pressed && styles.pressed]}>
            <Text style={yatraStyles.cardTitle}>Complete your profile</Text>
            <Text style={yatraStyles.muted}>
              Add your phone number, date of birth, spiritual guide and Aadhaar card number in Profile. Organisers see them on the yatra lists.
            </Text>
            <Text style={styles.link}>Open Profile →</Text>
          </Pressable>
        </Link>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  tile: {
    flexBasis: "47%",
    flexGrow: 1,
    minHeight: 132,
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing.lg,
    gap: spacing.xs,
  },
  tileAdmin: { borderColor: colors.gold[300], backgroundColor: colors.gold[50] },
  pressed: { opacity: 0.7 },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primaryDark,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
  },
  icon: { fontSize: 22 },
  tileLabel: { ...typography.bodyMedium, color: colors.text },
  tileHint: { ...typography.caption, color: colors.neutral[500] },
  adminNote: { ...typography.caption, color: colors.neutral[500], textAlign: "center" },
  link: { ...typography.bodyMedium, color: colors.saffron[600], marginTop: spacing.xs },
});
