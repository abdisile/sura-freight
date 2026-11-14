import { Ionicons } from "@expo/vector-icons";
import DateTimePicker, {
  DateTimePickerAndroid,
} from "@react-native-community/datetimepicker";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useTypeface } from "@/constants/typography";
import { useTheme } from "@/hooks/use-theme";

import { Button } from "./button";

const toIso = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

const fromIso = (iso: string | null) => {
  if (!iso) return null;
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

/**
 * Date input using the phone's own date picker (Android dialog, iOS calendar sheet).
 * Value is YYYY-MM-DD. Dates are shown in the app language's format.
 */
export function DateField({
  label,
  value,
  onChange,
  minimumDate,
  error,
}: {
  label: string;
  value: string | null;
  onChange: (iso: string) => void;
  minimumDate?: Date;
  error?: string;
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const [iosOpen, setIosOpen] = useState(false);
  const [iosDraft, setIosDraft] = useState<Date>(
    fromIso(value) ?? minimumDate ?? new Date(),
  );
  const current = fromIso(value);
  const [webText, setWebText] = useState(value ?? "");

  const open = () => {
    const start = current ?? minimumDate ?? new Date();
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: start,
        mode: "date",
        minimumDate,
        onChange: (event, date) => {
          if (event.type === "set" && date) onChange(toIso(date));
        },
      });
    } else {
      setIosDraft(start);
      setIosOpen(true);
    }
  };

  return (
    <View style={styles.wrap}>
      <Text
        style={[
          styles.label,
          { color: theme.text, fontFamily: type.bodyMedium },
        ]}
      >
        {label}
      </Text>
      {Platform.OS === "web" ? (
        // The web preview has no native date picker: type the date as YYYY-MM-DD.
        <TextInput
          accessibilityLabel={label}
          placeholder="YYYY-MM-DD"
          placeholderTextColor={theme.textSecondary}
          value={webText}
          inputMode="numeric"
          maxLength={10}
          onChangeText={(text) => {
            setWebText(text);
            const date = /^\d{4}-\d{2}-\d{2}$/.test(text)
              ? fromIso(text)
              : null;
            if (
              date &&
              !Number.isNaN(date.getTime()) &&
              (!minimumDate || date >= new Date(minimumDate.toDateString()))
            )
              onChange(text);
          }}
          style={[
            styles.box,
            styles.value,
            {
              color: theme.text,
              fontFamily: type.body,
              backgroundColor: theme.backgroundElement,
              borderColor: error ? theme.accentText : theme.backgroundSelected,
            },
          ]}
        />
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={t("driver.details.selectDate")}
          onPress={open}
          style={[
            styles.box,
            {
              backgroundColor: theme.backgroundElement,
              borderColor: error ? theme.accentText : theme.backgroundSelected,
            },
          ]}
        >
          <Ionicons
            name="calendar-outline"
            size={19}
            color={theme.textSecondary}
          />
          <Text
            style={[
              styles.value,
              {
                color: current ? theme.text : theme.textSecondary,
                fontFamily: type.body,
              },
            ]}
          >
            {current
              ? current.toLocaleDateString(
                  i18n.language === "am"
                    ? "am-ET"
                    : i18n.language === "om"
                      ? "om-ET"
                      : "en-GB",
                  {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  },
                )
              : t("driver.details.selectDate")}
          </Text>
        </Pressable>
      )}
      {error && (
        <Text
          style={[
            styles.error,
            { color: theme.accentText, fontFamily: type.bodyMedium },
          ]}
        >
          {t(error)}
        </Text>
      )}

      {Platform.OS === "ios" && (
        <Modal
          visible={iosOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setIosOpen(false)}
        >
          <Pressable style={styles.backdrop} onPress={() => setIosOpen(false)}>
            <SafeAreaView
              edges={["bottom"]}
              style={[styles.sheet, { backgroundColor: theme.background }]}
            >
              <DateTimePicker
                value={iosDraft}
                mode="date"
                display="inline"
                minimumDate={minimumDate}
                onChange={(_, date) => date && setIosDraft(date)}
              />
              <Button
                label={t("driver.details.save")}
                onPress={() => {
                  onChange(toIso(iosDraft));
                  setIosOpen(false);
                }}
              />
            </SafeAreaView>
          </Pressable>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 7 },
  label: { fontSize: 14 },
  box: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 54,
    borderRadius: 16,
    borderWidth: 1.5,
    paddingHorizontal: 16,
  },
  value: { fontSize: 16 },
  error: { fontSize: 13 },
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 16,
    gap: 12,
  },
});
