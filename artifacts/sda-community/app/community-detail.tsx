import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Platform,
  RefreshControl,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Feather, Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import { useAuth } from "@clerk/clerk-expo";
import * as Haptics from "expo-haptics";
import {
  checkCommunityMembership,
  fetchCommunityById,
  fetchCommunityMembers,
  setCommunityMembership,
  type CommunityItem,
  type CommunityMemberItem,
} from "@/lib/community";
import { fetchPostsByCommunityId, togglePostLike, type FeedPost } from "@/lib/posts";
import { PostVideo } from "@/components/PostVideo";
import { getBackendErrorMessage } from "@/lib/supabase";

const ACCENT = "#6B7B5A";
const TABS = ["Posts", "About", "Members"] as const;

function initials(name: string) {
  return name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase();
}

function relativeTime(input: string) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(input).getTime()) / 1000));
  if (seconds < 60) return "now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  return `${Math.floor(seconds / 86400)}d`;
}

function MemberAvatar({ member, size = 42 }: { member: CommunityMemberItem; size?: number }) {
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
      {member.avatarUrl
        ? <Image source={{ uri: member.avatarUrl }} style={{ width: size, height: size, borderRadius: size / 2 }} />
        : <Text style={styles.avatarText}>{initials(member.fullName)}</Text>}
    </View>
  );
}

export default function CommunityDetailScreen() {
  const insets = useSafeAreaInsets();
  const { userId } = useAuth();
  const params = useLocalSearchParams<{ id?: string; name?: string; description?: string; memberCount?: string }>();
  const communityId = params.id ?? "";
  const topPad = Platform.OS === "web" ? 20 : insets.top;

  const [community, setCommunity] = useState<CommunityItem | null>(null);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [members, setMembers] = useState<CommunityMemberItem[]>([]);
  const [joined, setJoined] = useState(false);
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]>("Posts");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!communityId) {
      setError("Community not found.");
      setLoading(false);
      return;
    }

    setError(null);
    try {
      const found = await fetchCommunityById(communityId);
      if (!found) throw new Error("Community not found.");
      setCommunity(found);

      const [postRows, memberRows, membership] = await Promise.all([
        fetchPostsByCommunityId(communityId, 120, userId).catch(() => []),
        fetchCommunityMembers(communityId).catch(() => []),
        checkCommunityMembership(communityId, userId).catch(() => false),
      ]);
      setPosts(postRows);
      setMembers(memberRows);
      setJoined(membership);
    } catch (loadError) {
      if (params.name) {
        setCommunity({
          id: communityId,
          name: params.name,
          description: params.description ?? "",
          memberCount: Number(params.memberCount ?? 0),
          createdAt: new Date().toISOString(),
          isPrivate: false,
        });
      }
      setError(getBackendErrorMessage(loadError));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [communityId, params.description, params.memberCount, params.name, userId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function toggleMembership() {
    if (!userId || !community || joining) {
      if (!userId) Alert.alert("Sign in required", "Please sign in to join this community.");
      return;
    }
    setJoining(true);
    const nextJoined = !joined;
    try {
      const count = await setCommunityMembership(community.id, userId, nextJoined);
      setJoined(nextJoined);
      setCommunity((current) => current ? { ...current, memberCount: count } : current);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await fetchCommunityMembers(community.id).then(setMembers).catch(() => undefined);
    } catch (membershipError) {
      Alert.alert("Could not update membership", getBackendErrorMessage(membershipError));
    } finally {
      setJoining(false);
    }
  }

  async function toggleLike(post: FeedPost) {
    if (!userId) return Alert.alert("Sign in required", "Please sign in to like posts.");
    const nextLiked = !post.liked;
    setPosts((current) => current.map((item) => item.id === post.id
      ? { ...item, liked: nextLiked, likeCount: Math.max(0, item.likeCount + (nextLiked ? 1 : -1)) }
      : item));
    try {
      const count = await togglePostLike(post.id, userId, post.liked);
      setPosts((current) => current.map((item) => item.id === post.id ? { ...item, likeCount: count } : item));
    } catch {
      setPosts((current) => current.map((item) => item.id === post.id ? post : item));
    }
  }

  if (loading) {
    return <View style={styles.center}><ActivityIndicator color={ACCENT} /><Text style={styles.helper}>Loading community...</Text></View>;
  }

  if (!community) {
    return (
      <View style={styles.center}>
        <Ionicons name="people-outline" size={44} color="#636366" />
        <Text style={styles.emptyTitle}>Community unavailable</Text>
        <Text style={styles.helper}>{error}</Text>
        <TouchableOpacity style={styles.primaryButton} onPress={load}><Text style={styles.primaryButtonText}>Try again</Text></TouchableOpacity>
      </View>
    );
  }

  const refreshControl = <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={ACCENT} />;

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <StatusBar barStyle="light-content" backgroundColor="#0A0A0A" />

      <View style={styles.banner}>
        {community.coverUrl ? <Image source={{ uri: community.coverUrl }} style={StyleSheet.absoluteFillObject} /> : null}
        <TouchableOpacity onPress={() => router.back()} style={styles.roundButton}><Ionicons name="chevron-back" size={24} color="#FFF" /></TouchableOpacity>
        <View style={styles.bannerActions}>
          <TouchableOpacity
            style={styles.roundButton}
            onPress={() => router.push({ pathname: "/(tabs)/new-post", params: { communityId: community.id, communityName: community.name } })}
          ><Ionicons name="add" size={24} color="#FFF" /></TouchableOpacity>
          <TouchableOpacity style={styles.roundButton} onPress={() => Share.share({ message: `Join ${community.name} on SDA Community.` })}>
            <Feather name="share-2" size={19} color="#FFF" />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.communityHeader}>
        <View style={styles.communityIcon}><Ionicons name="people-outline" size={27} color="#D4E9CB" /></View>
        <View style={styles.communityMeta}>
          <Text style={styles.communityName}>{community.name}</Text>
          <Text style={styles.communityStats}>{community.memberCount.toLocaleString()} members · {community.isPrivate ? "Private" : "Public"}</Text>
        </View>
        <TouchableOpacity style={[styles.joinButton, joined && styles.joinedButton]} onPress={toggleMembership} disabled={joining}>
          {joining ? <ActivityIndicator size="small" color="#FFF" /> : <Text style={styles.joinText}>{joined ? "Joined" : "Join"}</Text>}
        </TouchableOpacity>
      </View>

      {error ? <TouchableOpacity style={styles.notice} onPress={load}><Ionicons name="cloud-offline-outline" size={16} color="#D4E9CB" /><Text style={styles.noticeText}>{error}</Text><Text style={styles.retryText}>Retry</Text></TouchableOpacity> : null}

      <View style={styles.tabBar}>
        {TABS.map((tab) => (
          <TouchableOpacity key={tab} style={styles.tab} onPress={() => setActiveTab(tab)}>
            <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>{tab}</Text>
            {activeTab === tab ? <View style={styles.tabIndicator} /> : null}
          </TouchableOpacity>
        ))}
      </View>

      {activeTab === "Posts" ? (
        <FlatList
          data={posts}
          keyExtractor={(post) => post.id}
          refreshControl={refreshControl}
          contentContainerStyle={{ paddingBottom: insets.bottom + 50 }}
          ListEmptyComponent={<View style={styles.empty}><Ionicons name="newspaper-outline" size={42} color="#3C3C3E" /><Text style={styles.emptyTitle}>No community posts yet</Text><Text style={styles.helper}>Be the first member to share something.</Text></View>}
          renderItem={({ item }) => (
            <View style={styles.postCard}>
              <TouchableOpacity style={styles.postHeader} onPress={() => router.push({ pathname: "/user-profile", params: { id: item.authorId } })}>
                <View style={styles.postAvatar}>{item.authorAvatarUrl ? <Image source={{ uri: item.authorAvatarUrl }} style={styles.postAvatarImage} /> : <Text style={styles.avatarText}>{initials(item.authorName)}</Text>}</View>
                <View style={{ flex: 1 }}><Text style={styles.postAuthor}>{item.authorName}</Text><Text style={styles.postTime}>{relativeTime(item.createdAt)}</Text></View>
              </TouchableOpacity>
              {item.mediaUrl ? item.mediaType === "video" ? <PostVideo uri={item.mediaUrl} style={styles.postMedia} /> : <Image source={{ uri: item.mediaUrl }} style={styles.postMedia} resizeMode="cover" /> : null}
              <TouchableOpacity onPress={() => router.push({ pathname: "/post/[id]", params: { id: item.id } })}><Text style={styles.postContent}>{item.caption}</Text></TouchableOpacity>
              <View style={styles.postActions}>
                <TouchableOpacity style={styles.action} onPress={() => toggleLike(item)}><Ionicons name={item.liked ? "heart" : "heart-outline"} size={20} color={item.liked ? "#FF3B5B" : "#8E8E93"} /><Text style={styles.actionText}>{item.likeCount}</Text></TouchableOpacity>
                <TouchableOpacity style={styles.action} onPress={() => router.push({ pathname: "/post/[id]", params: { id: item.id } })}><Ionicons name="chatbubble-outline" size={19} color="#8E8E93" /><Text style={styles.actionText}>{item.commentCount}</Text></TouchableOpacity>
              </View>
            </View>
          )}
        />
      ) : activeTab === "About" ? (
        <ScrollView refreshControl={refreshControl} contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 50 }}>
          <Text style={styles.sectionTitle}>About</Text>
          <Text style={styles.aboutText}>{community.description || "This community has not added a description yet."}</Text>
          <View style={styles.aboutCard}><Ionicons name={community.isPrivate ? "lock-closed-outline" : "globe-outline"} size={20} color="#D4E9CB" /><View><Text style={styles.aboutCardTitle}>{community.isPrivate ? "Private community" : "Public community"}</Text><Text style={styles.aboutCardText}>Created {new Date(community.createdAt).toLocaleDateString()}</Text></View></View>
        </ScrollView>
      ) : (
        <FlatList
          data={members}
          keyExtractor={(member) => member.id}
          refreshControl={refreshControl}
          contentContainerStyle={{ paddingBottom: insets.bottom + 50 }}
          ListEmptyComponent={<View style={styles.empty}><Ionicons name="people-outline" size={42} color="#3C3C3E" /><Text style={styles.emptyTitle}>No members loaded</Text></View>}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.memberRow} onPress={() => router.push({ pathname: "/user-profile", params: { id: item.id } })}>
              <MemberAvatar member={item} />
              <View style={{ flex: 1 }}><Text style={styles.memberName}>{item.fullName}</Text><Text style={styles.memberHandle}>{item.username ? `@${item.username}` : "SDA Community member"}</Text></View>
              {item.role !== "member" ? <View style={styles.roleBadge}><Text style={styles.roleText}>{item.role}</Text></View> : null}
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0A0A" },
  center: { flex: 1, backgroundColor: "#0A0A0A", alignItems: "center", justifyContent: "center", gap: 12, paddingHorizontal: 28 },
  helper: { color: "#8E8E93", fontSize: 14, textAlign: "center" },
  empty: { alignItems: "center", paddingTop: 70, gap: 10, paddingHorizontal: 24 },
  emptyTitle: { color: "#FFF", fontSize: 17, fontWeight: "700", textAlign: "center" },
  primaryButton: { marginTop: 6, backgroundColor: ACCENT, borderRadius: 18, paddingHorizontal: 18, paddingVertical: 9 },
  primaryButtonText: { color: "#FFF", fontWeight: "700" },
  banner: { height: 92, backgroundColor: "#172015", flexDirection: "row", justifyContent: "space-between", padding: 8, overflow: "hidden" },
  bannerActions: { flexDirection: "row", gap: 6 },
  roundButton: { width: 38, height: 38, borderRadius: 19, backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center" },
  communityHeader: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#2C2C2E" },
  communityIcon: { width: 54, height: 54, borderRadius: 16, backgroundColor: "#263422", alignItems: "center", justifyContent: "center" },
  communityMeta: { flex: 1 },
  communityName: { color: "#FFF", fontSize: 17, fontWeight: "800" },
  communityStats: { color: "#8E8E93", fontSize: 12, marginTop: 4 },
  joinButton: { minWidth: 74, height: 34, borderRadius: 17, paddingHorizontal: 14, backgroundColor: ACCENT, alignItems: "center", justifyContent: "center" },
  joinedButton: { backgroundColor: "#2C2C2E", borderWidth: 1, borderColor: "#48484A" },
  joinText: { color: "#FFF", fontSize: 13, fontWeight: "800" },
  notice: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#182116", paddingHorizontal: 14, paddingVertical: 9 },
  noticeText: { color: "#D4E9CB", fontSize: 12, flex: 1 },
  retryText: { color: "#FFF", fontSize: 12, fontWeight: "800" },
  tabBar: { flexDirection: "row", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#2C2C2E" },
  tab: { flex: 1, alignItems: "center", paddingVertical: 12, position: "relative" },
  tabText: { color: "#8E8E93", fontSize: 14, fontWeight: "600" },
  tabTextActive: { color: "#FFF" },
  tabIndicator: { position: "absolute", bottom: 0, left: "25%", right: "25%", height: 2, borderRadius: 2, backgroundColor: ACCENT },
  avatar: { overflow: "hidden", backgroundColor: "#4A6741", alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#FFF", fontWeight: "800", fontSize: 13 },
  postCard: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#1C1C1E", paddingVertical: 14 },
  postHeader: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, marginBottom: 10 },
  postAvatar: { width: 38, height: 38, borderRadius: 19, overflow: "hidden", backgroundColor: "#4A6741", alignItems: "center", justifyContent: "center" },
  postAvatarImage: { width: 38, height: 38 },
  postAuthor: { color: "#FFF", fontSize: 14, fontWeight: "700" },
  postTime: { color: "#73737A", fontSize: 11, marginTop: 2 },
  postMedia: { width: "100%", aspectRatio: 16 / 10, backgroundColor: "#111113" },
  postContent: { color: "#E5E5EA", fontSize: 14, lineHeight: 21, paddingHorizontal: 14, paddingTop: 11 },
  postActions: { flexDirection: "row", gap: 20, paddingHorizontal: 10, paddingTop: 8 },
  action: { flexDirection: "row", alignItems: "center", gap: 5, padding: 5 },
  actionText: { color: "#8E8E93", fontSize: 12 },
  sectionTitle: { color: "#FFF", fontSize: 17, fontWeight: "800", marginBottom: 10 },
  aboutText: { color: "#C7C7CC", fontSize: 14, lineHeight: 22 },
  aboutCard: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 20, padding: 14, borderRadius: 14, backgroundColor: "#141416", borderWidth: StyleSheet.hairlineWidth, borderColor: "#2C2C2E" },
  aboutCardTitle: { color: "#FFF", fontSize: 14, fontWeight: "700" },
  aboutCardText: { color: "#8E8E93", fontSize: 12, marginTop: 3 },
  memberRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#1C1C1E" },
  memberName: { color: "#FFF", fontSize: 14, fontWeight: "700" },
  memberHandle: { color: "#73737A", fontSize: 12, marginTop: 2 },
  roleBadge: { borderRadius: 10, backgroundColor: "#263422", paddingHorizontal: 8, paddingVertical: 4 },
  roleText: { color: "#D4E9CB", fontSize: 10, fontWeight: "800", textTransform: "capitalize" },
});
