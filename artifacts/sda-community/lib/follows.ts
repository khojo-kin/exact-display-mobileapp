import { supabase } from "@/lib/supabase";

export interface FollowMember {
  id: string;
  fullName: string;
  username?: string;
  bio?: string;
  avatarUrl?: string;
  accountType: "personal" | "creator" | "business";
  category?: string;
  isFollowing: boolean;
  followedAt: string;
}

export async function followUser(followerId: string, followingId: string): Promise<void> {
  const { error: followError } = await supabase
    .from("follows")
    .insert({ follower_id: followerId, following_id: followingId });
  if (followError && followError.code !== "23505") throw followError;

  await supabase.from("notifications").insert({
    user_id: followingId,
    actor_id: followerId,
    type: "follow",
    is_read: false,
  });
}

export async function unfollowUser(followerId: string, followingId: string): Promise<void> {
  const { error } = await supabase
    .from("follows")
    .delete()
    .eq("follower_id", followerId)
    .eq("following_id", followingId);
  if (error) throw error;

  await supabase
    .from("notifications")
    .delete()
    .eq("user_id", followingId)
    .eq("actor_id", followerId)
    .eq("type", "follow");
}

export async function getFollowingIds(userId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from("follows")
    .select("following_id")
    .eq("follower_id", userId);
  if (error) throw error;
  return (data ?? []).map((row: any) => row.following_id as string);
}

export async function checkIsFollowing(followerId: string, followingId: string): Promise<boolean> {
  const { count, error } = await supabase
    .from("follows")
    .select("*", { count: "exact", head: true })
    .eq("follower_id", followerId)
    .eq("following_id", followingId);
  if (error) return false;
  return (count ?? 0) > 0;
}

export async function getFollowCounts(userId: string) {
  const [followersResult, followingResult] = await Promise.all([
    supabase.from("follows").select("id", { count: "exact", head: true }).eq("following_id", userId),
    supabase.from("follows").select("id", { count: "exact", head: true }).eq("follower_id", userId),
  ]);

  if (followersResult.error) throw followersResult.error;
  if (followingResult.error) throw followingResult.error;

  return {
    followers: followersResult.count ?? 0,
    following: followingResult.count ?? 0,
  };
}

export async function fetchFollowMembers(
  profileId: string,
  type: "followers" | "following",
  viewerId?: string | null
): Promise<FollowMember[]> {
  const idColumn = type === "followers" ? "follower_id" : "following_id";
  const filterColumn = type === "followers" ? "following_id" : "follower_id";
  const { data: relationshipRows, error: relationshipError } = await supabase
    .from("follows")
    .select(`${idColumn},created_at`)
    .eq(filterColumn, profileId)
    .order("created_at", { ascending: false });

  if (relationshipError) throw relationshipError;

  const rows = (relationshipRows ?? []) as Record<string, any>[];
  const profileIds = rows.map((row) => row[idColumn] as string).filter(Boolean);
  if (!profileIds.length) return [];

  const [{ data: profileRows, error: profileError }, viewerFollowingIds] = await Promise.all([
    supabase
      .from("profiles")
      .select("id,full_name,username,bio,avatar_url,account_type,category")
      .in("id", profileIds),
    viewerId ? getFollowingIds(viewerId) : Promise.resolve([]),
  ]);

  if (profileError) throw profileError;

  const followingSet = new Set(viewerFollowingIds);
  const profileMap = new Map((profileRows ?? []).map((profile: any) => [profile.id, profile]));

  return rows.flatMap((row) => {
    const id = row[idColumn] as string;
    const profile: any = profileMap.get(id);
    if (!profile) return [];
    return [{
      id,
      fullName: profile.full_name ?? "Member",
      username: profile.username ?? undefined,
      bio: profile.bio ?? undefined,
      avatarUrl: profile.avatar_url ?? undefined,
      accountType: profile.account_type === "creator" || profile.account_type === "business"
        ? profile.account_type
        : "personal",
      category: profile.category ?? undefined,
      isFollowing: followingSet.has(id),
      followedAt: row.created_at,
    } satisfies FollowMember];
  });
}
