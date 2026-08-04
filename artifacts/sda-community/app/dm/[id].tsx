import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Image,
} from "react-native";
import { Feather, Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@clerk/clerk-expo";
import { useFocusEffect } from "@react-navigation/native";
import { fetchConversationMessages, markConversationRead, sendConversationMessage, type ChatMessage } from "@/lib/chat";
import { supabase } from "@/lib/supabase";
import { useTheme } from "@/hooks/useTheme";
import { usePresence } from "@/hooks/usePresence";
import { useAccountPreferences } from "@/hooks/useAccountPreferences";
import { PresenceDot } from "@/components/PresenceDot";
import { TypingIndicator } from "@/components/TypingIndicator";

const AI_CONVERSATION_IDS = ["erha-ai", "ai-assistant"];

interface ChatParticipant {
  id: string;
  name: string;
  avatarUrl?: string;
  lastSeenAt?: string;
}

function initials(name: string) {
  return name.split(" ").filter(Boolean).map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "M";
}

function relativeClock(input: string) {
  const date = new Date(input);
  return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

export default function DMScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { userId } = useAuth();
  const { t } = useTheme();
  const { isOnline } = usePresence();
  const { preferences } = useAccountPreferences();

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 8 : insets.bottom;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [participants, setParticipants] = useState<ChatParticipant[]>([]);
  const [remoteTypingUserId, setRemoteTypingUserId] = useState<string | null>(null);
  const typingChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const localTypingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const remoteTypingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const conversationId = id ?? "";
  const isAIChat = AI_CONVERSATION_IDS.includes(conversationId);

  const title = useMemo(() => {
    const others = participants.filter((participant) => participant.id !== userId);
    if (others.length === 1) return others[0].name;
    if (others.length > 1) return `${others.length} members`;
    return "Conversation";
  }, [participants, userId]);

  const otherParticipant = useMemo(
    () => participants.find((participant) => participant.id !== userId),
    [participants, userId]
  );
  const otherIsOnline = Boolean(otherParticipant && isOnline(otherParticipant.id));

  const load = useCallback(async () => {
    if (!conversationId) {
      setLoading(false);
      setError("Conversation not found.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [messageRows, participantRows] = await Promise.all([
        fetchConversationMessages(conversationId),
        supabase
          .from("conversation_participants")
          .select("user_id")
          .eq("conversation_id", conversationId),
      ]);

      const participantIds = (participantRows.data ?? []).map((row: any) => row.user_id).filter(Boolean);
      let participantProfiles: any[] = [];
      if (participantIds.length) {
        const profileRes = await supabase
          .from("profiles")
          .select("id, full_name, avatar_url, last_seen_at")
          .in("id", participantIds);
        participantProfiles = profileRes.data ?? [];
      }

      setMessages(messageRows);
      setParticipants(
        participantIds.map((participantId) => {
          const profile = participantProfiles.find((item) => item.id === participantId);
          return {
            id: participantId,
            name: profile?.full_name ?? "Member",
            avatarUrl: profile?.avatar_url ?? undefined,
            lastSeenAt: profile?.last_seen_at ?? undefined,
          };
        })
      );

      if (userId) {
        await markConversationRead(conversationId, userId);
      }
    } catch (loadError: any) {
      setError(loadError?.message ?? "Unable to load this conversation.");
    } finally {
      setLoading(false);
    }
  }, [conversationId, userId]);

  useFocusEffect(
    useCallback(() => {
      load();

      if (!conversationId) return;
      const channel = supabase
        .channel(`conversation-${conversationId}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "messages",
            filter: `conversation_id=eq.${conversationId}`,
          },
          () => {
            load();
          }
        )
        .subscribe();

      return () => {
        supabase.removeChannel(channel);
      };
    }, [conversationId, load])
  );

  useEffect(() => {
    if (!conversationId || !userId || !preferences.typingIndicators) {
      setRemoteTypingUserId(null);
      return;
    }

    const channel = supabase
      .channel(`typing-${conversationId}`)
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        const senderId = payload?.userId as string | undefined;
        if (!senderId || senderId === userId) return;
        if (remoteTypingTimer.current) clearTimeout(remoteTypingTimer.current);
        setRemoteTypingUserId(payload?.isTyping ? senderId : null);
        if (payload?.isTyping) {
          remoteTypingTimer.current = setTimeout(() => setRemoteTypingUserId(null), 3500);
        }
      })
      .subscribe();

    typingChannelRef.current = channel;
    return () => {
      if (localTypingTimer.current) clearTimeout(localTypingTimer.current);
      if (remoteTypingTimer.current) clearTimeout(remoteTypingTimer.current);
      channel.send({ type: "broadcast", event: "typing", payload: { userId, isTyping: false } }).catch(() => undefined);
      typingChannelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [conversationId, preferences.typingIndicators, userId]);

  function broadcastTyping(isTyping: boolean) {
    if (!userId || !preferences.typingIndicators) return;
    typingChannelRef.current?.send({
      type: "broadcast",
      event: "typing",
      payload: { userId, isTyping },
    }).catch(() => undefined);
  }

  function handleInputChange(value: string) {
    setInput(value);
    if (!preferences.typingIndicators) return;
    broadcastTyping(value.trim().length > 0);
    if (localTypingTimer.current) clearTimeout(localTypingTimer.current);
    if (value.trim()) {
      localTypingTimer.current = setTimeout(() => broadcastTyping(false), 1800);
    }
  }

  async function handleSend() {
    if (!userId) {
      Alert.alert("Sign in required", "Please sign in to send messages.");
      return;
    }

    const content = input.trim();
    if (!content || !conversationId) return;

    try {
      await sendConversationMessage({
        conversationId,
        senderId: userId,
        content,
      });
      setInput("");
      broadcastTyping(false);
      await load();
    } catch (sendError: any) {
      Alert.alert("Send failed", sendError?.message ?? "Please try again.");
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <StatusBar barStyle={t.statusBar} backgroundColor={t.bg} />

      <View style={[styles.header, { paddingTop: topPad, borderBottomColor: t.border }]}> 
        <TouchableOpacity onPress={() => router.back()} style={styles.headerBtn}>
          <Feather name="chevron-left" size={24} color={t.text} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.identityButton}
          activeOpacity={0.8}
          onPress={() => otherParticipant && router.push({ pathname: "/user-profile", params: { id: otherParticipant.id } })}
          disabled={!otherParticipant}
        >
          <View style={styles.headerAvatarWrap}>
            {otherParticipant?.avatarUrl ? (
              <Image source={{ uri: otherParticipant.avatarUrl }} style={styles.headerAvatar} />
            ) : (
              <View style={[styles.headerAvatar, styles.headerAvatarFallback, { backgroundColor: t.accentDark }]}>
                <Text style={styles.headerAvatarText}>{initials(title)}</Text>
              </View>
            )}
            <View style={styles.headerPresence}><PresenceDot online={otherIsOnline} size={10} /></View>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.headerTitle, { color: t.text }]} numberOfLines={1}>{title}</Text>
            <Text style={[styles.headerSub, { color: remoteTypingUserId ? t.accent : otherIsOnline ? "#34C759" : t.subtext }]}>
              {remoteTypingUserId ? "Typing…" : otherIsOnline ? "Active now" : "Active recently"}
            </Text>
          </View>
        </TouchableOpacity>
        {!isAIChat && (
          <>
            <TouchableOpacity
              style={styles.headerBtn}
              onPress={() => router.push({ pathname: "/call/[id]", params: { id: conversationId, type: "audio" } })}
            >
              <Ionicons name="call-outline" size={22} color={t.text} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.headerBtn}
              onPress={() => router.push({ pathname: "/call/[id]", params: { id: conversationId, type: "video" } })}
            >
              <Ionicons name="videocam-outline" size={22} color={t.text} />
            </TouchableOpacity>
          </>
        )}
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        {loading ? (
          <View style={styles.centerState}><Text style={{ color: t.subtext }}>Loading messages...</Text></View>
        ) : error ? (
          <View style={styles.centerState}><Text style={{ color: t.subtext, textAlign: "center" }}>{error}</Text></View>
        ) : (
          <FlatList
            data={messages}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12 }}
            ListEmptyComponent={
              <View style={styles.centerState}><Text style={{ color: t.subtext }}>No real messages yet.</Text></View>
            }
            renderItem={({ item }) => {
              const sent = item.senderId === userId;
              return (
                <View style={[styles.messageRow, { justifyContent: sent ? "flex-end" : "flex-start" }]}> 
                  <View
                    style={[
                      styles.bubble,
                      {
                        backgroundColor: sent ? t.bubbleSent : t.bubbleReceived,
                        borderBottomRightRadius: sent ? 6 : 16,
                        borderBottomLeftRadius: sent ? 16 : 6,
                      },
                    ]}
                  >
                    <Text style={{ color: sent ? t.bubbleTextSent : t.bubbleTextReceived, fontSize: 15 }}>{item.content}</Text>
                    <Text style={[styles.messageTime, { color: sent ? "rgba(255,255,255,0.78)" : t.mutedText }]}>{relativeClock(item.createdAt)}</Text>
                  </View>
                </View>
              );
            }}
          />
        )}

        {remoteTypingUserId ? (
          <View style={styles.typingRow}>
            <TypingIndicator name={participants.find((participant) => participant.id === remoteTypingUserId)?.name} color={t.subtext} />
          </View>
        ) : null}

        <View style={[styles.inputBar, { borderTopColor: t.border, paddingBottom: bottomPad + 8 }]}> 
          <TextInput
            style={[styles.input, { color: t.text, backgroundColor: t.card, borderColor: t.border }]}
            placeholder="Type a message"
            placeholderTextColor={t.mutedText}
            value={input}
            onChangeText={handleInputChange}
            onSubmitEditing={handleSend}
          />
          <TouchableOpacity style={[styles.sendBtn, { backgroundColor: input.trim() ? t.accent : t.borderLight }]} onPress={handleSend} disabled={!input.trim()}>
            <Ionicons name="send" size={18} color="#fff" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 8,
    paddingBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerBtn: { padding: 6 },
  identityButton: { flex: 1, flexDirection: "row", alignItems: "center", gap: 9 },
  headerAvatarWrap: { width: 38, height: 38, position: "relative" },
  headerAvatar: { width: 38, height: 38, borderRadius: 19 },
  headerAvatarFallback: { alignItems: "center", justifyContent: "center" },
  headerAvatarText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
  headerPresence: { position: "absolute", right: -5, bottom: -5 },
  headerTitle: { fontSize: 16, fontWeight: "700" },
  headerSub: { fontSize: 12, marginTop: 1 },
  centerState: { alignItems: "center", justifyContent: "center", paddingTop: 46, paddingHorizontal: 16 },
  messageRow: { flexDirection: "row", marginBottom: 6 },
  bubble: {
    maxWidth: "78%",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  messageTime: { fontSize: 10, marginTop: 4 },
  typingRow: { minHeight: 38, paddingHorizontal: 14, paddingVertical: 5 },
  inputBar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingTop: 8,
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 110,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 15,
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#3B5BDB",
  },
});
