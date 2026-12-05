import { supabase } from "@/features/access/supabase";

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL?.trim() || "http://127.0.0.1:8000";

type ApiOptions = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
};

export async function apiRequest<T>(
  endpoint: string,
  options: ApiOptions = {},
): Promise<T> {
  if (!supabase) {
    throw new Error("Supabase is not configured.");
  }

  const { data, error } = await supabase.auth.getSession();

  if (error) {
    throw new Error("Could not retrieve your login session.");
  }

  const token = data.session?.access_token;

  if (!token) {
    throw new Error("Please sign in again to continue.");
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: options.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    ...(options.body !== undefined
      ? { body: JSON.stringify(options.body) }
      : {}),
  });

  const result = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(result?.detail ?? `Request failed (${response.status}).`);
  }

  return result as T;
}

export async function apiUpload<T>(
  endpoint: string,
  formData: FormData,
): Promise<T> {
  if (!supabase) {
    throw new Error("Supabase is not configured.");
  }
  const { data, error } = await supabase.auth.getSession();
  if (error) {
    throw new Error("Could not retrieve your login session.");
  }
  const token = data.session?.access_token;
  if (!token) {
    throw new Error("Please sign in again to continue.");
  }
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(result?.detail ?? `Upload failed (${response.status}).`);
  }
  return result as T;
}

// Backend response types

type BackendUser = {
  id: string;
  full_name: string;
  email: string;
  phone_number: string | null;
  role: "renter" | "provider";
  account_status: string;
  created_at: string;
  updated_at: string;
};

type BackendLandlord = {
  id: string;
  full_name: string;
  email: string;
  phone_number: string | null;
  account_status: string;
  created_at: string;
  updated_at: string;
};

type BackendProperty = {
  id: string;
  provider_id: string;
  provider_name: string;
  provider_email: string;
  property_name: string;
  address: string;
  area: string;
  description: string | null;
  verification_status: string;
  created_at: string;
  updated_at: string;
};

type BackendActivityLog = {
  id: string;
  admin_id: string;
  admin_name: string;
  action: string;
  target_type: "user" | "property";
  target_id: string;
  details: Record<string, string | null>;
  created_at: string;
};

type AdminApiResponse<T> = {
  success: boolean;
  total: number;
  [key: string]: unknown;
};

export type AdminDashboardResponse = {
  success: boolean;
  message: string;
  admin: {
    id: string;
    name: string;
  };
  users: {
    total_users: number;
    total_renters: number;
    total_landlords: number;
    total_admins: number;
    pending_users: number;
    active_users: number;
    suspended_users: number;
  };
  properties: {
    total_properties: number;
    pending_properties: number;
    verified_properties: number;
    rejected_properties: number;
  };
};

export type AdminBackendData = {
  dashboard: AdminDashboardResponse;
  records: {
    user: {
      id: string;
      name: string;
      info: string;
      status: string;
      role: string;
      relatedRecord: { type: "user"; id: string };
    }[];
    listing: {
      id: string;
      name: string;
      info: string;
      status: string;
      relatedRecord: { type: "listing"; id: string };
    }[];
    report: [];
  };
  approval: Record<string, string>;
  events: {
    title: string;
    target: string;
    targetId: string;
    reason: string;
    at: string;
    actor: string;
  }[];
  notifications: string[];
  announcements: [];
};

function formatStatus(status: string): string {
  const labels: Record<string, string> = {
    active: "Active",
    pending: "Pending",
    rejected: "Rejected",
    suspended: "Suspended",
    verified: "Verified",
  };

  return labels[status.toLowerCase()] ?? status;
}

function formatAction(action: string): string {
  return action
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function getActivityTarget(details: Record<string, string | null>): string {
  return (
    details.property_name ??
    details.provider_name ??
    details.renter_name ??
    details.address ??
    "Unknown record"
  );
}

// Load actual Admin data from FastAPI

export async function loadAdminData(): Promise<AdminBackendData> {
  const [
    dashboard,
    usersResponse,
    landlordsResponse,
    propertiesResponse,
    logsResponse,
  ] = await Promise.all([
    apiRequest<AdminDashboardResponse>("/api/admin/dashboard"),
    apiRequest<AdminApiResponse<BackendUser[]> & { users: BackendUser[] }>(
      "/api/admin/users?limit=100",
    ),
    apiRequest<
      AdminApiResponse<BackendLandlord[]> & {
        landlords: BackendLandlord[];
      }
    >("/api/admin/landlords"),
    apiRequest<
      AdminApiResponse<BackendProperty[]> & {
        properties: BackendProperty[];
      }
    >("/api/admin/properties"),
    apiRequest<
      AdminApiResponse<BackendActivityLog[]> & {
        activity_logs: BackendActivityLog[];
      }
    >("/api/admin/activity-logs?limit=100"),
  ]);

  const users = usersResponse.users ?? [];
  const landlords = landlordsResponse.landlords ?? [];
  const properties = propertiesResponse.properties ?? [];
  const logs = logsResponse.activity_logs ?? [];

  return {
    dashboard,

    records: {
      user: users.map((user) => ({
        id: user.id,
        name: user.full_name,
        info: user.email,
        status: formatStatus(user.account_status),
        role: user.role === "provider" ? "Landlord" : "Renter",
        relatedRecord: {
          type: "user" as const,
          id: user.id,
        },
      })),

      listing: properties.map((property) => ({
        id: property.id,
        name: property.property_name,
        info: `${property.address} • ${property.provider_name}`,
        status: formatStatus(property.verification_status),
        relatedRecord: {
          type: "listing" as const,
          id: property.id,
        },
      })),

      report: [],
    },

    approval: Object.fromEntries(
      landlords.map((landlord) => [
        landlord.id,
        formatStatus(landlord.account_status),
      ]),
    ),

    events: logs.map((log) => ({
      title: formatAction(log.action),
      target: getActivityTarget(log.details ?? {}),
      targetId: log.target_id,
      reason: log.details?.address ?? "",
      at: log.created_at,
      actor: log.admin_name,
    })),

    notifications: [],
    announcements: [],
  };
}
