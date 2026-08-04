import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Image,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Pressable,
  Linking,
} from "react-native";
import { Ionicons, Feather } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import { useAuth } from "@clerk/clerk-expo";
import { useFocusEffect } from "@react-navigation/native";
import { fetchPostsByUserId, type FeedPost } from "@/lib/posts";
import { fetchProfileByNameOrId, fetchSuggestedProfiles, type AppProfile } from "@/lib/profiles";
import { ensureDirectConversation } from "@/lib/chat";
import { followUser, unfollowUser, checkIsFollowing, getFollowingIds } from "@/lib/follows";
import { usePresence } from "@/hooks/usePresence";
import { PresenceDot } from "@/components/PresenceDot";

const { width: SCREEN_W } = Dimensions.get("window");
const GRID_SIZE = (SCREEN_W - 4) / 3;

function initials(name: string) {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export default function UserProfileScreen() {
  const { name, id } = useLocalSearchParams<{ name?: string; id?: string }>();
  const insets = useSafeAreaInsets();
  const { userId } = useAuth();
  const { isOnline } = usePresence();
  const topPad = Platform.OS === "web" ? 20 : insets.top;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [following, setFollowing] = useState(false);
  const [followInProgress, setFollowInProgress] = useState(false);
  const [followerCount, setFollowerCount] = useState<number | null>(null);
  const [followingCount, setFollowingCount] = useState<number | null>(null);
  const [profile, setProfile] = useState<AppProfile | null>(null);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [suggested, setSuggested] = useState<AppProfile[]>([]);
  const [followedIds, setFollowedIds] = useState<Set<string>>(new Set());
  const [followingInProgress, setFollowingInProgress] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const identifier = (id ?? name ?? "").trim();
      if (!identifier) {
        setProfile(null);
        setPosts([]);
        setSuggested([]);
        setLoading(false);
        setError("Profile not found.");
        return;
      }

      const found = await fetchProfileByNameOrId(identifier);
      if (!found) {
        setProfile(null);
        setPosts([]);
        setSuggested([]);
        setLoading(false);
        setError("Profile not found.");
        return;
      }

      const excludeIds = [found.id, userId ?? ""].filter(Boolean);
      const [gridPosts, suggestedProfiles, isAlreadyFollowing, followerRes, followingRes] = await Promise.all([
        fetchPostsByUserId(found.id, 120),
        fetchSuggestedProfiles(excludeIds, 12),
        userId ? checkIsFollowing(userId, found.id) : Promise.resolve(false),
        (await import("@/lib/supabase")).supabase
          .from("follows")
          .select("*", { count: "exact", head: true })
          .eq("following_id", found.id),
        (await import("@/lib/supabase")).supabase
          .from("follows")
          .select("*", { count: "exact", head: true })
          .eq("follower_id", found.id),
      ]);

      setProfile(found);
      setPosts(gridPosts);
      setSuggested(suggestedProfiles);
      setFollowing(isAlreadyFollowing);
      if (followerRes.count != null) setFollowerCount(followerRes.count);
      if (followingRes.count != null) setFollowingCount(followingRes.count);

      if (gridPosts.length === 0 && userId) {
        const alreadyFollowingIds = await getFollowingIds(userId);
        setFollowedIds(new Set(alreadyFollowingIds));
      }
    } catch (loadError: any) {
      setError(loadError?.message ?? "Unable to load profile.");
    } finally {
      setLoading(false);
    }
  }, [id, name, userId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const title = useMemo(() => {
    if (!profile) return "Profile";
    return profile.username ? `@${profile.username}` : profile.fullName;
  }, [profile]);

  async function handleMessage() {
    if (!userId || !profile) return;
    try {
      const conversationId = await ensureDirectConversation(userId, profile.id);
      router.push({ pathname: "/dm/[id]", params: { id: conversationId } });
    } catch {
      router.push({ pathname: "/dm/[id]", params: { id: profile.id } });
    }
  }

  async function handleToggleMainFollow() {
    if (!userId || !profile || followInProgress) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setFollowInProgress(true);
    const wasFollowing = following;
    setFollowing(!wasFollowing);
    setFollowerCount((c) => c != null ? Math.max(0, c + (wasFollowing ? -1 : 1)) : c);
    try {
      if (wasFollowing) {
        await unfollowUser(userId, profile.id);
      } else {
        await followUser(userId, profile.id);
      }
    } catch {
      setFollowing(wasFollowing);
      setFollowerCount((c) => c != null ? Math.max(0, c + (wasFollowing ? 1 : -1)) : c);
    } finally {
      setFollowInProgress(false);
    }
  }

  async function handleToggleSuggestedFollow(profileId: string) {
    if (!userId || followingInProgress.has(profileId)) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setFollowingInProgress((prev) => new Set(prev).add(profileId));
    const wasFollowing = followedIds.has(profileId);
    setFollowedIds((prev) => {
      const next = new Set(prev);
      wasFollowing ? next.delete(profileId) : next.add(profileId);
      return next;
    });
    try {
      if (wasFollowing) {
        await unfollowUser(userId, profileId);
      } else {
        await followUser(userId, profileId);
      }
    } catch {
      setFollowedIds((prev) => {
        const next = new Set(prev);
        wasFollowing ? next.add(profileId) : next.delete(profileId);
        return next;
      });
    } finally {
      setFollowingInProgress((prev) => { const next = new Set(prev); next.delete(profileId); return next; });
    }
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0A0A0A" />

      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 80 }} showsVerticalScrollIndicator={false}>
        <View style={[styles.topBar, { paddingTop: topPad }]}> 
          <TouchableOpacity onPress={() => router.back()} style={styles.topBtn}>
            <Ionicons name="chevron-back" size={24} color="#FFF" />
          </TouchableOpacity>
          <Text style={styles.topUsername} numberOfLines={1}>{title}</Text>
          <TouchableOpacity style={styles.topBtn} onPress={() => Haptics.selectionAsync()}>
            <Feather name="more-horizontal" size={22} color="#FFF" />
          </TouchableOpacity>
        </View>

        {loading ? (
          <View style={styles.center}><ActivityIndicator color="#6B7B5A" /><Text style={styles.helper}>Loading profile...</Text></View>
        ) : error || !profile ? (
          <View style={styles.center}><Text style={styles.helper}>{error ?? "Profile not available."}</Text></View>
        ) : (
          <>
            <View style={styles.profileHeader}>
              <View style={[styles.avatarCircle, { backgroundColor: "#4A6741" }]}> 
                {profile.avatarUrl ? (
                  <Image source={{ uri: profile.avatarUrl }} style={styles.avatarImage} />
                ) : (
                  <Text style={styles.avatarText}>{initials(profile.fullName)}</Text>
                )}
                <View style={styles.presenceWrap}><PresenceDot online={isOnline(profile.id)} size={12} /></View>
              </View>

              <View style={styles.statsCol}>
                <View style={styles.statBlock}>
                  <Text style={styles.statValue}>{posts.length}</Text>
                  <Text style={styles.statLabel}>Posts</Text>
                </View>
                <TouchableOpacity
                  style={styles.statBlock}
                  onPress={() => router.push({ pathname: "/followers", params: { type: "followers", id: profile.id, username: profile.username ?? profile.fullName } })}
                >
                  <Text style={styles.statValue}>{followerCount ?? "-"}</Text>
                  <Text style={styles.statLabel}>Followers</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.statBlock}
                  onPress={() => router.push({ pathname: "/followers", params: { type: "following", id: profile.id, username: profile.username ?? profile.fullName } })}
                >
                  <Text style={styles.statValue}>{followingCount ?? "-"}</Text>
                  <Text style={styles.statLabel}>Following</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.bioSection}>
              <View style={styles.nameLine}>
                <Text style={styles.profileName}>{profile.fullName}</Text>
                {profile.isVerified ? <Ionicons name="checkmark-circle" size={15} color="#4B7BEC" /> : null}
                {profile.pronouns ? <Text style={styles.pronouns}>{profile.pronouns}</Text> : null}
              </View>
              {profile.accountType !== "personal" ? (
                <View style={styles.professionalLine}>
                  <Ionicons name={profile.accountType === "business" ? "storefront-outline" : "sparkles-outline"} size={13} color="#8AA477" />
                  <Text style={styles.professionalText}>{profile.category || "Professional"}</Text>
                  <Text style={styles.accountTypeText}>{profile.accountType}</Text>
                </View>
              ) : null}
              {profile.bio ? <Text style={styles.bioText}>{profile.bio}</Text> : null}
              {profile.website ? (
                <TouchableOpacity style={styles.websiteRow} onPress={() => Linking.openURL(/^https?:\/\//i.test(profile.website!) ? profile.website! : `https://${profile.website}`)}>
                  <Feather name="link" size={13} color="#8AA477" />
                  <Text style={styles.websiteText}>{profile.website.replace(/^https?:\/\//i, "")}</Text>
                </TouchableOpacity>
              ) : null}
              {isOnline(profile.id) ? <Text style={styles.activeNow}>Active now</Text> : null}
            </View>

            <View style={styles.actionRow}>
              <TouchableOpacity
                style={[styles.followBtn, following && styles.followingBtn, followInProgress && { opacity: 0.6 }]}
                onPress={handleToggleMainFollow}
                disabled={followInProgress}
              >
                <Text style={[styles.followBtnText, following && styles.followingBtnText]}>
                  {following ? "Following" : "Follow"}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.messageBtn} onPress={handleMessage}>
                <Ionicons name="chatbubble-outline" size={15} color="#FFF" />
                <Text style={styles.messageBtnText}>Message</Text>
              </TouchableOpacity>
              {profile.showContactInfo && profile.email ? (
                <TouchableOpacity style={styles.contactBtn} onPress={() => Linking.openURL(`mailto:${profile.email}`)}>
                  <Ionicons name="mail-outline" size={17} color="#FFF" />
                </TouchableOpacity>
              ) : null}
            </View>

            <View style={styles.tabBar}>
              <View style={[styles.tabItem, styles.tabItemActive]}>
                <Ionicons name="grid-outline" size={22} color="#FFFFFF" />
              </View>
            </View>

            {posts.length === 0 ? (
              <View style={styles.emptySection}>
                <Ionicons name="camera-outline" size={48} color="#3C3C3E" style={{ marginBottom: 8 }} />
                <Text style={styles.emptyTitle}>No Posts Yet</Text>
                <Text style={styles.emptySubtitle}>When {profile.fullName.split(" ")[0]} shares photos or videos, they'll appear here.</Text>

                {suggested.length > 0 && (
                  <View style={styles.suggestSection}>
                    <View style={styles.suggestHeaderRow}>
                      <Text style={styles.suggestTitle}>Suggested for you</Text>
                    </View>
                    {suggested.map((item) => (
                      <TouchableOpacity
                        key={item.id}
                        style={styles.suggestRow}
                        onPress={() => router.push({ pathname: "/user-profile", params: { id: item.id } })}
                        activeOpacity={0.7}
                      >
                        {item.avatarUrl ? (
                          <Image source={{ uri: item.avatarUrl }} style={styles.suggestAvatar} />
                        ) : (
                          <View style={[styles.suggestAvatar, { backgroundColor: "#4A6741", alignItems: "center", justifyContent: "center" }]}>
                            <Text style={styles.suggestInitials}>{initials(item.fullName)}</Text>
                          </View>
                        )}
                        <View style={styles.suggestInfo}>
                          <Text style={styles.suggestName} numberOfLines={1}>{item.fullName}</Text>
                          <Text style={styles.suggestHandle} numberOfLines={1}>{item.username ? `@${item.username}` : "Member"}</Text>
                        </View>
                        <Pressable
                          style={[
                            styles.suggestFollowBtn,
                            followedIds.has(item.id) && styles.suggestFollowingBtn,
                            followingInProgress.has(item.id) && { opacity: 0.6 },
                          ]}
                          onPress={() => handleToggleSuggestedFollow(item.id)}
                          disabled={followingInProgress.has(item.id)}
                        >
                          <Text style={[styles.suggestFollowText, followedIds.has(item.id) && styles.suggestFollowingText]}>
                            {followedIds.has(item.id) ? "Following" : "Follow"}
                          </Text>
                        </Pressable>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>
            ) : (
              <View style={styles.photoGrid}>
                {posts.map((post) => (
                  <TouchableOpacity
                    key={post.id}
                    style={styles.gridCell}
                    onPress={() => router.push({ pathname: "/post/[id]", params: { id: post.id } })}
                  >
                    <Image source={{ uri: post.mediaUrl }} style={styles.gridImage} resizeMode="cover" />
                    {post.mediaType === "video" ? (
                      <View style={styles.videoBadge}>
                        <Ionicons name="play" size={14} color="#fff" />
                      </View>
                    ) : null}
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0A0A" },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingBottom: 10,
  },
  topBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  topUsername: { color: "#FFF", fontSize: 16, fontWeight: "700", flex: 1, textAlign: "center" },
  center: { alignItems: "center", justifyContent: "center", paddingTop: 60, gap: 10 },
  helper: { color: "#B3B3B8", fontSize: 14 },
  profileHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 24,
  },
  avatarCircle: {
    width: 86,
    height: 86,
    borderRadius: 43,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: "#3C3C3E",
  },
  avatarImage: { width: "100%", height: "100%", borderRadius: 43 },
  avatarText: { color: "#FFF", fontSize: 30, fontWeight: "700" },
  presenceWrap: { position: "absolute", right: -3, bottom: 2 },
  statsCol: { flex: 1, flexDirection: "row", justifyContent: "space-around" },
  statBlock: { alignItems: "center" },
  statValue: { color: "#FFFFFF", fontSize: 18, fontWeight: "700" },
  statLabel: { color: "#8E8E93", fontSize: 12, marginTop: 2 },
  bioSection: { paddingHorizontal: 16, paddingBottom: 14, gap: 4 },
  profileName: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  nameLine: { flexDirection: "row", alignItems: "center", gap: 5 },
  pronouns: { color: "#8E8E93", fontSize: 12 },
  professionalLine: { flexDirection: "row", alignItems: "center", gap: 5 },
  professionalText: { color: "#8AA477", fontSize: 12, fontWeight: "700" },
  accountTypeText: { color: "#8E8E93", fontSize: 11, textTransform: "capitalize" },
  bioText: { color: "#AEAEB2", fontSize: 13, lineHeight: 18 },
  websiteRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  websiteText: { color: "#8AA477", fontSize: 12, fontWeight: "600" },
  activeNow: { color: "#34C759", fontSize: 11, fontWeight: "700" },
  actionRow: { flexDirection: "row", gap: 8, paddingHorizontal: 16, marginBottom: 16 },
  followBtn: {
    flex: 1,
    backgroundColor: "#4A6741",
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  followingBtn: {
    backgroundColor: "#1C1C1E",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#3C3C3E",
  },
  followBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  followingBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "600" },
  messageBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#1C1C1E",
    borderRadius: 10,
    paddingVertical: 9,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#3C3C3E",
  },
  messageBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "600" },
  contactBtn: { width: 40, alignItems: "center", justifyContent: "center", backgroundColor: "#1C1C1E", borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: "#3C3C3E" },
  tabBar: {
    flexDirection: "row",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#2C2C2E",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#2C2C2E",
    marginBottom: 2,
  },
  tabItem: { flex: 1, paddingVertical: 12, alignItems: "center" },
  tabItemActive: { borderBottomWidth: 1, borderBottomColor: "#FFFFFF" },
  photoGrid: { flexDirection: "row", flexWrap: "wrap", gap: 2 },
  gridCell: { width: GRID_SIZE, height: GRID_SIZE, backgroundColor: "#111113" },
  gridImage: { width: "100%", height: "100%" },
  videoBadge: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  emptySection: {
    alignItems: "center",
    paddingTop: 48,
    paddingHorizontal: 24,
    paddingBottom: 24,
    width: "100%",
  },
  emptyTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "700", marginBottom: 6 },
  emptySubtitle: { color: "#8E8E93", fontSize: 13, textAlign: "center", lineHeight: 18, marginBottom: 24 },
  suggestSection: { width: "100%", marginTop: 4 },
  suggestHeaderRow: { marginBottom: 14 },
  suggestTitle: { color: "#FFF", fontSize: 15, fontWeight: "700" },
  suggestRow: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
    marginBottom: 16,
    gap: 12,
  },
  suggestAvatar: { width: 48, height: 48, borderRadius: 24 },
  suggestInitials: { color: "#fff", fontWeight: "700", fontSize: 16 },
  suggestInfo: { flex: 1 },
  suggestName: { color: "#fff", fontSize: 13, fontWeight: "600" },
  suggestHandle: { color: "#8E8E93", fontSize: 12, marginTop: 2 },
  suggestFollowBtn: {
    backgroundColor: "#4A6741",
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 7,
  },
  suggestFollowingBtn: {
    backgroundColor: "#1C1C1E",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#3C3C3E",
  },
  suggestFollowText: { color: "#fff", fontSize: 13, fontWeight: "700" },
  suggestFollowingText: { color: "#AEAEB2" },
});
