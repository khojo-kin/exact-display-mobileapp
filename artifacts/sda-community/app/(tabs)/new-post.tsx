import React, { useState, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Platform,
  StatusBar,
  Alert,
  Image,
} from "react-native";
import { Feather, Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { useAuth } from "@clerk/clerk-expo";
import { useNotifications } from "@/hooks/useNotifications";
import { VideoAudience } from "@/hooks/useVideoPosts";
import { createPost, uploadPostMedia } from "@/lib/posts";

const POST_TYPES = [
  { id: "photo", label: "Photo", icon: "image" as const },
  { id: "video", label: "Video", icon: "video" as const },
];

const TAGGABLE = [
  { id: "1", name: "Pastor James Osei", verified: true },
  { id: "2", name: "Elder Ruth Nakamura", verified: true },
  { id: "3", name: "David Mensah", verified: false },
  { id: "4", name: "Grace Adetokunbo", verified: false },
  { id: "5", name: "Samuel Boateng", verified: false },
  { id: "6", name: "Abigail Owusu", verified: false },
  { id: "7", name: "Emmanuel Darko", verified: false },
];

const POPULAR_HASHTAGS = ["#SDAcommunity", "#Sabbath", "#Prayer", "#Faith", "#Devotional", "#SDAhymns", "#SabbathSchool", "#Praise", "#Testimony", "#BibleStudy"];

const LOCATIONS = [
  "Main Sanctuary, Accra", "Fellowship Hall", "Youth Centre", "Education Block",
  "Online — Zoom", "Camp Calvary", "Community Centre, Accra", "Worship Room",
  "Music Room", "Conference Room", "Prayer Garden", "Sabbath School Room",
  "Children's Ministry Hall", "Church Library", "Baptistry", "Church Foyer",
  "Outdoor Grounds", "Health Centre", "Bible Study Room", "Memorial Hall",
];

function renderPostText(text: string) {
  const parts = text.split(/(@\w[\w\s]*|#\w+)/g);
  return parts.map((part, i) => {
    if (part.startsWith("@")) return <Text key={i} style={{ color: "#3B5BDB" }}>{part}</Text>;
    if (part.startsWith("#")) return <Text key={i} style={{ color: "#6B7B5A" }}>{part}</Text>;
    return <Text key={i} style={{ color: "#FFF" }}>{part}</Text>;
  });
}

export default function NewPostScreen() {
  const { communityId, communityName } = useLocalSearchParams<{ communityId?: string; communityName?: string }>();
  const insets = useSafeAreaInsets();
  const { userId } = useAuth();
  const [selectedType, setSelectedType] = useState("photo");
  const [postText, setPostText] = useState("");
  const [selectedMedia, setSelectedMedia] = useState<{
    uri: string;
    fileName?: string | null;
    mimeType?: string | null;
    kind: "photo" | "video";
  } | null>(null);
  const [visible, setVisible] = useState(true);
  const [isPosting, setIsPosting] = useState(false);
  const [audience, setAudience] = useState<VideoAudience>(communityId ? "community" : "everyone");
  const [location, setLocation] = useState("");
  const [locationQuery, setLocationQuery] = useState("");
  const [locationFocused, setLocationFocused] = useState(false);
  const [showTagSuggest, setShowTagSuggest] = useState(false);
  const [tagQuery, setTagQuery] = useState("");
  const [showHashtagSuggest, setShowHashtagSuggest] = useState(false);
  const [hashtagQuery, setHashtagQuery] = useState("");
  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const { addNotification } = useNotifications();
  const inputRef = useRef<TextInput>(null);

  const placeholder = "Write a caption...";

  function handleTextChange(text: string) {
    setPostText(text);
    const words = text.split(/\s/);
    const lastWord = words[words.length - 1];
    if (lastWord.startsWith("@") && lastWord.length > 1) {
      setTagQuery(lastWord.slice(1).toLowerCase());
      setShowTagSuggest(true);
      setShowHashtagSuggest(false);
    } else if (lastWord.startsWith("#") && lastWord.length > 1) {
      setHashtagQuery(lastWord.slice(1).toLowerCase());
      setShowHashtagSuggest(true);
      setShowTagSuggest(false);
    } else {
      setShowTagSuggest(false);
      setShowHashtagSuggest(false);
    }
  }

  function insertTag(name: string) {
    const words = postText.split(/\s/);
    words[words.length - 1] = `@${name.replace(/\s+/g, "")} `;
    setPostText(words.join(" "));
    setShowTagSuggest(false);
    inputRef.current?.focus();
  }

  function insertHashtag(tag: string) {
    const words = postText.split(/\s/);
    words[words.length - 1] = `${tag} `;
    setPostText(words.join(" "));
    setShowHashtagSuggest(false);
    inputRef.current?.focus();
  }

  const selectedImage = selectedMedia?.kind === "photo";
  const selectedVideo = selectedMedia?.kind === "video";

  async function pickFromLibrary(type: "photo" | "video") {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Permission required", "Please allow photo library access to upload media.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: type === "photo" ? ["images"] : ["videos"],
      allowsEditing: false,
      quality: 1,
      videoQuality: ImagePicker.UIImagePickerControllerQualityType.High,
    });

    if (!result.canceled && result.assets.length) {
      const asset = result.assets[0];
      setSelectedType(type);
      setSelectedMedia({
        uri: asset.uri,
        fileName: asset.fileName,
        mimeType: asset.mimeType,
        kind: type,
      });
    }
  }

  async function captureWithCamera(type: "photo" | "video") {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Permission required", "Please allow camera access to capture media.");
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: type === "photo" ? ["images"] : ["videos"],
      allowsEditing: false,
      quality: 1,
      videoQuality: ImagePicker.UIImagePickerControllerQualityType.High,
    });

    if (!result.canceled && result.assets.length) {
      const asset = result.assets[0];
      setSelectedType(type);
      setSelectedMedia({
        uri: asset.uri,
        fileName: asset.fileName,
        mimeType: asset.mimeType,
        kind: type,
      });
    }
  }

  async function handlePost() {
    if (!selectedMedia) {
      Alert.alert("Add media", "Please upload a photo or video before posting.");
      return;
    }
    if (!postText.trim()) {
      Alert.alert("Add caption", "Please add a caption before posting.");
      return;
    }
    if (!userId) {
      Alert.alert("Sign in required", "Please sign in before posting.");
      return;
    }

    setIsPosting(true);

    const caption = postText.trim();
    const mediaType = selectedMedia.kind === "video" ? "video" : "image";

    try {
      const mediaPath = await uploadPostMedia({
        userId,
        uri: selectedMedia.uri,
        fileName: selectedMedia.fileName,
        mimeType: selectedMedia.mimeType,
        mediaType,
      });

      await createPost({
        userId,
        caption,
        mediaType,
        mediaPath,
        audience: mediaType === "video" ? audience : "everyone",
        communityId: communityId ?? null,
      });

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      addNotification({
        title: "Post published!",
        body: caption.slice(0, 80) + (caption.length > 80 ? "..." : ""),
        type: "announcement",
      });

      setPostText("");
      setSelectedType("photo");
      setLocation("");
      setSelectedMedia(null);
      router.replace("/(tabs)");
    } catch (error: any) {
      Alert.alert("Upload failed", error?.message ?? "Could not publish this post. Please try again.");
    } finally {
      setIsPosting(false);
    }
  }

  function handleMediaPick(type: "photo" | "video" | "audio") {
    setSelectedType(type);
    Haptics.selectionAsync();
    const isVideo = type === "video";
    Alert.alert(
      isVideo ? "Upload Video" : "Upload Photo",
      isVideo ? "Choose video source" : "Choose image source",
      [
        { text: isVideo ? "Record Video" : "Take Photo", onPress: () => captureWithCamera(isVideo ? "video" : "photo") },
        { text: "Choose from Library", onPress: () => pickFromLibrary(isVideo ? "video" : "photo") },
        ...(isVideo
          ? [
              {
                text: "Go Live",
                onPress: () => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  router.push("/meeting");
                },
              },
            ]
          : []),
        { text: "Cancel", style: "cancel" },
      ]
    );
  }

  const filteredTags = TAGGABLE.filter((t) => t.name.toLowerCase().includes(tagQuery));
  const filteredHashtags = POPULAR_HASHTAGS.filter((h) => h.toLowerCase().includes(hashtagQuery.toLowerCase()));
  const filteredLocations = locationQuery.length > 0
    ? LOCATIONS.filter((l) => l.toLowerCase().includes(locationQuery.toLowerCase()))
    : LOCATIONS.slice(0, 5);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0A0A0A" />
      <View style={[styles.header, { paddingTop: topPad }]}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.cancelText}>Cancel</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>New Post</Text>
        <TouchableOpacity
          style={[styles.postButton, (!postText.trim() || isPosting) && styles.postButtonDisabled]}
          onPress={handlePost}
          disabled={isPosting}
        >
          <Text style={[styles.postButtonText, (!postText.trim() || isPosting) && styles.postButtonTextDisabled]}>{isPosting ? "Posting..." : "Post"}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {communityId ? (
          <View style={styles.communityTarget}>
            <Ionicons name="people-circle-outline" size={20} color="#D4E9CB" />
            <View style={{ flex: 1 }}>
              <Text style={styles.communityTargetLabel}>Posting in community</Text>
              <Text style={styles.communityTargetName}>{communityName || "Community"}</Text>
            </View>
          </View>
        ) : null}
        {/* Post type */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>POST TYPE</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.typePills}>
            {POST_TYPES.map((type) => (
              <TouchableOpacity
                key={type.id}
                style={[styles.typePill, selectedType === type.id && styles.typePillActive]}
                onPress={() => { Haptics.selectionAsync(); setSelectedType(type.id); }}
              >
                <Feather name={type.icon} size={14} color={selectedType === type.id ? "#FFFFFF" : "#8E8E93"} />
                <Text style={[styles.typePillText, selectedType === type.id && styles.typePillTextActive]}>{type.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* Text area with highlighted tags/hashtags */}
        <View style={styles.textAreaContainer}>
          <TextInput
            ref={inputRef}
            style={styles.textArea}
            placeholder={placeholder}
            placeholderTextColor="#636366"
            multiline
            value={postText}
            onChangeText={handleTextChange}
            autoFocus
            textAlignVertical="top"
          />
        </View>

        {/* Tag suggestions */}
        {showTagSuggest && filteredTags.length > 0 && (
          <View style={styles.suggestBox}>
            <Text style={styles.suggestLabel}>TAG A PERSON</Text>
            {filteredTags.map((t) => (
              <TouchableOpacity key={t.id} style={styles.suggestRow} onPress={() => insertTag(t.name)}>
                <View style={[styles.suggestAvatar, { backgroundColor: "#3B5BDB" }]}>
                  <Text style={styles.suggestAvatarText}>{t.name.split(" ").map((n) => n[0]).join("").slice(0, 2)}</Text>
                </View>
                <Text style={styles.suggestName}>{t.name}</Text>
                {t.verified && <Ionicons name="checkmark-circle" size={14} color="#0E7B5B" />}
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Hashtag suggestions */}
        {showHashtagSuggest && filteredHashtags.length > 0 && (
          <View style={styles.suggestBox}>
            <Text style={styles.suggestLabel}>HASHTAGS</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, padding: 4 }}>
              {filteredHashtags.map((tag) => (
                <TouchableOpacity key={tag} style={styles.hashtagChip} onPress={() => insertHashtag(tag)}>
                  <Text style={styles.hashtagChipText}>{tag}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Quick insert buttons */}
        <View style={styles.insertRow}>
          <TouchableOpacity style={styles.insertBtn} onPress={() => { setPostText((t) => t + "@"); handleTextChange(postText + "@"); }}>
            <Text style={styles.insertBtnText}>@ Mention</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.insertBtn} onPress={() => { setPostText((t) => t + "#"); handleTextChange(postText + "#"); }}>
            <Text style={styles.insertBtnText}># Hashtag</Text>
          </TouchableOpacity>
        </View>

        {/* Location — inline live search */}
        <View style={styles.locationSection}>
          <View style={[styles.locationRow, locationFocused && styles.locationRowFocused]}>
            <Ionicons name="location-outline" size={18} color={location ? "#6B7B5A" : locationFocused ? "#6B7B5A" : "#636366"} />
            <TextInput
              style={[styles.locationInput, location ? { color: "#6B7B5A" } : {}]}
              placeholder="Add location..."
              placeholderTextColor="#636366"
              value={locationQuery}
              onChangeText={(t) => { setLocationQuery(t); setLocation(""); }}
              onFocus={() => setLocationFocused(true)}
              onBlur={() => setTimeout(() => setLocationFocused(false), 180)}
              returnKeyType="done"
            />
            {locationQuery.length > 0 && (
              <TouchableOpacity onPress={() => { setLocationQuery(""); setLocation(""); }}>
                <Ionicons name="close-circle" size={16} color="#636366" />
              </TouchableOpacity>
            )}
          </View>
          {locationFocused && filteredLocations.length > 0 && (
            <View style={styles.locationSuggestions}>
              <Text style={styles.locationSugLabel}>
                {locationQuery.length > 0 ? "MATCHING LOCATIONS" : "SUGGESTED LOCATIONS"}
              </Text>
              {filteredLocations.map((loc) => (
                <TouchableOpacity
                  key={loc}
                  style={[styles.locationSugRow, location === loc && styles.locationSugRowActive]}
                  onPress={() => { setLocation(loc); setLocationQuery(loc); setLocationFocused(false); }}
                >
                  <Ionicons name="location-sharp" size={14} color={location === loc ? "#6B7B5A" : "#636366"} />
                  <Text style={[styles.locationSugText, location === loc && { color: "#6B7B5A" }]}>{loc}</Text>
                  {location === loc && <Ionicons name="checkmark-circle" size={15} color="#6B7B5A" style={{ marginLeft: "auto" }} />}
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {(selectedType === "photo" || selectedType === "video" || selectedImage || selectedVideo) && (
          <TouchableOpacity style={styles.mediaPlaceholder} activeOpacity={0.7} onPress={() => handleMediaPick(selectedType as "photo" | "video") }>
            {selectedImage ? (
              <Image source={{ uri: selectedMedia?.uri }} style={styles.uploadPreview} resizeMode="cover" />
            ) : selectedVideo ? (
              <View style={styles.videoPreview}>
                <Ionicons name="play-circle" size={42} color="#FFFFFF" />
                <Text style={styles.videoPreviewText}>Video ready</Text>
              </View>
            ) : (
              <>
                <Ionicons name={selectedType === "video" ? "videocam-outline" : "image-outline"} size={40} color="#3C3C3E" />
                <Text style={styles.mediaPlaceholderText}>Tap to upload {selectedType}</Text>
              </>
            )}
          </TouchableOpacity>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Platform.OS === "web" ? 34 : insets.bottom + 8 }]}>
        <View style={styles.mediaActions}>
          <TouchableOpacity style={styles.mediaActionBtn} onPress={() => handleMediaPick("photo")}>
            <Ionicons name="image-outline" size={22} color={selectedType === "photo" ? "#6B7B5A" : "#8E8E93"} />
            <Text style={[styles.mediaActionText, selectedType === "photo" && { color: "#6B7B5A" }]}>Photo</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.mediaActionBtn} onPress={() => handleMediaPick("video")}>
            <Ionicons name="videocam-outline" size={22} color={selectedType === "video" ? "#6B7B5A" : "#8E8E93"} />
            <Text style={[styles.mediaActionText, selectedType === "video" && { color: "#6B7B5A" }]}>Video</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.mediaActionBtn}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              router.push("/meeting");
            }}
          >
            <Ionicons name="radio-outline" size={22} color="#FF453A" />
            <Text style={[styles.mediaActionText, { color: "#FF453A" }]}>Go Live</Text>
          </TouchableOpacity>
        </View>
        {selectedType === "video" && (
          <View style={styles.audienceRow}>
            {([
              { id: "everyone", label: "Everyone" },
              { id: "followers", label: "Followers only" },
              { id: "community", label: "My Community" },
            ] as const).map((item) => (
              <TouchableOpacity
                key={item.id}
                style={[styles.audiencePill, audience === item.id && styles.audiencePillActive]}
                onPress={() => setAudience(item.id)}
              >
                <Text style={[styles.audienceText, audience === item.id && styles.audienceTextActive]}>{item.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
        <TouchableOpacity style={styles.visibilityRow} onPress={() => { Haptics.selectionAsync(); setVisible((v) => !v); }}>
          <Ionicons name={visible ? "eye-outline" : "eye-off-outline"} size={18} color={visible ? "#6B7B5A" : "#8E8E93"} />
          <Text style={[styles.visibilityText, visible && { color: "#6B7B5A" }]}>
            {visible ? "Visible to SDA members" : "Only visible to me"}
          </Text>
        </TouchableOpacity>
      </View>

    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0A0A" },
  header: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 16, paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#2C2C2E",
  },
  cancelText: { color: "#8E8E93", fontSize: 16 },
  headerTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  postButton: { backgroundColor: "#6B7B5A", paddingHorizontal: 16, paddingVertical: 7, borderRadius: 20 },
  postButtonDisabled: { backgroundColor: "#2C2C2E" },
  postButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "600" },
  postButtonTextDisabled: { color: "#636366" },
  body: { flex: 1 },
  communityTarget: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#4A6741",
    backgroundColor: "#182116",
    padding: 11,
  },
  communityTargetLabel: { color: "#8AA477", fontSize: 11, fontWeight: "700", textTransform: "uppercase" },
  communityTargetName: { color: "#FFFFFF", fontSize: 14, fontWeight: "700", marginTop: 2 },
  section: { paddingTop: 16 },
  sectionLabel: { color: "#636366", fontSize: 11, fontWeight: "600", letterSpacing: 0.5, paddingHorizontal: 16, marginBottom: 10 },
  typePills: { paddingHorizontal: 14, gap: 8 },
  typePill: {
    flexDirection: "row", alignItems: "center", gap: 6,
    paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20,
    backgroundColor: "#1C1C1E", borderWidth: StyleSheet.hairlineWidth, borderColor: "#2C2C2E",
  },
  typePillActive: { backgroundColor: "#4A6741", borderColor: "#6B7B5A" },
  typePillText: { color: "#8E8E93", fontSize: 13, fontWeight: "500" },
  typePillTextActive: { color: "#FFFFFF", fontWeight: "600" },
  textAreaContainer: { paddingHorizontal: 16, paddingTop: 16 },
  textArea: { color: "#FFFFFF", fontSize: 16, lineHeight: 24, minHeight: 120 },
  suggestBox: { marginHorizontal: 16, backgroundColor: "#1C1C1E", borderRadius: 12, padding: 10, marginTop: 4 },
  suggestLabel: { color: "#636366", fontSize: 10, fontWeight: "600", letterSpacing: 0.5, marginBottom: 8 },
  suggestRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 },
  suggestAvatar: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  suggestAvatarText: { color: "#FFF", fontSize: 10, fontWeight: "700" },
  suggestName: { flex: 1, color: "#FFF", fontSize: 14 },
  hashtagChip: { backgroundColor: "#4A674122", borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6, borderWidth: StyleSheet.hairlineWidth, borderColor: "#6B7B5A44" },
  hashtagChipText: { color: "#6B7B5A", fontSize: 13, fontWeight: "600" },
  insertRow: { flexDirection: "row", gap: 8, paddingHorizontal: 16, marginTop: 12 },
  insertBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, backgroundColor: "#1C1C1E" },
  insertBtnText: { color: "#8E8E93", fontSize: 13 },
  locationSection: {
    marginHorizontal: 16, marginTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#2C2C2E",
  },
  locationRow: {
    flexDirection: "row", alignItems: "center", gap: 8,
    paddingVertical: 10,
  },
  locationRowFocused: {},
  locationInput: { flex: 1, color: "#636366", fontSize: 14, paddingVertical: 0 },
  locationSuggestions: {
    backgroundColor: "#1C1C1E",
    borderRadius: 12,
    marginBottom: 8,
    overflow: "hidden",
  },
  locationSugLabel: {
    color: "#636366", fontSize: 10, fontWeight: "600", letterSpacing: 0.5,
    paddingHorizontal: 12, paddingTop: 10, paddingBottom: 4,
  },
  locationSugRow: {
    flexDirection: "row", alignItems: "center", gap: 10,
    paddingHorizontal: 12, paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#2C2C2E",
  },
  locationSugRowActive: { backgroundColor: "#6B7B5A11" },
  locationSugText: { flex: 1, color: "#FFFFFFCC", fontSize: 14 },
  mediaPlaceholder: {
    margin: 16, width: "auto", aspectRatio: 4 / 5, backgroundColor: "#1C1C1E", borderRadius: 12,
    alignItems: "center", justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth, borderColor: "#2C2C2E", borderStyle: "dashed", gap: 8,
  },
  uploadPreview: { width: "100%", height: "100%", borderRadius: 12 },
  videoPreview: {
    width: "100%",
    height: "100%",
    borderRadius: 12,
    backgroundColor: "#1B2230",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  videoPreviewText: { color: "#FFF", fontSize: 14, fontWeight: "600" },
  mediaPlaceholderText: { color: "#636366", fontSize: 14 },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#2C2C2E",
    paddingHorizontal: 16, paddingTop: 12,
  },
  mediaActions: { flexDirection: "row", gap: 20, marginBottom: 12 },
  mediaActionBtn: { flexDirection: "row", alignItems: "center", gap: 6 },
  mediaActionText: { color: "#8E8E93", fontSize: 13 },
  audienceRow: { flexDirection: "row", gap: 8, marginBottom: 10 },
  audiencePill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#1C1C1E",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#2C2C2E",
  },
  audiencePillActive: { backgroundColor: "#2B3E24", borderColor: "#6B7B5A" },
  audienceText: { color: "#8E8E93", fontSize: 12, fontWeight: "600" },
  audienceTextActive: { color: "#D4E9CB" },
  visibilityRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6 },
  visibilityText: { color: "#8E8E93", fontSize: 13 },
});
