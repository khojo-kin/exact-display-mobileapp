import React, { useEffect, useMemo } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";

function TypingDot({ delay, color }: { delay: number; color: string }) {
  const animation = useMemo(() => new Animated.Value(0), []);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(animation, { toValue: 1, duration: 280, useNativeDriver: true }),
        Animated.timing(animation, { toValue: 0, duration: 280, useNativeDriver: true }),
        Animated.delay(Math.max(0, 520 - delay)),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [animation, delay]);

  return (
    <Animated.View
      style={[
        styles.dot,
        {
          backgroundColor: color,
          opacity: animation.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }),
          transform: [{ translateY: animation.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) }],
        },
      ]}
    />
  );
}

export function TypingIndicator({ name, color = "#8E8E93" }: { name?: string; color?: string }) {
  return (
    <View style={styles.row} accessibilityLabel={`${name ?? "Someone"} is typing`}>
      <View style={styles.bubble}>
        <TypingDot delay={0} color={color} />
        <TypingDot delay={120} color={color} />
        <TypingDot delay={240} color={color} />
      </View>
      <Text style={[styles.label, { color }]}>{name ? `${name} is typing` : "Typing"}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  bubble: {
    height: 28,
    minWidth: 46,
    paddingHorizontal: 9,
    borderRadius: 14,
    backgroundColor: "rgba(142,142,147,0.14)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  label: { fontSize: 11, fontWeight: "500" },
});
