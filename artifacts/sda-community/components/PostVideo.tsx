import React from "react";
import { StyleProp, StyleSheet, ViewStyle } from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";

export function PostVideo({
  uri,
  style,
  autoPlay = false,
  controls = true,
}: {
  uri: string;
  style?: StyleProp<ViewStyle>;
  autoPlay?: boolean;
  controls?: boolean;
}) {
  const player = useVideoPlayer({ uri, useCaching: true }, (instance) => {
    instance.loop = true;
    if (autoPlay) instance.play();
  });

  return (
    <VideoView
      player={player}
      style={[styles.video, style]}
      nativeControls={controls}
      contentFit="cover"
      allowsFullscreen
      allowsPictureInPicture
    />
  );
}

const styles = StyleSheet.create({
  video: { width: "100%", height: "100%", backgroundColor: "#111113" },
});
