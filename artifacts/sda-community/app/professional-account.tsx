import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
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
import { fetchProfileById, updateProfessionalProfile, type AppProfile, type ProfileAccountType } from "@/lib/profiles";
import { supabase } from "@/lib/supabase";

const CATEGORIES = ["Church", "Community", "Education", "Creator", "Nonprofit", "Public figure"];

interface ProfessionalMetrics {
  posts: number;
  followers: number;
  likes: number;
  comments: number;
  interactions30d: number;
}

const EMPTY_METRICS: ProfessionalMetrics = { posts: 0, followers: 0, likes: 0, comments: 0, interactions30d: 0 };

export default function ProfessionalAccountScreen() {
  const insets = useSafeAreaInsets();
  const { userId } = useAuth();
  const { t } = useTheme();
  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState<AppProfile | null>(null);
  const [metrics, setMetrics] = useState(EMPTY_METRICS);
  const [selectedType, setSelectedType] = useState<Exclude<ProfileAccountType, "personal">>("creator");
  const [selectedCategory, setSelectedCategory] = useState("Creator");

  const load = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      const [profileRow, postsResult, followersResult] = await Promise.all([
        fetchProfileById(userId),
        supabase.from("posts").select("like_count,comment_count,created_at").eq("user_id", userId),
        supabase.from("follows").select("id", { count: "exact", head: true }).eq("following_id", userId),
      ]);
      const posts = (postsResult.data ?? []) as Array<{ like_count?: number; comment_count?: number; created_at: string }>;
      const likes = posts.reduce((sum, post) => sum + (post.like_count ?? 0), 0);
      const comments = posts.reduce((sum, post) => sum + (post.comment_count ?? 0), 0);
      const interactions30d = posts
        .filter((post) => post.created_at >= thirtyDaysAgo)
        .reduce((sum, post) => sum + (post.like_count ?? 0) + (post.comment_count ?? 0), 0);
      setProfile(profileRow);
      setSelectedType(profileRow?.accountType === "business" ? "business" : "creator");
      setSelectedCategory(profileRow?.category || "Creator");
      setMetrics({ posts: posts.length, followers: followersResult.count ?? 0, likes, comments, interactions30d });
    } catch (error: any) {
      Alert.alert("Professional tools unavailable", error?.message ?? "Please try again.");
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const isProfessional = profile?.accountType === "creator" || profile?.accountType === "business";
  const interactions = metrics.likes + metrics.comments;
  const engagement = useMemo(
    () => metrics.followers > 0 ? Math.min(999, Math.round((interactions / metrics.followers) * 100)) : 0,
    [interactions, metrics.followers]
  );

  async function enableProfessional() {
    if (!userId || saving) return;
    setSaving(true);
    try {
      await updateProfessionalProfile(userId, selectedType, selectedCategory);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await load();
    } catch (error: any) {
      Alert.alert("Could not switch account", error?.message ?? "Please try again.");
    } finally {
      setSaving(false);
    }
  }

  function confirmPersonalAccount() {
    if (!userId || saving) return;
    Alert.alert(
      "Switch to personal account?",
      "Your content stays the same, but professional tools and public category will be hidden.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Switch",
          onPress: async () => {
            setSaving(true);
            try {
              await updateProfessionalProfile(userId, "personal", null);
              await load();
            } catch (error: any) {
              Alert.alert("Could not switch account", error?.message ?? "Please try again.");
            } finally {
              setSaving(false);
            }
          },
        },
      ]
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: t.bg }]}>
      <StatusBar barStyle={t.statusBar} backgroundColor={t.bg} />
      <View style={[styles.header, { paddingTop: topPad, borderBottomColor: t.border }]}>
        <TouchableOpacity style={styles.headerButton} onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={24} color={t.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: t.text }]}>{isProfessional ? "Professional dashboard" : "Professional account"}</Text>
        <TouchableOpacity style={styles.headerButton} onPress={() => router.push("/settings")}>
          <Ionicons name="settings-outline" size={21} color={t.text} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={t.accent} /><Text style={{ color: t.subtext }}>Loading professional tools…</Text></View>
      ) : isProfessional ? (
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 40 }]} showsVerticalScrollIndicator={false}>
          <View style={[styles.hero, { backgroundColor: t.card, borderColor: t.border }]}>
            <View style={[styles.heroIcon, { backgroundColor: t.accent + "22" }]}>
              <Ionicons name={profile?.accountType === "business" ? "storefront-outline" : "sparkles-outline"} size={25} color={t.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.heroEyebrow, { color: t.accent }]}>{profile?.accountType?.toUpperCase()} ACCOUNT</Text>
              <Text style={[styles.heroTitle, { color: t.text }]}>{profile?.fullName}</Text>
              <Text style={[styles.heroSubtitle, { color: t.subtext }]}>{profile?.category || "Professional"} · Dashboard is live</Text>
            </View>
            <View style={styles.liveBadge}><View style={styles.liveDot} /><Text style={styles.liveText}>LIVE</Text></View>
          </View>

          <Text style={[styles.sectionTitle, { color: t.text }]}>Performance overview</Text>
          <View style={styles.metricsGrid}>
            <MetricCard icon="people-outline" label="Followers" value={metrics.followers.toLocaleString()} tint={t} />
            <MetricCard icon="heart-outline" label="Interactions" value={interactions.toLocaleString()} tint={t} />
            <MetricCard icon="grid-outline" label="Posts" value={metrics.posts.toLocaleString()} tint={t} />
            <MetricCard icon="trending-up-outline" label="Engagement" value={`${engagement}%`} tint={t} />
          </View>

          <View style={[styles.insightCard, { backgroundColor: t.card, borderColor: t.border }]}>
            <View style={styles.insightTop}>
              <View>
                <Text style={[styles.insightLabel, { color: t.subtext }]}>Last 30 days</Text>
                <Text style={[styles.insightValue, { color: t.text }]}>{metrics.interactions30d.toLocaleString()} interactions</Text>
              </View>
              <View style={[styles.trendChip, { backgroundColor: t.accent + "20" }]}>
                <Ionicons name="pulse-outline" size={15} color={t.accent} />
                <Text style={[styles.trendText, { color: t.accent }]}>Real data</Text>
              </View>
            </View>
            <View style={[styles.progressTrack, { backgroundColor: t.border }]}>
              <View style={[styles.progressFill, { backgroundColor: t.accent, width: `${Math.max(8, Math.min(100, metrics.interactions30d))}%` }]} />
            </View>
            <Text style={[styles.insightHint, { color: t.subtext }]}>Calculated from likes and comments on content published during this period.</Text>
          </View>

          <Text style={[styles.sectionTitle, { color: t.text }]}>Professional tools</Text>
          <View style={[styles.toolsCard, { backgroundColor: t.card }]}>
            <ToolRow icon="analytics-outline" label="Detailed insights" subtitle="Content and audience performance" tint={t} onPress={() => router.push("/analytics")} />
            <ToolRow icon="create-outline" label="Edit professional profile" subtitle="Category, bio and contact buttons" tint={t} onPress={() => router.push("/edit-profile")} />
            <ToolRow icon="megaphone-outline" label="Create content" subtitle="Publish a post for your audience" tint={t} onPress={() => router.push("/(tabs)/new-post" as any)} />
            <ToolRow icon="card-outline" label="Subscription" subtitle="Manage Premium tools and billing" tint={t} onPress={() => router.push("/subscription")} isLast />
          </View>

          <TouchableOpacity style={[styles.personalButton, { borderColor: t.border }]} onPress={confirmPersonalAccount} disabled={saving}>
            <Text style={[styles.personalButtonText, { color: t.subtext }]}>Switch to personal account</Text>
          </TouchableOpacity>
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 40 }]} showsVerticalScrollIndicator={false}>
          <View style={styles.introIconWrap}>
            <View style={[styles.introIcon, { backgroundColor: t.accent + "22" }]}>
              <Ionicons name="briefcase-outline" size={38} color={t.accent} />
            </View>
          </View>
          <Text style={[styles.introTitle, { color: t.text }]}>Grow your community</Text>
          <Text style={[styles.introSubtitle, { color: t.subtext }]}>Unlock real insights, professional contact buttons and tools without changing your existing posts or followers.</Text>

          <Text style={[styles.selectorLabel, { color: t.text }]}>Choose an account type</Text>
          <View style={styles.typeRow}>
            {(["creator", "business"] as const).map((type) => {
              const selected = selectedType === type;
              return (
                <TouchableOpacity key={type} style={[styles.typeCard, { backgroundColor: t.card, borderColor: selected ? t.accent : t.border }]} onPress={() => setSelectedType(type)}>
                  <Ionicons name={type === "creator" ? "sparkles-outline" : "storefront-outline"} size={24} color={selected ? t.accent : t.subtext} />
                  <Text style={[styles.typeTitle, { color: t.text }]}>{type === "creator" ? "Creator" : "Business"}</Text>
                  <Text style={[styles.typeSubtitle, { color: t.subtext }]}>{type === "creator" ? "For public figures and content creators" : "For churches, organisations and services"}</Text>
                  {selected ? <Ionicons name="checkmark-circle" size={20} color={t.accent} style={styles.typeCheck} /> : null}
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={[styles.selectorLabel, { color: t.text }]}>Profile category</Text>
          <View style={styles.categoryWrap}>
            {CATEGORIES.map((category) => {
              const selected = selectedCategory === category;
              return (
                <TouchableOpacity key={category} style={[styles.categoryChip, { backgroundColor: selected ? t.accent : t.card, borderColor: selected ? t.accent : t.border }]} onPress={() => setSelectedCategory(category)}>
                  <Text style={[styles.categoryText, { color: selected ? "#FFFFFF" : t.text }]}>{category}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={[styles.benefitsCard, { backgroundColor: t.card }]}>
            <Benefit icon="analytics-outline" label="Real performance insights" tint={t} />
            <Benefit icon="call-outline" label="Contact buttons on your profile" tint={t} />
            <Benefit icon="shield-checkmark-outline" label="Professional identity and category" tint={t} />
          </View>

          <TouchableOpacity style={[styles.enableButton, { backgroundColor: t.accent }, saving && { opacity: 0.6 }]} onPress={enableProfessional} disabled={saving}>
            {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.enableText}>Switch to professional account</Text>}
          </TouchableOpacity>
          <Text style={[styles.freeNote, { color: t.subtext }]}>Free to enable. You can switch back at any time.</Text>
        </ScrollView>
      )}
    </View>
  );
}

function MetricCard({ icon, label, value, tint }: { icon: string; label: string; value: string; tint: any }) {
  return (
    <View style={[styles.metricCard, { backgroundColor: tint.card, borderColor: tint.border }]}>
      <Ionicons name={icon as any} size={18} color={tint.accent} />
      <Text style={[styles.metricValue, { color: tint.text }]}>{value}</Text>
      <Text style={[styles.metricLabel, { color: tint.subtext }]}>{label}</Text>
    </View>
  );
}

function ToolRow({ icon, label, subtitle, tint, onPress, isLast }: { icon: string; label: string; subtitle: string; tint: any; onPress: () => void; isLast?: boolean }) {
  return (
    <TouchableOpacity style={[styles.toolRow, { borderBottomColor: tint.border }, isLast && { borderBottomWidth: 0 }]} onPress={onPress}>
      <View style={[styles.toolIcon, { backgroundColor: tint.accent + "1F" }]}><Ionicons name={icon as any} size={19} color={tint.accent} /></View>
      <View style={{ flex: 1 }}><Text style={[styles.toolLabel, { color: tint.text }]}>{label}</Text><Text style={[styles.toolSubtitle, { color: tint.subtext }]}>{subtitle}</Text></View>
      <Feather name="chevron-right" size={18} color={tint.mutedText} />
    </TouchableOpacity>
  );
}

function Benefit({ icon, label, tint }: { icon: string; label: string; tint: any }) {
  return <View style={styles.benefitRow}><View style={[styles.benefitIcon, { backgroundColor: tint.accent + "1F" }]}><Ionicons name={icon as any} size={18} color={tint.accent} /></View><Text style={[styles.benefitLabel, { color: tint.text }]}>{label}</Text><Ionicons name="checkmark-circle" size={18} color={tint.accent} /></View>;
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 10, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  headerButton: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 17, fontWeight: "800" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  content: { padding: 16, gap: 14 },
  hero: { padding: 15, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, flexDirection: "row", alignItems: "center", gap: 12 },
  heroIcon: { width: 48, height: 48, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  heroEyebrow: { fontSize: 10, fontWeight: "800", letterSpacing: 0.8 },
  heroTitle: { fontSize: 17, fontWeight: "800", marginTop: 2 },
  heroSubtitle: { fontSize: 12, marginTop: 3 },
  liveBadge: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(52,199,89,0.13)", paddingHorizontal: 7, paddingVertical: 4, borderRadius: 10 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#34C759" },
  liveText: { color: "#34C759", fontSize: 9, fontWeight: "900" },
  sectionTitle: { fontSize: 15, fontWeight: "800", marginTop: 2 },
  metricsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  metricCard: { width: "48.5%", minHeight: 104, padding: 13, borderRadius: 15, borderWidth: StyleSheet.hairlineWidth },
  metricValue: { fontSize: 23, fontWeight: "900", marginTop: 8 },
  metricLabel: { fontSize: 12, marginTop: 2 },
  insightCard: { padding: 15, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, gap: 11 },
  insightTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  insightLabel: { fontSize: 11, fontWeight: "600" },
  insightValue: { fontSize: 18, fontWeight: "900", marginTop: 3 },
  trendChip: { flexDirection: "row", gap: 4, alignItems: "center", paddingHorizontal: 8, paddingVertical: 5, borderRadius: 12 },
  trendText: { fontSize: 10, fontWeight: "800" },
  progressTrack: { height: 8, borderRadius: 4, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 4 },
  insightHint: { fontSize: 11, lineHeight: 16 },
  toolsCard: { borderRadius: 16, overflow: "hidden" },
  toolRow: { minHeight: 69, paddingHorizontal: 14, paddingVertical: 11, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  toolIcon: { width: 38, height: 38, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  toolLabel: { fontSize: 14, fontWeight: "700" },
  toolSubtitle: { fontSize: 11, marginTop: 3 },
  personalButton: { alignSelf: "center", paddingHorizontal: 18, paddingVertical: 11, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, marginTop: 5 },
  personalButtonText: { fontSize: 13, fontWeight: "700" },
  introIconWrap: { alignItems: "center", marginTop: 12 },
  introIcon: { width: 84, height: 84, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  introTitle: { fontSize: 25, fontWeight: "900", textAlign: "center" },
  introSubtitle: { fontSize: 14, lineHeight: 20, textAlign: "center", paddingHorizontal: 8 },
  selectorLabel: { fontSize: 15, fontWeight: "800", marginTop: 8 },
  typeRow: { flexDirection: "row", gap: 10 },
  typeCard: { flex: 1, minHeight: 145, borderRadius: 16, borderWidth: 1.5, padding: 13, position: "relative" },
  typeTitle: { fontSize: 15, fontWeight: "800", marginTop: 10 },
  typeSubtitle: { fontSize: 11, lineHeight: 16, marginTop: 5 },
  typeCheck: { position: "absolute", right: 10, top: 10 },
  categoryWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  categoryChip: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 13, paddingVertical: 8 },
  categoryText: { fontSize: 12, fontWeight: "700" },
  benefitsCard: { borderRadius: 16, padding: 14, gap: 14, marginTop: 4 },
  benefitRow: { flexDirection: "row", alignItems: "center", gap: 11 },
  benefitIcon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  benefitLabel: { flex: 1, fontSize: 13, fontWeight: "600" },
  enableButton: { minHeight: 50, borderRadius: 15, alignItems: "center", justifyContent: "center", marginTop: 4 },
  enableText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  freeNote: { fontSize: 11, textAlign: "center" },
});
