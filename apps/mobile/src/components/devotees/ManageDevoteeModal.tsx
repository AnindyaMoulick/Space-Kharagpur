import { useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import {
  safeDevoteeName,
  usePermissionCatalogue,
  useRemoveDevotee,
  useResetDevoteeAccess,
  useRestoreDevotee,
  useSetDevoteeAdmin,
  useSetDevoteePermission,
  type Devotee,
  type PermissionKey,
} from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { confirmDestructive } from "../../utils/confirm";

// Admin-only sheet for one devotee: permission checklist (each toggle saves
// straight away), make/unmake admin, "make standard devotee", and remove or
// restore. The database enforces all of this too (devotee_permissions RLS,
// the devotees guard triggers, remove_devotee()); this is only the UI.

export function ManageDevoteeModal({
  devotee,
  granted,
  isSelf,
  onClose,
}: {
  devotee: Devotee | null;
  granted: PermissionKey[];
  isSelf: boolean;
  onClose: () => void;
}) {
  const catalogue = usePermissionCatalogue();
  const setPermission = useSetDevoteePermission();
  const setAdmin = useSetDevoteeAdmin();
  const resetAccess = useResetDevoteeAccess();
  const removeDevotee = useRemoveDevotee();
  const restoreDevotee = useRestoreDevotee();
  const [error, setError] = useState<string | null>(null);
  // Which toggle is saving, so only that row shows a spinner.
  const [savingKey, setSavingKey] = useState<string | null>(null);

  if (!devotee) return null;

  const name = safeDevoteeName(devotee);
  const removed = Boolean(devotee.removed_at);
  const hasAnyAccess = devotee.is_admin || granted.length > 0;
  const busy =
    setPermission.isPending ||
    setAdmin.isPending ||
    resetAccess.isPending ||
    removeDevotee.isPending ||
    restoreDevotee.isPending;

  const run = async (key: string, action: () => Promise<unknown>) => {
    setError(null);
    setSavingKey(key);
    try {
      await action();
    } catch (e) {
      // Supabase errors can arrive as plain objects; read their message too.
      const message =
        e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String(e.message) : null;
      setError(message || "Something went wrong. Please try again.");
    } finally {
      setSavingKey(null);
    }
  };

  const togglePermission = (permission: PermissionKey, next: boolean) =>
    run(permission, () => setPermission.mutateAsync({ devoteeId: devotee.id, permission, granted: next }));

  const toggleAdmin = async (next: boolean) => {
    if (next) {
      const ok = await confirmDestructive(
        `Make ${name} an admin?`,
        "Admins can do everything in the app, including managing other devotees and removing them.",
        "Make admin",
      );
      if (!ok) return;
    }
    await run("admin", () => setAdmin.mutateAsync({ devoteeId: devotee.id, isAdmin: next }));
  };

  const makeStandard = async () => {
    const ok = await confirmDestructive(
      `Make ${name} a standard devotee?`,
      "This removes every permission and admin access they have.",
      "Remove access",
    );
    if (ok) await run("reset", () => resetAccess.mutateAsync(devotee.id));
  };

  const remove = async () => {
    const ok = await confirmDestructive(
      `Remove ${name} from the app?`,
      "They will be signed out and can't use the app until an admin restores them. Their seva history is kept.",
      "Remove",
    );
    if (!ok) return;
    await run("remove", () => removeDevotee.mutateAsync(devotee.id));
    onClose();
  };

  const restore = () => run("restore", () => restoreDevotee.mutateAsync(devotee.id));

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{name}</Text>
              <Text style={styles.subtitle}>{devotee.email}</Text>
              {devotee.mobile ? <Text style={styles.subtitle}>{devotee.mobile}</Text> : null}
            </View>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={12}>
              <Text style={styles.close}>✕</Text>
            </Pressable>
          </View>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingBottom: spacing.sm }}>
            {removed ? (
              <>
                <Text style={styles.body}>
                  Removed from the app. They can’t sign in or see anything until you restore them.
                </Text>
                <ActionButton title="Restore devotee" onPress={restore} disabled={busy} loading={savingKey === "restore"} />
              </>
            ) : (
              <>
                <Text style={styles.section}>Access</Text>
                <ToggleRow
                  label="Admin"
                  hint={
                    isSelf
                      ? "You can’t remove your own admin access."
                      : "Everything, including managing devotees."
                  }
                  value={devotee.is_admin}
                  onChange={toggleAdmin}
                  disabled={busy || isSelf}
                  loading={savingKey === "admin"}
                />

                <Text style={styles.section}>Permissions</Text>
                {devotee.is_admin ? (
                  <Text style={styles.hint}>Admins already have every permission.</Text>
                ) : null}
                {catalogue.isLoading ? <ActivityIndicator style={{ marginVertical: spacing.md }} /> : null}
                {(catalogue.data ?? []).map((permission) => (
                  <ToggleRow
                    key={permission.key}
                    label={permission.label}
                    hint={permission.description ?? undefined}
                    value={devotee.is_admin || granted.includes(permission.key)}
                    onChange={(next) => togglePermission(permission.key, next)}
                    disabled={busy || devotee.is_admin}
                    loading={savingKey === permission.key}
                  />
                ))}

                {!isSelf ? (
                  <>
                    <Text style={styles.section}>Actions</Text>
                    <ActionButton
                      title="Make standard devotee"
                      onPress={makeStandard}
                      disabled={busy || !hasAnyAccess}
                      loading={savingKey === "reset"}
                      variant="outline"
                    />
                    <ActionButton
                      title="Remove devotee"
                      onPress={remove}
                      disabled={busy}
                      loading={savingKey === "remove"}
                      variant="danger"
                    />
                  </>
                ) : null}
              </>
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function ToggleRow({
  label,
  hint,
  value,
  onChange,
  disabled,
  loading,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  loading?: boolean;
}) {
  return (
    <View style={styles.toggleRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.toggleLabel}>{label}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      {loading ? (
        <ActivityIndicator color={colors.saffron[500]} />
      ) : (
        <Switch
          value={value}
          onValueChange={onChange}
          disabled={disabled}
          accessibilityLabel={label}
          trackColor={{ true: colors.saffron[300], false: colors.neutral[200] }}
          thumbColor={value ? colors.saffron[500] : colors.neutral[0]}
        />
      )}
    </View>
  );
}

function ActionButton({
  title,
  onPress,
  disabled,
  loading,
  variant = "primary",
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: "primary" | "outline" | "danger";
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        variant === "outline" && styles.buttonOutline,
        variant === "danger" && styles.buttonDanger,
        (pressed || disabled) && { opacity: 0.55 },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variant === "primary" ? colors.neutral[0] : colors.saffron[600]} />
      ) : (
        <Text
          style={[
            styles.buttonText,
            variant === "outline" && { color: colors.saffron[700] },
            variant === "danger" && { color: colors.semantic.danger },
          ]}
        >
          {title}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    padding: spacing.lg,
  },
  sheet: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: spacing.lg,
    maxHeight: "90%",
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
  },
  header: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md, marginBottom: spacing.sm },
  title: { ...typography.h3, color: colors.text },
  subtitle: { ...typography.caption, color: colors.neutral[500] },
  close: { ...typography.h3, color: colors.neutral[500] },
  section: {
    ...typography.label,
    color: colors.neutral[600],
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginTop: spacing.lg,
    marginBottom: spacing.xs,
  },
  body: { ...typography.body, color: colors.neutral[700], marginVertical: spacing.md },
  hint: { ...typography.caption, color: colors.neutral[500], marginTop: 2 },
  error: {
    ...typography.caption,
    color: colors.semantic.danger,
    backgroundColor: "#FBE0DC",
    padding: spacing.sm,
    borderRadius: radii.sm,
  },
  toggleRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm },
  toggleLabel: { ...typography.bodyMedium, color: colors.text },
  button: {
    backgroundColor: colors.saffron[500],
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    alignItems: "center",
    marginTop: spacing.sm,
  },
  buttonOutline: { backgroundColor: "transparent", borderWidth: 1, borderColor: colors.saffron[300] },
  buttonDanger: { backgroundColor: "#FBE0DC" },
  buttonText: { ...typography.label, color: colors.neutral[0] },
});
