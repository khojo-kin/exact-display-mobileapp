import AsyncStorage from "@react-native-async-storage/async-storage";
import { fetchRecentPosts } from "@/lib/posts";
import { getBackendErrorMessage, supabase } from "@/lib/supabase";

const COMMUNITY_CACHE_KEY = "sda-community:community-snapshot:v1";

export interface CommunityItem {
  id: string;
  name: string;
  description: string;
  memberCount: number;
  createdAt: string;
  coverUrl?: string;
  isPrivate: boolean;
  createdBy?: string;
}

export interface CommunityMemberItem {
  id: string;
  fullName: string;
  username?: string;
  avatarUrl?: string;
  role: "member" | "moderator" | "admin";
  joinedAt: string;
}

export interface CommunityPostItem {
  id: string;
  authorName: string;
  authorAvatarUrl?: string;
  caption: string;
  createdAt: string;
  mediaType: "image" | "video";
  mediaUrl?: string;
}

export interface CommunitySnapshot {
  communities: CommunityItem[];
  feed: CommunityPostItem[];
  refreshedAt: string;
  isOffline: boolean;
  notice?: string;
}

export async function fetchCommunities(limit = 40): Promise<CommunityItem[]> {
  const { data, error } = await supabase
    .from("communities")
    .select("id, name, description, cover_url, is_private, member_count, created_by, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw error;

  return (data ?? []).map((row: any) => ({
    id: row.id,
    name: row.name ?? "Community",
    description: row.description ?? "",
    memberCount: row.member_count ?? 0,
    createdAt: row.created_at,
    coverUrl: row.cover_url ?? undefined,
    isPrivate: Boolean(row.is_private),
    createdBy: row.created_by ?? undefined,
  }));
}

function toCommunityItem(row: any): CommunityItem {
  return {
    id: row.id,
    name: row.name ?? "Community",
    description: row.description ?? "",
    memberCount: row.member_count ?? 0,
    createdAt: row.created_at,
    coverUrl: row.cover_url ?? undefined,
    isPrivate: Boolean(row.is_private),
    createdBy: row.created_by ?? undefined,
  };
}

export async function fetchCommunityById(communityId: string): Promise<CommunityItem | null> {
  const { data, error } = await supabase
    .from("communities")
    .select("id,name,description,cover_url,is_private,member_count,created_by,created_at")
    .eq("id", communityId)
    .maybeSingle();
  if (error) throw error;
  return data ? toCommunityItem(data) : null;
}

export async function fetchCommunityMembers(communityId: string): Promise<CommunityMemberItem[]> {
  const { data: membershipRows, error } = await supabase
    .from("community_members")
    .select("user_id,role,joined_at")
    .eq("community_id", communityId)
    .order("joined_at", { ascending: true });
  if (error) throw error;

  const rows = (membershipRows ?? []) as any[];
  const ids = rows.map((row) => row.user_id as string);
  if (!ids.length) return [];
  const { data: profiles, error: profileError } = await supabase
    .from("profiles")
    .select("id,full_name,username,avatar_url")
    .in("id", ids);
  if (profileError) throw profileError;

  const profileMap = new Map((profiles ?? []).map((profile: any) => [profile.id, profile]));
  return rows.flatMap((row) => {
    const profile: any = profileMap.get(row.user_id);
    if (!profile) return [];
    return [{
      id: row.user_id,
      fullName: profile.full_name ?? "Member",
      username: profile.username ?? undefined,
      avatarUrl: profile.avatar_url ?? undefined,
      role: row.role === "admin" || row.role === "moderator" ? row.role : "member",
      joinedAt: row.joined_at,
    } satisfies CommunityMemberItem];
  });
}

export async function checkCommunityMembership(communityId: string, userId?: string | null) {
  if (!userId) return false;
  const { count, error } = await supabase
    .from("community_members")
    .select("user_id", { count: "exact", head: true })
    .eq("community_id", communityId)
    .eq("user_id", userId);
  if (error) throw error;
  return (count ?? 0) > 0;
}

export async function setCommunityMembership(communityId: string, userId: string, joined: boolean) {
  if (joined) {
    const { error } = await supabase.from("community_members").upsert(
      { community_id: communityId, user_id: userId, role: "member" },
      { onConflict: "community_id,user_id" }
    );
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from("community_members")
      .delete()
      .eq("community_id", communityId)
      .eq("user_id", userId);
    if (error) throw error;
  }

  const { count } = await supabase
    .from("community_members")
    .select("user_id", { count: "exact", head: true })
    .eq("community_id", communityId);
  await supabase.from("communities").update({ member_count: count ?? 0 }).eq("id", communityId);
  return count ?? 0;
}

export async function fetchCommunityFeed(limit = 80): Promise<CommunityPostItem[]> {
  const posts = await fetchRecentPosts(limit);

  return posts.map((post) => ({
    id: post.id,
    authorName: post.authorName,
    authorAvatarUrl: post.authorAvatarUrl,
    caption: post.caption,
    createdAt: post.createdAt,
    mediaType: post.mediaType,
    mediaUrl: post.mediaUrl,
  }));
}

export async function fetchCommunitySnapshot(
  communityLimit = 30,
  feedLimit = 80
): Promise<CommunitySnapshot> {
  const [communityResult, feedResult] = await Promise.allSettled([
    fetchCommunities(communityLimit),
    fetchCommunityFeed(feedLimit),
  ]);

  let cached: CommunitySnapshot | null = null;
  try {
    const value = await AsyncStorage.getItem(COMMUNITY_CACHE_KEY);
    cached = value ? JSON.parse(value) as CommunitySnapshot : null;
  } catch {
    cached = null;
  }

  const communities = communityResult.status === "fulfilled"
    ? communityResult.value
    : cached?.communities ?? [];
  const feed = feedResult.status === "fulfilled"
    ? feedResult.value
    : cached?.feed ?? [];
  const failures = [communityResult, feedResult].filter(
    (result): result is PromiseRejectedResult => result.status === "rejected"
  );
  const snapshot: CommunitySnapshot = {
    communities,
    feed,
    refreshedAt: failures.length ? cached?.refreshedAt ?? new Date().toISOString() : new Date().toISOString(),
    isOffline: failures.length > 0,
    notice: failures.length ? getBackendErrorMessage(failures[0].reason) : undefined,
  };

  if (!failures.length) {
    try {
      await AsyncStorage.setItem(COMMUNITY_CACHE_KEY, JSON.stringify(snapshot));
    } catch {
      // A cache failure must never hide fresh community data.
    }
  }

  return snapshot;
}
