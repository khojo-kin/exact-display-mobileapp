import { useAuth } from "@clerk/clerk-expo";
import { Redirect, Tabs } from "expo-router";
import { Feather, Ionicons } from "@expo/vector-icons";
import React from "react";
import { Platform, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNotifications } from "@/hooks/useNotifications";
import { useTheme } from "@/hooks/useTheme";

export default function TabLayout() {
  const skipAuth = process.env.EXPO_PUBLIC_SKIP_AUTH === "true";
  const { isSignedIn, isLoaded } = useAuth();
  const insets = useSafeAreaInsets();

  if (!isLoaded && !skipAuth) return null;
  if (!skipAuth && !isSignedIn) return <Redirect href="/signin" />;
  const { messageUnreadCount, communityUnreadCount } = useNotifications();
  const { t } = useTheme();
  const TAB_BAR_HEIGHT = 58;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: t.accent,
          tabBarInactiveTintColor: t.mutedText,
          headerShown: false,
          tabBarShowLabel: true,
          tabBarLabelStyle: {
            fontSize: 10,
            fontWeight: "600",
            marginTop: 1,
          },
          tabBarItemStyle: {
            paddingTop: 5,
          },
          tabBarStyle: {
            backgroundColor: t.glassTabBar,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: t.glassBorder,
            height: TAB_BAR_HEIGHT + bottomPad,
            paddingBottom: bottomPad,
            paddingTop: 3,
            elevation: 0,
            ...(Platform.OS === "web"
              ? ({
                  backdropFilter: "blur(28px)",
                  WebkitBackdropFilter: "blur(28px)",
                } as any)
              : {}),
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "Home",
            tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? "home" : "home-outline"} size={22} color={color} />,
          }}
        />
        <Tabs.Screen
          name="community"
          options={{
            title: "Community",
            tabBarIcon: ({ color }) => (
              <Ionicons name="people-outline" size={24} color={color} />
            ),
            tabBarBadge: communityUnreadCount > 0 ? communityUnreadCount : undefined,
            tabBarBadgeStyle: {
              backgroundColor: "#FF3B5B",
              color: "#FFFFFF",
              fontSize: 10,
              fontWeight: "700",
              minWidth: 16,
              height: 16,
              lineHeight: 16,
              borderRadius: 8,
            },
          }}
        />
        <Tabs.Screen
          name="new-post"
          options={{
            title: "Create",
            tabBarIcon: ({ focused }) => (
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 14,
                  backgroundColor: "#6B7B5A",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: 1,
                  shadowColor: "#6B7B5A",
                  shadowOpacity: 0.32,
                  shadowRadius: 8,
                  shadowOffset: { width: 0, height: 4 },
                }}
              >
                <Feather name="plus" size={22} color="#FFFFFF" />
              </View>
            ),
          }}
        />
        <Tabs.Screen
          name="messages"
          options={{
            title: "Messages",
            tabBarIcon: ({ color }) => <Feather name="send" size={22} color={color} />,
            tabBarBadge: messageUnreadCount > 0 ? messageUnreadCount : undefined,
            tabBarBadgeStyle: {
              backgroundColor: "#FF3B5B",
              color: "#FFFFFF",
              fontSize: 10,
              fontWeight: "700",
              minWidth: 16,
              height: 16,
              lineHeight: 16,
              borderRadius: 8,
            },
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: "Profile",
            tabBarIcon: ({ color }) => (
              <Ionicons name="person-circle-outline" size={26} color={color} />
            ),
          }}
        />
      </Tabs>
    </View>
  );
}
