import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState, type ComponentProps, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Button, Field, Heading, Notice, Screen } from "@/components/access/ui";
import { colors } from "@/constants/colors";
import { useSession } from "@/features/access/session";
import {
  apiRequest,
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

const metric = (number: number, label: string) => (
  <View style={styles.metric}>
    <Text style={styles.number}>{number}</Text>
    <Text style={styles.sub}>{label}</Text>
  </View>
);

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
      throw new Error(response.message || "Could not load dashboard statistics.");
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
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");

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
    setPage(next);
    setSelected(undefined);
    setDecision(undefined);
    setFeedback("");
    setQuery("");
    setFilter("All");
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
            (filter === "All" || filter === status || filter === item.role) &&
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
    <Screen footer={footer}>
      <View style={styles.row}>
        <Text style={styles.brand}>MAS Accommodation</Text>
        <Text style={styles.badge}>Admin</Text>
      </View>

      <Heading title={entry ? entry.name : page} />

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
                  <>
                    {action("Approve provider", "Approved")}
                    {action("Reject provider", "Rejected")}
                  </>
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

              <Button
                title={`Back to ${page.toLowerCase()}`}
                secondary
                onPress={() => {
                  setSelected(undefined);
                  setDecision(undefined);
                  setFeedback("");
                }}
              />
            </>
          )}
        </>
      ) : (
        <>
          {/* Dashboard */}
          {page === "Dashboard" && (
            <>
              <Button
                title={
                  dashboardStats.loading
                    ? "Refreshing statistics..."
                    : "Refresh statistics"
                }
                secondary
                disabled={dashboardStats.loading}
                onPress={dashboardStats.reload}
              />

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

              {dashboardStats.data &&
                !dashboardStats.loading &&
                !dashboardStats.error && (
                  <>
                    <View style={styles.row}>
                      {metric(
                        dashboardStats.data.users.total_users,
                        "Total users",
                      )}
                      {metric(
                        dashboardStats.data.users.total_renters,
                        "Registered renters",
                      )}
                    </View>

                    <View style={styles.row}>
                      {metric(
                        dashboardStats.data.users.total_landlords,
                        "Registered providers",
                      )}
                      {metric(
                        dashboardStats.data.users.total_admins,
                        "Administrators",
                      )}
                    </View>

                    <View style={styles.row}>
                      {metric(
                        dashboardStats.data.properties.total_properties,
                        "Total properties",
                      )}
                      {metric(
                        dashboardStats.data.properties.pending_properties,
                        "Pending properties",
                      )}
                    </View>

                    <View style={styles.row}>
                      {metric(
                        dashboardStats.data.properties.verified_properties,
                        "Verified properties",
                      )}
                      {metric(
                        dashboardStats.data.properties.rejected_properties,
                        "Rejected properties",
                      )}
                    </View>

                    <Card title="User account status">
                      <Text style={styles.sub}>
                        {dashboardStats.data.users.pending_users} pending ·{" "}
                        {dashboardStats.data.users.active_users} active ·{" "}
                        {dashboardStats.data.users.suspended_users} suspended
                      </Text>
                    </Card>

                    <Card title="Property verification status">
                      <Text style={styles.sub}>
                        {dashboardStats.data.properties.pending_properties}{" "}
                        pending ·{" "}
                        {dashboardStats.data.properties.verified_properties}{" "}
                        verified ·{" "}
                        {dashboardStats.data.properties.rejected_properties}{" "}
                        rejected
                      </Text>

                      <Button
                        title="Review property listings"
                        secondary
                        onPress={() => navigate("Listings")}
                      />
                    </Card>
                  </>
                )}

              {!dashboardStats.loading &&
                !dashboardStats.error &&
                !dashboardStats.data && (
                  <Notice>No dashboard statistics are available.</Notice>
                )}

              <Card title="Landlord registrations">
                <Text style={styles.sub}>
                  {count("Pending")} pending · {count("Approved")} approved ·{" "}
                  {count("Rejected")} rejected · {count("Suspended")} suspended
                </Text>

                <Button
                  title="Review pending registrations"
                  onPress={() => navigate("Approvals")}
                />
              </Card>

              <Card title="Recent activity">
                <Text style={styles.sub}>
                  {events[0]
                    ? `${events[0].title} · ${events[0].target}`
                    : "No activity yet."}
                </Text>

                <Button
                  title="View activity logs"
                  secondary
                  onPress={() => navigate("Activity logs")}
                />
              </Card>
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

              {choices(
                page === "Approvals"
                  ? ["All"]
                  : page === "Users"
                    ? [
                        "All",
                        "Renter",
                        "Landlord",
                        "Active",
                        "Approved",
                        "Pending",
                        "Rejected",
                        "Suspended",
                      ]
                    : ["All", "Pending", "Verified", "Rejected"],
                filter,
                setFilter,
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
              <View style={styles.profileHeader}>
                <View style={styles.avatar}>
                  <Feather name="user" size={34} color="#80583D" />
                </View>

                <View style={styles.profileHeading}>
                  <Text style={styles.profileName}>
                    BoardPoint Administrator
                  </Text>
                  <Text style={styles.sub}>Platform Administrator</Text>
                </View>
              </View>

              <Card title="Account information">
                <DetailRow label="Email address" value={session.user?.email} />
                <DetailRow
                  label="Account role"
                  value={
                    session.user?.role === "admin"
                      ? "Administrator"
                      : session.user?.role
                  }
                />
              </Card>

              <Card title="Administration">
                <View style={styles.profileAction}>
                  <Feather name="activity" size={20} color={colors.charcoal} />
                  <View style={styles.profileActionText}>
                    <Text style={styles.profileActionTitle}>Activity logs</Text>
                    <Text style={styles.sub}>
                      Review administrator actions and account management
                      history.
                    </Text>
                  </View>
                </View>

                <Button
                  title="View activity logs"
                  secondary
                  onPress={() => navigate("Activity logs")}
                />
              </Card>

              <Card title="Account">
                <Text style={styles.sub}>
                  Sign out of your BoardPoint administrator account.
                </Text>

                <Button title="Log out" secondary onPress={logout} />
              </Card>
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
  brand: {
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
  metric: {
    flex: 1,
    backgroundColor: "white",
    padding: 14,
    borderRadius: 16,
    marginBottom: 12,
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
  profileHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: "white",
    borderRadius: 16,
    padding: 18,
    marginBottom: 12,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#EDE0D3",
    alignItems: "center",
    justifyContent: "center",
  },
  profileHeading: {
    flex: 1,
    gap: 4,
  },
  profileName: {
    color: colors.charcoal,
    fontSize: 17,
    fontWeight: "700",
  },
  profileAction: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingVertical: 6,
  },
  profileActionText: {
    flex: 1,
    gap: 4,
  },
  profileActionTitle: {
    color: colors.charcoal,
    fontSize: 15,
    fontWeight: "700",
  },
});
