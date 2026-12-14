"use client";

import { LANGS, t } from "@starglobe/data";
import { useState } from "react";
import { chooseLang, getLangChoice, useLang, type LangChoice } from "./i18n";

/** Language setting: automatic (browser) or English / Nederlands / Français. */
export function LanguagePicker() {
  useLang();
  const [choice, setChoice] = useState<LangChoice>(() => (typeof window === "undefined" ? "auto" : getLangChoice()));
  const options: { id: LangChoice; label: string }[] = [{ id: "auto", label: t("Automatic (browser)") }, ...LANGS];
  return (
    <div className="mt-2 rounded-2xl border border-cyan/15 p-3" data-ui="language">
      <div className="mb-2 font-mono text-[10px] tracking-[0.2em] text-mist">{t("LANGUAGE")}</div>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t("Language")}>
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={choice === option.id}
            onClick={() => {
              setChoice(option.id);
              chooseLang(option.id);
            }}
            className={`rounded-full border px-3 py-1.5 text-xs ${choice === option.id ? "border-cyan bg-cyan/15 text-white" : "border-cyan/25 text-mist hover:text-white"}`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
