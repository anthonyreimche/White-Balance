// Safelight — founded and principally authored by Anthony Reimche.
// Copyright (C) 2026 Anthony Reimche. Licensed under the GNU GPL v3 with an
// attribution-preservation term (GPL v3 §7b) — see LICENSE. This notice must
// be preserved in derived versions.

// White Balance in the interface's language (Safelight 3.2.11, #326). Its text
// is keyed by the English: the panel reads it through api.i18n, and what it
// registers (the panel's title) Safelight translates under the same keys.
// Every locale file translates every key the extension shows, the light-source
// names of every camera in the table included.

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CAMERA_PRESETS } from "../src/camera-presets.data";
import { activate } from "../src/index";
import { DNG_PRESETS } from "../src/presets";
import { React, initRuntime } from "../src/rt";
import { WHITE_BALANCE_MASK_PANEL, WhiteBalancePanel } from "../src/WhiteBalancePanel";
import manifest from "../safelight.json";
import { AS_SHOT, Z6_RAW, fakeApi, type PhotoSketch } from "./support/fake-api";

const LOCALES = join(dirname(fileURLToPath(import.meta.url)), "..", "locales");
const locale = (code: string): Record<string, string> =>
  JSON.parse(readFileSync(join(LOCALES, `${code}.json`), "utf8"));
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

afterEach(cleanup);

const PHOTOS: (PhotoSketch | null)[] = [
  Z6_RAW,
  { ...Z6_RAW, exif: { ...Z6_RAW.exif, whiteBalance: undefined } },
  { filename: "X.NEF", exif: { cameraMake: "Acme", cameraModel: "One", colorTemperature: AS_SHOT } },
  { filename: "L1.DNG", exif: { colorTemperature: 5430 } },
  { filename: "IMG.jpg", exif: { whiteBalance: "Daylight" } },
  { filename: "IMG.jpg", exif: {} },
  null,
];

/** Every key White Balance shows: what it registers, what its panels ask for
 *  on each kind of photo, and the name of every light-source preset. */
function shownKeys(): Set<string> {
  const keys = new Set<string>();
  const rig = fakeApi();
  activate(rig.api);
  for (const p of rig.panels) keys.add(p.title);
  keys.add(manifest.name);
  for (const photo of PHOTOS) {
    for (const histogram of [true, false]) {
      const each = fakeApi({ photo, histogram });
      initRuntime(each.api);
      render(<WhiteBalancePanel />);
      cleanup();
      for (const k of each.asked) keys.add(k);
    }
  }
  initRuntime(rig.api);
  const Mask = WHITE_BALANCE_MASK_PANEL.component;
  render(<Mask />);
  for (const k of rig.asked) keys.add(k);
  for (const [, , presets] of CAMERA_PRESETS) for (const [name] of presets) keys.add(name);
  for (const p of DNG_PRESETS) keys.add(p.label);
  return keys;
}

describe("White Balance in other languages", () => {
  it("declares the languages it ships, and needs the Safelight that reads them", () => {
    const files = readdirSync(LOCALES).map((f) => f.replace(/\.json$/, "")).sort();
    expect([...manifest.languages.available].sort()).toEqual(files);
    expect(manifest.minAppVersion).toBe("3.2.11");
  });

  it("translates every key it shows, in every language, with the same placeholders", () => {
    const keys = [...shownKeys()].sort();
    for (const code of manifest.languages.available) {
      const table = locale(code);
      expect(keys.filter((k) => !(k in table)), `${code} is missing`).toEqual([]);
      expect(Object.keys(table).filter((k) => !keys.includes(k)), `${code} has unused`).toEqual([]);
      for (const k of keys) expect(placeholders(table[k]), `${code} ${k}`).toEqual(placeholders(k));
    }
  });

  it("labels the sliders, Picker, Auto and the as-shot line in the language in use", () => {
    const fr = locale("fr");
    const rig = fakeApi({ language: "fr", messages: fr });
    initRuntime(rig.api);
    const { container } = render(<WhiteBalancePanel />);
    expect(rig.sliders(container).map((s) => s.label)).toEqual([fr.Temp, fr.Tint]);
    expect(rig.auto().title).toBe(fr["Auto white balance (grey-world)"]);
    expect(screen.getByRole("button", { name: /Picker/ }).getAttribute("title")).toBe(
      fr["White balance selector — click a neutral grey in the image"],
    );
    expect(screen.getByText(`Tel quel : ${AS_SHOT} K · Auto`)).toBeTruthy();
  });

  it("names the presets in the language in use, and keeps Undo's step names in English", () => {
    const de = locale("de");
    const rig = fakeApi({ language: "de", messages: de });
    initRuntime(rig.api);
    render(<WhiteBalancePanel />);
    const menu = rig.select(de["White balance preset"]);
    const labels = (menu.groups ?? []).flatMap((g) => g.items.map((i) => i.label));
    expect(labels.slice(0, 2)).toEqual([de["As Shot"], de.Auto]);
    expect(labels).toContain(de["Cool White Fluorescent"]);
    expect(labels.at(-1)).toBe(de.Custom);
    act(() => menu.onChange("preset:Cool White Fluorescent"));
    expect(rig.calls.at(-1)).toEqual({ commitEdit: "White Balance: Cool White Fluorescent", detail: "5770 K · Tint 22" });
  });

  it("labels the mask's sliders in the language in use, and keeps Undo's step names in English", () => {
    const zh = locale("zh-Hant");
    const rig = fakeApi({ language: "zh-Hant", messages: zh });
    initRuntime(rig.api);
    const Mask = WHITE_BALANCE_MASK_PANEL.component;
    const { container } = render(<Mask />);
    const [temp, tint] = rig.sliders(container);
    expect([temp.label, tint.label]).toEqual([zh.Temp, zh.Tint]);
    temp.onCommit?.();
    expect(rig.mask.commits).toEqual(["Mask Temp"]);
  });
});
