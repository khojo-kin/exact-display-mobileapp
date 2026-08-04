import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Feather, Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@clerk/clerk-expo";
import { useFocusEffect } from "@react-navigation/native";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/hooks/useTheme";
import { useAccountPreferences, type AccountPreferences } from "@/hooks/useAccountPreferences";
import { fetchProfileById, type AppProfile } from "@/lib/profiles";

function initials(name: string) {
  return name.split(" ").filter(Boolean).map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "M";
}

export default function AccountSettingsScreen() {
  const insets = useSafeAreaInsets();
  const { userId } = useAuth();
  const { t } = useTheme();
  const { preferences, setPreference } = useAccountPreferences();
  const [profile, setProfile] = useState<AppProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const topPad = Platform.OS === "web" ? 67 : insets.top;

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!userId) {
        setLoading(false);
        return () => undefined;
      }
      setLoading(true);
      fetchProfileById(userId)
        .then((row) => {
          if (active) setProfile(row);
        })
        .catch(() => undefined)
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, [userId])
  );

  const accountLabel = profile?.accountType === "creator"
    ? "Creator"
    : profile?.accountType === "business"
      ? "Business"
      : "Personal";

  return (
    <View style={[styles.container, { backgroundColor: t.bg }]}>
      <StatusBar barStyle={t.statusBar} backgroundColor={t.bg} />
      <View style={[styles.header, { paddingTop: topPad, borderBottomColor: t.border }]}>
        <TouchableOpacity style={styles.headerButton} onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={24} color={t.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: t.text }]}>Account</Text>
        <View style={styles.headerButton} />
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false}>
        {loading ? (
          <ActivityIndicator color={t.accent} style={{ marginTop: 28 }} />
        ) : (
          <TouchableOpacity
            style={[styles.profileCard, { backgroundColor: t.card, borderColor: t.border }]}
            onPress={() => router.push("/edit-profile")}
          >
            {profile?.avatarUrl ? (
              <Image source={{ uri: profile.avatarUrl }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: t.accentDark }]}>
                <Text style={styles.avatarText}>{initials(profile?.fullName ?? "Member")}</Text>
              </View>
            )}
            <View style={{ flex: 1 }}>
              <View style={styles.nameRow}>
                <Text style={[styles.profileName, { color: t.text }]} numberOfLines={1}>{profile?.fullName ?? "Member"}</Text>
                {profile?.isVerified ? <Ionicons name="checkmark-circle" size={15} color="#4B7BEC" /> : null}
              </View>
              <Text style={[styles.profileHandle, { color: t.subtext }]}>
                {profile?.username ? `@${profile.username}` : "Add username"} · {accountLabel}
              </Text>
            </View>
            <Text style={[styles.editLabel, { color: t.accent }]}>Edit</Text>
          </TouchableOpacity>
        )}

        <SectionLabel text="Account information" color={t.subtext} />
        <View style={[styles.section, { backgroundColor: t.card }]}>
          <NavRow icon="person-outline" label="Profile information" subtitle="Name, username, bio and contact details" onPress={() => router.push("/edit-profile")} tint={t} />
          <NavRow icon="briefcase-outline" label="Professional account" subtitle={`${accountLabel} account${profile?.category ? ` · ${profile.category}` : ""}`} onPress={() => router.push("/professional-account" as any)} tint={t} />
          <NavRow icon="lock-closed-outline" label="Privacy and safety" subtitle="Visibility, blocks and permissions" onPress={() => router.push("/privacy-settings")} tint={t} isLast />
        </View>

        <SectionLabel text="Messages and presence" color={t.subtext} />
        <View style={[styles.section, { backgroundColor: t.card }]}>
          <PreferenceRow preferenceKey="activityStatus" label="Show activity status" subtitle="Let people see when you are active" value={preferences.activityStatus} onChange={setPreference} tint={t} />
          <PreferenceRow preferenceKey="typingIndicators" label="Typing indicators" subtitle="Send and receive live typing animation" value={preferences.typingIndicators} onChange={setPreference} tint={t} />
          <PreferenceRow preferenceKey="messagePreviews" label="Message previews" subtitle="Show the latest message in your inbox" value={preferences.messagePreviews} onChange={setPreference} tint={t} isLast />
        </View>

        <SectionLabel text="Communication" color={t.subtext} />
        <View style={[styles.section, { backgroundColor: t.card }]}>
          <PreferenceRow preferenceKey="pushNotifications" label="Push notifications" subtitle="Receive activity and message alerts" value={preferences.pushNotifications} onChange={setPreference} tint={t} />
          <PreferenceRow preferenceKey="emailUpdates" label="Email updates" subtitle="Product and community news" value={preferences.emailUpdates} onChange={setPreference} tint={t} />
          <PreferenceRow preferenceKey="autoplayVideos" label="Autoplay videos" subtitle="Play videos automatically in the feed" value={preferences.autoplayVideos} onChange={setPreference} tint={t} isLast />
        </View>

        <Text style={[styles.footerText, { color: t.mutedText }]}>Your profile details sync with your SDA Community account. Device preferences are saved automatically.</Text>
      </ScrollView>
    </View>
  );
}

function SectionLabel({ text, color }: { text: string; color: string }) {
  return <Text style={[styles.sectionLabel, { color }]}>{text}</Text>;
}

function NavRow({ icon, label, subtitle, onPress, tint, isLast }: {
  icon: string;
  label: string;
  subtitle: string;
  onPress: () => void;
  tint: any;
  isLast?: boolean;
}) {
  return (
    <TouchableOpacity style={[styles.row, { borderBottomColor: tint.border }, isLast && styles.lastRow]} onPress={onPress}>
      <View style={[styles.rowIcon, { backgroundColor: tint.accent + "1F" }]}>
        <Ionicons name={icon as any} size={18} color={tint.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowLabel, { color: tint.text }]}>{label}</Text>
        <Text style={[styles.rowSubtitle, { color: tint.subtext }]}>{subtitle}</Text>
      </View>
      <Feather name="chevron-right" size={18} color={tint.mutedText} />
    </TouchableOpacity>
  );
}

function PreferenceRow<K extends keyof AccountPreferences>({ preferenceKey, label, subtitle, value, onChange, tint, isLast }: {
  preferenceKey: K;
  label: string;
  subtitle: string;
  value: boolean;
  onChange: (key: K, value: AccountPreferences[K]) => void;
  tint: any;
  isLast?: boolean;
}) {
  return (
    <View style={[styles.row, { borderBottomColor: tint.border }, isLast && styles.lastRow]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowLabel, { color: tint.text }]}>{label}</Text>
        <Text style={[styles.rowSubtitle, { color: tint.subtext }]}>{subtitle}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={(next) => {
          Haptics.selectionAsync();
          onChange(preferenceKey, next as AccountPreferences[K]);
        }}
        trackColor={{ false: tint.borderLight, true: tint.accent }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 10, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  headerButton: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 18, fontWeight: "800" },
  profileCard: { margin: 16, padding: 14, borderRadius: 17, borderWidth: StyleSheet.hairlineWidth, flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: { width: 54, height: 54, borderRadius: 27 },
  avatarFallback: { alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#FFFFFF", fontWeight: "800", fontSize: 18 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  profileName: { fontSize: 16, fontWeight: "800", flexShrink: 1 },
  profileHandle: { fontSize: 12, marginTop: 4 },
  editLabel: { fontSize: 13, fontWeight: "700" },
  sectionLabel: { marginHorizontal: 20, marginTop: 14, marginBottom: 7, fontSize: 12, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.45 },
  section: { marginHorizontal: 16, borderRadius: 16, overflow: "hidden" },
  row: { minHeight: 66, paddingHorizontal: 14, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: "row", alignItems: "center", gap: 12 },
  lastRow: { borderBottomWidth: 0 },
  rowIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  rowLabel: { fontSize: 14, fontWeight: "700" },
  rowSubtitle: { fontSize: 12, lineHeight: 16, marginTop: 3 },
  footerText: { fontSize: 11, lineHeight: 16, textAlign: "center", marginHorizontal: 32, marginTop: 20 },
});
