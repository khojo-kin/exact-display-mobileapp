import { supabase } from "@/lib/supabase";

const AVATARS_BUCKET = (process.env.EXPO_PUBLIC_SUPABASE_AVATARS_BUCKET ?? "post-media").trim() || "post-media";

export interface AppProfile {
  id: string;
  fullName: string;
  username?: string;
  bio?: string;
  avatarUrl?: string;
  email?: string;
  pronouns?: string;
  website?: string;
  phone?: string;
  accountType: ProfileAccountType;
  category?: string;
  showContactInfo: boolean;
  lastSeenAt?: string;
  isPrivate: boolean;
  isVerified: boolean;
}

export type ProfileAccountType = "personal" | "creator" | "business";

const PROFILE_COLUMNS = [
  "id",
  "full_name",
  "username",
  "bio",
  "avatar_url",
  "email",
  "pronouns",
  "website",
  "phone",
  "account_type",
  "category",
  "show_contact_info",
  "last_seen_at",
  "is_private",
  "is_verified",
].join(",");

function toAppProfile(row: any): AppProfile {
  return {
    id: row.id,
    fullName: row.full_name ?? "Member",
    username: row.username ?? undefined,
    bio: row.bio ?? undefined,
    avatarUrl: row.avatar_url ?? undefined,
    email: row.email ?? undefined,
    pronouns: row.pronouns ?? undefined,
    website: row.website ?? undefined,
    phone: row.phone ?? undefined,
    accountType: row.account_type === "creator" || row.account_type === "business" ? row.account_type : "personal",
    category: row.category ?? undefined,
    showContactInfo: Boolean(row.show_contact_info),
    lastSeenAt: row.last_seen_at ?? undefined,
    isPrivate: Boolean(row.is_private),
    isVerified: Boolean(row.is_verified),
  };
}

function normalize(text: string) {
  return text.trim().toLowerCase();
}

export async function fetchProfileById(userId: string): Promise<AppProfile | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("id", userId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  return toAppProfile(data);
}

export async function fetchProfileByNameOrId(input: string): Promise<AppProfile | null> {
  const normalized = normalize(input);

  const byId = await fetchProfileById(input);
  if (byId) return byId;

  const { data, error } = await supabase
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .or(`full_name.ilike.%${normalized}%,username.ilike.%${normalized}%`)
    .limit(20);

  if (error) throw error;

  const rows = (data ?? []) as any[];
  if (!rows.length) return null;

  const exact =
    rows.find((row) => normalize(row.full_name ?? "") === normalized) ||
    rows.find((row) => normalize(row.username ?? "") === normalized) ||
    rows[0];

  return toAppProfile(exact);
}

export interface ProfileUpsertInput {
  id: string;
  fullName?: string | null;
  username?: string | null;
  avatarUrl?: string | null;
}

export interface ProfileUpdateInput {
  fullName: string;
  username: string;
  bio?: string | null;
  avatarUrl?: string | null;
  email?: string | null;
  pronouns?: string | null;
  website?: string | null;
  phone?: string | null;
  accountType?: ProfileAccountType;
  category?: string | null;
  showContactInfo?: boolean;
  isPrivate?: boolean;
}

// Idempotent upsert keyed by Clerk user ID. Safe to call on every app launch.
// Only fills empty columns on conflict so an existing username/bio isn't overwritten.
export async function upsertProfile(input: ProfileUpsertInput): Promise<void> {
  if (!input.id) return;

  const payload = {
    id: input.id,
    full_name: input.fullName?.trim() || null,
    username: input.username?.trim() || null,
    avatar_url: input.avatarUrl || null,
  };

  const { error } = await supabase
    .from("profiles")
    .upsert(payload, { onConflict: "id", ignoreDuplicates: false });

  if (error) throw error;
}

export async function updateProfile(userId: string, input: ProfileUpdateInput): Promise<AppProfile> {
  const username = input.username.trim().replace(/^@/, "").toLowerCase();
  const fullName = input.fullName.trim();

  if (!fullName) throw new Error("Please enter your name.");
  if (!/^[a-z0-9._]{3,30}$/.test(username)) {
    throw new Error("Username must be 3–30 characters using letters, numbers, periods, or underscores.");
  }

  const payload = {
    full_name: fullName,
    username,
    bio: input.bio?.trim() || null,
    avatar_url: input.avatarUrl || null,
    email: input.email?.trim().toLowerCase() || null,
    pronouns: input.pronouns?.trim() || null,
    website: input.website?.trim() || null,
    phone: input.phone?.trim() || null,
    account_type: input.accountType ?? "personal",
    category: input.category?.trim() || null,
    show_contact_info: input.showContactInfo ?? false,
    is_private: input.isPrivate ?? false,
  };

  const { data, error } = await supabase
    .from("profiles")
    .update(payload)
    .eq("id", userId)
    .select(PROFILE_COLUMNS)
    .single();

  if (error) {
    if (error.code === "23505") throw new Error("That username is already taken.");
    throw error;
  }

  return toAppProfile(data);
}

export async function updateProfessionalProfile(
  userId: string,
  accountType: ProfileAccountType,
  category?: string | null
): Promise<void> {
  const { error } = await supabase
    .from("profiles")
    .update({ account_type: accountType, category: category?.trim() || null })
    .eq("id", userId);
  if (error) throw error;
}

export async function touchProfileActivity(userId: string): Promise<void> {
  const { error } = await supabase
    .from("profiles")
    .update({ last_seen_at: new Date().toISOString() })
    .eq("id", userId);
  if (error && __DEV__) console.warn("[profile-activity]", error.message);
}

export async function uploadProfileAvatar(input: {
  userId: string;
  uri: string;
  mimeType?: string | null;
  fileName?: string | null;
}): Promise<string> {
  const extension = input.fileName?.split(".").pop()?.toLowerCase()
    || (input.mimeType?.includes("png") ? "png" : input.mimeType?.includes("heic") ? "heic" : "jpg");
  const path = `${input.userId}/avatar-${Date.now()}.${extension}`;
  const response = await fetch(input.uri);
  const blob = await response.blob();
  const { error } = await supabase.storage.from(AVATARS_BUCKET).upload(path, blob, {
    cacheControl: "3600",
    contentType: input.mimeType ?? undefined,
    upsert: true,
  });
  if (error) throw error;
  return supabase.storage.from(AVATARS_BUCKET).getPublicUrl(path).data.publicUrl;
}

export async function fetchSuggestedProfiles(excludeIds: string[], limit = 12): Promise<AppProfile[]> {
  const query = supabase
    .from("profiles")
    .select("id,full_name,username,bio,avatar_url")
    .order("created_at", { ascending: false })
    .limit(limit + excludeIds.length);

  const { data, error } = await query;
  if (error) throw error;

  return (data ?? [])
    .filter((row: any) => !excludeIds.includes(row.id))
    .slice(0, limit)
    .map((row: any) => ({
      id: row.id,
      fullName: row.full_name ?? "Member",
      username: row.username ?? undefined,
      bio: row.bio ?? undefined,
      avatarUrl: row.avatar_url ?? undefined,
      accountType: "personal" as const,
      showContactInfo: false,
      isPrivate: false,
      isVerified: false,
    }));
}
