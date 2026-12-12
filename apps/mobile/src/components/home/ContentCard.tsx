import type { ReactNode } from "react";
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { router, type Href } from "expo-router";
import { radii, shadows, spacing, typography } from "@space-kharagpur/ui";
import { useHomeStyles, type HomeColors } from "../../constants/homeTheme";

/**
 * The standard white card: radius 16, no border, one soft shadow, 16 of
 * padding. Everything on the home screen that isn't a banner or the darshan
 * hero is one of these.
 *
 * Composition over props: `image` and the text slots cover the common
 * shapes (event card, inspiration card), and anything more particular goes
 * in as `children` instead of growing another prop.
 */
export function ContentCard({
  image,
  title,
  subtitle,
  body,
  meta,
  footer,
  href,
  onPress,
  width,
  imageHeight = 150,
  style,
  children,
}: {
  /** Either a bundled `require(...)` asset or `{ uri }` for a remote one. */
  image?: ImageSourcePropType;
  title?: string;
  /** One-liner under the title — sans, warm brown. */
  subtitle?: string;
  /** Long copy. Same warm brown, generous line height. */
  body?: string;
  /** Italic metadata line (speaker names, dates). */
  meta?: string;
  /** Right-aligned action line, e.g. "See Event →". */
  footer?: string;
  href?: Href;
  onPress?: () => void;
  width?: number;
  imageHeight?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const styles = useHomeStyles(makeStyles);
  const content = (
    <View style={[styles.card, width !== undefined && { width }, style]}>
      {image ? <Image source={image} style={[styles.image, { height: imageHeight }]} /> : null}
      {title ? <Text style={styles.title}>{title}</Text> : null}
      {meta ? <Text style={styles.meta}>{meta}</Text> : null}
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      {body ? <Text style={styles.body}>{body}</Text> : null}
      {children}
      {footer ? <Text style={styles.footer}>{footer}</Text> : null}
    </View>
  );

  // router.push rather than <Link asChild>: Link's Slot drops a style
  // *function* from its child, which silently loses the pressed state.
  const handlePress = href ? () => router.push(href) : onPress;
  if (handlePress) {
    return (
      <Pressable onPress={handlePress} style={({ pressed }) => (pressed ? styles.pressed : undefined)}>
        {content}
      </Pressable>
    );
  }
  return content;
}

const makeStyles = (homeColors: HomeColors) =>
  StyleSheet.create({
  card: {
    backgroundColor: homeColors.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.xs,
    borderWidth: 1,
    borderColor: homeColors.border,
    ...shadows.card,
  },
  pressed: {
    opacity: 0.85,
  },
  image: {
    width: "100%",
    borderRadius: radii.md,
    backgroundColor: homeColors.surfaceIce,
    marginBottom: spacing.sm,
  },
  title: {
    ...typography.cardTitle,
    color: homeColors.heading,
  },
  meta: {
    ...typography.meta,
    color: homeColors.body,
  },
  subtitle: {
    ...typography.body,
    color: homeColors.body,
  },
  body: {
    ...typography.body,
    color: homeColors.body,
  },
  footer: {
    ...typography.label,
    fontSize: 13,
    color: homeColors.accent,
    alignSelf: "flex-end",
    marginTop: spacing.sm,
  },
});
