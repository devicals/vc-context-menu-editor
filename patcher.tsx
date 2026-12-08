import { GlobalContextMenuPatchCallback } from "@api/ContextMenu";
import { findByPropsLazy, wreq } from "@webpack";
import { ContextMenuApi, Menu, React, RestAPI } from "@webpack/common";

import { openMenuEditorModal } from "./EditorUI";
import {
    computeIconGeometryKey,
    CustomColorId,
    ExtractedNode,
    getMenuData,
    getQuickEditAppearance,
    getScrapedIcon,
    hashString,
    isLikelySpellcheckSuggestionItem,
    isVariableSubmenu,
    KnownItemMeta,
    LayoutEntry,
    namespaceSvgIds,
    normalizeItemId,
    prettifyItemId,
    recordDiscoveredMenu,
    recordStaticDiscoveredMenusBatch,
    registerScrapedIcon,
    registerStandaloneScrapedIcon,
    ScrapedIcon,
    templatizeDynamicLabel,
} from "./store";

export const QUICK_EDIT_ITEM_ID = "vc-cme-edit-this-menu";
const QUICK_EDIT_GROUP_KEY = "cme-quick-edit-group";
const QUICK_EDIT_SEP_KEY = "cme-quick-edit-sep";
const EMPTY_PLACEHOLDER_ID = "vc-cme-empty-placeholder";
const CUSTOM_SUBMENU_PREFIX = "vc-cme-sub-";
const CUSTOM_ACTION_PREFIX = "vc-cme-act-";
const CUSTOM_FAKE_PREFIX = "vc-cme-fake-";
const QUICKREACT_BAR_ID = "quickreact-bar";
const SNOWFLAKE_TEST_RE = /(?<!\d)\d{16,22}(?!\d)/;
const UUID_TEST_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const URL_TEST_RE = /https?:\/\/\S+/i;

const TwemojiModule = findByPropsLazy("getURL", "getEmojiColors");
const TwemojiAltModule = findByPropsLazy("convertSurrogateToName", "getURL");
const GuildMemberStore = findByPropsLazy("getNick", "getMember");

type IconPropMode = "leadingAccessory" | "iconLeft" | "icon";
type LeadingAccessoryShape = "object" | "element" | "function";

interface LiveElementEntry {
    element: React.ReactElement<any>;
    rawLabel: string;
    rawDomId?: string;
    iconProp?: IconPropMode;
    hasIcon?: boolean;
}

interface LiveItem {
    id: string;
    rawDomId?: string;
    element: React.ReactElement<any>;
    elements?: LiveElementEntry[];
    rawLabel: string;
    meta: Extract<ExtractedNode, { kind: "item"; }>;
    isAtomicGroup?: boolean;
    hasEditableChildren?: boolean;
    iconProp?: IconPropMode;
    hasIcon?: boolean;
}

interface MenuContextArgs {
    channelId?: string;
    messageId?: string;
    userNames: string[];
    userDisplayName?: string;
    channelName?: string;
    guildName?: string;
    roleName?: string;
    selectionText?: string;
}

interface DomScrapeTarget {
    uniqueId: string;
    rawDomId?: string;
    label: string;
    isSubmenu?: boolean;
}

interface SubmenuLocalSpan {
    start: number;
    end: number;
    code: string;
}

let detectedNativeIconMode: IconPropMode | null = null;
let detectedNativeSubmenuIconMode: IconPropMode | null = null;
let detectedLeadingShape: LeadingAccessoryShape = "object";
let staticIconModeChecked = false;
const liveIconRegistry = new Map<string, any>();
const scrapedRendererCache = new Map<string, React.ComponentType<any>>();
const protectedHtmlCache = new Map<string, string>();
const scrapedSettingsRoots = new WeakSet<Element>();
const SHAPE_TAGS = new Set(["path", "circle", "rect", "polygon", "polyline", "ellipse", "line"]);

let cachedDiscordLibrary: ScrapedIcon[] | null = null;
let fullFactoryIconScanDone = false;
let lastLoadedModulesScannedCount = 0;
const visitedLoadedIconObjs = new WeakSet<object>();
const discordLibraryById = new Map<string, ScrapedIcon>();
const discordLibraryByGeo = new Map<string, ScrapedIcon>();
let staticDiscoveryCompleted = false;
let cachedIntlResolver: { intl: any; globalMessages: any[]; } | null = null;

const IGNORED_STATIC_NAVIDS = new Set([
    "settings-sidebar",
    "channels",
    "guildsnav",
    "private-channels",
    "members",
    "search-results",
    "channel-members",
    "chat-messages",
    "vc-cme-editor",
]);

const JS_KEYWORDS = new Set([
    "return", "null", "true", "false", "void", "undefined", "new", "typeof",
    "const", "let", "var", "if", "else", "for", "while", "switch", "case",
    "function", "class", "this", "super", "await", "async", "in", "of",
]);

function getWebpackRequire(): any {
    try {
        if (wreq) return wreq;
    } catch { }
    return (window as any)?.Vencord?.Webpack?.wreq ?? null;
}

function unwrapIconFn(comp: any): Function | null {
    if (!comp) return null;
    if (typeof comp === "function") return comp;
    if (typeof comp === "object") {
        if (typeof comp.render === "function") return comp.render;
        if (typeof comp.type === "function") return comp.type;
        if (typeof comp.type?.render === "function") return comp.type.render;
    }
    return null;
}

function detectMenuIconModeFromWebpack() {
    if (staticIconModeChecked && detectedNativeIconMode && detectedNativeSubmenuIconMode) return;
    staticIconModeChecked = true;

    const inspectFn = (fn: any): boolean => {
        const unwrapped = unwrapIconFn(fn);
        if (!unwrapped) return false;
        const src = unwrapped.toString();
        if (src.includes("leadingAccessory")) {
            if (!detectedNativeIconMode) detectedNativeIconMode = "leadingAccessory";
            if (!detectedNativeSubmenuIconMode) detectedNativeSubmenuIconMode = "leadingAccessory";
            detectedLeadingShape = "object";
            return true;
        }
        if (src.includes("iconLeft")) {
            if (!detectedNativeIconMode) detectedNativeIconMode = "iconLeft";
            if (!detectedNativeSubmenuIconMode) detectedNativeSubmenuIconMode = "iconLeft";
            return true;
        }
        return false;
    };

    try {
        if (inspectFn(Menu?.MenuItem)) return;
        if (inspectFn(Menu?.MenuCheckboxItem)) return;
    } catch { }

    const req = getWebpackRequire();
    if (!req) return;

    try {
        for (const mod of Object.values(req.c ?? {}) as any[]) {
            const exp = mod?.exports;
            if (!exp || typeof exp !== "object") continue;
            if (inspectFn(exp.MenuItem) || inspectFn(exp.MenuCheckboxItem)) return;
        }
    } catch { }

    try {
        for (const factory of Object.values(req.m ?? {}) as any[]) {
            if (typeof factory !== "function") continue;
            const src = factory.toString();
            if (!src.includes("menuitemcheckbox") && !src.includes("menuItemProps") && !src.includes("leadingAccessory")) continue;
            if (src.includes("leadingAccessory") && (src.includes("menuitem") || src.includes("menuItem") || src.includes('type:"icon"') || src.includes("type:'icon'"))) {
                if (!detectedNativeIconMode) detectedNativeIconMode = "leadingAccessory";
                if (!detectedNativeSubmenuIconMode) detectedNativeSubmenuIconMode = "leadingAccessory";
                detectedLeadingShape = "object";
                return;
            }
            if (src.includes("iconLeft") && (src.includes("menuitem") || src.includes("menuItem"))) {
                if (!detectedNativeIconMode) detectedNativeIconMode = "iconLeft";
                if (!detectedNativeSubmenuIconMode) detectedNativeSubmenuIconMode = "iconLeft";
                return;
            }
        }
    } catch { }
}

function prettifyIconExportName(exportName: string): string {
    return exportName
        .replace(/Icon$/, "")
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
        .trim();
}

function extractBalancedDelim(src: string, openIdx: number, openCh: string, closeCh: string, maxLen = 120000): string | null {
    if (src[openIdx] !== openCh) return null;
    let depth = 0;
    let quote: string | null = null;
    let escaped = false;
    const end = Math.min(src.length, openIdx + maxLen);
    for (let i = openIdx; i < end; i++) {
        const ch = src[i];
        if (quote) {
            if (escaped) escaped = false;
            else if (ch === "\\") escaped = true;
            else if (ch === quote) quote = null;
            continue;
        }
        if (ch === '"' || ch === "'" || ch === "`") {
            quote = ch;
            continue;
        }
        if (ch === openCh) depth++;
        else if (ch === closeCh) {
            depth--;
            if (depth === 0) return src.slice(openIdx + 1, i);
        }
    }
    return null;
}

function extractBalancedObject(src: string, openBraceIdx: number): string | null {
    return extractBalancedDelim(src, openBraceIdx, "{", "}");
}

function unescapeJsString(raw: string): string {
    return raw
        .replace(/\\n/g, " ")
        .replace(/\\r/g, "")
        .replace(/\\t/g, " ")
        .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
        .replace(/\\(['"\\])/g, "$1");
}

function readStringProp(obj: string, names: string[]): string | undefined {
    for (const name of names) {
        const re = new RegExp(`(?:^|[,{\\s])(?:${name}|["']${name}["'])\\s*:\\s*(["'])((?:\\\\.|(?!\\1)[^\\\\])*)\\1`);
        const m = obj.match(re);
        if (m) return unescapeJsString(m[2]);
    }
    return undefined;
}

function readNumOrStrProp(obj: string, names: string[]): string | undefined {
    for (const name of names) {
        const re = new RegExp(`(?:^|[,{\\s])(?:${name}|["']${name}["'])\\s*:\\s*(?:["']([^"']+)["']|(-?\\d*\\.?\\d+))`);
        const m = obj.match(re);
        if (m) return m[1] ?? m[2];
    }
    return undefined;
}

function escapeAttr(val: string): string {
    return val.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}

function parseTopLevelProps(objBody: string): Map<string, string> {
    const map = new Map<string, string>();
    const len = objBody.length;
    let i = 0;

    const skipWsAndCommas = () => {
        while (i < len && (objBody[i] === " " || objBody[i] === "\t" || objBody[i] === "\n" || objBody[i] === "\r" || objBody[i] === ",")) {
            i++;
        }
    };

    const skipExprToComma = () => {
        let depth = 0;
        let quote: string | null = null;
        let escaped = false;
        const start = i;
        while (i < len) {
            const ch = objBody[i];
            if (quote) {
                if (escaped) escaped = false;
                else if (ch === "\\") escaped = true;
                else if (ch === quote) quote = null;
                i++;
                continue;
            }
            if (ch === '"' || ch === "'" || ch === "`") {
                quote = ch;
                i++;
                continue;
            }
            if (ch === "{" || ch === "[" || ch === "(") depth++;
            else if (ch === "}" || ch === "]" || ch === ")") {
                if (depth > 0) depth--;
            } else if (ch === "," && depth === 0) {
                break;
            }
            i++;
        }
        return objBody.slice(start, i).trim();
    };

    while (i < len) {
        skipWsAndCommas();
        if (i >= len) break;

        if (objBody[i] === "." && objBody.slice(i, i + 3) === "...") {
            skipExprToComma();
            continue;
        }

        let key = "";
        if (objBody[i] === '"' || objBody[i] === "'") {
            const q = objBody[i++];
            const start = i;
            let esc = false;
            while (i < len) {
                const c = objBody[i];
                if (esc) esc = false;
                else if (c === "\\") esc = true;
                else if (c === q) break;
                i++;
            }
            key = unescapeJsString(objBody.slice(start, i));
            if (i < len && objBody[i] === q) i++;
        } else if (objBody[i] === "[") {
            const computed = extractBalancedDelim(objBody, i, "[", "]", 2000);
            if (computed !== null) {
                i += computed.length + 2;
                key = `[${computed}]`;
            } else {
                skipExprToComma();
                continue;
            }
        } else {
            const start = i;
            while (i < len && /[\w$-]/.test(objBody[i])) i++;
            key = objBody.slice(start, i);
        }

        while (i < len && (objBody[i] === " " || objBody[i] === "\t" || objBody[i] === "\n" || objBody[i] === "\r")) i++;

        if (i < len && objBody[i] === ":") {
            i++;
            const val = skipExprToComma();
            if (key) map.set(key, val);
        } else {
            skipExprToComma();
        }
    }

    return map;
}

function parseSvgFromFunctionSource(src: string): Omit<ScrapedIcon, "id" | "name"> | null {
    if (!src.includes("viewBox")) return null;
    if (/linearGradient|radialGradient|foreignObject|lottie|["']filter["']|["']mask["']|filter\s*:|mask\s*:/i.test(src)) {
        return null;
    }

    const vbMatch = src.match(/viewBox\s*:\s*["']([^"']+)["']/);
    const viewBox = vbMatch ? vbMatch[1].trim() : "0 0 24 24";
    const vbParts = viewBox.replace(/,/g, " ").trim().split(/\s+/).map(Number);
    if (vbParts.length !== 4 || vbParts.some(n => !Number.isFinite(n))) return null;
    const [, , vw, vh] = vbParts;
    if (vw < 12 || vw > 36 || vh < 12 || vh > 36 || Math.abs(vw - vh) > 8) return null;
    if (viewBox === "0 0 17 22") return null;

    let rootFill: string | undefined;
    let rootStroke: string | undefined;
    let rootStrokeWidth: string | undefined;
    let rootStrokeLinecap: string | undefined;
    let rootStrokeLinejoin: string | undefined;

    const svgRe = /["']svg["']\s*,\s*\{/g;
    const svgMatch = svgRe.exec(src);
    if (svgMatch) {
        const svgProps = extractBalancedObject(src, svgMatch.index + svgMatch[0].length - 1);
        if (svgProps) {
            const rf = readStringProp(svgProps, ["fill"]);
            if (rf === "none" || rf === "transparent") rootFill = "none";
            else if (rf) rootFill = "currentColor";
            const rs = readStringProp(svgProps, ["stroke"]);
            if (rs && rs !== "none" && rs !== "transparent") rootStroke = "currentColor";
            rootStrokeWidth = readNumOrStrProp(svgProps, ["strokeWidth", "stroke-width"]);
            rootStrokeLinecap = readStringProp(svgProps, ["strokeLinecap", "stroke-linecap"]);
            rootStrokeLinejoin = readStringProp(svgProps, ["strokeLinejoin", "stroke-linejoin"]);
        }
    }

    const shapeParts: string[] = [];
    let hasNonCircleShape = false;
    const elemRe = /["'](path|circle|rect|polygon|polyline|ellipse|line)["']\s*,\s*\{/g;
    let m: RegExpExecArray | null;

    while ((m = elemRe.exec(src)) !== null) {
        const tag = m[1];
        const propsStr = extractBalancedObject(src, m.index + m[0].length - 1);
        if (!propsStr) continue;

        const rawFill = readStringProp(propsStr, ["fill"]);
        const hasFillExpr = /(?:^|[,\s])fill\s*:/.test(propsStr);
        const rawStroke = readStringProp(propsStr, ["stroke"]);
        const hasStrokeExpr = /(?:^|[,\s])stroke\s*:/.test(propsStr);
        const isTransparentFill = rawFill === "none" || rawFill === "transparent";
        const hasVisibleStroke = hasStrokeExpr && rawStroke !== "none" && rawStroke !== "transparent";

        const attrs: string[] = [];
        if (tag === "path") {
            const d = readStringProp(propsStr, ["d"]);
            if (!d || d.length < 4) continue;
            if (/^M12 20C16\.4183 20 20 16\.4183/i.test(d)) return null;
            hasNonCircleShape = true;
            attrs.push(`d="${escapeAttr(d)}"`);
            const fillRule = readStringProp(propsStr, ["fillRule", "fill-rule"]);
            if (fillRule) attrs.push(`fill-rule="${escapeAttr(fillRule)}"`);
            const clipRule = readStringProp(propsStr, ["clipRule", "clip-rule"]);
            if (clipRule) attrs.push(`clip-rule="${escapeAttr(clipRule)}"`);
        } else if (tag === "circle") {
            if (isTransparentFill && !hasVisibleStroke) continue;
            const cx = readNumOrStrProp(propsStr, ["cx"]);
            const cy = readNumOrStrProp(propsStr, ["cy"]);
            const r = readNumOrStrProp(propsStr, ["r"]);
            if (!r) continue;
            if (cx !== undefined) attrs.push(`cx="${escapeAttr(cx)}"`);
            if (cy !== undefined) attrs.push(`cy="${escapeAttr(cy)}"`);
            attrs.push(`r="${escapeAttr(r)}"`);
        } else if (tag === "rect") {
            if (isTransparentFill && !hasVisibleStroke) continue;
            const width = readNumOrStrProp(propsStr, ["width"]);
            const height = readNumOrStrProp(propsStr, ["height"]);
            if (!width || !height) continue;
            hasNonCircleShape = true;
            const x = readNumOrStrProp(propsStr, ["x"]);
            const y = readNumOrStrProp(propsStr, ["y"]);
            const rx = readNumOrStrProp(propsStr, ["rx"]);
            const ry = readNumOrStrProp(propsStr, ["ry"]);
            if (x !== undefined) attrs.push(`x="${escapeAttr(x)}"`);
            if (y !== undefined) attrs.push(`y="${escapeAttr(y)}"`);
            attrs.push(`width="${escapeAttr(width)}"`);
            attrs.push(`height="${escapeAttr(height)}"`);
            if (rx !== undefined) attrs.push(`rx="${escapeAttr(rx)}"`);
            if (ry !== undefined) attrs.push(`ry="${escapeAttr(ry)}"`);
        } else if (tag === "polygon" || tag === "polyline") {
            const points = readStringProp(propsStr, ["points"]);
            if (!points) continue;
            hasNonCircleShape = true;
            attrs.push(`points="${escapeAttr(points)}"`);
        } else if (tag === "ellipse") {
            if (isTransparentFill && !hasVisibleStroke) continue;
            const cx = readNumOrStrProp(propsStr, ["cx"]);
            const cy = readNumOrStrProp(propsStr, ["cy"]);
            const rx = readNumOrStrProp(propsStr, ["rx"]);
            const ry = readNumOrStrProp(propsStr, ["ry"]);
            if (!rx || !ry) continue;
            if (cx !== undefined) attrs.push(`cx="${escapeAttr(cx)}"`);
            if (cy !== undefined) attrs.push(`cy="${escapeAttr(cy)}"`);
            attrs.push(`rx="${escapeAttr(rx)}"`);
            attrs.push(`ry="${escapeAttr(ry)}"`);
        } else if (tag === "line") {
            const x1 = readNumOrStrProp(propsStr, ["x1"]);
            const y1 = readNumOrStrProp(propsStr, ["y1"]);
            const x2 = readNumOrStrProp(propsStr, ["x2"]);
            const y2 = readNumOrStrProp(propsStr, ["y2"]);
            if (x1 === undefined || y1 === undefined || x2 === undefined || y2 === undefined) continue;
            hasNonCircleShape = true;
            attrs.push(`x1="${escapeAttr(x1)}"`, `y1="${escapeAttr(y1)}"`, `x2="${escapeAttr(x2)}"`, `y2="${escapeAttr(y2)}"`);
        }

        if (isTransparentFill) {
            attrs.push('fill="none"');
        } else if (hasFillExpr || (!hasVisibleStroke && !rootStroke)) {
            attrs.push('fill="currentColor"');
        }

        if (hasVisibleStroke) {
            attrs.push('stroke="currentColor"');
            const sw = readNumOrStrProp(propsStr, ["strokeWidth", "stroke-width"]);
            const slc = readStringProp(propsStr, ["strokeLinecap", "stroke-linecap"]);
            const slj = readStringProp(propsStr, ["strokeLinejoin", "stroke-linejoin"]);
            if (sw) attrs.push(`stroke-width="${escapeAttr(sw)}"`);
            if (slc) attrs.push(`stroke-linecap="${escapeAttr(slc)}"`);
            if (slj) attrs.push(`stroke-linejoin="${escapeAttr(slj)}"`);
        }

        shapeParts.push(`<${tag} ${attrs.join(" ")}></${tag}>`);
    }

    if (shapeParts.length === 0 || !hasNonCircleShape) return null;

    return {
        viewBox,
        fill: rootFill ?? (rootStroke ? "none" : "currentColor"),
        stroke: rootStroke,
        strokeWidth: rootStrokeWidth,
        strokeLinecap: rootStrokeLinecap,
        strokeLinejoin: rootStrokeLinejoin,
        innerHtml: shapeParts.join(""),
    };
}

function registerDiscordLibraryCandidate(name: string, parsed: Omit<ScrapedIcon, "id" | "name">): ScrapedIcon {
    const geoKey = computeIconGeometryKey(parsed);
    const existing = discordLibraryByGeo.get(geoKey);
    if (existing) return existing;
    const id = `ic_${hashString(geoKey)}`;
    const icon: ScrapedIcon = {
        id,
        name: name.trim() || "Discord Icon",
        viewBox: parsed.viewBox,
        fill: parsed.fill,
        stroke: parsed.stroke,
        strokeWidth: parsed.strokeWidth,
        strokeLinecap: parsed.strokeLinecap,
        strokeLinejoin: parsed.strokeLinejoin,
        innerHtml: namespaceSvgIds(parsed.innerHtml, id),
    };
    discordLibraryByGeo.set(geoKey, icon);
    discordLibraryById.set(id, icon);
    cachedDiscordLibrary = null;
    return icon;
}

function scanLoadedIconExports(req: any) {
    const loadedMods = Object.values(req.c ?? {}) as any[];
    if (loadedMods.length === lastLoadedModulesScannedCount && discordLibraryById.size > 0) return;
    lastLoadedModulesScannedCount = loadedMods.length;

    try {
        for (const mod of loadedMods) {
            const targets = [mod?.exports, mod?.exports?.default];
            for (const exp of targets) {
                if (!exp || (typeof exp !== "object" && typeof exp !== "function") || visitedLoadedIconObjs.has(exp)) continue;
                visitedLoadedIconObjs.add(exp);
                let keys: string[];
                try { keys = Object.keys(exp); } catch { continue; }
                const iconKeys = keys.filter(k => k.length > 4 && /^[A-Z][A-Za-z0-9]*Icon$/.test(k));
                if (iconKeys.length < 15) continue;

                for (const key of iconKeys) {
                    if (/Lottie|Animated|Status|Avatar|Badge|Logo/i.test(key)) continue;
                    let val: any;
                    try { val = exp[key]; } catch { continue; }
                    const fn = unwrapIconFn(val);
                    if (!fn) continue;
                    const src = fn.toString();
                    if (src.length > 8000) continue;
                    const parsed = parseSvgFromFunctionSource(src);
                    if (parsed) registerDiscordLibraryCandidate(prettifyIconExportName(key), parsed);
                }
            }
        }
    } catch { }
}

export function getDiscordIconLibrary(): ScrapedIcon[] {
    const req = getWebpackRequire();
    if (!req) return cachedDiscordLibrary ?? [];

    scanLoadedIconExports(req);

    if (!fullFactoryIconScanDone) {
        fullFactoryIconScanDone = true;
        try {
            let unnamedCount = 0;
            for (const [modId, factory] of Object.entries(req.m ?? {}) as Array<[string, any]>) {
                if (typeof factory !== "function") continue;
                const src = factory.toString();
                if (src.length > 7000 || !src.includes("http://www.w3.org/2000/svg") || !src.includes("viewBox")) continue;
                if (src.split("http://www.w3.org/2000/svg").length !== 2) continue;

                const parsed = parseSvgFromFunctionSource(src);
                if (!parsed) continue;

                let name = "";
                const loadedExp = req.c?.[modId]?.exports;
                if (loadedExp && typeof loadedExp === "object") {
                    try {
                        for (const k of Object.keys(loadedExp)) {
                            if (/^[A-Z][A-Za-z0-9]*Icon$/.test(k)) {
                                name = prettifyIconExportName(k);
                                break;
                            }
                            const v = loadedExp[k];
                            const dn = v?.displayName || v?.render?.displayName || v?.type?.displayName;
                            if (typeof dn === "string" && dn.length > 2) {
                                name = prettifyIconExportName(dn);
                                break;
                            }
                        }
                    } catch { }
                }
                if (!name) {
                    const dnMatch = src.match(/displayName\s*=\s*["']([^"']+)["']/);
                    const fnMatch = src.match(/function\s+([A-Z][A-Za-z0-9]*Icon)\b/);
                    if (dnMatch) name = prettifyIconExportName(dnMatch[1]);
                    else if (fnMatch) name = prettifyIconExportName(fnMatch[1]);
                    else name = `Discord Icon ${++unnamedCount}`;
                }
                registerDiscordLibraryCandidate(name, parsed);
            }
        } catch { }
    }

    if (!cachedDiscordLibrary) {
        cachedDiscordLibrary = Array.from(discordLibraryByGeo.values()).sort((a, b) => a.name.localeCompare(b.name));
    }
    return cachedDiscordLibrary;
}

export function getDiscordLibraryIcon(iconId: string): ScrapedIcon | undefined {
    const found = discordLibraryById.get(iconId);
    if (found) return found;
    const req = getWebpackRequire();
    if (req) {
        scanLoadedIconExports(req);
        const afterLoaded = discordLibraryById.get(iconId);
        if (afterLoaded) return afterLoaded;
        if (!fullFactoryIconScanDone) {
            getDiscordIconLibrary();
            return discordLibraryById.get(iconId);
        }
    }
    return undefined;
}

const INTL_PLACEHOLDER_PROXY = new Proxy({}, {
    get(_target, prop) {
        if (typeof prop !== "string") return "";
        const p = prop.toLowerCase();
        if (p.includes("channel") || p.includes("thread")) return "<channel>";
        if (p.includes("guild") || p.includes("server")) return "<server>";
        if (p.includes("role")) return "<role>";
        if (p.includes("suggest") || p.includes("word")) return "<suggestion>";
        if (p.includes("select") || p.includes("query")) return "<selection>";
        if (p.includes("emoji")) return "<emoji>";
        if (p.includes("device")) return "<device>";
        if (p.includes("count") || p.includes("num") || p.includes("length") || p.includes("size")) return 2;
        return "<user>";
    },
});

function getIntlResolver(req: any): { intl: any; globalMessages: any[]; } {
    if (cachedIntlResolver) return cachedIntlResolver;
    let intl: any = null;
    const globalMessages: any[] = [];
    const seen = new Set<any>();

    try {
        for (const mod of Object.values(req.c ?? {}) as any[]) {
            const exp = mod?.exports;
            if (!exp || (typeof exp !== "object" && typeof exp !== "function")) continue;
            const candidates = [exp, exp.default, exp.intl, exp.A, exp.Z];
            for (const c of candidates) {
                if (!c || typeof c !== "object" || seen.has(c)) continue;
                seen.add(c);
                if (!intl && typeof c.string === "function" && typeof c.formatToPlainString === "function") {
                    intl = c;
                }
                if (c.t && typeof c.t === "object" && !Array.isArray(c.t)) {
                    try {
                        const kLen = Object.keys(c.t).length;
                        if (kLen > 500) globalMessages.push(c.t);
                    } catch { }
                }
            }
            if (exp.t && typeof exp.t === "object" && !seen.has(exp.t)) {
                seen.add(exp.t);
                try {
                    if (Object.keys(exp.t).length > 500) globalMessages.push(exp.t);
                } catch { }
            }
        }
    } catch { }

    cachedIntlResolver = { intl, globalMessages };
    return cachedIntlResolver;
}

function formatIntlMessageDescriptor(intl: any, descriptor: any): string {
    if (!descriptor) return "";
    if (typeof descriptor === "string") return descriptor.trim();
    if (!intl) return "";
    try {
        const direct = intl.string(descriptor);
        if (typeof direct === "string" && direct.trim().length > 0 && !direct.includes("{")) {
            return direct.trim();
        }
    } catch { }
    try {
        const formatted = intl.formatToPlainString(descriptor, INTL_PLACEHOLDER_PROXY);
        if (typeof formatted === "string" && formatted.trim().length > 0) {
            return formatted.trim();
        }
    } catch { }
    return "";
}

function parseModuleImports(src: string): Map<string, string> {
    const imports = new Map<string, string>();
    const headerMatch = src.match(/^(?:function\s*\w*\s*\(|\()\s*[\w$]+\s*,\s*[\w$]+\s*,\s*([\w$]+)/);
    if (!headerMatch) return imports;
    const reqName = escapeRegExp(headerMatch[1]);

    const directRe = new RegExp(`([a-zA-Z_$][\\w$]*)\\s*=\\s*${reqName}\\(\\s*["']?(\\d+)["']?\\s*\\)`, "g");
    let m: RegExpExecArray | null;
    while ((m = directRe.exec(src)) !== null) {
        imports.set(m[1], m[2]);
    }

    const interopRe = new RegExp(`([a-zA-Z_$][\\w$]*)\\s*=\\s*${reqName}\\.n\\(\\s*([a-zA-Z_$][\\w$]*)\\s*\\)`, "g");
    while ((m = interopRe.exec(src)) !== null) {
        const target = imports.get(m[2]);
        if (target) imports.set(m[1], target);
    }

    return imports;
}

function resolveStaticLabelExpr(
    expr: string | undefined,
    imports: Map<string, string>,
    req: any
): string {
    if (!expr) return "";
    const trimmed = expr.trim();
    if (!trimmed) return "";

    const strLit = trimmed.match(/^(["'])((?:\\.|(?!\1)[^\\])*)\1$/);
    if (strLit) return unescapeJsString(strLit[2]).trim();

    const tplLit = trimmed.match(/^`([^`]*)`$/);
    if (tplLit) {
        return tplLit[1].replace(/\$\{[^}]+\}/g, "<user>").replace(/\s+/g, " ").trim();
    }

    const { intl, globalMessages } = getIntlResolver(req);

    const intlCallRe = /(?:intl\.(?:string|formatToPlainString|format))\s*\(\s*([a-zA-Z_$][\w$]*)(?:\.([a-zA-Z_$][\w$]*))?(?:\.([a-zA-Z_$][\w$]*)|\[["']([^"']+)["']\])/g;
    let im: RegExpExecArray | null;
    while ((im = intlCallRe.exec(trimmed)) !== null) {
        const modVar = im[1];
        const subProp = im[2];
        const key = im[3] ?? im[4];
        if (!key) continue;

        const modId = imports.get(modVar);
        if (modId && req?.c?.[modId]?.exports) {
            const exp = req.c[modId].exports;
            const desc =
                (subProp ? exp?.[subProp]?.[key] : undefined) ??
                exp?.t?.[key] ??
                exp?.default?.[key] ??
                exp?.A?.[key] ??
                exp?.[key];
            const out = formatIntlMessageDescriptor(intl, desc);
            if (out) return out;
        }

        for (const msgMap of globalMessages) {
            const desc = msgMap?.[key];
            if (!desc) continue;
            const out = formatIntlMessageDescriptor(intl, desc);
            if (out) return out;
        }
    }

    const legacyMsgRe = /([a-zA-Z_$][\w$]*)(?:\.default|\.Z|\.A)?\.Messages\.([A-Z0-9_]+)/;
    const lm = trimmed.match(legacyMsgRe);
    if (lm) {
        const modId = imports.get(lm[1]);
        const key = lm[2];
        if (modId && req?.c?.[modId]?.exports) {
            const exp = req.c[modId].exports;
            const val = exp?.Messages?.[key] ?? exp?.default?.Messages?.[key] ?? exp?.A?.Messages?.[key];
            if (typeof val === "string" && val.trim()) return val.trim();
        }
    }

    const ternaryIdx = trimmed.indexOf("?");
    if (ternaryIdx !== -1) {
        const afterQ = trimmed.slice(ternaryIdx + 1);
        let depth = 0;
        let quote: string | null = null;
        let esc = false;
        let colonIdx = -1;
        for (let i = 0; i < afterQ.length; i++) {
            const c = afterQ[i];
            if (quote) {
                if (esc) esc = false;
                else if (c === "\\") esc = true;
                else if (c === quote) quote = null;
                continue;
            }
            if (c === '"' || c === "'" || c === "`") {
                quote = c;
                continue;
            }
            if (c === "(" || c === "[" || c === "{") depth++;
            else if (c === ")" || c === "]" || c === "}") depth--;
            else if (c === ":" && depth === 0) {
                colonIdx = i;
                break;
            }
        }
        if (colonIdx !== -1) {
            const left = resolveStaticLabelExpr(afterQ.slice(0, colonIdx), imports, req);
            if (left) return left;
            const right = resolveStaticLabelExpr(afterQ.slice(colonIdx + 1), imports, req);
            if (right) return right;
        }
    }

    const anyLiteral = trimmed.match(/(["'])([A-Za-z][^"'\\]{1,50})\1/);
    if (anyLiteral) return unescapeJsString(anyLiteral[2]).trim();

    return "";
}

function resolveStaticIconExpr(
    propsMap: Map<string, string>,
    imports: Map<string, string>,
    req: any
): string | undefined {
    let iconExpr = propsMap.get("icon") ?? propsMap.get("iconLeft");
    if (!iconExpr) {
        const lead = propsMap.get("leadingAccessory");
        if (lead && lead.startsWith("{") && lead.endsWith("}")) {
            const leadProps = parseTopLevelProps(lead.slice(1, -1));
            iconExpr = leadProps.get("icon");
        }
    }
    if (!iconExpr) return undefined;

    const refMatch = iconExpr.trim().match(/^([a-zA-Z_$][\w$]*)\.([a-zA-Z_$][\w$]*)$/);
    if (!refMatch) return undefined;

    const modId = imports.get(refMatch[1]);
    if (!modId) return undefined;
    const loadedExp = req?.c?.[modId]?.exports;
    if (!loadedExp) return undefined;

    let comp: any;
    try { comp = loadedExp[refMatch[2]]; } catch { return undefined; }
    const fn = unwrapIconFn(comp);
    if (!fn) return undefined;

    const fnSrc = fn.toString();
    if (fnSrc.length > 8000) return undefined;
    const parsed = parseSvgFromFunctionSource(fnSrc);
    if (!parsed) return undefined;

    const icon = registerDiscordLibraryCandidate(prettifyIconExportName(refMatch[2]), parsed);
    return icon.id;
}

function isLikelyStaticMenuItemProps(propsMap: Map<string, string>): boolean {
    if (propsMap.has("navId")) return false;
    const rawId = propsMap.get("id");
    if (!rawId) return false;
    if (!/^(["'])([^"'\\]{1,96})\1$/.test(rawId.trim())) return false;
    if (
        propsMap.has("label") ||
        propsMap.has("action") ||
        propsMap.has("checked") ||
        propsMap.has("control") ||
        propsMap.has("render") ||
        propsMap.has("leadingAccessory") ||
        propsMap.has("iconLeft") ||
        propsMap.has("subtext") ||
        (propsMap.has("group") && propsMap.has("value"))
    ) {
        return true;
    }
    return false;
}

function isHelperModuleCandidate(src: string): boolean {
    if (src.length === 0 || src.length > 28000) return false;
    if (/navId\s*:\s*["'][a-zA-Z0-9_-]{2,64}["']/.test(src)) return false;
    if (!/(?:^|[,{\s])id\s*:\s*["']/.test(src)) return false;
    if (!/(?:^|[,{\s])(label|action|checked|control|leadingAccessory|iconLeft)\s*:/.test(src)) return false;
    return true;
}

function dedupeExtractedNodes(nodes: ExtractedNode[]): ExtractedNode[] {
    const out: ExtractedNode[] = [];
    const byId = new Map<string, Extract<ExtractedNode, { kind: "item"; }>>();

    for (const n of nodes) {
        if (n.kind === "separator") {
            if (out.length > 0 && out[out.length - 1].kind !== "separator") {
                out.push(n);
            }
            continue;
        }
        const existing = byId.get(n.id);
        if (existing) {
            if (n.isSubmenu) existing.isSubmenu = true;
            if (n.isVariableSubmenu) {
                existing.isVariableSubmenu = true;
                delete existing.children;
            }
            if (n.isVariable) existing.isVariable = true;
            if (n.isDanger) existing.isDanger = true;
            if (n.isPlugin) existing.isPlugin = true;
            if (!existing.iconId && n.iconId) existing.iconId = n.iconId;
            if (!existing.isVariableSubmenu && Array.isArray(n.children) && n.children.length > 0) {
                existing.children = dedupeExtractedNodes([...(existing.children ?? []), ...n.children]);
            }
        } else {
            const copy: Extract<ExtractedNode, { kind: "item"; }> = {
                ...n,
                children: !n.isVariableSubmenu && Array.isArray(n.children) && n.children.length > 0
                    ? dedupeExtractedNodes(n.children)
                    : undefined,
            };
            byId.set(copy.id, copy);
            out.push(copy);
        }
    }

    while (out.length > 0 && out[out.length - 1].kind === "separator") out.pop();
    return out;
}

function parseLocalVarBindings(
    src: string,
    imports: Map<string, string>
): { varToModId: Map<string, string>; } {
    const varToModId = new Map<string, string>();

    const callAssignRe = /(?:let|const|var|,|;|\s)\s*([a-zA-Z_$][\w$]*)\s*=\s*(?:\(\s*0\s*,\s*([a-zA-Z_$][\w$]*)\.[a-zA-Z_$][\w$]*\s*\)|([a-zA-Z_$][\w$]*)(?:\.[a-zA-Z_$][\w$]*)?)\s*\(/g;
    let m: RegExpExecArray | null;
    while ((m = callAssignRe.exec(src)) !== null) {
        const localVar = m[1];
        const impVar = m[2] ?? m[3];
        if (!impVar) continue;
        const modId = imports.get(impVar);
        if (modId) varToModId.set(localVar, modId);
    }

    return { varToModId };
}

function detectStaticVariableGroup(propsMap: Map<string, string>): { id: string; label: string; } | null {
    const grp = (propsMap.get("group") ?? "").trim().replace(/^["']|["']$/g, "");
    if (grp === "input-devices") return { id: "var:input-device", label: "<input device>" };
    if (grp === "output-devices") return { id: "var:output-device", label: "<output device>" };
    if (grp === "video-devices") return { id: "var:video-device", label: "<video device>" };
    if (grp === "languages") return { id: "var:language", label: "<language>" };
    return null;
}

function markReferencedModulesConsumed(
    expr: string,
    imports: Map<string, string>,
    varToModId: Map<string, string>,
    consumedModIds: Set<string>
) {
    const identRe = /\b([a-zA-Z_$][\w$]*)\b/g;
    let m: RegExpExecArray | null;
    while ((m = identRe.exec(expr)) !== null) {
        const modId = varToModId.get(m[1]) ?? imports.get(m[1]);
        if (modId) consumedModIds.add(modId);
    }
}

function findEnclosingBlockStart(src: string, pos: number): number {
    let depth = 0;
    let quote: string | null = null;
    const minIdx = Math.max(0, pos - 25000);
    for (let i = pos - 1; i >= minIdx; i--) {
        const ch = src[i];
        if (quote) {
            if (ch === quote && src[i - 1] !== "\\") quote = null;
            continue;
        }
        if (ch === '"' || ch === "'" || ch === "`") {
            quote = ch;
            continue;
        }
        if (ch === "}") depth++;
        else if (ch === "{") {
            if (depth === 0) return i;
            depth--;
        }
    }
    return 0;
}

function scanInitializerEnd(src: string, startIdx: number, maxEnd: number): number {
    let depth = 0;
    let quote: string | null = null;
    let escaped = false;
    const limit = Math.min(src.length, maxEnd);
    for (let i = startIdx; i < limit; i++) {
        const ch = src[i];
        if (quote) {
            if (escaped) escaped = false;
            else if (ch === "\\") escaped = true;
            else if (ch === quote) quote = null;
            continue;
        }
        if (ch === '"' || ch === "'" || ch === "`") {
            quote = ch;
            continue;
        }
        if (ch === "(" || ch === "[" || ch === "{") depth++;
        else if (ch === ")" || ch === "]" || ch === "}") {
            if (depth === 0) return i;
            depth--;
        } else if ((ch === "," || ch === ";") && depth === 0) {
            return i;
        }
    }
    return limit;
}

function findSubmenuChildLocalSpans(
    slice: string,
    imports: Map<string, string>
): {
    excludedSpans: Array<{ start: number; end: number; }>;
    spansByItemPos: Map<number, SubmenuLocalSpan[]>;
} {
    const excludedSpans: Array<{ start: number; end: number; }> = [];
    const spansByItemPos = new Map<number, SubmenuLocalSpan[]>();
    const jsxRe = /(?:\(\s*0\s*,\s*[\w$.]+\.jsxs?\s*\)|[\w$.]+\.createElement)\s*\(\s*([^,()]+?)\s*,\s*\{/g;
    const hasJsxRe = /(?:\.jsxs?\s*\)|\.createElement)\s*\(/;

    let pos = 0;
    while (pos < slice.length) {
        jsxRe.lastIndex = pos;
        const m = jsxRe.exec(slice);
        if (!m) break;

        const openBraceIdx = m.index + m[0].length - 1;
        const propsBody = extractBalancedObject(slice, openBraceIdx);
        if (propsBody === null) {
            pos = openBraceIdx + 1;
            continue;
        }
        const endPos = openBraceIdx + propsBody.length + 2;
        const propsMap = parseTopLevelProps(propsBody);

        if (isLikelyStaticMenuItemProps(propsMap) && propsMap.has("children")) {
            const childrenExpr = propsMap.get("children")!;
            const itemStart = m.index;
            const blockStart = findEnclosingBlockStart(slice, itemStart);
            const foundSpans: SubmenuLocalSpan[] = [];
            const seenIdents = new Set<string>();

            const identRe = /\b([a-zA-Z_$][\w$]*)\b/g;
            let im: RegExpExecArray | null;
            while ((im = identRe.exec(childrenExpr)) !== null) {
                const ident = im[1];
                if (seenIdents.has(ident) || JS_KEYWORDS.has(ident) || imports.has(ident)) continue;
                seenIdents.add(ident);

                const esc = escapeRegExp(ident);

                const fnRe = new RegExp(`\\bfunction\\s+${esc}\\s*\\(`, "g");
                let fm: RegExpExecArray | null;
                while ((fm = fnRe.exec(slice)) !== null) {
                    const parenStart = fm.index + fm[0].length - 1;
                    const params = extractBalancedDelim(slice, parenStart, "(", ")", 4000);
                    if (params === null) continue;
                    let braceIdx = parenStart + params.length + 2;
                    while (braceIdx < slice.length && /\s/.test(slice[braceIdx])) braceIdx++;
                    const body = extractBalancedObject(slice, braceIdx);
                    if (body === null) continue;
                    const fnEnd = braceIdx + body.length + 2;
                    if (fm.index <= itemStart && fnEnd >= endPos) continue;
                    if (/navId\s*:/.test(body) || !hasJsxRe.test(body)) continue;
                    foundSpans.push({ start: fm.index, end: fnEnd, code: body });
                    excludedSpans.push({ start: fm.index, end: fnEnd });
                }

                const declRe = new RegExp(`(?:\\b(?:let|const|var)\\s+|,\\s*)${esc}\\s*=`, "g");
                declRe.lastIndex = blockStart;
                let lastDecl: RegExpExecArray | null = null;
                let dm: RegExpExecArray | null;
                while ((dm = declRe.exec(slice)) !== null && dm.index < itemStart) {
                    lastDecl = dm;
                }
                if (lastDecl) {
                    const initStart = lastDecl.index + lastDecl[0].length;
                    const initEnd = scanInitializerEnd(slice, initStart, itemStart);
                    const initCode = slice.slice(initStart, initEnd);
                    if (initEnd <= itemStart && !/navId\s*:/.test(initCode) && hasJsxRe.test(initCode)) {
                        foundSpans.push({ start: initStart, end: initEnd, code: initCode });
                        excludedSpans.push({ start: initStart, end: initEnd });
                    }
                }
            }

            if (foundSpans.length > 0) {
                spansByItemPos.set(openBraceIdx, foundSpans);
            }
        }

        pos = endPos;
    }

    return { excludedSpans, spansByItemPos };
}

function extractNodesFromJsxSlice(
    slice: string,
    navId: string,
    imports: Map<string, string>,
    varToModId: Map<string, string>,
    req: any,
    visitedModIds: Set<string>,
    depth: number,
    isPluginSource: boolean,
    consumedModIds: Set<string>
): ExtractedNode[] {
    const nodes: ExtractedNode[] = [];
    const { excludedSpans, spansByItemPos } = findSubmenuChildLocalSpans(slice, imports);
    const jsxRe = /(?:\(\s*0\s*,\s*[\w$.]+\.jsxs?\s*\)|[\w$.]+\.createElement)\s*\(\s*([^,()]+?)\s*,\s*\{/g;

    let pos = 0;
    while (pos < slice.length) {
        jsxRe.lastIndex = pos;
        const m = jsxRe.exec(slice);
        if (!m) break;

        const enclosingExcluded = excludedSpans.find(s => m.index >= s.start && m.index < s.end);
        if (enclosingExcluded) {
            pos = enclosingExcluded.end;
            continue;
        }

        const compExpr = m[1].trim();
        const openBraceIdx = m.index + m[0].length - 1;
        const propsBody = extractBalancedObject(slice, openBraceIdx);
        if (propsBody === null) {
            pos = openBraceIdx + 1;
            continue;
        }
        const endPos = openBraceIdx + propsBody.length + 2;

        if (compExpr.startsWith('"') || compExpr.startsWith("'")) {
            pos = endPos;
            continue;
        }

        const propsMap = parseTopLevelProps(propsBody);
        const staticVarGroup = detectStaticVariableGroup(propsMap);
        if (staticVarGroup && !propsMap.has("navId")) {
            nodes.push({
                kind: "item",
                id: staticVarGroup.id,
                label: staticVarGroup.label,
                isVariable: true,
            });
            pos = endPos;
            continue;
        }

        if (isLikelyStaticMenuItemProps(propsMap)) {
            const rawIdLit = propsMap.get("id")!.trim();
            const rawId = unescapeJsString(rawIdLit.slice(1, -1)).trim();
            if (
                rawId &&
                rawId !== QUICK_EDIT_ITEM_ID &&
                rawId !== EMPTY_PLACEHOLDER_ID &&
                !rawId.startsWith(CUSTOM_SUBMENU_PREFIX) &&
                !rawId.startsWith(CUSTOM_ACTION_PREFIX) &&
                !rawId.startsWith(CUSTOM_FAKE_PREFIX) &&
                !/^quickreact-/i.test(rawId)
            ) {
                const resolvedLabel = resolveStaticLabelExpr(propsMap.get("label"), imports, req);
                let normId = normalizeItemId(rawId, resolvedLabel);
                let isVar = normId.startsWith("var:");
                if (isLikelySpellcheckSuggestionItem(navId, normId, resolvedLabel)) {
                    normId = "var:suggestion";
                    isVar = true;
                }
                const label = isVar && normId === "var:suggestion"
                    ? "<suggestion>"
                    : resolvedLabel
                        ? templatizeDynamicLabel(resolvedLabel, normId, navId)
                        : prettifyItemId(normId);
                const colorExpr = (propsMap.get("color") ?? "").trim();
                const isDanger = colorExpr === '"danger"' || colorExpr === "'danger'";
                const iconId = resolveStaticIconExpr(propsMap, imports, req);
                const childrenExpr = propsMap.get("children");
                const isSubmenu = childrenExpr !== undefined;
                const isVarSub = isSubmenu && (isVariableSubmenu(normId, label) || (Boolean(childrenExpr) && /\.map\s*\(/.test(childrenExpr!) && !/id\s*:\s*["']/.test(childrenExpr!)));
                let subNodes: ExtractedNode[] | undefined;

                if (childrenExpr) {
                    markReferencedModulesConsumed(childrenExpr, imports, varToModId, consumedModIds);
                    if (!isVarSub) {
                        const extracted = extractNodesFromJsxSlice(
                            childrenExpr,
                            navId,
                            imports,
                            varToModId,
                            req,
                            visitedModIds,
                            depth,
                            isPluginSource,
                            consumedModIds
                        );
                        const localSpans = spansByItemPos.get(openBraceIdx) ?? [];
                        const localSpanNodes: ExtractedNode[] = [];
                        for (const sp of localSpans) {
                            markReferencedModulesConsumed(sp.code, imports, varToModId, consumedModIds);
                            localSpanNodes.push(
                                ...extractNodesFromJsxSlice(
                                    sp.code,
                                    navId,
                                    imports,
                                    varToModId,
                                    req,
                                    visitedModIds,
                                    depth,
                                    isPluginSource,
                                    consumedModIds
                                )
                            );
                        }
                        const helperNodes = extractReferencedHelperNodes(
                            childrenExpr,
                            navId,
                            imports,
                            varToModId,
                            req,
                            visitedModIds,
                            depth,
                            consumedModIds
                        );
                        const combined = dedupeExtractedNodes([...extracted, ...localSpanNodes, ...helperNodes]);
                        if (combined.length > 0) subNodes = combined;
                    }
                }

                nodes.push({
                    kind: "item",
                    id: normId,
                    label,
                    isSubmenu: isSubmenu || undefined,
                    isVariableSubmenu: isVarSub || undefined,
                    isVariable: isVar || undefined,
                    isDanger: isDanger || undefined,
                    isPlugin: isPluginSource || normId.startsWith("vc-") || normId.startsWith("vencord-") || undefined,
                    iconId,
                    children: subNodes,
                });
            }
            pos = endPos;
            continue;
        }

        const compModMatch = compExpr.match(/^([a-zA-Z_$][\w$]*)(?:\.[a-zA-Z_$][\w$]*)?$/);
        if (compModMatch && depth < 2) {
            const modId = imports.get(compModMatch[1]);
            if (modId && !visitedModIds.has(modId)) {
                const factory = req?.m?.[modId];
                if (typeof factory === "function") {
                    const helperSrc = factory.toString();
                    if (isHelperModuleCandidate(helperSrc)) {
                        consumedModIds.add(modId);
                        const hNodes = extractNodesFromModuleSource(helperSrc, navId, req, visitedModIds, modId, depth + 1, isPluginSource);
                        nodes.push(...hNodes);
                    }
                }
            }
        }

        const childrenExpr = propsMap.get("children");
        if (childrenExpr) {
            const isGroup = !propsMap.has("navId") && !propsMap.has("id") && !propsMap.has("label") && !propsMap.has("action");
            if (isGroup && nodes.length > 0) nodes.push({ kind: "separator" });
            const inner = extractNodesFromJsxSlice(
                childrenExpr,
                navId,
                imports,
                varToModId,
                req,
                visitedModIds,
                depth,
                isPluginSource,
                consumedModIds
            );
            nodes.push(...inner);
            if (isGroup && inner.length > 0) nodes.push({ kind: "separator" });
        } else if (propsBody.trim().length === 0 || /separator/i.test(compExpr)) {
            if (nodes.length > 0) nodes.push({ kind: "separator" });
        }

        pos = endPos;
    }

    return nodes;
}

function extractReferencedHelperNodes(
    expr: string,
    navId: string,
    imports: Map<string, string>,
    varToModId: Map<string, string>,
    req: any,
    visitedModIds: Set<string>,
    depth: number,
    consumedModIds: Set<string>
): ExtractedNode[] {
    if (depth >= 2 || !req?.m) return [];
    const out: ExtractedNode[] = [];
    const localVisited = new Set<string>();

    const identRe = /\b([a-zA-Z_$][\w$]*)\b/g;
    let m: RegExpExecArray | null;
    while ((m = identRe.exec(expr)) !== null) {
        const name = m[1];
        const modId = varToModId.get(name) ?? imports.get(name);
        if (!modId || localVisited.has(modId) || visitedModIds.has(modId)) continue;
        localVisited.add(modId);

        const factory = req.m[modId];
        if (typeof factory !== "function") continue;
        const helperSrc = factory.toString();
        if (!isHelperModuleCandidate(helperSrc)) continue;

        consumedModIds.add(modId);
        const helperNodes = extractNodesFromModuleSource(helperSrc, navId, req, visitedModIds, modId, depth + 1, false);
        out.push(...helperNodes);
    }

    return out;
}

function extractNodesFromModuleSource(
    src: string,
    navId: string,
    req: any,
    visitedModIds: Set<string>,
    selfModId: string | null,
    depth: number,
    isPluginSource: boolean
): ExtractedNode[] {
    if (selfModId) {
        if (visitedModIds.has(selfModId)) return [];
        visitedModIds.add(selfModId);
    }

    const imports = parseModuleImports(src);
    const { varToModId } = parseLocalVarBindings(src, imports);
    const consumedModIds = new Set<string>();

    const directNodes = extractNodesFromJsxSlice(
        src,
        navId,
        imports,
        varToModId,
        req,
        visitedModIds,
        depth,
        isPluginSource,
        consumedModIds
    );

    const extraHelperNodes: ExtractedNode[] = [];
    if (depth === 0 && req?.m) {
        const seenModIds = new Set<string>(consumedModIds);
        for (const modId of new Set([...varToModId.values(), ...imports.values()])) {
            if (seenModIds.has(modId) || visitedModIds.has(modId)) continue;
            seenModIds.add(modId);
            const factory = req.m[modId];
            if (typeof factory !== "function") continue;
            const helperSrc = factory.toString();
            if (!isHelperModuleCandidate(helperSrc)) continue;
            const hNodes = extractNodesFromModuleSource(helperSrc, navId, req, visitedModIds, modId, depth + 1, isPluginSource);
            if (hNodes.length > 0) {
                if (extraHelperNodes.length > 0) extraHelperNodes.push({ kind: "separator" });
                extraHelperNodes.push(...hNodes);
            }
        }
    }

    return dedupeExtractedNodes([...directNodes, ...extraHelperNodes]);
}

function findEnclosingBraceStart(src: string, targetIdx: number, maxLookback = 1200): number {
    let depth = 0;
    let quote: string | null = null;
    const minIdx = Math.max(0, targetIdx - maxLookback);
    for (let i = targetIdx - 1; i >= minIdx; i--) {
        const ch = src[i];
        if (quote) {
            if (ch === quote && src[i - 1] !== "\\") quote = null;
            continue;
        }
        if (ch === '"' || ch === "'" || ch === "`") {
            quote = ch;
            continue;
        }
        if (ch === "}") depth++;
        else if (ch === "{") {
            if (depth === 0) return i;
            depth--;
        }
    }
    return -1;
}

function isContextMenuNavProps(propsBody: string): boolean {
    if (/(?:^|[,{\s])(orientation|setFocus|focusLastItem|listRef|getItemElement)\s*:/.test(propsBody)) {
        return false;
    }
    return /(?:^|[,{\s])(onClose|onSelect|aria-label|["']aria-label["']|menuItemProps|hideScroller)\s*:/.test(propsBody);
}

function scanPluginContextMenus(
    req: any,
    discoveredMap: Map<string, ExtractedNode[]>
) {
    const plugins = (window as any)?.Vencord?.Plugins?.plugins;
    if (!plugins || typeof plugins !== "object") return;

    for (const plugin of Object.values(plugins) as any[]) {
        if (!plugin || typeof plugin !== "object") continue;

        if (plugin.contextMenus && typeof plugin.contextMenus === "object") {
            for (const [navId, patchFn] of Object.entries(plugin.contextMenus)) {
                if (!navId || typeof patchFn !== "function") continue;
                const fnSrc = patchFn.toString();
                const isPluginOwnMenu = /^(vc-|vencord-|equicord-)/i.test(navId);
                const existsAlready = discoveredMap.has(navId) || Boolean(getMenuData(navId));
                if (!existsAlready && !isPluginOwnMenu) continue;

                const pluginNodes = extractNodesFromModuleSource(
                    fnSrc,
                    navId,
                    req,
                    new Set<string>(),
                    null,
                    1,
                    true
                );
                if (pluginNodes.length > 0 || isPluginOwnMenu) {
                    const prev = discoveredMap.get(navId) ?? [];
                    discoveredMap.set(navId, dedupeExtractedNodes([...prev, ...pluginNodes]));
                }
            }
        }
    }
}

export function hasRunStaticMenuDiscovery(): boolean {
    return staticDiscoveryCompleted;
}

export function runStaticMenuDiscovery(force = false): { menusFound: number; itemsFound: number; } {
    if (staticDiscoveryCompleted && !force) {
        return { menusFound: 0, itemsFound: 0 };
    }

    const req = getWebpackRequire();
    if (!req?.m) return { menusFound: 0, itemsFound: 0 };

    staticDiscoveryCompleted = true;
    const discoveredMap = new Map<string, ExtractedNode[]>();
    const navIdRe = /navId\s*:\s*["']([a-zA-Z0-9_-]{2,64})["']/g;

    try {
        for (const [modId, factory] of Object.entries(req.m) as Array<[string, any]>) {
            if (typeof factory !== "function") continue;
            const src = factory.toString();
            if (!src.includes("navId") || src.length > 180000) continue;

            navIdRe.lastIndex = 0;
            const validNavMatches: Array<{ navId: string; propsBody: string; index: number; }> = [];
            let m: RegExpExecArray | null;

            while ((m = navIdRe.exec(src)) !== null) {
                const navId = m[1];
                if (IGNORED_STATIC_NAVIDS.has(navId) || navId.startsWith("vc-cme-")) continue;
                const braceIdx = findEnclosingBraceStart(src, m.index);
                if (braceIdx === -1) continue;
                const propsBody = extractBalancedObject(src, braceIdx);
                if (!propsBody || !isContextMenuNavProps(propsBody)) continue;
                validNavMatches.push({ navId, propsBody, index: m.index });
            }

            if (validNavMatches.length === 0) continue;

            const uniqueNavIds = Array.from(new Set(validNavMatches.map(v => v.navId)));

            if (uniqueNavIds.length === 1) {
                const navId = uniqueNavIds[0];
                const extracted = extractNodesFromModuleSource(src, navId, req, new Set<string>(), modId, 0, navId.startsWith("vc-"));
                const prev = discoveredMap.get(navId) ?? [];
                discoveredMap.set(navId, dedupeExtractedNodes([...prev, ...extracted]));
            } else {
                const imports = parseModuleImports(src);
                const { varToModId } = parseLocalVarBindings(src, imports);
                for (const match of validNavMatches) {
                    const propsMap = parseTopLevelProps(match.propsBody);
                    const childrenExpr = propsMap.get("children") ?? match.propsBody;
                    const visited = new Set<string>([modId]);
                    const consumed = new Set<string>();
                    const direct = extractNodesFromJsxSlice(
                        childrenExpr,
                        match.navId,
                        imports,
                        varToModId,
                        req,
                        visited,
                        0,
                        match.navId.startsWith("vc-"),
                        consumed
                    );
                    const helpers = extractReferencedHelperNodes(
                        childrenExpr,
                        match.navId,
                        imports,
                        varToModId,
                        req,
                        visited,
                        0,
                        consumed
                    );
                    const prev = discoveredMap.get(match.navId) ?? [];
                    discoveredMap.set(match.navId, dedupeExtractedNodes([...prev, ...direct, ...helpers]));
                }
            }
        }
    } catch (err) {
        console.error("[ContextMenuEditor] Static menu discovery error:", err);
    }

    try {
        scanPluginContextMenus(req, discoveredMap);
    } catch (err) {
        console.error("[ContextMenuEditor] Plugin context menu scan error:", err);
    }

    const batch: Array<{ navId: string; nodes: ExtractedNode[]; }> = [];
    let itemsFound = 0;

    const countNodes = (list: ExtractedNode[]): number => {
        let n = 0;
        for (const item of list) {
            if (item.kind === "item") {
                n++;
                if (item.children) n += countNodes(item.children);
            }
        }
        return n;
    };

    for (const [navId, nodes] of discoveredMap.entries()) {
        batch.push({ navId, nodes });
        itemsFound += countNodes(nodes);
    }

    if (batch.length > 0) {
        recordStaticDiscoveredMenusBatch(batch);
    }

    return { menusFound: batch.length, itemsFound };
}

export function scheduleBackgroundMenuDiscovery(): () => void {
    const timer = setTimeout(() => {
        if (!staticDiscoveryCompleted) {
            try { runStaticMenuDiscovery(false); } catch { }
        }
    }, 3500);
    return () => clearTimeout(timer);
}

export function getLiveIconComponent(navId: string, itemId: string): any {
    return liveIconRegistry.get(`${navId}::${itemId}`);
}

export function getTwemojiUrl(unicode: string): string | undefined {
    try {
        const fn = TwemojiModule?.getURL ?? TwemojiAltModule?.getURL;
        if (typeof fn !== "function") return undefined;
        const direct = fn(unicode);
        if (typeof direct === "string" && direct.length > 0) return direct;
        const stripped = unicode.replace(/\uFE0F/g, "");
        if (stripped !== unicode) {
            const alt = fn(stripped);
            if (typeof alt === "string" && alt.length > 0) return alt;
        }
    } catch { }
    return undefined;
}

function getComponentName(type: any): string {
    if (!type) return "Unknown";
    if (typeof type === "string") return type;
    return type.displayName || type.name || type.render?.displayName || type.render?.name || "Component";
}

function extractTextFromNode(node: any, depth = 0): string {
    if (depth > 4 || node == null || typeof node === "boolean") return "";
    if (typeof node === "string" || typeof node === "number") return String(node);
    if (Array.isArray(node)) return node.map(c => extractTextFromNode(c, depth + 1)).filter(Boolean).join(" ").trim();
    if (React.isValidElement<any>(node)) return extractTextFromNode(node.props?.children, depth + 1);
    return "";
}

function flattenElements(node: any, out: React.ReactElement<any>[] = []): React.ReactElement<any>[] {
    if (node == null || typeof node === "boolean" || typeof node === "string" || typeof node === "number") return out;
    if (Array.isArray(node)) {
        for (const c of node) flattenElements(c, out);
        return out;
    }
    if (React.isValidElement<any>(node)) {
        if (node.type === React.Fragment) flattenElements(node.props?.children, out);
        else out.push(node);
    }
    return out;
}

function isMenuSeparator(el: React.ReactElement<any>): boolean {
    if (Menu?.MenuSeparator && el.type === Menu.MenuSeparator) return true;
    if (/separator/i.test(getComponentName(el.type))) return true;
    const p = el.props;
    return Boolean(
        p &&
        typeof el.type !== "string" &&
        p.id === undefined &&
        p.label === undefined &&
        p.children === undefined &&
        p.action === undefined &&
        p.render === undefined &&
        p.control === undefined &&
        Object.keys(p).length === 0
    );
}

function isMenuGroup(el: React.ReactElement<any>): boolean {
    if (Menu?.MenuGroup && el.type === Menu.MenuGroup) return true;
    if (getComponentName(el.type) === "MenuGroup") return true;
    const p = el.props;
    return Boolean(
        p &&
        p.children !== undefined &&
        p.id === undefined &&
        p.label === undefined &&
        p.action === undefined &&
        p.render === undefined &&
        p.control === undefined &&
        p.checked === undefined &&
        typeof el.type !== "string"
    );
}

function isLikelyMenuItemElement(el: React.ReactElement<any>): boolean {
    if (typeof el.type === "string") return false;
    if (
        (Menu?.MenuItem && el.type === Menu.MenuItem) ||
        (Menu?.MenuCheckboxItem && el.type === Menu.MenuCheckboxItem) ||
        (Menu?.MenuRadioItem && el.type === Menu.MenuRadioItem) ||
        (Menu?.MenuControlItem && el.type === Menu.MenuControlItem)
    ) {
        return true;
    }
    const p = el.props ?? {};
    return Boolean(
        typeof p.id === "string" ||
        p.label !== undefined ||
        typeof p.action === "function" ||
        typeof p.control === "function" ||
        typeof p.render === "function" ||
        p.checked !== undefined
    );
}

function inspectSubmenuChildrenDynamicity(navId: string, childrenProp: any): {
    canExtract: boolean;
    looksVariable: boolean;
} {
    if (childrenProp == null || typeof childrenProp === "function" || typeof childrenProp === "boolean") {
        return { canExtract: false, looksVariable: false };
    }
    const flat = flattenElements(childrenProp);
    if (flat.length === 0) return { canExtract: false, looksVariable: false };
    let foundItem = false;
    let looksVariable = false;

    const inspect = (list: React.ReactElement<any>[]): boolean => {
        for (const el of list) {
            if (isMenuSeparator(el)) continue;
            if (isMenuGroup(el)) {
                if (!inspect(flattenElements(el.props?.children))) return false;
                continue;
            }
            if (isLikelyMenuItemElement(el)) {
                foundItem = true;
                const p = el.props ?? {};
                const rawId = typeof p.id === "string" ? p.id : "";
                const rawLabel = typeof p.label === "string" ? p.label : extractTextFromNode(p.label);

                if (rawId && !/^devmode-copy-id-/i.test(rawId)) {
                    if (
                        SNOWFLAKE_TEST_RE.test(rawId) ||
                        UUID_TEST_RE.test(rawId) ||
                        URL_TEST_RE.test(rawId) ||
                        normalizeItemId(rawId, rawLabel) === "*" ||
                        /^remove-emoji-reactions-/i.test(rawId) ||
                        /\p{Extended_Pictographic}/u.test(rawId)
                    ) {
                        looksVariable = true;
                    }
                }
                if (rawId && isLikelySpellcheckSuggestionItem(navId, rawId, rawLabel)) {
                    looksVariable = true;
                }
                if (
                    p.group === "input-devices" ||
                    p.group === "output-devices" ||
                    p.group === "video-devices" ||
                    p.group === "languages"
                ) {
                    looksVariable = true;
                }
                if (p.children !== undefined) {
                    if (isVariableSubmenu(rawId, rawLabel)) {
                        looksVariable = true;
                    } else if (!looksVariable) {
                        const nested = inspectSubmenuChildrenDynamicity(navId, p.children);
                        if (nested.looksVariable) looksVariable = true;
                    }
                }
                continue;
            }
            return false;
        }
        return true;
    };

    const ok = inspect(flat) && foundItem;
    return { canExtract: ok, looksVariable };
}

function isQuickReactGroup(el: React.ReactElement<any>): boolean {
    const flat = flattenElements(el.props?.children);
    if (flat.length === 0) return false;
    if (flat.some(c => typeof c.props?.id === "string" && /^quickreact/i.test(c.props.id))) return true;
    return Boolean(
        typeof el.props?.className === "string" &&
        el.props.className.length > 0 &&
        flat.every(c => c.props?.label === undefined)
    );
}

export function parseEmojiInfo(raw: string): { urlPart: string; cdnUrl?: string; unicode?: string; } {
    const trimmed = raw.trim();
    const angleMatch = trimmed.match(/^<(a?):([a-zA-Z0-9_]+):(\d{16,22})>$/);
    if (angleMatch) {
        const [, animated, name, id] = angleMatch;
        return {
            urlPart: `${encodeURIComponent(name)}:${id}`,
            cdnUrl: `https://cdn.discordapp.com/emojis/${id}.${animated ? "gif" : "webp"}?size=48`,
        };
    }
    const colonMatch = trimmed.match(/^([a-zA-Z0-9_]+):(\d{16,22})$/);
    if (colonMatch) {
        const [, name, id] = colonMatch;
        return {
            urlPart: `${encodeURIComponent(name)}:${id}`,
            cdnUrl: `https://cdn.discordapp.com/emojis/${id}.webp?size=48`,
        };
    }
    if (/^\d{16,22}$/.test(trimmed)) {
        return {
            urlPart: `e:${trimmed}`,
            cdnUrl: `https://cdn.discordapp.com/emojis/${trimmed}.webp?size=48`,
        };
    }
    return {
        urlPart: encodeURIComponent(trimmed),
        cdnUrl: getTwemojiUrl(trimmed),
        unicode: trimmed,
    };
}

function normalizePaintAttr(raw: string | null): string | undefined {
    if (raw == null) return undefined;
    const trimmed = raw.trim().toLowerCase();
    if (!trimmed) return undefined;
    if (trimmed === "none" || trimmed === "transparent") return "none";
    if (trimmed.startsWith("url(")) return raw.trim();
    return "currentColor";
}

export function serializeSvgElement(svgEl: SVGElement): Omit<ScrapedIcon, "id" | "name"> | null {
    if (svgEl.querySelector("filter")) return null;
    const clone = svgEl.cloneNode(true) as SVGElement;

    let viewBox = clone.getAttribute("viewBox")?.trim();
    if (!viewBox) {
        const w = parseFloat(clone.getAttribute("width") || "") || svgEl.getBoundingClientRect().width || 24;
        const h = parseFloat(clone.getAttribute("height") || "") || svgEl.getBoundingClientRect().height || 24;
        viewBox = `0 0 ${Math.round(w)} ${Math.round(h)}`;
    }
    if (viewBox === "0 0 17 22") return null;

    const computedRoot = typeof window !== "undefined" ? window.getComputedStyle(svgEl) : null;
    const rawRootFill = clone.getAttribute("fill");
    const rawRootStroke = clone.getAttribute("stroke");

    let fill = normalizePaintAttr(rawRootFill);
    if (fill === undefined) fill = computedRoot?.fill === "none" ? "none" : "currentColor";
    const stroke = normalizePaintAttr(rawRootStroke);
    const strokeWidth = clone.getAttribute("stroke-width") ?? undefined;
    const strokeLinecap = clone.getAttribute("stroke-linecap") ?? undefined;
    const strokeLinejoin = clone.getAttribute("stroke-linejoin") ?? undefined;

    const origEls = Array.from(svgEl.querySelectorAll("*"));
    const cloneEls = Array.from(clone.querySelectorAll("*"));

    for (let i = 0; i < cloneEls.length; i++) {
        const el = cloneEls[i];
        const origEl = origEls[i];
        const tag = el.tagName.toLowerCase();
        if (tag === "script" || tag === "foreignobject") {
            el.remove();
            continue;
        }
        const inlineStyle = el.getAttribute("style") || "";
        const rawFill = el.getAttribute("fill");
        const rawStroke = el.getAttribute("stroke");

        if (rawFill !== null) {
            const norm = normalizePaintAttr(rawFill);
            if (norm) el.setAttribute("fill", norm);
        } else if (/fill\s*:\s*none/i.test(inlineStyle)) {
            el.setAttribute("fill", "none");
        }

        if (rawStroke !== null) {
            const norm = normalizePaintAttr(rawStroke);
            if (norm) el.setAttribute("stroke", norm);
        } else if (/stroke\s*:\s*none/i.test(inlineStyle)) {
            el.setAttribute("stroke", "none");
        }

        if (SHAPE_TAGS.has(tag) && !el.hasAttribute("fill") && !el.hasAttribute("stroke") && origEl && typeof window !== "undefined") {
            const cs = window.getComputedStyle(origEl);
            if (fill === "none" && cs.fill && cs.fill !== "none" && cs.fill !== "rgba(0, 0, 0, 0)") {
                el.setAttribute("fill", "currentColor");
            }
            if (!stroke && cs.stroke && cs.stroke !== "none" && cs.stroke !== "rgba(0, 0, 0, 0)") {
                el.setAttribute("stroke", "currentColor");
            }
        }

        el.removeAttribute("class");
        el.removeAttribute("style");
        for (const attr of Array.from(el.attributes)) {
            if (attr.name.startsWith("data-") || attr.name.startsWith("aria-")) el.removeAttribute(attr.name);
        }
    }

    const innerHtml = clone.innerHTML.trim();
    if (!innerHtml) return null;
    if (innerHtml.includes('opacity="0.55"')) return null;
    if (!/<(path|rect|polygon|polyline|line)\b/i.test(innerHtml)) return null;

    return { viewBox, fill, stroke, strokeWidth, strokeLinecap, strokeLinejoin, innerHtml };
}

function getElementClassString(el: Element | null | undefined): string {
    if (!el) return "";
    const cls = (el as any).className;
    if (typeof cls === "string") return cls;
    if (cls && typeof cls.baseVal === "string") return cls.baseVal;
    return "";
}

function findIconSvgInMenuItem(itemEl: Element, isSubmenu?: boolean): SVGElement | null {
    const role = itemEl.getAttribute("role");
    if (role === "menuitemcheckbox" || role === "menuitemradio" || itemEl.hasAttribute("aria-checked")) {
        return null;
    }
    const allSvgs = Array.from(itemEl.querySelectorAll("svg")) as SVGElement[];
    if (allSvgs.length === 0) return null;
    if (isSubmenu && allSvgs.length === 1) return null;

    const filtered = allSvgs.filter(svg => {
        if (svg.querySelector('filter, [class*="radio" i], [class*="checkbox" i]')) return false;
        const svgCls = getElementClassString(svg);
        const parentCls = getElementClassString(svg.parentElement);
        if (/caret|chevron|radio|checkbox|gem/i.test(svgCls) || /caret|chevron|radio|checkbox|gem/i.test(parentCls)) return false;
        return true;
    });
    return filtered.length > 0 ? filtered[0] : null;
}

function normalizeMatchText(raw: string | null | undefined): string {
    return (raw ?? "").replace(/\s+/g, " ").trim().toLowerCase();
}

function findMenuItemElement(
    menuEl: Element,
    allMenuItems: Element[],
    navId: string,
    target: DomScrapeTarget
): Element | null {
    if (target.rawDomId) {
        const exactId = `${navId}-${target.rawDomId}`;
        const direct = menuEl.querySelector(`[id="${CSS.escape(exactId)}"]`) ?? document.getElementById(exactId);
        if (direct) return direct;
        const lowerExact = exactId.toLowerCase();
        const lowerSlug = `${navId}-${target.rawDomId.replace(/\s+/g, "-")}`.toLowerCase();
        const byId = allMenuItems.find(el => {
            const eid = (el.getAttribute("id") ?? "").toLowerCase();
            return eid === lowerExact || eid === lowerSlug;
        });
        if (byId) return byId;
    }

    const wantLabel = normalizeMatchText(target.label);
    if (!wantLabel) return null;

    const byLabelNode = allMenuItems.filter(el => {
        const labelNode = el.querySelector('[class*="label"]');
        return labelNode ? normalizeMatchText(labelNode.textContent) === wantLabel : false;
    });
    if (byLabelNode.length === 1) return byLabelNode[0];

    const byFullText = allMenuItems.filter(el => normalizeMatchText(el.textContent) === wantLabel);
    if (byFullText.length === 1) return byFullText[0];
    return null;
}

function scrapeMenuIconsFromDom(navId: string, targets: DomScrapeTarget[], onlyMissing = false) {
    if (targets.length === 0 || typeof document === "undefined") return;
    const menuEl =
        document.getElementById(navId) ??
        document.querySelector(`[role="menu"][id="${CSS.escape(navId)}"]`) ??
        document.querySelector('[role="menu"]');
    if (!menuEl) return;

    const allMenuItems = Array.from(menuEl.querySelectorAll('[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]'));
    const existingMenu = onlyMissing ? getMenuData(navId) : undefined;

    for (const target of targets) {
        if (onlyMissing && existingMenu?.items[target.uniqueId]?.defaultIconId) continue;
        const itemEl = findMenuItemElement(menuEl, allMenuItems, navId, target);
        if (!itemEl) continue;
        const svgEl = findIconSvgInMenuItem(itemEl, target.isSubmenu);
        if (!svgEl) continue;
        const serialized = serializeSvgElement(svgEl);
        if (serialized) registerScrapedIcon(navId, target.uniqueId, target.label, serialized);
    }
}

function scheduleDomIconScrape(navId: string, targets: DomScrapeTarget[]) {
    if (targets.length === 0 || typeof window === "undefined") return;
    window.requestAnimationFrame(() => {
        setTimeout(() => {
            try { scrapeMenuIconsFromDom(navId, targets, false); } catch { }
        }, 30);
        setTimeout(() => {
            try { scrapeMenuIconsFromDom(navId, targets, true); } catch { }
        }, 150);
    });
}

function extractCleanTabLabel(el: Element): string {
    const clone = el.cloneNode(true) as Element;
    for (const junk of Array.from(clone.querySelectorAll('svg, img, [class*="badge" i], [class*="pill" i], [class*="tag" i], [class*="offer" i], [class*="hiddenVisually" i]'))) {
        junk.remove();
    }
    return (clone.textContent ?? "").replace(/\s+/g, " ").trim();
}

function findDirectTabIconSvg(el: Element): SVGElement | null {
    const svgs = Array.from(el.querySelectorAll("svg")) as SVGElement[];
    for (const svg of svgs) {
        if (svg.closest('[class*="badge" i], [class*="trial" i], [class*="avatar" i]')) continue;
        const svgCls = getElementClassString(svg);
        const parentCls = getElementClassString(svg.parentElement);
        if (/caret|chevron|badge|external|close|clear|spinner/i.test(svgCls)) continue;
        if (/caret|chevron|badge|external|close|clear|spinner/i.test(parentCls)) continue;

        const rect = svg.getBoundingClientRect();
        const w = rect.width || parseFloat(svg.getAttribute("width") || "0");
        const h = rect.height || parseFloat(svg.getAttribute("height") || "0");
        if (w < 14 || w > 30 || h < 14 || h > 30) continue;
        return svg;
    }
    return null;
}

export function scrapeSettingsTabIcons(): number {
    if (typeof document === "undefined") return 0;

    const itemNodes = document.querySelectorAll(
        '[data-list-id="settings-sidebar"] [data-list-item-id^="settings-sidebar___"], [data-settings-sidebar-item], [aria-label="Settings pages"] [role="link"], [class*="standardSidebarView"] [role="tablist"] [role="tab"]'
    );
    if (itemNodes.length === 0) return 0;

    let count = 0;
    const seen = new Set<Element>();

    for (const rawNode of Array.from(itemNodes)) {
        if (rawNode.closest(".vc-cme-studio")) continue;
        const contentEl = rawNode.querySelector('[class*="itemContent"]') ?? rawNode;
        if (seen.has(contentEl)) continue;
        seen.add(contentEl);
        if (contentEl.querySelector('input, textarea, [class*="avatar" i]')) continue;

        const svg = findDirectTabIconSvg(contentEl);
        if (!svg) continue;

        const label = extractCleanTabLabel(contentEl);
        if (!label || label.length > 42) continue;

        const serialized = serializeSvgElement(svg);
        if (!serialized) continue;

        registerStandaloneScrapedIcon(label, serialized);
        count++;
    }
    return count;
}

export function startSettingsIconScraper(): () => void {
    if (typeof document === "undefined") return () => { };

    const checkAndScrape = () => {
        const root = document.querySelector(
            '[data-list-id="settings-sidebar"], [aria-label="Settings pages"], [class*="standardSidebarView"] [role="tablist"]'
        );
        if (!root || scrapedSettingsRoots.has(root)) return;
        scrapedSettingsRoots.add(root);

        setTimeout(() => {
            try { scrapeSettingsTabIcons(); } catch { }
        }, 50);

        setTimeout(() => {
            try { scrapeSettingsTabIcons(); } catch { }
        }, 450);
    };

    let observer: MutationObserver | null = null;
    if (typeof MutationObserver !== "undefined" && document.documentElement) {
        observer = new MutationObserver(() => checkAndScrape());
        observer.observe(document.documentElement, { childList: true, subtree: true });
    }

    const interval = setInterval(checkAndScrape, 1000);
    checkAndScrape();

    return () => {
        clearInterval(interval);
        if (observer) observer.disconnect();
    };
}

export function buildProtectedInnerHtml(icon: ScrapedIcon): string {
    const cacheKey = `${icon.id}:${icon.fill ?? ""}:${icon.innerHtml.length}`;
    const cached = protectedHtmlCache.get(cacheKey);
    if (cached !== undefined) return cached;
    if (typeof document === "undefined") return icon.innerHtml;

    const temp = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    temp.innerHTML = icon.innerHtml;
    const rootFillIsNone = icon.fill === "none";

    const walk = (el: Element, inheritedFillNone: boolean) => {
        const rawFill = el.getAttribute("fill");
        const rawStroke = el.getAttribute("stroke");
        const ownFillNone = rawFill === "none" || rawFill === "transparent";
        const ownFillSet = rawFill !== null && !ownFillNone;
        const effectiveFillNone = ownFillNone || (!ownFillSet && inheritedFillNone);

        const styleParts: string[] = [];
        if (effectiveFillNone) styleParts.push("fill:none !important");
        if (rawStroke === "none" || rawStroke === "transparent") styleParts.push("stroke:none !important");
        if (styleParts.length > 0) el.setAttribute("style", styleParts.join(";"));

        for (const child of Array.from(el.children)) walk(child, effectiveFillNone);
    };

    for (const child of Array.from(temp.children)) walk(child, rootFillIsNone);
    const result = temp.innerHTML;
    protectedHtmlCache.set(cacheKey, result);
    return result;
}

function getScrapedIconRenderer(iconId: string): React.ComponentType<any> | null {
    const icon = getScrapedIcon(iconId) ?? getDiscordLibraryIcon(iconId);
    if (!icon) return null;

    const cacheKey = `${icon.id}:${icon.innerHtml.length}`;
    const cached = scrapedRendererCache.get(cacheKey);
    if (cached) return cached;

    const safeHtml = buildProtectedInnerHtml(icon);

    const Comp: React.ComponentType<any> = (props?: any) => (
        <svg
            className={props?.className ? `${props.className} vc-cme-menu-svg` : "vc-cme-menu-svg"}
            viewBox={icon.viewBox}
            width={20}
            height={20}
            fill={icon.fill ?? "currentColor"}
            stroke={icon.stroke}
            strokeWidth={icon.strokeWidth}
            strokeLinecap={icon.strokeLinecap as any}
            strokeLinejoin={icon.strokeLinejoin as any}
            aria-hidden="true"
            style={{
                width: 20,
                height: 20,
                flexShrink: 0,
                display: "block",
                fill: icon.fill === "none" ? "none" : undefined,
            }}
            dangerouslySetInnerHTML={{ __html: safeHtml }}
        />
    );

    scrapedRendererCache.set(cacheKey, Comp);
    return Comp;
}

export function DefaultQuickEditPenSvg({ size = 20, className }: { size?: number; className?: string; }) {
    return (
        <svg
            className={className ? `${className} vc-cme-menu-svg` : "vc-cme-menu-svg"}
            viewBox="0 0 24 24"
            width={size}
            height={size}
            fill="currentColor"
            aria-hidden="true"
            style={{ width: size, height: size, flexShrink: 0, display: "block" }}
        >
            <path d="m13.96 5.46 4.58 4.58a1 1 0 0 0 1.42 0l1.38-1.38a2 2 0 0 0 0-2.82l-3.18-3.18a2 2 0 0 0-2.82 0l-1.38 1.38a1 1 0 0 0 0 1.42ZM2.11 20.16l.73-4.22a3 3 0 0 1 .83-1.61l7.87-7.87a1 1 0 0 1 1.42 0l4.58 4.58a1 1 0 0 1 0 1.42l-7.87 7.87a3 3 0 0 1-1.6.83l-4.23.73a1.5 1.5 0 0 1-1.73-1.73Z" />
        </svg>
    );
}

function getQuickEditPenIcon(): React.ComponentType<any> {
    const editIconId =
        getMenuData("message")?.items?.["edit"]?.defaultIconId ??
        getMenuData("message-actions")?.items?.["edit"]?.defaultIconId;
    if (editIconId) {
        const scraped = getScrapedIconRenderer(editIconId);
        if (scraped) return scraped;
    }
    return DefaultQuickEditPenSvg;
}

function resolveTargetIconMode(isSubmenu: boolean, origIconProp?: IconPropMode): IconPropMode {
    if (!detectedNativeIconMode || !detectedNativeSubmenuIconMode) {
        detectMenuIconModeFromWebpack();
    }
    if (isSubmenu) return detectedNativeSubmenuIconMode ?? detectedNativeIconMode ?? origIconProp ?? "leadingAccessory";
    return detectedNativeIconMode ?? origIconProp ?? "leadingAccessory";
}

function applyIconToProps(
    targetProps: Record<string, any>,
    comp: React.ComponentType<any> | null,
    mode: IconPropMode,
    origProps?: Record<string, any>
) {
    if (origProps) {
        if ("icon" in origProps) targetProps.icon = undefined;
        if ("iconLeft" in origProps) targetProps.iconLeft = undefined;
        if ("leadingAccessory" in origProps) targetProps.leadingAccessory = undefined;
    }
    if (!comp) return;
    if (mode === "leadingAccessory") {
        if (detectedLeadingShape === "element") targetProps.leadingAccessory = React.createElement(comp);
        else if (detectedLeadingShape === "function") targetProps.leadingAccessory = comp;
        else targetProps.leadingAccessory = { type: "icon", icon: comp };
    } else if (mode === "iconLeft") {
        targetProps.iconLeft = comp;
    } else {
        targetProps.icon = comp;
    }
}

function applyColorToProps(
    targetProps: Record<string, any>,
    customColor: CustomColorId | undefined,
    origProps?: Record<string, any>
) {
    if (!customColor) return;
    if (customColor === "danger" || customColor === "default") {
        targetProps.color = customColor;
        return;
    }
    targetProps.color = "default";
    const baseCls = typeof origProps?.className === "string" ? origProps.className : "";
    const colorCls = `vc-cme-color-${customColor}`;
    targetProps.className = baseCls ? `${baseCls} ${colorCls}` : colorCls;
}

function escapeRegExp(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function extractMenuContext(firstArg: any): MenuContextArgs {
    const user = firstArg?.user ?? firstArg?.message?.author;
    const guildId = firstArg?.guildId ?? firstArg?.guild?.id ?? firstArg?.channel?.guild_id;
    let nick: string | undefined;
    if (guildId && user?.id) {
        try {
            nick = GuildMemberStore?.getNick?.(guildId, user.id) ?? undefined;
        } catch { }
    }

    const rawNames = [
        nick,
        firstArg?.member?.nick,
        user?.globalName,
        user?.global_name,
        user?.username,
    ];
    const uniqueNames: string[] = [];
    for (const n of rawNames) {
        if (typeof n === "string") {
            const t = n.trim();
            if (t.length >= 2 && !uniqueNames.includes(t)) uniqueNames.push(t);
        }
    }
    uniqueNames.sort((a, b) => b.length - a.length);

    let selectionText: string | undefined;
    if (typeof firstArg?.text === "string" && firstArg.text.trim()) {
        selectionText = firstArg.text.trim();
    } else if (typeof window !== "undefined") {
        try {
            const sel = window.getSelection?.()?.toString?.()?.trim();
            if (sel) selectionText = sel;
        } catch { }
    }

    return {
        channelId: firstArg?.channel?.id ?? firstArg?.message?.channel_id,
        messageId: firstArg?.message?.id,
        userNames: uniqueNames,
        userDisplayName: uniqueNames[0],
        channelName: typeof firstArg?.channel?.name === "string" ? firstArg.channel.name.trim() : undefined,
        guildName: typeof firstArg?.guild?.name === "string" ? firstArg.guild.name.trim() : undefined,
        roleName: typeof firstArg?.role?.name === "string" ? firstArg.role.name.trim() : undefined,
        selectionText,
    };
}

function templatizeLiveLabel(rawLabel: string, itemId: string, navId: string, ctx: MenuContextArgs): string {
    let out = rawLabel.trim();
    if (!out) return out;

    for (const name of ctx.userNames) {
        if (out.length <= name.length) continue;
        const re = new RegExp(`(@?)${escapeRegExp(name)}(?=$|\\s|[.,!?:;)])`, "g");
        if (re.test(out)) {
            out = out.replace(re, "<user>");
            break;
        }
    }

    if (ctx.channelName && ctx.channelName.length >= 2 && out.length > ctx.channelName.length) {
        const re = new RegExp(`#?${escapeRegExp(ctx.channelName)}(?=$|\\s|[.,!?:;)])`, "g");
        if (re.test(out)) out = out.replace(re, "<channel>");
    }

    if (ctx.guildName && ctx.guildName.length >= 2 && out.length > ctx.guildName.length) {
        const re = new RegExp(`${escapeRegExp(ctx.guildName)}(?=$|\\s|[.,!?:;)])`, "g");
        if (re.test(out)) out = out.replace(re, "<server>");
    }

    if (ctx.roleName && ctx.roleName.length >= 2 && out.length > ctx.roleName.length) {
        const re = new RegExp(`@?${escapeRegExp(ctx.roleName)}(?=$|\\s|[.,!?:;)])`, "g");
        if (re.test(out)) out = out.replace(re, "<role>");
    }

    if (ctx.selectionText && ctx.selectionText.length >= 2 && out.length > ctx.selectionText.length) {
        const re = new RegExp(escapeRegExp(ctx.selectionText), "g");
        if (re.test(out)) out = out.replace(re, "<selection>");
    }

    return templatizeDynamicLabel(out, itemId, navId);
}

function resolveDynamicCustomLabel(template: string, ctx: MenuContextArgs, liveOrigLabel?: string): string {
    let out = template;
    if (ctx.userDisplayName) out = out.replace(/<user>/gi, ctx.userDisplayName);
    if (ctx.channelName) out = out.replace(/<channel>/gi, `#${ctx.channelName}`);
    if (ctx.guildName) out = out.replace(/<server>/gi, ctx.guildName);
    if (ctx.roleName) out = out.replace(/<role>/gi, `@${ctx.roleName}`);
    if (ctx.selectionText) out = out.replace(/<selection>/gi, ctx.selectionText);
    if (liveOrigLabel) {
        out = out.replace(/<(suggestion|selection|emoji|device|input device|output device|video device|language|value|label|original)>/gi, liveOrigLabel);
    }
    return out;
}

function buildQuickEditItem(navId: string): React.ReactElement<any> {
    const appearance = getQuickEditAppearance();
    const itemProps: Record<string, any> = {
        id: QUICK_EDIT_ITEM_ID,
        label: appearance.label?.trim() || "Edit Context Menu...",
        action: () => openMenuEditorModal(navId),
    };
    applyColorToProps(itemProps, appearance.customColor);

    const mode = resolveTargetIconMode(false);
    if (appearance.customIcon === "") {
        applyIconToProps(itemProps, null, mode);
    } else if (typeof appearance.customIcon === "string" && appearance.customIcon.length > 0) {
        const comp = getScrapedIconRenderer(appearance.customIcon) ?? getQuickEditPenIcon();
        applyIconToProps(itemProps, comp, mode);
    } else {
        applyIconToProps(itemProps, getQuickEditPenIcon(), mode);
    }

    return <Menu.MenuItem key={QUICK_EDIT_ITEM_ID} {...itemProps} />;
}

function stripTrailingSeparatorsInGroup(groupEl: React.ReactElement<any>): React.ReactElement<any> | null {
    const rawKids = groupEl.props?.children;
    if (rawKids == null) return null;
    const flat = flattenElements(rawKids);
    while (flat.length > 0 && isMenuSeparator(flat[flat.length - 1])) {
        flat.pop();
    }
    if (flat.length === 0) return null;
    if (Array.isArray(rawKids) && flat.length === rawKids.length) return groupEl;
    return React.cloneElement(groupEl, {}, flat);
}

function isGroupEmpty(el: React.ReactElement<any>): boolean {
    if (!isMenuGroup(el)) return false;
    const flat = flattenElements(el.props?.children);
    return flat.every(c => isMenuSeparator(c));
}

function appendQuickEditToGroups(groups: any[], navId: string) {
    for (let i = groups.length - 1; i >= 0; i--) {
        const el = groups[i];
        if (
            React.isValidElement<any>(el) &&
            (el.key === QUICK_EDIT_GROUP_KEY ||
                el.key === QUICK_EDIT_SEP_KEY ||
                el.props?.id === QUICK_EDIT_ITEM_ID)
        ) {
            groups.splice(i, 1);
        }
    }

    while (groups.length > 0) {
        const last = groups[groups.length - 1];
        if (last == null || typeof last === "boolean") {
            groups.pop();
            continue;
        }
        if (React.isValidElement<any>(last)) {
            if (isMenuSeparator(last) || isGroupEmpty(last)) {
                groups.pop();
                continue;
            }
            if (isMenuGroup(last) && !isQuickReactGroup(last)) {
                const cleaned = stripTrailingSeparatorsInGroup(last);
                if (!cleaned) {
                    groups.pop();
                    continue;
                }
                groups[groups.length - 1] = cleaned;
            }
        }
        break;
    }

    const quickEditItem = buildQuickEditItem(navId);
    const lastEl = groups[groups.length - 1];
    const hasBareTrailingItem =
        groups.length > 0 &&
        React.isValidElement<any>(lastEl) &&
        !isMenuGroup(lastEl);

    if (hasBareTrailingItem) {
        groups.push(<Menu.MenuSeparator key={QUICK_EDIT_SEP_KEY} />);
        groups.push(quickEditItem);
    } else {
        groups.push(
            <Menu.MenuGroup key={QUICK_EDIT_GROUP_KEY}>
                {quickEditItem}
            </Menu.MenuGroup>
        );
    }
}

function replaceEmojiInTree(
    node: React.ReactElement<any>,
    replacement: React.ReactElement<any>,
    label: string,
    depth = 0
): { element: React.ReactElement<any>; preservedWrapper: boolean; } {
    if (depth > 6) return { element: replacement, preservedWrapper: false };

    if (node.type === "img") {
        const merged = React.isValidElement<any>(replacement) && replacement.type === "img" && node.props?.className
            ? React.cloneElement(replacement, { className: node.props.className })
            : replacement;
        return { element: merged, preservedWrapper: false };
    }

    if (typeof node.type === "string") {
        const kids = node.props?.children;
        if (kids == null) return { element: React.cloneElement(node, {}, replacement), preservedWrapper: true };
        if (Array.isArray(kids)) {
            let replaced = false;
            const nextKids = kids.map(child => {
                if (!replaced && React.isValidElement<any>(child)) {
                    replaced = true;
                    return replaceEmojiInTree(child, replacement, label, depth + 1).element;
                }
                return child;
            });
            return { element: React.cloneElement(node, {}, replaced ? nextKids : replacement), preservedWrapper: true };
        }
        if (React.isValidElement<any>(kids)) {
            const inner = replaceEmojiInTree(kids, replacement, label, depth + 1);
            return { element: React.cloneElement(node, {}, inner.element), preservedWrapper: true };
        }
        return { element: React.cloneElement(node, {}, replacement), preservedWrapper: true };
    }

    const props = node.props ?? {};
    if (typeof props.children === "function") {
        const origFn = props.children;
        const nextProps: Record<string, any> = {
            children: (...fnArgs: any[]) => {
                const rendered = origFn(...fnArgs);
                if (!React.isValidElement<any>(rendered)) return rendered;
                const inner = replaceEmojiInTree(rendered, replacement, label, depth + 1);
                return inner.preservedWrapper
                    ? inner.element
                    : <div className="vc-cme-qr-native-box">{inner.element}</div>;
            },
        };
        if (typeof props.text === "string") nextProps.text = label;
        return { element: React.cloneElement(node, nextProps), preservedWrapper: true };
    }

    if (props.children != null) {
        if (React.isValidElement<any>(props.children)) {
            const inner = replaceEmojiInTree(props.children, replacement, label, depth + 1);
            return { element: React.cloneElement(node, {}, inner.element), preservedWrapper: true };
        }
        if (Array.isArray(props.children)) {
            let replaced = false;
            const nextKids = props.children.map((child: any) => {
                if (!replaced && React.isValidElement<any>(child)) {
                    replaced = true;
                    return replaceEmojiInTree(child, replacement, label, depth + 1).element;
                }
                return child;
            });
            if (replaced) return { element: React.cloneElement(node, {}, nextKids), preservedWrapper: true };
        }
    }

    return { element: replacement, preservedWrapper: false };
}

function patchQuickReactGroup(
    groupEl: React.ReactElement<any>,
    quickReactions: [string, string, string, string],
    ctx: MenuContextArgs
): React.ReactElement<any> {
    if (!ctx.channelId || !ctx.messageId) return groupEl;
    if (!quickReactions.some(Boolean)) return groupEl;

    const origChildren = flattenElements(groupEl.props?.children);
    const channelId = ctx.channelId;
    const messageId = ctx.messageId;
    const patched: React.ReactElement<any>[] = [];

    for (let slot = 0; slot < 4; slot++) {
        const customEmoji = quickReactions[slot]?.trim();
        const orig = origChildren[slot];

        if (!customEmoji) {
            if (orig) patched.push(orig);
            continue;
        }

        const info = parseEmojiInfo(customEmoji);
        const doReact = () => {
            RestAPI.put({
                url: `/channels/${channelId}/messages/${messageId}/reactions/${info.urlPart}/@me`,
            }).catch(() => { });
        };

        const emojiNode = info.cdnUrl ? (
            <img
                src={info.cdnUrl}
                alt={customEmoji}
                draggable={false}
                style={{ width: 22, height: 22, objectFit: "contain", display: "block" }}
            />
        ) : (
            <span
                style={{
                    fontSize: 20,
                    lineHeight: 1,
                    width: 22,
                    height: 22,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                }}
            >
                {info.unicode}
            </span>
        );

        const emojiIconRenderer = (iconProps?: any) => (
            info.cdnUrl ? (
                <img
                    src={info.cdnUrl}
                    alt={customEmoji}
                    draggable={false}
                    className={iconProps?.className}
                    style={{ width: 22, height: 22, objectFit: "contain", display: "block" }}
                />
            ) : (
                <span
                    className={iconProps?.className}
                    style={{
                        fontSize: 20,
                        lineHeight: 1,
                        width: 22,
                        height: 22,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                    }}
                >
                    {info.unicode}
                </span>
            )
        );

        const template = orig ?? origChildren[0];
        const itemId = `quickreact-cme-${slot}`;

        if (template) {
            const tp = template.props ?? {};

            if (typeof tp.control === "function") {
                patched.push(
                    React.cloneElement(template, {
                        key: itemId,
                        id: itemId,
                        control: (controlProps: any, ref: any) => (
                            <button
                                ref={ref}
                                type="button"
                                className="vc-cme-qr-native-btn"
                                aria-label={`React with ${customEmoji}`}
                                onClick={() => {
                                    doReact();
                                    controlProps?.onClose?.();
                                    (ContextMenuApi as any)?.closeContextMenu?.();
                                }}
                            >
                                {emojiNode}
                            </button>
                        ),
                    })
                );
            } else if (typeof tp.render === "function") {
                const origRender = tp.render;
                const hasAction = typeof tp.action === "function";
                patched.push(
                    React.cloneElement(template, {
                        key: itemId,
                        id: itemId,
                        "aria-label": `React with ${customEmoji}`,
                        action: doReact,
                        render: (renderProps: any) => {
                            let origEl: any = null;
                            try { origEl = origRender(renderProps); } catch { }
                            if (React.isValidElement<any>(origEl)) {
                                const swapped = replaceEmojiInTree(origEl, emojiNode, customEmoji);
                                if (swapped.preservedWrapper) return swapped.element;
                            }
                            const focused = Boolean(renderProps?.isFocused);
                            if (hasAction) {
                                return (
                                    <div className={`vc-cme-qr-native-box ${focused ? "vc-cme-qr-native-box-focused" : ""}`}>
                                        {emojiNode}
                                    </div>
                                );
                            }
                            return (
                                <button
                                    type="button"
                                    className={`vc-cme-qr-native-btn ${focused ? "vc-cme-qr-native-box-focused" : ""}`}
                                    aria-label={`React with ${customEmoji}`}
                                    onClick={() => {
                                        doReact();
                                        (ContextMenuApi as any)?.closeContextMenu?.();
                                    }}
                                >
                                    {emojiNode}
                                </button>
                            );
                        },
                    })
                );
            } else if (tp.iconLeft !== undefined || tp.icon !== undefined) {
                const nextProps: Record<string, any> = {
                    key: itemId,
                    id: itemId,
                    action: doReact,
                    "aria-label": `React with ${customEmoji}`,
                };
                if (tp.iconLeft !== undefined) nextProps.iconLeft = emojiIconRenderer;
                if (tp.icon !== undefined) nextProps.icon = emojiIconRenderer;
                if (tp.onClick !== undefined) nextProps.onClick = doReact;
                patched.push(React.cloneElement(template, nextProps));
            } else if (tp.children !== undefined) {
                let nextChildren: React.ReactNode = emojiNode;
                if (React.isValidElement<any>(tp.children)) {
                    const swapped = replaceEmojiInTree(tp.children, emojiNode, customEmoji);
                    nextChildren = swapped.preservedWrapper
                        ? swapped.element
                        : <div className="vc-cme-qr-native-box">{swapped.element}</div>;
                }
                const nextProps: Record<string, any> = {
                    key: itemId,
                    id: itemId,
                    "aria-label": `React with ${customEmoji}`,
                    children: nextChildren,
                };
                if (tp.action !== undefined) {
                    nextProps.action = doReact;
                } else {
                    nextProps.onClick = () => {
                        doReact();
                        (ContextMenuApi as any)?.closeContextMenu?.();
                    };
                }
                patched.push(React.cloneElement(template, nextProps));
            } else {
                patched.push(
                    React.cloneElement(template, {
                        key: itemId,
                        id: itemId,
                        icon: emojiIconRenderer,
                        action: doReact,
                        "aria-label": `React with ${customEmoji}`,
                    })
                );
            }
        } else {
            patched.push(
                <Menu.MenuItem key={itemId} id={itemId} icon={emojiIconRenderer} action={doReact} />
            );
        }
    }

    return React.cloneElement(groupEl, {}, patched);
}

function detectLiveVariableItem(
    navId: string,
    rawDomId: string | undefined,
    rawLabel: string,
    props: Record<string, any>
): { id: string; label: string; } | null {
    if (props.group === "input-devices") return { id: "var:input-device", label: "<input device>" };
    if (props.group === "output-devices") return { id: "var:output-device", label: "<output device>" };
    if (props.group === "video-devices") return { id: "var:video-device", label: "<video device>" };
    if (props.group === "languages") return { id: "var:language", label: "<language>" };
    if (rawDomId && /^spellcheck-language-/i.test(rawDomId)) return { id: "var:language", label: "<language>" };
    if (rawDomId && isLikelySpellcheckSuggestionItem(navId, rawDomId, rawLabel)) {
        return { id: "var:suggestion", label: "<suggestion>" };
    }
    return null;
}

function extractMenuTree(navId: string, children: any[], ctx: MenuContextArgs): {
    nodes: ExtractedNode[];
    liveMap: Map<string, LiveItem>;
} {
    const liveMap = new Map<string, LiveItem>();
    const idCounts = new Map<string, number>();
    let anonCounter = 0;

    const extractLevel = (input: any): ExtractedNode[] => {
        const levelNodes: ExtractedNode[] = [];
        let pendingSeparator = false;

        const pushSeparatorIfNeeded = () => {
            if (pendingSeparator && levelNodes.length > 0 && levelNodes[levelNodes.length - 1].kind !== "separator") {
                levelNodes.push({ kind: "separator" });
            }
            pendingSeparator = false;
        };

        const walk = (node: any) => {
            if (node == null || typeof node === "boolean" || typeof node === "string" || typeof node === "number") return;
            if (Array.isArray(node)) {
                for (const child of node) walk(child);
                return;
            }
            if (!React.isValidElement<any>(node)) return;
            if (node.type === React.Fragment) {
                walk(node.props?.children);
                return;
            }
            if (isMenuSeparator(node)) {
                if (levelNodes.length > 0) pendingSeparator = true;
                return;
            }
            if (isMenuGroup(node)) {
                if (node.key === QUICK_EDIT_GROUP_KEY) return;
                if (isQuickReactGroup(node)) {
                    pushSeparatorIfNeeded();
                    const meta: Extract<ExtractedNode, { kind: "item"; }> = {
                        kind: "item",
                        id: QUICKREACT_BAR_ID,
                        label: "Quick Reactions",
                    };
                    levelNodes.push(meta);
                    liveMap.set(QUICKREACT_BAR_ID, {
                        id: QUICKREACT_BAR_ID,
                        element: node,
                        rawLabel: "Quick Reactions",
                        meta,
                        isAtomicGroup: true,
                    });
                    pendingSeparator = true;
                    return;
                }
                const beforeCount = levelNodes.length;
                if (beforeCount > 0) pendingSeparator = true;
                walk(node.props?.children);
                if (levelNodes.length > beforeCount) pendingSeparator = true;
                return;
            }

            const props = node.props ?? {};
            if (
                props.id === QUICK_EDIT_ITEM_ID ||
                props.id === EMPTY_PLACEHOLDER_ID ||
                (typeof props.id === "string" &&
                    (props.id.startsWith(CUSTOM_SUBMENU_PREFIX) ||
                        props.id.startsWith(CUSTOM_ACTION_PREFIX) ||
                        props.id.startsWith(CUSTOM_FAKE_PREFIX) ||
                        props.id.startsWith(`${EMPTY_PLACEHOLDER_ID}-`)))
            ) {
                return;
            }

            pushSeparatorIfNeeded();

            let rawLabel = "";
            if (typeof props.label === "string") rawLabel = props.label;
            else if (props.label != null) rawLabel = extractTextFromNode(props.label);

            const rawDomId = typeof props.id === "string" && props.id.length > 0 ? props.id : undefined;

            let iconProp: IconPropMode | undefined;
            let rawIcon: any;

            if (props.leadingAccessory !== undefined) {
                iconProp = "leadingAccessory";
                if (React.isValidElement(props.leadingAccessory)) {
                    detectedLeadingShape = "element";
                    rawIcon = props.leadingAccessory;
                } else if (typeof props.leadingAccessory === "function") {
                    detectedLeadingShape = "function";
                    rawIcon = props.leadingAccessory;
                } else if (typeof props.leadingAccessory === "object" && props.leadingAccessory !== null) {
                    detectedLeadingShape = "object";
                    rawIcon = props.leadingAccessory.icon;
                }
            } else if (props.iconLeft !== undefined) {
                iconProp = "iconLeft";
                rawIcon = props.iconLeft;
            } else if (props.icon !== undefined) {
                iconProp = "icon";
                rawIcon = props.icon;
            }

            const varMatch = !props.children ? detectLiveVariableItem(navId, rawDomId, rawLabel, props) : null;
            if (varMatch) {
                const existingLive = liveMap.get(varMatch.id);
                const elEntry: LiveElementEntry = {
                    element: node,
                    rawLabel: rawLabel || varMatch.label,
                    rawDomId,
                    iconProp,
                    hasIcon: rawIcon != null,
                };
                if (existingLive) {
                    if (!existingLive.elements) {
                        existingLive.elements = [{
                            element: existingLive.element,
                            rawLabel: existingLive.rawLabel,
                            rawDomId: existingLive.rawDomId,
                            iconProp: existingLive.iconProp,
                            hasIcon: existingLive.hasIcon,
                        }];
                    }
                    existingLive.elements.push(elEntry);
                    return;
                }

                if (rawIcon != null) liveIconRegistry.set(`${navId}::${varMatch.id}`, rawIcon);
                const meta: Extract<ExtractedNode, { kind: "item"; }> = {
                    kind: "item",
                    id: varMatch.id,
                    label: varMatch.label,
                    isVariable: true,
                    isDanger: props.color === "danger",
                };
                levelNodes.push(meta);
                liveMap.set(varMatch.id, {
                    id: varMatch.id,
                    rawDomId,
                    element: node,
                    elements: [elEntry],
                    rawLabel: rawLabel || varMatch.label,
                    meta,
                    iconProp,
                    hasIcon: rawIcon != null,
                });
                return;
            }

            let rawBaseId: string;
            if (rawDomId) rawBaseId = rawDomId;
            else if (typeof node.key === "string" && node.key.length > 0 && !/^\.?\d+$/.test(node.key)) rawBaseId = `key:${node.key}`;
            else if (rawLabel.length > 0) rawBaseId = `label:${rawLabel}`;
            else rawBaseId = `item:${getComponentName(node.type)}:${anonCounter++}`;

            const baseId = normalizeItemId(rawBaseId, rawLabel);
            const count = idCounts.get(baseId) ?? 0;
            idCounts.set(baseId, count + 1);
            const uniqueId = count === 0 ? baseId : `${baseId}#${count + 1}`;
            const label = rawLabel ? templatizeLiveLabel(rawLabel, uniqueId, navId, ctx) : prettifyItemId(uniqueId);
            const isPlugin = uniqueId.startsWith("vc-") || uniqueId.startsWith("vencord-");
            const isSubmenu = Boolean(props.children);

            if (iconProp && !isPlugin) {
                if (isSubmenu) {
                    if (
                        iconProp === "leadingAccessory" ||
                        (iconProp === "iconLeft" && detectedNativeSubmenuIconMode !== "leadingAccessory") ||
                        !detectedNativeSubmenuIconMode
                    ) {
                        detectedNativeSubmenuIconMode = iconProp;
                    }
                } else if (
                    iconProp === "leadingAccessory" ||
                    (iconProp === "iconLeft" && detectedNativeIconMode !== "leadingAccessory") ||
                    !detectedNativeIconMode
                ) {
                    detectedNativeIconMode = iconProp;
                }
            }

            if (rawIcon != null) liveIconRegistry.set(`${navId}::${uniqueId}`, rawIcon);

            let subChildren: ExtractedNode[] | undefined;
            let hasEditableChildren = false;
            let isVarSub = false;

            if (isSubmenu) {
                if (isVariableSubmenu(uniqueId, label)) {
                    isVarSub = true;
                } else {
                    const inspected = inspectSubmenuChildrenDynamicity(navId, props.children);
                    if (inspected.looksVariable) {
                        isVarSub = true;
                    } else if (inspected.canExtract) {
                        const extractedSub = extractLevel(props.children);
                        if (extractedSub.some(n => n.kind === "item")) {
                            subChildren = extractedSub;
                            hasEditableChildren = true;
                        }
                    }
                }
            }

            const meta: Extract<ExtractedNode, { kind: "item"; }> = {
                kind: "item",
                id: uniqueId,
                label,
                isSubmenu,
                isVariableSubmenu: isVarSub || undefined,
                isDanger: props.color === "danger",
                isPlugin,
                children: subChildren,
            };

            levelNodes.push(meta);
            liveMap.set(uniqueId, {
                id: uniqueId,
                rawDomId,
                element: node,
                rawLabel: rawLabel || label,
                meta,
                hasEditableChildren,
                iconProp,
                hasIcon: rawIcon != null,
            });
        };

        walk(input);
        return levelNodes;
    };

    const nodes = extractLevel(children);
    return { nodes, liveMap };
}

function buildCustomActionElement(entry: LayoutEntry, ctx: MenuContextArgs): React.ReactElement<any> | null {
    if (entry.actionKind !== "react" || !entry.emoji) return null;
    if (!ctx.channelId || !ctx.messageId) return null;

    const info = parseEmojiInfo(entry.emoji);
    const channelId = ctx.channelId;
    const messageId = ctx.messageId;

    const itemProps: Record<string, any> = {
        id: `${CUSTOM_ACTION_PREFIX}${entry.id}`,
        label: entry.label || `React ${entry.emoji}`,
        action: () => {
            RestAPI.put({
                url: `/channels/${channelId}/messages/${messageId}/reactions/${info.urlPart}/@me`,
            }).catch(() => { });
        },
    };

    applyColorToProps(itemProps, entry.customColor);

    const mode = resolveTargetIconMode(false);
    if (entry.customIcon === "") {
        applyIconToProps(itemProps, null, mode);
    } else if (typeof entry.customIcon === "string" && entry.customIcon.length > 0) {
        const comp = getScrapedIconRenderer(entry.customIcon);
        if (comp) applyIconToProps(itemProps, comp, mode);
    } else {
        const iconRenderer = info.cdnUrl
            ? () => (
                <img
                    src={info.cdnUrl}
                    alt=""
                    style={{ width: 20, height: 20, objectFit: "contain", display: "block" }}
                />
            )
            : () => (
                <span style={{ fontSize: 16, lineHeight: 1, display: "inline-flex", alignItems: "center" }}>
                    {info.unicode}
                </span>
            );
        applyIconToProps(itemProps, iconRenderer, mode);
    }

    return <Menu.MenuItem key={`${CUSTOM_ACTION_PREFIX}${entry.id}`} {...itemProps} />;
}

function buildFakeItemElement(
    entry: LayoutEntry,
    meta: KnownItemMeta | undefined,
    keyPrefix: string,
    ctx: MenuContextArgs
): React.ReactElement<any> {
    const rawLabel = entry.customLabel || meta?.label || prettifyItemId(entry.id);
    const itemProps: Record<string, any> = {
        id: `${CUSTOM_FAKE_PREFIX}${entry.id}`,
        label: resolveDynamicCustomLabel(rawLabel, ctx),
        action: () => { },
    };

    if (entry.customColor) {
        applyColorToProps(itemProps, entry.customColor);
    } else if (meta?.isDanger) {
        itemProps.color = "danger";
    }

    const mode = resolveTargetIconMode(false);
    if (entry.customIcon === "") {
        applyIconToProps(itemProps, null, mode);
    } else if (typeof entry.customIcon === "string" && entry.customIcon.length > 0) {
        const comp = getScrapedIconRenderer(entry.customIcon);
        if (comp) applyIconToProps(itemProps, comp, mode);
    } else if (meta?.defaultIconId) {
        const comp = getScrapedIconRenderer(meta.defaultIconId);
        if (comp) applyIconToProps(itemProps, comp, mode);
    }

    return <Menu.MenuItem key={`${keyPrefix}-fake-${entry.id}`} {...itemProps} />;
}

function deleteExtractedSubtreeFromLiveMap(nodes: ExtractedNode[] | undefined, liveMap: Map<string, LiveItem>) {
    if (!nodes) return;
    for (const n of nodes) {
        if (n.kind !== "item") continue;
        const live = liveMap.get(n.id);
        liveMap.delete(n.id);
        if (live?.meta.children) deleteExtractedSubtreeFromLiveMap(live.meta.children, liveMap);
        if (n.children) deleteExtractedSubtreeFromLiveMap(n.children, liveMap);
    }
}

function deleteLayoutSubtreeFromLiveMap(entry: LayoutEntry, liveMap: Map<string, LiveItem>) {
    const live = liveMap.get(entry.id);
    liveMap.delete(entry.id);
    if (live?.meta.children) deleteExtractedSubtreeFromLiveMap(live.meta.children, liveMap);
    if (Array.isArray(entry.children)) {
        for (const c of entry.children) deleteLayoutSubtreeFromLiveMap(c, liveMap);
    }
}

function patchSingleLiveElement(
    el: React.ReactElement<any>,
    liveOrigLabel: string,
    iconProp: IconPropMode | undefined,
    entry: LayoutEntry,
    ctx: MenuContextArgs,
    overrideChildren?: React.ReactNode
): React.ReactElement<any> {
    const origProps = el.props ?? {};
    const cloneProps: Record<string, any> = {};
    let needsClone = overrideChildren !== undefined;

    if (entry.customLabel) {
        cloneProps.label = resolveDynamicCustomLabel(entry.customLabel, ctx, liveOrigLabel);
        needsClone = true;
    }
    if (entry.customColor) {
        applyColorToProps(cloneProps, entry.customColor, origProps);
        needsClone = true;
    }
    if (entry.customIcon === "") {
        applyIconToProps(cloneProps, null, resolveTargetIconMode(Boolean(origProps.children), iconProp), origProps);
        needsClone = true;
    } else if (typeof entry.customIcon === "string" && entry.customIcon.length > 0) {
        const comp = getScrapedIconRenderer(entry.customIcon);
        if (comp) {
            applyIconToProps(cloneProps, comp, resolveTargetIconMode(Boolean(origProps.children), iconProp), origProps);
            needsClone = true;
        }
    }

    if (!needsClone) return el;
    if (overrideChildren !== undefined) return React.cloneElement(el, cloneProps, overrideChildren);
    return React.cloneElement(el, cloneProps);
}

function buildMenuGroups(
    entries: LayoutEntry[],
    liveMap: Map<string, LiveItem>,
    keyPrefix: string,
    ctx: MenuContextArgs,
    quickReactions: [string, string, string, string] | undefined,
    scrapeTargets: DomScrapeTarget[],
    itemsMeta: Record<string, KnownItemMeta>
): React.ReactElement<any>[] {
    const out: React.ReactElement<any>[] = [];
    let currentGroup: React.ReactElement<any>[] = [];
    let groupIdx = 0;

    const flushGroup = () => {
        if (currentGroup.length > 0) {
            out.push(<Menu.MenuGroup key={`${keyPrefix}-g-${groupIdx++}`}>{currentGroup}</Menu.MenuGroup>);
            currentGroup = [];
        }
    };

    for (const entry of entries) {
        if (entry.type === "separator") {
            if (entry.hidden) continue;
            flushGroup();
        } else if (entry.type === "submenu") {
            if (entry.hidden) {
                deleteLayoutSubtreeFromLiveMap(entry, liveMap);
                continue;
            }
            const subGroups = buildMenuGroups(
                entry.children ?? [],
                liveMap,
                `${keyPrefix}-sub-${entry.id}`,
                ctx,
                quickReactions,
                scrapeTargets,
                itemsMeta
            );
            if (subGroups.length > 0) {
                const subProps: Record<string, any> = {
                    id: `${CUSTOM_SUBMENU_PREFIX}${entry.id}`,
                    label: entry.label || "Submenu",
                };
                applyColorToProps(subProps, entry.customColor);
                if (typeof entry.customIcon === "string" && entry.customIcon.length > 0) {
                    const comp = getScrapedIconRenderer(entry.customIcon);
                    if (comp) applyIconToProps(subProps, comp, resolveTargetIconMode(true));
                }
                currentGroup.push(
                    <Menu.MenuItem key={`${CUSTOM_SUBMENU_PREFIX}${entry.id}`} {...subProps}>
                        {subGroups}
                    </Menu.MenuItem>
                );
            }
        } else if (entry.type === "action") {
            if (entry.hidden) continue;
            const actionEl = buildCustomActionElement(entry, ctx);
            if (actionEl) currentGroup.push(actionEl);
        } else {
            if (entry.hidden) {
                deleteLayoutSubtreeFromLiveMap(entry, liveMap);
                continue;
            }
            const live = liveMap.get(entry.id);
            if (live) {
                liveMap.delete(entry.id);
                if (live.isAtomicGroup) {
                    flushGroup();
                    if (live.id === QUICKREACT_BAR_ID && quickReactions && quickReactions.some(Boolean)) {
                        out.push(patchQuickReactGroup(live.element, quickReactions, ctx));
                    } else {
                        out.push(live.element);
                    }
                } else if (live.elements && live.elements.length > 0) {
                    for (const subEl of live.elements) {
                        if (entry.customIcon === undefined && !live.meta.isVariable) {
                            scrapeTargets.push({
                                uniqueId: live.id,
                                rawDomId: subEl.rawDomId,
                                label: subEl.rawLabel,
                                isSubmenu: false,
                            });
                        }
                        currentGroup.push(
                            patchSingleLiveElement(subEl.element, subEl.rawLabel, subEl.iconProp, entry, ctx)
                        );
                    }
                } else {
                    if (entry.customIcon === undefined) {
                        scrapeTargets.push({
                            uniqueId: live.id,
                            rawDomId: live.rawDomId,
                            label: entry.customLabel || live.rawLabel || live.meta.label,
                            isSubmenu: live.meta.isSubmenu,
                        });
                    }

                    if (
                        live.hasEditableChildren &&
                        !live.meta.isVariableSubmenu &&
                        Array.isArray(entry.children) &&
                        entry.children.length > 0
                    ) {
                        const subGroups = buildMenuGroups(
                            entry.children,
                            liveMap,
                            `${keyPrefix}-nat-${entry.id}`,
                            ctx,
                            quickReactions,
                            scrapeTargets,
                            itemsMeta
                        );
                        const finalSubChildren = subGroups.length > 0
                            ? subGroups
                            : (
                                <Menu.MenuGroup key={`${keyPrefix}-nat-empty-${entry.id}`}>
                                    <Menu.MenuItem id={`${EMPTY_PLACEHOLDER_ID}-${entry.id}`} label="(Empty)" disabled />
                                </Menu.MenuGroup>
                            );
                        currentGroup.push(
                            patchSingleLiveElement(live.element, live.rawLabel, live.iconProp, entry, ctx, finalSubChildren)
                        );
                    } else {
                        if (live.meta.children) {
                            deleteExtractedSubtreeFromLiveMap(live.meta.children, liveMap);
                        }
                        currentGroup.push(
                            patchSingleLiveElement(live.element, live.rawLabel, live.iconProp, entry, ctx)
                        );
                    }
                }
            } else if (entry.userAdded || itemsMeta[entry.id]?.isUserAdded) {
                currentGroup.push(buildFakeItemElement(entry, itemsMeta[entry.id], keyPrefix, ctx));
            }
        }
    }

    flushGroup();
    return out;
}

export function createContextMenuPatch(getShowQuickEdit: () => boolean): GlobalContextMenuPatchCallback {
    detectMenuIconModeFromWebpack();
    return (navId, children, ...args) => {
        if (!navId || !Array.isArray(children)) return;
        try {
            const ctx = extractMenuContext(args[0] ?? {});
            const { nodes, liveMap } = extractMenuTree(navId, children, ctx);
            const menuData = recordDiscoveredMenu(navId, nodes, "live");
            const showQuickEdit = getShowQuickEdit();

            if (!menuData.customized) {
                const targets: DomScrapeTarget[] = [];
                for (const live of liveMap.values()) {
                    if (!live.isAtomicGroup && !live.meta.isVariable) {
                        targets.push({
                            uniqueId: live.id,
                            rawDomId: live.rawDomId,
                            label: live.rawLabel || live.meta.label,
                            isSubmenu: live.meta.isSubmenu,
                        });
                    }
                }
                scheduleDomIconScrape(navId, targets);
                if (showQuickEdit) appendQuickEditToGroups(children, navId);
                return;
            }

            const scrapeTargets: DomScrapeTarget[] = [];
            const rebuilt = buildMenuGroups(
                menuData.layout,
                liveMap,
                "cme-root",
                ctx,
                menuData.quickReactions,
                scrapeTargets,
                menuData.items
            );

            if (liveMap.size > 0) {
                const extraItems: React.ReactElement<any>[] = [];
                for (const v of liveMap.values()) {
                    if (v.isAtomicGroup) {
                        if (v.id === QUICKREACT_BAR_ID && menuData.quickReactions && menuData.quickReactions.some(Boolean)) {
                            rebuilt.unshift(patchQuickReactGroup(v.element, menuData.quickReactions, ctx));
                        } else {
                            rebuilt.unshift(v.element);
                        }
                    } else if (v.elements && v.elements.length > 0) {
                        for (const subEl of v.elements) extraItems.push(subEl.element);
                    } else {
                        if (!v.meta.isVariable) {
                            scrapeTargets.push({
                                uniqueId: v.id,
                                rawDomId: v.rawDomId,
                                label: v.rawLabel || v.meta.label,
                                isSubmenu: v.meta.isSubmenu,
                            });
                        }
                        extraItems.push(v.element);
                    }
                }
                if (extraItems.length > 0) {
                    rebuilt.push(<Menu.MenuGroup key="cme-extra-group">{extraItems}</Menu.MenuGroup>);
                }
            }

            scheduleDomIconScrape(navId, scrapeTargets);

            if (rebuilt.length === 0) {
                rebuilt.push(
                    <Menu.MenuGroup key="cme-empty-group">
                        <Menu.MenuItem id={EMPTY_PLACEHOLDER_ID} label="(All options hidden)" disabled />
                    </Menu.MenuGroup>
                );
            }

            if (showQuickEdit) appendQuickEditToGroups(rebuilt, navId);

            children.splice(0, children.length, ...rebuilt);
        } catch (err) {
            console.error(`[ContextMenuEditor] Error patching menu "${navId}":`, err);
        }
    };
}