import { colors } from "@/constants/colors";
import {
  ALL_DAPITAN_BARANGAYS,
  DAPITAN_BARANGAYS,
} from "@/constants/dapitan";
import { Feather } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

export function BarangayPicker({
  label,
  value,
  onChange,
  allowAll = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  allowAll?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const choices = useMemo(() => {
    const options = allowAll
      ? [ALL_DAPITAN_BARANGAYS, ...DAPITAN_BARANGAYS]
      : DAPITAN_BARANGAYS;
    const query = search.trim().toLocaleLowerCase();
    return query
      ? options.filter((option) => option.toLocaleLowerCase().includes(query))
      : options;
  }, [allowAll, search]);

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ expanded: open }}
        onPress={() => {
          setSearch("");
          setOpen(true);
        }}
        style={styles.select}
      >
        <Text numberOfLines={1} style={styles.value}>
          {value || "Select a barangay"}
        </Text>
        <Feather name="chevron-down" size={16} color={colors.charcoal} />
      </Pressable>
      <Modal
        transparent
        animationType="fade"
        visible={open}
        onRequestClose={() => setOpen(false)}
      >
        <View style={styles.backdrop}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close barangay options"
            onPress={() => setOpen(false)}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.sheet}>
            <Text style={styles.title}>{label}</Text>
            <View style={styles.search}>
              <Feather name="search" size={16} color={colors.evergreen} />
              <TextInput
                accessibilityLabel="Search barangays"
                autoCorrect={false}
                onChangeText={setSearch}
                placeholder="Search barangays"
                placeholderTextColor="#626567"
                style={styles.searchInput}
                value={search}
              />
            </View>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator
              style={styles.options}
            >
              {choices.map((choice) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: choice === value }}
                  key={choice}
                  onPress={() => {
                    onChange(choice);
                    setOpen(false);
                  }}
                  style={styles.option}
                >
                  <Text style={styles.value}>{choice}</Text>
                  {choice === value && (
                    <Feather name="check" size={16} color={colors.evergreen} />
                  )}
                </Pressable>
              ))}
              {!choices.length && (
                <Text style={styles.empty}>No barangays found.</Text>
              )}
            </ScrollView>
            <Pressable
              accessibilityRole="button"
              onPress={() => setOpen(false)}
              style={styles.close}
            >
              <Text style={styles.closeText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 4, marginVertical: 2 },
  label: { color: colors.charcoal, fontSize: 13, fontWeight: "700" },
  select: {
    minHeight: 40,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: "#D8DAD5",
    borderRadius: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "white",
  },
  value: { flex: 1, color: colors.charcoal, fontSize: 14 },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(25, 30, 27, 0.42)",
    justifyContent: "center",
    padding: 18,
  },
  sheet: {
    maxHeight: "82%",
    backgroundColor: "#F4F3F1",
    borderRadius: 16,
    padding: 16,
    gap: 10,
  },
  title: { color: colors.charcoal, fontSize: 18, fontWeight: "700" },
  search: {
    minHeight: 42,
    backgroundColor: "white",
    borderColor: "#D8DAD5",
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  searchInput: { flex: 1, minHeight: 40, color: colors.charcoal },
  options: { flexGrow: 0, maxHeight: 420 },
  option: {
    minHeight: 42,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#D8DAD5",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  empty: { paddingVertical: 14, color: "#626567" },
  close: {
    minHeight: 40,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.evergreen,
  },
  closeText: { color: "white", fontWeight: "700" },
});
