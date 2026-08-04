import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Feather, Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { useAuth, useUser } from "@clerk/clerk-expo";
import { useTheme } from "@/hooks/useTheme";
import { useSession } from "@/lib/session";
import {
  fetchProfileById,
  updateProfile,
  uploadProfileAvatar,
  type ProfileAccountType,
} from "@/lib/profiles";

function initials(name: string) {
  return name.split(" ").filter(Boolean).map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "M";
}

export default function EditProfileScreen() {
  const insets = useSafeAreaInsets();
  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 120 : insets.bottom + 20;
  const { t } = useTheme();
  const { userId } = useAuth();
  const { user } = useUser();
  const { updateSession } = useSession();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [pronouns, setPronouns] = useState("");
  const [bio, setBio] = useState("");
  const [website, setWebsite] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>();
  const [privateAccount, setPrivateAccount] = useState(false);
  const [showContactInfo, setShowContactInfo] = useState(false);
  const [accountType, setAccountType] = useState<ProfileAccountType>("personal");
  const [category, setCategory] = useState("");

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      if (!userId) {
        setLoading(false);
        return;
      }
      try {
        const profile = await fetchProfileById(userId);
        if (!active) return;
        setName(profile?.fullName || user?.fullName || "Member");
        setUsername(profile?.username || user?.username || "member");
        setPronouns(profile?.pronouns || "");
        setBio(profile?.bio || "");
        setWebsite(profile?.website || "");
        setEmail(profile?.email || user?.primaryEmailAddress?.emailAddress || "");
        setPhone(profile?.phone || "");
        setAvatarUrl(profile?.avatarUrl || user?.imageUrl || undefined);
        setPrivateAccount(profile?.isPrivate ?? false);
        setShowContactInfo(profile?.showContactInfo ?? false);
        setAccountType(profile?.accountType ?? "personal");
        setCategory(profile?.category || "");
      } catch (error: any) {
        Alert.alert("Profile unavailable", error?.message ?? "We could not load your profile.");
      } finally {
        if (active) setLoading(false);
      }
    }
    loadProfile();
    return () => {
      active = false;
    };
  }, [user?.fullName, user?.imageUrl, user?.primaryEmailAddress?.emailAddress, user?.username, userId]);

  const accountLabel = useMemo(
    () => accountType === "personal" ? "Personal account" : `${accountType[0].toUpperCase()}${accountType.slice(1)} account`,
    [accountType]
  );

  async function choosePhoto() {
    if (!userId || uploadingPhoto) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Photos permission needed", "Allow photo access to choose a profile picture.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.82,
    });
    if (result.canceled || !result.assets[0]) return;

    setUploadingPhoto(true);
    try {
      const asset = result.assets[0];
      const publicUrl = await uploadProfileAvatar({
        userId,
        uri: asset.uri,
        fileName: asset.fileName,
        mimeType: asset.mimeType,
      });
      setAvatarUrl(publicUrl);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error: any) {
      Alert.alert("Photo upload failed", error?.message ?? "Please try a different photo.");
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleDone() {
    if (!userId || saving) return;
    setSaving(true);
    try {
      const saved = await updateProfile(userId, {
        fullName: name,
        username,
        pronouns,
        bio,
        website,
        email,
        phone,
        avatarUrl,
        isPrivate: privateAccount,
        showContactInfo,
        accountType,
        category,
      });
      await updateSession({
        fullName: saved.fullName,
        username: saved.username,
        imageUrl: saved.avatarUrl,
        firstName: saved.fullName.split(" ")[0],
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    } catch (error: any) {
      Alert.alert("Could not save profile", error?.message ?? "Please check your details and try again.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <View style={[styles.container, styles.center, { backgroundColor: t.bg }]}>
        <ActivityIndicator color={t.accent} />
        <Text style={[styles.loadingText, { color: t.subtext }]}>Loading your profile…</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: t.bg }]}>
      <StatusBar barStyle={t.statusBar} backgroundColor={t.bg} />
      <View style={[styles.header, { paddingTop: topPad, borderBottomColor: t.headerBorder, backgroundColor: t.bg }]}>
        <TouchableOpacity onPress={() => router.back()} disabled={saving}>
          <Text style={[styles.cancelText, { color: t.subtext }]}>Cancel</Text>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: t.text }]}>Edit profile</Text>
        <TouchableOpacity style={[styles.doneBtn, { backgroundColor: t.accent }, saving && styles.disabled]} onPress={handleDone} disabled={saving}>
          {saving ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.doneBtnText}>Done</Text>}
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: bottomPad }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={[styles.avatarSection, { borderBottomColor: t.border }]}>
            <TouchableOpacity style={styles.avatarButton} onPress={choosePhoto} activeOpacity={0.8}>
              <View style={[styles.avatarCircle, { borderColor: t.card, backgroundColor: t.accentDark }]}>
                {avatarUrl ? <Image source={{ uri: avatarUrl }} style={styles.avatarImage} /> : <Text style={styles.avatarText}>{initials(name)}</Text>}
                <View style={[styles.cameraOverlay, { backgroundColor: t.card, borderColor: t.bg }]}>
                  {uploadingPhoto ? <ActivityIndicator size="small" color={t.text} /> : <Feather name="camera" size={13} color={t.text} />}
                </View>
              </View>
            </TouchableOpacity>
            <TouchableOpacity onPress={choosePhoto} disabled={uploadingPhoto}>
              <Text style={[styles.editPhotoText, { color: t.accent }]}>{uploadingPhoto ? "Uploading…" : "Change profile photo"}</Text>
            </TouchableOpacity>
          </View>

          <Text style={[styles.sectionHeader, { color: t.subtext }]}>Professional identity</Text>
          <TouchableOpacity
            style={[styles.professionalCard, { backgroundColor: t.card, borderColor: t.border }]}
            onPress={() => router.push("/professional-account" as any)}
          >
            <View style={[styles.professionalIcon, { backgroundColor: t.accent + "22" }]}>
              <Ionicons name="briefcase-outline" size={20} color={t.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.professionalTitle, { color: t.text }]}>{accountLabel}</Text>
              <Text style={[styles.professionalSubtitle, { color: t.subtext }]}>{category || "Choose category and professional tools"}</Text>
            </View>
            <Feather name="chevron-right" size={18} color={t.subtext} />
          </TouchableOpacity>

          <Text style={[styles.sectionHeader, { color: t.subtext }]}>Public profile</Text>
          <View style={[styles.section, { backgroundColor: t.card }]}>
            <FieldRow label="Name" value={name} onChangeText={setName} placeholder="Your name" tint={t} />
            <FieldRow label="Username" value={username} onChangeText={(value) => setUsername(value.replace(/\s+/g, "").toLowerCase())} placeholder="Username" autoCapitalize="none" tint={t} />
            <FieldRow label="Pronouns" value={pronouns} onChangeText={setPronouns} placeholder="Add pronouns" tint={t} />
            <FieldRow label="Bio" value={bio} onChangeText={(value) => setBio(value.slice(0, 150))} placeholder="Write a bio…" multiline tint={t} />
            <FieldRow label="Website" value={website} onChangeText={setWebsite} placeholder="https://" autoCapitalize="none" tint={t} isLast />
          </View>
          <Text style={[styles.countHint, { color: t.subtext }]}>{bio.length}/150</Text>

          <Text style={[styles.sectionHeader, { color: t.subtext }]}>Contact information</Text>
          <View style={[styles.section, { backgroundColor: t.card }]}>
            <FieldRow label="Email" value={email} onChangeText={setEmail} placeholder="Email address" keyboardType="email-address" autoCapitalize="none" tint={t} />
            <FieldRow label="Phone" value={phone} onChangeText={setPhone} placeholder="Phone number" keyboardType="phone-pad" tint={t} isLast />
          </View>

          <Text style={[styles.sectionHeader, { color: t.subtext }]}>Visibility</Text>
          <View style={[styles.section, { backgroundColor: t.card }]}>
            <ToggleRow
              label="Private account"
              subtitle="Only approved followers can see your posts"
              value={privateAccount}
              onValueChange={setPrivateAccount}
              tint={t}
            />
            <ToggleRow
              label="Show contact buttons"
              subtitle="Display email and phone on your profile"
              value={showContactInfo}
              onValueChange={setShowContactInfo}
              tint={t}
              isLast
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function FieldRow({
  label,
  value,
  onChangeText,
  placeholder,
  isLast,
  multiline,
  keyboardType,
  autoCapitalize,
  tint,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  isLast?: boolean;
  multiline?: boolean;
  keyboardType?: "default" | "email-address" | "phone-pad";
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  tint: any;
}) {
  return (
    <View style={[styles.fieldRow, isLast && styles.fieldRowLast, { borderBottomColor: tint.border }]}>
      <Text style={[styles.fieldLabel, { color: tint.subtext }]}>{label}</Text>
      <TextInput
        style={[styles.fieldInput, multiline && styles.multilineInput, { color: tint.text }]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={tint.mutedText}
        multiline={multiline}
        keyboardType={keyboardType ?? "default"}
        autoCapitalize={autoCapitalize}
        textAlignVertical={multiline ? "top" : "center"}
        selectionColor={tint.accent}
      />
    </View>
  );
}

function ToggleRow({ label, subtitle, value, onValueChange, tint, isLast }: {
  label: string;
  subtitle: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  tint: any;
  isLast?: boolean;
}) {
  return (
    <View style={[styles.toggleRow, isLast && styles.fieldRowLast, { borderBottomColor: tint.border }]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.toggleLabel, { color: tint.text }]}>{label}</Text>
        <Text style={[styles.toggleSubtitle, { color: tint.subtext }]}>{subtitle}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={(next) => {
          Haptics.selectionAsync();
          onValueChange(next);
        }}
        trackColor={{ false: tint.borderLight, true: tint.accent }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { alignItems: "center", justifyContent: "center", gap: 12 },
  loadingText: { fontSize: 13 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  cancelText: { fontSize: 16 },
  headerTitle: { fontSize: 16, fontWeight: "700" },
  doneBtn: { minWidth: 62, minHeight: 34, paddingHorizontal: 16, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  doneBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  disabled: { opacity: 0.55 },
  avatarSection: { alignItems: "center", paddingVertical: 22, gap: 9, borderBottomWidth: StyleSheet.hairlineWidth },
  avatarButton: { borderRadius: 50 },
  avatarCircle: { width: 92, height: 92, borderRadius: 46, borderWidth: 3, alignItems: "center", justifyContent: "center" },
  avatarImage: { width: "100%", height: "100%", borderRadius: 46 },
  avatarText: { color: "#FFFFFF", fontSize: 31, fontWeight: "800" },
  cameraOverlay: { position: "absolute", right: -1, bottom: -1, width: 30, height: 30, borderRadius: 15, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  editPhotoText: { fontSize: 14, fontWeight: "700" },
  sectionHeader: { fontSize: 12, fontWeight: "700", letterSpacing: 0.45, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 7, textTransform: "uppercase" },
  professionalCard: { marginHorizontal: 16, borderWidth: StyleSheet.hairlineWidth, borderRadius: 15, padding: 14, flexDirection: "row", alignItems: "center", gap: 12 },
  professionalIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  professionalTitle: { fontSize: 14, fontWeight: "700" },
  professionalSubtitle: { fontSize: 12, marginTop: 3 },
  section: { marginHorizontal: 16, borderRadius: 15, overflow: "hidden" },
  countHint: { fontSize: 11, textAlign: "right", marginHorizontal: 20, marginTop: 6 },
  fieldRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, minHeight: 52, gap: 12 },
  fieldRowLast: { borderBottomWidth: 0 },
  fieldLabel: { fontSize: 14, width: 88, flexShrink: 0 },
  fieldInput: { flex: 1, fontSize: 14, textAlign: "right", paddingVertical: 2 },
  multilineInput: { minHeight: 58, textAlign: "left" },
  toggleRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth, gap: 12 },
  toggleLabel: { fontSize: 14, fontWeight: "600" },
  toggleSubtitle: { fontSize: 12, lineHeight: 16, marginTop: 3 },
});
