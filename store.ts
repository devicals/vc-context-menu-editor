import defaultPlusPresetRaw from "./Default Plus.json";

export type CustomColorId =
    | "default"
    | "danger"
    | "orange"
    | "yellow"
    | "green"
    | "blue"
    | "purple";

export const COLOR_OPTIONS: Array<{ id: CustomColorId; label: string; hex: string; }> = [
    { id: "default", label: "Default", hex: "#dbdee1" },
    { id: "danger", label: "Red", hex: "#fa777c" },
    { id: "orange", label: "Orange", hex: "#f5a97f" },
    { id: "yellow", label: "Yellow", hex: "#eed49f" },
    { id: "green", label: "Green", hex: "#8bd5a0" },
    { id: "blue", label: "Blue", hex: "#8aadf4" },
    { id: "purple", label: "Purple", hex: "#c6a0f6" },
];

export const MENU_CATEGORY_ORDER = [
    "Messages",
    "Users & Profiles",
    "Channels & Threads",
    "Servers & Roles",
    "Voice & Video",
    "Settings & App",
    "Plugins",
    "Other",
] as const;

export const BUILT_IN_PRESETS = [
    {
        id: "builtin:discord-original",
        name: "Discord (Original)",
        description: "Reset all context menus and Quick Edit styling back to Discord's default layout.",
        builtIn: true as const,
    },
    {
        id: "builtin:default-plus",
        name: "Default Plus (Plugin)",
        description: "Decluttered plugin preset loaded from Default Plus.json.",
        builtIn: true as const,
    },
];

const MENU_DISPLAY_NAMES: Record<string, string> = {
    "message": "Message (Right-Click)",
    "message-actions": "Message (••• Menu)",
    "textarea-context": "Chat Text Input",
    "image-context": "Image / Media",
    "expression-picker": "Emoji / Sticker Picker",
    "channel-attach": "Channel Attach",
    "gif-picker": "GIF Picker",
    "user-context": "User",
    "gdm-context": "Group DM",
    "clean-up-inactive-gdms": "Clean Up Inactive Group DMs",
    "edit-profile-popout": "Edit Profile Popout",
    "set-status-submenu": "Set Status Submenu",
    "switch-accounts-submenu": "Switch Accounts Submenu",
    "user-profile-friend-request-buttons": "Friend Request Buttons",
    "channel-context": "Channel",
    "thread-context": "Thread",
    "sort-and-view": "Forum Sort & View",
    "role-context": "Role",
    "guild-context": "Server Icon",
    "guild-header-popout": "Server Header",
    "guild-entry-context": "Server Folder",
    "guild-settings-role-context": "Server Settings Role",
    "guild-integrations-permission-role-context": "Integration Permission Role",
    "audio-device-context": "Audio / Voice Device",
    "video-device-context": "Video Device",
    "rtc-channel": "Voice Connection",
    "stream-context": "Stream",
    "manage-streams": "Stream Options",
    "settings-menu": "Settings Menu",
    "more-settings-context": "More Settings",
    "devtools-popout": "DevTools Popout",
    "dev-context": "Developer Context",
    "vc-toolbox": "Vencord Toolbox",
};

export interface QuickEditAppearance {
    label?: string;
    customIcon?: string;
    customColor?: CustomColorId;
}

export interface LayoutEntry {
    type: "item" | "separator" | "submenu" | "action";
    id: string;
    hidden?: boolean;
    label?: string;
    customLabel?: string;
    customIcon?: string;
    customColor?: CustomColorId;
    children?: LayoutEntry[];
    actionKind?: "react";
    emoji?: string;
    userAdded?: boolean;
}

export interface KnownItemMeta {
    id: string;
    label: string;
    isSubmenu?: boolean;
    isVariableSubmenu?: boolean;
    isVariable?: boolean;
    isDanger?: boolean;
    isPlugin?: boolean;
    isUserAdded?: boolean;
    defaultIconId?: string;
}

export interface ScrapedIcon {
    id: string;
    name: string;
    viewBox: string;
    fill?: string;
    stroke?: string;
    strokeWidth?: string;
    strokeLinecap?: string;
    strokeLinejoin?: string;
    innerHtml: string;
}

export interface MenuData {
    navId: string;
    customized: boolean;
    layout: LayoutEntry[];
    defaultLayout: LayoutEntry[];
    items: Record<string, KnownItemMeta>;
    hideNewItems?: boolean;
    quickReactions?: [string, string, string, string];
    lastSeen?: number;
    seenLive?: boolean;
}

export interface UserPreset {
    id: string;
    name: string;
    createdAt: number;
    updatedAt: number;
    menus: Record<string, MenuData>;
    quickEdit?: QuickEditAppearance;
}

export interface BackupPayload {
    version: number;
    exportedAt: number;
    menus?: Record<string, MenuData>;
    icons?: Record<string, ScrapedIcon>;
    quickEdit?: QuickEditAppearance;
    presets?: UserPreset[];
}

const SNOWFLAKE_RE = /(?<!\d)\d{16,22}(?!\d)/g;
const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const URL_RE = /https?:\/\/\S+/gi;
const MAX_HISTORY = 40;
const STATIC_OBJECT_WORDS = /^(user|member|members|message|messages|server|guild|channel|thread|voice|soundboard|call|stream|friend|friends|category|role|roles|bot|app|link|id|all|here|everyone)$/i;

const VARIABLE_SUBMENU_IDS = new Set([
    "apps",
    "app-actions",
    "application-commands",
    "app-commands",
    "roles",
    "user-roles",
    "member-roles",
    "assign-roles",
    "add-role",
    "edit-roles",
    "guild-roles",
    "remove-reaction",
    "remove-reactions",
    "remove-emoji-reactions",
    "add-reaction",
    "add-reactions",
    "burst-reaction",
    "super-reaction",
    "suggestions",
    "spellcheck-suggestions",
    "invite-to-server",
    "invite-to-guild",
    "invite-to-channel",
    "invite-to-voice",
    "move",
    "move-to",
    "move-member",
    "voice-move",
    "languages",
    "spellcheck-languages",
    "translate",
    "switch-accounts",
    "switch-account",
    "accounts",
    "folders",
    "server-folders",
    "guild-folders",
    "move-to-folder",
    "add-to-folder",
    "favorite-channel",
    "favourite-channel",
    "input-devices",
    "output-devices",
    "video-devices",
    "audio-devices",
    "audioinput-devices",
    "audiooutput-devices",
    "videoinput-devices",
    "input-profiles",
    "devices",
    "cameras",
    "microphones",
    "speakers",
    "threads",
    "members",
    "channels",
    "guilds",
    "servers",
    "emojis",
    "stickers",
    "sounds",
    "soundboard",
    "streams",
    "activities",
    "themes",
    "plugins",
    "custom-rpc-profiles",
    "guild-automod-add-selection",
    "clips-length",
    "clips-resolution",
    "clips-framerate",
    "sort-by",
    "skin-tone",
]);

const VARIABLE_SUBMENU_LABELS = new Set([
    "apps",
    "app actions",
    "roles",
    "remove reaction",
    "remove reactions",
    "add reaction",
    "suggestions",
    "invite to server",
    "languages",
    "switch accounts",
    "move to",
    "move to folder",
    "add to folder",
    "add to favourites",
    "add to favorites",
    "input device",
    "output device",
    "camera",
    "input profile",
]);

export const KNOWN_STATIC_TEXTAREA_IDS = new Set([
    "suggestions",
    "spellcheck",
    "languages",
    "add-to-dictionary",
    "cut",
    "copy",
    "paste",
    "select-all",
    "submit-button",
    "formatting",
    "bold",
    "italic",
    "strikethrough",
    "spoiler",
    "code",
    "inline-code",
    "quote",
    "copy-text",
    "delete",
    "clear",
    "undo",
    "redo",
    "search-with-google",
    "search-google",
    "search-with-bing",
    "search-with-duckduckgo",
    "stickers",
    "emojis",
    "gifs",
    "upload",
    "attach",
]);

export function isVariableSubmenu(entryId: string, label?: string): boolean {
    const id = entryId.toLowerCase().trim();
    if (!id) return false;
    if (id.startsWith("vc-") || id.startsWith("vencord-") || id.startsWith("equicord-") || id.startsWith("sub-")) {
        return false;
    }
    if (id.includes("remove-all-reaction") || id === "remove-reactions-all") {
        return false;
    }
    if (VARIABLE_SUBMENU_IDS.has(id)) return true;
    if (/^(?:remove-reaction|add-reaction|invite-to-|assign-role|move-to-|app-command|spellcheck-suggestion|switch-account)/i.test(id)) {
        return true;
    }
    if (label) {
        const clean = label.trim().toLowerCase();
        if (clean === "remove all reactions") return false;
        if (VARIABLE_SUBMENU_LABELS.has(clean)) return true;
    }
    return false;
}

export function isLikelySpellcheckSuggestionItem(navId: string, id: string, label?: string): boolean {
    const nav = navId.toLowerCase();
    if (nav !== "textarea-context" && nav !== "slate-context" && nav !== "textbox-context") return false;
    const rawId = id.trim();
    const lowId = rawId.toLowerCase();
    if (lowId === "var:suggestion") return true;
    const strippedId = lowId.replace(/^(?:key|label):/, "").trim();
    if (/^(?:spellcheck-)?(?:suggestion|correction|replace|misspelling)s?[-:_]/i.test(strippedId)) return true;
    if (KNOWN_STATIC_TEXTAREA_IDS.has(strippedId)) return false;
    if (/^(vc-|vencord-|equicord-|devmode-|search-with-|var:|item:)/i.test(strippedId)) return false;
    const cleanLabel = (label ?? "").trim();
    if (!cleanLabel) return false;
    if (strippedId === cleanLabel.toLowerCase() && /^[\p{L}\p{N}'-]+(?:\s+[\p{L}\p{N}'-]+){0,2}$/u.test(cleanLabel)) {
        return true;
    }
    return false;
}

export function categorizeMenu(navId: string): string {
    const id = navId.toLowerCase();
    if (/^(vc-|vencord-|equicord-|bd-|plugin-)/.test(id)) return "Plugins";
    if (/(audio|video|voice|rtc|stream|camera|soundboard|call-|media-device|speaker|mic|noise|screenshare)/.test(id)) return "Voice & Video";
    if (/(message|textarea|image|attachment|channel-attach|expression|emoji|sticker|gif|poll|embed|reaction|chat-input|composer|search-result|slate|textbox|copy-link|link-context)/.test(id)) return "Messages";
    if (/(guild|server|role|folder|boost|event|onboarding|discovery|integration|automod|community|member-safety|ban-)/.test(id)) return "Servers & Roles";
    if (/(channel|thread|forum|stage|sort-and-view|category|pins|directory)/.test(id)) return "Channels & Threads";
    if (/(user|profile|friend|gdm|dm-|account|status|member|relationship|avatar|presence|identity|staff|group-dm|inactive-gdm)/.test(id)) return "Users & Profiles";
    if (/(setting|devtool|dev-context|app-|tray|inbox|notification|activity|popout|overlay|quest|shop|nitro|billing|help|debug|experiment|recents|favorite|nav-|quick-switcher|home|toolbar|titlebar)/.test(id)) return "Settings & App";
    return "Other";
}

function slugifyLabel(label: string): string {
    return label
        .trim()
        .toLowerCase()
        .replace(/[\s/]+/g, "-")
        .replace(/[^\p{L}\p{N}-]+/gu, "")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "");
}

export function hashString(input: string): string {
    let h = 2166136261;
    for (let i = 0; i < input.length; i++) {
        h ^= input.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, "0");
}

export function namespaceSvgIds(innerHtml: string, prefix: string): string {
    const ids: string[] = [];
    const idRe = /\bid="([^"]+)"/g;
    let m: RegExpExecArray | null;
    while ((m = idRe.exec(innerHtml)) !== null) {
        if (!ids.includes(m[1])) ids.push(m[1]);
    }
    if (ids.length === 0) return innerHtml;
    let out = innerHtml;
    for (const oldId of ids) {
        const nextId = `${prefix}_${oldId}`;
        const escaped = oldId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        out = out.replace(new RegExp(`\\bid="${escaped}"`, "g"), `id="${nextId}"`);
        out = out.replace(new RegExp(`url\\(#${escaped}\\)`, "g"), `url(#${nextId})`);
        out = out.replace(new RegExp(`href="#${escaped}"`, "g"), `href="#${nextId}"`);
    }
    return out;
}

function normalizePathDataForKey(d: string): string {
    return d
        .replace(/,/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .replace(/([a-zA-Z])\s+/g, "$1")
        .replace(/\s+([a-zA-Z])/g, "$1")
        .replace(/\s+-/g, "-")
        .replace(/-?\d*\.?\d+/g, num => {
            const v = parseFloat(num);
            if (!Number.isFinite(v)) return num;
            const rounded = Math.round(v * 10) / 10;
            return Object.is(rounded, -0) ? "0" : String(rounded);
        });
}

const geoKeyCache = new Map<string, string>();

export function computeIconGeometryKey(icon: { viewBox: string; innerHtml: string; }): string {
    const vb = (icon.viewBox || "0 0 24 24").replace(/,/g, " ").replace(/\s+/g, " ").trim();
    const rawKey = `${vb}|${icon.innerHtml}`;
    const cached = geoKeyCache.get(rawKey);
    if (cached !== undefined) return cached;

    const tokens: string[] = [];

    if (typeof document !== "undefined") {
        const temp = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        temp.innerHTML = icon.innerHtml;
        for (const el of Array.from(temp.querySelectorAll("path, rect, circle, ellipse, polygon, polyline, line"))) {
            const tag = el.tagName.toLowerCase();
            if (tag === "path") {
                const d = el.getAttribute("d");
                if (d) tokens.push(`p:${normalizePathDataForKey(d)}`);
            } else if (tag === "rect") {
                const fill = (el.getAttribute("fill") ?? "").toLowerCase();
                if ((fill === "none" || fill === "transparent") && !el.getAttribute("stroke")) continue;
                tokens.push(`r:${el.getAttribute("x") ?? 0},${el.getAttribute("y") ?? 0},${el.getAttribute("width") ?? 0},${el.getAttribute("height") ?? 0},${el.getAttribute("rx") ?? 0}`);
            } else if (tag === "circle") {
                const fill = (el.getAttribute("fill") ?? "").toLowerCase();
                if ((fill === "none" || fill === "transparent") && !el.getAttribute("stroke")) continue;
                tokens.push(`c:${el.getAttribute("cx") ?? 0},${el.getAttribute("cy") ?? 0},${el.getAttribute("r") ?? 0}`);
            } else if (tag === "ellipse") {
                tokens.push(`e:${el.getAttribute("cx") ?? 0},${el.getAttribute("cy") ?? 0},${el.getAttribute("rx") ?? 0},${el.getAttribute("ry") ?? 0}`);
            } else if (tag === "polygon" || tag === "polyline") {
                const pts = el.getAttribute("points");
                if (pts) tokens.push(`${tag[4]}:${normalizePathDataForKey(pts)}`);
            } else if (tag === "line") {
                tokens.push(`l:${el.getAttribute("x1") ?? 0},${el.getAttribute("y1") ?? 0},${el.getAttribute("x2") ?? 0},${el.getAttribute("y2") ?? 0}`);
            }
        }
    }

    const result = tokens.length === 0
        ? `${vb}|${icon.innerHtml.replace(/\s+/g, " ").trim()}`
        : `${vb}|${tokens.sort().join(";")}`;
    geoKeyCache.set(rawKey, result);
    return result;
}

export function normalizeItemId(rawId: string, label?: string): string {
    const id = rawId.trim();
    if (/^var:/i.test(id)) return id.toLowerCase();
    if (/^devmode-copy-id-/i.test(id)) {
        const stripped = id.replace(SNOWFLAKE_RE, "*");
        if (stripped !== id) {
            const slug = label ? slugifyLabel(label) : "";
            return slug ? `devmode-copy-id:${slug}` : stripped;
        }
    }
    return id.replace(URL_RE, "*").replace(UUID_RE, "*").replace(SNOWFLAKE_RE, "*");
}

export function getMenuDisplayName(navId: string): string {
    if (MENU_DISPLAY_NAMES[navId]) return MENU_DISPLAY_NAMES[navId];
    return navId
        .replace(/^vc-/, "Vencord ")
        .replace(/[-_]+/g, " ")
        .replace(/\b(gdm|dm|gif|rtc|id|url|vc|ui|api)\b/gi, w => w.toUpperCase())
        .replace(/\b\w/g, c => c.toUpperCase());
}

export function prettifyItemId(id: string): string {
    if (id.startsWith("var:")) {
        return `<${id.slice(4).replace(/[-_]+/g, " ")}>`;
    }
    return id
        .replace(/^vc-/, "")
        .replace(/^devmode-copy-id:/, "")
        .replace(/^devmode-/, "")
        .replace(/^(key|label|item):/, "")
        .replace(/[-_]+/g, " ")
        .replace(/\b\w/g, c => c.toUpperCase());
}

export function templatizeDynamicLabel(rawLabel: string, itemId: string, navId?: string): string {
    const label = rawLabel.trim();
    if (!label) return label;
    if (/<(user|channel|server|role|suggestion|selection|emoji|device|input device|output device|video device|language|value|label)>/i.test(label)) {
        return label;
    }

    const id = itemId.toLowerCase();
    if (id === "var:suggestion") return "<suggestion>";
    if (id === "var:input-device") return "<input device>";
    if (id === "var:output-device") return "<output device>";
    if (id === "var:video-device") return "<video device>";
    if (id === "var:language") return "<language>";
    if (id.startsWith("var:")) return `<${id.slice(4).replace(/[-_]+/g, " ")}>`;

    if (id === "ban" && /^ban\s+.+/i.test(label)) return "Ban <user>";
    if (id === "kick" && /^kick\s+.+/i.test(label)) return "Kick <user>";
    if ((id === "timeout" || id === "disable-communication") && /^time\s*out\s+.+/i.test(label)) return "Time out <user>";
    if ((id === "remove-timeout" || id === "enable-communication") && /^remove\s+time\s*out/i.test(label)) return "Remove Time out from <user>";
    if ((id === "disconnect" || id === "voice-disconnect") && /^disconnect\s+.+/i.test(label)) return "Disconnect <user>";
    if (id === "move" && /^move\s+.+/i.test(label)) return "Move <user>";
    if (id === "transfer-ownership" && /^transfer\s+ownership\s+to\s+.+/i.test(label)) return "Transfer Ownership to <user>";

    const searchQuotedMatch = label.match(/^(Search(?:\s+\w+)*\s+for|Look\s+Up)\s+["“](.+)["”]$/i);
    if (searchQuotedMatch) return `${searchQuotedMatch[1]} "<selection>"`;

    const removeTimeoutMatch = label.match(/^(Remove\s+Time\s*out\s+from)\s+(.+)$/i);
    if (removeTimeoutMatch) return `${removeTimeoutMatch[1]} <user>`;

    const modActionMatch = label.match(/^(Ban|Kick|Time\s*out|Timeout|Unban|Disconnect)\s+(.+)$/i);
    if (modActionMatch && !STATIC_OBJECT_WORDS.test(modActionMatch[2].trim())) {
        return `${modActionMatch[1]} <user>`;
    }

    const atUserMatch = label.match(/^(Message|Call|Mention|Block|Unblock|Ignore|Unignore|Unfriend|Reply\s+to)\s+@.+$/i);
    if (atUserMatch) return `${atUserMatch[1]} <user>`;

    const hashChannelMatch = label.match(/^(Mute|Unmute|Delete|Edit|Clone|Duplicate|Mark\s+As\s+Read)\s+#.+$/i);
    if (hashChannelMatch) return `${hashChannelMatch[1]} <channel>`;

    if (navId === "role-context") {
        const roleMatch = label.match(/^(Delete|Edit|Copy|Mention)\s+@.+$/i);
        if (roleMatch) return `${roleMatch[1]} <role>`;
    }

    return label;
}

export type ExtractedNode =
    | {
        kind: "item";
        id: string;
        label: string;
        isSubmenu?: boolean;
        isVariableSubmenu?: boolean;
        isVariable?: boolean;
        isDanger?: boolean;
        isPlugin?: boolean;
        iconId?: string;
        children?: ExtractedNode[];
    }
    | { kind: "separator"; };

type Listener = () => void;

let cache: Record<string, MenuData> | null = null;
let iconsCache: Record<string, ScrapedIcon> | null = null;
let quickEditCache: QuickEditAppearance | null = null;
let presetsCache: UserPreset[] | null = null;
let readStorage: () => string = () => "{}";
let writeStorage: (val: string) => void = () => { };
let readIconsStorage: () => string = () => "{}";
let writeIconsStorage: (val: string) => void = () => { };
let readQuickEditStorage: () => string = () => "{}";
let writeQuickEditStorage: (val: string) => void = () => { };
let readShowQuickEditFlag: () => boolean = () => true;
let readPresetsStorage: () => string = () => "[]";
let writePresetsStorage: (val: string) => void = () => { };
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let iconsSaveTimer: ReturnType<typeof setTimeout> | null = null;
let quickEditSaveTimer: ReturnType<typeof setTimeout> | null = null;
let presetsSaveTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<Listener>();

const undoStack: string[] = [];
const redoStack: string[] = [];
let lastCoalesceKey = "";
let lastCoalesceAt = 0;

function pushHistory(coalesceKey?: string) {
    const now = Date.now();
    if (coalesceKey && coalesceKey === lastCoalesceKey && now - lastCoalesceAt < 700) {
        lastCoalesceAt = now;
        return;
    }
    lastCoalesceKey = coalesceKey ?? "";
    lastCoalesceAt = now;

    const snap = JSON.stringify(loadStore());
    if (undoStack.length > 0 && undoStack[undoStack.length - 1] === snap) return;
    undoStack.push(snap);
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack.length = 0;
}

export function canUndo(): boolean {
    return undoStack.length > 0;
}

export function canRedo(): boolean {
    return redoStack.length > 0;
}

export function undo(): boolean {
    if (undoStack.length === 0) return false;
    lastCoalesceKey = "";
    const prev = undoStack.pop()!;
    redoStack.push(JSON.stringify(loadStore()));
    if (redoStack.length > MAX_HISTORY) redoStack.shift();
    try {
        cache = JSON.parse(prev);
    } catch {
        return false;
    }
    emit();
    return true;
}

export function redo(): boolean {
    if (redoStack.length === 0) return false;
    lastCoalesceKey = "";
    const next = redoStack.pop()!;
    undoStack.push(JSON.stringify(loadStore()));
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    try {
        cache = JSON.parse(next);
    } catch {
        return false;
    }
    emit();
    return true;
}

export function bindStorage(
    read: () => string,
    write: (val: string) => void,
    readIcons: () => string = () => "{}",
    writeIcons: (val: string) => void = () => { },
    readQuickEdit: () => string = () => "{}",
    writeQuickEdit: (val: string) => void = () => { },
    readShowQuickEdit: () => boolean = () => true,
    readPresets: () => string = () => "[]",
    writePresets: (val: string) => void = () => { }
) {
    readStorage = read;
    writeStorage = write;
    readIconsStorage = readIcons;
    writeIconsStorage = writeIcons;
    readQuickEditStorage = readQuickEdit;
    writeQuickEditStorage = writeQuickEdit;
    readShowQuickEditFlag = readShowQuickEdit;
    readPresetsStorage = readPresets;
    writePresetsStorage = writePresets;
    cache = null;
    iconsCache = null;
    quickEditCache = null;
    presetsCache = null;
    undoStack.length = 0;
    redoStack.length = 0;
}

export function getShowQuickEditItem(): boolean {
    try {
        return Boolean(readShowQuickEditFlag());
    } catch {
        return true;
    }
}

function loadQuickEditStore(): QuickEditAppearance {
    if (quickEditCache) return quickEditCache;
    try {
        const raw = readQuickEditStorage();
        const parsed = raw ? JSON.parse(raw) : {};
        quickEditCache = parsed && typeof parsed === "object" ? parsed : {};
    } catch {
        quickEditCache = {};
    }
    return quickEditCache!;
}

function scheduleQuickEditSave() {
    if (quickEditSaveTimer) clearTimeout(quickEditSaveTimer);
    quickEditSaveTimer = setTimeout(() => {
        quickEditSaveTimer = null;
        try {
            writeQuickEditStorage(JSON.stringify(loadQuickEditStore()));
        } catch (err) {
            console.error("[ContextMenuEditor] Failed to persist quick edit appearance:", err);
        }
    }, 120);
}

export function getQuickEditAppearance(): QuickEditAppearance {
    return loadQuickEditStore();
}

export function setQuickEditAppearance(patch: Partial<QuickEditAppearance>) {
    const current = loadQuickEditStore();
    const next: QuickEditAppearance = { ...current };

    if ("label" in patch) {
        const trimmed = (patch.label ?? "").trim();
        if (!trimmed || trimmed === "Edit Context Menu...") delete next.label;
        else next.label = trimmed;
    }
    if ("customIcon" in patch) {
        if (patch.customIcon === undefined) delete next.customIcon;
        else next.customIcon = patch.customIcon;
    }
    if ("customColor" in patch) {
        if (!patch.customColor || patch.customColor === "default") delete next.customColor;
        else next.customColor = patch.customColor;
    }

    quickEditCache = next;
    scheduleQuickEditSave();
    notifyListeners();
}

export function resetQuickEditAppearance() {
    quickEditCache = {};
    scheduleQuickEditSave();
    notifyListeners();
}

function loadPresetsStore(): UserPreset[] {
    if (presetsCache) return presetsCache;
    try {
        const raw = readPresetsStorage();
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) {
            presetsCache = parsed.filter(
                (p: any) =>
                    p &&
                    typeof p === "object" &&
                    typeof p.id === "string" &&
                    !p.id.startsWith("builtin:") &&
                    typeof p.name === "string" &&
                    p.menus &&
                    typeof p.menus === "object"
            );
        } else {
            presetsCache = [];
        }
    } catch {
        presetsCache = [];
    }
    return presetsCache!;
}

function schedulePresetsSave() {
    if (presetsSaveTimer) clearTimeout(presetsSaveTimer);
    presetsSaveTimer = setTimeout(() => {
        presetsSaveTimer = null;
        try {
            writePresetsStorage(JSON.stringify(loadPresetsStore()));
        } catch (err) {
            console.error("[ContextMenuEditor] Failed to persist presets:", err);
        }
    }, 120);
}

export function getUserPresets(): UserPreset[] {
    return loadPresetsStore();
}

function snapshotCustomizedMenusForPreset(): Record<string, MenuData> {
    const store = loadStore();
    const out: Record<string, MenuData> = {};
    for (const [navId, menu] of Object.entries(store)) {
        if (!menu || !menu.customized) continue;
        out[navId] = {
            navId: menu.navId || navId,
            customized: true,
            layout: cloneLayout(menu.layout),
            defaultLayout: cloneLayout(menu.defaultLayout),
            items: { ...menu.items },
            hideNewItems: Boolean(menu.hideNewItems),
            quickReactions: menu.quickReactions ? [...menu.quickReactions] as [string, string, string, string] : undefined,
            lastSeen: menu.lastSeen,
            seenLive: menu.seenLive,
        };
    }
    return out;
}

export function saveUserPreset(name: string): UserPreset | null {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const list = loadPresetsStore();
    const now = Date.now();
    const id = `preset-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const preset: UserPreset = {
        id,
        name: trimmed,
        createdAt: now,
        updatedAt: now,
        menus: snapshotCustomizedMenusForPreset(),
        quickEdit: { ...loadQuickEditStore() },
    };
    list.push(preset);
    schedulePresetsSave();
    notifyListeners();
    return preset;
}

export function updateUserPreset(presetId: string): boolean {
    if (presetId.startsWith("builtin:")) return false;
    const list = loadPresetsStore();
    const target = list.find(p => p.id === presetId);
    if (!target) return false;
    target.updatedAt = Date.now();
    target.menus = snapshotCustomizedMenusForPreset();
    target.quickEdit = { ...loadQuickEditStore() };
    schedulePresetsSave();
    notifyListeners();
    return true;
}

export function deleteUserPreset(presetId: string): boolean {
    if (presetId.startsWith("builtin:")) return false;
    const list = loadPresetsStore();
    const idx = list.findIndex(p => p.id === presetId);
    if (idx === -1) return false;
    list.splice(idx, 1);
    schedulePresetsSave();
    notifyListeners();
    return true;
}

function collectLayoutItemIds(entries: LayoutEntry[], out = new Set<string>()): Set<string> {
    for (const entry of entries) {
        if (entry.type === "item") out.add(entry.id);
        if (Array.isArray(entry.children)) collectLayoutItemIds(entry.children, out);
    }
    return out;
}

function collectLayoutIdsByType(
    entries: LayoutEntry[],
    type: LayoutEntry["type"],
    out = new Set<string>()
): Set<string> {
    for (const entry of entries) {
        if (entry.type === type) out.add(entry.id);
        if (Array.isArray(entry.children)) collectLayoutIdsByType(entry.children, type, out);
    }
    return out;
}

function findEntryRecursive(entries: LayoutEntry[], id: string, types?: LayoutEntry["type"][]): LayoutEntry | null {
    for (const entry of entries) {
        if (entry.id === id && (!types || types.includes(entry.type))) return entry;
        if (Array.isArray(entry.children)) {
            const found = findEntryRecursive(entry.children, id, types);
            if (found) return found;
        }
    }
    return null;
}

function findEntryLocationRecursive(
    entries: LayoutEntry[],
    id: string,
    parentId: string | null = null,
    types?: LayoutEntry["type"][]
): { parentId: string | null; index: number; entry: LayoutEntry; } | null {
    for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        if (entry.id === id && (!types || types.includes(entry.type))) {
            return { parentId, index: i, entry };
        }
        if (Array.isArray(entry.children)) {
            const found = findEntryLocationRecursive(entry.children, id, entry.id, types);
            if (found) return found;
        }
    }
    return null;
}

function isDescendantId(entry: LayoutEntry, candidateId: string | null): boolean {
    if (!candidateId) return false;
    if (entry.id === candidateId) return true;
    if (!Array.isArray(entry.children)) return false;
    for (const c of entry.children) {
        if (isDescendantId(c, candidateId)) return true;
    }
    return false;
}

function getContainerList(menu: MenuData, submenuId: string | null): LayoutEntry[] | null {
    if (!submenuId) return menu.layout;
    const parent = findEntryRecursive(menu.layout, submenuId, ["submenu", "item"]);
    if (!parent) return null;
    if (parent.type === "item") {
        const meta = menu.items[parent.id];
        if (meta?.isVariableSubmenu || isVariableSubmenu(parent.id, meta?.label)) return null;
    }
    if (!Array.isArray(parent.children)) parent.children = [];
    return parent.children;
}

function remapIconReferencesInMenus(remaps: Map<string, string>) {
    if (remaps.size === 0) return;
    const store = loadStore();
    let changed = false;

    const remapEntries = (entries: LayoutEntry[]) => {
        for (const entry of entries) {
            if (entry.customIcon && remaps.has(entry.customIcon)) {
                entry.customIcon = remaps.get(entry.customIcon)!;
                changed = true;
            }
            if (Array.isArray(entry.children)) remapEntries(entry.children);
        }
    };

    for (const menu of Object.values(store)) {
        if (!menu) continue;
        if (Array.isArray(menu.layout)) remapEntries(menu.layout);
        if (Array.isArray(menu.defaultLayout)) remapEntries(menu.defaultLayout);
        for (const meta of Object.values(menu.items ?? {})) {
            if (meta.defaultIconId && remaps.has(meta.defaultIconId)) {
                meta.defaultIconId = remaps.get(meta.defaultIconId)!;
                changed = true;
            }
        }
    }

    const qe = loadQuickEditStore();
    if (qe.customIcon && remaps.has(qe.customIcon)) {
        qe.customIcon = remaps.get(qe.customIcon)!;
        scheduleQuickEditSave();
    }

    if (changed) scheduleSave();
}

function isBareEmojiId(id: string): boolean {
    const trimmed = id.trim();
    if (!trimmed || /[a-zA-Z0-9_-]/.test(trimmed)) return false;
    return /\p{Extended_Pictographic}/u.test(trimmed) || /^[\u2600-\u27BF\uFE0F\u200D]+$/.test(trimmed);
}

function isLeakedRootSubmenuItem(
    navId: string,
    id: string,
    label: string | undefined,
    rootIds: Set<string>
): boolean {
    if (/^\*#\d+$/.test(id)) return true;
    if (id === "*" && navId !== "switch-accounts-submenu") return true;
    if (/^remove-emoji-reactions-/i.test(id)) return true;
    if (isBareEmojiId(id)) return true;

    if (rootIds.has("apps") && (id === "command-search" || id === "menu-commands-empty" || id === "menu-commands-placeholder")) {
        return true;
    }
    if (rootIds.has("add-reaction") && id === "other-reactions") {
        return true;
    }
    if (rootIds.has("suggestions") && id === "command-suggestions") {
        return true;
    }
    if (
        rootIds.has("message-logger") &&
        /^(?:open-logs(?:-for-(?:user|channel))?|(?:blacklisted|whitelisted)Ids-(?:User|Channel)-.*)$/i.test(id)
    ) {
        return true;
    }
    if (
        (rootIds.has("mute-channel") || rootIds.has("mute-guild")) &&
        (
            /^(?:mute-duration-|for-\d+-|until-)/i.test(id) ||
            (typeof label === "string" && /^(?:For \d+ (?:Minutes?|Hours?)|Until I turn it back on)$/i.test(label.trim()))
        )
    ) {
        return true;
    }
    return false;
}

function pruneOrphanedItems(menu: MenuData): boolean {
    if (!menu.items) return false;
    const referenced = collectLayoutItemIds(menu.layout);
    if (Array.isArray(menu.defaultLayout)) {
        collectLayoutItemIds(menu.defaultLayout, referenced);
    }
    let mutated = false;
    for (const id of Object.keys(menu.items)) {
        if (!referenced.has(id)) {
            delete menu.items[id];
            mutated = true;
        }
    }
    return mutated;
}

function mergeMissingLayoutEntries(
    targetLayout: LayoutEntry[],
    sourceLayout: LayoutEntry[],
    itemsMap: Record<string, KnownItemMeta>,
    defaultHidden: boolean
) {
    const targetIds = collectLayoutItemIds(targetLayout);

    const mergeChildrenIntoParent = (parentId: string, sourceChildren: LayoutEntry[]) => {
        const meta = itemsMap[parentId];
        if (meta?.isVariableSubmenu || isVariableSubmenu(parentId, meta?.label)) return;
        const targetParent = findEntryRecursive(targetLayout, parentId, ["item", "submenu"]);
        if (!targetParent) return;
        if (!Array.isArray(targetParent.children)) targetParent.children = [];

        for (const child of sourceChildren) {
            if (child.type === "item") {
                if (!targetIds.has(child.id)) {
                    targetParent.children.push({
                        type: "item",
                        id: child.id,
                        hidden: defaultHidden,
                        ...(child.userAdded ? { userAdded: true } : {}),
                    });
                    targetIds.add(child.id);
                }
                if (Array.isArray(child.children) && child.children.length > 0) {
                    mergeChildrenIntoParent(child.id, child.children);
                }
            } else if (child.type === "submenu" && Array.isArray(child.children)) {
                mergeChildrenIntoParent(parentId, child.children);
            }
        }
    };

    const walkRoot = (entries: LayoutEntry[]) => {
        for (const entry of entries) {
            if (entry.type === "submenu") {
                if (Array.isArray(entry.children)) walkRoot(entry.children);
                continue;
            }
            if (entry.type !== "item") continue;

            if (!targetIds.has(entry.id)) {
                targetLayout.push({
                    type: "item",
                    id: entry.id,
                    hidden: defaultHidden,
                    ...(entry.userAdded ? { userAdded: true } : {}),
                });
                targetIds.add(entry.id);
            }
            if (Array.isArray(entry.children) && entry.children.length > 0) {
                mergeChildrenIntoParent(entry.id, entry.children);
            }
        }
    };

    walkRoot(sourceLayout);
}

function migrateStore(store: Record<string, MenuData>): boolean {
    let mutated = false;
    for (const menu of Object.values(store)) {
        if (!menu || !Array.isArray(menu.layout)) continue;
        const oldItems = menu.items ?? {};
        const newItems: Record<string, KnownItemMeta> = {};

        const defaultItemIds = Array.isArray(menu.defaultLayout)
            ? collectLayoutItemIds(menu.defaultLayout)
            : new Set<string>();

        const rootItemIds = new Set<string>();
        const collectRootIds = (entries: LayoutEntry[]) => {
            for (const e of entries) {
                if (e.type === "item") rootItemIds.add(e.id);
                else if (e.type === "submenu" && Array.isArray(e.children)) collectRootIds(e.children);
            }
        };
        collectRootIds(menu.layout);
        if (Array.isArray(menu.defaultLayout)) collectRootIds(menu.defaultLayout);

        const dedupeTree = (
            entries: LayoutEntry[],
            seen = new Map<string, LayoutEntry>(),
            inNativeSubmenu = false
        ): LayoutEntry[] => {
            const out: LayoutEntry[] = [];
            for (const entry of entries) {
                if (entry.type === "separator" || entry.type === "action") {
                    out.push(entry);
                    continue;
                }
                if (entry.type === "submenu") {
                    out.push({
                        ...entry,
                        label: entry.label || "Submenu",
                        children: dedupeTree(Array.isArray(entry.children) ? entry.children : [], seen, inNativeSubmenu),
                    });
                    continue;
                }
                if (/^quickreact-/i.test(entry.id) && entry.id !== "quickreact-bar") {
                    mutated = true;
                    continue;
                }
                const oldMeta = oldItems[entry.id];
                const oldLabel = oldMeta?.label;
                let normId = normalizeItemId(entry.id, oldLabel);
                if (isLikelySpellcheckSuggestionItem(menu.navId, normId, oldLabel)) {
                    normId = "var:suggestion";
                }
                const isUserAdded =
                    !defaultItemIds.has(normId) &&
                    !defaultItemIds.has(entry.id) &&
                    Boolean(
                        entry.userAdded ||
                        oldMeta?.isUserAdded ||
                        (!inNativeSubmenu &&
                            oldMeta &&
                            typeof oldMeta.isPlugin === "boolean" &&
                            oldMeta.isSubmenu === undefined &&
                            oldMeta.isDanger === undefined)
                    );
                if (!inNativeSubmenu && !isUserAdded && isLeakedRootSubmenuItem(menu.navId, normId, oldLabel, rootItemIds)) {
                    mutated = true;
                    continue;
                }
                if (normId !== entry.id) mutated = true;

                const isVarSub = Boolean(oldMeta?.isVariableSubmenu) || isVariableSubmenu(normId, oldLabel);
                const existing = seen.get(normId);
                if (existing) {
                    if (entry.hidden) existing.hidden = true;
                    if (entry.customLabel && !existing.customLabel) existing.customLabel = entry.customLabel;
                    if (entry.customIcon !== undefined && existing.customIcon === undefined) existing.customIcon = entry.customIcon;
                    if (entry.customColor !== undefined && existing.customColor === undefined) existing.customColor = entry.customColor;
                    if (isUserAdded && !existing.userAdded) existing.userAdded = true;
                    if (!isVarSub && Array.isArray(entry.children) && entry.children.length > 0 && (!existing.children || existing.children.length === 0)) {
                        existing.children = dedupeTree(entry.children, seen, true);
                    }
                    mutated = true;
                } else {
                    const nextEntry: LayoutEntry = { ...entry, id: normId };
                    if (isUserAdded) {
                        if (!nextEntry.userAdded) {
                            nextEntry.userAdded = true;
                            mutated = true;
                        }
                    } else if (nextEntry.userAdded) {
                        delete nextEntry.userAdded;
                        mutated = true;
                    }
                    if (isVarSub) {
                        if (nextEntry.children !== undefined) {
                            delete nextEntry.children;
                            mutated = true;
                        }
                    } else if (Array.isArray(entry.children)) {
                        nextEntry.children = dedupeTree(entry.children, seen, true);
                    }
                    seen.set(normId, nextEntry);
                    out.push(nextEntry);
                }
            }
            return out;
        };

        menu.layout = dedupeTree(menu.layout);
        if (Array.isArray(menu.defaultLayout)) {
            menu.defaultLayout = dedupeTree(menu.defaultLayout);
        }

        for (const [oldId, meta] of Object.entries(oldItems)) {
            if (/^quickreact-/i.test(oldId) && oldId !== "quickreact-bar") {
                mutated = true;
                continue;
            }
            let normId = normalizeItemId(oldId, meta?.label);
            let isVar = Boolean(meta?.isVariable) || normId.startsWith("var:");
            if (isLikelySpellcheckSuggestionItem(menu.navId, normId, meta?.label)) {
                normId = "var:suggestion";
                isVar = true;
            }
            if (normId !== oldId) mutated = true;
            const cleanLabel = normId === "var:suggestion"
                ? "<suggestion>"
                : meta?.label
                    ? templatizeDynamicLabel(meta.label, normId, menu.navId)
                    : prettifyItemId(normId);
            const isVarSub = Boolean(meta?.isVariableSubmenu) || (Boolean(meta?.isSubmenu) && isVariableSubmenu(normId, cleanLabel));
            const layoutEntry = findEntryRecursive(menu.layout, normId, ["item"]);
            const isUserAdded = Boolean(!defaultItemIds.has(normId) && (layoutEntry?.userAdded || meta?.isUserAdded));
            if (
                cleanLabel !== meta?.label ||
                Boolean(meta?.isVariableSubmenu) !== isVarSub ||
                Boolean(meta?.isVariable) !== isVar ||
                Boolean(meta?.isUserAdded) !== isUserAdded
            ) {
                mutated = true;
            }
            if (!newItems[normId]) {
                newItems[normId] = {
                    ...meta,
                    id: normId,
                    label: cleanLabel,
                    isVariable: isVar || undefined,
                    isVariableSubmenu: isVarSub || undefined,
                    isUserAdded: isUserAdded || undefined,
                };
            }
        }
        menu.items = newItems;
        if (pruneOrphanedItems(menu)) mutated = true;
    }
    return mutated;
}

function loadStore(): Record<string, MenuData> {
    if (cache) return cache;
    try {
        const raw = readStorage();
        const parsed = raw ? JSON.parse(raw) : {};
        cache = parsed && typeof parsed === "object" ? parsed : {};
    } catch {
        cache = {};
    }
    if (migrateStore(cache!)) scheduleSave();
    return cache!;
}

function isJunkScrapedIcon(icon: ScrapedIcon): boolean {
    if (!icon || !icon.innerHtml) return true;
    if (icon.viewBox === "0 0 17 22") return true;
    const html = icon.innerHtml.toLowerCase();
    if (html.includes("<filter") || html.includes('opacity="0.55"')) return true;
    if (!/<(path|rect|polygon|polyline|line)\b/.test(html)) return true;
    if (/^<path\b[^>]*d="m12 20c16\.4183 20 20 16\.4183/.test(html.trim())) return true;
    return false;
}

function loadIconsStore(): Record<string, ScrapedIcon> {
    if (iconsCache) return iconsCache;
    try {
        const raw = readIconsStorage();
        const parsed = raw ? JSON.parse(raw) : {};
        iconsCache = parsed && typeof parsed === "object" ? parsed : {};
    } catch {
        iconsCache = {};
    }

    let mutated = false;
    const byGeo = new Map<string, string>();
    const remaps = new Map<string, string>();

    for (const [id, icon] of Object.entries(iconsCache!)) {
        if (isJunkScrapedIcon(icon)) {
            delete iconsCache![id];
            mutated = true;
            continue;
        }
        const geoKey = computeIconGeometryKey(icon);
        const existingId = byGeo.get(geoKey);
        if (existingId && existingId !== id) {
            remaps.set(id, existingId);
            delete iconsCache![id];
            mutated = true;
        } else {
            byGeo.set(geoKey, id);
        }
    }

    if (remaps.size > 0) remapIconReferencesInMenus(remaps);
    if (mutated) scheduleIconsSave();
    return iconsCache!;
}

function scheduleSave() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
        saveTimer = null;
        try {
            writeStorage(JSON.stringify(loadStore()));
        } catch (err) {
            console.error("[ContextMenuEditor] Failed to persist settings:", err);
        }
    }, 150);
}

function scheduleIconsSave() {
    if (iconsSaveTimer) clearTimeout(iconsSaveTimer);
    iconsSaveTimer = setTimeout(() => {
        iconsSaveTimer = null;
        try {
            writeIconsStorage(JSON.stringify(loadIconsStore()));
        } catch (err) {
            console.error("[ContextMenuEditor] Failed to persist scraped icons:", err);
        }
    }, 150);
}

function notifyListeners() {
    for (const fn of listeners) fn();
}

function emit() {
    scheduleSave();
    notifyListeners();
}

export function subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export function getAllMenus(): Record<string, MenuData> {
    return loadStore();
}

export function getMenuData(navId: string): MenuData | undefined {
    return loadStore()[navId];
}

export function getAllScrapedIcons(): Record<string, ScrapedIcon> {
    return loadIconsStore();
}

export function getScrapedIcon(iconId: string): ScrapedIcon | undefined {
    return loadIconsStore()[iconId];
}

export function ensureScrapedIconSaved(icon: ScrapedIcon): string {
    const icons = loadIconsStore();
    if (icons[icon.id]) return icon.id;
    const geoKey = computeIconGeometryKey(icon);
    for (const existing of Object.values(icons)) {
        if (computeIconGeometryKey(existing) === geoKey) return existing.id;
    }
    icons[icon.id] = { ...icon };
    scheduleIconsSave();
    notifyListeners();
    return icon.id;
}

export function deleteScrapedIcon(iconId: string) {
    const icons = loadIconsStore();
    if (!icons[iconId]) return;
    delete icons[iconId];
    scheduleIconsSave();
    notifyListeners();
}

function upsertScrapedIcon(name: string, iconData: Omit<ScrapedIcon, "id" | "name">): { iconId: string; added: boolean; } {
    const geoKey = computeIconGeometryKey(iconData);
    const icons = loadIconsStore();

    for (const existing of Object.values(icons)) {
        if (computeIconGeometryKey(existing) === geoKey) {
            return { iconId: existing.id, added: false };
        }
    }

    const iconId = `ic_${hashString(geoKey)}`;
    if (!icons[iconId]) {
        icons[iconId] = {
            id: iconId,
            name: name.trim() || "Icon",
            viewBox: iconData.viewBox,
            fill: iconData.fill,
            stroke: iconData.stroke,
            strokeWidth: iconData.strokeWidth,
            strokeLinecap: iconData.strokeLinecap,
            strokeLinejoin: iconData.strokeLinejoin,
            innerHtml: namespaceSvgIds(iconData.innerHtml, iconId),
        };
        return { iconId, added: true };
    }
    return { iconId, added: false };
}

export function registerStandaloneScrapedIcon(
    name: string,
    iconData: Omit<ScrapedIcon, "id" | "name">
): string {
    const { iconId, added } = upsertScrapedIcon(name, iconData);
    if (added) {
        scheduleIconsSave();
        notifyListeners();
    }
    return iconId;
}

export function registerScrapedIcon(
    navId: string,
    itemId: string,
    itemLabel: string,
    iconData: Omit<ScrapedIcon, "id" | "name">
): string {
    const { iconId, added: iconsChanged } = upsertScrapedIcon(
        itemLabel.trim() || prettifyItemId(itemId),
        iconData
    );
    let menusChanged = false;
    const menu = loadStore()[navId];
    if (menu && menu.items[itemId] && menu.items[itemId].defaultIconId !== iconId) {
        menu.items[itemId].defaultIconId = iconId;
        menusChanged = true;
    }
    if (iconsChanged) scheduleIconsSave();
    if (menusChanged) scheduleSave();
    if (iconsChanged || menusChanged) notifyListeners();
    return iconId;
}

function ensureMenu(navId: string): MenuData {
    const store = loadStore();
    if (!store[navId]) {
        store[navId] = {
            navId,
            customized: false,
            layout: [],
            defaultLayout: [],
            items: {},
            hideNewItems: false,
        };
    }
    return store[navId];
}

function cloneLayout(layout: LayoutEntry[]): LayoutEntry[] {
    return layout.map(e =>
        Array.isArray(e.children)
            ? { ...e, children: cloneLayout(e.children) }
            : { ...e }
    );
}

function nextId(layout: LayoutEntry[], type: LayoutEntry["type"], prefix: string): string {
    const existing = collectLayoutIdsByType(layout, type);
    let n = 1;
    while (existing.has(`${prefix}-${n}`)) n++;
    return `${prefix}-${n}`;
}

function nodesToLayout(nodes: ExtractedNode[], sepState = { count: 1 }): LayoutEntry[] {
    const out: LayoutEntry[] = [];
    for (const node of nodes) {
        if (node.kind === "separator") {
            if (out.length === 0 || out[out.length - 1].type === "separator") continue;
            out.push({ type: "separator", id: `sep-${sepState.count++}` });
        } else {
            const entry: LayoutEntry = { type: "item", id: node.id, hidden: false };
            const varSub = Boolean(node.isVariableSubmenu) || isVariableSubmenu(node.id, node.label);
            if (!varSub && Array.isArray(node.children) && node.children.length > 0) {
                entry.children = nodesToLayout(node.children, sepState);
            }
            out.push(entry);
        }
    }
    while (out.length > 0 && out[out.length - 1].type === "separator") out.pop();
    return out;
}

function collectMetaFromNodes(
    nodes: ExtractedNode[],
    navId: string,
    out: Record<string, KnownItemMeta>
) {
    for (const n of nodes) {
        if (n.kind !== "item") continue;
        const cleanLabel = templatizeDynamicLabel(n.label, n.id, navId);
        const varSub = Boolean(n.isVariableSubmenu) || (Boolean(n.isSubmenu) && isVariableSubmenu(n.id, cleanLabel));
        const hasChildren = Boolean(n.isSubmenu || (!varSub && Array.isArray(n.children) && n.children.length > 0));
        out[n.id] = {
            id: n.id,
            label: cleanLabel,
            isSubmenu: hasChildren || undefined,
            isVariableSubmenu: varSub || undefined,
            isVariable: Boolean(n.isVariable || n.id.startsWith("var:")) || undefined,
            isDanger: n.isDanger || undefined,
            isPlugin: n.isPlugin || undefined,
            defaultIconId: n.iconId,
        };
        if (!varSub && Array.isArray(n.children) && n.children.length > 0) {
            collectMetaFromNodes(n.children, navId, out);
        }
    }
}

function mergeDiscoveredMenuIntoStore(
    store: Record<string, MenuData>,
    navId: string,
    nodes: ExtractedNode[],
    source: "live" | "static"
): { menu: MenuData; changed: boolean; } {
    const existing = store[navId];
    let changed = false;

    if (!existing || (existing.layout.length === 0 && !existing.customized)) {
        const items: Record<string, KnownItemMeta> = {};
        collectMetaFromNodes(nodes, navId, items);
        const initialLayout = nodesToLayout(nodes);
        store[navId] = {
            navId,
            customized: false,
            layout: initialLayout,
            defaultLayout: cloneLayout(initialLayout),
            items,
            hideNewItems: false,
            lastSeen: Date.now(),
            seenLive: source === "live" ? true : existing?.seenLive,
        };
        return { menu: store[navId], changed: true };
    }

    if (source === "live" && !existing.seenLive) {
        existing.seenLive = true;
        changed = true;
    }

    const layoutIds = collectLayoutItemIds(existing.layout);
    const defaultIds = collectLayoutItemIds(existing.defaultLayout);

    const mergeList = (nodeList: ExtractedNode[], parentId: string | null) => {
        let prevItemId: string | null = null;
        for (const n of nodeList) {
            if (n.kind !== "item") continue;

            const prevMeta = existing.items[n.id];
            const nextLabel = templatizeDynamicLabel(n.label, n.id, navId);
            const fallbackPretty = prettifyItemId(n.id);
            const isVar = Boolean(prevMeta?.isVariable || n.isVariable || n.id.startsWith("var:")) || undefined;

            let resolvedLabel = prevMeta?.label ?? nextLabel;
            if (isVar && nextLabel.startsWith("<") && nextLabel.endsWith(">")) {
                resolvedLabel = nextLabel;
            } else if (!prevMeta) {
                resolvedLabel = nextLabel || fallbackPretty;
            } else if (source === "live") {
                if (nextLabel.length > 0 && (nextLabel.includes("<") || !nextLabel.includes("@"))) {
                    resolvedLabel = nextLabel;
                }
            } else if (nextLabel.length > 0 && prevMeta.label === fallbackPretty && nextLabel !== fallbackPretty) {
                resolvedLabel = nextLabel;
            }

            const varSub = Boolean(prevMeta?.isVariableSubmenu || n.isVariableSubmenu || isVariableSubmenu(n.id, resolvedLabel));
            const hasChildren = Boolean(n.isSubmenu || (!varSub && Array.isArray(n.children) && n.children.length > 0));
            const resolvedIconId = prevMeta?.defaultIconId ?? n.iconId;
            const resolvedIsSubmenu = Boolean(prevMeta?.isSubmenu || hasChildren) || undefined;
            const resolvedIsVarSub = (resolvedIsSubmenu && varSub) || undefined;
            const resolvedIsDanger = source === "live" ? Boolean(n.isDanger) : Boolean(prevMeta?.isDanger || n.isDanger);
            const resolvedIsPlugin = Boolean(prevMeta?.isPlugin || n.isPlugin) || undefined;

            if (
                !prevMeta ||
                prevMeta.label !== resolvedLabel ||
                Boolean(prevMeta.isSubmenu) !== Boolean(resolvedIsSubmenu) ||
                Boolean(prevMeta.isVariableSubmenu) !== Boolean(resolvedIsVarSub) ||
                Boolean(prevMeta.isVariable) !== Boolean(isVar) ||
                Boolean(prevMeta.isDanger) !== Boolean(resolvedIsDanger) ||
                Boolean(prevMeta.isPlugin) !== Boolean(resolvedIsPlugin) ||
                Boolean(prevMeta.isUserAdded) ||
                prevMeta.defaultIconId !== resolvedIconId
            ) {
                existing.items[n.id] = {
                    id: n.id,
                    label: resolvedLabel,
                    isSubmenu: resolvedIsSubmenu,
                    isVariableSubmenu: resolvedIsVarSub,
                    isVariable: isVar,
                    isDanger: resolvedIsDanger || undefined,
                    isPlugin: resolvedIsPlugin,
                    defaultIconId: resolvedIconId,
                };
                changed = true;
            }

            const existingLayoutItem = findEntryRecursive(existing.layout, n.id, ["item"]);
            if (existingLayoutItem?.userAdded) {
                delete existingLayoutItem.userAdded;
                changed = true;
            }

            const layoutTarget = parentId
                ? getContainerList(existing, parentId)
                : existing.layout;

            if (!layoutIds.has(n.id) && layoutTarget) {
                const newEntry: LayoutEntry = {
                    type: "item",
                    id: n.id,
                    hidden: existing.customized ? Boolean(existing.hideNewItems) : false,
                };
                if (n.id === "quickreact-bar" && !parentId) {
                    layoutTarget.unshift(newEntry);
                } else if (!existing.customized && prevItemId) {
                    const idx = layoutTarget.findIndex(e => e.type === "item" && e.id === prevItemId);
                    if (idx !== -1) layoutTarget.splice(idx + 1, 0, newEntry);
                    else layoutTarget.push(newEntry);
                } else {
                    layoutTarget.push(newEntry);
                }
                layoutIds.add(n.id);
                changed = true;
            }

            let defaultTarget: LayoutEntry[] | null = existing.defaultLayout;
            if (parentId) {
                const defParent = findEntryRecursive(existing.defaultLayout, parentId, ["item", "submenu"]);
                if (defParent) {
                    if (!Array.isArray(defParent.children)) defParent.children = [];
                    defaultTarget = defParent.children;
                } else {
                    defaultTarget = null;
                }
            }

            if (!defaultIds.has(n.id) && defaultTarget) {
                const defEntry: LayoutEntry = { type: "item", id: n.id, hidden: false };
                if (n.id === "quickreact-bar" && !parentId) {
                    defaultTarget.unshift(defEntry);
                } else if (prevItemId) {
                    const idx = defaultTarget.findIndex(e => e.type === "item" && e.id === prevItemId);
                    if (idx !== -1) defaultTarget.splice(idx + 1, 0, defEntry);
                    else defaultTarget.push(defEntry);
                } else {
                    defaultTarget.push(defEntry);
                }
                defaultIds.add(n.id);
                changed = true;
            }

            if (resolvedIsVarSub) {
                const existingEntry = findEntryRecursive(existing.layout, n.id, ["item"]);
                if (existingEntry && existingEntry.children !== undefined) {
                    delete existingEntry.children;
                    changed = true;
                }
                const defEntry = findEntryRecursive(existing.defaultLayout, n.id, ["item"]);
                if (defEntry && defEntry.children !== undefined) {
                    delete defEntry.children;
                    changed = true;
                }
            } else if (Array.isArray(n.children) && n.children.length > 0) {
                const parentLayoutEntry = findEntryRecursive(existing.layout, n.id, ["item", "submenu"]);
                if (parentLayoutEntry && !Array.isArray(parentLayoutEntry.children)) {
                    parentLayoutEntry.children = [];
                    changed = true;
                }
                const parentDefaultEntry = findEntryRecursive(existing.defaultLayout, n.id, ["item", "submenu"]);
                if (parentDefaultEntry && !Array.isArray(parentDefaultEntry.children)) {
                    parentDefaultEntry.children = [];
                    changed = true;
                }
                mergeList(n.children, n.id);
            }

            prevItemId = n.id;
        }
    };

    mergeList(nodes, null);

    if (pruneOrphanedItems(existing)) {
        changed = true;
    }

    if (changed) {
        existing.lastSeen = Date.now();
    }
    return { menu: existing, changed };
}

export function recordDiscoveredMenu(
    navId: string,
    nodes: ExtractedNode[],
    source: "live" | "static" = "live"
): MenuData {
    const store = loadStore();
    const { menu, changed } = mergeDiscoveredMenuIntoStore(store, navId, nodes, source);
    if (changed) emit();
    return menu;
}

export function recordStaticDiscoveredMenusBatch(
    entries: Array<{ navId: string; nodes: ExtractedNode[]; }>
): number {
    const store = loadStore();
    let anyChanged = false;
    let updatedCount = 0;

    for (const item of entries) {
        if (!item.navId) continue;
        const { changed } = mergeDiscoveredMenuIntoStore(store, item.navId, item.nodes, "static");
        if (changed) {
            anyChanged = true;
            updatedCount++;
        }
    }

    if (anyChanged) emit();
    return updatedCount;
}

export function setItemHidden(navId: string, itemId: string, hidden: boolean) {
    const menu = ensureMenu(navId);
    const entry = findEntryRecursive(menu.layout, itemId, ["item"]);
    if (!entry || Boolean(entry.hidden) === hidden) return;
    pushHistory();
    entry.hidden = hidden;
    menu.customized = true;
    emit();
}

export function renameItem(navId: string, itemId: string, newLabel: string) {
    const menu = ensureMenu(navId);
    const entry = findEntryRecursive(menu.layout, itemId, ["item", "action"]);
    if (!entry) return;
    const trimmed = newLabel.trim();
    if (entry.type === "action") {
        const nextLabel = trimmed || `React ${entry.emoji ?? ""}`.trim();
        if (entry.label === nextLabel) return;
        pushHistory();
        entry.label = nextLabel;
    } else {
        const original = menu.items[itemId]?.label;
        const nextCustom = !trimmed || trimmed === original ? undefined : trimmed;
        if (entry.customLabel === nextCustom) return;
        pushHistory();
        if (nextCustom === undefined) delete entry.customLabel;
        else entry.customLabel = nextCustom;
    }
    menu.customized = true;
    emit();
}

export function setEntryIcon(navId: string, entryId: string, iconId: string | undefined) {
    const menu = ensureMenu(navId);
    const entry = findEntryRecursive(menu.layout, entryId, ["item", "submenu", "action"]);
    if (!entry || entry.customIcon === iconId) return;
    pushHistory();
    if (iconId === undefined) delete entry.customIcon;
    else entry.customIcon = iconId;
    menu.customized = true;
    emit();
}

export function setEntryColor(navId: string, entryId: string, color: CustomColorId | undefined) {
    const menu = ensureMenu(navId);
    const entry = findEntryRecursive(menu.layout, entryId, ["item", "submenu", "action"]);
    if (!entry) return;
    const origIsDanger = entry.type === "item" ? Boolean(menu.items[entryId]?.isDanger) : false;
    const normalized: CustomColorId | undefined =
        color === undefined
            ? undefined
            : (color === "danger" && origIsDanger) || (color === "default" && !origIsDanger)
                ? undefined
                : color;
    if (entry.customColor === normalized) return;
    pushHistory();
    if (normalized === undefined) delete entry.customColor;
    else entry.customColor = normalized;
    menu.customized = true;
    emit();
}

export function setQuickReactionSlot(navId: string, slotIndex: number, emoji: string) {
    if (slotIndex < 0 || slotIndex > 3) return;
    const menu = ensureMenu(navId);
    const trimmed = emoji.trim();
    if ((menu.quickReactions?.[slotIndex] ?? "") === trimmed) return;
    pushHistory(`qr:${navId}:${slotIndex}`);
    const next: [string, string, string, string] = menu.quickReactions
        ? [...menu.quickReactions] as [string, string, string, string]
        : ["", "", "", ""];
    next[slotIndex] = trimmed;
    if (next.every(v => v.length === 0)) delete menu.quickReactions;
    else menu.quickReactions = next;
    menu.customized = true;
    emit();
}

export function resetQuickReactions(navId: string) {
    const menu = ensureMenu(navId);
    if (!menu.quickReactions) return;
    pushHistory();
    delete menu.quickReactions;
    emit();
}

export function restoreAllHidden(navId: string) {
    const menu = ensureMenu(navId);
    pushHistory();
    const walk = (entries: LayoutEntry[]) => {
        for (const entry of entries) {
            if (entry.type === "item") entry.hidden = false;
            if (Array.isArray(entry.children)) walk(entry.children);
        }
    };
    walk(menu.layout);
    menu.customized = true;
    emit();
}

export function addSeparator(navId: string, insertAtIndex?: number, submenuId: string | null = null) {
    const menu = ensureMenu(navId);
    const targetList = getContainerList(menu, submenuId);
    if (!targetList) return;
    pushHistory();
    const sep: LayoutEntry = { type: "separator", id: nextId(menu.layout, "separator", "sep") };
    if (typeof insertAtIndex === "number" && insertAtIndex >= 0 && insertAtIndex <= targetList.length) {
        targetList.splice(insertAtIndex, 0, sep);
    } else {
        targetList.push(sep);
    }
    menu.customized = true;
    emit();
}

export function removeSeparator(navId: string, sepId: string, submenuId: string | null = null) {
    const menu = ensureMenu(navId);
    const targetList = getContainerList(menu, submenuId);
    if (!targetList) return;
    const idx = targetList.findIndex(e => e.type === "separator" && e.id === sepId);
    if (idx === -1) return;
    pushHistory();
    targetList.splice(idx, 1);
    menu.customized = true;
    emit();
}

export function addCustomAction(
    navId: string,
    emoji: string,
    label?: string,
    submenuId: string | null = null,
    insertAtIndex?: number
): string {
    const cleanEmoji = emoji.trim();
    if (!cleanEmoji) return "";
    const menu = ensureMenu(navId);
    const targetList = getContainerList(menu, submenuId);
    if (!targetList) return "";
    pushHistory();
    const id = nextId(menu.layout, "action", "act");
    const entry: LayoutEntry = {
        type: "action",
        id,
        actionKind: "react",
        emoji: cleanEmoji,
        label: label?.trim() || `React ${cleanEmoji}`,
    };
    if (typeof insertAtIndex === "number" && insertAtIndex >= 0 && insertAtIndex <= targetList.length) {
        targetList.splice(insertAtIndex, 0, entry);
    } else {
        targetList.push(entry);
    }
    menu.customized = true;
    emit();
    return id;
}

export function removeCustomAction(navId: string, actionId: string, submenuId: string | null = null) {
    const menu = ensureMenu(navId);
    const targetList = getContainerList(menu, submenuId);
    if (!targetList) return;
    const idx = targetList.findIndex(e => e.type === "action" && e.id === actionId);
    if (idx === -1) return;
    pushHistory();
    targetList.splice(idx, 1);
    menu.customized = true;
    emit();
}

export function addSubmenu(
    navId: string,
    label = "New Submenu",
    insertAtIndex?: number,
    parentSubmenuId: string | null = null
): string {
    const menu = ensureMenu(navId);
    const targetList = getContainerList(menu, parentSubmenuId);
    if (!targetList) return "";
    pushHistory();
    const id = nextId(menu.layout, "submenu", "sub");
    const sub: LayoutEntry = { type: "submenu", id, label: label.trim() || "New Submenu", children: [] };
    const idx = typeof insertAtIndex === "number"
        ? Math.max(0, Math.min(insertAtIndex, targetList.length))
        : targetList.length;
    targetList.splice(idx, 0, sub);
    menu.customized = true;
    emit();
    return id;
}

export function renameSubmenu(navId: string, submenuId: string, label: string) {
    const menu = ensureMenu(navId);
    const sub = findEntryRecursive(menu.layout, submenuId, ["submenu"]);
    if (!sub) return;
    const nextLabel = label.trim() || "Submenu";
    if (sub.label === nextLabel) return;
    pushHistory();
    sub.label = nextLabel;
    menu.customized = true;
    emit();
}

export function removeSubmenu(navId: string, submenuId: string) {
    const menu = ensureMenu(navId);
    const loc = findEntryLocationRecursive(menu.layout, submenuId, null, ["submenu"]);
    if (!loc) return;
    const container = getContainerList(menu, loc.parentId);
    if (!container) return;
    pushHistory();
    const [removed] = container.splice(loc.index, 1);
    const unwrapped = (removed.children ?? []).filter(c => c.type === "item" || c.type === "action" || c.type === "submenu");
    if (unwrapped.length > 0) container.splice(loc.index, 0, ...unwrapped);
    menu.customized = true;
    emit();
}

export interface EntryLocation {
    submenuId: string | null;
    index: number;
}

export interface EntryDropTarget {
    submenuId: string | null;
    insertSlot: number | "append";
}

function moveEntryAcrossInternal(
    navId: string,
    source: EntryLocation,
    target: EntryDropTarget,
    recordHistory: boolean
) {
    const menu = ensureMenu(navId);
    const srcList = getContainerList(menu, source.submenuId);
    const dstList = getContainerList(menu, target.submenuId);
    if (!srcList || !dstList) return;
    if (source.index < 0 || source.index >= srcList.length) return;
    const entry = srcList[source.index];
    if (target.submenuId !== null && isDescendantId(entry, target.submenuId)) return;
    const rawSlot = target.insertSlot === "append" ? dstList.length : target.insertSlot;
    if (recordHistory) pushHistory();
    if (srcList === dstList) {
        const clamped = Math.max(0, Math.min(rawSlot, dstList.length));
        const [moved] = srcList.splice(source.index, 1);
        const adjusted = source.index < clamped ? clamped - 1 : clamped;
        dstList.splice(Math.max(0, Math.min(adjusted, dstList.length)), 0, moved);
    } else {
        const [moved] = srcList.splice(source.index, 1);
        const clamped = Math.max(0, Math.min(rawSlot, dstList.length));
        dstList.splice(clamped, 0, moved);
    }
    menu.customized = true;
    emit();
}

export function moveEntryAcross(navId: string, source: EntryLocation, target: EntryDropTarget) {
    moveEntryAcrossInternal(navId, source, target, true);
}

export function restoreHiddenAt(navId: string, itemId: string, target: EntryDropTarget) {
    const menu = ensureMenu(navId);
    const loc = findEntryLocationRecursive(menu.layout, itemId, null, ["item"]);
    if (!loc) return;
    if (target.submenuId !== null && isDescendantId(loc.entry, target.submenuId)) return;
    pushHistory();
    loc.entry.hidden = false;
    moveEntryAcrossInternal(navId, { submenuId: loc.parentId, index: loc.index }, target, false);
}

export function moveItemToSubmenu(navId: string, itemId: string, targetSubmenuId: string | null) {
    const menu = ensureMenu(navId);
    const loc = findEntryLocationRecursive(menu.layout, itemId, null, ["item", "action", "submenu"]);
    if (!loc || loc.parentId === targetSubmenuId) return;
    if (targetSubmenuId !== null && isDescendantId(loc.entry, targetSubmenuId)) return;
    if (targetSubmenuId === null) {
        const topParentLoc = loc.parentId ? findEntryLocationRecursive(menu.layout, loc.parentId, null, ["submenu", "item"]) : null;
        const insertSlot = topParentLoc && topParentLoc.parentId === null ? topParentLoc.index + 1 : menu.layout.length;
        moveEntryAcrossInternal(navId, { submenuId: loc.parentId, index: loc.index }, { submenuId: null, insertSlot }, true);
    } else {
        moveEntryAcrossInternal(navId, { submenuId: loc.parentId, index: loc.index }, { submenuId: targetSubmenuId, insertSlot: "append" }, true);
    }
}

export function moveEntryOutOneLevel(navId: string, itemId: string) {
    const menu = ensureMenu(navId);
    const loc = findEntryLocationRecursive(menu.layout, itemId, null, ["item", "action", "submenu"]);
    if (!loc || loc.parentId === null) return;
    const parentLoc = findEntryLocationRecursive(menu.layout, loc.parentId, null, ["submenu", "item"]);
    if (!parentLoc) return;
    moveEntryAcrossInternal(
        navId,
        { submenuId: loc.parentId, index: loc.index },
        { submenuId: parentLoc.parentId, insertSlot: parentLoc.index + 1 },
        true
    );
}

export function addCustomItemById(navId: string, rawId: string, customLabel?: string) {
    const id = normalizeItemId(rawId, customLabel);
    if (!id) return;
    const menu = ensureMenu(navId);
    pushHistory();
    const inDefault = collectLayoutItemIds(menu.defaultLayout).has(id);
    const existing = findEntryRecursive(menu.layout, id, ["item"]);
    if (existing) {
        existing.hidden = false;
        if (!inDefault) existing.userAdded = true;
    } else {
        menu.layout.push({
            type: "item",
            id,
            hidden: false,
            ...(inDefault ? {} : { userAdded: true }),
        });
    }
    if (!menu.items[id]) {
        menu.items[id] = {
            id,
            label: customLabel?.trim() || prettifyItemId(id),
            isPlugin: id.startsWith("vc-"),
            isVariable: id.startsWith("var:") || undefined,
            isUserAdded: !inDefault || undefined,
        };
    } else if (!inDefault) {
        menu.items[id].isUserAdded = true;
        if (customLabel?.trim()) menu.items[id].label = customLabel.trim();
    }
    menu.customized = true;
    emit();
}

export function setHideNewItems(navId: string, hide: boolean) {
    const menu = ensureMenu(navId);
    if (Boolean(menu.hideNewItems) === hide) return;
    pushHistory();
    menu.hideNewItems = hide;
    menu.customized = true;
    emit();
}

export function resetMenu(navId: string) {
    const store = loadStore();
    const menu = store[navId];
    if (!menu) return;
    pushHistory();
    if (menu.defaultLayout.length > 0) {
        menu.layout = cloneLayout(menu.defaultLayout);
        menu.customized = false;
        menu.hideNewItems = false;
        delete menu.quickReactions;
    } else {
        delete store[navId];
    }
    emit();
}

export function resetAllMenus() {
    const store = loadStore();
    pushHistory();
    for (const navId of Object.keys(store)) {
        const menu = store[navId];
        if (menu.defaultLayout.length > 0) {
            menu.layout = cloneLayout(menu.defaultLayout);
            menu.customized = false;
            menu.hideNewItems = false;
            delete menu.quickReactions;
        } else {
            delete store[navId];
        }
    }
    emit();
}

export function clearDiscoveredCache() {
    cache = {};
    iconsCache = {};
    undoStack.length = 0;
    redoStack.length = 0;
    scheduleIconsSave();
    emit();
}

export function exportBackupData(options: { includeMenus: boolean; includeIcons: boolean; }): string {
    const payload: BackupPayload = {
        version: 1,
        exportedAt: Date.now(),
    };
    if (options.includeMenus) {
        payload.menus = loadStore();
        payload.quickEdit = loadQuickEditStore();
        const presets = loadPresetsStore();
        if (presets.length > 0) payload.presets = presets;
    }
    if (options.includeIcons) payload.icons = loadIconsStore();
    return JSON.stringify(payload, null, 2);
}

function isValidMenuData(obj: any): obj is MenuData {
    return Boolean(
        obj &&
        typeof obj === "object" &&
        typeof obj.navId === "string" &&
        Array.isArray(obj.layout) &&
        obj.items &&
        typeof obj.items === "object"
    );
}

function isValidScrapedIcon(obj: any): obj is ScrapedIcon {
    return Boolean(
        obj &&
        typeof obj === "object" &&
        typeof obj.id === "string" &&
        typeof obj.viewBox === "string" &&
        typeof obj.innerHtml === "string"
    );
}

function mergeIncomingIcons(
    incomingIcons: Record<string, ScrapedIcon>,
    mode: "merge" | "replace"
): { iconsImported: number; iconRemaps: Map<string, string>; } {
    const currentIcons = loadIconsStore();
    const nextIcons: Record<string, ScrapedIcon> = mode === "replace" ? {} : { ...currentIcons };
    const existingGeoToId = new Map<string, string>();
    for (const ic of Object.values(nextIcons)) {
        existingGeoToId.set(computeIconGeometryKey(ic), ic.id);
    }

    let iconsImported = 0;
    const iconRemaps = new Map<string, string>();

    for (const [key, rawIcon] of Object.entries(incomingIcons)) {
        if (!isValidScrapedIcon(rawIcon) || isJunkScrapedIcon(rawIcon)) continue;
        const cleanIcon: ScrapedIcon = {
            id: rawIcon.id || key,
            name: typeof rawIcon.name === "string" ? rawIcon.name : "Imported Icon",
            viewBox: rawIcon.viewBox,
            fill: rawIcon.fill,
            stroke: rawIcon.stroke,
            strokeWidth: rawIcon.strokeWidth,
            strokeLinecap: rawIcon.strokeLinecap,
            strokeLinejoin: rawIcon.strokeLinejoin,
            innerHtml: rawIcon.innerHtml,
        };
        const geoKey = computeIconGeometryKey(cleanIcon);
        const existingId = existingGeoToId.get(geoKey);
        if (existingId) {
            if (existingId !== cleanIcon.id) iconRemaps.set(cleanIcon.id, existingId);
            continue;
        }
        nextIcons[cleanIcon.id] = cleanIcon;
        existingGeoToId.set(geoKey, cleanIcon.id);
        iconsImported++;
    }

    iconsCache = nextIcons;
    scheduleIconsSave();
    return { iconsImported, iconRemaps };
}

function sanitizeQuickEditAppearance(
    raw: QuickEditAppearance | undefined,
    iconRemaps: Map<string, string>
): QuickEditAppearance {
    const cleaned: QuickEditAppearance = {};
    if (!raw || typeof raw !== "object") return cleaned;
    if (typeof raw.label === "string" && raw.label.trim() && raw.label.trim() !== "Edit Context Menu...") {
        cleaned.label = raw.label.trim();
    }
    if (typeof raw.customIcon === "string") {
        cleaned.customIcon = iconRemaps.get(raw.customIcon) ?? raw.customIcon;
    }
    if (typeof raw.customColor === "string" && COLOR_OPTIONS.some(c => c.id === raw.customColor)) {
        if (raw.customColor !== "default") cleaned.customColor = raw.customColor;
    }
    return cleaned;
}

function applyPresetPayload(payload: any): { ok: true; menusApplied: number; } | { ok: false; error: string; } {
    if (!payload || typeof payload !== "object") {
        return { ok: false, error: "Invalid preset data." };
    }

    let incomingMenus: Record<string, MenuData> = {};
    let incomingIcons: Record<string, ScrapedIcon> | null = null;
    let incomingQuickEdit: QuickEditAppearance | undefined;

    if (payload.menus && typeof payload.menus === "object" && !Array.isArray(payload.menus)) {
        incomingMenus = payload.menus;
    } else {
        const vals = Object.values(payload);
        if (vals.length > 0 && vals.every(isValidMenuData)) {
            incomingMenus = payload;
        }
    }
    if (payload.icons && typeof payload.icons === "object" && !Array.isArray(payload.icons)) {
        incomingIcons = payload.icons;
    }
    if (payload.quickEdit && typeof payload.quickEdit === "object" && !Array.isArray(payload.quickEdit)) {
        incomingQuickEdit = payload.quickEdit;
    }

    let iconRemaps = new Map<string, string>();
    if (incomingIcons) {
        iconRemaps = mergeIncomingIcons(incomingIcons, "merge").iconRemaps;
    }

    pushHistory();
    const store = loadStore();

    for (const navId of Object.keys(store)) {
        const menu = store[navId];
        if (!menu) continue;
        if (menu.defaultLayout.length > 0) {
            menu.layout = cloneLayout(menu.defaultLayout);
            menu.customized = false;
            menu.hideNewItems = false;
            delete menu.quickReactions;
        }
    }

    let menusApplied = 0;

    for (const [key, rawMenu] of Object.entries(incomingMenus)) {
        if (!isValidMenuData(rawMenu)) continue;
        const navId = rawMenu.navId || key;
        const existing = store[navId];
        const clonedLayout = cloneLayout(rawMenu.layout);
        const clonedDef = cloneLayout(Array.isArray(rawMenu.defaultLayout) && rawMenu.defaultLayout.length > 0 ? rawMenu.defaultLayout : rawMenu.layout);
        const mergedItems: Record<string, KnownItemMeta> = existing ? { ...existing.items } : {};

        for (const [itemId, meta] of Object.entries(rawMenu.items)) {
            const prev = mergedItems[itemId];
            mergedItems[itemId] = prev
                ? { ...prev, ...meta, defaultIconId: prev.defaultIconId ?? meta.defaultIconId }
                : { ...meta };
        }

        if (existing) {
            mergeMissingLayoutEntries(clonedLayout, existing.layout, mergedItems, Boolean(rawMenu.hideNewItems));
            const nextDef = existing.defaultLayout.length > 0 ? cloneLayout(existing.defaultLayout) : clonedDef;
            mergeMissingLayoutEntries(nextDef, clonedDef, mergedItems, false);

            store[navId] = {
                navId,
                customized: Boolean(rawMenu.customized),
                layout: clonedLayout,
                defaultLayout: nextDef,
                items: mergedItems,
                hideNewItems: Boolean(rawMenu.hideNewItems),
                quickReactions: Array.isArray(rawMenu.quickReactions) && rawMenu.quickReactions.length === 4
                    ? [...rawMenu.quickReactions] as [string, string, string, string]
                    : undefined,
                lastSeen: existing.lastSeen ?? rawMenu.lastSeen ?? Date.now(),
                seenLive: Boolean(existing.seenLive || rawMenu.seenLive),
            };
        } else {
            store[navId] = {
                navId,
                customized: Boolean(rawMenu.customized),
                layout: clonedLayout,
                defaultLayout: clonedDef,
                items: mergedItems,
                hideNewItems: Boolean(rawMenu.hideNewItems),
                quickReactions: Array.isArray(rawMenu.quickReactions) && rawMenu.quickReactions.length === 4
                    ? [...rawMenu.quickReactions] as [string, string, string, string]
                    : undefined,
                lastSeen: rawMenu.lastSeen ?? Date.now(),
                seenLive: rawMenu.seenLive,
            };
        }

        if (rawMenu.customized) menusApplied++;
    }

    migrateStore(store);
    if (iconRemaps.size > 0) remapIconReferencesInMenus(iconRemaps);

    quickEditCache = sanitizeQuickEditAppearance(incomingQuickEdit, iconRemaps);
    scheduleQuickEditSave();
    scheduleSave();
    notifyListeners();
    return { ok: true, menusApplied };
}

export function applyPreset(presetId: string): { ok: true; menusApplied: number; } | { ok: false; error: string; } {
    if (presetId === "builtin:discord-original") {
        resetAllMenus();
        resetQuickEditAppearance();
        return { ok: true, menusApplied: 0 };
    }
    if (presetId === "builtin:default-plus") {
        return applyPresetPayload(defaultPlusPresetRaw);
    }
    const preset = loadPresetsStore().find(p => p.id === presetId);
    if (!preset) {
        return { ok: false, error: "Preset not found." };
    }
    return applyPresetPayload({
        version: 1,
        exportedAt: preset.updatedAt,
        menus: preset.menus,
        quickEdit: preset.quickEdit,
    });
}

export function importBackupData(
    rawJson: string,
    mode: "merge" | "replace"
): { ok: true; menusImported: number; iconsImported: number; } | { ok: false; error: string; } {
    let parsed: any;
    try {
        parsed = JSON.parse(rawJson);
    } catch {
        return { ok: false, error: "Invalid JSON syntax." };
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return { ok: false, error: "Backup file must be a JSON object." };
    }

    let incomingMenus: Record<string, MenuData> | null = null;
    let incomingIcons: Record<string, ScrapedIcon> | null = null;
    let incomingQuickEdit: QuickEditAppearance | null = null;
    let incomingPresets: UserPreset[] | null = null;

    if (parsed.menus && typeof parsed.menus === "object" && !Array.isArray(parsed.menus)) {
        incomingMenus = parsed.menus;
    }
    if (parsed.icons && typeof parsed.icons === "object" && !Array.isArray(parsed.icons)) {
        incomingIcons = parsed.icons;
    }
    if (parsed.quickEdit && typeof parsed.quickEdit === "object" && !Array.isArray(parsed.quickEdit)) {
        incomingQuickEdit = parsed.quickEdit;
    }
    if (Array.isArray(parsed.presets)) {
        incomingPresets = parsed.presets;
    }

    if (!incomingMenus && !incomingIcons && !incomingQuickEdit && !incomingPresets) {
        const vals = Object.values(parsed);
        if (vals.length > 0 && vals.every(isValidMenuData)) {
            incomingMenus = parsed;
        } else if (vals.length > 0 && vals.every(isValidScrapedIcon)) {
            incomingIcons = parsed;
        } else {
            return { ok: false, error: "No valid menus or scraped icons found in JSON." };
        }
    }

    let iconsImported = 0;
    let iconRemaps = new Map<string, string>();

    if (incomingIcons) {
        const merged = mergeIncomingIcons(incomingIcons, mode);
        iconsImported = merged.iconsImported;
        iconRemaps = merged.iconRemaps;
    }

    if (incomingQuickEdit) {
        quickEditCache = sanitizeQuickEditAppearance(incomingQuickEdit, iconRemaps);
        scheduleQuickEditSave();
    }

    if (incomingPresets) {
        const valid = incomingPresets.filter(
            (p: any) =>
                p &&
                typeof p === "object" &&
                typeof p.id === "string" &&
                !p.id.startsWith("builtin:") &&
                typeof p.name === "string" &&
                p.menus &&
                typeof p.menus === "object"
        );
        if (mode === "replace") {
            presetsCache = valid;
        } else {
            const current = loadPresetsStore();
            const existingIds = new Set(current.map(p => p.id));
            for (const p of valid) {
                if (!existingIds.has(p.id)) {
                    current.push(p);
                    existingIds.add(p.id);
                }
            }
        }
        schedulePresetsSave();
    }

    let menusImported = 0;

    if (incomingMenus) {
        pushHistory();
        const currentStore = loadStore();
        const nextStore: Record<string, MenuData> = mode === "replace" ? {} : { ...currentStore };

        for (const [key, rawMenu] of Object.entries(incomingMenus)) {
            if (!isValidMenuData(rawMenu)) continue;
            const navId = rawMenu.navId || key;
            const clonedMenu: MenuData = {
                navId,
                customized: Boolean(rawMenu.customized),
                layout: cloneLayout(rawMenu.layout),
                defaultLayout: cloneLayout(Array.isArray(rawMenu.defaultLayout) ? rawMenu.defaultLayout : rawMenu.layout),
                items: { ...rawMenu.items },
                hideNewItems: Boolean(rawMenu.hideNewItems),
                quickReactions: Array.isArray(rawMenu.quickReactions) && rawMenu.quickReactions.length === 4
                    ? [...rawMenu.quickReactions] as [string, string, string, string]
                    : undefined,
                lastSeen: rawMenu.lastSeen ?? Date.now(),
                seenLive: rawMenu.seenLive,
            };

            const existing = nextStore[navId];
            if (mode === "merge" && existing) {
                const mergedItems: Record<string, KnownItemMeta> = { ...existing.items };
                for (const [itemId, meta] of Object.entries(clonedMenu.items)) {
                    const prev = mergedItems[itemId];
                    mergedItems[itemId] = prev
                        ? {
                            ...prev,
                            ...meta,
                            defaultIconId: meta.defaultIconId ?? prev.defaultIconId,
                        }
                        : meta;
                }

                if (clonedMenu.customized || !existing.customized) {
                    const mergedLayout = cloneLayout(clonedMenu.layout);
                    mergeMissingLayoutEntries(mergedLayout, existing.layout, mergedItems, Boolean(clonedMenu.hideNewItems));

                    const mergedDef = cloneLayout(clonedMenu.defaultLayout);
                    mergeMissingLayoutEntries(mergedDef, existing.defaultLayout, mergedItems, false);

                    nextStore[navId] = {
                        ...clonedMenu,
                        layout: mergedLayout,
                        defaultLayout: mergedDef,
                        items: mergedItems,
                        seenLive: Boolean(existing.seenLive || clonedMenu.seenLive),
                    };
                } else {
                    existing.items = mergedItems;
                    mergeMissingLayoutEntries(existing.layout, clonedMenu.layout, mergedItems, Boolean(existing.hideNewItems));
                    mergeMissingLayoutEntries(existing.defaultLayout, clonedMenu.defaultLayout, mergedItems, false);
                    existing.seenLive = Boolean(existing.seenLive || clonedMenu.seenLive);
                }
            } else {
                nextStore[navId] = clonedMenu;
            }
            menusImported++;
        }

        migrateStore(nextStore);
        cache = nextStore;
        if (iconRemaps.size > 0) remapIconReferencesInMenus(iconRemaps);
        scheduleSave();
    }

    notifyListeners();
    return { ok: true, menusImported, iconsImported };
}