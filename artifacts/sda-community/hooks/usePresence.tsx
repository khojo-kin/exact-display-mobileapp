import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { AppState } from "react-native";
import { useAuth } from "@clerk/clerk-expo";
import { supabase } from "@/lib/supabase";
import { touchProfileActivity } from "@/lib/profiles";
import { useAccountPreferences } from "@/hooks/useAccountPreferences";

interface PresenceContextValue {
  onlineUserIds: Set<string>;
  isOnline: (userId?: string | null) => boolean;
}

const PresenceContext = createContext<PresenceContextValue>({
  onlineUserIds: new Set(),
  isOnline: () => false,
});

export function PresenceProvider({ children }: { children: React.ReactNode }) {
  const { userId } = useAuth();
  const { preferences } = useAccountPreferences();
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!userId || !preferences.activityStatus) {
      setOnlineUserIds(new Set());
      return;
    }

    const channel = supabase.channel("sda-app-presence-v1", {
      config: { presence: { key: userId } },
    });

    const syncPresence = () => {
      const state = channel.presenceState() as Record<string, Array<{ userId?: string }>>;
      const ids = new Set<string>();
      Object.entries(state).forEach(([key, entries]) => {
        const id = entries?.[0]?.userId || key;
        if (id) ids.add(id);
      });
      setOnlineUserIds(ids);
    };

    channel
      .on("presence", { event: "sync" }, syncPresence)
      .on("presence", { event: "join" }, syncPresence)
      .on("presence", { event: "leave" }, syncPresence)
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({ userId, onlineAt: new Date().toISOString() });
          touchProfileActivity(userId).catch(() => undefined);
        }
      });

    const appStateSubscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        channel.track({ userId, onlineAt: new Date().toISOString() }).catch(() => undefined);
        touchProfileActivity(userId).catch(() => undefined);
      } else {
        channel.untrack().catch(() => undefined);
      }
    });

    const heartbeat = setInterval(() => {
      touchProfileActivity(userId).catch(() => undefined);
    }, 60_000);

    return () => {
      clearInterval(heartbeat);
      appStateSubscription.remove();
      channel.untrack().catch(() => undefined);
      supabase.removeChannel(channel);
    };
  }, [preferences.activityStatus, userId]);

  const value = useMemo(
    () => ({
      onlineUserIds,
      isOnline: (id?: string | null) => Boolean(preferences.activityStatus && id && onlineUserIds.has(id)),
    }),
    [onlineUserIds, preferences.activityStatus]
  );

  return <PresenceContext.Provider value={value}>{children}</PresenceContext.Provider>;
}

export function usePresence() {
  return useContext(PresenceContext);
}
