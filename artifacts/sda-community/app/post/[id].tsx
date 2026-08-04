import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Feather, Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth, useUser } from "@clerk/clerk-expo";
import * as Haptics from "expo-haptics";
import {
  createPostComment,
  fetchPostById,
  fetchPostComments,
  FeedPost,
  PostComment,
  togglePostLike,
} from "@/lib/posts";
import { PostVideo } from "@/components/PostVideo";

function timeAgo(value: string) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return "now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  return `${Math.floor(seconds / 86400)}d`;
}

function Avatar({ name, uri, size = 36 }: { name: string; uri?: string; size?: number }) {
  if (uri) return <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2 }} />;
  const initials = name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase();
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={[styles.avatarText, { fontSize: size * 0.36 }]}>{initials}</Text>
    </View>
  );
}

export default function PostDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const { user } = useUser();
  const insets = useSafeAreaInsets();
  const [post, setPost] = useState<FeedPost | null>(null);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    const [nextPost, nextComments] = await Promise.all([
      fetchPostById(id, userId),
      fetchPostComments(id),
    ]);
    setPost(nextPost);
    setComments(nextComments);
  }, [id, userId]);

  useEffect(() => {
    load()
      .catch((error) => {
        console.warn("[post] failed to load", error);
        Alert.alert("Post unavailable", "This post could not be loaded.");
      })
      .finally(() => setLoading(false));
  }, [load]);

  async function refresh() {
    setRefreshing(true);
    try { await load(); } finally { setRefreshing(false); }
  }

  async function likePost() {
    if (!post || !userId) {
      Alert.alert("Sign in required", "Please sign in to like posts.");
      return;
    }
    const previous = post;
    const liked = !post.liked;
    setPost({ ...post, liked, likeCount: Math.max(0, post.likeCount + (liked ? 1 : -1)) });
    Haptics.selectionAsync();
    try {
      const likeCount = await togglePostLike(post.id, userId, post.liked);
      setPost((current) => current ? { ...current, likeCount } : current);
    } catch (error) {
      setPost(previous);
      Alert.alert("Couldn't update like", "Please try again.");
    }
  }

  async function submitComment() {
    const content = comment.trim();
    if (!content || !post || submitting) return;
    if (!userId) {
      Alert.alert("Sign in required", "Please sign in to comment.");
      return;
    }
    setSubmitting(true);
    try {
      const created = await createPostComment(post.id, userId, content);
      setComments((current) => [...current, created]);
      setPost((current) => current ? { ...current, commentCount: current.commentCount + 1 } : current);
      setComment("");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      Alert.alert("Comment not posted", "Please check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const sharePost = () => post && Share.share({
    message: `${post.authorName} on SDA Community:\n\n${post.caption}\n\nhttps://sdacommunity.app/post/${post.id}`,
  });

  if (loading) {
    return <View style={styles.center}><ActivityIndicator color="#6B7B5A" /></View>;
  }

  if (!post) {
    return (
      <View style={styles.center}>
        <Ionicons name="document-outline" size={42} color="#636366" />
        <Text style={styles.emptyTitle}>Post not found</Text>
        <TouchableOpacity onPress={() => router.back()}><Text style={styles.link}>Go back</Text></TouchableOpacity>
      </View>
    );
  }

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 20 : insets.bottom;
  const currentName = user?.fullName || user?.username || "You";

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0A0A0A" />
      <View style={[styles.header, { paddingTop: topPad }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconButton}><Feather name="chevron-left" size={25} color="#FFF" /></TouchableOpacity>
        <Text style={styles.headerTitle}>Post</Text>
        <TouchableOpacity onPress={sharePost} style={styles.iconButton}><Feather name="send" size={20} color="#FFF" /></TouchableOpacity>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#6B7B5A" />} keyboardShouldPersistTaps="handled">
          <View style={styles.postHeader}>
            <Avatar name={post.authorName} uri={post.authorAvatarUrl} />
            <View style={styles.authorBlock}>
              <Text style={styles.authorName}>{post.authorName}</Text>
              <Text style={styles.time}>{timeAgo(post.createdAt)}</Text>
            </View>
            <TouchableOpacity style={styles.iconButton} onPress={() => Alert.alert("Post options", undefined, [
              { text: "Share", onPress: sharePost },
              { text: "Report", style: "destructive", onPress: () => Alert.alert("Report submitted", "Thank you for helping keep the community safe.") },
              { text: "Cancel", style: "cancel" },
            ])}><Feather name="more-horizontal" size={20} color="#8E8E93" /></TouchableOpacity>
          </View>

          {post.mediaUrl ? (
            post.mediaType === "video"
              ? <PostVideo uri={post.mediaUrl} style={styles.media} />
              : <Image source={{ uri: post.mediaUrl }} style={styles.media} resizeMode="cover" />
          ) : null}

          <View style={styles.actions}>
            <TouchableOpacity onPress={likePost} style={styles.action}><Ionicons name={post.liked ? "heart" : "heart-outline"} size={25} color={post.liked ? "#FF3B5B" : "#E5E5EA"} /></TouchableOpacity>
            <TouchableOpacity style={styles.action}><Ionicons name="chatbubble-outline" size={23} color="#E5E5EA" /></TouchableOpacity>
            <TouchableOpacity onPress={sharePost} style={styles.action}><Feather name="send" size={21} color="#E5E5EA" /></TouchableOpacity>
            <View style={styles.flex} />
            <TouchableOpacity style={styles.action}><Ionicons name="bookmark-outline" size={24} color="#E5E5EA" /></TouchableOpacity>
          </View>

          <Text style={styles.count}>{post.likeCount} {post.likeCount === 1 ? "like" : "likes"}</Text>
          <Text style={styles.caption}><Text style={styles.captionAuthor}>{post.authorName} </Text>{post.caption}</Text>
          <Text style={styles.commentHeading}>{comments.length} {comments.length === 1 ? "comment" : "comments"}</Text>

          <View style={styles.comments}>
            {comments.map((item) => (
              <View key={item.id} style={styles.commentRow}>
                <Avatar name={item.authorName} uri={item.authorAvatarUrl} size={32} />
                <View style={styles.commentBody}>
                  <Text style={styles.commentText}><Text style={styles.commentAuthor}>{item.authorName} </Text>{item.content}</Text>
                  <Text style={styles.time}>{timeAgo(item.createdAt)}{item.likeCount ? `  ·  ${item.likeCount} likes` : ""}</Text>
                </View>
              </View>
            ))}
          </View>
        </ScrollView>

        <View style={[styles.composer, { paddingBottom: bottomPad + 8 }]}>
          <Avatar name={currentName} uri={user?.imageUrl} size={30} />
          <TextInput
            value={comment}
            onChangeText={setComment}
            onSubmitEditing={submitComment}
            editable={!submitting}
            placeholder={`Add a comment as ${currentName.split(" ")[0]}...`}
            placeholderTextColor="#636366"
            returnKeyType="send"
            style={styles.input}
          />
          <TouchableOpacity onPress={submitComment} disabled={!comment.trim() || submitting}>
            {submitting ? <ActivityIndicator size="small" color="#6B7B5A" /> : <Text style={[styles.postButton, !comment.trim() && styles.postButtonDisabled]}>Post</Text>}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0A0A" },
  flex: { flex: 1 },
  center: { flex: 1, backgroundColor: "#0A0A0A", alignItems: "center", justifyContent: "center", gap: 12 },
  emptyTitle: { color: "#FFF", fontSize: 18, fontWeight: "700" },
  link: { color: "#7F9B6D", fontWeight: "700" },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 10, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#2C2C2E" },
  headerTitle: { flex: 1, color: "#FFF", fontSize: 16, fontWeight: "700", textAlign: "center" },
  iconButton: { padding: 6 },
  postHeader: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14 },
  authorBlock: { flex: 1 },
  authorName: { color: "#FFF", fontSize: 14, fontWeight: "700" },
  time: { color: "#73737A", fontSize: 11, marginTop: 3 },
  avatar: { backgroundColor: "#4A6741", alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#FFF", fontWeight: "800" },
  media: { width: "100%", aspectRatio: 4 / 5, backgroundColor: "#1C1C1E" },
  actions: { flexDirection: "row", alignItems: "center", paddingHorizontal: 10, paddingTop: 8 },
  action: { padding: 6 },
  count: { color: "#FFF", fontSize: 14, fontWeight: "700", paddingHorizontal: 14, paddingTop: 3 },
  caption: { color: "#E5E5EA", fontSize: 14, lineHeight: 21, paddingHorizontal: 14, paddingTop: 8 },
  captionAuthor: { color: "#FFF", fontWeight: "700" },
  commentHeading: { color: "#8E8E93", fontSize: 13, paddingHorizontal: 14, paddingVertical: 14 },
  comments: { paddingHorizontal: 14, paddingBottom: 24, gap: 16 },
  commentRow: { flexDirection: "row", gap: 10 },
  commentBody: { flex: 1 },
  commentText: { color: "#DADADB", fontSize: 13, lineHeight: 18 },
  commentAuthor: { color: "#FFF", fontWeight: "700" },
  composer: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#2C2C2E", backgroundColor: "#0A0A0A" },
  input: { flex: 1, minHeight: 38, color: "#FFF", borderWidth: 1, borderColor: "#2C2C2E", borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  postButton: { color: "#7F9B6D", fontSize: 14, fontWeight: "800" },
  postButtonDisabled: { opacity: 0.35 },
});
