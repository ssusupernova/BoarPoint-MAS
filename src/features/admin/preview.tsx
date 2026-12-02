import { useState, type ComponentProps, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Redirect, router } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { Button, Field, Heading, Notice, Screen } from "@/components/access/ui";
import { colors } from "@/constants/colors";

const tabs = ["Dashboard", "Approvals", "Users", "Listings", "More"] as const;
type Tab = (typeof tabs)[number];
type Page = Tab | "Reports" | "Notifications" | "Announcements" | "Activity logs";
type RecordType = "user" | "listing" | "report";
type Entry = { id: string; name: string; info: string; status: string; role?: string };
const tabIcons: Record<Tab, ComponentProps<typeof Feather>["name"]> = {
  Dashboard: "grid", Approvals: "check-square", Users: "users", Listings: "home", More: "more-horizontal",
};
const initial: Record<RecordType, Entry[]> = {
  user: [
    { id: "LL-024", name: "Maria Dela Cruz", info: "maria@example.com · Dapitan City", status: "Pending", role: "Landlord" },
    { id: "LL-018", name: "Ana Cruz", info: "ana@example.com · Dapitan City", status: "Active", role: "Landlord" },
    { id: "US-108", name: "Paolo Garcia", info: "paolo@example.com · Dipolog City", status: "Active", role: "Renter" },
  ],
  listing: [
    { id: "LS-018", name: "Sunny Private Room", info: "Ana Cruz · Dapitan City · ₱3,500/month", status: "Active" },
    { id: "LS-031", name: "City Studio Room", info: "Ana Cruz · Dapitan City · Misleading amenities reported", status: "Reported" },
  ],
  report: [
    { id: "RP-012", name: "Misleading listing", info: "Paolo Garcia · City Studio Room. The advertised amenities do not match the room description.", status: "Open" },
    { id: "RP-013", name: "Account conduct", info: "Ana Cruz · Paolo Garcia. The reporter flagged repeated abusive messages.", status: "Open" },
  ],
};
type Decision = { label: string; status?: string; needsReason?: boolean };
type Event = { title: string; target: string; reason: string; at: string };
const approvalStatuses = ["Pending", "Approved", "Rejected"];
const initialApproval = { "LL-024": "Pending", "LL-018": "Approved" };
const startEvent: Event = { title: "Landlord approved", target: "Ana Cruz · LL-018", reason: "", at: "Dec 2, 2026 · 9:15 AM" };
const audiences = ["All users", "Renters", "Landlords"] as const;
const metric = (number: number, label: string) => <View style={styles.metric}><Text style={styles.number}>{number}</Text><Text style={styles.sub}>{label}</Text></View>;

function Card({ title, status, children }: { title: string; status?: string; children?: ReactNode }) {
  return <View style={styles.card}>
    <View style={styles.row}><Text style={styles.cardTitle}>{title}</Text>{status && <Text style={styles.badge}>{status}</Text>}</View>
    {children}
  </View>;
}

export function AdminPreview() {
  if (!__DEV__) return <Redirect href="/auth/login" />;
  return <AdminWorkspace />;
}

function AdminWorkspace() {
  const [page, setPage] = useState<Page>("Dashboard");
  const [records, setRecords] = useState(initial);
  const [approval, setApproval] = useState<Record<string, string>>(initialApproval);
  const [events, setEvents] = useState<Event[]>([startEvent]);
  const [notifications, setNotifications] = useState(["New landlord registration · Maria Dela Cruz", "Listing report · RP-012"]);
  const [announcements, setAnnouncements] = useState<{ title: string; body: string; audience: string }[]>([]);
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
  function log(action: string, target: string, detail = "") {
    setEvents(previous => [{ title: action, target, reason: detail, at: new Date().toLocaleString() }, ...previous]);
  }
  function confirm() {
    if (!selected || !entry || !decision || (decision.needsReason && !reason.trim())) return;
    const next = decision.status;
    if (next === "Approved" || next === "Rejected") {
      setApproval(previous => ({ ...previous, [entry.id]: next }));
      setNotifications(previous => [`Landlord decision · ${entry.name} · ${next}${reason.trim() ? " · " + reason.trim() : ""}`, ...previous]);
    }
    if (next) {
      const status = next === "Approved" ? "Active" : next;
      setRecords(previous => ({ ...previous, [selected.type]: previous[selected.type].map(item => item.id === entry.id ? { ...item, status } : item) }));
    }
    log(decision.label, `${entry.name} · ${entry.id}`, reason.trim());
    setFeedback(next ? `Status updated to ${next.toLowerCase()}.` : "Action recorded.");
    setDecision(undefined);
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
  function publish() {
    if (!title.trim() || !body.trim()) return;
    setAnnouncements(previous => [{ title: title.trim(), body: body.trim(), audience }, ...previous]);
    setNotifications(previous => [`Announcement · ${title.trim()} · ${audience}`, ...previous]);
    log("Published announcement", title.trim(), audience);
    setCompose(false); setReview(false); setTitle(""); setBody(""); setAudience(audiences[0]);
    setFeedback("Announcement published in this preview.");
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
    <View style={styles.row}><Text style={styles.brand}>MAS Accommodation</Text><Text style={styles.badge}>Admin preview</Text></View>
    <Heading title={entry ? entry.name : page} subtitle={entry?.id ?? "Sample data · Changes reset when you leave the preview."} />
    {!!feedback && <Notice>{feedback}</Notice>}
    {entry && selected ? <>
      <Card title="Details" status={page === "Approvals" ? approval[entry.id] : entry.status}><Text style={styles.sub}>{entry.role ? `${entry.role} · ` : ""}{entry.info}</Text></Card>
      {decision ? <Card title={decision.label + "?"}>
        {decision.needsReason && <Field label="Reason or action taken" value={reason} onChangeText={setReason} multiline />}
        <Button title="Confirm" disabled={decision.needsReason && !reason.trim()} onPress={confirm} />
        <Button title="Cancel" secondary onPress={() => setDecision(undefined)} />
      </Card> : <>
        {selected.type === "user" && approval[entry.id] === "Pending" && <>{action("Approve registration", "Approved")}{action("Reject registration", "Rejected", true)}</>}
        {selected.type === "user" && entry.status === "Active" && <>{action("Suspend account", "Suspended", true)}{action("Deactivate account", "Deactivated", true)}</>}
        {selected.type === "user" && ["Suspended", "Deactivated"].includes(entry.status) && action("Reactivate account", "Active")}
        {selected.type === "listing" && entry.status !== "Removed" && action("Remove listing", "Removed", true)}
        {selected.type === "report" && <>
          <Button title="Review reported record" secondary onPress={() => {
            const listing = entry.id === "RP-012";
            navigate(listing ? "Listings" : "Users"); open(listing ? "listing" : "user", listing ? "LS-031" : "US-108");
          }} />
          {entry.status === "Open" && <>{action("Record report action", undefined, true)}{action("Close report", "Resolved", true)}</>}
        </>}
        {events.filter(event => event.target.endsWith(entry.id)).map((event, index) =>
          <Card title={event.title} key={index}><Text style={styles.sub}>{event.reason || "Decision recorded"} · {event.at}</Text></Card>
        )}
        <Button title={`Back to ${page.toLowerCase()}`} secondary onPress={() => { setSelected(undefined); setFeedback(""); }} />
      </>}
    </> : <>
      {page === "Dashboard" && <>
        <View style={styles.row}>{metric(records.user.filter(user => user.role === "Renter").length, "Registered renters")}{metric(records.user.filter(user => user.role === "Landlord").length, "Registered landlords")}</View>
        <Card title="Landlord registrations"><Text style={styles.sub}>{count("Pending")} pending · {count("Approved")} approved · {count("Rejected")} rejected</Text><Button title="Review pending registrations" onPress={() => { navigate("Approvals"); setFilter("Pending"); }} /></Card>
        <Card title="Needs attention"><Button title={`Open reports · ${records.report.filter(item => item.status === "Open").length}`} secondary onPress={() => navigate("Reports")} /><Button title="Reported listings" secondary onPress={() => { navigate("Listings"); setFilter("Reported"); }} /></Card>
        <Card title="Recent activity"><Text style={styles.sub}>{events[0].title} · {events[0].target}</Text><Button title="View activity logs" secondary onPress={() => navigate("Activity logs")} /></Card>
      </>}
      {isList && <>
        <Field label={`Search ${page.toLowerCase()}`} value={query} onChangeText={setQuery} />
        {choices(["All", ...(page === "Approvals" ? approvalStatuses : page === "Users" ? ["Renter", "Landlord"] : page === "Listings" ? ["Reported", "Active", "Removed"] : ["Open", "Resolved"])], filter, setFilter)}
        {filtered.length === 0 && <Notice>No records match your filters.</Notice>}
        {filtered.map(item => <Card key={item.id} title={item.name} status={page === "Approvals" ? approval[item.id] : item.status}>
          <Text style={styles.sub}>{item.id} · {item.info}</Text>
          <Button title="View details" secondary onPress={() => open(type, item.id)} />
        </Card>)}
      </>}
      {page === "More" && <>
        {(["Reports", "Notifications", "Announcements", "Activity logs"] as const).map(item => <Button key={item} title={item} secondary onPress={() => navigate(item)} />)}
        <Button title="Exit Admin preview" secondary onPress={() => router.replace("/auth/login")} />
      </>}
      {page === "Notifications" && notifications.map((item, index) => <Card key={index} title={item} />)}
      {page === "Activity logs" && <>
        <Field label="Search activity" value={query} onChangeText={setQuery} />
        {events.filter(event => matches(`${event.title} ${event.target} ${event.reason} M. Santos ${event.at}`)).map((event, index) => <Card title={event.title} key={index}><Text style={styles.sub}>{event.target}{"\n"}M. Santos · {event.at}{event.reason ? "\n" + event.reason : ""}</Text></Card>)}
      </>}
      {page === "Announcements" && (compose ? review ?
        <Card title={title} status={audience}><Text style={styles.sub}>{body}</Text><Button title="Publish preview announcement" onPress={publish} /><Button title="Edit message" secondary onPress={() => setReview(false)} /></Card> :
        <Card title="Create announcement">{choices(audiences, audience, setAudience)}<Field label="Title" value={title} onChangeText={setTitle} /><Field label="Message" multiline value={body} onChangeText={setBody} /><Button title="Preview announcement" disabled={!title.trim() || !body.trim()} onPress={() => setReview(true)} /><Button title="Cancel" secondary onPress={() => setCompose(false)} /></Card>
        : <><Button title="Create announcement" onPress={() => { setFeedback(""); setCompose(true); }} />{announcements.map((item, index) => <Card title={item.title} status={item.audience} key={index}><Text style={styles.sub}>{item.body}</Text></Card>)}</>)}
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
