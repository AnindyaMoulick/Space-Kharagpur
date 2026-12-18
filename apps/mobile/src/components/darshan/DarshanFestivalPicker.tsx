import { useState } from "react";
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import type { DarshanAlbum } from "@space-kharagpur/api";
import { colors, fontFamily, radii, shadows, spacing, typography } from "@space-kharagpur/ui";
import { useDriveFolderCover } from "../../hooks/useDriveDarshan";
import { formatDarshanDate } from "../../utils/driveDarshan";
import { DrivePhoto } from "./DrivePhoto";
import { ChevronDownIcon } from "./DarshanIcons";

function AlbumRowThumb({ album }: { album: DarshanAlbum }) {
  const { photo } = useDriveFolderCover(album.drive_folder_id, album.cover_drive_file_id);
  if (!photo) {
    return (
      <View style={[styles.thumb, styles.thumbFallback]}>
        <Text style={styles.thumbGlyph}>🪔</Text>
      </View>
    );
  }
  return (
    <View style={styles.thumb}>
      <DrivePhoto photo={photo} style={StyleSheet.absoluteFill} contentFit="cover" spinnerColor={colors.accent} />
    </View>
  );
}

/**
 * Labeled "Select Festival" dropdown under the "Select festival" tab.
 * Lets users pick past festivals and immediately load the corresponding
 * Google Drive festival darshan album in the main gallery.
 */
export function DarshanFestivalPicker({
  albums,
  selectedAlbumId,
  onSelect,
  onOpenFullAlbum,
}: {
  albums: readonly DarshanAlbum[];
  selectedAlbumId: string | null;
  onSelect: (album: DarshanAlbum) => void;
  onOpenFullAlbum?: (album: DarshanAlbum) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = albums.find((a) => a.id === selectedAlbumId) ?? null;

  return (
    <View style={styles.fieldGroup}>
      <View style={styles.labelRow}>
        <Text style={styles.fieldLabel}>Select Festival</Text>
        {selected && onOpenFullAlbum ? (
          <Pressable onPress={() => onOpenFullAlbum(selected)} hitSlop={8} accessibilityRole="button">
            <Text style={styles.openAlbumLink}>Open full album →</Text>
          </Pressable>
        ) : null}
      </View>

      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Select Festival, currently ${selected ? selected.title : "none selected"}`}
        style={({ pressed }) => [styles.dropdown, pressed && styles.dropdownPressed]}
      >
        <Text style={[styles.dropdownValue, !selected && styles.placeholder]} numberOfLines={1}>
          {selected ? selected.title : albums.length > 0 ? "Choose a festival album" : "No festival albums yet"}
        </Text>
        <ChevronDownIcon color={colors.primaryDark} size={18} />
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => undefined}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Select Festival Album</Text>
              <Pressable onPress={() => setOpen(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
                <Text style={styles.closeGlyph}>✕</Text>
              </Pressable>
            </View>

            {albums.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyGlyph}>🪔</Text>
                <Text style={styles.emptyText}>No festival albums have been created yet.</Text>
              </View>
            ) : (
              <FlatList
                data={albums as DarshanAlbum[]}
                keyExtractor={(item) => item.id}
                style={styles.list}
                contentContainerStyle={styles.listContent}
                renderItem={({ item }) => {
                  const active = item.id === selectedAlbumId;
                  return (
                    <Pressable
                      onPress={() => {
                        onSelect(item);
                        setOpen(false);
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={({ pressed }) => [
                        styles.row,
                        active && styles.rowActive,
                        pressed && styles.rowPressed,
                      ]}
                    >
                      <AlbumRowThumb album={item} />

                      <View style={styles.rowText}>
                        <Text style={[styles.rowTitle, active && styles.rowTitleActive]} numberOfLines={1}>
                          {item.title}
                        </Text>
                        <Text style={styles.rowMeta} numberOfLines={1}>
                          {item.festival_date ? formatDarshanDate(item.festival_date) : item.badge_label || "Deity Darshan"}
                        </Text>
                      </View>

                      {active ? <Text style={styles.check}>✓</Text> : null}
                    </Pressable>
                  );
                }}
              />
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  fieldGroup: {
    gap: spacing.xs + 2,
  },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  fieldLabel: {
    fontFamily: fontFamily.semiBold,
    fontSize: 13,
    lineHeight: 18,
    color: colors.primaryDark,
    marginLeft: 2,
  },
  openAlbumLink: {
    fontFamily: fontFamily.semiBold,
    fontSize: 13,
    color: colors.accent,
  },
  dropdown: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
    borderRadius: radii.md + 2,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    paddingHorizontal: spacing.md + 2,
    minHeight: 50,
    gap: spacing.sm,
    ...shadows.card,
  },
  dropdownPressed: {
    opacity: 0.88,
  },
  dropdownValue: {
    fontFamily: fontFamily.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.textPrimary,
    flex: 1,
  },
  placeholder: {
    color: colors.neutral[400],
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(26, 18, 12, 0.48)",
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.lg,
  },
  sheet: {
    width: "100%",
    maxWidth: 400,
    maxHeight: "75%",
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: spacing.lg,
    gap: spacing.md,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sheetTitle: {
    ...typography.cardTitle,
    color: colors.textPrimary,
  },
  closeGlyph: {
    fontSize: 18,
    color: colors.textBody,
    paddingHorizontal: 4,
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: "transparent",
  },
  rowActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  rowPressed: {
    opacity: 0.85,
  },
  thumb: {
    width: 48,
    height: 48,
    borderRadius: radii.sm + 2,
    overflow: "hidden",
    backgroundColor: colors.neutral[200],
  },
  thumbFallback: {
    alignItems: "center",
    justifyContent: "center",
  },
  thumbGlyph: {
    fontSize: 20,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowTitle: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
  rowTitleActive: {
    color: colors.primaryDark,
    fontFamily: fontFamily.bold,
  },
  rowMeta: {
    ...typography.caption,
    color: colors.textBody,
  },
  check: {
    fontFamily: fontFamily.bold,
    fontSize: 16,
    color: colors.accent,
    paddingHorizontal: 4,
  },
  emptyBox: {
    alignItems: "center",
    paddingVertical: spacing.xl,
    gap: spacing.sm,
  },
  emptyGlyph: {
    fontSize: 28,
  },
  emptyText: {
    ...typography.body,
    color: colors.textBody,
    textAlign: "center",
  },
});
