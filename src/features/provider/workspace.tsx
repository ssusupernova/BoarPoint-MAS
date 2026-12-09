import { HeaderActions } from "@/components/header-actions";
import { BarangayPicker } from "@/components/ui/barangay-picker";
import {
  createDapitanAddress,
  DAPITAN_CITY,
  HOUSE_RULES,
} from "@/constants/dapitan";
import { messageFor, useBackendRead } from "@/features/backend/connection";
import { Feather } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams, type Href } from "expo-router";
import React, { useState, type ReactNode } from "react";
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { providerService, useProvider, type Listing } from "./state";
import { ProviderTabs } from "./tabs";
import { Screen } from "./ui";
import { validateListing } from "./validation";

const ink = "#18191D",
  green = "#617267",
  clay = "#B77659",
  line = "#D8DAD5";
type Icon = React.ComponentProps<typeof Feather>["name"];
const icon = (name: Icon, size = 17, color = "#48594F") => (
  <Feather name={name} size={size} color={color} />
);
const currency = (n: string) =>
  n.trim() ? "₱" + Number(n).toLocaleString("en-PH") : "—";
const date = (v: string) =>
  v
    ? new Date(v + "T12:00:00").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "Select date";
const time = (v: string) => {
  if (!v) return "Select time";
  const [h, m] = v.split(":").map(Number);
  return (
    (h % 12 || 12) + ":" + String(m).padStart(2, "0") + (h < 12 ? " AM" : " PM")
  );
};
const navigate = (stage: string, id?: string) =>
  router.push(
    ("/provider/" +
      stage +
      (id ? "?id=" + encodeURIComponent(id) : "")) as Href,
  );
const bookingStatus = (status: string) =>
  status
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
function Label({
  children,
  bold = false,
  size = 13,
}: {
  children: ReactNode;
  bold?: boolean;
  size?: number;
}) {
  return (
    <Text
      style={{ color: ink, fontWeight: bold ? "700" : "400", fontSize: size }}
    >
      {children}
    </Text>
  );
}
function Badge({
  children,
  soft = false,
}: {
  children: ReactNode;
  soft?: boolean;
}) {
  return (
    <View style={[ss.badge, { backgroundColor: soft ? "#DBE2D3" : "#E8D8CD" }]}>
      <Label size={12}>{children}</Label>
    </View>
  );
}
function Card({
  children,
  title,
  tint = false,
  edit,
}: {
  children: ReactNode;
  title?: string;
  tint?: boolean;
  edit?: () => void;
}) {
  return (
    <View style={[ss.card, tint && { backgroundColor: "#EFE4DC" }]}>
      {title && (
        <View style={ss.row}>
          <View style={{ flex: 1 }}>
            <Label bold size={17}>
              {title}
            </Label>
          </View>
          {edit && (
            <Pressable onPress={edit} hitSlop={6}>
              <Text style={{ color: clay, textDecorationLine: "underline" }}>
                Edit
              </Text>
            </Pressable>
          )}
        </View>
      )}
      {children}
    </View>
  );
}
function Info({ children, i = "info" }: { children: ReactNode; i?: Icon }) {
  return (
    <View style={ss.info}>
      {icon(i, 17, clay)}
      <View
        style={{
          borderLeftWidth: 1,
          borderColor: "#CABBAF",
          paddingLeft: 10,
          flex: 1,
        }}
      >
        <Label size={12}>{children}</Label>
      </View>
    </View>
  );
}
function Button({
  text,
  press,
  outline = false,
  small = false,
}: {
  text: string;
  press: () => void;
  outline?: boolean;
  small?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={press}
      style={[
        ss.btn,
        {
          backgroundColor: outline ? "transparent" : green,
          minHeight: small ? 26 : 41,
        },
      ]}
    >
      <Text
        style={{
          color: outline ? ink : "white",
          fontSize: small ? 13 : 16,
          fontWeight: "700",
        }}
      >
        {text}
      </Text>
    </Pressable>
  );
}
function Row({ i, label, value }: { i: Icon; label: string; value?: string }) {
  return (
    <View style={ss.detail}>
      {icon(i)}
      <View style={{ flex: 1 }}>
        <Label>{label}</Label>
      </View>
      {value && <Label bold>{value}</Label>}
    </View>
  );
}
function Pair({ a, b }: { a: ReactNode; b: ReactNode }) {
  return (
    <View style={ss.row}>
      <View style={{ flex: 1, minWidth: 0 }}>{a}</View>
      <View style={{ flex: 1, minWidth: 0 }}>{b}</View>
    </View>
  );
}
function Photo({ uri, ratio = 4 }: { uri?: string; ratio?: number }) {
  return (
    <View
      style={{
        width: "100%",
        aspectRatio: ratio,
        borderRadius: 10,
        overflow: "hidden",
        backgroundColor: "#E4E6E0",
      }}
    >
      {uri ? (
        <Image
          source={{ uri }}
          resizeMode="cover"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: "100%",
            height: "100%",
          }}
        />
      ) : (
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
        >
          {icon("image", 24)}
        </View>
      )}
    </View>
  );
}
function CoverPicker({
  uri,
  onChange,
}: {
  uri?: string;
  onChange: (uri?: string) => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function pick() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.85,
      });
      if (!result.canceled && result.assets[0]?.uri)
        onChange(result.assets[0].uri);
    } catch {
      setError("Could not open that photo. Try choosing another image.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={{ gap: 6, marginTop: 6 }}>
      <Label bold>Listing cover photo</Label>
      {uri && <Photo uri={uri} />}
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={pick}
        style={{
          alignItems: "center",
          justifyContent: "center",
          gap: 5,
          borderStyle: "dashed",
          borderWidth: 1,
          borderColor: green,
          borderRadius: 9,
          padding: 12,
        }}
      >
        {icon("image")}
        <Label>
          {busy
            ? "Opening photos…"
            : uri
              ? "Change photo"
              : "Choose cover photo"}
        </Label>
      </Pressable>
      {uri && (
        <Button
          small
          outline
          text="Remove photo"
          press={() => onChange(undefined)}
        />
      )}
      {!!error && <Info>{error}</Info>}
    </View>
  );
}
function Field({
  label,
  value,
  set,
  choices,
  display,
  multi = false,
  number = false,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  choices?: string[];
  display?: (v: string) => string;
  multi?: boolean;
  number?: boolean;
}) {
  const [open, show] = useState(false);
  const [focused, focus] = useState(false);
  return (
    <View style={{ gap: 3, marginVertical: 2 }}>
      <Label bold size={13}>
        {label}
      </Label>
      {choices ? (
        <>
          <Pressable style={[ss.input, ss.row]} onPress={() => show(true)}>
            <View style={{ flex: 1 }}>
              <Label>{display ? display(value) : value}</Label>
            </View>
            {icon("chevron-down", 14)}
          </Pressable>
          <Modal transparent visible={open} onRequestClose={() => show(false)}>
            <View style={ss.shade}>
              <View style={ss.sheet}>
                <Label bold size={18}>
                  {label}
                </Label>
                <ScrollView>
                  {choices.map((v) => (
                    <Pressable
                      key={v}
                      style={ss.detail}
                      onPress={() => {
                        set(v);
                        show(false);
                      }}
                    >
                      <Label>{display ? display(v) : v}</Label>
                      {value === v && icon("check")}
                    </Pressable>
                  ))}
                </ScrollView>
                <Button text="Close" outline press={() => show(false)} />
              </View>
            </View>
          </Modal>
        </>
      ) : (
        <TextInput
          accessibilityLabel={label}
          multiline={multi}
          placeholder={label === "Address" ? "Street / barangay" : undefined}
          keyboardType={number ? "numeric" : "default"}
          value={display && !focused && value ? display(value) : value}
          onFocus={() => focus(true)}
          onBlur={() => focus(false)}
          onChangeText={set}
          style={[
            ss.input,
            multi && { minHeight: 54, textAlignVertical: "top" },
          ]}
        />
      )}
    </View>
  );
}
function DateField({
  label,
  value,
  set,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
}) {
  const [open, show] = useState(false);
  const [month, M] = useState(
    value ? new Date(value + "T12:00:00") : new Date(),
  );
  const y = month.getFullYear(),
    m = month.getMonth();
  return (
    <View style={{ gap: 3, marginVertical: 2 }}>
      <Label bold size={13}>
        {label}
      </Label>
      <Pressable
        style={[ss.input, ss.row]}
        onPress={() => {
          M(value ? new Date(value + "T12:00:00") : new Date());
          show(true);
        }}
      >
        <View style={{ flex: 1 }}>
          <Label>{date(value)}</Label>
        </View>
        {icon("calendar", 13)}
      </Pressable>
      <Modal visible={open} transparent onRequestClose={() => show(false)}>
        <View style={ss.shade}>
          <View style={ss.sheet}>
            <View style={ss.row}>
              <Button text="‹" outline press={() => M(new Date(y, m - 1, 1))} />
              <View style={{ flex: 1, alignItems: "center" }}>
                <Label bold>
                  {month.toLocaleDateString("en-US", {
                    month: "long",
                    year: "numeric",
                  })}
                </Label>
              </View>
              <Button text="›" outline press={() => M(new Date(y, m + 1, 1))} />
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
              {Array.from(
                {
                  length:
                    new Date(y, m, 1).getDay() +
                    new Date(y, m + 1, 0).getDate(),
                },
                (_, i) => {
                  const day = i - new Date(y, m, 1).getDay() + 1;
                  return (
                    <Pressable
                      key={i}
                      disabled={day < 1}
                      style={{
                        width: "14.28%",
                        paddingVertical: 12,
                        alignItems: "center",
                      }}
                      onPress={() => {
                        set(
                          [
                            y,
                            String(m + 1).padStart(2, "0"),
                            String(day).padStart(2, "0"),
                          ].join("-"),
                        );
                        show(false);
                      }}
                    >
                      <Label>{day > 0 ? day : ""}</Label>
                    </Pressable>
                  );
                },
              )}
            </View>
            <Button text="Close" outline press={() => show(false)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}
function Weight({
  label,
  value,
  set,
  i,
}: {
  label: string;
  value: number;
  set: (n: number) => void;
  i: Icon;
}) {
  const [w, W] = useState(1);
  const [origin, O] = useState(0);
  const adjust = (x: number) =>
    set(Math.max(0, Math.min(100, Math.round(((x / w) * 100) / 5) * 5)));
  return (
    <View style={ss.detail}>
      {icon(i)}
      <View style={{ width: 88 }}>
        <Label size={12}>{label}</Label>
      </View>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min: 0, max: 100, now: value }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) =>
          set(
            Math.max(
              0,
              Math.min(
                100,
                value + (e.nativeEvent.actionName === "increment" ? 5 : -5),
              ),
            ),
          )
        }
        onLayout={(e) => W(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => {
          O(e.nativeEvent.pageX - e.nativeEvent.locationX);
          adjust(e.nativeEvent.locationX);
        }}
        onResponderMove={(e) => adjust(e.nativeEvent.pageX - origin)}
        style={{ flex: 1, height: 25, justifyContent: "center" }}
      >
        <View
          pointerEvents="none"
          style={{ height: 5, backgroundColor: line, borderRadius: 5 }}
        >
          <View
            style={{
              width: (value + "%") as `${number}%`,
              height: 5,
              backgroundColor: clay,
            }}
          />
          <View
            style={{
              position: "absolute",
              left: (value + "%") as `${number}%`,
              top: -4,
              marginLeft: -6,
              width: 13,
              height: 13,
              borderRadius: 8,
              backgroundColor: "white",
              borderColor: clay,
              borderWidth: 2,
            }}
          />
        </View>
      </View>
      <Label bold>{value}%</Label>
    </View>
  );
}
const terms = ["Monthly rent", "Security deposit", "Lease duration"];
const icons: Icon[] = ["database", "shield", "calendar"];
export function ProviderWorkspace({ stage }: { stage: string }) {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const {
    listings,
    loading,
    error: listingError,
    reload,
    draft,
    update,
    start,
    save,
  } = useProvider();
  const [error, E] = useState("");
  const [finished, F] = useState(false);
  const [saving, setSaving] = useState(false);
  const negotiationRead = useBackendRead(
    providerService.listNegotiations,
    stage === "negotiations" || stage === "negotiation",
  );
  const bookingRead = useBackendRead(
    providerService.listBookings,
    stage === "bookings" || stage === "booking",
  );
  const visibleNegotiations = negotiationRead.data?.filter(
    (item) => (!id || id === item.listingId) && item.finished === finished,
  );
  const visibleBookings = bookingRead.data?.filter(
    (item) => !id || item.listingId === id,
  );
  const negotiation = negotiationRead.data?.find((item) => item.id === id);
  const booking = bookingRead.data?.find((item) => item.id === id);
  const listing = listings.find((item) => item.id === id);
  const d = stage === "listing" ? (listing ?? draft) : draft;
  const title: Record<string, string> = {
    listings: "Your listings",
    add: "Add a listing",
    terms: "Rental terms",
    agent: "Agent settings",
    review: "Review your listing",
    listing: "Listing details",
    negotiations: "Negotiations",
    bookings: "Bookings",
    negotiation: "Negotiation details",
    booking: "Booking details",
  };
  const subtitle: Record<string, string> = {
    listings: "Manage your rooms and rental terms.",
    add: "Step 1 of 3 · Room information",
    terms: "Step 2 of 3 · Terms & availability",
    agent: "Step 3 of 3 · Private limits",
    review: "Check the details before saving.",
    negotiations: "Your agent handles offers for your rooms.",
    bookings: "Bookings associated with your properties.",
  };
  const field = (
    k: keyof Listing,
    label: string,
    choices?: string[],
    display?: (v: string) => string,
  ) => (
    <Field
      label={label}
      value={String(d[k])}
      set={(v) => update({ [k]: v })}
      choices={choices}
      display={display}
      multi={
        k === "description" ||
        k === "roomDescription" ||
        k === "additionalHouseRules"
      }
      number={display === currency}
    />
  );
  const day = (k: keyof Listing, label: string) => (
    <DateField
      label={label}
      value={String(d[k])}
      set={(v) => update({ [k]: v })}
    />
  );
  const months = Array.from({ length: 36 }, (_, i) => String(i + 1));
  const lease = (v: string) => v + " months";
  const included = d.inclusions.join(" + ") || "None";
  const toggleHouseRule = (rule: string) =>
    update({
      houseRules: d.houseRules.includes(rule)
        ? d.houseRules.filter((selected) => selected !== rule)
        : [...d.houseRules, rule],
    });
  const limits = (
    <>
      <Row i="database" label="Rent floor" value={currency(d.minRent)} />
      <Row i="shield" label="Deposit floor" value={currency(d.minDeposit)} />
      <Row
        i="calendar"
        label="Lease range"
        value={d.minLease + "–" + lease(d.maxLease)}
      />
      <Row
        i="calendar"
        label="Move-in window"
        value={
          date(d.availableFrom).replace(/, .*/, "") + "–" + date(d.moveUntil)
        }
      />
    </>
  );
  const next = async () => {
    if (saving) return;
    const err = validateListing(d, stage);
    E(err);
    if (err) return;
    if (stage === "review") {
      setSaving(true);
      try {
        const key = await save();
        router.replace(
          ("/provider/listing?id=" + encodeURIComponent(key)) as Href,
        );
      } catch (failure) {
        E(messageFor(failure));
      } finally {
        setSaving(false);
      }
    } else navigate({ add: "terms", terms: "agent", agent: "review" }[stage]!);
  };
  const wizard = ["add", "terms", "agent", "review"].includes(stage);
  return (
    <Screen
      footer={
        <ProviderTabs
          selected={
            stage.startsWith("book")
              ? "bookings"
              : stage.startsWith("negotiation")
                ? "negotiations"
                : "listings"
          }
        />
      }
    >
      <View style={{ gap: 9 }}>
        <View style={ss.row}>
          {(wizard || stage === "listing") && (
            <Pressable
              hitSlop={8}
              accessibilityLabel="Back"
              onPress={() =>
                router.canGoBack()
                  ? router.back()
                  : router.replace("/provider" as Href)
              }
            >
              {icon("arrow-left", 22)}
            </Pressable>
          )}
          <Image
            source={require("../../../assets/images/boardpoint-logo-transparent.png")}
            style={{ width: 52, height: 52 }}
            resizeMode="contain"
          />
          <View style={{ flex: 1, minWidth: 0, borderLeftWidth: 1, paddingLeft: 8 }}>
            <Label bold>MAS Accommodation</Label>
          </View>
          <HeaderActions />
        </View>
        <View style={ss.row}>
          <View style={{ flex: 1 }}>
            <Label bold size={27}>
              {title[stage]}
            </Label>
          </View>
        </View>
        {subtitle[stage] &&
          (wizard && stage !== "review" ? (
            <Badge>{subtitle[stage]}</Badge>
          ) : (
            <Label>{subtitle[stage]}</Label>
          ))}
        {stage === "listings" && (
          <>
            <Button
              text="＋  Add listing"
              press={() => {
                start();
                navigate("add");
              }}
            />
            {loading && <Info>Loading listings…</Info>}
            {!loading && listingError && (
              <>
                <Info>{listingError}</Info>
                <Button text="Retry" outline press={reload} />
              </>
            )}
            {!loading && !listingError && !listings.length && (
              <Info>No listings yet.</Info>
            )}
            {listings.map((l) => (
              <Card key={l.id}>
                <Photo uri={l.coverUri} />
                <Label bold size={16}>
                  {l.name}
                </Label>
                <Label size={12}>
                  {l.roomName} · {l.area} · {l.type}
                </Label>
                <View style={ss.row}>
                  <View style={{ flex: 1 }}>
                    <Label bold>{currency(l.rent)} / month</Label>
                  </View>
                  <View style={ss.row}>
                    <Badge soft>{l.verificationStatus ?? "Pending"}</Badge>
                    <Badge>{l.availabilityStatus}</Badge>
                  </View>
                </View>
                <Button
                  text="View listing"
                  small
                  outline
                  press={() => navigate("listing", l.id)}
                />
              </Card>
            ))}
          </>
        )}
        {stage === "add" && (
          <>
            <Label>Start with the details renters will see.</Label>
            <Card>
              {field("name", "Property name")}
              {field("roomName", "Room name")}
              <Pair
                a={field("type", "Room type", [
                  "Private room",
                  "Shared room",
                  "Studio",
                ])}
                b={
                  <BarangayPicker
                    label="Barangay"
                    value={d.area}
                    onChange={(area) =>
                      update({
                        area,
                        address: createDapitanAddress(
                          area,
                          d.specificLocation,
                        ),
                      })
                    }
                  />
                }
              />
              <Label size={12}>City: {DAPITAN_CITY} (fixed)</Label>
              <Field
                label="Street, purok, or landmark (optional)"
                value={d.specificLocation}
                set={(specificLocation) =>
                  update({
                    specificLocation,
                    address: createDapitanAddress(d.area, specificLocation),
                  })
                }
              />
              <Label size={12}>
                Complete address:{" "}
                {d.address || createDapitanAddress(d.area, d.specificLocation)}
              </Label>
              {field("description", "Property description")}
              {field("roomDescription", "Room description")}
              <CoverPicker
                uri={d.coverUri}
                onChange={(coverUri) => update({ coverUri })}
              />
            </Card>
            <Card title="Inclusions">
              <Label size={12}>Select what’s included in the rent.</Label>
              <View style={ss.row}>
                {["Wi-Fi", "Water", "Electricity"].map((v, i) => {
                  const on = d.inclusions.includes(v);
                  return (
                    <Pressable
                      key={v}
                      style={[
                        ss.choice,
                        { backgroundColor: on ? "#9CA69A" : "white" },
                      ]}
                      onPress={() =>
                        update({
                          inclusions: on
                            ? d.inclusions.filter((x) => x !== v)
                            : [...d.inclusions, v],
                        })
                      }
                    >
                      {icon(
                        (["wifi", "droplet", "zap"] as const)[i],
                        14,
                        on ? "white" : ink,
                      )}
                      <Text style={{ fontSize: 12, color: on ? "white" : ink }}>
                        {v}
                        {on ? " ✓" : ""}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </Card>
            <Card title="House rules">
              <View style={ss.ruleOptions}>
                {HOUSE_RULES.map((rule) => {
                  const selected = d.houseRules.includes(rule);
                  return (
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                      key={rule}
                      onPress={() => toggleHouseRule(rule)}
                      style={ss.ruleOption}
                    >
                      {icon(selected ? "check-square" : "square", 15)}
                      <Label size={12}>{rule}</Label>
                    </Pressable>
                  );
                })}
              </View>
              {field(
                "quietHoursStart",
                "Quiet hours start",
                Array.from(
                  { length: 48 },
                  (_, i) =>
                    String(Math.floor(i / 2)).padStart(2, "0") +
                    ":" +
                    (i % 2 ? "30" : "00"),
                ),
                time,
              )}
              {!!d.quietHoursStart && (
                <Button
                  small
                  outline
                  text="Clear quiet hours"
                  press={() => update({ quietHoursStart: "" })}
                />
              )}
              {field("additionalHouseRules", "Additional house rules (optional)")}
            </Card>
            <Info>
              Next: availability and rental terms. Private agent settings follow
              in step 3.
            </Info>
          </>
        )}
        {stage === "terms" && (
          <>
            <Card title="Listed terms">
              <Pair
                a={field("rent", "Monthly rent", undefined, currency)}
                b={field("deposit", "Security deposit", undefined, currency)}
              />
              <Pair
                a={field("lease", "Preferred lease", months, lease)}
                b={day("availableFrom", "Available from")}
              />
              {day("availableUntil", "Available until (optional)")}
            </Card>
            <Card title="What can be negotiated?">
              {terms.map((v, i) => (
                <View key={v} style={ss.detail}>
                  {icon(icons[i])}
                  <View style={{ flex: 1 }}>
                    <Label>{v}</Label>
                  </View>
                  <Switch
                    accessibilityLabel={v}
                    value={d.negotiable.includes(v)}
                    onValueChange={(on) =>
                      update({
                        negotiable: on
                          ? [...d.negotiable, v]
                          : d.negotiable.filter((x) => x !== v),
                      })
                    }
                  />
                </View>
              ))}
              <Label size={12}>{included} included.</Label>
            </Card>
            <Info>Set your private limits in the next step.</Info>
          </>
        )}
        {stage === "agent" && (
          <>
            <Info i="lock">
              Private to you and authorized agent processing. Not shown to
              renters.
            </Info>
            <Card title="Negotiation boundaries">
              {field("minRent", "Minimum monthly rent", undefined, currency)}
              {field("minDeposit", "Minimum deposit", undefined, currency)}
              <Pair
                a={field("minLease", "Minimum lease", months, lease)}
                b={field("maxLease", "Maximum lease", months, lease)}
              />
              {day("moveUntil", "Last move-in date (optional)")}
              <Info>The agent stays within these limits.</Info>
            </Card>
            <Card title="Preference priorities">
              <Label size={12}>
                Weights total {d.weights.reduce((a, v) => a + Number(v), 0)}%
              </Label>
              {["Monthly rent", "Deposit", "Lease duration"].map((v, i) => (
                <Weight
                  key={v}
                  label={v}
                  i={icons[i]}
                  value={Number(d.weights[i])}
                  set={(n) =>
                    update({
                      weights: d.weights.map((w, j) =>
                        j === i ? String(n) : w,
                      ),
                    })
                  }
                />
              ))}
              <Info>
                Other strategy parameters use the configured defaults.
              </Info>
            </Card>
          </>
        )}
        {stage === "review" && (
          <>
            <Card
              title="Room information"
              edit={() => {
                start(d);
                navigate("add");
              }}
            >
              {d.coverUri && <Photo uri={d.coverUri} />}
              <Row i="home" label={d.name} value="Property" />
              <Row i="key" label={d.roomName} value={d.type} />
              <Label>{d.area}</Label>
              <Row i="wifi" label={included + " included"} />
            </Card>
            <Card title="Public rental terms" edit={() => navigate("terms")}>
              <Row i="database" label="Monthly rent" value={currency(d.rent)} />
              <Row i="shield" label="Deposit" value={currency(d.deposit)} />
              <Row
                i="calendar"
                label="Preferred lease"
                value={lease(d.lease)}
              />
              <Row
                i="calendar"
                label="Available"
                value={date(d.availableFrom) + "–" + date(d.availableUntil)}
              />
              <Info>{d.negotiable.join(", ") || "No terms"} negotiable.</Info>
            </Card>
            <Card
              tint
              title="Private agent settings"
              edit={() => navigate("agent")}
            >
              {limits}
              <Info>These limits are not part of the public listing.</Info>
            </Card>
            <Info>Review your listing details before saving.</Info>
          </>
        )}
        {wizard && (
          <>
            {!!error && <Info>{error}</Info>}
            <Button
              text={
                {
                  add: "Continue to rental terms",
                  terms: "Continue to agent settings",
                  agent: "Review listing",
                  review: saving ? "Saving…" : "Save listing",
                }[stage]!
              }
              press={next}
            />
          </>
        )}
        {stage === "listing" && !listing && (
          <Info>
            {loading
              ? "Loading listing…"
              : listingError || "Listing not found."}
          </Info>
        )}
        {stage === "listing" && listing && (
          <>
            <Pair
              a={<Photo uri={d.coverUri} ratio={1.4} />}
              b={
                <>
                  <Label bold size={18}>
                    {d.name}
                  </Label>
                  <Row i="map-pin" label={d.area + " · " + d.type} />
                  <Badge soft>{date(d.availableFrom)}</Badge>
                </>
              }
            />
            <Card
              title="Public listing terms"
              edit={() => {
                start(d);
                navigate("add");
              }}
            >
              <Row
                i="database"
                label="Listed rent"
                value={currency(d.rent) + " / month"}
              />
              <Row
                i="shield"
                label="Listed deposit"
                value={currency(d.deposit)}
              />
              <Row
                i="calendar"
                label="Preferred lease"
                value={lease(d.lease)}
              />
              <Row i="droplet" label="Inclusions" value={included} />
            </Card>
            <Info>
              Property verification: {d.verificationStatus ?? "Pending"} · Room{" "}
              {d.isActive ? "active" : "inactive"} · Availability{" "}
              {d.availabilityStatus}.
            </Info>

            <Card tint title="Private agent limits">
              {limits}
            </Card>
            <Label size={12}>
              Visible only to you and authorized processing.
            </Label>
            <Info>Existing bookings keep their agreed terms.</Info>
            <Button
              text="View negotiations"
              press={() => navigate("negotiations", d.id)}
            />
            <Button
              text="View bookings"
              outline
              press={() => navigate("bookings", d.id)}
            />
          </>
        )}
        {(stage === "negotiations" || stage === "negotiation") && (
          <>
            {negotiationRead.loading && <Info>Loading negotiations…</Info>}
            {!!negotiationRead.error && (
              <>
                <Info>{negotiationRead.error}</Info>
                <Button text="Retry" outline press={negotiationRead.reload} />
              </>
            )}
            {stage === "negotiations" && (
              <>
                <View style={ss.segment}>
                  {["Active", "Finished"].map((label, index) => (
                    <Pressable
                      key={label}
                      accessibilityRole="button"
                      accessibilityState={{
                        selected: finished === Boolean(index),
                      }}
                      onPress={() => F(Boolean(index))}
                      style={[
                        ss.segmentItem,
                        finished === Boolean(index) && {
                          backgroundColor: green,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: finished === Boolean(index) ? "white" : ink,
                        }}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                {!negotiationRead.loading &&
                  !negotiationRead.error &&
                  !visibleNegotiations?.length && (
                    <Info>
                      No {finished ? "finished" : "active"} negotiations yet.
                    </Info>
                  )}
                {visibleNegotiations?.map((item) => (
                  <Card title={item.roomName} key={item.id}>
                    <Badge>{bookingStatus(item.status)}</Badge>
                    <Row i="home" label="Property" value={item.propertyName} />
                    <Row i="user" label="Renter" value={item.renterName} />
                    <Row
                      i="layers"
                      label="Persisted offer rounds"
                      value={String(item.roundNumber)}
                    />
                    <Button
                      text="View negotiation"
                      outline
                      press={() => navigate("negotiation", item.id)}
                    />
                  </Card>
                ))}
              </>
            )}
            {stage === "negotiation" && negotiation && (
              <Card title={negotiation.roomName}>
                <Badge>{bookingStatus(negotiation.status)}</Badge>
                <Row
                  i="home"
                  label="Property"
                  value={negotiation.propertyName}
                />
                <Row i="map-pin" label="Area" value={negotiation.area} />
                <Row i="map" label="Address" value={negotiation.address} />
                <Row
                  i="home"
                  label="Room type"
                  value={bookingStatus(negotiation.roomType)}
                />
                <Label bold size={15}>
                  Listed room terms
                </Label>
                <Row
                  i="dollar-sign"
                  label="Monthly rent"
                  value={currency(String(negotiation.roomRent))}
                />
                <Row
                  i="credit-card"
                  label="Security deposit"
                  value={currency(String(negotiation.roomDeposit))}
                />
                <Row
                  i="clock"
                  label="Lease duration"
                  value={`${negotiation.roomLeaseMonths} months`}
                />
                <Row i="user" label="Renter" value={negotiation.renterName} />
                <Row
                  i="mail"
                  label="Renter email"
                  value={negotiation.renterEmail}
                />
                {negotiation.renterPhone && (
                  <Row
                    i="phone"
                    label="Renter phone"
                    value={negotiation.renterPhone}
                  />
                )}
                <Row
                  i="layers"
                  label="Negotiation round"
                  value={String(negotiation.roundNumber)}
                />
                {negotiation.startedAt && (
                  <Row
                    i="calendar"
                    label="Started"
                    value={new Date(negotiation.startedAt).toLocaleDateString()}
                  />
                )}
                {negotiation.completedAt && (
                  <Row
                    i="check-circle"
                    label="Completed"
                    value={new Date(
                      negotiation.completedAt,
                    ).toLocaleDateString()}
                  />
                )}
                {negotiation.agreedTerms && (
                  <>
                    <Label bold size={15}>
                      Agreed terms
                    </Label>
                    <Row
                      i="dollar-sign"
                      label="Monthly rent"
                      value={currency(String(negotiation.agreedTerms.rent))}
                    />
                    <Row
                      i="credit-card"
                      label="Security deposit"
                      value={currency(String(negotiation.agreedTerms.deposit))}
                    />
                    <Row
                      i="clock"
                      label="Lease duration"
                      value={`${negotiation.agreedTerms.leaseMonths} months`}
                    />
                  </>
                )}
                <Label bold size={15}>
                  Persisted offer history
                </Label>
                {negotiation.offers.map((offer) => (
                  <View key={offer.id} style={ss.detail}>
                    <View style={{ flex: 1 }}>
                      <Label bold>
                        Round {offer.roundNumber} ·{" "}
                        {bookingStatus(offer.offeredBy)}
                      </Label>
                      <Label size={12}>{bookingStatus(offer.decision)}</Label>
                      <Label size={12}>
                        Rent {currency(String(offer.rent))} · Deposit{" "}
                        {currency(String(offer.deposit))} · {offer.leaseMonths}{" "}
                        months
                      </Label>
                    </View>
                  </View>
                ))}
                {!negotiation.offers.length && (
                  <Info>
                    No persisted offers are available for this negotiation.
                  </Info>
                )}
              </Card>
            )}
            {stage === "negotiation" &&
              !negotiationRead.loading &&
              !negotiationRead.error &&
              !negotiation && <Info>Negotiation not found.</Info>}
          </>
        )}
        {(stage === "bookings" || stage === "booking") && (
          <>
            {bookingRead.loading && <Info>Loading bookings…</Info>}
            {!!bookingRead.error && (
              <>
                <Info>{bookingRead.error}</Info>
                <Button text="Retry" outline press={bookingRead.reload} />
              </>
            )}
            {stage === "bookings" && (
              <>
                {!bookingRead.loading &&
                  !bookingRead.error &&
                  !visibleBookings?.length && <Info>No bookings yet.</Info>}
                {visibleBookings?.map((item) => (
                  <Card title={item.roomName} key={item.id}>
                    <Badge>{bookingStatus(item.status)}</Badge>
                    <Row i="home" label="Property" value={item.propertyName} />
                    <Row i="calendar" label="Move-in" value={item.moveIn} />
                    <Button
                      text="View booking"
                      outline
                      press={() => navigate("booking", item.id)}
                    />
                  </Card>
                ))}
              </>
            )}
            {stage === "booking" && booking && (
              <Card title={booking.roomName}>
                <Badge>{bookingStatus(booking.status)}</Badge>
                <Row i="home" label="Property" value={booking.propertyName} />
                <Row i="key" label="Room type" value={booking.roomType} />
                <Row
                  i="map-pin"
                  label="Address"
                  value={booking.propertyAddress}
                />
                <Row i="map-pin" label="Area" value={booking.area} />
                <Row i="user" label="Renter" value={booking.renter} />
                <Row
                  i="mail"
                  label="Renter email"
                  value={booking.renterEmail}
                />
                {booking.renterPhone && (
                  <Row
                    i="phone"
                    label="Renter phone"
                    value={booking.renterPhone}
                  />
                )}
                <Row i="database" label="Monthly rent" value={booking.rent} />
                <Row i="shield" label="Deposit" value={booking.deposit} />
                <Row i="calendar" label="Lease" value={booking.lease} />
                <Row i="calendar" label="Move-in" value={booking.moveIn} />
                {booking.moveOut && (
                  <Row i="calendar" label="Move-out" value={booking.moveOut} />
                )}
                <Row
                  i="droplet"
                  label="Inclusions"
                  value={booking.inclusions}
                />
              </Card>
            )}
            {stage === "booking" &&
              !bookingRead.loading &&
              !bookingRead.error &&
              !booking && <Info>Booking not found.</Info>}
          </>
        )}
      </View>
    </Screen>
  );
}
const ss = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  card: { backgroundColor: "white", padding: 10, borderRadius: 12, gap: 5 },
  detail: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: line,
  },
  info: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 9,
    borderRadius: 10,
    backgroundColor: "#EBE0D8",
  },
  badge: {
    alignSelf: "flex-start",
    borderRadius: 15,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  btn: {
    borderWidth: 1,
    borderColor: green,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  input: {
    color: ink,
    borderWidth: 1,
    borderColor: "#9BA89C",
    borderRadius: 7,
    minHeight: 30,
    paddingHorizontal: 9,
    paddingVertical: 4,
    fontSize: 14,
    justifyContent: "space-between",
  },
  shade: {
    flex: 1,
    justifyContent: "center",
    padding: 30,
    backgroundColor: "#0005",
  },
  sheet: {
    backgroundColor: "white",
    borderRadius: 16,
    padding: 16,
    gap: 10,
    maxHeight: "80%",
  },
  choice: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderColor: "#A7B1A8",
    borderRadius: 18,
    paddingVertical: 6,
  },
  ruleOptions: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  ruleOption: {
    width: "48%",
    minHeight: 32,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  segment: {
    flexDirection: "row",
    borderWidth: 1,
    borderColor: green,
    borderRadius: 18,
    overflow: "hidden",
  },
  segmentItem: { flex: 1, alignItems: "center", padding: 6 },
});
