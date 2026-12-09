import { HeaderActions } from "@/components/header-actions";
import { BarangayPicker } from "@/components/ui/barangay-picker";
import { colors } from "@/constants/colors";
import { useSession } from "@/features/access/session";
import { messageFor, useBackendRead } from "@/features/backend/connection";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { router, type Href } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  peso,
  renterService,
  useRenter,
  type Booking as BookingRecord,
  type NegotiationOffer,
  type NegotiationProposal,
  type Negotiation as NegotiationRecord,
  type Outcome,
  type Terms as RentalTerms,
  type Room,
} from "./state";

const green = "#607568";
const dark = "#1F2823";
const muted = "#626567";
const rust = "#B77961";
const go = (stage: string) => router.push(`/renter/${stage}` as Href);
function isIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}
function parseIsoDate(value: string) {
  if (!isIsoDate(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}
function formatDate(value: string) {
  const date = parseIsoDate(value);
  if (!date) return "";
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const year = String(date.getFullYear()).slice(-2);
  return `${month}-${day}-${year}`;
}
function toIsoDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function RoomPhoto({
  room,
  style,
}: {
  room: Room;
  style: React.ComponentProps<typeof Image>["style"];
}) {
  return room.photoUrl ? (
    <Image source={{ uri: room.photoUrl }} style={style} />
  ) : (
    <View
      style={[
        style,
        {
          backgroundColor: colors.blush,
          alignItems: "center",
          justifyContent: "center",
        },
      ]}
    >
      <Feather name="home" size={24} color={green} />
    </View>
  );
}

function Header({ back = true }: { back?: boolean }) {
  return (
    <View style={styles.header}>
      {back && (
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={styles.back}
        >
          <Feather name="arrow-left" size={27} color={dark} />
        </Pressable>
      )}
      <Image
        source={require("../../../assets/images/boardpoint-logo-transparent.png")}
        style={styles.headerLogo}
        resizeMode="contain"
        accessibilityLabel="BoardPoint logo"
      />
      <View style={styles.divider} />
      <Text style={styles.brand}>
        MAS Accommodation
      </Text>
      <HeaderActions />
    </View>
  );
}
export function RenterTabs({
  selected,
}: {
  selected: "home" | "negotiations" | "bookings" | "account";
}) {
  const items = [
    ["home", "Find a room", "home-outline", "/renter"],
    ["negotiations", "Negotiations", "handshake-outline", "/renter/history"],
    ["bookings", "Bookings", "calendar-check-outline", "/renter/booking"],
    ["account", "Account", "account-outline", "/account"],
  ] as const;
  return (
    <View style={styles.tabs} accessibilityRole="tablist">
      {items.map(([key, label, icon, route]) => (
        <Pressable
          key={key}
          accessibilityRole="tab"
          accessibilityLabel={label}
          accessibilityState={{ selected: selected === key }}
          onPress={() => router.navigate(route as Href)}
          style={styles.tab}
        >
          <MaterialCommunityIcons
            name={icon}
            color={selected === key ? rust : "#515955"}
            size={24}
          />
          <Text style={[styles.tabText, selected === key && styles.activeText]}>
            {label}
          </Text>
          {selected === key && <View style={styles.tabLine} />}
        </Pressable>
      ))}
    </View>
  );
}
function Page({
  children,
  selected = "home",
}: {
  children: React.ReactNode;
  selected?: "home" | "negotiations" | "bookings";
}) {
  return (
    <SafeAreaView style={styles.page}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
      <RenterTabs selected={selected} />
    </SafeAreaView>
  );
}
function Title({
  children,
  subtitle,
}: {
  children: React.ReactNode;
  subtitle?: string;
}) {
  return (
    <View style={styles.titleBox}>
      <Text accessibilityRole="header" style={styles.title}>
        {children}
      </Text>
      {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
    </View>
  );
}
function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: object;
}) {
  return <View style={[styles.card, style]}>{children}</View>;
}
function Pill({
  children,
  greenish = false,
}: {
  children: React.ReactNode;
  greenish?: boolean;
}) {
  return (
    <View style={[styles.pill, greenish && styles.greenPill]}>
      <Text style={[styles.pillText, greenish && { color: "#19402D" }]}>
        {children}
      </Text>
    </View>
  );
}
function Info({
  children,
  icon = "info",
}: {
  children: React.ReactNode;
  icon?: "info" | "lock";
}) {
  return (
    <View style={styles.info}>
      <Feather name={icon} color={rust} size={23} />
      <View style={styles.infoDivider} />
      <Text style={styles.infoText}>{children}</Text>
    </View>
  );
}
function Action({
  title,
  onPress,
  outline = false,
}: {
  title: string;
  onPress: () => void;
  outline?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.action, outline && styles.outline]}
    >
      <Text style={[styles.actionText, outline && styles.outlineText]}>
        {title}
      </Text>
    </Pressable>
  );
}
function Input({
  label,
  value,
  onChangeText,
  placeholder,
  suffix,
  menu,
  calendar,
  choices,
  numeric,
  row = false,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  suffix?: string;
  menu?: boolean;
  calendar?: boolean;
  choices?: string[];
  numeric?: boolean;
  row?: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <View style={[styles.inputBlock, row && styles.rowInputBlock]}>
      <Text style={styles.inputLabel}>{label}</Text>

      <View style={styles.inputOuter}>
        {menu || calendar ? (
          <Pressable
            onPress={() => setOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ expanded: open }}
            style={styles.select}
          >
            <Text
              numberOfLines={1}
              style={[styles.inputText, !value && styles.placeholderText]}
            >
              {value || placeholder
                ? calendar && value
                  ? formatDate(value)
                  : value || placeholder
                : ""}
            </Text>
            <Feather
              name={calendar ? "calendar" : "chevron-down"}
              size={19}
              color={dark}
            />
          </Pressable>
        ) : (
          <TextInput
            value={value}
            onChangeText={onChangeText}
            placeholder={placeholder}
            placeholderTextColor={muted}
            keyboardType={numeric ? "numeric" : "default"}
            style={styles.input}
            accessibilityLabel={label}
          />
        )}

        {suffix && <Text style={styles.suffix}>{suffix}</Text>}
      </View>

      {open && menu && choices && (
        <Modal
          transparent
          animationType="fade"
          onRequestClose={() => setOpen(false)}
        >
          <View style={styles.modalBackdrop}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close options"
              onPress={() => setOpen(false)}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.pickerSheet}>
              <View style={styles.pickerHeader}>
                <Text style={styles.pickerTitle}>{label}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close options"
                  onPress={() => setOpen(false)}
                  style={styles.pickerClose}
                >
                  <Feather name="x" size={21} color={dark} />
                </Pressable>
              </View>
              <ScrollView
                style={styles.optionList}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator
              >
                {choices.map((choice) => (
                  <Pressable
                    key={choice}
                    accessibilityRole="button"
                    accessibilityLabel={choice}
                    accessibilityState={{ selected: value === choice }}
                    onPress={() => {
                      onChangeText(choice);
                      setOpen(false);
                    }}
                    style={[
                      styles.option,
                      value === choice && styles.selectedOption,
                    ]}
                  >
                    <Text style={styles.inputText}>{choice}</Text>
                    {value === choice && (
                      <Feather name="check" size={17} color={green} />
                    )}
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}
      {open && calendar && (
        <CalendarModal
          value={value}
          onSelect={(date) => {
            onChangeText(date);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </View>
  );
}

function CalendarModal({
  value,
  onSelect,
  onClose,
}: {
  value: string;
  onSelect: (date: string) => void;
  onClose: () => void;
}) {
  const selectedDate = parseIsoDate(value);
  const [month, setMonth] = useState(() => {
    const initial = selectedDate ?? new Date();
    return new Date(initial.getFullYear(), initial.getMonth(), 1);
  });
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const monthName = month.toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });
  const leadingDays = new Date(year, monthIndex, 1).getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const days: (number | null)[] = [
    ...Array.from({ length: leadingDays }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];
  const today = new Date();

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.calendarBackdrop}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close calendar"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View style={[styles.pickerSheet, styles.calendarSheet]}>
          <View style={styles.pickerHeader}>
            <Text style={styles.pickerTitle}>Preferred move-in date</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close calendar"
              onPress={onClose}
              style={styles.pickerClose}
            >
              <Feather name="x" size={21} color={dark} />
            </Pressable>
          </View>
          <View style={styles.calendarMonth}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              onPress={() =>
                setMonth(
                  (current) =>
                    new Date(current.getFullYear(), current.getMonth() - 1, 1),
                )
              }
              style={styles.monthButton}
            >
              <Feather name="chevron-left" size={22} color={dark} />
            </Pressable>
            <Text style={styles.monthTitle}>{monthName}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next month"
              onPress={() =>
                setMonth(
                  (current) =>
                    new Date(current.getFullYear(), current.getMonth() + 1, 1),
                )
              }
              style={styles.monthButton}
            >
              <Feather name="chevron-right" size={22} color={dark} />
            </Pressable>
          </View>
          <View style={styles.calendarGrid}>
            {["S", "M", "T", "W", "T", "F", "S"].map((day, index) => (
              <Text key={`${day}-${index}`} style={styles.weekday}>
                {day}
              </Text>
            ))}
            {days.map((day, index) => {
              if (day === null) {
                return (
                  <View key={`empty-${index}`} style={styles.calendarDay} />
                );
              }
              const calendarDate = new Date(year, monthIndex, day);
              const isSelected =
                selectedDate?.getFullYear() === year &&
                selectedDate.getMonth() === monthIndex &&
                selectedDate.getDate() === day;
              const isToday =
                today.getFullYear() === year &&
                today.getMonth() === monthIndex &&
                today.getDate() === day;
              return (
                <Pressable
                  key={day}
                  accessibilityRole="button"
                  accessibilityLabel={calendarDate.toLocaleDateString(
                    undefined,
                    { month: "long", day: "numeric", year: "numeric" },
                  )}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => onSelect(toIsoDate(calendarDate))}
                  style={[
                    styles.calendarDay,
                    isSelected && styles.selectedCalendarDay,
                  ]}
                >
                  <Text
                    style={[
                      styles.calendarDayText,
                      isSelected && styles.selectedCalendarDayText,
                      isToday && !isSelected && styles.todayCalendarDayText,
                    ]}
                  >
                    {day}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}
function Two({ children }: { children: React.ReactNode }) {
  return <View style={styles.two}>{children}</View>;
}
function Chip({
  label,
  icon,
  active = false,
  onPress,
}: {
  label: string;
  icon: keyof typeof Feather.glyphMap;
  active?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: active }}
      style={[styles.chip, active && styles.selectedChip]}
    >
      <Feather name={icon} size={17} color={active ? "white" : dark} />
      <Text style={[styles.chipLabel, active && { color: "white" }]}>
        {label}
      </Text>
      {active && <Feather name="check" size={15} color="white" />}
    </Pressable>
  );
}
function Line({
  label,
  value,
  icon,
  terracotta = false,
}: {
  label: string;
  value: string;
  icon?: keyof typeof Feather.glyphMap;
  terracotta?: boolean;
}) {
  return (
    <View style={styles.line}>
      {icon && (
        <Feather name={icon} size={19} color={green} style={{ width: 26 }} />
      )}
      <Text style={styles.lineLabel}>{label}</Text>
      <Text style={[styles.lineValue, terracotta && { color: rust }]}>
        {value}
      </Text>
    </View>
  );
}
function NegotiableTerm({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: keyof typeof Feather.glyphMap;
}) {
  return (
    <View style={styles.termLine}>
      <Feather name={icon} size={18} color={dark} />
      <Text style={styles.termLabel}>{label}</Text>
      <Text style={styles.termValue}>{value}</Text>
      <Text style={styles.negotiable}>Negotiable</Text>
    </View>
  );
}
function RoomSummary({ room, bookingId }: { room: Room; bookingId?: string }) {
  return (
    <View style={styles.summary}>
      <RoomPhoto room={room} style={styles.summaryPhoto} />
      <View style={styles.summaryBody}>
        <Text style={styles.summaryName}>{room.name}</Text>
        <Text style={styles.summarySmall}>{room.area}</Text>
        {bookingId ? (
          <Text style={styles.summarySmall}>Booking {bookingId}</Text>
        ) : (
          <Pill greenish>{peso(room.rent)} / month</Pill>
        )}
      </View>
    </View>
  );
}
function Terms({ terms }: { terms: RentalTerms }) {
  return (
    <>
      <Line icon="database" label="Monthly rent" value={peso(terms.rent)} />
      <Line
        icon="shield"
        label="Security deposit"
        value={peso(terms.deposit)}
      />
      <Line
        icon="calendar"
        label="Lease"
        value={terms.leaseMonths + " months"}
      />
      {terms.moveIn && (
        <Line icon="calendar" label="Move-in" value={terms.moveIn} />
      )}
      {terms.inclusions && (
        <Line
          icon="droplet"
          label="Inclusions"
          value={terms.inclusions.join(" + ") || "None"}
        />
      )}
    </>
  );
}
function MatchCard({
  room,
  rank,
  onPress,
}: {
  room: Room;
  rank: number;
  onPress: () => void;
}) {
  return (
    <Card style={styles.matchCard}>
      <RoomPhoto room={room} style={styles.matchPhoto} />
      <View style={styles.rank}>
        <Text style={styles.rankText}>#{rank} match</Text>
      </View>
      <View style={styles.matchBody}>
        <View style={styles.matchRow}>
          <Text style={styles.matchName}>{room.name}</Text>
          <Text style={styles.matchRent}>
            {peso(room.rent)}
            <Text style={styles.perMonth}> / month</Text>
          </Text>
        </View>
        <Text style={styles.location}>⌖ {room.area}</Text>
        {room.propertyName && (
          <Text style={styles.location}>{room.propertyName}</Text>
        )}
        {room.suitabilityScore !== undefined && (
          <Pill>Suitability {room.suitabilityScore.toFixed(2)}%</Pill>
        )}
        <View style={styles.matchChips}>
          <Chip label={room.type} icon="home" />
          <Chip label={room.amenities[0] ?? "Room"} icon="wifi" />
        </View>
        <View style={styles.matchRow}>
          <Text style={styles.available}>▢ Available {room.available}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={onPress}
            style={styles.smallAction}
          >
            <Text style={styles.smallActionText}>View details →</Text>
          </Pressable>
        </View>
      </View>
    </Card>
  );
}

export function Requirements() {
  const { requirements: r, update } = useRenter();
  const [error, setError] = useState("");
  const toggle = (item: string) =>
    update({
      amenities: r.amenities.includes(item)
        ? r.amenities.filter((x) => x !== item)
        : [...r.amenities, item],
    });
  return (
    <Page>
      <Header back={false} />
      <Pill>Step 1 of 2 · Room requirements</Pill>
      <Title subtitle="Tell your agent what matters to you.">
        Find your next room
      </Title>
      <Card>
        <BarangayPicker
          label="Preferred barangay"
          value={r.area}
          allowAll
          onChange={(area) => update({ area })}
        />
        <Input
          label="Room type"
          value={r.type}
          onChangeText={(type) => update({ type })}
          placeholder="e.g. Shared Room"
          menu
          choices={["Private Room", "Shared Room", "Studio"]}
        />
        <Two>
          <Input
            label="Minimum rent"
            value={r.min}
            onChangeText={(min) => update({ min })}
            placeholder="e.g. 500"
            suffix="/month"
            numeric
            row
          />
          <Input
            label="Maximum Rent"
            value={r.max}
            onChangeText={(max) => update({ max })}
            placeholder="e.g. 2000"
            suffix="/month"
            numeric
            row
          />
        </Two>

        <Two>
          <Input
            row
            label="Preferred move-in date"
            value={r.date}
            onChangeText={(date) => update({ date })}
            placeholder="MM-DD-YY"
            calendar
          />
          <Input
            row
            label="Lease duration"
            value={r.months ? r.months + " months" : ""}
            onChangeText={(v) => update({ months: v.replace(/\D/g, "") })}
            placeholder="e.g. 6 months"
            menu
            choices={[
              "1 month",
              "3 months",
              "6 months",
              "9 months",
              "12 months",
              "18 months",
              "24 months",
            ]}
          />
        </Two>
        <View style={styles.rule} />
        <Text style={styles.sectionTitle}>Inclusions</Text>
        <Text style={styles.muted}>Choose required inclusions.</Text>
        <View style={styles.chips}>
          {[
            ["Wi-Fi", "wifi"],
            ["Water", "droplet"],
            ["Electricity", "zap"],
          ].map(([label, icon]) => (
            <Chip
              key={label}
              label={label}
              icon={icon as keyof typeof Feather.glyphMap}
              active={r.amenities.includes(label)}
              onPress={() => toggle(label)}
            />
          ))}
        </View>
      </Card>
      <Info>Next: set your deposit limits and priorities.</Info>
      {!!error && <Text style={styles.error}>{error}</Text>}
      <Action
        title="Continue to preferences"
        onPress={() => {
          if (
            !r.area ||
            !r.type ||
            !r.date ||
            !r.months ||
            !r.min.trim() ||
            !r.max.trim() ||
            !Number.isFinite(Number(r.min)) ||
            !Number.isFinite(Number(r.max)) ||
            Number(r.min) < 0 ||
            Number(r.max) < Number(r.min) ||
            !isIsoDate(r.date)
          ) {
            setError("Check your room requirements.");
            return;
          }
          go("preferences");
        }}
      />
    </Page>
  );
}
function Preferences() {
  const { requirements: r, update } = useRenter();
  const { user } = useSession();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Page>
      <Header />
      <Title>Your preferences</Title>
      <Pill>Step 2 of 2 · Limits & priorities</Pill>
      <Text style={styles.subtitle}>Set the boundaries for your agent.</Text>
      <Card>
        <Text style={styles.sectionTitle}>Acceptable terms</Text>
        <Input
          label="Maximum deposit"
          value={r.depositLimit}
          onChangeText={(depositLimit) => update({ depositLimit })}
          placeholder="e.g. 3000"
          numeric
        />
        <Two>
          <Input
            row
            label="Preferred rent"
            value={r.min}
            onChangeText={(min) => update({ min })}
            placeholder="e.g. 500"
            numeric
            suffix="/ month"
          />
          <Input
            row
            label="Maximum rent"
            value={r.max}
            onChangeText={(max) => update({ max })}
            placeholder="e.g. 2000"
            numeric
            suffix="/ month"
          />
        </Two>
        <Two>
          <Input
            row
            label="Minimum lease (months)"
            value={r.minLease}
            onChangeText={(minLease) => update({ minLease })}
            placeholder="e.g. 6"
            numeric
          />
          <Input
            row
            label="Maximum lease (months)"
            value={r.maxLease}
            onChangeText={(maxLease) => update({ maxLease })}
            placeholder="e.g. 12"
            numeric
          />
        </Two>
        <Input
          label="Latest acceptable move-in date"
          value={r.moveWindow}
          onChangeText={(moveWindow) => update({ moveWindow })}
          placeholder="MM-DD-YY"
          calendar
        />
      </Card>
      <Card>
        <Text style={styles.sectionTitle}>What matters most?</Text>
        <Text style={styles.muted}>Priority weights total 100%.</Text>
        {Object.entries(r.priorities).map(([name, weight]) => (
          <View key={name} style={styles.priority}>
            <Text style={styles.priorityLabel}>{name}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Decrease ${name}`}
              onPress={() => {
                const p = { ...r.priorities };
                const other = Object.keys(p).find((k) => k !== name)!;
                if (weight >= 5) {
                  p[name] -= 5;
                  p[other] += 5;
                  update({ priorities: p });
                }
              }}
              style={styles.weightButton}
            >
              <Text style={styles.weight}>−</Text>
            </Pressable>
            <View style={styles.track}>
              <View style={[styles.trackFill, { width: `${weight}%` }]} />
            </View>
            <Text style={styles.weight}>{weight}%</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Increase ${name}`}
              onPress={() => {
                const p = { ...r.priorities };
                const other = Object.keys(p).find(
                  (k) => k !== name && p[k] >= 5,
                );
                if (other && weight <= 95) {
                  p[name] += 5;
                  p[other] -= 5;
                  update({ priorities: p });
                }
              }}
              style={styles.weightButton}
            >
              <Text style={styles.weight}>+</Text>
            </Pressable>
          </View>
        ))}
      </Card>
      <Info>Your limits stay private to your agent.</Info>
      {!!error && <Text style={styles.error}>{error}</Text>}
      <Action
        title={busy ? "Saving preferences…" : "Find matching rooms"}
        onPress={async () => {
          if (busy) return;
          setError("");
          if (
            !r.depositLimit.trim() ||
            !Number.isFinite(Number(r.depositLimit)) ||
            Number(r.depositLimit) < 0 ||
            !Number.isInteger(Number(r.minLease)) ||
            !Number.isInteger(Number(r.maxLease)) ||
            Number(r.minLease) <= 0 ||
            Number(r.maxLease) < Number(r.minLease) ||
            !Number.isInteger(Number(r.months)) ||
            Number(r.months) < Number(r.minLease) ||
            Number(r.months) > Number(r.maxLease) ||
            !isIsoDate(r.date) ||
            !isIsoDate(r.moveWindow) ||
            r.moveWindow < r.date ||
            !Number.isFinite(Number(r.min)) ||
            !Number.isFinite(Number(r.max)) ||
            Number(r.min) < 0 ||
            Number(r.max) < Number(r.min) ||
            Object.values(r.priorities).reduce((a, b) => a + b, 0) !== 100
          ) {
            setError(
              "Check your rent, dates, lease limits and priority weights.",
            );
            return;
          }
          if (!user || user.role !== "renter") {
            setError("Sign in with an active renter account to continue.");
            return;
          }
          setBusy(true);
          try {
            await renterService.savePreferences(r);
            go("results");
          } catch (failure) {
            setError(messageFor(failure));
          } finally {
            setBusy(false);
          }
        }}
      />
    </Page>
  );
}
function FindRoom() {
  return (
    <Action
      title="Find a room"
      outline
      onPress={() => router.navigate("/renter")}
    />
  );
}

function RequestStatus({
  error,
  loading,
  retry,
}: {
  error: string;
  loading: boolean;
  retry: () => void;
}) {
  if (loading) return <Info>Loading…</Info>;
  return error ? (
    <>
      <Info>{error}</Info>
      <Action title="Retry" outline onPress={retry} />
    </>
  ) : null;
}

function Results() {
  const { select } = useRenter();
  const { user } = useSession();
  const load = useCallback(() => {
    if (!user || user.role !== "renter") {
      return Promise.reject(
        new Error("Sign in with a renter account to view matches."),
      );
    }
    return renterService.match(user.id);
  }, [user]);
  const result = useBackendRead(load);
  if (!result.loading && !result.error && result.data?.length === 0)
    return <OutcomeScreen outcome="no-matches" />;
  return (
    <Page>
      <Header />
      <Title>Your matches</Title>
      <RequestStatus
        error={result.error}
        loading={result.loading}
        retry={result.reload}
      />
      {!result.loading &&
        !result.error &&
        result.data?.map((room, index) => (
          <MatchCard
            key={room.id}
            room={room}
            rank={index + 1}
            onPress={() => {
              select(room);
              go("room");
            }}
          />
        ))}
      <FindRoom />
    </Page>
  );
}

function Details({ room }: { room: Room }) {
  return (
    <Page>
      <Header />
      <Title subtitle={room.area}>{room.name}</Title>
      <RoomPhoto room={room} style={styles.hero} />
      <Card>
        <Text style={styles.sectionTitle}>Rental terms</Text>
        <NegotiableTerm
          icon="database"
          label="Monthly rent"
          value={peso(room.rent)}
        />
        <NegotiableTerm
          icon="shield"
          label="Security deposit"
          value={peso(room.deposit)}
        />
        {room.lease && (
          <Line icon="calendar" label="Lease duration" value={room.lease} />
        )}
        {room.available && (
          <Line icon="log-in" label="Available from" value={room.available} />
        )}
        <Line
          icon="droplet"
          label="Inclusions"
          value={room.amenities.join(" + ") || "None"}
        />
        <Line
          icon="map-pin"
          label="Complete address"
          value={room.address || room.area}
        />
      </Card>
      <Card>
        <Text style={styles.sectionTitle}>House rules</Text>
        {room.rules?.map((rule) => (
          <Text key={rule} style={styles.ruleText}>
            • {rule}
          </Text>
        ))}
        {!!room.quietHoursStart && (
          <Text style={styles.ruleText}>
            Quiet hours start at {room.quietHoursStart}
          </Text>
        )}
        {!!room.additionalHouseRules && (
          <Text style={styles.ruleText}>{room.additionalHouseRules}</Text>
        )}
        {!room.rules?.length &&
          !room.quietHoursStart &&
          !room.additionalHouseRules && (
            <Text style={styles.ruleText}>
              No house rules specified by the provider
            </Text>
          )}
      </Card>
      <Action title="Review negotiation" onPress={() => go("review")} />
    </Page>
  );
}

function Review({ room }: { room: Room }) {
  const { setNegotiation, setOutcome } = useRenter();
  const { user } = useSession();
  const requestInFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [rent, setRent] = useState(String(room.rent));
  const [deposit, setDeposit] = useState(String(room.deposit));
  const [leaseMonths, setLeaseMonths] = useState(
    room.leaseMonths === undefined ? "" : String(room.leaseMonths),
  );
  async function start() {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setBusy(true);
    setError("");
    try {
      if (!user || user.role !== "renter") {
        throw new Error(
          "Sign in with a renter account to start a negotiation.",
        );
      }
      const proposal = parseNegotiationProposal(rent, deposit, leaseMonths);
      if (!proposal) {
        throw new Error(
          "Enter a positive rent, a non-negative deposit, and a whole-number lease duration.",
        );
      }
      const result = await renterService.start(
        room.id,
        user.id,
        proposal,
        room,
      );
      setNegotiation(result);
      setOutcome(null);
      go("negotiation");
    } catch (failure) {
      setError(messageFor(failure));
    } finally {
      requestInFlight.current = false;
      setBusy(false);
    }
  }
  return (
    <Page>
      <Header />
      <Title subtitle="Review your room and agent instructions.">
        Ready to negotiate?
      </Title>
      <Card>
        <RoomSummary room={room} />
      </Card>
      <Card>
        <Text style={styles.sectionTitle}>How negotiation works</Text>
        <Text style={styles.summarySmall}>
          The backend agent compares your offer with the provider&apos;s saved
          requirements and returns an acceptance, counteroffer, or no-agreement
          result.
        </Text>
      </Card>
      <Card>
        <Text style={styles.sectionTitle}>Your initial offer</Text>
        <Input
          label="Monthly rent"
          value={rent}
          onChangeText={setRent}
          placeholder="Enter rent"
          suffix="₱"
          numeric
        />
        <Input
          label="Security deposit"
          value={deposit}
          onChangeText={setDeposit}
          placeholder="Enter deposit"
          suffix="₱"
          numeric
        />
        <Input
          label="Lease duration"
          value={leaseMonths}
          onChangeText={setLeaseMonths}
          placeholder="Enter months"
          suffix="months"
          numeric
        />
      </Card>
      {!!error && <Info>{error}</Info>}
      <Action
        title={busy ? "Starting…" : "Start negotiation"}
        onPress={start}
      />
    </Page>
  );
}

function parseNegotiationProposal(
  rentValue: string,
  depositValue: string,
  leaseValue: string,
): NegotiationProposal | null {
  if (!rentValue.trim() || !depositValue.trim() || !leaseValue.trim()) {
    return null;
  }
  const rent = Number(rentValue);
  const deposit = Number(depositValue);
  const leaseMonths = Number(leaseValue);
  if (
    !Number.isFinite(rent) ||
    rent <= 0 ||
    !Number.isFinite(deposit) ||
    deposit < 0 ||
    !Number.isInteger(leaseMonths) ||
    leaseMonths <= 0
  ) {
    return null;
  }
  return { rent, deposit, leaseMonths };
}

function offerDecisionLabel(decision: NegotiationOffer["decision"]) {
  switch (decision) {
    case "pending":
      return "Pending";
    case "accepted":
      return "Accepted";
    case "countered":
      return "Countered";
    case "rejected":
      return "Not accepted";
    case "counteroffer":
      return "Provider counteroffer";
  }
}

function negotiationStatusLabel(status: NegotiationRecord["status"]) {
  switch (status) {
    case "active":
      return "Negotiation active";
    case "pending":
      return "Pending";
    case "countered":
      return "Provider counteroffer";
    case "agreed":
      return "Agreement reached";
    case "confirmed":
      return "Booking confirmed";
    case "cancelled":
      return "Cancelled";
    case "no-agreement":
      return "No agreement reached";
    case "validation-failed":
      return "Terms not validated";
    case "booking-conflict":
      return "Room unavailable";
  }
}

function bookingStatusLabel(status: BookingRecord["status"]) {
  switch (status) {
    case "pending":
      return "Pending";
    case "confirmed":
      return "Confirmed";
    case "rejected":
      return "Rejected";
    case "cancelled":
      return "Cancelled";
    case "completed":
      return "Completed";
  }
}

function Negotiation({ record }: { record: NegotiationRecord }) {
  const { setBooking, setNegotiation, setOutcome } = useRenter();
  const requestInFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [rent, setRent] = useState(String(record.counteroffer?.rent ?? ""));
  const [deposit, setDeposit] = useState(
    String(record.counteroffer?.deposit ?? ""),
  );
  const [leaseMonths, setLeaseMonths] = useState(
    String(record.counteroffer?.leaseMonths ?? ""),
  );

  async function respond(proposal: NegotiationProposal) {
    if (requestInFlight.current || record.status !== "countered") return;
    requestInFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const { turn } = await renterService.respond(record.id, proposal);
      const decision =
        turn.status === "agreed"
          ? "accepted"
          : turn.status === "countered"
            ? "countered"
            : turn.status === "no-agreement"
              ? "rejected"
              : null;
      if (!decision) {
        throw new Error(
          "The backend returned an unexpected negotiation result.",
        );
      }
      const offers: NegotiationOffer[] = [
        ...record.offers,
        {
          id: `${record.id}-renter-${turn.roundNumber}`,
          title: "Renter's revised offer",
          roundNumber: turn.roundNumber,
          offeredBy: "renter",
          decision,
          terms: proposal,
        },
      ];
      if (turn.providerCounteroffer) {
        offers.push({
          id: `${record.id}-provider-${turn.roundNumber}`,
          title: "Provider counteroffer",
          roundNumber: turn.roundNumber,
          offeredBy: "provider",
          decision: "counteroffer",
          terms: turn.providerCounteroffer,
        });
        setRent(String(turn.providerCounteroffer.rent));
        setDeposit(String(turn.providerCounteroffer.deposit));
        setLeaseMonths(String(turn.providerCounteroffer.leaseMonths));
      }
      setNegotiation({
        ...record,
        status: turn.status,
        roundNumber: turn.roundNumber,
        message: turn.message,
        issues: turn.issues,
        offers,
        counteroffer: turn.providerCounteroffer,
        terms: turn.agreedTerms,
      });
      setOutcome(null);
    } catch (failure) {
      setError(messageFor(failure));
    } finally {
      requestInFlight.current = false;
      setBusy(false);
    }
  }

  function submitRevisedOffer() {
    const proposal = parseNegotiationProposal(rent, deposit, leaseMonths);
    if (!proposal) {
      setError(
        "Enter a positive rent, a non-negative deposit, and a whole-number lease duration.",
      );
      return;
    }
    void respond(proposal);
  }

  function acceptCounteroffer() {
    if (record.counteroffer) {
      void respond(record.counteroffer);
    }
  }

  async function confirm() {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const { booking } = await renterService.confirm(record.id, record.room);
      setBooking(booking);
      go("confirmed");
    } catch (failure) {
      setError(messageFor(failure));
    } finally {
      requestInFlight.current = false;
      setBusy(false);
    }
  }
  return (
    <Page selected="negotiations">
      <Header />
      <Title>Negotiation</Title>
      <Card>
        <RoomSummary room={record.room} />
        <Pill greenish={record.status === "agreed"}>
          {negotiationStatusLabel(record.status)}
        </Pill>
        <Line label="Negotiation round" value={String(record.roundNumber)} />
        {!!record.message && <Info>{record.message}</Info>}
        {record.issues.map((issue, index) => (
          <Text key={`${record.id}-issue-${index}`} style={styles.ruleText}>
            {issue}
          </Text>
        ))}
        {record.terms && <Terms terms={record.terms} />}
      </Card>
      <Text style={styles.sectionTitleOutside}>Offer history</Text>
      {!record.offers.length && <Info>No offers yet.</Info>}
      {record.offers.map((offer) => (
        <Card key={offer.id}>
          <Text style={styles.sectionTitle}>{offer.title}</Text>
          <Text style={styles.summarySmall}>
            Round {offer.roundNumber} ·{" "}
            {offer.offeredBy === "renter" ? "Your offer" : "Provider offer"} ·{" "}
            {offerDecisionLabel(offer.decision)}
          </Text>
          <Terms terms={offer.terms} />
        </Card>
      ))}
      {record.status === "countered" && record.counteroffer && (
        <Card>
          <Text style={styles.sectionTitle}>Respond to the counteroffer</Text>
          <Text style={styles.summarySmall}>
            These terms were returned by the provider&apos;s negotiation agent.
          </Text>
          <Terms terms={record.counteroffer} />
          <Input
            label="Revised monthly rent"
            value={rent}
            onChangeText={setRent}
            placeholder="Enter rent"
            suffix="₱"
            numeric
          />
          <Input
            label="Revised security deposit"
            value={deposit}
            onChangeText={setDeposit}
            placeholder="Enter deposit"
            suffix="₱"
            numeric
          />
          <Input
            label="Revised lease duration"
            value={leaseMonths}
            onChangeText={setLeaseMonths}
            placeholder="Enter months"
            suffix="months"
            numeric
          />
          <Action
            title={busy ? "Submitting…" : "Accept counteroffer"}
            onPress={acceptCounteroffer}
          />
          <Action
            title={busy ? "Submitting…" : "Send revised offer"}
            outline
            onPress={submitRevisedOffer}
          />
        </Card>
      )}
      {!!error && <Info>{error}</Info>}
      {record.status === "agreed" && (
        <Action
          title={busy ? "Confirming…" : "Confirm booking"}
          onPress={confirm}
        />
      )}
    </Page>
  );
}

function BookingDetails({
  record,
  confirmed,
}: {
  record: BookingRecord;
  confirmed: boolean;
}) {
  return (
    <Page selected="bookings">
      <Header />
      <Title>{confirmed ? "Booking confirmed" : "Booking details"}</Title>
      <Card>
        <RoomSummary room={record.room} />
        <Pill greenish={record.status === "confirmed"}>
          {bookingStatusLabel(record.status)}
        </Pill>
        <Terms terms={record.terms} />
        {record.moveOutDate && (
          <Line
            label="Move-out date"
            value={formatDate(record.moveOutDate) || record.moveOutDate}
          />
        )}
      </Card>
      <Action title="View bookings" outline onPress={() => go("booking")} />
    </Page>
  );
}

function Bookings() {
  const result = useBackendRead(renterService.listBookings);
  const { setBooking } = useRenter();
  return (
    <Page selected="bookings">
      <Header />
      <Title subtitle="Your saved bookings and reservation details.">
        Bookings
      </Title>
      <RequestStatus
        error={result.error}
        loading={result.loading}
        retry={result.reload}
      />
      {!result.loading && !result.error && result.data?.length === 0 && (
        <Card>
          <Text style={styles.sectionTitle}>No bookings yet</Text>
        </Card>
      )}
      {!result.loading &&
        !result.error &&
        result.data?.map((record) => (
          <Card key={record.id}>
            <RoomSummary room={record.room} />
            <Pill greenish={record.status === "confirmed"}>
              {bookingStatusLabel(record.status)}
            </Pill>
            <Terms terms={record.terms} />
            {record.moveOutDate && (
              <Line
                label="Move-out date"
                value={formatDate(record.moveOutDate) || record.moveOutDate}
              />
            )}
            <Action
              title="View booking details"
              outline
              onPress={() => {
                setBooking(record);
                go("booking-details");
              }}
            />
          </Card>
        ))}
      <FindRoom />
    </Page>
  );
}

function History() {
  const result = useBackendRead(renterService.listNegotiations);
  const [filter, setFilter] = useState<"Active" | "Finished">("Active");
  const { setNegotiation, setOutcome } = useRenter();
  const records = result.data?.filter((record) => {
    const active = ["active", "pending", "countered", "agreed"].includes(
      record.status,
    );
    return active === (filter === "Active");
  });
  return (
    <Page selected="negotiations">
      <Header />
      <Title subtitle="Follow your agent’s offers and outcomes.">
        Your negotiations
      </Title>
      <View style={styles.segment}>
        {(["Active", "Finished"] as const).map((name) => (
          <Pressable
            key={name}
            onPress={() => setFilter(name)}
            style={[styles.segmentOption, filter === name && styles.segmentOn]}
          >
            <Text
              style={[
                styles.segmentText,
                filter === name && { color: "white" },
              ]}
            >
              {name}
            </Text>
          </Pressable>
        ))}
      </View>
      <RequestStatus
        error={result.error}
        loading={result.loading}
        retry={result.reload}
      />
      {!result.loading && !result.error && records?.length === 0 && (
        <Card>
          <Text style={styles.sectionTitle}>
            No {filter.toLowerCase()} negotiations yet
          </Text>
        </Card>
      )}
      {!result.loading &&
        !result.error &&
        records?.map((record) => (
          <Card key={record.id}>
            <RoomSummary room={record.room} />
            <Pill greenish={record.status === "agreed"}>
              {negotiationStatusLabel(record.status)}
            </Pill>
            {record.terms && <Terms terms={record.terms} />}
            <Action
              title="View negotiation"
              outline
              onPress={() => {
                setNegotiation(record);
                setOutcome(null);
                go("negotiation");
              }}
            />
          </Card>
        ))}
      <FindRoom />
    </Page>
  );
}

const outcomeCopy: Record<Outcome, { title: string; detail: string }> = {
  "no-matches": {
    title: "No matching rooms",
    detail: "No rooms meet your search requirements.",
  },
  "no-agreement": {
    title: "No agreement reached",
    detail: "The agents did not agree on rental terms.",
  },
  "validation-failed": {
    title: "Booking not confirmed",
    detail: "The rental terms did not pass final validation.",
  },
  "booking-conflict": {
    title: "Room no longer available",
    detail: "Another reservation overlaps the requested dates.",
  },
};
function OutcomeScreen({ outcome }: { outcome: Outcome }) {
  const { negotiation } = useRenter();
  const { title, detail } = outcomeCopy[outcome];
  return (
    <Page selected={outcome === "no-matches" ? "home" : "negotiations"}>
      <Header />
      <Title>{title}</Title>
      <Info>{detail}</Info>
      {outcome !== "no-matches" && negotiation && (
        <Card>
          <RoomSummary room={negotiation.room} />
        </Card>
      )}
      <FindRoom />
    </Page>
  );
}

export function RenterStage({ stage }: { stage?: string }) {
  const { selected, negotiation, booking, outcome } = useRenter();
  if (stage === "preferences") return <Preferences />;
  if (stage === "results") return <Results />;
  if (stage === "booking") return <Bookings />;
  if (stage === "history") return <History />;
  if (stage === "room" && selected) return <Details room={selected} />;
  if (stage === "review" && selected) return <Review room={selected} />;
  if (stage === "negotiation" || stage === "agreement") {
    return negotiation ? (
      <Negotiation key={negotiation.id} record={negotiation} />
    ) : (
      <History />
    );
  }
  if ((stage === "confirmed" || stage === "booking-details") && booking)
    return (
      <BookingDetails record={booking} confirmed={stage === "confirmed"} />
    );
  if (outcome && stage === outcome) return <OutcomeScreen outcome={outcome} />;
  return (
    <Page>
      <Header />
      <Title>Nothing to show yet</Title>
      <FindRoom />
    </Page>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.ivory },
  content: {
    width: "100%",
    maxWidth: 500,
    alignSelf: "center",
    paddingHorizontal: 15,
    paddingTop: 10,
    paddingBottom: 24,
    gap: 12,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
    gap: 9,
    marginBottom: 7,
  },
  back: { width: 33, justifyContent: "center" },
  headerLogo: { width: 52, height: 52 },
  divider: { width: 1, height: 26, backgroundColor: dark },
  brand: { fontSize: 16, fontWeight: "700", color: "#15191A", flex: 1, minWidth: 0 },
  role: {
    marginLeft: "auto",
    backgroundColor: "#EFE2DA",
    color: "#17402F",
    borderRadius: 20,
    paddingVertical: 5,
    paddingHorizontal: 10,
    fontSize: 13,
  },
  titleBox: { gap: 3, marginTop: 2 },
  title: {
    color: "#15191B",
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: -0.7,
  },
  subtitle: { color: muted, fontSize: 15, lineHeight: 21 },
  card: { borderRadius: 18, backgroundColor: "white", padding: 15, gap: 6 },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#171C1A",
    marginBottom: 4,
  },
  sectionTitleOutside: {
    fontSize: 19,
    fontWeight: "800",
    color: dark,
    marginTop: 6,
  },
  muted: { color: muted, fontSize: 14 },
  pill: {
    backgroundColor: "#E9D9CF",
    borderRadius: 22,
    alignSelf: "flex-start",
    paddingHorizontal: 13,
    paddingVertical: 5,
  },
  pillText: { fontSize: 13, color: "#292924" },
  greenPill: { backgroundColor: "#DDE5DB" },
  info: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 15,
    backgroundColor: "#EDDED5",
    padding: 12,
    marginTop: 5,
  },
  infoDivider: { width: 1, backgroundColor: "#A6A8A1", alignSelf: "stretch" },
  infoText: { flex: 1, color: "#252825", fontSize: 13, lineHeight: 19 },
  action: {
    backgroundColor: green,
    minHeight: 45,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 6,
    paddingHorizontal: 10,
  },
  actionText: {
    fontSize: 16,
    fontWeight: "800",
    color: "white",
    textAlign: "center",
  },
  outline: {
    borderWidth: 1,
    borderColor: green,
    backgroundColor: "transparent",
  },
  outlineText: {
    color: "#153D29",
  },
  inputBlock: {
    width: "100%",
    gap: 5,
    marginBottom: 12,
  },
  rowInputBlock: {
    flex: 1,
    minWidth: 0,
    marginBottom: 7,
  },
  inputLabel: { fontWeight: "700", color: dark, fontSize: 14 },
  inputOuter: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
    minWidth: 0,
    minHeight: 46,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: "#C9CEC7",
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
  },

  input: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    color: dark,
    paddingVertical: 12,
  },
  inputText: { color: dark, fontSize: 16, flexShrink: 1 },
  placeholderText: { color: muted },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(20, 25, 22, 0.45)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 16,
  },
  calendarBackdrop: {
    flex: 1,
    backgroundColor: "rgba(20, 25, 22, 0.45)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 16,
  },
  pickerSheet: {
    width: "100%",
    maxHeight: "75%",
    paddingTop: 12,
    paddingHorizontal: 18,
    paddingBottom: 24,
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
  },
  calendarSheet: {
    maxHeight: "90%",
    maxWidth: 430,
    borderRadius: 24,
    paddingBottom: 18,
  },
  pickerHeader: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  pickerTitle: { color: dark, fontSize: 18, fontWeight: "800", flex: 1 },
  pickerClose: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    backgroundColor: "#F1F3F0",
  },
  optionList: { maxHeight: 280 },
  option: {
    minHeight: 44,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: "#D4D8D1",
  },
  selectedOption: {
    backgroundColor: "#EDF2EC",
    borderRadius: 10,
  },
  calendarMonth: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  monthButton: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 21,
    backgroundColor: "#F1F3F0",
  },
  monthTitle: { color: dark, fontSize: 17, fontWeight: "700" },
  calendarGrid: { flexDirection: "row", flexWrap: "wrap" },
  weekday: {
    width: "14.2857%",
    height: 36,
    textAlign: "center",
    textAlignVertical: "center",
    color: muted,
    fontSize: 13,
    fontWeight: "700",
  },
  calendarDay: {
    width: "14.2857%",
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  selectedCalendarDay: {
    width: 36,
    height: 36,
    alignSelf: "center",
    borderRadius: 18,
    backgroundColor: green,
  },
  calendarDayText: { color: dark, fontSize: 15 },
  selectedCalendarDayText: { color: "#FFFFFF", fontWeight: "800" },
  todayCalendarDayText: { color: rust, fontWeight: "800" },
  select: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 0,
    minHeight: 39,
  },
  suffix: {
    fontSize: 10,
    color: muted,
    flexShrink: 0,
    marginLeft: 3,
  },
  two: {
    flexDirection: "row",
    width: "100%",
    gap: 10,
    alignItems: "flex-start",
  },
  rule: { backgroundColor: "#BFC9C1", height: 1, marginVertical: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 8 },
  chip: {
    borderColor: "#A5B1A8",
    borderWidth: 1,
    borderRadius: 20,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 7,
    backgroundColor: "#F2F0EC",
  },
  selectedChip: { backgroundColor: green },
  chipLabel: { fontSize: 12, color: dark },
  error: { color: "#A34235", fontSize: 13 },
  line: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 33,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: "#BFC9C1",
    gap: 6,
  },
  lineLabel: { color: dark, fontSize: 13, flex: 1 },
  lineValue: {
    color: dark,
    fontSize: 13,
    fontWeight: "700",
    textAlign: "right",
    flexShrink: 1,
  },
  termLine: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 37,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: "#BFC9C1",
    gap: 6,
  },
  termLabel: { flex: 1, color: dark, fontSize: 12 },
  termValue: { fontSize: 12, fontWeight: "700", color: dark },
  negotiable: {
    fontSize: 10,
    color: rust,
    backgroundColor: "#F0E6E0",
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 12,
  },
  summary: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    marginVertical: 4,
  },
  summaryPhoto: { width: "45%", height: 112, borderRadius: 12 },
  summaryBody: { flex: 1, gap: 7 },
  summaryName: { color: "#171A1D", fontSize: 18, fontWeight: "800" },
  summarySmall: { color: dark, fontSize: 13 },
  tabs: {
    flexDirection: "row",
    backgroundColor: "#FAF9F7",
    borderTopWidth: 1,
    borderTopColor: "#EEECE9",
    paddingHorizontal: 8,
    paddingTop: 7,
  },
  tab: { flex: 1, alignItems: "center", minHeight: 52, gap: 1 },
  tabText: { color: "#454742", fontSize: 11.5 },
  activeText: { color: rust, fontWeight: "700" },
  tabLine: {
    width: "72%",
    height: 3,
    borderRadius: 4,
    backgroundColor: rust,
    position: "absolute",
    bottom: 0,
  },
  priority: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 32,
  },
  priorityLabel: { width: 105, fontSize: 13, fontWeight: "700", color: dark },
  track: {
    height: 6,
    borderRadius: 8,
    backgroundColor: "#CED4CD",
    flex: 1,
    justifyContent: "center",
  },
  trackFill: { height: 6, backgroundColor: rust, borderRadius: 8 },
  weightButton: {
    minWidth: 28,
    minHeight: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  weight: { minWidth: 36, textAlign: "right", color: dark, fontSize: 13 },
  simpleHeader: {
    flexDirection: "row",
    gap: 14,
    alignItems: "center",
    minHeight: 52,
  },
  headerTitle: { fontSize: 21, fontWeight: "800", color: dark },
  searchSummary: {
    backgroundColor: "#E6D5C9",
    borderRadius: 18,
    padding: 15,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },
  searchMain: { color: dark, fontSize: 15, fontWeight: "700" },
  searchSub: { color: dark, fontSize: 14 },
  edit: { color: rust, fontSize: 15, fontWeight: "700" },
  resultsCount: { fontWeight: "800", fontSize: 17, color: dark, marginTop: 4 },
  matchCard: { padding: 3, overflow: "hidden", marginBottom: 2, gap: 0 },
  matchPhoto: { width: "100%", height: 123, borderRadius: 15 },
  rank: {
    alignSelf: "flex-start",
    marginLeft: 13,
    marginTop: -19,
    paddingVertical: 3,
    paddingHorizontal: 12,
    backgroundColor: rust,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "white",
  },
  rankText: { color: "white", fontSize: 13, fontWeight: "700" },
  matchBody: { paddingHorizontal: 12, paddingBottom: 9, gap: 5 },
  matchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  matchName: { fontSize: 17, color: dark, fontWeight: "800", flex: 1 },
  matchRent: { fontSize: 16, fontWeight: "800", color: dark },
  perMonth: { fontSize: 13, fontWeight: "400" },
  location: { color: "#606962", fontSize: 14 },
  matchChips: { flexDirection: "row", gap: 5 },
  available: { color: dark, fontSize: 12 },
  smallAction: {
    backgroundColor: green,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 12,
  },
  smallActionText: { color: "white", fontWeight: "700", fontSize: 12 },
  heroWrap: { position: "relative" },
  hero: { height: 158, width: "100%", borderRadius: 19 },
  heroBack: {
    position: "absolute",
    left: 10,
    top: 10,
    width: 39,
    height: 39,
    backgroundColor: "#FFFFFFE8",
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
  },
  roomTitle: { color: dark, fontWeight: "800", fontSize: 25 },
  roomPrice: { fontWeight: "800", fontSize: 18, color: dark },
  ruleText: { color: dark, fontSize: 14, marginTop: 3 },
  textAction: { padding: 12, alignItems: "center" },
  agentBox: {
    borderWidth: 1,
    borderColor: green,
    backgroundColor: "#DEE3DB",
    padding: 15,
    borderRadius: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 15,
  },
  progress: {
    flexDirection: "row",
    justifyContent: "space-around",
    marginVertical: 13,
  },
  progressItem: { alignItems: "center", flex: 1, gap: 5 },
  progressCircle: {
    width: 23,
    height: 23,
    borderWidth: 1,
    borderColor: "#B5BDB5",
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  progressOn: { backgroundColor: green, borderColor: green },
  progressText: { color: muted, fontSize: 12 },
  offer: { flexDirection: "row", alignItems: "center", gap: 11, marginTop: 5 },
  offerDot: {
    width: 13,
    height: 13,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: green,
  },
  offerCard: {
    borderWidth: 1,
    borderColor: "#AEB6AF",
    borderRadius: 10,
    padding: 9,
    flex: 1,
  },
  offerName: { color: dark, fontWeight: "700", fontSize: 14 },
  offerValue: { color: dark, fontSize: 13 },
  processing: { color: dark, fontSize: 14, marginVertical: 10 },
  centerBadge: {
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 6,
  },
  outcomeTitle: {
    fontSize: 26,
    fontWeight: "800",
    color: "#15191D",
    textAlign: "center",
  },
  outcomeSub: { fontSize: 14, textAlign: "center", color: muted },
  centerNote: {
    fontSize: 13,
    color: muted,
    textAlign: "center",
    marginVertical: 6,
  },
  successCircle: {
    width: 68,
    height: 68,
    borderRadius: 35,
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: green,
    marginTop: 10,
  },
  termsBanner: {
    borderRadius: 12,
    padding: 8,
    backgroundColor: "#E8D8CD",
    marginTop: 10,
  },
  check: {
    fontSize: 15,
    color: dark,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: "#BFC9C1",
  },
  segment: {
    flexDirection: "row",
    borderWidth: 1,
    borderColor: green,
    borderRadius: 20,
    overflow: "hidden",
    minHeight: 37,
  },
  segmentOption: { flex: 1, alignItems: "center", justifyContent: "center" },
  segmentOn: { backgroundColor: green },
  segmentText: { fontSize: 15, fontWeight: "700", color: "#153D29" },
});
