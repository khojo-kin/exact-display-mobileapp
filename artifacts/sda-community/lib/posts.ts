import { supabase } from "@/lib/supabase";

export type PostMediaType = "image" | "video";

export interface FeedPost {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl?: string;
  caption: string;
  mediaType: PostMediaType;
  mediaPath: string;
  mediaUrl: string;
  createdAt: string;
  likeCount: number;
  commentCount: number;
  liked: boolean;
  commentsPreview: PostComment[];
  audience: "everyone" | "followers" | "community";
  communityId?: string;
}

export interface PostComment {
  id: string;
  userId: string;
  authorName: string;
  authorAvatarUrl?: string;
  content: string;
  likeCount: number;
  createdAt: string;
}

interface DbPost {
  id: string;
  user_id: string;
  content: string | null;
  media_urls: string[] | null;
  media_type: PostMediaType | null;
  created_at: string;
  like_count?: number | null;
  comment_count?: number | null;
  audience?: "everyone" | "followers" | "community" | null;
  community_id?: string | null;
}

interface DbProfile {
  id: string;
  display_name?: string | null;
  full_name?: string | null;
  username?: string | null;
  avatar_url?: string | null;
}

const POSTS_BUCKET = (process.env.EXPO_PUBLIC_SUPABASE_POSTS_BUCKET ?? "post-media").trim() || "post-media";

function shortUser(userId: string) {
  if (!userId) return "Member";
  return `Member ${userId.slice(0, 6)}`;
}

function resolveExtension(fileName: string | null | undefined, mimeType: string | null | undefined, fallback: PostMediaType) {
  const fromName = fileName?.split(".").pop()?.toLowerCase();
  if (fromName) return fromName;

  if (mimeType?.includes("jpeg")) return "jpg";
  if (mimeType?.includes("png")) return "png";
  if (mimeType?.includes("heic")) return "heic";
  if (mimeType?.includes("mp4")) return "mp4";
  if (mimeType?.includes("quicktime")) return "mov";

  return fallback === "video" ? "mp4" : "jpg";
}

function getPublicUrl(path: string) {
  if (!path) return "";
  if (path.startsWith("http://") || path.startsWith("https://")) return path;

  const { data } = supabase.storage.from(POSTS_BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

async function getProfileMap(userIds: string[]) {
  if (!userIds.length) return new Map<string, DbProfile>();

  const { data, error } = await supabase
    .from("profiles")
    .select("id,display_name,full_name,username,avatar_url")
    .in("id", userIds);

  if (error || !data) return new Map<string, DbProfile>();

  return new Map((data as DbProfile[]).map((profile) => [profile.id, profile]));
}

function toFeedPost(
  row: DbPost,
  profile?: DbProfile,
  liked = false,
  commentsPreview: PostComment[] = []
): FeedPost {
  const authorName = profile?.display_name || profile?.full_name || profile?.username || shortUser(row.user_id);
  const firstUrl = row.media_urls?.[0] ?? "";
  const mediaType: PostMediaType = row.media_type ?? (firstUrl.match(/\.(mp4|mov|avi)$/i) ? "video" : "image");

  return {
    id: row.id,
    authorId: row.user_id,
    authorName,
    authorAvatarUrl: profile?.avatar_url ?? undefined,
    caption: row.content ?? "",
    mediaType,
    mediaPath: firstUrl,
    mediaUrl: getPublicUrl(firstUrl),
    createdAt: row.created_at,
    likeCount: row.like_count ?? 0,
    commentCount: row.comment_count ?? 0,
    liked,
    commentsPreview,
    audience: row.audience === "followers" || row.audience === "community" ? row.audience : "everyone",
    communityId: row.community_id ?? undefined,
  };
}

const BASE_POST_COLUMNS = "id,user_id,content,media_type,media_urls,like_count,comment_count,created_at";
const SOCIAL_POST_COLUMNS = `${BASE_POST_COLUMNS},audience,community_id`;

function hasLegacyPostSchema(error: any) {
  return Boolean(error && /audience|community_id|column .* does not exist|schema cache/i.test(error.message ?? ""));
}

async function getLikedPostIds(postIds: string[], userId?: string | null) {
  if (!userId || !postIds.length) return new Set<string>();
  const { data } = await supabase.from("likes").select("post_id").eq("user_id", userId).in("post_id", postIds);
  return new Set((data ?? []).map((row: any) => row.post_id as string));
}

async function getCommentsPreview(postIds: string[]) {
  const previews = new Map<string, PostComment[]>();
  if (!postIds.length) return previews;

  const { data } = await supabase
    .from("comments")
    .select("id,post_id,user_id,content,like_count,created_at")
    .in("post_id", postIds)
    .order("created_at", { ascending: false });

  const rows = (data ?? []) as any[];
  const profileMap = await getProfileMap(Array.from(new Set(rows.map((row) => row.user_id))));
  for (const row of rows) {
    const current = previews.get(row.post_id) ?? [];
    if (current.length >= 2) continue;
    const profile = profileMap.get(row.user_id);
    current.push({
      id: row.id,
      userId: row.user_id,
      authorName: profile?.display_name || profile?.full_name || profile?.username || shortUser(row.user_id),
      authorAvatarUrl: profile?.avatar_url ?? undefined,
      content: row.content,
      likeCount: row.like_count ?? 0,
      createdAt: row.created_at,
    });
    previews.set(row.post_id, current);
  }
  return previews;
}

export async function fetchRecentPosts(limit = 40, currentUserId?: string | null): Promise<FeedPost[]> {
  let result: any = await supabase
    .from("posts")
    .select(SOCIAL_POST_COLUMNS)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (hasLegacyPostSchema(result.error)) {
    result = await supabase
      .from("posts")
      .select(BASE_POST_COLUMNS)
      .order("created_at", { ascending: false })
      .limit(limit);
  }

  if (result.error) throw result.error;

  const rows = (result.data ?? []) as DbPost[];
  const userIds = Array.from(new Set(rows.map((row) => row.user_id)));
  const profileMap = await getProfileMap(userIds);
  const postIds = rows.map((row) => row.id);
  const [likedPostIds, previewMap] = await Promise.all([
    getLikedPostIds(postIds, currentUserId),
    getCommentsPreview(postIds),
  ]);

  return rows.map((row) =>
    toFeedPost(row, profileMap.get(row.user_id), likedPostIds.has(row.id), previewMap.get(row.id) ?? [])
  );
}

export async function fetchPostsByUserId(userId: string, limit = 120): Promise<FeedPost[]> {
  let result: any = await supabase
    .from("posts")
    .select(SOCIAL_POST_COLUMNS)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (hasLegacyPostSchema(result.error)) {
    result = await supabase
      .from("posts")
      .select(BASE_POST_COLUMNS)
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(limit);
  }

  if (result.error) throw result.error;

  const rows = (result.data ?? []) as DbPost[];
  const profileMap = await getProfileMap([userId]);

  return rows.map((row) => toFeedPost(row, profileMap.get(row.user_id)));
}

export async function fetchPostsByCommunityId(
  communityId: string,
  limit = 120,
  currentUserId?: string | null
): Promise<FeedPost[]> {
  const result = await supabase
    .from("posts")
    .select(SOCIAL_POST_COLUMNS)
    .eq("community_id", communityId)
    .order("created_at", { ascending: false })
    .limit(limit);

  // Community posts require the social schema migration. On older schemas,
  // keep the screen usable and empty instead of showing unrelated posts.
  if (hasLegacyPostSchema(result.error)) return [];
  if (result.error) throw result.error;

  const rows = (result.data ?? []) as DbPost[];
  const profileMap = await getProfileMap(Array.from(new Set(rows.map((row) => row.user_id))));
  const postIds = rows.map((row) => row.id);
  const [likedPostIds, previewMap] = await Promise.all([
    getLikedPostIds(postIds, currentUserId),
    getCommentsPreview(postIds),
  ]);
  return rows.map((row) =>
    toFeedPost(row, profileMap.get(row.user_id), likedPostIds.has(row.id), previewMap.get(row.id) ?? [])
  );
}

export async function fetchPostById(postId: string, currentUserId?: string | null): Promise<FeedPost | null> {
  let result: any = await supabase
    .from("posts")
    .select(SOCIAL_POST_COLUMNS)
    .eq("id", postId)
    .maybeSingle();
  if (hasLegacyPostSchema(result.error)) {
    result = await supabase
      .from("posts")
      .select(BASE_POST_COLUMNS)
      .eq("id", postId)
      .maybeSingle();
  }
  if (result.error) throw result.error;
  if (!result.data) return null;

  const row = result.data as DbPost;
  const [profiles, likedIds] = await Promise.all([
    getProfileMap([row.user_id]),
    getLikedPostIds([postId], currentUserId),
  ]);
  return toFeedPost(row, profiles.get(row.user_id), likedIds.has(postId));
}

export async function fetchPostComments(postId: string): Promise<PostComment[]> {
  const { data, error } = await supabase
    .from("comments")
    .select("id,user_id,content,like_count,created_at")
    .eq("post_id", postId)
    .order("created_at", { ascending: true });
  if (error) throw error;

  const rows = (data ?? []) as any[];
  const profiles = await getProfileMap(Array.from(new Set(rows.map((row) => row.user_id))));
  return rows.map((row) => {
    const profile = profiles.get(row.user_id);
    return {
      id: row.id,
      userId: row.user_id,
      authorName: profile?.display_name || profile?.full_name || profile?.username || shortUser(row.user_id),
      authorAvatarUrl: profile?.avatar_url ?? undefined,
      content: row.content,
      likeCount: row.like_count ?? 0,
      createdAt: row.created_at,
    };
  });
}

export async function togglePostLike(postId: string, userId: string, currentlyLiked: boolean) {
  if (currentlyLiked) {
    const { error } = await supabase.from("likes").delete().eq("post_id", postId).eq("user_id", userId);
    if (error) throw error;
  } else {
    const { error } = await supabase.from("likes").insert({ post_id: postId, user_id: userId });
    if (error) throw error;
  }

  const { count } = await supabase.from("likes").select("id", { count: "exact", head: true }).eq("post_id", postId);
  await supabase.from("posts").update({ like_count: count ?? 0 }).eq("id", postId);
  return count ?? 0;
}

export async function createPostComment(postId: string, userId: string, content: string) {
  const { data, error } = await supabase
    .from("comments")
    .insert({ post_id: postId, user_id: userId, content: content.trim() })
    .select("id,user_id,content,like_count,created_at")
    .single();
  if (error) throw error;

  const { count } = await supabase.from("comments").select("id", { count: "exact", head: true }).eq("post_id", postId);
  await supabase.from("posts").update({ comment_count: count ?? 0 }).eq("id", postId);
  const profile = (await getProfileMap([userId])).get(userId);
  return {
    id: (data as any).id,
    userId,
    authorName: profile?.display_name || profile?.full_name || profile?.username || shortUser(userId),
    authorAvatarUrl: profile?.avatar_url ?? undefined,
    content: (data as any).content,
    likeCount: (data as any).like_count ?? 0,
    createdAt: (data as any).created_at,
  } satisfies PostComment;
}

export async function uploadPostMedia(params: {
  userId: string;
  uri: string;
  mimeType?: string | null;
  fileName?: string | null;
  mediaType: PostMediaType;
}) {
  const extension = resolveExtension(params.fileName, params.mimeType, params.mediaType);
  const path = `${params.userId}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${extension}`;

  const response = await fetch(params.uri);
  const blob = await response.blob();

  const { error } = await supabase.storage.from(POSTS_BUCKET).upload(path, blob, {
    cacheControl: "3600",
    contentType: params.mimeType ?? undefined,
    upsert: false,
  });

  if (error) throw error;

  return path;
}

export async function createPost(params: {
  userId: string;
  caption: string;
  mediaType: PostMediaType;
  mediaPath: string;
  audience?: "everyone" | "followers" | "community";
  communityId?: string | null;
}) {
  const basePayload = {
    user_id: params.userId,
    content: params.caption,
    media_type: params.mediaType,
    media_urls: params.mediaPath ? [params.mediaPath] : [],
  };
  let result: any = await supabase
    .from("posts")
    .insert({
      ...basePayload,
      audience: params.audience ?? "everyone",
      community_id: params.communityId ?? null,
    })
    .select(SOCIAL_POST_COLUMNS)
    .single();

  if (hasLegacyPostSchema(result.error)) {
    result = await supabase
      .from("posts")
      .insert(basePayload)
      .select(BASE_POST_COLUMNS)
      .single();
  }

  if (result.error) throw result.error;

  return result.data as DbPost;
}
