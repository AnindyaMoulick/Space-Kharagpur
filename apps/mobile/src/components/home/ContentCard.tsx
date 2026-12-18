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
 * Elevated editorial temple card with full-bleed framed media, gold-tinted
 * metadata pill, Cormorant/Inter typography hierarchy, and generous padding.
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
  imageHeight = 160,
  style,
  children,
}: {
  image?: ImageSourcePropType;
  title?: string;
  subtitle?: string;
  body?: string;
  meta?: string;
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
      {image ? (
        <View style={styles.imageWrap}>
          <Image source={image} style={[styles.image, { height: imageHeight }]} resizeMode="cover" />
        </View>
      ) : null}
      <View style={styles.bodyWrap}>
        {meta ? (
          <View style={styles.metaPill}>
            <Text style={styles.meta}>{meta}</Text>
          </View>
        ) : null}
        {title ? <Text style={styles.title}>{title}</Text> : null}
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        {body ? <Text style={styles.body}>{body}</Text> : null}
        {children}
        {footer ? <Text style={styles.footer}>{footer}</Text> : null}
      </View>
    </View>
  );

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
      borderRadius: radii.xl - 4,
      overflow: "hidden",
      borderWidth: 1,
      borderColor: homeColors.border,
      ...shadows.card,
    },
    pressed: {
      opacity: 0.88,
    },
    imageWrap: {
      backgroundColor: homeColors.surfaceIce,
      borderBottomWidth: 1,
      borderBottomColor: homeColors.border,
    },
    image: {
      width: "100%",
    },
    bodyWrap: {
      padding: spacing.lg,
      gap: spacing.xs + 2,
    },
    metaPill: {
      alignSelf: "flex-start",
      paddingHorizontal: 10,
      paddingVertical: 3,
      borderRadius: radii.full,
      backgroundColor: homeColors.goldSoft,
      marginBottom: 2,
    },
    meta: {
      ...typography.label,
      fontSize: 11,
      color: homeColors.gold,
    },
    title: {
      ...typography.bannerTitle,
      fontSize: 21,
      lineHeight: 27,
      color: homeColors.heading,
    },
    subtitle: {
      ...typography.body,
      color: homeColors.body,
    },
    body: {
      ...typography.body,
      fontSize: 14,
      lineHeight: 22,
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
