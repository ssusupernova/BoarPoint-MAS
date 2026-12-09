import { Feather } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import {
  useEffect,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { Button, Field, Heading, Notice, Screen } from "@/components/access/ui";
import { colors } from "@/constants/colors";
import { useSession } from "@/features/access/session";
import {
  apiRequest,
  apiUpload,
  type AdminDashboardResponse,
} from "@/features/backend/api";
import { messageFor, useBackendRead } from "@/features/backend/connection";

const tabs = [
  "Dashboard",
  "Approvals",
  "Users",
  "Listings",
  "Profile",
] as const;

type Tab = (typeof tabs)[number];
type Page = Tab | "Activity logs";
type RecordType = "user" | "listing" | "report";

type Decision = {
  label: string;
  status?: string;
};

export type AdminEntry = {
  id: string;
  name: string;
  info: string;
  status: string;
  role?: string;
  phone?: string | null;
  createdAt?: string;
  updatedAt?: string;
  address?: string;
  area?: string;
  description?: string | null;
};

type Announcement = {
  title: string;
  body: string;
  audience: string;
};

export type AdminData = {
  records: Record<RecordType, AdminEntry[]>;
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
  announcements: Announcement[];
};

const tabIcons: Record<Tab, ComponentProps<typeof Feather>["name"]> = {
  Dashboard: "grid",
  Approvals: "check-square",
  Users: "users",
  Listings: "home",
  Profile: "user",
};

function Card({
  title,
  status,
  children,
}: {
  title: string;
  status?: string;
  children?: ReactNode;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Text style={styles.cardTitle}>{title}</Text>
        {status && <Text style={styles.badge}>{status}</Text>}
      </View>
      {children}
    </View>
  );
}

function FilterDropdown({
  label, value, options, onChange,
}: {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <View style={styles.filterCell}>
      <Text style={styles.filterLabel}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label + ": " + value}
        accessibilityState={{ expanded: visible }}
        onPress={() => setVisible(true)}
        style={styles.dropdown}
      >
        <Text style={styles.dropdownText}>{value}</Text>
        <Feather name="chevron-down" size={18} color={colors.charcoal} />
      </Pressable>
      <Modal visible={visible} transparent animationType="fade"
        onRequestClose={() => setVisible(false)}>
        <View style={styles.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFill}
            accessibilityLabel="Close filter" accessibilityRole="button"
            onPress={() => setVisible(false)} />
          <View style={styles.filterMenu} accessibilityViewIsModal>
            <View style={styles.row}>
              <Text style={styles.cardTitle}>{label}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close filter"
                style={styles.iconButton} onPress={() => setVisible(false)}>
                <Feather name="x" size={22} color={colors.charcoal} />
              </Pressable>
            </View>
            <ScrollView>
              {options.map((option) => (
                <Pressable key={option} accessibilityRole="radio"
                  accessibilityState={{ checked: option === value }}
                  style={styles.filterOption}
                  onPress={() => { onChange(option); setVisible(false); }}>
                  <Text style={styles.dropdownText}>{option}</Text>
                  {option === value &&
                    <Feather name="check" size={20} color={colors.evergreen} />}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

type PieSlice = { label: string; value: number; color: string };

function DashboardPie({
  slices,
  total,
}: {
  slices: PieSlice[];
  total?: number;
}) {
  const values = slices.map((slice) => ({
    ...slice,
    value: Math.max(0, Number(slice.value) || 0),
  }));
  const known = values.reduce((sum, slice) => sum + slice.value, 0);
  if (total !== undefined && total > known) {
    values.push({
      label: "Other",
      value: total - known,
      color: colors.charcoal,
    });
  }
  const sum = values.reduce((acc, slice) => acc + slice.value, 0);
  let angle = 0;
  const wedges: { start: number; sweep: number; color: string }[] = [];
  for (const slice of values) {
    let remaining = sum ? (slice.value / sum) * 360 : 0;
    while (remaining > 0.000001) {
      const sweep = Math.min(180, remaining);
      wedges.push({ start: angle, sweep, color: slice.color });
      angle += sweep;
      remaining -= sweep;
    }
  }
  return (
    <View style={styles.pieContent}>
      <View
        style={styles.pieCircle}
        accessible
        accessibilityLabel={values
          .map((slice) => `${slice.label}: ${slice.value}`)
          .join(", ")}
      >
        {wedges.map((wedge, index) => (
          <View
            key={index}
            style={[
              styles.pieLayer,
              {
                transform: [{ rotate: `${wedge.start}deg` }],
              },
            ]}
          >
            <View style={styles.pieHalf}>
              <View
                style={[
                  styles.pieLayer,
                  {
                    left: -52,
                    transform: [{ rotate: `${wedge.sweep - 180}deg` }],
                  },
                ]}
              >
                <View
                  style={[styles.pieHalf, { backgroundColor: wedge.color }]}
                />
              </View>
            </View>
          </View>
        ))}
        <View style={styles.pieCenter}>
          <Text style={styles.number}>{sum}</Text>
          <Text style={styles.detailLabel}>Total</Text>
        </View>
      </View>
      {sum === 0 && <Text style={styles.sub}>No records yet.</Text>}
      {values.map((slice) => (
        <View key={slice.label} style={styles.pieLegend}>
          <View style={[styles.pieDot, { backgroundColor: slice.color }]} />
          <Text style={styles.legendLabel}>{slice.label}</Text>
          <Text style={styles.legendValue}>{slice.value}</Text>
          <Text style={styles.legendPercent}>
            {sum ? Math.round((slice.value / sum) * 100) : 0}%
          </Text>
        </View>
      ))}
    </View>
  );
}

function ChartCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.chartCard}>
      <Text style={styles.chartTitle}>{title}</Text>
      {children}
    </View>
  );
}

function SummaryCard({
  icon,
  label,
  value,
}: {
  icon: ComponentProps<typeof Feather>["name"];
  label: string;
  value?: number;
}) {
  return (
    <View style={styles.summaryCard}>
      <View style={styles.row}>
        <Feather name={icon} size={22} color={colors.evergreen} />
        <Text style={styles.number}>{value ?? "—"}</Text>
      </View>
      <Text style={styles.summaryLabel}>{label}</Text>
    </View>
  );
}

function DetailRow({ label, value }: { label: string; value?: string | null }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>
        {value?.trim() ? value : "Not provided"}
      </Text>
    </View>
  );
}

function formatDate(value?: string): string {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString();
}

// Backend response types

type ApiUser = {
  id: string;
  full_name: string;
  email: string;
  phone_number: string | null;
  role: "renter" | "provider";
  account_status: string;
  created_at: string;
  updated_at: string;
};

type ApiLandlord = {
  id: string;
  full_name: string;
  email: string;
  phone_number: string | null;
  account_status: string;
  created_at: string;
  updated_at: string;
};

type ApiProperty = {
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

type ApiActivity = {
  id: string;
  admin_id: string;
  admin_name: string | null;
  action: string;
  target_type: string;
  target_id: string;
  details: Record<string, unknown> | null;
  created_at: string;
};

type ApiList<T> = {
  success: boolean;
  total: number;
  users?: T[];
  landlords?: T[];
  properties?: T[];
  activity_logs?: T[];
};

function displayStatus(status: string): string {
  const labels: Record<string, string> = {
    active: "Active",
    pending: "Pending",
    rejected: "Rejected",
    suspended: "Suspended",
    verified: "Verified",
  };

  return labels[status.toLowerCase()] ?? status;
}

function getUserDisplayStatus(entry: AdminEntry): string {
  if (entry.role === "Landlord" && entry.status === "Active") {
    return "Approved";
  }

  return entry.status;
}

// Load real Admin records from FastAPI.

async function loadAdminData(): Promise<AdminData> {
  const [usersResponse, landlordsResponse, propertiesResponse, logsResponse] =
    await Promise.all([
      apiRequest<ApiList<ApiUser>>("/api/admin/users"),
      apiRequest<ApiList<ApiLandlord>>("/api/admin/landlords"),
      apiRequest<ApiList<ApiProperty>>("/api/admin/properties"),
      apiRequest<ApiList<ApiActivity>>("/api/admin/activity-logs"),
    ]);

  const users: AdminEntry[] = (usersResponse.users ?? []).map((user) => ({
    id: user.id,
    name: user.full_name,
    info: user.email,
    status: displayStatus(user.account_status),
    role: user.role === "provider" ? "Landlord" : "Renter",
    phone: user.phone_number,
    createdAt: user.created_at,
    updatedAt: user.updated_at,
  }));

  const approval: Record<string, string> = {};

  for (const landlord of landlordsResponse.landlords ?? []) {
    approval[landlord.id] =
      landlord.account_status === "active"
        ? "Approved"
        : displayStatus(landlord.account_status);
  }

  const listings: AdminEntry[] = (propertiesResponse.properties ?? []).map(
    (property) => ({
      id: property.id,
      name: property.property_name,
      info: `${property.address} · ${property.provider_name}`,
      status: displayStatus(property.verification_status),
      role: "Property listing",
      address: property.address,
      area: property.area,
      description: property.description,
      createdAt: property.created_at,
      updatedAt: property.updated_at,
    }),
  );

  const events = (logsResponse.activity_logs ?? []).map((log) => {
    const details = log.details ?? {};

    const targetName =
      details.provider_name ??
      details.renter_name ??
      details.property_name ??
      details.address ??
      details.provider_email ??
      details.renter_email ??
      log.target_id;

    return {
      title: log.action.replace(/_/g, " "),
      target: String(targetName),
      targetId: log.target_id,
      reason: JSON.stringify(details),
      at: log.created_at,
      actor: log.admin_name ?? "Administrator",
    };
  });

  return {
    records: {
      user: users,
      listing: listings,
      report: [],
    },
    approval,
    events,
    notifications: [],
    announcements: [],
  };
}

// Admin actions supported by the existing backend.

export const adminService = {
  load: loadAdminData,

  async loadDashboard(): Promise<AdminDashboardResponse> {
    const response = await apiRequest<AdminDashboardResponse>(
      "/api/admin/dashboard",
    );
    if (!response.success) {
      throw new Error(
        response.message || "Could not load dashboard statistics.",
      );
    }
    return response;
  },

  async decide({
    type,
    id,
    status,
    role,
  }: {
    type: RecordType;
    id: string;
    status?: string;
    role?: string;
  }): Promise<AdminData> {
    let endpoint = "";

    if (type === "listing") {
      if (status === "Verified") {
        endpoint = `/api/admin/properties/${id}/approve`;
      } else if (status === "Rejected") {
        endpoint = `/api/admin/properties/${id}/reject`;
      }
    }

    if (type === "user") {
      const isLandlord = role === "Landlord";

      const base = isLandlord
        ? `/api/admin/landlords/${id}`
        : `/api/admin/users/${id}`;

      if (status === "Approved") {
        endpoint = `${base}/approve`;
      } else if (status === "Rejected") {
        endpoint = `${base}/reject`;
      } else if (status === "Suspended") {
        endpoint = `${base}/suspend`;
      } else if (status === "Active") {
        endpoint = `${base}/reactivate`;
      }
    }

    if (!endpoint) {
      throw new Error("This action is not supported by the backend.");
    }

    await apiRequest(endpoint, { method: "PATCH" });

    return loadAdminData();
  },
};

function SettingRow({
  icon,
  label,
  detail,
  onPress,
  disabled = false,
}: {
  icon: ComponentProps<typeof Feather>["name"];
  label: string;
  detail?: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.settingRow,
        (pressed || disabled) && styles.profileDim,
      ]}
    >
      <Feather name={icon} size={22} color={colors.evergreen} />
      <Text style={styles.settingLabel}>{label}</Text>
      {!!detail && <Text style={styles.detail}>{detail}</Text>}
      <Feather name="chevron-right" size={18} color={colors.evergreen} />
    </Pressable>
  );
}

export function AdminWorkspace() {
  const session = useSession();
  const [page, setPage] = useState<Page>("Dashboard");
  const result = useBackendRead(adminService.load);
  const dashboardStats = useBackendRead(
    adminService.loadDashboard,
    page === "Dashboard",
  );

  // SAFETY FIX:
  // Normalize all backend data before using it in the interface.
  // This prevents records[type].filter() from crashing if a list is missing.

  const records: Record<RecordType, AdminEntry[]> = {
    user: result.data?.records?.user ?? [],
    listing: result.data?.records?.listing ?? [],
    report: result.data?.records?.report ?? [],
  };

  const approval = result.data?.approval ?? {};
  const events = result.data?.events ?? [];

  const [busy, setBusy] = useState(false);

  const [selected, setSelected] = useState<{
    type: RecordType;
    id: string;
  }>();

  const [decision, setDecision] = useState<Decision>();
  const [feedback, setFeedback] = useState("");
  const [showDetails, setShowDetails] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [profilePhoto, setProfilePhoto] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  useEffect(() => {
    if (!session.user) return;
    apiRequest<{ success: boolean; profile_photo_url: string | null }>(
      "/api/images/profile",
    )
      .then((result) => setProfilePhoto(result.profile_photo_url))
      .catch(() => setProfilePhoto(null));
  }, [session.user]);

  async function chooseProfilePhoto() {
    if (uploadingPhoto) return;
    setUploadingPhoto(true);
    setFeedback("");
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      const formData = new FormData();
      formData.append("file", {
        uri: asset.uri,
        name: `profile.${asset.mimeType?.split("/")[1] ?? "jpg"}`,
        type: asset.mimeType ?? "image/jpeg",
      } as unknown as Blob);
      const uploaded = await apiUpload<{ profile_photo_url: string }>(
        "/api/images/profile",
        formData,
      );
      setProfilePhoto(uploaded.profile_photo_url);
    } catch (failure) {
      setFeedback(messageFor(failure));
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function removeProfilePhoto() {
    if (uploadingPhoto) return;
    setUploadingPhoto(true);
    setFeedback("");
    try {
      await apiRequest<{ success: boolean }>("/api/images/profile", {
        method: "DELETE",
      });
      setProfilePhoto(null);
    } catch (failure) {
      setFeedback(messageFor(failure));
    } finally {
      setUploadingPhoto(false);
    }
  }

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [roleFilter, setRoleFilter] = useState("All roles");
  const [statusFilter, setStatusFilter] = useState("All statuses");

  const entry = selected
    ? records[selected.type].find((item) => item.id === selected.id)
    : undefined;

  const activeTab = tabs.find((tab) => tab === page) ?? "Profile";

  const count = (status: string) =>
    Object.values(approval).filter((value) => value === status).length;
  const matches = (value: string) =>
    value.toLowerCase().includes(query.trim().toLowerCase());

  function navigate(next: Page) {
    if (next === "Dashboard" && page !== "Dashboard") {
      dashboardStats.reload();
    }
    setShowDetails(false);
    setConfirmLogout(false);
    setPage(next);
    setSelected(undefined);
    setDecision(undefined);
    setFeedback("");
    setQuery("");
    setFilter("All");
    setRoleFilter("All roles");
    setStatusFilter("All statuses");
  }

  function open(type: RecordType, id: string) {
    setSelected({ type, id });
    setDecision(undefined);
    setFeedback("");
  }

  async function confirm() {
    if (busy || !selected || !entry || !decision) return;

    setBusy(true);
    setFeedback("");

    try {
      const updatedData = await adminService.decide({
        type: selected.type,
        id: entry.id,
        status: decision.status,
        role: entry.role,
      });

      result.setData(updatedData);
      setFeedback("Action completed successfully.");
      setDecision(undefined);
    } catch (failure) {
      setFeedback(messageFor(failure));
    } finally {
      setBusy(false);
    }
  }

  function action(label: string, status: string) {
    return (
      <Button
        title={label}
        secondary
        onPress={() => {
          setFeedback("");
          setDecision({ label, status });
        }}
      />
    );
  }

  function choices(
    options: readonly string[],
    value: string,
    change: (next: string) => void,
  ) {
    return (
      <View style={styles.chips}>
        {options.map((option) => (
          <Pressable
            key={option}
            accessibilityRole="button"
            accessibilityState={{ selected: value === option }}
            onPress={() => change(option)}
            style={[styles.chip, value === option && styles.chipSelected]}
          >
            <Text style={styles.sub}>{option}</Text>
          </Pressable>
        ))}
      </View>
    );
  }

  async function logout() {
    try {
      await session.logout();
      router.replace("/auth/login");
    } catch (failure) {
      setFeedback(messageFor(failure));
    }
  }

  const pageTypes: Record<Page, RecordType | null> = {
    Dashboard: null,
    Approvals: "user",
    Users: "user",
    Listings: "listing",
    Profile: null,
    "Activity logs": null,
  };

  const type = pageTypes[page];

  const isList = ["Approvals", "Users", "Listings"].includes(page);

  // SAFETY FIX:
  // Use an empty array if the requested record category is unavailable.

  const filtered =
    type !== null
      ? (records[type] ?? []).filter((item) => {
          if (
            page === "Approvals" &&
            (item.role !== "Landlord" || approval[item.id] !== "Pending")
          ) {
            return false;
          }

          const status =
            page === "Approvals"
              ? approval[item.id]
              : page === "Users"
                ? getUserDisplayStatus(item)
                : item.status;

          return (
            (page === "Users"
              ? (roleFilter === "All roles" ||
                  (roleFilter === "Provider" ? item.role === "Landlord" : item.role === roleFilter)) &&
                (statusFilter === "All statuses" ||
                  (statusFilter === "Active" ? item.status === "Active" : statusFilter === status))
              : page === "Approvals" || filter === "All" || filter === status) &&
            matches(`${item.name} ${item.info}`)
          );
        })
      : [];

  const footer = (
    <View style={styles.nav}>
      {tabs.map((tab) => (
        <Pressable
          key={tab}
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === activeTab }}
          onPress={() => navigate(tab)}
          style={[styles.tab, tab === activeTab && styles.chipSelected]}
        >
          <Feather name={tabIcons[tab]} size={21} color={colors.charcoal} />
          <Text
            style={[styles.tabLabel, tab === activeTab && styles.tabActive]}
          >
            {tab}
          </Text>
        </Pressable>
      ))}
    </View>
  );

  return (
    <Screen
      footer={footer}
      refreshing={dashboardStats.loading || result.loading}
      onRefresh={
        page === "Dashboard"
          ? () => {
              dashboardStats.reload();
              result.reload();
            }
          : undefined
      }
    >
      {page !== "Profile" && (
        <>
          <View style={styles.row}>
            <View style={styles.brandRow}>
              <Image
                source={require("../../../assets/images/boardpoint-logo-transparent.png")}
                style={styles.headerLogo}
                resizeMode="contain"
                accessibilityLabel="BoardPoint logo"
              />
              <Text style={styles.brand}>MAS Accommodation</Text>
            </View>
            <View style={styles.headerActions}>
              <Pressable accessibilityRole="button" accessibilityLabel="Open profile"
                style={styles.iconButton} onPress={() => navigate("Profile")}>
                <Feather name="user" size={22} color={colors.charcoal} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Notifications"
                style={styles.iconButton} onPress={() => router.push("/notifications")}>
                <Feather name="bell" size={22} color={colors.charcoal} />
              </Pressable>
            </View>
          </View>
          {entry && (
            <Pressable accessibilityRole="button"
              accessibilityLabel={`Back to ${page.toLowerCase()}`}
              disabled={busy} style={styles.backButton}
              onPress={() => {
                setSelected(undefined);
                setDecision(undefined);
                setFeedback("");
              }}>
              <Feather name="arrow-left" size={20} color={colors.charcoal} />
              <Text style={styles.sub}>Back</Text>
            </Pressable>
          )}
          <Heading title={entry ? entry.name : page} />
        </>
      )}

      {!!feedback && <Notice>{feedback}</Notice>}

      {result.loading && <Notice>Loading Admin records...</Notice>}

      {!!result.error && (
        <>
          <Notice error>{result.error}</Notice>
          <Button title="Retry" secondary onPress={result.reload} />
        </>
      )}

      {entry && selected ? (
        <>
          {selected.type === "user" && (
            <Card title="Account details" status={getUserDisplayStatus(entry)}>
              <DetailRow label="Full name" value={entry.name} />
              <DetailRow label="Email address" value={entry.info} />
              <DetailRow label="Phone number" value={entry.phone} />
              <DetailRow label="Account role" value={entry.role} />
              <DetailRow
                label="Account status"
                value={getUserDisplayStatus(entry)}
              />
              <DetailRow
                label="Date registered"
                value={formatDate(entry.createdAt)}
              />
              <DetailRow
                label="Last updated"
                value={formatDate(entry.updatedAt)}
              />
            </Card>
          )}

          {selected.type === "listing" && (
            <Card title="Property details" status={entry.status}>
              <DetailRow label="Property name" value={entry.name} />
              <DetailRow label="Address" value={entry.address} />
              <DetailRow label="Area" value={entry.area} />
              <DetailRow label="Description" value={entry.description} />
              <DetailRow label="Verification status" value={entry.status} />
              <DetailRow
                label="Date submitted"
                value={formatDate(entry.createdAt)}
              />
              <DetailRow
                label="Last updated"
                value={formatDate(entry.updatedAt)}
              />
            </Card>
          )}

          {decision ? (
            <Card title={`${decision.label}?`}>
              <Text style={styles.sub}>
                Are you sure you want to perform this action?
              </Text>

              <Button
                title={busy ? "Saving..." : "Confirm"}
                disabled={busy}
                onPress={confirm}
              />

              <Button
                title="Cancel"
                secondary
                disabled={busy}
                onPress={() => setDecision(undefined)}
              />
            </Card>
          ) : (
            <>
              {selected.type === "user" &&
                entry.role === "Landlord" &&
                entry.status === "Pending" && (
                  <View style={styles.actionRow}>
                    <View style={styles.filterCell}>{action("Approve", "Approved")}</View>
                    <View style={styles.filterCell}>{action("Reject", "Rejected")}</View>
                  </View>
                )}

              {selected.type === "user" &&
                entry.status === "Active" &&
                action(
                  entry.role === "Landlord"
                    ? "Suspend provider"
                    : "Suspend renter",
                  "Suspended",
                )}

              {selected.type === "user" &&
                entry.status === "Suspended" &&
                action(
                  entry.role === "Landlord"
                    ? "Reactivate provider"
                    : "Reactivate renter",
                  "Active",
                )}

              {selected.type === "listing" && entry.status === "Pending" && (
                <>
                  {action("Approve property", "Verified")}
                  {action("Reject property", "Rejected")}
                </>
              )}


            </>
          )}
        </>
      ) : (
        <>
          {/* Dashboard */}
          {page === "Dashboard" && (
            <>
              {dashboardStats.loading && (
                <Notice>Loading dashboard statistics...</Notice>
              )}

              {!!dashboardStats.error && (
                <>
                  <Notice error>{dashboardStats.error}</Notice>
                  <Button
                    title="Retry statistics"
                    secondary
                    onPress={dashboardStats.reload}
                  />
                </>
              )}

              <View style={styles.welcome}>
                <Text style={styles.welcomeTitle}>
                  Welcome back, {dashboardStats.data?.admin.name || "Admin"}!
                </Text>
                <Text style={styles.welcomeText}>
                  Here&apos;s what&apos;s happening with BoardPoint today.
                </Text>
                <View style={styles.welcomeDate}>
                  <Feather name="calendar" size={15} color="white" />
                  <Text style={styles.welcomeText}>
                    {new Date().toLocaleDateString("en-PH", {
                      weekday: "long",
                      month: "long",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </Text>
                </View>
              </View>
              <Text style={styles.sectionTitle}>System overview</Text>
              <View style={styles.dashboardRow}>
                <SummaryCard
                  icon="users"
                  label="Total users"
                  value={dashboardStats.data?.users.total_users}
                />
                <SummaryCard
                  icon="home"
                  label="Total properties"
                  value={dashboardStats.data?.properties.total_properties}
                />
              </View>
              <View style={styles.dashboardRow}>
                <SummaryCard
                  icon="user-check"
                  label="Pending landlords"
                  value={result.data ? count("Pending") : undefined}
                />
                <SummaryCard
                  icon="clipboard"
                  label="Pending listings"
                  value={dashboardStats.data?.properties.pending_properties}
                />
              </View>
              <Text style={styles.sectionTitle}>Platform analytics</Text>
              {dashboardStats.data && !dashboardStats.error ? (
                <>
                  <View style={styles.dashboardRow}>
                    <ChartCard title="User distribution">
                      <DashboardPie
                        total={dashboardStats.data.users.total_users}
                        slices={[
                          {
                            label: "Renters",
                            value: dashboardStats.data.users.total_renters,
                            color: colors.evergreen,
                          },
                          {
                            label: "Landlords",
                            value: dashboardStats.data.users.total_landlords,
                            color: "#B57B66",
                          },
                          {
                            label: "Admins",
                            value: dashboardStats.data.users.total_admins,
                            color: colors.blush,
                          },
                        ]}
                      />
                    </ChartCard>
                    <ChartCard title="Account status">
                      <DashboardPie
                        total={dashboardStats.data.users.total_users}
                        slices={[
                          {
                            label: "Active",
                            value: dashboardStats.data.users.active_users,
                            color: colors.evergreen,
                          },
                          {
                            label: "Pending",
                            value: dashboardStats.data.users.pending_users,
                            color: colors.blush,
                          },
                          {
                            label: "Suspended",
                            value: dashboardStats.data.users.suspended_users,
                            color: "#B57B66",
                          },
                        ]}
                      />
                    </ChartCard>
                  </View>
                  <View style={styles.dashboardRow}>
                    <ChartCard title="Property verification">
                      <DashboardPie
                        total={dashboardStats.data.properties.total_properties}
                        slices={[
                          {
                            label: "Verified",
                            value:
                              dashboardStats.data.properties
                                .verified_properties,
                            color: colors.evergreen,
                          },
                          {
                            label: "Pending",
                            value:
                              dashboardStats.data.properties.pending_properties,
                            color: colors.blush,
                          },
                          {
                            label: "Rejected",
                            value:
                              dashboardStats.data.properties
                                .rejected_properties,
                            color: "#B57B66",
                          },
                        ]}
                      />
                    </ChartCard>
                    <ChartCard title="Landlord registrations">
                      {result.data ? (
                        <DashboardPie
                          total={Object.keys(approval).length}
                          slices={[
                            {
                              label: "Approved",
                              value: count("Approved"),
                              color: colors.evergreen,
                            },
                            {
                              label: "Pending",
                              value: count("Pending"),
                              color: colors.blush,
                            },
                            {
                              label: "Rejected",
                              value: count("Rejected"),
                              color: "#B57B66",
                            },
                            {
                              label: "Suspended",
                              value: count("Suspended"),
                              color: "#A1A79E",
                            },
                          ]}
                        />
                      ) : (
                        <Text style={styles.sub}>
                          Registration data unavailable.
                        </Text>
                      )}
                    </ChartCard>
                  </View>
                </>
              ) : (
                <Text style={styles.sub}>
                  Dashboard statistics unavailable.
                </Text>
              )}
              <Text style={styles.sectionTitle}>Requires attention</Text>
              <View style={styles.group}>
                <SettingRow
                  icon="user-check"
                  label="Landlord approvals"
                  detail={
                    result.data ? `${count("Pending")} pending` : "Unavailable"
                  }
                  onPress={() => navigate("Approvals")}
                />
                <View style={styles.separator} />
                <SettingRow
                  icon="home"
                  label="Property approvals"
                  detail={
                    dashboardStats.data
                      ? `${dashboardStats.data.properties.pending_properties} pending`
                      : "Unavailable"
                  }
                  onPress={() => {
                    navigate("Listings");
                    setFilter("Pending");
                  }}
                />
              </View>
              <Text style={styles.sectionTitle}>Quick actions</Text>
              <View style={styles.dashboardRow}>
                {(
                  ["Approvals", "Users", "Listings", "Activity logs"] as const
                ).map((item) => (
                  <Pressable
                    key={item}
                    accessibilityRole="button"
                    onPress={() => navigate(item)}
                    style={styles.quickAction}
                  >
                    <Feather
                      name={item === "Activity logs" ? "clock" : tabIcons[item]}
                      size={22}
                      color={colors.evergreen}
                    />
                    <Text style={styles.quickLabel}>{item}</Text>
                  </Pressable>
                ))}
              </View>
              <View style={styles.row}>
                <Text style={styles.sectionTitle}>Recent activity</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => navigate("Activity logs")}
                >
                  <Text style={styles.viewAll}>View all</Text>
                </Pressable>
              </View>
              <View style={styles.group}>
                {!result.data ? (
                  <Text style={styles.activityEmpty}>
                    Activity data unavailable.
                  </Text>
                ) : events.length === 0 ? (
                  <Text style={styles.activityEmpty}>No activity yet.</Text>
                ) : (
                  [...events]
                    .sort(
                      (a, b) =>
                        new Date(b.at).getTime() - new Date(a.at).getTime(),
                    )
                    .slice(0, 3)
                    .map((event, index) => (
                      <View
                        key={`${event.targetId}-${event.at}-${index}`}
                        style={styles.activityRow}
                      >
                        <View style={styles.activityIcon}>
                          <Feather
                            name="activity"
                            size={18}
                            color={colors.evergreen}
                          />
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.activityTitle}>
                            {event.title}
                          </Text>
                          <Text style={styles.sub}>{event.target}</Text>
                          <Text style={styles.detailLabel}>
                            {event.actor} · {formatDate(event.at)}
                          </Text>
                        </View>
                      </View>
                    ))
                )}
              </View>
            </>
          )}

          {/* Users, approvals, and listings */}
          {isList && (
            <>
              <Field
                label={`Search ${page.toLowerCase()}`}
                value={query}
                onChangeText={setQuery}
              />

              {page === "Users" && (
                <View style={styles.actionRow}>
                  <FilterDropdown label="Role" value={roleFilter}
                    options={["All roles", "Renter", "Provider"]} onChange={setRoleFilter} />
                  <FilterDropdown label="Status" value={statusFilter}
                    options={["All statuses", "Active", "Approved", "Pending", "Rejected", "Suspended"]}
                    onChange={setStatusFilter} />
                </View>
              )}
              {page === "Listings" && choices(
                ["All", "Pending", "Verified", "Rejected"], filter, setFilter,
              )}

              {result.data && filtered.length === 0 && (
                <Notice>
                  {page === "Approvals"
                    ? "There are no pending landlord accounts awaiting approval."
                    : "No records match your filters."}
                </Notice>
              )}

              {filtered.map((item) => (
                <Card
                  key={item.id}
                  title={item.name}
                  status={
                    page === "Approvals"
                      ? approval[item.id]
                      : page === "Users"
                        ? getUserDisplayStatus(item)
                        : item.status
                  }
                >
                  <Text style={styles.sub}>
                    {page === "Users" && item.role
                      ? `${item.role} · ${item.info}`
                      : item.info}
                  </Text>

                  <Button
                    title="View details"
                    secondary
                    onPress={() => {
                      if (type) open(type, item.id);
                    }}
                  />
                </Card>
              ))}
            </>
          )}

          {/* Admin Profile */}
          {page === "Profile" && (
            <>
              <View style={styles.hero}>
                <View style={styles.toolbar}>
                  <View style={styles.iconButton} />
                  <Text style={styles.toolbarTitle}>Profile</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Activity logs"
                    style={styles.iconButton}
                    onPress={() => navigate("Activity logs")}
                  >
                    <Feather name="clock" size={23} color={colors.charcoal} />
                  </Pressable>
                </View>
                <View style={styles.avatarWrap}>
                  <View style={styles.avatar}>
                    {profilePhoto ? (
                      <Image
                        source={{ uri: profilePhoto }}
                        style={styles.photo}
                      />
                    ) : (
                      <Feather name="user" size={52} color={colors.evergreen} />
                    )}
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Change profile photo"
                    disabled={uploadingPhoto}
                    onPress={chooseProfilePhoto}
                    style={styles.edit}
                  >
                    <Feather name="edit-2" size={19} color={colors.charcoal} />
                  </Pressable>
                </View>
                <Text style={styles.name}>BoardPoint Administrator</Text>
                <Text style={styles.email}>{session.user?.email}</Text>
                <Text style={styles.role}>Administrator account</Text>
              </View>
              <Text style={styles.sectionTitle}>Profile</Text>
              <View style={styles.group}>
                <SettingRow
                  icon="user"
                  label="Account information"
                  onPress={() => setShowDetails(!showDetails)}
                />
                {showDetails && (
                  <View style={styles.expanded}>
                    <DetailRow
                      label="Email address"
                      value={session.user?.email}
                    />
                    <DetailRow label="Account role" value="Administrator" />
                  </View>
                )}
                <View style={styles.separator} />
                <SettingRow
                  icon="camera"
                  label={uploadingPhoto ? "Working…" : "Change profile photo"}
                  disabled={uploadingPhoto}
                  onPress={chooseProfilePhoto}
                />
                {profilePhoto && (
                  <>
                    <View style={styles.separator} />
                    <SettingRow
                      icon="trash-2"
                      label="Remove profile photo"
                      disabled={uploadingPhoto}
                      onPress={removeProfilePhoto}
                    />
                  </>
                )}
              </View>
              <Text style={styles.sectionTitle}>Administration</Text>
              <View style={styles.group}>
                <SettingRow
                  icon="grid"
                  label="Dashboard"
                  onPress={() => navigate("Dashboard")}
                />
                <View style={styles.separator} />
                <SettingRow
                  icon="check-square"
                  label="Pending approvals"
                  onPress={() => navigate("Approvals")}
                />
                <View style={styles.separator} />
                <SettingRow
                  icon="users"
                  label="User management"
                  onPress={() => navigate("Users")}
                />
                <View style={styles.separator} />
                <SettingRow
                  icon="home"
                  label="Property listings"
                  onPress={() => navigate("Listings")}
                />
                <View style={styles.separator} />
                <SettingRow
                  icon="activity"
                  label="Activity logs"
                  onPress={() => navigate("Activity logs")}
                />
              </View>
              <Text style={styles.sectionTitle}>Account</Text>
              {confirmLogout ? (
                <Card title="Log out?">
                  <Button title="Log out" onPress={logout} />
                  <Button
                    title="Cancel"
                    secondary
                    onPress={() => setConfirmLogout(false)}
                  />
                </Card>
              ) : (
                <View style={styles.group}>
                  <SettingRow
                    icon="log-out"
                    label="Log out"
                    onPress={() => setConfirmLogout(true)}
                  />
                </View>
              )}
            </>
          )}

          {/* Activity logs */}
          {page === "Activity logs" && (
            <>
              <Field
                label="Search activity"
                value={query}
                onChangeText={setQuery}
              />

              <Button
                title="Back to Profile"
                secondary
                onPress={() => navigate("Profile")}
              />

              {result.data && events.length === 0 && (
                <Notice>No activity recorded yet.</Notice>
              )}

              {events
                .filter((event) =>
                  matches(
                    `${event.title} ${event.target} ${event.reason} ${event.actor} ${event.at}`,
                  ),
                )
                .map((event, index) => (
                  <Card title={event.title} key={index}>
                    <Text style={styles.sub}>
                      {event.target}
                      {"\n"}
                      {event.actor}
                      {" · "}
                      {formatDate(event.at)}
                    </Text>
                  </Card>
                ))}
            </>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerActions: { flexDirection: "row", alignItems: "center", gap: 2 },
  actionRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  filterCell: { flex: 1, minWidth: 0 },
  filterLabel: { color: colors.charcoal, fontSize: 13, fontWeight: "600", marginBottom: 6 },
  dropdown: { flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    gap: 6, minHeight: 48, padding: 12, borderRadius: 12, backgroundColor: "white",
    borderWidth: 1, borderColor: "#DADDD7" },
  dropdownText: { flexShrink: 1, color: colors.charcoal, fontSize: 14 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "center", padding: 24 },
  filterMenu: { backgroundColor: "white", borderRadius: 16, padding: 16,
    width: "100%", maxWidth: 440, maxHeight: "80%", alignSelf: "center" },
  filterOption: { flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    minHeight: 48, paddingVertical: 12, paddingHorizontal: 8 },
  backButton: { flexDirection: "row", alignItems: "center", gap: 8,
    alignSelf: "flex-start", minHeight: 44 },

  welcome: {
    backgroundColor: colors.evergreen,
    borderRadius: 18,
    padding: 18,
    gap: 8,
  },
  welcomeTitle: { color: "white", fontSize: 22, fontWeight: "700" },
  welcomeText: { color: "white", fontSize: 13, lineHeight: 19 },
  welcomeDate: { flexDirection: "row", alignItems: "center", gap: 7 },
  dashboardRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 12,
    marginBottom: 12,
  },
  summaryCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: "white",
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  summaryLabel: { color: colors.charcoal, fontSize: 12, fontWeight: "600" },
  chartCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: "white",
    borderRadius: 14,
    padding: 8,
    gap: 4,
  },
  chartTitle: {
    color: colors.charcoal,
    fontSize: 13,
    fontWeight: "700",
    minHeight: 36,
  },
  legendLabel: { flex: 1, minWidth: 0, color: colors.charcoal, fontSize: 10 },
  legendValue: { color: colors.charcoal, fontSize: 10, fontWeight: "600" },
  legendPercent: {
    color: "#82766D",
    fontSize: 10,
    width: 29,
    textAlign: "right",
  },
  quickAction: {
    flex: 1,
    minWidth: 0,
    backgroundColor: "white",
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 3,
    alignItems: "center",
    gap: 7,
  },
  quickLabel: { color: colors.charcoal, fontSize: 10, textAlign: "center" },
  viewAll: {
    color: colors.evergreen,
    fontSize: 13,
    fontWeight: "700",
    paddingVertical: 10,
  },
  activityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.blush,
  },
  activityIcon: {
    backgroundColor: "#E1EAE0",
    borderRadius: 20,
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  activityTitle: {
    color: colors.charcoal,
    fontSize: 14,
    fontWeight: "600",
    textTransform: "capitalize",
  },
  activityEmpty: { color: colors.charcoal, fontSize: 13, paddingVertical: 14 },

  pieContent: { gap: 9, paddingVertical: 8 },
  pieCircle: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: colors.ivory,
    overflow: "hidden",
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 8,
  },
  pieLayer: { position: "absolute", top: 0, left: 0, width: 104, height: 104 },
  pieHalf: {
    position: "absolute",
    top: 0,
    left: 52,
    width: 52,
    height: 104,
    overflow: "hidden",
  },
  pieCenter: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: "white",
    alignItems: "center",
    justifyContent: "center",
  },
  pieLegend: { flexDirection: "row", alignItems: "center", gap: 3 },
  pieDot: { width: 7, height: 7, borderRadius: 4 },

  headerLogo: { width: 52, height: 52 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 8, flex: 1 },
  brand: {
    flexShrink: 1,
    color: colors.charcoal,
    fontWeight: "700",
    fontSize: 16,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  card: {
    backgroundColor: "white",
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    gap: 8,
  },
  cardTitle: {
    color: colors.charcoal,
    fontWeight: "700",
    fontSize: 17,
    flexShrink: 1,
  },
  sub: {
    color: colors.charcoal,
    fontSize: 14,
    lineHeight: 21,
  },
  badge: {
    color: colors.charcoal,
    backgroundColor: "#E8E1D9",
    fontSize: 12,
    fontWeight: "600",
    borderRadius: 14,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  detailRow: {
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: "#EEE9E3",
    gap: 3,
  },
  detailLabel: {
    color: "#82766D",
    fontSize: 12,
    fontWeight: "600",
  },
  detailValue: {
    color: colors.charcoal,
    fontSize: 14,
    lineHeight: 21,
  },
  number: {
    color: colors.charcoal,
    fontSize: 26,
    fontWeight: "700",
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginVertical: 12,
  },
  chip: {
    backgroundColor: "white",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  chipSelected: {
    backgroundColor: "#E1EAE0",
  },
  nav: {
    flexDirection: "row",
    gap: 2,
    padding: 6,
    borderTopWidth: 1,
    borderColor: "#E1E2DA",
    backgroundColor: "#FFFDF9",
  },
  tab: {
    flex: 1,
    minHeight: 56,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    borderRadius: 12,
  },
  tabLabel: {
    fontSize: 10,
    color: colors.charcoal,
  },
  tabActive: {
    fontWeight: "700",
    borderBottomWidth: 2,
    borderColor: "#A7553B",
  },
  hero: { alignItems: "center", paddingBottom: 24, position: "relative" },
  toolbar: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.blush,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 10,
  },
  toolbarTitle: { color: colors.charcoal, fontSize: 17, fontWeight: "700" },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarWrap: {
    width: "100%",
    alignItems: "center",
    paddingTop: 28,
    paddingBottom: 12,
    backgroundColor: colors.blush,
    borderBottomLeftRadius: 90,
    borderBottomRightRadius: 90,
  },
  avatar: {
    width: 124,
    height: 124,
    borderRadius: 62,
    borderWidth: 4,
    borderColor: colors.ivory,
    backgroundColor: colors.ivory,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  photo: { width: "100%", height: "100%" },
  edit: {
    position: "absolute",
    bottom: 10,
    left: "50%",
    marginLeft: 36,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: colors.blush,
    alignItems: "center",
    justifyContent: "center",
  },
  name: {
    fontSize: 26,
    fontWeight: "700",
    color: colors.charcoal,
    marginTop: 14,
    textAlign: "center",
  },
  email: {
    fontSize: 15,
    color: colors.evergreen,
    marginTop: 4,
    textAlign: "center",
  },
  role: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.charcoal,
    backgroundColor: colors.blush,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginTop: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.charcoal,
    marginBottom: 8,
    marginTop: 14,
  },
  group: {
    backgroundColor: "white",
    borderRadius: 16,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.blush,
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 56,
    paddingVertical: 12,
  },
  settingLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: "600",
    color: colors.charcoal,
  },
  detail: {
    fontSize: 12,
    color: "#955D49",
    maxWidth: "34%",
    textAlign: "right",
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.blush,
    marginLeft: 32,
  },
  expanded: { paddingLeft: 32, paddingBottom: 14, gap: 4 },
  profileDim: { opacity: 0.55 },
});
