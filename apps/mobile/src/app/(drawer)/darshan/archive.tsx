import { useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { router } from "expo-router";
import { useDarshanArchive, todayDateString, type Darshan, type DarshanSlot } from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { SLOT_LABELS, SLOT_ORDER } from "../../../constants/darshan";
import { DarshanThumb } from "../../../components/darshan/DarshanImage";
import { usePullToRefresh } from "../../../hooks/usePullToRefresh";

const COLUMNS = 3;
const GAP = spacing.sm;
/**
 * Each tile is 30% of the window width — three per row with the leftover 10%
 * spent on the outer padding and the two gaps. Measured off the live window
 * (not a module-level Dimensions snapshot) so rotation and split-screen
 * resize the grid instead of leaving one full-width column behind.
 */
const TILE_FRACTION = 0.3;

type DateMode = "all" | "month" | "date";

export default function DarshanArchiveScreen() {
  const refreshControl = usePullToRefresh();
  const { width } = useWindowDimensions();
  const tileSize = Math.floor(width * TILE_FRACTION);
  const [mode, setMode] = useState<DateMode>("all");
  const [month, setMonth] = useState(todayDateString().slice(0, 7)); // "YYYY-MM"
  const [dateInput, setDateInput] = useState(todayDateString());
  const [slot, setSlot] = useState<DarshanSlot | undefined>(undefined);

  const filters = useMemo(
    () => ({
      date: mode === "date" ? dateInput : undefined,
      month: mode === "month" ? month : undefined,
      slot,
    }),
    [mode, dateInput, month, slot],
  );

  const { data, isLoading, error, fetchNextPage, hasNextPage, isFetchingNextPage } = useDarshanArchive(filters);
  const items = useMemo(() => data?.pages.flatMap((page) => page.items) ?? [], [data]);

  const shiftMonth = (delta: number) => {
    const [year, m] = month.split("-").map(Number);
    const base = new Date(year as number, (m as number) - 1 + delta, 1);
    setMonth(`${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, "0")}`);
  };

  const openViewer = (darshan: Darshan) => {
    router.push({
      pathname: "/darshan/[id]",
      params: {
        id: darshan.id,
        context: "archive",
        ...(filters.date ? { date: filters.date } : {}),
        ...(filters.month ? { month: filters.month } : {}),
        ...(filters.slot ? { slot: filters.slot } : {}),
      },
    });
  };

  return (
    <View style={styles.container}>
      <View style={styles.filterBar}>
        <View style={styles.modeRow}>
          <FilterChip label="All" active={mode === "all"} onPress={() => setMode("all")} />
          <FilterChip label="By month" active={mode === "month"} onPress={() => setMode("month")} />
          <FilterChip label="By date" active={mode === "date"} onPress={() => setMode("date")} />
        </View>

        {mode === "month" ? (
          <View style={styles.monthJump}>
            <Pressable onPress={() => shiftMonth(-1)} style={styles.monthArrow} accessibilityLabel="Previous month">
              <Text style={styles.monthArrowText}>‹</Text>
            </Pressable>
            <Text style={styles.monthLabel}>{month}</Text>
            <Pressable onPress={() => shiftMonth(1)} style={styles.monthArrow} accessibilityLabel="Next month">
              <Text style={styles.monthArrowText}>›</Text>
            </Pressable>
          </View>
        ) : null}

        {mode === "date" ? (
          <TextInput
            value={dateInput}
            onChangeText={setDateInput}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={colors.neutral[400]}
            style={styles.dateInput}
          />
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.slotRow}>
          <FilterChip label="All slots" active={!slot} onPress={() => setSlot(undefined)} />
          {SLOT_ORDER.map((s) => (
            <FilterChip key={s} label={SLOT_LABELS[s]} active={slot === s} onPress={() => setSlot(s)} />
          ))}
        </ScrollView>
      </View>

      {isLoading ? (
        <View style={styles.centered}>
          <Text style={typography.body}>Loading archive…</Text>
        </View>
      ) : error ? (
        <View style={styles.centered}>
          <Text style={[typography.body, { color: colors.semantic.danger }]}>Couldn't load archive.</Text>
        </View>
      ) : items.length === 0 ? (
        <View style={styles.centered}>
          <Text style={typography.body}>No darshans match this filter.</Text>
        </View>
      ) : (
        <FlatList
          refreshControl={refreshControl}
          data={items}
          key={COLUMNS}
          numColumns={COLUMNS}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.grid}
          columnWrapperStyle={styles.row}
          ItemSeparatorComponent={() => <View style={{ height: GAP }} />}
          onEndReachedThreshold={0.5}
          onEndReached={() => {
            if (hasNextPage && !isFetchingNextPage) fetchNextPage();
          }}
          renderItem={({ item }) => (
            <Pressable style={{ width: tileSize }} onPress={() => openViewer(item)}>
              <DarshanThumb darshan={item} style={[styles.tileImage, { width: tileSize, height: tileSize }]} />
              <Text style={styles.tileDate} numberOfLines={1}>
                {item.darshan_date}
              </Text>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

function FilterChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.neutral[50],
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xxl,
  },
  filterBar: {
    padding: spacing.lg,
    gap: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral[200],
    backgroundColor: colors.neutral[0],
  },
  modeRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  monthJump: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.lg,
  },
  monthArrow: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  monthArrowText: {
    fontSize: 24,
    color: colors.saffron[600],
  },
  monthLabel: {
    ...typography.bodyMedium,
    color: colors.text,
    minWidth: 80,
    textAlign: "center",
  },
  dateInput: {
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.neutral[50],
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  slotRow: {
    flexDirection: "row",
  },
  chip: {
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: colors.neutral[100],
    marginRight: spacing.sm,
  },
  chipActive: {
    backgroundColor: colors.saffron[500],
  },
  chipText: {
    ...typography.label,
    color: colors.neutral[600],
  },
  chipTextActive: {
    color: colors.neutral[0],
  },
  grid: {
    padding: spacing.md,
    paddingBottom: spacing.huge,
  },
  // space-between rather than a fixed gap: the tiles are a fraction of the
  // window, so the leftover width belongs between them.
  row: {
    justifyContent: "space-between",
  },
  tileImage: {
    borderRadius: radii.sm,
    backgroundColor: colors.neutral[200],
  },
  tileDate: {
    ...typography.caption,
    color: colors.neutral[500],
    marginTop: 2,
  },
});
