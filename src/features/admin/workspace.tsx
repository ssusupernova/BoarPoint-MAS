import { useState, type ComponentProps, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { Button, Field, Heading, Notice, Screen } from "@/components/access/ui";
import { colors } from "@/constants/colors";

import { useSession } from "@/features/access/session";
import { messageFor, notConnected, useBackendRead } from "@/features/backend/connection";

const tabs = ["Dashboard", "Approvals", "Users", "Listings", "More"] as const;
type Tab = (typeof tabs)[number];
type Page = Tab | "Reports" | "Notifications" | "Announcements" | "Activity logs";
const tabIcons: Record<Tab, ComponentProps<typeof Feather>["name"]> = {
  Dashboard: "grid", Approvals: "check-square", Users: "users", Listings: "home", More: "more-horizontal",
};
type Decision = { label: string; status?: string; needsReason?: boolean };
const approvalStatuses = ["Pending", "Approved", "Rejected"];
const audiences = ["All users", "Renters", "Landlords"] as const;
const metric = (number: number, label: string) => <View style={styles.metric}><Text style={styles.number}>{number}</Text><Text style={styles.sub}>{label}</Text></View>;

function Card({ title, status, children }: { title: string; status?: string; children?: ReactNode }) {
  return <View style={styles.card}>
    <View style={styles.row}><Text style={styles.cardTitle}>{title}</Text>{status && <Text style={styles.badge}>{status}</Text>}</View>
    {children}
  </View>;
}

type RecordType = "user" | "listing" | "report";
export type AdminEntry = {
  id: string; name: string; info: string; status: string; role?: string;
  relatedRecord?: { type: "user" | "listing"; id: string };
};
type Announcement = { title: string; body: string; audience: string };
export type AdminData = {
  records: Record<RecordType, AdminEntry[]>;
  approval: Record<string, string>;
  events: { title: string; target: string; targetId: string; reason: string; at: string; actor: string }[];
  notifications: string[];
  announcements: Announcement[];
};
export const adminService = {
  load: notConnected<[], AdminData>("Admin records"),
  decide: notConnected<[{ type: RecordType; id: string; status?: string; reason: string }], AdminData>("Admin action"),
  publish: notConnected<[Announcement], AdminData>("Announcements"),
};

export function AdminWorkspace() {
  const session = useSession();
  const result = useBackendRead(adminService.load);
  const { records, approval, events, notifications, announcements } = result.data ?? {
    records: { user: [], listing: [], report: [] }, approval: {}, events: [], notifications: [], announcements: [],
  };
  const [page, setPage] = useState<Page>("Dashboard");
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<{ type: RecordType; id: string }>();
  const [decision, setDecision] = useState<Decision>();
  const [reason, setReason] = useState("");
  const [feedback, setFeedback] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [compose, setCompose] = useState(false);
  const [review, setReview] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<string>(audiences[0]);
  const entry = selected && records[selected.type].find(item => item.id === selected.id);
  const activeTab = tabs.find(tab => tab === page) ?? "More";
  const count = (status: string) => Object.values(approval).filter(value => value === status).length;
  const matches = (value: string) => value.toLowerCase().includes(query.trim().toLowerCase());

  function navigate(next: Page) {
    setPage(next); setSelected(undefined); setDecision(undefined); setFeedback(""); setQuery(""); setFilter("All");
    setCompose(false); setReview(false);
  }
  function open(type: RecordType, id: string) {
    setSelected({ type, id }); setDecision(undefined); setFeedback("");
  }
  async function confirm() {
    if (busy || !selected || !entry || !decision || (decision.needsReason && !reason.trim())) return;
    setBusy(true);
    setFeedback("");
    try {
      result.setData(await adminService.decide({ type: selected.type, id: entry.id, status: decision.status, reason: reason.trim() }));
      setFeedback("Action recorded.");
      setDecision(undefined);
    } catch (failure) { setFeedback(messageFor(failure)); }
    finally { setBusy(false); }
  }
  function action(label: string, status?: string, needsReason = false) {
    return <Button title={label} secondary onPress={() => { setReason(""); setFeedback(""); setDecision({ label, status, needsReason }); }} />;
  }
  function choices(options: readonly string[], value: string, change: (next: string) => void) {
    return <View style={styles.chips}>{options.map(option =>
      <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected: value === option }} onPress={() => change(option)}
        style={[styles.chip, value === option && styles.chipSelected]}><Text style={styles.sub}>{option}</Text></Pressable>
    )}</View>;
  }
  async function publish() {
    if (busy || !title.trim() || !body.trim()) return;
    setBusy(true);
    setFeedback("");
    try {
      result.setData(await adminService.publish({ title: title.trim(), body: body.trim(), audience }));
      setCompose(false); setReview(false); setTitle(""); setBody(""); setAudience(audiences[0]);
      setFeedback("Announcement published.");
    } catch (failure) { setFeedback(messageFor(failure)); }
    finally { setBusy(false); }
  }

  async function logout() {
    try { await session.logout(); router.replace("/auth/login"); }
    catch (failure) { setFeedback(messageFor(failure)); }
  }

  const type = page === "Listings" ? "listing" : page === "Reports" ? "report" : "user";
  const isList = ["Approvals", "Users", "Listings", "Reports"].includes(page);
  const filtered = records[type].filter(item => {
    if (page === "Approvals" && !approval[item.id]) return false;
    const status = page === "Approvals" ? approval[item.id] : item.status;
    return (filter === "All" || filter === status || filter === item.role) && matches(`${item.name} ${item.info} ${item.id}`);
  });
  const footer = <View style={styles.nav}>{tabs.map(tab =>
    <Pressable key={tab} accessibilityRole="tab" accessibilityState={{ selected: tab === activeTab }} onPress={() => navigate(tab)} style={[styles.tab, tab === activeTab && styles.chipSelected]}>
      <Feather name={tabIcons[tab]} size={21} color={colors.charcoal} />
      <Text style={[styles.tabLabel, tab === activeTab && styles.tabActive]}>{tab}</Text>
    </Pressable>
  )}</View>;

  return <Screen footer={footer}>
    <View style={styles.row}><Text style={styles.brand}>MAS Accommodation</Text><Text style={styles.badge}>Admin</Text></View>
    <Heading title={entry ? entry.name : page} subtitle={entry?.id} />
    {!!feedback && <Notice>{feedback}</Notice>}
    {result.loading && <Notice>Loading records…</Notice>}
    {!!result.error && <><Notice error>{result.error}</Notice><Button title="Retry" secondary onPress={result.reload} /></>}
    {entry && selected ? <>
      <Card title="Details" status={page === "Approvals" ? approval[entry.id] : entry.status}><Text style={styles.sub}>{entry.role ? `${entry.role} · ` : ""}{entry.info}</Text></Card>
      {decision ? <Card title={decision.label + "?"}>
        {decision.needsReason && <Field label="Reason or action taken" value={reason} onChangeText={setReason} multiline />}
        <Button title={busy ? "Saving…" : "Confirm"} disabled={busy || (decision.needsReason && !reason.trim())} onPress={confirm} />
        <Button title="Cancel" secondary onPress={() => setDecision(undefined)} />
      </Card> : <>
        {selected.type === "user" && approval[entry.id] === "Pending" && <>{action("Approve registration", "Approved")}{action("Reject registration", "Rejected", true)}</>}
        {selected.type === "user" && entry.status === "Active" && <>{action("Suspend account", "Suspended", true)}{action("Deactivate account", "Deactivated", true)}</>}
        {selected.type === "user" && ["Suspended", "Deactivated"].includes(entry.status) && action("Reactivate account", "Active")}
        {selected.type === "listing" && entry.status !== "Removed" && action("Remove listing", "Removed", true)}
        {selected.type === "report" && <>
          {entry.relatedRecord && <Button title="Review reported record" secondary onPress={() => {
            const target = entry.relatedRecord;
            if (target) { navigate(target.type === "listing" ? "Listings" : "Users"); open(target.type, target.id); }
          }} />}
          {entry.status === "Open" && <>{action("Record report action", undefined, true)}{action("Close report", "Resolved", true)}</>}
        </>}
        {events.filter(event => event.targetId === entry.id).map((event, index) =>
          <Card title={event.title} key={index}><Text style={styles.sub}>{event.reason || "Decision recorded"} · {event.at}</Text></Card>
        )}
        <Button title={`Back to ${page.toLowerCase()}`} secondary onPress={() => { setSelected(undefined); setFeedback(""); }} />
      </>}
    </> : <>
      {page === "Dashboard" && result.data && <>
        <View style={styles.row}>{metric(records.user.filter(user => user.role === "Renter").length, "Registered renters")}{metric(records.user.filter(user => user.role === "Landlord").length, "Registered landlords")}</View>
        <Card title="Landlord registrations"><Text style={styles.sub}>{count("Pending")} pending · {count("Approved")} approved · {count("Rejected")} rejected</Text><Button title="Review pending registrations" onPress={() => { navigate("Approvals"); setFilter("Pending"); }} /></Card>
        <Card title="Needs attention"><Button title={`Open reports · ${records.report.filter(item => item.status === "Open").length}`} secondary onPress={() => navigate("Reports")} /><Button title="Reported listings" secondary onPress={() => { navigate("Listings"); setFilter("Reported"); }} /></Card>
        <Card title="Recent activity"><Text style={styles.sub}>{events[0] ? events[0].title + " · " + events[0].target : "No activity yet."}</Text><Button title="View activity logs" secondary onPress={() => navigate("Activity logs")} /></Card>
      </>}
      {isList && <>
        <Field label={`Search ${page.toLowerCase()}`} value={query} onChangeText={setQuery} />
        {choices(["All", ...(page === "Approvals" ? approvalStatuses : page === "Users" ? ["Renter", "Landlord"] : page === "Listings" ? ["Reported", "Active", "Removed"] : ["Open", "Resolved"])], filter, setFilter)}
        {result.data && filtered.length === 0 && <Notice>No records match your filters.</Notice>}
        {filtered.map(item => <Card key={item.id} title={item.name} status={page === "Approvals" ? approval[item.id] : item.status}>
          <Text style={styles.sub}>{item.id} · {item.info}</Text>
          <Button title="View details" secondary onPress={() => open(type, item.id)} />
        </Card>)}
      </>}
      {page === "More" && <>
        {(["Reports", "Notifications", "Announcements", "Activity logs"] as const).map(item => <Button key={item} title={item} secondary onPress={() => navigate(item)} />)}
        <Button title="Log out" secondary onPress={logout} />
      </>}
      {page === "Notifications" && result.data && !notifications.length && <Notice>No notifications yet.</Notice>}
      {page === "Notifications" && notifications.map((item, index) => <Card key={index} title={item} />)}
      {page === "Activity logs" && <>
        <Field label="Search activity" value={query} onChangeText={setQuery} />
        {result.data && !events.length && <Notice>No activity recorded yet.</Notice>}
        {events.filter(event => matches(`${event.title} ${event.target} ${event.reason} ${event.actor} ${event.at}`)).map((event, index) => <Card title={event.title} key={index}><Text style={styles.sub}>{event.target}{"\n"}{event.actor} · {event.at}{event.reason ? "\n" + event.reason : ""}</Text></Card>)}
      </>}
      {page === "Announcements" && (compose ? review ?
        <Card title={title} status={audience}><Text style={styles.sub}>{body}</Text><Button title={busy ? "Publishing…" : "Publish announcement"} disabled={busy} onPress={publish} /><Button title="Edit message" secondary onPress={() => setReview(false)} /></Card> :
        <Card title="Create announcement">{choices(audiences, audience, setAudience)}<Field label="Title" value={title} onChangeText={setTitle} /><Field label="Message" multiline value={body} onChangeText={setBody} /><Button title="Preview announcement" disabled={!title.trim() || !body.trim()} onPress={() => setReview(true)} /><Button title="Cancel" secondary onPress={() => setCompose(false)} /></Card>
        : <>{result.data && !announcements.length && <Notice>No announcements yet.</Notice>}<Button title="Create announcement" onPress={() => { setFeedback(""); setCompose(true); }} />{announcements.map((item, index) => <Card title={item.title} status={item.audience} key={index}><Text style={styles.sub}>{item.body}</Text></Card>)}</>)}
    </>}
  </Screen>;
}

const styles = StyleSheet.create({
  brand: { color: colors.charcoal, fontWeight: "700", fontSize: 16 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  card: { backgroundColor: "white", borderRadius: 16, padding: 14, marginBottom: 12, gap: 6 },
  cardTitle: { color: colors.charcoal, fontWeight: "700", fontSize: 17, flexShrink: 1 },
  sub: { color: colors.charcoal, fontSize: 14, lineHeight: 21 },
  badge: { color: colors.charcoal, backgroundColor: "#E8E1D9", fontSize: 12, fontWeight: "600", borderRadius: 14, paddingHorizontal: 9, paddingVertical: 5 },
  metric: { flex: 1, backgroundColor: "white", padding: 14, borderRadius: 16, marginBottom: 12 },
  number: { color: colors.charcoal, fontSize: 26, fontWeight: "700" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginVertical: 12 },
  chip: { backgroundColor: "white", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  chipSelected: { backgroundColor: "#E1EAE0" },
  nav: { flexDirection: "row", gap: 2, padding: 6, borderTopWidth: 1, borderColor: "#E1E2DA", backgroundColor: "#FFFDF9" },
  tab: { flex: 1, minHeight: 56, alignItems: "center", justifyContent: "center", gap: 4, borderRadius: 12 },
  tabLabel: { fontSize: 10, color: colors.charcoal },
  tabActive: { fontWeight: "700", borderBottomWidth: 2, borderColor: "#A7553B" },
});
