import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, View } from "react-native";

export function PresenceDot({ online, size = 11 }: { online: boolean; size?: number }) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!online) {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 900, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [online, pulse]);

  if (!online) return null;

  return (
    <View style={[styles.wrap, { width: size + 8, height: size + 8 }]}>
      <Animated.View
        style={[
          styles.pulse,
          {
            width: size + 8,
            height: size + 8,
            borderRadius: (size + 8) / 2,
            opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }),
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1.25] }) }],
          },
        ]}
      />
      <View style={[styles.dot, { width: size, height: size, borderRadius: size / 2 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", justifyContent: "center" },
  pulse: { position: "absolute", backgroundColor: "#34C759" },
  dot: { backgroundColor: "#34C759", borderWidth: 2, borderColor: "#0A0A0A" },
});
