"use client";

import { useEffect, useSyncExternalStore } from "react";
import { detectLang, getUiLang, isLang, setUiLang, subscribeUiLang, type Lang } from "@starglobe/data";

/** UI language in the browser: saved choice (localStorage), else the browser languages, else English.
 * Server HTML is English; the saved/browser language applies right after hydration. */
const KEY = "starglobe.lang";
export type LangChoice = Lang | "auto";
let booted = false;

function browserLang(): Lang {
  if (typeof navigator === "undefined") return "en";
  return detectLang(navigator.languages?.length ? navigator.languages : [navigator.language]);
}

export function getLangChoice(): LangChoice {
  try {
    const value = window.localStorage.getItem(KEY);
    return isLang(value) ? value : "auto";
  } catch {
    return "auto";
  }
}

export function chooseLang(next: LangChoice): void {
  try {
    if (next === "auto") window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, next);
  } catch {
    // private mode: keep the choice for this visit only
  }
  setUiLang(next === "auto" ? browserLang() : next);
  document.documentElement.lang = getUiLang();
}

/** Current UI language; re-renders the caller on change. */
export function useLang(): Lang {
  const lang = useSyncExternalStore(subscribeUiLang, getUiLang, () => "en" as Lang);
  useEffect(() => {
    if (booted) return;
    booted = true;
    chooseLang(getLangChoice());
  }, []);
  return lang;
}
