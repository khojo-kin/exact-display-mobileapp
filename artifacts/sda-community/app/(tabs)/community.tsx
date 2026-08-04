import React, { useCallback, useMemo, useState } from "react";
import {
  FlatList,
  Platform,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import { fetchCommunitySnapshot, type CommunityItem, type CommunityPostItem } from "@/lib/community";
import { useTheme } from "@/hooks/useTheme";

const webBlur = Platform.OS === "web"
  ? ({ backdropFilter: "blur(24px)", WebkitBackdropFilter: "blur(24px)" } as any)
  : {};

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function relativeTime(input: string) {
  const ms = Date.now() - new Date(input).getTime();
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

export default function CommunityScreen() {
  const insets = useSafeAreaInsets();
  const { t } = useTheme();
  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [communities, setCommunities] = useState<CommunityItem[]>([]);
  const [feed, setFeed] = useState<CommunityPostItem[]>([]);

  const load = useCallback(async () => {
    setNotice(null);
    try {
      const snapshot = await fetchCommunitySnapshot(30, 80);
      setCommunities(snapshot.communities);
      setFeed(snapshot.feed);
      setNotice(snapshot.notice ?? null);
    } catch (loadError: any) {
      setNotice(loadError?.message ?? "Community could not refresh right now.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const communityStrip = useMemo(() => {
    if (!communities.length) {
      return (
        <View style={styles.emptyCommunities}>
          <Text style={styles.emptyText}>No real communities found yet.</Text>
        </View>
      );
    }

    return (
      <FlatList
        horizontal
        data={communities}
        keyExtractor={(item) => item.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 14, gap: 10 }}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.communityPill}
            onPress={() => router.push({
              pathname: "/community-detail",
              params: {
                id: item.id,
                name: item.name,
                description: item.description,
                memberCount: String(item.memberCount),
              },
            })}
          >
            <Text style={styles.communityPillTitle} numberOfLines={1}>{item.name}</Text>
            <Text style={styles.communityPillMeta}>{item.memberCount} members</Text>
          </TouchableOpacity>
        )}
      />
    );
  }, [communities]);

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: t.bg },
        Platform.OS === "web"
          ? ({
              backgroundImage:
                "radial-gradient(ellipse at 70% 20%, rgba(59,91,219,0.08) 0%, transparent 50%), radial-gradient(ellipse at 20% 80%, rgba(107,123,90,0.07) 0%, transparent 50%)",
            } as any)
          : {},
      ]}
    >
      <StatusBar barStyle={t.statusBar} backgroundColor={t.bg} />

      <View style={[styles.header, { paddingTop: topPad }, webBlur]}> 
        <Text style={styles.headerTitle}>Community</Text>
        <TouchableOpacity onPress={() => router.push("/new-community" as any)} style={styles.headerBtn}>
          <Ionicons name="add-circle-outline" size={22} color="#fff" />
        </TouchableOpacity>
      </View>

      <Text style={styles.sectionLabel}>Communities</Text>
      {notice ? (
        <TouchableOpacity style={styles.offlineBanner} onPress={load} activeOpacity={0.8}>
          <Ionicons name="cloud-offline-outline" size={17} color="#D4E9CB" />
          <Text style={styles.offlineText}>{notice}</Text>
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      ) : null}
      {communityStrip}

      <Text style={[styles.sectionLabel, { marginTop: 14 }]}>Community Feed</Text>

      {loading ? (
        <View style={styles.center}><Text style={styles.helper}>Loading community feed...</Text></View>
      ) : (
        <FlatList
          data={feed}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: insets.bottom + 36 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
          ListEmptyComponent={
            <View style={styles.center}>
              <Ionicons name="newspaper-outline" size={32} color="#8E8E93" />
              <Text style={[styles.helper, { marginTop: 8 }]}>No real posts available yet.</Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.postCard} onPress={() => router.push({ pathname: "/post/[id]", params: { id: item.id } })}>
              <View style={styles.postHeader}>
                <View style={styles.postAvatar}>
                  <Text style={styles.postAvatarText}>{initials(item.authorName)}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.postAuthor}>{item.authorName}</Text>
                  <Text style={styles.postMeta}>{relativeTime(item.createdAt)}</Text>
                </View>
                {item.mediaType === "video" && <Ionicons name="videocam" size={16} color="#6B7B5A" />}
              </View>
              <Text style={styles.postBody}>{item.caption || "No caption"}</Text>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#07070A" },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.07)",
  },
  headerTitle: { color: "#fff", fontSize: 24, fontWeight: "700" },
  headerBtn: { padding: 4 },
  sectionLabel: {
    color: "#8E8E93",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    marginHorizontal: 16,
    marginBottom: 8,
  },
  communityPill: {
    width: 170,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.10)",
    backgroundColor: "rgba(28,28,34,0.76)",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  communityPillTitle: { color: "#fff", fontSize: 14, fontWeight: "700" },
  communityPillMeta: { color: "#8E8E93", fontSize: 12, marginTop: 4 },
  emptyCommunities: {
    marginHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    padding: 12,
    backgroundColor: "rgba(28,28,34,0.76)",
  },
  emptyText: { color: "#8E8E93", fontSize: 13 },
  offlineBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 14,
    marginBottom: 10,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(138,164,119,0.35)",
    backgroundColor: "rgba(74,103,65,0.20)",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  offlineText: { color: "#D4E9CB", fontSize: 12, flex: 1, lineHeight: 17 },
  retryText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  center: { alignItems: "center", justifyContent: "center", paddingTop: 42, paddingHorizontal: 20 },
  helper: { color: "#B3B3B8", fontSize: 14 },
  postCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.09)",
    borderTopColor: "rgba(255,255,255,0.14)",
    backgroundColor: "rgba(24,24,30,0.78)",
    padding: 14,
    marginBottom: 10,
  },
  postHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  postAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#3B5BDB",
  },
  postAvatarText: { color: "#fff", fontWeight: "700", fontSize: 12 },
  postAuthor: { color: "#fff", fontSize: 14, fontWeight: "600" },
  postMeta: { color: "#8E8E93", fontSize: 12, marginTop: 2 },
  postBody: { color: "#E5E5EA", fontSize: 14, lineHeight: 21, marginTop: 10 },
});
