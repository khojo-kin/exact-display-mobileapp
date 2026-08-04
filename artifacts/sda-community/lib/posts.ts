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
  };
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
  const { data, error } = await supabase
    .from("posts")
    .select("id,user_id,content,media_type,media_urls,like_count,comment_count,created_at")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw error;

  const rows = (data ?? []) as DbPost[];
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
  const { data, error } = await supabase
    .from("posts")
    .select("id,user_id,content,media_type,media_urls,like_count,comment_count,created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw error;

  const rows = (data ?? []) as DbPost[];
  const profileMap = await getProfileMap([userId]);

  return rows.map((row) => toFeedPost(row, profileMap.get(row.user_id)));
}

export async function fetchPostById(postId: string, currentUserId?: string | null): Promise<FeedPost | null> {
  const { data, error } = await supabase
    .from("posts")
    .select("id,user_id,content,media_type,media_urls,like_count,comment_count,created_at")
    .eq("id", postId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  const row = data as DbPost;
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
}) {
  const { data, error } = await supabase
    .from("posts")
    .insert({
      user_id: params.userId,
      content: params.caption,
      media_type: params.mediaType,
      media_urls: params.mediaPath ? [params.mediaPath] : [],
    })
    .select("id,user_id,content,media_type,media_urls,created_at")
    .single();

  if (error) throw error;

  return data as DbPost;
}
