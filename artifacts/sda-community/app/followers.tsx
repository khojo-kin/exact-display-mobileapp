import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  Platform,
  StatusBar,
  RefreshControl,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { useAuth } from "@clerk/clerk-expo";
import { useFocusEffect } from "@react-navigation/native";
import { fetchFollowMembers, followUser, unfollowUser, type FollowMember } from "@/lib/follows";

function AvatarCircle({ name, avatarUrl, size = 46 }: { name: string; avatarUrl?: string; size?: number }) {
  const initials = name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: "#4A6741", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      {avatarUrl ? <Image source={{ uri: avatarUrl }} style={{ width: size, height: size }} /> : (
        <Text style={{ color: "#FFF", fontWeight: "700", fontSize: size * 0.36 }}>{initials}</Text>
      )}
    </View>
  );
}

export default function FollowersScreen() {
  const insets = useSafeAreaInsets();
  const { userId } = useAuth();
  const { type, username, id } = useLocalSearchParams<{ type?: string; username?: string; id?: string }>();
  const topPad = Platform.OS === "web" ? 20 : insets.top;

  const listType = type === "following" ? "following" : "followers";
  const title = listType === "following" ? "Following" : "Followers";
  const subtitle = username ? `${username}'s ${title.toLowerCase()}` : undefined;
  const profileId = id ?? userId;

  const [members, setMembers] = useState<FollowMember[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [changingIds, setChangingIds] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    if (!profileId) {
      setError("Sign in to see followers.");
      setLoading(false);
      setRefreshing(false);
      return;
    }
    setError(null);
    try {
      setMembers(await fetchFollowMembers(profileId, listType, userId));
    } catch (loadError: any) {
      setError(loadError?.message ?? "Followers could not be loaded.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [listType, profileId, userId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function toggleFollow(member: FollowMember) {
    if (!userId || member.id === userId || changingIds.has(member.id)) return;
    Haptics.selectionAsync();
    setChangingIds((previous) => new Set(previous).add(member.id));
    setMembers((previous) => previous.map((item) => item.id === member.id ? { ...item, isFollowing: !member.isFollowing } : item));
    try {
      if (member.isFollowing) await unfollowUser(userId, member.id);
      else await followUser(userId, member.id);
    } catch {
      setMembers((previous) => previous.map((item) => item.id === member.id ? { ...item, isFollowing: member.isFollowing } : item));
    } finally {
      setChangingIds((previous) => { const next = new Set(previous); next.delete(member.id); return next; });
    }
  }

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return members;
    return members.filter((member) =>
      member.fullName.toLowerCase().includes(query) ||
      member.username?.toLowerCase().includes(query) ||
      member.bio?.toLowerCase().includes(query)
    );
  }, [members, search]);

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <StatusBar barStyle="light-content" backgroundColor="#0A0A0A" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>{title}</Text>
          {subtitle && <Text style={styles.headerSub}>{subtitle}</Text>}
        </View>
        <Text style={styles.memberCount}>{filtered.length}</Text>
      </View>

      {/* Search */}
      <View style={styles.searchRow}>
        <Ionicons name="search-outline" size={16} color="#636366" />
        <TextInput
          style={styles.searchInput}
          placeholder={`Search ${title.toLowerCase()}...`}
          placeholderTextColor="#636366"
          value={search}
          onChangeText={setSearch}
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch("")}>
            <Ionicons name="close-circle" size={18} color="#636366" />
          </TouchableOpacity>
        )}
      </View>


      {/* List */}
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 60 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor="#6B7B5A" />}
        ItemSeparatorComponent={() => (
          <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: "#1C1C1E", marginLeft: 74 }} />
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            {loading ? <ActivityIndicator color="#6B7B5A" /> : <Ionicons name={error ? "cloud-offline-outline" : "people-outline"} size={48} color="#3C3C3E" />}
            <Text style={styles.emptyText}>{loading ? `Loading ${title.toLowerCase()}...` : error ?? `No ${title.toLowerCase()} yet`}</Text>
            {error ? <TouchableOpacity style={styles.retryBtn} onPress={load}><Text style={styles.retryText}>Try again</Text></TouchableOpacity> : null}
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.row}
            activeOpacity={0.8}
            onPress={() => router.push({ pathname: "/user-profile", params: { id: item.id } })}
          >
            <AvatarCircle name={item.fullName} avatarUrl={item.avatarUrl} />
            <View style={styles.info}>
              <View style={styles.nameRow}>
                <Text style={styles.name}>{item.fullName}</Text>
                {item.accountType !== "personal" ? <Ionicons name="briefcase-outline" size={12} color="#8AA477" /> : null}
              </View>
              <Text style={styles.desc} numberOfLines={1}>{item.username ? `@${item.username}` : item.category ?? item.bio ?? "SDA Community member"}</Text>
            </View>
            {item.id !== userId ? (
              <TouchableOpacity
                style={[styles.followBtn, item.isFollowing && styles.followingBtn, changingIds.has(item.id) && { opacity: 0.55 }]}
                onPress={() => toggleFollow(item)}
                activeOpacity={0.75}
                disabled={changingIds.has(item.id)}
              >
                <Text style={[styles.followBtnText, item.isFollowing && styles.followingBtnText]}>
                  {item.isFollowing ? "Following" : "Follow"}
                </Text>
              </TouchableOpacity>
            ) : null}
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0A0A" },

  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#2C2C2E",
  },
  backBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  headerTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "700" },
  headerSub: { color: "#8E8E93", fontSize: 12, marginTop: 1 },
  memberCount: { color: "#636366", fontSize: 14, width: 32, textAlign: "right" },

  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1C1C1E",
    borderRadius: 12,
    marginHorizontal: 16,
    marginTop: 12,
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: { flex: 1, color: "#FFFFFF", fontSize: 15, paddingVertical: 10 },

  filtersRow: { marginTop: 10 },
  filtersContent: { paddingLeft: 14, paddingRight: 22, gap: 8, paddingBottom: 10, alignItems: "center" },
  filterPill: {
    paddingHorizontal: 16, paddingVertical: 7, borderRadius: 20,
    backgroundColor: "#1C1C1E", borderWidth: StyleSheet.hairlineWidth, borderColor: "#2C2C2E",
  },
  filterPillActive: { backgroundColor: "#4A6741", borderColor: "#6B7B5A" },
  filterText: { color: "#8E8E93", fontSize: 13, fontWeight: "500" },
  filterTextActive: { color: "#FFFFFF", fontWeight: "600" },

  row: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 16, paddingVertical: 12, gap: 12,
  },
  info: { flex: 1 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 2 },
  name: { color: "#FFFFFF", fontSize: 15, fontWeight: "600" },
  roleBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  roleText: { fontSize: 10, fontWeight: "600" },
  desc: { color: "#636366", fontSize: 12, marginBottom: 2 },
  streak: { color: "#8E8E93", fontSize: 11 },

  followBtn: {
    paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20,
    backgroundColor: "#1C1C1E", borderWidth: StyleSheet.hairlineWidth, borderColor: "#3C3C3E",
    minWidth: 82, alignItems: "center",
  },
  followingBtn: { backgroundColor: "#4A6741", borderColor: "#4A6741" },
  followBtnText: { color: "#AEAEB2", fontSize: 13, fontWeight: "600" },
  followingBtnText: { color: "#FFFFFF" },

  empty: { alignItems: "center", paddingTop: 80, gap: 12 },
  emptyText: { color: "#8E8E93", fontSize: 15, textAlign: "center", paddingHorizontal: 24 },
  retryBtn: { backgroundColor: "#4A6741", borderRadius: 18, paddingHorizontal: 16, paddingVertical: 8 },
  retryText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
});
