/**
 * Profile settings via get-profile / update-profile (API answers 3.10), with the same fields as the
 * web Profile page: name and specialty are top-level; credentials and the letterhead clinic block
 * live in `preferences` (phone is stored as preferences.clinic_phone; get-profile has no phone yet).
 */
import type { AuthUser } from "./auth";
import { api } from "./api";

export type ToothSystem = "FDI" | "Universal";
export interface ProfileData {
  /** Saved avatar_url, or a local image picked on this device (upload not wired yet). */
  avatarUri?: string;
  fullName: string;
  email: string;
  phone: string;
  specialty: string;
  credentials: string;
  clinicName: string;
  clinicAddress: string;
  clinicCity: string;
  clinicProvince: string;
  clinicPostal: string;
  clinicFax: string;
  toothSystem: ToothSystem;
}

export interface PlanInfo {
  name: string;
  /** Stripe-style status from get-subscription, or "none" with no subscription. */
  status: "active" | "trialing" | "past_due" | "canceled" | "none" | string;
  features: string[];
  periodEnd: string | null;
  cancelAtPeriodEnd: boolean;
}

type Preferences = Record<string, unknown> & { tooth_system?: ToothSystem };
interface ProfileRow {
  full_name?: string | null;
  specialty?: string | null;
  avatar_url?: string | null;
  preferences?: Preferences | null;
}

const str = (v: unknown) => (typeof v === "string" ? v : "");

function toData(user: AuthUser, row: ProfileRow | null): ProfileData {
  const p = row?.preferences ?? {};
  return {
    avatarUri: row?.avatar_url ?? undefined,
    fullName: row?.full_name || user.name,
    email: user.email,
    phone: str(p.clinic_phone),
    specialty: row?.specialty ?? "",
    credentials: str(p.credentials),
    clinicName: str(p.clinic_name),
    clinicAddress: str(p.clinic_address),
    clinicCity: str(p.clinic_city),
    clinicProvince: str(p.clinic_province),
    clinicPostal: str(p.clinic_postal),
    clinicFax: str(p.clinic_fax),
    toothSystem: p.tooth_system === "Universal" ? "Universal" : "FDI",
  };
}

const getRow = () => api.get<ProfileRow>("get-profile");

export const profileService = {
  async get(user: AuthUser): Promise<ProfileData> {
    return toData(user, await getRow());
  },

  /**
   * `preferences` is replaced whole on the server, so read the current object fresh, change only
   * our keys and send all of it back; otherwise recording guides etc. would be wiped.
   */
  async save(user: AuthUser, data: ProfileData): Promise<ProfileData> {
    const current = (await getRow())?.preferences ?? {};
    const preferences: Preferences = {
      ...current,
      credentials: data.credentials,
      clinic_name: data.clinicName,
      clinic_address: data.clinicAddress,
      clinic_city: data.clinicCity,
      clinic_province: data.clinicProvince,
      clinic_postal: data.clinicPostal,
      clinic_phone: data.phone,
      clinic_fax: data.clinicFax,
      tooth_system: data.toothSystem,
    };
    const row = await api.post<ProfileRow>("update-profile", {
      full_name: data.fullName.trim(),
      specialty: data.specialty.trim() || undefined,
      preferences,
    });
    // Some deployments return only { success }; fall back to what we sent.
    const saved = toData(user, row?.preferences ? row : { full_name: data.fullName, specialty: data.specialty, preferences });
    return { ...saved, avatarUri: data.avatarUri ?? saved.avatarUri };
  },

  /** get-subscription (POST {}): plan name from tierDetails, status from the subscription. */
  async plan(): Promise<PlanInfo> {
    const r = await api.post<{
      subscription: { tier: string; status: string; current_period_end: string | null; cancel_at_period_end: boolean } | null;
      tierDetails: { name: string; features?: string[] } | null;
    }>("get-subscription", {});
    return {
      name: r?.tierDetails?.name ?? r?.subscription?.tier ?? "No plan",
      status: r?.subscription?.status ?? "none",
      features: r?.tierDetails?.features ?? [],
      periodEnd: r?.subscription?.current_period_end ?? null,
      cancelAtPeriodEnd: !!r?.subscription?.cancel_at_period_end,
    };
  },
};
