import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";
import { detectLang, getUiLang, isLang, setUiLang, subscribeUiLang, type Lang } from "@starglobe/data";

/** UI language on the phone: saved choice, else the device locale (Intl, no native module), else English. */
const KEY = "starglobe.lang";
export type LangChoice = Lang | "auto";

function deviceLang(): Lang {
  try {
    return detectLang([Intl.DateTimeFormat().resolvedOptions().locale]);
  } catch {
    return "en";
  }
}

let choice: LangChoice = "auto";
setUiLang(deviceLang());
AsyncStorage.getItem(KEY)
  .then((value) => {
    if (isLang(value)) {
      choice = value;
      setUiLang(value);
    }
  })
  .catch(() => undefined);

export function getLangChoice(): LangChoice {
  return choice;
}

export function chooseLang(next: LangChoice): void {
  choice = next;
  setUiLang(next === "auto" ? deviceLang() : next);
  (next === "auto" ? AsyncStorage.removeItem(KEY) : AsyncStorage.setItem(KEY, next)).catch(() => undefined);
}

/** Re-renders the caller when the UI language changes. */
export function useLang(): Lang {
  return useSyncExternalStore(subscribeUiLang, getUiLang, getUiLang);
}
