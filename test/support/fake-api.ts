// A stand-in Safelight API over real React and zustand. It has only what this
// extension uses: reading any other member throws, naming it, so a test shows
// what to add here when the extension starts using more. The develop store
// holds Temp, Tint, the as-shot temperature and whether a frame has a
// histogram, the way core's does, and records every write; the pick-drag tool
// and the auto runs are recorded as core would receive them, and Auto sets
// AUTO_RESULT the way core's grey-world run would. The active photo is a Nikon
// Z 6 RAW unless a test gives another. Core's Panel draws its children, and
// core's Slider, AutoButton and Select are stubs that keep the props they were
// last rendered with, so a test can drive them the way the real ones would.
// The kit's Row, Stack and Text mark the props a test checks.

import * as React from "react";
import { create, type StoreApi, type UseBoundStore } from "zustand";
import type {
  AutoAdjust,
  AutoButtonProps,
  PickerButtonProps,
  CanvasPoint,
  CatalogPhoto,
  DevelopParams,
  DevelopState,
  MaskAdjustments,
  MaskParamScope,
  PanelContribution,
  PanelProps,
  PickDragTool,
  ProcessingStageContribution,
  RowProps,
  SafelightAPI,
  SelectProps,
  SliderProps,
  StackProps,
  StageDeriveContext,
  StylesheetContribution,
  TextProps,
  UITokens,
} from "../../src/safelight";

type FakeDevelop = Pick<
  DevelopState,
  "photoId" | "params" | "paramBag" | "asShotTemperature" | "histogram" | "setParam" | "commitEdit" | "setDynParams" | "resetParams"
>;
type FakeDevelopStore = UseBoundStore<StoreApi<FakeDevelop>>;

export type DevelopCall =
  | { setParam: keyof DevelopParams; value: DevelopParams[keyof DevelopParams] }
  | { commitEdit: string; detail?: string }
  | { resetParams: (keyof DevelopParams)[]; label: string }
  | { setDynParams: Record<string, unknown> };

export type AutoCall = "whiteBalance" | { whiteBalanceAt: CanvasPoint };

export const AS_SHOT = 4237;

/** What the stand-in Auto run sets. */
export const AUTO_RESULT = { temperature: 5210, tint: 6 } as const;

export type PhotoSketch = Pick<CatalogPhoto, "filename" | "exif">;

/** A Nikon Z 6 NEF shot on the camera's Auto white balance. */
export const Z6_RAW: PhotoSketch = {
  filename: "DSC_0001.NEF",
  exif: { cameraMake: "NIKON CORPORATION", cameraModel: "NIKON Z 6", colorTemperature: AS_SHOT, whiteBalance: "Auto" },
};

let nextPhoto = 0;

export const TOKENS: UITokens = {
  surface0: "var(--color-surface-0)",
  surface1: "var(--color-surface-1)",
  surface2: "var(--color-surface-2)",
  surface3: "var(--color-surface-3)",
  surface4: "var(--color-surface-4)",
  border: "var(--color-border)",
  borderSubtle: "var(--color-border-subtle)",
  textPrimary: "var(--color-text-primary)",
  textSecondary: "var(--color-text-secondary)",
  textMuted: "var(--color-text-muted)",
  accent: "var(--color-accent)",
  accentHover: "var(--color-accent-hover)",
  sliderFill: "var(--color-slider-fill)",
  rating: "var(--color-rating)",
  labelRed: "var(--color-label-red)",
  labelYellow: "var(--color-label-yellow)",
  labelGreen: "var(--color-label-green)",
  labelBlue: "var(--color-label-blue)",
  labelPurple: "var(--color-label-purple)",
  white: "var(--color-white)",
  fontMono: "var(--font-mono)",
  fontCode: "var(--font-code)",
  text2xs: "var(--sl-text-2xs)",
  textXs: "var(--sl-text-xs)",
  textSm: "var(--sl-text-sm)",
  headingCase: "var(--sl-heading-case)",
  headingTracking: "var(--sl-heading-tracking)",
  shadowMenu: "var(--shadow-menu)",
  shadowOverlay: "var(--shadow-overlay)",
  scrim: "var(--color-scrim)",
  warning: "var(--color-warning)",
  danger: "var(--color-danger)",
  rowSelected: "var(--sl-row-selected)",
};

/** A fake of `T` from the members a test needs: reading any other member
 *  throws, naming it. `T` is assignable to `Partial<T>`, so the assertion
 *  narrows rather than converts. */
export function fake<T extends object>(members: Partial<T>, path: string): T {
  return new Proxy(members, {
    get(obj, key, receiver) {
      if (typeof key === "symbol" || key === "then" || key === "toJSON" || key === "$$typeof") return Reflect.get(obj, key, receiver);
      if (!(key in obj)) throw new Error(`The fake API has no ${path}.${key}. Add it to test/support/fake-api.ts.`);
      return Reflect.get(obj, key, receiver);
    },
  }) as T;
}

/** Develop params holding only Temp and Tint: reading any other field throws. */
export function whiteBalanceParams(temperature: number, tint: number): DevelopParams {
  return fake<DevelopParams>({ temperature, tint }, "develop params");
}

/** What `stage` derives for a photo at `temperature` and `tint`. */
export function deriveFor(stage: ProcessingStageContribution, temperature: number, tint: number): Readonly<Record<string, unknown>> {
  if (!stage.derive) throw new Error(`${stage.id} derives nothing`);
  const ctx = fake<StageDeriveContext>({ settings: <T,>(_key: string, fallback: T) => fallback }, "derive context");
  return stage.derive(whiteBalanceParams(temperature, tint), ctx);
}

/** A store as the extension sees it: the fake's state behind the strict proxy,
 *  so reading a member the fake lacks throws. */
function storeOf<Full extends object, Held extends Partial<Full>>(store: UseBoundStore<StoreApi<Held>>, path: string): UseBoundStore<StoreApi<Full>> {
  const view = (s: Held) => fake<Full>(s, path);
  return fake<UseBoundStore<StoreApi<Full>>>(
    Object.assign(<U,>(selector: (s: Full) => U): U => store((s) => selector(view(s))), {
      getState: () => view(store.getState()),
      subscribe: (listener: (state: Full, prev: Full) => void) => store.subscribe((s, prev) => listener(view(s), view(prev))),
    }),
    `${path} store`,
  );
}

interface MaskShift {
  temperature: number;
  tint: number;
}

export interface Rig {
  api: SafelightAPI;
  develop: FakeDevelopStore;
  calls: DevelopCall[];
  autos: AutoCall[];
  panels: PanelContribution[];
  stages: ProcessingStageContribution[];
  stylesheets: StylesheetContribution[];
  /** The tool this extension holds on the canvas, or null. */
  held(): PickDragTool | null;
  /** The latest props of each slider drawn in `root`, in document order. */
  sliders(root: ParentNode): SliderProps[];
  /** The props core's AutoButton was last rendered with. */
  auto(): AutoButtonProps;
  /** The props the Select with `ariaLabel` was last rendered with: the
   *  preset menu unless a test names another. */
  select(ariaLabel?: string): SelectProps;
  mask: { adj: MaskShift; commits: string[] };
  /** Every key the extension asked api.i18n for, in any language. */
  asked: Set<string>;
}

/** Fills `{name}` placeholders the way core does; plural forms aren't needed here. */
const fill = (text: string, values?: Readonly<Record<string, string | number>>): string =>
  text.replace(/\{(\w+)\}/g, (token, name: string) => (values?.[name] === undefined ? token : String(values[name])));

export function fakeApi({
  histogram = true,
  temperature = AS_SHOT,
  tint = 0,
  asShot = AS_SHOT,
  photo = Z6_RAW as PhotoSketch | null,
  paramBag = {} as Record<string, unknown>,
  language = "en",
  messages = {} as Record<string, string>,
} = {}): Rig {
  const asked = new Set<string>();
  const t = (key: string, values?: Readonly<Record<string, string | number>>): string => {
    asked.add(key);
    return fill(messages[key] ?? key, values);
  };
  const calls: DevelopCall[] = [];
  const autos: AutoCall[] = [];
  const panels: PanelContribution[] = [];
  const stages: ProcessingStageContribution[] = [];
  const stylesheets: StylesheetContribution[] = [];
  const pick = create<{ tool: PickDragTool | null }>(() => ({ tool: null }));
  const mask: Rig["mask"] = { adj: { temperature: 0, tint: 0 }, commits: [] };
  const maskStore = create<{ adj: MaskShift }>(() => ({ adj: mask.adj }));
  const sliderProps = new Map<number, SliderProps>();
  let nextSlider = 0;
  let lastAuto: AutoButtonProps | null = null;
  const selects = new Map<string, SelectProps>();
  const active = photo
    ? fake<CatalogPhoto>({ id: `photo-${nextPhoto++}`, filename: photo.filename, exif: photo.exif }, "active photo")
    : undefined;

  const develop: FakeDevelopStore = create<FakeDevelop>()((set) => ({
    photoId: active?.id ?? null,
    params: whiteBalanceParams(temperature, tint),
    paramBag,
    asShotTemperature: asShot,
    histogram: histogram ? fake<NonNullable<DevelopState["histogram"]>>({}, "histogram") : null,
    setParam: (key, value) => {
      calls.push({ setParam: key, value });
      set((s) => {
        if (key === "temperature" && typeof value === "number") return { params: whiteBalanceParams(value, s.params.tint) };
        if (key === "tint" && typeof value === "number") return { params: whiteBalanceParams(s.params.temperature, value) };
        throw new Error(`The fake develop store holds only Temp and Tint, not ${key}`);
      });
    },
    commitEdit: async (label, options) => {
      calls.push(options?.detail === undefined ? { commitEdit: label } : { commitEdit: label, detail: options.detail });
    },
    setDynParams: (patch) => {
      calls.push({ setDynParams: patch });
      set((s) => {
        const bag: Record<string, unknown> = { ...s.paramBag };
        for (const [key, value] of Object.entries(patch)) {
          if (value === undefined) delete bag[key];
          else bag[key] = value;
        }
        return { paramBag: bag };
      });
    },
    resetParams: async (keys, label) => {
      calls.push({ resetParams: keys, label });
      set({ params: whiteBalanceParams(asShot, 0) });
    },
  }));

  function Panel({ children, title }: PanelProps) {
    return React.createElement("section", { "aria-label": title }, children);
  }

  function Slider(props: SliderProps) {
    const id = React.useRef(nextSlider++).current;
    sliderProps.set(id, props);
    return React.createElement("div", { "data-slider": id }, `${props.label} ${props.value}`);
  }

  function AutoButton(props: AutoButtonProps) {
    lastAuto = props;
    return React.createElement("button", { type: "button", disabled: props.disabled, onClick: props.onClick }, "Auto");
  }

  function Select(props: SelectProps) {
    selects.set(props.ariaLabel ?? "", props);
    return React.createElement("div", { "data-select": props.value }, props.value);
  }

  function Row({ children, justify, align }: RowProps) {
    return React.createElement("span", { "data-kit": "row", "data-justify": justify, "data-align": align }, children);
  }

  function Stack({ children, gap }: StackProps) {
    return React.createElement("div", { "data-kit": "stack", "data-gap": gap }, children);
  }

  function Text({ children, tone, size }: TextProps) {
    return React.createElement("span", { "data-kit": "text", "data-tone": tone, "data-size": size }, children);
  }

  function PickerButton({ active, size, busy, ...rest }: PickerButtonProps) {
    return React.createElement(
      "button",
      { type: "button", "data-kit": "picker-button", "data-active": active ? "true" : undefined, "aria-pressed": active, ...rest },
      "Picker",
    );
  }

  const useMaskScope = (): MaskParamScope => {
    const adj = maskStore((s) => s.adj);
    return fake<MaskParamScope>(
      {
        adj: fake<MaskAdjustments>(adj, "mask adjustments"),
        setAdj: (patch) => {
          const { temperature: t = mask.adj.temperature, tint: g = mask.adj.tint, ...rest } = patch;
          const others = Object.keys(rest);
          if (others.length > 0) throw new Error(`The fake mask scope holds only Temp and Tint, not ${others.join(", ")}`);
          mask.adj = { temperature: t, tint: g };
          maskStore.setState({ adj: mask.adj });
        },
        commit: (label) => void mask.commits.push(label),
      },
      "mask scope",
    );
  };

  const autoAdjust = fake<AutoAdjust>(
    {
      whiteBalance: async () => {
        autos.push("whiteBalance");
        develop.setState({ params: whiteBalanceParams(AUTO_RESULT.temperature, AUTO_RESULT.tint) });
      },
      whiteBalanceAt: async (point) => void autos.push({ whiteBalanceAt: point }),
    },
    "api.develop.autoAdjust",
  );

  const api = fake<SafelightAPI>(
    {
      version: 1,
      extensionId: "safelight.white-balance",
      react: React,
      registerPanel: (c) => void panels.push(c),
      registerProcessingStage: (c) => void stages.push(c),
      registerStylesheet: (c) => void stylesheets.push(c),
      i18n: fake<SafelightAPI["i18n"]>(
        { t, useT: () => t, language: () => language, useLanguage: () => language, onChange: () => () => {} },
        "api.i18n",
      ),
      components: fake<SafelightAPI["components"]>({ Panel, Slider, AutoButton }, "api.components"),
      stores: fake<SafelightAPI["stores"]>({ useDevelopStore: storeOf<DevelopState, FakeDevelop>(develop, "develop state") }, "api.stores"),
      develop: fake<SafelightAPI["develop"]>(
        {
          setPickDrag: (tool) => pick.setState({ tool }),
          usePickDragHeld: () => pick((s) => s.tool !== null),
          useMaskScope,
          autoAdjust,
        },
        "api.develop",
      ),
      catalog: fake<SafelightAPI["catalog"]>({ useActivePhoto: () => active }, "api.catalog"),
      ui: fake<SafelightAPI["ui"]>({ tokens: TOKENS, Select, PickerButton, Row, Stack, Text }, "api.ui"),
    },
    "api",
  );

  return {
    api,
    develop,
    calls,
    autos,
    panels,
    stages,
    stylesheets,
    held: () => pick.getState().tool,
    sliders: (root) =>
      [...root.querySelectorAll("[data-slider]")].map((el) => {
        const props = sliderProps.get(Number(el.getAttribute("data-slider")));
        if (!props) throw new Error("a slider without props");
        return props;
      }),
    auto: () => {
      if (!lastAuto) throw new Error("AutoButton has not rendered");
      return lastAuto;
    },
    select: (ariaLabel = "White balance preset") => {
      const props = selects.get(ariaLabel);
      if (!props) throw new Error(`Select "${ariaLabel}" has not rendered`);
      return props;
    },
    mask,
    asked,
  };
}
