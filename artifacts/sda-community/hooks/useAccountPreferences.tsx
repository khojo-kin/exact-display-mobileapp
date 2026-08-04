import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

const STORAGE_KEY = "@sda_account_preferences_v1";

export interface AccountPreferences {
  pushNotifications: boolean;
  messagePreviews: boolean;
  activityStatus: boolean;
  typingIndicators: boolean;
  emailUpdates: boolean;
  autoplayVideos: boolean;
}

const DEFAULTS: AccountPreferences = {
  pushNotifications: true,
  messagePreviews: true,
  activityStatus: true,
  typingIndicators: true,
  emailUpdates: false,
  autoplayVideos: true,
};

interface AccountPreferencesContextValue {
  preferences: AccountPreferences;
  isLoaded: boolean;
  setPreference: <K extends keyof AccountPreferences>(key: K, value: AccountPreferences[K]) => void;
}

const AccountPreferencesContext = createContext<AccountPreferencesContextValue | null>(null);

export function AccountPreferencesProvider({ children }: { children: React.ReactNode }) {
  const [preferences, setPreferences] = useState(DEFAULTS);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (!active || !stored) return;
        setPreferences({ ...DEFAULTS, ...(JSON.parse(stored) as Partial<AccountPreferences>) });
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setIsLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const setPreference = useCallback(<K extends keyof AccountPreferences>(key: K, value: AccountPreferences[K]) => {
    setPreferences((current) => {
      const next = { ...current, [key]: value };
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => undefined);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ preferences, isLoaded, setPreference }),
    [isLoaded, preferences, setPreference]
  );

  return (
    <AccountPreferencesContext.Provider value={value}>
      {children}
    </AccountPreferencesContext.Provider>
  );
}

export function useAccountPreferences() {
  const value = useContext(AccountPreferencesContext);
  if (!value) throw new Error("useAccountPreferences must be used within AccountPreferencesProvider");
  return value;
}
