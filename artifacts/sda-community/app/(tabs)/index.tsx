import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Platform,
  ScrollView,
  StatusBar,
  Alert,
  Share,
  Modal,
  Dimensions,
  ActivityIndicator,
  Animated,
  Image,
  RefreshControl,
} from "react-native";
import { Feather, Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { useAuth } from "@clerk/clerk-expo";
import { useNotifications } from "@/hooks/useNotifications";
import { useVideoPosts } from "@/hooks/useVideoPosts";
import { useTheme } from "@/hooks/useTheme";
import { supabase } from "@/lib/supabase";
import { fetchRecentPosts, togglePostLike } from "@/lib/posts";
import { fetchSuggestedProfiles, type AppProfile } from "@/lib/profiles";
import { followUser, getFollowingIds, unfollowUser } from "@/lib/follows";
import { PostVideo } from "@/components/PostVideo";

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get("window");

const DAILY_VERSES = [
  { ref: "Jeremiah 29:11", text: "For I know the plans I have for you, declares the Lord, plans to prosper you and not to harm you, plans to give you hope and a future." },
  { ref: "Philippians 4:13", text: "I can do all this through him who gives me strength." },
  { ref: "Romans 8:28", text: "And we know that in all things God works for the good of those who love him, who have been called according to his purpose." },
  { ref: "Proverbs 3:5-6", text: "Trust in the Lord with all your heart and lean not on your own understanding; in all your ways submit to him, and he will make your paths straight." },
  { ref: "Psalm 23:1", text: "The Lord is my shepherd, I lack nothing." },
  { ref: "Isaiah 40:31", text: "But those who hope in the Lord will renew their strength. They will soar on wings like eagles; they will run and not grow weary, they will walk and not be faint." },
  { ref: "Matthew 11:28", text: "Come to me, all you who are weary and burdened, and I will give you rest." },
  { ref: "John 3:16", text: "For God so loved the world that he gave his one and only Son, that whoever believes in him shall not perish but have eternal life." },
  { ref: "Psalm 46:1", text: "God is our refuge and strength, an ever-present help in trouble." },
  { ref: "2 Timothy 1:7", text: "For the Spirit God gave us does not make us timid, but gives us power, love and self-discipline." },
  { ref: "Lamentations 3:22-23", text: "Because of the Lord's great love we are not consumed, for his compassions never fail. They are new every morning; great is your faithfulness." },
  { ref: "Joshua 1:9", text: "Have I not commanded you? Be strong and courageous. Do not be afraid; do not be discouraged, for the Lord your God will be with you wherever you go." },
  { ref: "Psalm 119:105", text: "Your word is a lamp for my feet, a light on my path." },
  { ref: "Romans 12:2", text: "Do not conform to the pattern of this world, but be transformed by the renewing of your mind." },
  { ref: "Psalm 37:4", text: "Take delight in the Lord, and he will give you the desires of your heart." },
  { ref: "Ephesians 2:8-9", text: "For it is by grace you have been saved, through faith—and this is not from yourselves, it is the gift of God—not by works, so that no one can boast." },
  { ref: "John 14:6", text: "Jesus answered, 'I am the way and the truth and the life. No one comes to the Father except through me.'" },
  { ref: "Psalm 91:1-2", text: "Whoever dwells in the shelter of the Most High will rest in the shadow of the Almighty. I will say of the Lord, 'He is my refuge and my fortress, my God, in whom I trust.'" },
  { ref: "Galatians 5:22-23", text: "But the fruit of the Spirit is love, joy, peace, forbearance, kindness, goodness, faithfulness, gentleness and self-control." },
  { ref: "Hebrews 11:1", text: "Now faith is confidence in what we hope for and assurance about what we do not see." },
  { ref: "1 John 4:19", text: "We love because he first loved us." },
  { ref: "Psalm 34:8", text: "Taste and see that the Lord is good; blessed is the one who takes refuge in him." },
  { ref: "Micah 6:8", text: "He has shown you, O mortal, what is good. And what does the Lord require of you? To act justly and to love mercy and to walk humbly with your God." },
  { ref: "Romans 5:8", text: "But God demonstrates his own love for us in this: While we were still sinners, Christ died for us." },
  { ref: "Psalm 28:7", text: "The Lord is my strength and my shield; my heart trusts in him, and he helps me. My heart leaps for joy, and with my song I praise him." },
  { ref: "Colossians 3:2", text: "Set your minds on things above, not on earthly things." },
  { ref: "James 1:17", text: "Every good and perfect gift is from above, coming down from the Father of the heavenly lights, who does not change like shifting shadows." },
  { ref: "1 Corinthians 13:13", text: "And now these three remain: faith, hope and love. But the greatest of these is love." },
  { ref: "Revelation 21:4", text: "He will wipe every tear from their eyes. There will be no more death or mourning or crying or pain, for the old order of things has passed away." },
  { ref: "Deuteronomy 31:8", text: "The Lord himself goes before you and will be with you; he will never leave you nor forsake you. Do not be afraid; do not be discouraged." },
];

function getDailyVerse() {
  const dayOfYear = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0).getTime()) / 86400000);
  return DAILY_VERSES[dayOfYear % DAILY_VERSES.length];
}

function VerseOfTheDayCard({ onShare }: { onShare: () => void }) {
  const verse = getDailyVerse();
  const shimmer = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(shimmer, { toValue: 1, duration: 3000, useNativeDriver: true }),
        Animated.timing(shimmer, { toValue: 0, duration: 3000, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  const glowOpacity = shimmer.interpolate({ inputRange: [0, 1], outputRange: [0.05, 0.15] });

  return (
    <TouchableOpacity
      style={styles.verseCard}
      activeOpacity={0.9}
      onPress={() => router.push("/bible")}
    >
      <Animated.View style={[StyleSheet.absoluteFill, styles.verseGlow, { opacity: glowOpacity }]} />
      <View style={styles.verseCardTop}>
        <View style={styles.verseIconWrap}>
          <Ionicons name="book-outline" size={16} color="#B8860B" />
        </View>
        <Text style={styles.verseCardLabel}>VERSE OF THE DAY</Text>
        <TouchableOpacity style={styles.verseShareBtn} onPress={onShare}>
          <Feather name="share-2" size={14} color="#8E8E93" />
        </TouchableOpacity>
      </View>
      <Text style={styles.verseText}>"{verse.text}"</Text>
      <Text style={styles.verseRef}>— {verse.ref}</Text>
    </TouchableOpacity>
  );
}

interface CommunityPost {
  id: string;
  authorId: string;
  author: string;
  authorAvatarUrl?: string;
  role?: string;
  roleColor?: string;
  timeAgo: string;
  createdAt?: string;
  content: string;
  hasMedia?: boolean;
  imageKey?: "banner" | "logo";
  mediaUri?: string;
  mediaType?: "image" | "video";
  reactions: number;
  comments: number;
  liked: boolean;
  saved: boolean;
  commentsPreview?: { author: string; text: string }[];
  isOwnPost: boolean;
}

type FeedItem =
  | { type: "post"; data: CommunityPost }
  | { type: "suggested_people" }
  | { type: "suggested_shorts" };

const STORIES = [
  { id: "you", label: "Your Story", color: "#4A6741", isYou: true, isGoLive: false, isLive: false, liveId: "", initials: "You" },
  { id: "go-live", label: "Go Live", color: "#B33A3A", isGoLive: true, isYou: false, isLive: false, liveId: "", initials: "Go" },
];

const QUICK_ACTIONS = [
  { label: "Read Bible", icon: "book-outline", route: "/bible", color: "#D4A72C" },
  { label: "Find community", icon: "people-outline", route: "/community", color: "#7F9B6D" },
  { label: "Church events", icon: "calendar-outline", route: "/church-events", color: "#6E8BCB" },
] as const;

const COMMUNITY_POSTS: CommunityPost[] = [];

const AVATAR_COLORS: Record<string, string> = {
  "Pastor James Osei": "#3B5BDB",
  "David Mensah": "#C85200",
  "Elder Ruth Nakamura": "#B8860B",
  "Grace Adetokunbo": "#0E7B5B",
};

function getColor(name: string) {
  return AVATAR_COLORS[name] ?? "#4A6741";
}

function isTransientPost(post: CommunityPost) {
  return post.id.startsWith("u-") || post.id.startsWith("v-");
}

function formatTimeAgo(isoDate: string) {
  const date = new Date(isoDate).getTime();
  if (!Number.isFinite(date)) return "now";

  const diffSeconds = Math.max(0, Math.floor((Date.now() - date) / 1000));
  if (diffSeconds < 60) return "now";

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

function sortFeedPosts(posts: CommunityPost[]) {
  const transientPosts = posts.filter(isTransientPost);
  const persistentPosts = posts
    .filter((post) => !isTransientPost(post))
    .sort((a, b) => {
      const score = (post: CommunityPost) => post.reactions * 2 + post.comments * 3 + Math.random() * 18;
      return score(b) - score(a);
    });

  return [...transientPosts, ...persistentPosts];
}

function AvatarCircle({ name, color, size = 36 }: { name: string; color?: string; size?: number }) {
  const c = color ?? getColor(name);
  const initials = name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: "#FFF", fontWeight: "700", fontSize: size * 0.38 }}>{initials}</Text>
    </View>
  );
}

function StoryCircle({ story }: { story: typeof STORIES[0] }) {
  function handlePress() {
    if (story.isGoLive) {
      router.push("/go-live");
    } else if (story.isYou) {
      router.push({ pathname: "/(tabs)/new-post" });
    } else if (story.liveId) {
      router.push({ pathname: "/live", params: { id: story.liveId } });
    } else {
      router.push({ pathname: "/story/[id]", params: { id: story.id } });
    }
  }
  return (
    <TouchableOpacity style={styles.storyItem} onPress={handlePress} activeOpacity={0.8}>
      <View style={[styles.storyRing, { borderColor: story.isLive ? "#FF3B30" : story.isGoLive ? "#FF6A63" : story.isYou ? "#2C2C2E" : "#6B7B5A", borderStyle: story.isGoLive ? "dashed" : "solid" }]}> 
        <View style={[styles.storyAvatar, { backgroundColor: story.color }]}>
          {story.isGoLive ? (
            <Ionicons name="radio-outline" size={20} color="#FFFFFF" />
          ) : story.isYou ? (
            <Ionicons name="add" size={22} color="#FFFFFF" />
          ) : (
            <Text style={styles.storyInitials}>{story.initials}</Text>
          )}
        </View>
        {story.isLive && (
          <View style={styles.liveBadge}>
            <Text style={styles.liveBadgeText}>LIVE</Text>
          </View>
        )}
      </View>
      <Text style={[styles.storyLabel, story.isLive && styles.storyLabelLive]} numberOfLines={1}>{story.label}</Text>
    </TouchableOpacity>
  );
}

function QuickActions() {
  return (
    <View style={styles.quickSection}>
      <View style={styles.sectionHeadingRow}>
        <View>
          <Text style={styles.sectionEyebrow}>WELCOME BACK</Text>
          <Text style={styles.sectionHeading}>Stay rooted today</Text>
        </View>
        <View style={styles.sabbathPill}>
          <View style={styles.sabbathDot} />
          <Text style={styles.sabbathPillText}>Together in faith</Text>
        </View>
      </View>
      <View style={styles.quickActionsRow}>
        {QUICK_ACTIONS.map((action) => (
          <TouchableOpacity
            key={action.label}
            style={styles.quickAction}
            activeOpacity={0.76}
            onPress={() => router.push(action.route as any)}
          >
            <View style={[styles.quickActionIcon, { backgroundColor: `${action.color}20` }]}>
              <Ionicons name={action.icon} size={20} color={action.color} />
            </View>
            <Text style={styles.quickActionLabel} numberOfLines={2}>{action.label}</Text>
            <Ionicons name="arrow-forward" size={14} color="#5F5F66" />
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

function SuggestedPeopleBanner({
  people,
  followedIds,
  onToggleFollow,
}: {
  people: AppProfile[];
  followedIds: Set<string>;
  onToggleFollow: (profile: AppProfile) => void;
}) {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed || people.length === 0) return null;

  return (
    <View style={styles.suggestBanner}>
      <View style={styles.suggestBannerHeader}>
        <View style={styles.suggestBannerLeft}>
          <Ionicons name="people-outline" size={16} color="#6B7B5A" />
          <Text style={styles.suggestBannerTitle}>Suggested for You</Text>
        </View>
        <TouchableOpacity onPress={() => setDismissed(true)}>
          <Ionicons name="close" size={18} color="#636366" />
        </TouchableOpacity>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.suggestScroll}>
        {people.map((person) => {
          const initials = person.fullName.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();
          const isFollowed = followedIds.has(person.id);
          return (
            <TouchableOpacity
              key={person.id}
              style={styles.personCard}
              onPress={() => router.push({ pathname: "/user-profile", params: { id: person.id } })}
            >
              <View style={[styles.personAvatar, { backgroundColor: "#4A6741" }]}>
                {person.avatarUrl ? <Image source={{ uri: person.avatarUrl }} style={styles.personAvatarImage} /> : <Text style={styles.personAvatarText}>{initials}</Text>}
              </View>
              <View style={styles.personNameRow}>
                <Text style={styles.personName} numberOfLines={1}>{person.fullName.split(" ")[0]}</Text>
                {person.isVerified && <Ionicons name="checkmark-circle" size={11} color="#0E7B5B" />}
              </View>
              <TouchableOpacity
                style={[styles.followBtn, isFollowed && styles.followBtnActive]}
                onPress={() => {
                  Haptics.selectionAsync();
                  onToggleFollow(person);
                }}
              >
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.9}
                  style={[styles.followBtnText, isFollowed && styles.followBtnTextActive]}
                >
                  {isFollowed ? "Following" : "Follow"}
                </Text>
              </TouchableOpacity>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

function SuggestedShortsStrip({ dynamicShorts }: { dynamicShorts: { id: string; creator: string; title: string; color: string }[] }) {
  const previewItems = dynamicShorts.slice(0, 8);

  if (!previewItems.length) return null;

  return (
    <View style={styles.shortsSection}>
      <View style={styles.shortsHeader}>
            <Text style={styles.shortsTitle}>Suggested Videos</Text>
        <TouchableOpacity onPress={() => router.push("/shorts-see-all" as any)}> 
          <Text style={styles.shortsSeeAll}>See all</Text>
        </TouchableOpacity>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.shortsScroll}
      >
        {previewItems.map((short) => (
          <TouchableOpacity
            key={short.id}
            style={[styles.shortCard, { backgroundColor: short.color }]}
            activeOpacity={0.9}
            onPress={() => router.push({ pathname: "/shorts", params: { id: short.id } })}
          >
            <View style={styles.shortOverlay} />
            <View style={styles.shortPlayPill}>
              <Ionicons name="play" size={10} color="#FFF" />
            </View>
            <View style={styles.shortBottomMeta}>
              <Text style={styles.shortMetaHandle}>@{short.creator.toLowerCase()}</Text>
              <View style={styles.shortMetaDot} />
              <Text style={styles.shortMetaViews}>For You</Text>
            </View>
            <Text style={styles.shortCreator}>{short.creator}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

// Instagram-style bottom sheet action menu
function PostActionsSheet({
  visible,
  post,
  isFollowed,
  onClose,
  onFollow,
  onHide,
}: {
  visible: boolean;
  post: CommunityPost | null;
  isFollowed: boolean;
  onClose: () => void;
  onFollow: () => void;
  onHide: () => void;
}) {
  if (!post) return null;

  const isOwnPost = post.isOwnPost;

  const actions = isOwnPost
    ? [
        { label: "Edit Post", icon: "pencil-outline", color: "#FFF", onPress: () => { onClose(); router.push({ pathname: "/new-post", params: { editId: post.id } } as any); } },
        { label: "Delete Post", icon: "trash-outline", color: "#FF453A", onPress: () => { onClose(); Alert.alert("Delete Post", "Are you sure you want to delete this post?", [{ text: "Delete", style: "destructive" }, { text: "Cancel", style: "cancel" }]); } },
        { label: "Copy Link", icon: "link-outline", color: "#FFF", onPress: async () => { onClose(); const link = `https://sdacommunity.app/post/${post.id}`; if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator?.clipboard) { await navigator.clipboard.writeText(link).catch(() => {}); Alert.alert("Copied", "Post link copied to clipboard."); } else { await Share.share({ message: link }); } } },
        { label: "Share", icon: "share-outline", color: "#FFF", onPress: () => { onClose(); Share.share({ message: `Check out this post by ${post.author} on SDA Community:\n\n"${post.content}"` }); } },
      ]
    : [
        {
          label: isFollowed ? `Unfollow ${post.author.split(" ")[0]}` : `Follow ${post.author.split(" ")[0]}`,
          icon: isFollowed ? "person-remove-outline" : "person-add-outline",
          color: isFollowed ? "#FF453A" : "#6B7B5A",
          onPress: () => { onFollow(); onClose(); },
        },
        { label: "Send Message", icon: "chatbubble-outline", color: "#FFF", onPress: () => { onClose(); router.push({ pathname: "/dm/[id]", params: { id: post.authorId } }); } },
        { label: "Copy Link", icon: "link-outline", color: "#FFF", onPress: async () => { onClose(); const link = `https://sdacommunity.app/post/${post.id}`; if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator?.clipboard) { await navigator.clipboard.writeText(link).catch(() => {}); Alert.alert("Copied", "Post link copied to clipboard."); } else { await Share.share({ message: link }); } } },
        { label: "Share", icon: "share-outline", color: "#FFF", onPress: () => { onClose(); Share.share({ message: `Check out this post by ${post.author} on SDA Community:\n\n"${post.content}"` }); } },
        { label: "Not Interested", icon: "eye-off-outline", color: "#FFF", onPress: () => { onHide(); onClose(); } },
        { label: "Mute", icon: "volume-mute-outline", color: "#FFF", onPress: () => { onClose(); Alert.alert("Muted", `You won't see posts from ${post.author.split(" ")[0]} in your feed.`); } },
        { label: "Report Post", icon: "flag-outline", color: "#FF453A", onPress: () => { onClose(); Alert.alert("Report Submitted", "Thank you for helping keep SDA Community safe. Our team will review this post.", [{ text: "OK" }]); } },
      ];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity style={styles.sheetOverlay} activeOpacity={1} onPress={onClose}>
        <TouchableOpacity activeOpacity={1} style={styles.sheetContainer}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetAuthorRow}>
            <AvatarCircle name={post.author} size={42} />
            <View style={styles.sheetAuthorInfo}>
              <Text style={styles.sheetAuthorName}>{post.author}</Text>
              <Text style={styles.sheetAuthorTime}>{post.timeAgo}</Text>
            </View>
          </View>
          <View style={styles.sheetDivider} />
          {actions.map((action, i) => (
            <TouchableOpacity key={i} style={styles.sheetAction} onPress={action.onPress}>
              <View style={[styles.sheetActionIcon, { backgroundColor: action.color === "#FF453A" ? "#FF453A22" : action.color === "#6B7B5A" ? "#6B7B5A22" : "#1C1C1E" }]}>
                <Ionicons name={action.icon as any} size={20} color={action.color} />
              </View>
              <Text style={[styles.sheetActionLabel, { color: action.color }]}>{action.label}</Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity style={styles.sheetCancelBtn} onPress={onClose}>
            <Text style={styles.sheetCancelText}>Cancel</Text>
          </TouchableOpacity>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

function PostCard({
  post,
  onLike,
  onSave,
  onMore,
  isFollowed,
}: {
  post: CommunityPost;
  onLike: (id: string) => void;
  onSave: (id: string) => void;
  onMore: (post: CommunityPost) => void;
  isFollowed: boolean;
}) {
  const imageSource = post.mediaUri
    ? { uri: post.mediaUri }
    : post.imageKey === "logo"
    ? require("@/assets/images/sda-logo.png")
    : require("@/assets/images/banner.png");

  function handleShare() {
    Haptics.selectionAsync();
    Share.share({ message: `Check out this post by ${post.author} on SDA Community:\n\n"${post.content}"` });
  }

  function handleReactions() {
    Haptics.selectionAsync();
    router.push({ pathname: "/post/[id]", params: { id: post.id } });
  }

  function handleAddComment() {
    router.push({ pathname: "/post/[id]", params: { id: post.id } });
  }

  return (
    <View style={styles.postCard}>
      <View style={styles.postHeader}>
        <TouchableOpacity onPress={() => router.push({ pathname: "/user-profile", params: { id: post.authorId } })}>
          <AvatarCircle name={post.author} size={38} />
        </TouchableOpacity>
        <View style={styles.postHeaderText}>
          <View style={styles.authorRow}>
            <TouchableOpacity onPress={() => router.push({ pathname: "/user-profile", params: { id: post.authorId } })}>
              <Text style={styles.authorName}>{post.author}</Text>
            </TouchableOpacity>
            {isFollowed && (
              <View style={styles.followingBadge}>
                <Text style={styles.followingBadgeText}>Following</Text>
              </View>
            )}
          </View>
          <Text style={styles.timeAgo}>{post.timeAgo}</Text>
        </View>
        <TouchableOpacity style={styles.moreBtn} onPress={() => { Haptics.selectionAsync(); onMore(post); }}>
          <Feather name="more-horizontal" size={20} color="#636366" />
        </TouchableOpacity>
      </View>

      {post.hasMedia && (
        <TouchableOpacity
          style={styles.postImageWrap}
          activeOpacity={0.8}
          onPress={() => router.push({ pathname: "/post/[id]", params: { id: post.id } })}
        >
          {post.mediaType === "video" && post.mediaUri
            ? <PostVideo uri={post.mediaUri} style={{ width: "100%", height: "100%" }} controls={false} />
            : <Image source={imageSource} style={{ width: "100%", height: "100%" }} resizeMode="cover" />}
          {post.mediaType === "video" && (
            <View style={styles.videoOverlay}>
              <Ionicons name="play-circle" size={44} color="#FFF" />
              <Text style={styles.videoOverlayText}>Video</Text>
            </View>
          )}
        </TouchableOpacity>
      )}

      <TouchableOpacity activeOpacity={0.9} onPress={() => router.push({ pathname: "/post/[id]", params: { id: post.id } })}>
        <Text style={styles.postContent}>{post.content}</Text>
      </TouchableOpacity>

      <View style={styles.reactionBar}>
        <TouchableOpacity style={styles.reactionBtn} onPress={() => { Haptics.selectionAsync(); onLike(post.id); }}>
          <Ionicons name={post.liked ? "heart" : "heart-outline"} size={22} color={post.liked ? "#FF3B5B" : "#8E8E93"} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.reactionBtn} onPress={() => router.push({ pathname: "/post/[id]", params: { id: post.id } })}>
          <Ionicons name="chatbubble-outline" size={21} color="#8E8E93" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.reactionBtn} onPress={handleShare}>
          <Feather name="send" size={20} color="#8E8E93" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.reactionBtn} onPress={handleReactions}>
          <Ionicons name="people-outline" size={22} color="#8E8E93" />
        </TouchableOpacity>
        <View style={{ flex: 1 }} />
        <TouchableOpacity onPress={() => { Haptics.selectionAsync(); onSave(post.id); }}>
          <Ionicons name={post.saved ? "bookmark" : "bookmark-outline"} size={22} color={post.saved ? "#6B7B5A" : "#8E8E93"} />
        </TouchableOpacity>
      </View>

      <View style={styles.reactionCount}>
        <Text style={styles.reactionCountText}>{post.reactions} reactions</Text>
      </View>

      {post.commentsPreview && post.commentsPreview.length > 0 && (
        <TouchableOpacity onPress={() => router.push({ pathname: "/post/[id]", params: { id: post.id } })}>
          <View style={styles.commentPreview}>
            <Text style={styles.commentText}>
              <Text style={styles.commentAuthor}>{post.commentsPreview[0].author} </Text>
              {post.commentsPreview[0].text}
            </Text>
          </View>
        </TouchableOpacity>
      )}

      {post.comments > 0 && (
        <TouchableOpacity onPress={() => router.push({ pathname: "/post/[id]", params: { id: post.id } })}>
          <Text style={styles.viewComments}>View all {post.comments} comments</Text>
        </TouchableOpacity>
      )}

      <View style={styles.addCommentRow}>
        <AvatarCircle name="You" color="#4A6741" size={26} />
        <TouchableOpacity style={styles.addCommentInput} onPress={handleAddComment} activeOpacity={0.7}>
          <Text style={styles.addCommentPlaceholder}>Add a comment...</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { t } = useTheme();
  const { userId } = useAuth();
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [followedIds, setFollowedIds] = useState<Set<string>>(new Set());
  const [suggestedPeople, setSuggestedPeople] = useState<AppProfile[]>([]);
  const [sheetPost, setSheetPost] = useState<CommunityPost | null>(null);
  const { videoPosts } = useVideoPosts();
  const { unreadCount, addNotification } = useNotifications();
  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const [refreshing, setRefreshing] = useState(false);
  const [bottomRefreshing, setBottomRefreshing] = useState(false);
  const verseNotifiedRef = useRef(false);
  const bottomRefreshLockRef = useRef(false);

  const loadPosts = useCallback(async () => {
    const [recentPosts, followingIds] = await Promise.all([
      fetchRecentPosts(40, userId),
      userId ? getFollowingIds(userId).catch(() => []) : Promise.resolve([]),
    ]);
    setFollowedIds(new Set(followingIds));
    if (userId) {
      const suggestions = await fetchSuggestedProfiles([userId, ...followingIds], 5).catch(() => []);
      setSuggestedPeople(suggestions);
    } else {
      setSuggestedPeople([]);
    }
    setPosts(
      recentPosts.map((post) => ({
        id: post.id,
        authorId: post.authorId,
        author: post.authorName,
        authorAvatarUrl: post.authorAvatarUrl,
        timeAgo: formatTimeAgo(post.createdAt),
        createdAt: post.createdAt,
        content: post.caption,
        hasMedia: Boolean(post.mediaUrl),
        mediaUri: post.mediaUrl,
        mediaType: post.mediaType,
        reactions: post.likeCount,
        comments: post.commentCount,
        liked: post.liked,
        saved: false,
        isOwnPost: post.authorId === userId,
        commentsPreview: post.commentsPreview.map((comment) => ({
          author: comment.authorName,
          text: comment.content,
        })),
      }))
    );
  }, [userId]);

  useEffect(() => {
    let cancelled = false;

    const syncPosts = async () => {
      try {
        await loadPosts();
      } catch (error) {
        if (!cancelled) {
          console.warn("[home] failed to fetch realtime posts", error);
        }
      }
    };

    syncPosts();

    const channel = supabase
      .channel("home-posts-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "posts" },
        () => {
          syncPosts();
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [loadPosts]);

  // Decide once on mount whether and where to show suggested people
  const suggestConfig = useRef({
    show: Math.random() > 0.35,
    insertAfter: Math.floor(Math.random() * 2) + 1, // after post 1 or 2
  });

  // ── Algorithm feed: rescore + reshuffle on every visit ──
  useFocusEffect(
    useCallback(() => {
      loadPosts().catch((error) => {
        console.warn("[home] failed to refresh on focus", error);
      });
    }, [loadPosts])
  );

  useEffect(() => {
    if (verseNotifiedRef.current) return;
    verseNotifiedRef.current = true;
    const verse = getDailyVerse();
    const timer = setTimeout(() => {
      addNotification({
        title: "📖 Verse of the Day",
        body: `"${verse.text.slice(0, 80)}..." — ${verse.ref}`,
        type: "verse",
      });
    }, 1800);
    return () => clearTimeout(timer);
  }, []);

  async function handleLike(id: string) {
    const current = posts.find((post) => post.id === id);
    if (!current) return;
    if (!userId) {
      Alert.alert("Sign in required", "Please sign in to like posts.");
      return;
    }

    const nextLiked = !current.liked;
    setPosts((prev) => prev.map((p) => p.id === id ? { ...p, liked: nextLiked, reactions: Math.max(0, p.reactions + (nextLiked ? 1 : -1)) } : p));
    try {
      const count = await togglePostLike(id, userId, current.liked);
      setPosts((prev) => prev.map((p) => p.id === id ? { ...p, reactions: count } : p));
    } catch (error) {
      setPosts((prev) => prev.map((p) => p.id === id ? current : p));
      Alert.alert("Couldn't update like", "Please check your connection and try again.");
      console.warn("[home] failed to persist like", error);
    }
  }
  function handleSave(id: string) {
    setPosts((prev) => prev.map((p) => p.id === id ? { ...p, saved: !p.saved } : p));
  }
  function handleHide(postId: string) {
    setPosts((prev) => prev.filter((p) => p.id !== postId));
  }
  async function handleFollow(authorId: string, author: string) {
    if (!userId || !authorId || authorId === userId) return;
    const wasFollowing = followedIds.has(authorId);
    setFollowedIds((prev) => {
      const next = new Set(prev);
      wasFollowing ? next.delete(authorId) : next.add(authorId);
      return next;
    });
    try {
      if (wasFollowing) {
        await unfollowUser(userId, authorId);
        addNotification({ title: "Unfollowed", body: `You unfollowed ${author.split(" ")[0]}.`, type: "general" });
      } else {
        await followUser(userId, authorId);
        addNotification({ title: "Now Following", body: `You're now following ${author.split(" ")[0]}. You'll see their posts in your feed.`, type: "general" });
      }
    } catch {
      setFollowedIds((prev) => {
        const next = new Set(prev);
        wasFollowing ? next.add(authorId) : next.delete(authorId);
        return next;
      });
      Alert.alert("Follow not updated", "Please check your connection and try again.");
    }
  }

  function handleLogoPress() {
    Haptics.selectionAsync();
    loadPosts().catch((error) => {
      console.warn("[home] failed to reload posts", error);
    });
  }

  function handleSendNotification() {
    addNotification({
      title: "New Prayer Request",
      body: "Elder Ruth posted a new prayer request for the community.",
      type: "prayer",
    });
  }

  const handleRefresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    Haptics.selectionAsync();

    try {
      await loadPosts();
    } catch (error) {
      console.warn("[home] pull-to-refresh failed", error);
    }

    setRefreshing(false);
  }, [refreshing, loadPosts]);

  const handleBottomRefresh = useCallback(async () => {
    if (bottomRefreshing || bottomRefreshLockRef.current) return;

    bottomRefreshLockRef.current = true;
    setBottomRefreshing(true);
    Haptics.selectionAsync();

    try {
      await loadPosts();
    } catch (error) {
      console.warn("[home] bottom refresh failed", error);
    }

    setBottomRefreshing(false);

    // Prevent repeated rapid-fire triggers while user stays near the bottom.
    setTimeout(() => {
      bottomRefreshLockRef.current = false;
    }, 900);
  }, [bottomRefreshing, loadPosts]);

  // Build mixed feed: posts + optional suggested people card
  const feedItems = useMemo<FeedItem[]>(() => {
    const items: FeedItem[] = posts.map((p) => ({ type: "post", data: p }));
    if (suggestConfig.current.show && suggestedPeople.length > 0 && items.length > 0) {
      const pos = Math.min(suggestConfig.current.insertAfter, items.length);
      items.splice(pos, 0, { type: "suggested_people" });
    }

    const shortsPos = Math.min(2, items.length);
    if (videoPosts.length > 0 && items.length > 0) {
      items.splice(shortsPos, 0, { type: "suggested_shorts" });
    }

    return items;
  }, [posts, suggestedPeople.length, videoPosts.length]);

  const suggestedShortItems = useMemo(() => {
    if (!videoPosts.length) return [];
    return videoPosts.slice(0, 6).map((vp, idx) => ({
      id: vp.id,
      creator: vp.creator.split(" ")[0],
      title: vp.caption || "New video from your community",
      color: idx % 2 === 0 ? "#2D4A66" : "#5A3E2B",
    }));
  }, [videoPosts]);

  const header = (
    <View>
      <View
        style={[
          styles.topBar,
          { paddingTop: topPad },
          Platform.OS === "web" ? ({ backdropFilter: "blur(24px)", WebkitBackdropFilter: "blur(24px)" } as any) : {},
        ]}
      >
        <TouchableOpacity style={styles.brandLockup} onPress={handleLogoPress} activeOpacity={0.8}>
          <View style={styles.logoShell}>
            <Image
              source={require("@/assets/images/sda-logo.png")}
              style={{ width: 40, height: 40 }}
              resizeMode="contain"
            />
          </View>
          <View>
            <Text style={styles.topTitle}>SDA Community</Text>
            <Text style={styles.topSubtitle}>Faith · Fellowship · Purpose</Text>
          </View>
        </TouchableOpacity>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <TouchableOpacity style={styles.iconBtn} onPress={() => router.push("/search")}>
            <Ionicons name="search-outline" size={22} color="#FFFFFF" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn} onPress={() => router.push("/activity")}>
            <View>
              <Ionicons name="notifications-outline" size={22} color="#FFFFFF" />
              {unreadCount > 0 && (
                <View style={styles.notifBadge}>
                  <Text style={styles.notifBadgeText}>{unreadCount > 9 ? "9+" : unreadCount}</Text>
                </View>
              )}
            </View>
          </TouchableOpacity>
        </View>
      </View>

      <QuickActions />

      <VerseOfTheDayCard
        onShare={() => {
          const verse = getDailyVerse();
          Share.share({ message: `“${verse.text}” — ${verse.ref}` });
        }}
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.storiesRow} contentContainerStyle={styles.storiesContent}>
        {STORIES.map((s) => <StoryCircle key={s.id} story={s} />)}
      </ScrollView>

    </View>
  );

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: t.bg },
        Platform.OS === "web"
          ? ({
              backgroundImage:
                "radial-gradient(ellipse at 25% 15%, rgba(107,123,90,0.10) 0%, transparent 55%), radial-gradient(ellipse at 80% 75%, rgba(74,103,65,0.07) 0%, transparent 55%)",
            } as any)
          : {},
      ]}
    >
      <StatusBar barStyle={t.statusBar} backgroundColor={t.bg} />

      <PostActionsSheet
        visible={sheetPost !== null}
        post={sheetPost}
        isFollowed={sheetPost ? followedIds.has(sheetPost.authorId) : false}
        onClose={() => setSheetPost(null)}
        onFollow={() => sheetPost && handleFollow(sheetPost.authorId, sheetPost.author)}
        onHide={() => sheetPost && handleHide(sheetPost.id)}
      />

      <FlatList
        data={feedItems}
        keyExtractor={(item, index) => item.type === "post" ? item.data.id : `suggest-${index}`}
        renderItem={({ item }) => {
          if (item.type === "suggested_people") {
            return <SuggestedPeopleBanner people={suggestedPeople} followedIds={followedIds} onToggleFollow={(profile) => handleFollow(profile.id, profile.fullName)} />;
          }
          if (item.type === "suggested_shorts") {
            return <SuggestedShortsStrip dynamicShorts={suggestedShortItems} />;
          }
          return (
            <PostCard
              post={item.data}
              onLike={handleLike}
              onSave={handleSave}
              onMore={(p) => setSheetPost(p)}
              isFollowed={followedIds.has(item.data.authorId)}
            />
          );
        }}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <View style={styles.emptyIconWrap}>
              <Ionicons name="leaf-outline" size={30} color="#8EA47A" />
            </View>
            <Text style={styles.emptyTitle}>Your community feed starts here</Text>
            <Text style={styles.emptyBody}>Share an encouragement, prayer request, or a moment from your week.</Text>
            <TouchableOpacity style={styles.emptyButton} onPress={() => router.push("/(tabs)/new-post")} activeOpacity={0.8}>
              <Ionicons name="add" size={18} color="#FFFFFF" />
              <Text style={styles.emptyButtonText}>Create your first post</Text>
            </TouchableOpacity>
          </View>
        }
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        onEndReached={handleBottomRefresh}
        onEndReachedThreshold={0.35}
        contentContainerStyle={{ paddingBottom: 100 }}
        showsVerticalScrollIndicator={false}
        ListFooterComponent={
          bottomRefreshing ? (
            <View style={styles.bottomRefreshIndicator}>
              <ActivityIndicator size="small" color="#A7A7AF" />
            </View>
          ) : null
        }
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor="#E6E6EA"
            colors={["#E6E6EA"]}
            progressBackgroundColor="#1C1C1E"
          />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#07070A" },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingBottom: 13,
    backgroundColor: "rgba(7, 7, 10, 0.92)",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.07)",
  },
  brandLockup: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  logoShell: { width: 40, height: 40, borderRadius: 13, overflow: "hidden", backgroundColor: "#151A12", borderWidth: 1, borderColor: "rgba(142,164,122,0.28)" },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.055)", borderWidth: 1, borderColor: "rgba(255,255,255,0.07)" },
  topTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "700", letterSpacing: -0.25 },
  topSubtitle: { color: "#77777F", fontSize: 9, fontWeight: "600", marginTop: 2, letterSpacing: 0.35 },
  notifBadge: {
    position: "absolute",
    top: -4,
    right: -6,
    backgroundColor: "#FF3B5B",
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: "#0A0A0A",
  },
  notifBadgeText: { color: "#FFF", fontSize: 9, fontWeight: "800" },
  storiesRow: { backgroundColor: "transparent" },
  storiesContent: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 12, gap: 14 },
  storyItem: { alignItems: "center", width: 62 },
  storyRing: {
    width: 62, height: 62, borderRadius: 31, borderWidth: 2, padding: 2,
    alignItems: "center", justifyContent: "center",
  },
  storyAvatar: {
    width: 54, height: 54, borderRadius: 27,
    alignItems: "center", justifyContent: "center",
  },
  storyInitials: { color: "#FFF", fontWeight: "700", fontSize: 18 },
  storyLabel: { color: "#8E8E93", fontSize: 11, marginTop: 5, textAlign: "center" },
  storyLabelLive: { color: "#FF6B63", fontWeight: "700" },
  shortsSection: {
    marginTop: 2,
    marginBottom: 10,
  },
  shortsHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 14,
    marginBottom: 8,
  },
  shortsTitle: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  shortsSeeAll: { color: "#B0B0B5", fontSize: 12, fontWeight: "600" },
  shortsScroll: {
    paddingHorizontal: 14,
    gap: 10,
    flexDirection: "row",
    paddingRight: 14,
  },
  shortCard: {
    width: SCREEN_W * 0.44,
    height: 186,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.10)",
    borderTopColor: "rgba(255,255,255,0.16)",
    padding: 10,
    justifyContent: "flex-end",
  },
  shortOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.24)",
  },
  shortPlayPill: {
    position: "absolute",
    top: 10,
    left: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(0,0,0,0.35)",
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  shortPlayText: { color: "#FFF", fontSize: 10, fontWeight: "700" },
  shortBottomMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 5,
  },
  shortMetaHandle: { color: "#FFF", fontSize: 10, fontWeight: "700", opacity: 0.95 },
  shortMetaDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.75)" },
  shortMetaViews: { color: "#FFF", fontSize: 10, opacity: 0.85 },
  shortCreator: { color: "#F4F4F5", fontSize: 12, fontWeight: "700" },
  liveBadge: {
    position: "absolute",
    bottom: -6,
    alignSelf: "center",
    backgroundColor: "#FF3B30",
    borderRadius: 8,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  liveBadgeText: { color: "#FFF", fontSize: 8, fontWeight: "800" },
  filterRow: { backgroundColor: "#0A0A0A", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#2C2C2E" },
  filterContent: { paddingHorizontal: 14, paddingVertical: 10, gap: 8 },
  filterPill: {
    paddingHorizontal: 14, paddingVertical: 6,
    borderRadius: 20, backgroundColor: "#1C1C1E",
  },
  filterPillActive: { backgroundColor: "#6B7B5A" },
  filterText: { color: "#8E8E93", fontSize: 13, fontWeight: "500" },
  filterTextActive: { color: "#FFFFFF", fontWeight: "600" },
  separator: { height: 10, backgroundColor: "transparent" },
  postCard: {
    backgroundColor: "rgba(22, 22, 28, 0.80)",
    paddingVertical: 14,
    marginHorizontal: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.075)",
    overflow: "hidden",
  },
  postHeader: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, gap: 10, marginBottom: 10 },
  postHeaderText: { flex: 1 },
  authorRow: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
  authorName: { color: "#FFFFFF", fontSize: 14, fontWeight: "600" },
  followingBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: "#3B5BDB22" },
  followingBadgeText: { fontSize: 10, fontWeight: "600", color: "#3B5BDB" },
  timeAgo: { color: "#636366", fontSize: 12, marginTop: 1 },
  moreBtn: { padding: 4 },
  postContent: { color: "#DADADB", fontSize: 14, lineHeight: 20, paddingHorizontal: 14, marginBottom: 10 },
  postImageWrap: {
    aspectRatio: 4 / 5,
    backgroundColor: "#1C1C1E",
    marginBottom: 10,
    overflow: "hidden",
  },
  videoOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "rgba(0,0,0,0.18)",
  },
  videoOverlayText: { color: "#FFF", fontSize: 12, fontWeight: "700" },
  reactionBar: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, marginBottom: 6, gap: 4 },
  reactionBtn: { padding: 4, marginRight: 8 },
  reactionCount: { paddingHorizontal: 14, marginBottom: 4 },
  reactionCountText: { color: "#AEAEB2", fontSize: 13, fontWeight: "600" },
  commentPreview: { paddingHorizontal: 14, marginBottom: 4 },
  commentText: { color: "#AEAEB2", fontSize: 13, lineHeight: 18 },
  commentAuthor: { color: "#FFFFFF", fontWeight: "600" },
  viewComments: { color: "#8E8E93", fontSize: 13, paddingHorizontal: 14, marginBottom: 8 },
  addCommentRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, gap: 10 },
  addCommentInput: { flex: 1, backgroundColor: "rgba(255,255,255,0.06)", borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1, borderColor: "rgba(255,255,255,0.08)" },
  addCommentPlaceholder: { color: "#636366", fontSize: 13 },
  // Suggested people banner
  suggestBanner: {
    backgroundColor: "rgba(20, 20, 26, 0.82)",
    paddingTop: 14,
    paddingBottom: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255,255,255,0.09)",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.04)",
  },
  suggestBannerHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  suggestBannerLeft: { flexDirection: "row", alignItems: "center", gap: 6 },
  suggestBannerTitle: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  suggestScroll: { paddingHorizontal: 14, gap: 10 },
  personCard: {
    width: 102,
    backgroundColor: "rgba(32, 32, 40, 0.78)",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.10)",
    borderTopColor: "rgba(255,255,255,0.16)",
    padding: 10,
    alignItems: "center",
    gap: 3,
  },
  personAvatar: {
    width: 44, height: 44, borderRadius: 22,
    alignItems: "center", justifyContent: "center", marginBottom: 2, overflow: "hidden",
  },
  personAvatarImage: { width: 44, height: 44 },
  personAvatarText: { color: "#FFF", fontSize: 15, fontWeight: "700" },
  personNameRow: { flexDirection: "row", alignItems: "center", gap: 3 },
  personName: { color: "#FFF", fontSize: 11, fontWeight: "600", maxWidth: 58 },
  followBtn: {
    marginTop: 4,
    backgroundColor: "#4A6741",
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 10,
    width: "100%",
    alignItems: "center",
  },
  followBtnActive: { backgroundColor: "#2C2C2E" },
  followBtnText: { color: "#FFF", fontSize: 10, fontWeight: "700" },
  followBtnTextActive: { color: "#8E8E93" },
  bottomRefreshIndicator: {
    alignItems: "center",
    paddingVertical: 16,
  },
  // Bottom sheet styles
  sheetOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.72)",
    justifyContent: "flex-end",
  },
  sheetContainer: {
    backgroundColor: "rgba(14, 14, 20, 0.97)",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: "rgba(255,255,255,0.10)",
    paddingHorizontal: 16,
    paddingBottom: Platform.OS === "ios" ? 34 : 20,
    maxHeight: SCREEN_H * 0.75,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.18)",
    alignSelf: "center",
    marginTop: 10,
    marginBottom: 16,
  },
  sheetAuthorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 14,
  },
  sheetAuthorInfo: { flex: 1 },
  sheetAuthorName: { color: "#FFF", fontSize: 15, fontWeight: "700" },
  sheetAuthorTime: { color: "#8E8E93", fontSize: 12, marginTop: 2 },
  sheetDivider: { height: StyleSheet.hairlineWidth, backgroundColor: "rgba(255,255,255,0.08)", marginBottom: 8 },
  sheetAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 12,
  },
  sheetActionIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  sheetActionLabel: { fontSize: 15, fontWeight: "500" },
  sheetCancelBtn: {
    marginTop: 8,
    backgroundColor: "rgba(255,255,255,0.07)",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.10)",
    height: 50,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetCancelText: { color: "#FFF", fontSize: 16, fontWeight: "600" },
  verseCard: {
    marginHorizontal: 18,
    marginTop: 14,
    marginBottom: 2,
    backgroundColor: "rgba(24, 20, 10, 0.82)",
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: "rgba(184,134,11,0.22)",
    borderTopColor: "rgba(255,200,60,0.20)",
    borderLeftWidth: 3,
    borderLeftColor: "#B8860B",
    overflow: "hidden",
    position: "relative",
  },
  verseGlow: {
    backgroundColor: "#B8860B",
    borderRadius: 16,
  },
  verseCardTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 10,
  },
  verseIconWrap: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: "#B8860B22",
    alignItems: "center",
    justifyContent: "center",
  },
  verseCardLabel: { flex: 1, color: "#B8860B", fontSize: 11, fontWeight: "700", letterSpacing: 1 },
  verseShareBtn: { padding: 4 },
  verseText: { color: "#DADADB", fontSize: 14, lineHeight: 22, fontStyle: "italic", marginBottom: 8 },
  verseRef: { color: "#B8860B", fontSize: 12, fontWeight: "600" },
  quickSection: { paddingHorizontal: 18, paddingTop: 20 },
  sectionHeadingRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginBottom: 14 },
  sectionEyebrow: { color: "#7F936C", fontSize: 10, fontWeight: "800", letterSpacing: 1.3, marginBottom: 4 },
  sectionHeading: { color: "#F7F7F8", fontSize: 23, lineHeight: 28, fontWeight: "700", letterSpacing: -0.7 },
  sabbathPill: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(107,123,90,0.12)", borderWidth: 1, borderColor: "rgba(142,164,122,0.18)", paddingHorizontal: 9, paddingVertical: 6, borderRadius: 20 },
  sabbathDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#8EA47A" },
  sabbathPillText: { color: "#9DAA92", fontSize: 9, fontWeight: "700" },
  quickActionsRow: { flexDirection: "row", gap: 8 },
  quickAction: { flex: 1, minHeight: 108, backgroundColor: "rgba(255,255,255,0.045)", borderRadius: 17, borderWidth: 1, borderColor: "rgba(255,255,255,0.075)", padding: 11, alignItems: "flex-start" },
  quickActionIcon: { width: 35, height: 35, borderRadius: 11, alignItems: "center", justifyContent: "center", marginBottom: 9 },
  quickActionLabel: { color: "#E7E7E9", fontSize: 11, lineHeight: 14, fontWeight: "600", flex: 1 },
  emptyState: { marginHorizontal: 18, marginTop: 18, paddingHorizontal: 28, paddingVertical: 32, alignItems: "center", backgroundColor: "rgba(255,255,255,0.035)", borderRadius: 22, borderWidth: 1, borderColor: "rgba(255,255,255,0.07)" },
  emptyIconWrap: { width: 58, height: 58, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(107,123,90,0.15)", borderWidth: 1, borderColor: "rgba(142,164,122,0.20)", marginBottom: 16 },
  emptyTitle: { color: "#F4F4F5", fontSize: 17, fontWeight: "700", textAlign: "center", letterSpacing: -0.25 },
  emptyBody: { color: "#85858D", fontSize: 13, lineHeight: 19, textAlign: "center", marginTop: 7, maxWidth: 290 },
  emptyButton: { marginTop: 18, height: 44, borderRadius: 14, backgroundColor: "#667957", paddingHorizontal: 17, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7 },
  emptyButtonText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
});
