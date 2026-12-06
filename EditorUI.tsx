import { ModalRoot, ModalSize, openModal } from "@utils/modal";
import { React } from "@webpack/common";

import {
    buildProtectedInnerHtml,
    DefaultQuickEditPenSvg,
    getDiscordIconLibrary,
    getDiscordLibraryIcon,
    getLiveIconComponent,
    hasRunStaticMenuDiscovery,
    parseEmojiInfo,
    runStaticMenuDiscovery,
    scrapeSettingsTabIcons,
    serializeSvgElement,
} from "./patcher";
import {
    addCustomAction,
    addCustomItemById,
    addSeparator,
    addSubmenu,
    applyPreset,
    BUILT_IN_PRESETS,
    canRedo,
    canUndo,
    categorizeMenu,
    clearDiscoveredCache,
    COLOR_OPTIONS,
    computeIconGeometryKey,
    CustomColorId,
    deleteScrapedIcon,
    deleteUserPreset,
    ensureScrapedIconSaved,
    EntryDropTarget,
    exportBackupData,
    getAllMenus,
    getAllScrapedIcons,
    getMenuDisplayName,
    getQuickEditAppearance,
    getShowQuickEditItem,
    getUserPresets,
    importBackupData,
    isVariableSubmenu,
    LayoutEntry,
    MENU_CATEGORY_ORDER,
    MenuData,
    moveEntryAcross,
    moveEntryOutOneLevel,
    prettifyItemId,
    redo,
    registerScrapedIcon,
    removeCustomAction,
    removeSeparator,
    removeSubmenu,
    renameItem,
    renameSubmenu,
    resetAllMenus,
    resetMenu,
    resetQuickEditAppearance,
    resetQuickReactions,
    restoreAllHidden,
    restoreHiddenAt,
    saveUserPreset,
    ScrapedIcon,
    setEntryColor,
    setEntryIcon,
    setItemHidden,
    setQuickEditAppearance,
    setQuickReactionSlot,
    subscribe,
    undo,
    updateUserPreset,
} from "./store";

interface StudioProps {
    initialNavId?: string;
    onClose?: () => void;
}

type DragPayload =
    | { kind: "entry"; submenuId: string | null; index: number; entryId: string; entryType: LayoutEntry["type"]; }
    | { kind: "hidden"; itemId: string; };

interface DropIndicator {
    key: string;
    mode: "before" | "after" | "inside";
}

interface EntryPickerTarget {
    entryId: string;
    entryType: "item" | "submenu" | "action";
    label: string;
    submenuId: string | null;
}

interface ConfirmDialogState {
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => void;
}

interface ActionInsertTarget {
    submenuId: string | null;
    insertAtIndex: number;
    belowLabel: string;
}

interface MergedIconItem {
    icon: ScrapedIcon;
    geoKey: string;
    searchTerms: string;
    displayName: string;
    isScraped: boolean;
    scrapedId?: string;
    allIds: Set<string>;
}

const DEFAULT_QR_PREVIEW = ["💜", "🔥", "❤️", "😂"];
const COLOR_HEX_MAP = new Map<CustomColorId, string>(COLOR_OPTIONS.map(c => [c.id, c.hex]));
const attemptedHarvestKeys = new Set<string>();
let cachedIconErrorBoundary: React.ComponentType<{ children: React.ReactNode; }> | null = null;

function GripSvg() {
    return (
        <svg viewBox="0 0 12 16" width={10} height={13} fill="currentColor" aria-hidden="true" className="vc-cme-ui-svg">
            <circle cx="3.5" cy="3.5" r="1.2" />
            <circle cx="8.5" cy="3.5" r="1.2" />
            <circle cx="3.5" cy="8" r="1.2" />
            <circle cx="8.5" cy="8" r="1.2" />
            <circle cx="3.5" cy="12.5" r="1.2" />
            <circle cx="8.5" cy="12.5" r="1.2" />
        </svg>
    );
}

function IconEditSvg() {
    return (
        <svg viewBox="0 0 24 24" width={13} height={13} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="vc-cme-ui-svg">
            <rect x="3" y="3" width="18" height="18" rx="3" />
            <circle cx="8.5" cy="8.5" r="1.5" fill="currentColor" stroke="none" />
            <path d="m21 15-4.5-4.5a1.5 1.5 0 0 0-2.1 0L6 19" />
        </svg>
    );
}

function RenameSvg() {
    return (
        <svg viewBox="0 0 24 24" width={13} height={13} fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="vc-cme-ui-svg">
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
        </svg>
    );
}

function SeparatorAddSvg() {
    return (
        <svg viewBox="0 0 24 24" width={13} height={13} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="vc-cme-ui-svg">
            <line x1="3" y1="12" x2="21" y2="12" />
            <line x1="12" y1="4" x2="12" y2="8" />
            <line x1="10" y1="6" x2="14" y2="6" />
        </svg>
    );
}

function SubmenuAddSvg() {
    return (
        <svg viewBox="0 0 24 24" width={13} height={13} fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="vc-cme-ui-svg">
            <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
            <line x1="12" y1="10.5" x2="12" y2="15.5" />
            <line x1="9.5" y1="13" x2="14.5" y2="13" />
        </svg>
    );
}

function ReactionAddSvg() {
    return (
        <svg viewBox="0 0 24 24" width={13} height={13} fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="vc-cme-ui-svg">
            <path d="M21 12a9 9 0 1 1-9-9" />
            <path d="M8.5 14.5s1.2 2 3.5 2 3.5-2 3.5-2" />
            <circle cx="9.2" cy="10" r="0.9" fill="currentColor" stroke="none" />
            <circle cx="14.8" cy="10" r="0.9" fill="currentColor" stroke="none" />
            <line x1="18" y1="3" x2="18" y2="9" />
            <line x1="15" y1="6" x2="21" y2="6" />
        </svg>
    );
}

function PresetsSvg() {
    return (
        <svg viewBox="0 0 24 24" width={13} height={13} fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="vc-cme-ui-svg">
            <polygon points="12 2 2 7 12 12 22 7 12 2" />
            <polyline points="2 12 12 17 22 12" />
            <polyline points="2 17 12 22 22 17" />
        </svg>
    );
}

function CloseSvg({ size = 13 }: { size?: number; }) {
    return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" aria-hidden="true" className="vc-cme-ui-svg">
            <line x1="6" y1="6" x2="18" y2="18" />
            <line x1="18" y1="6" x2="6" y2="18" />
        </svg>
    );
}

function MoveOutSvg() {
    return (
        <svg viewBox="0 0 24 24" width={13} height={13} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="vc-cme-ui-svg">
            <path d="M17 17 7 7" />
            <path d="M7 16V7h9" />
        </svg>
    );
}

function UndoSvg() {
    return (
        <svg viewBox="0 0 24 24" width={15} height={15} fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="vc-cme-ui-svg">
            <path d="M9 14 4 9l5-5" />
            <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
        </svg>
    );
}

function RedoSvg() {
    return (
        <svg viewBox="0 0 24 24" width={15} height={15} fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="vc-cme-ui-svg">
            <path d="m15 14 5-5-5-5" />
            <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
        </svg>
    );
}

function RefreshSvg() {
    return (
        <svg viewBox="0 0 24 24" width={13} height={13} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="vc-cme-ui-svg">
            <path d="M21 12a9 9 0 1 1-2.64-6.36" />
            <path d="M21 3v6h-6" />
        </svg>
    );
}

function TransferSvg() {
    return (
        <svg viewBox="0 0 24 24" width={13} height={13} fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="vc-cme-ui-svg">
            <path d="M7 10V4m0 0L4 7m3-3 3 3" />
            <path d="M17 14v6m0 0-3-3m3 3 3-3" />
            <path d="M4 14h8M12 10h8" />
        </svg>
    );
}

function getIconErrorBoundary(): React.ComponentType<{ children: React.ReactNode; }> {
    if (cachedIconErrorBoundary) return cachedIconErrorBoundary;
    class IconErrorBoundary extends React.Component<{ children: React.ReactNode; }, { failed: boolean; }> {
        constructor(props: { children: React.ReactNode; }) {
            super(props);
            this.state = { failed: false };
        }
        static getDerivedStateFromError() {
            return { failed: true };
        }
        componentDidCatch() { }
        render() {
            if (this.state.failed) return null;
            return this.props.children;
        }
    }
    cachedIconErrorBoundary = IconErrorBoundary;
    return IconErrorBoundary;
}

function countEntriesRecursive(entries: LayoutEntry[]): number {
    let n = 0;
    for (const e of entries) {
        if (e.type === "item" || e.type === "action") n++;
        if (Array.isArray(e.children)) n += countEntriesRecursive(e.children);
    }
    return n;
}

function countMenuItems(menu?: MenuData): number {
    if (!menu) return 0;
    return countEntriesRecursive(menu.layout);
}

function countVisibleChildItems(entries?: LayoutEntry[]): number {
    if (!Array.isArray(entries)) return 0;
    let n = 0;
    for (const c of entries) {
        if ((c.type === "item" || c.type === "action" || c.type === "submenu") && !c.hidden) n++;
    }
    return n;
}

function renderActionEmojiBadge(raw: string, imgClass = "vc-cme-action-emoji-img", textClass = "vc-cme-action-emoji-text") {
    const info = parseEmojiInfo(raw);
    if (info.cdnUrl) return <img src={info.cdnUrl} alt="" className={imgClass} />;
    return <span className={textClass}>{info.unicode}</span>;
}

function ScrapedIconSvg({ icon, size = 16 }: { icon: ScrapedIcon; size?: number; }) {
    const safeHtml = React.useMemo(() => buildProtectedInnerHtml(icon), [icon]);
    return (
        <svg
            viewBox={icon.viewBox}
            width={size}
            height={size}
            fill={icon.fill ?? "currentColor"}
            stroke={icon.stroke}
            strokeWidth={icon.strokeWidth}
            strokeLinecap={icon.strokeLinecap as any}
            strokeLinejoin={icon.strokeLinejoin as any}
            aria-hidden="true"
            className="vc-cme-svg-icon vc-cme-menu-svg"
            style={{ fill: icon.fill === "none" ? "none" : undefined }}
            dangerouslySetInnerHTML={{ __html: safeHtml }}
        />
    );
}

function HiddenIconHarvester({ navId, menu }: { navId: string; menu?: MenuData; }) {
    const hostRef = React.useRef<HTMLDivElement | null>(null);

    const pending = React.useMemo(() => {
        if (!menu) return [];
        const list: Array<{ key: string; itemId: string; label: string; Comp: any; }> = [];
        for (const meta of Object.values(menu.items)) {
            if (meta.defaultIconId || meta.isVariable) continue;
            const key = `${navId}::${meta.id}`;
            if (attemptedHarvestKeys.has(key)) continue;
            const Comp = getLiveIconComponent(navId, meta.id);
            if (Comp) list.push({ key, itemId: meta.id, label: meta.label, Comp });
        }
        return list;
    }, [navId, menu]);

    React.useEffect(() => {
        if (pending.length === 0 || !hostRef.current) return;
        const container = hostRef.current;
        const timer = setTimeout(() => {
            for (const item of pending) {
                attemptedHarvestKeys.add(item.key);
                const holder = container.querySelector(`[data-harvest-id="${CSS.escape(item.itemId)}"]`);
                const svg = holder?.querySelector("svg") as SVGElement | null;
                if (!svg) continue;
                const serialized = serializeSvgElement(svg);
                if (serialized) registerScrapedIcon(navId, item.itemId, item.label, serialized);
            }
        }, 30);
        return () => clearTimeout(timer);
    }, [navId, pending]);

    if (pending.length === 0) return null;
    const Boundary = getIconErrorBoundary();

    return (
        <div ref={hostRef} className="vc-cme-harvest-host" aria-hidden="true">
            {pending.map(({ itemId, Comp }) => (
                <Boundary key={itemId}>
                    <span data-harvest-id={itemId}>
                        {React.isValidElement(Comp)
                            ? Comp
                            : <Comp size="sm" color="currentColor" width={20} height={20} />}
                    </span>
                </Boundary>
            ))}
        </div>
    );
}

function findEntryInLayout(layout: LayoutEntry[], id: string): LayoutEntry | null {
    for (const e of layout) {
        if (e.id === id) return e;
        if (Array.isArray(e.children)) {
            const found = findEntryInLayout(e.children, id);
            if (found) return found;
        }
    }
    return null;
}

function isEntryDescendant(entry: LayoutEntry | null, targetId: string | null): boolean {
    if (!entry || !targetId) return false;
    if (entry.id === targetId) return true;
    if (!Array.isArray(entry.children)) return false;
    for (const c of entry.children) {
        if (isEntryDescendant(c, targetId)) return true;
    }
    return false;
}

export function ContextMenuEditorUI({ initialNavId, onClose }: StudioProps) {
    const [, forceUpdate] = React.useReducer(x => x + 1, 0);
    React.useEffect(() => subscribe(forceUpdate), []);

    const [scanNotice, setScanNotice] = React.useState<string | null>(null);

    React.useEffect(() => {
        if (!hasRunStaticMenuDiscovery()) {
            const res = runStaticMenuDiscovery(false);
            if (res.menusFound > 0) forceUpdate();
        }
        scrapeSettingsTabIcons();
        const t = setTimeout(() => scrapeSettingsTabIcons(), 250);
        return () => clearTimeout(t);
    }, []);

    const [confirmDialog, setConfirmDialog] = React.useState<ConfirmDialogState | null>(null);
    const [showBackupModal, setShowBackupModal] = React.useState(false);
    const [backupTab, setBackupTab] = React.useState<"export" | "import">("export");
    const [exportIncludeMenus, setExportIncludeMenus] = React.useState(true);
    const [exportIncludeIcons, setExportIncludeIcons] = React.useState(true);
    const [exportStatus, setExportStatus] = React.useState<string | null>(null);
    const [importJsonText, setImportJsonText] = React.useState("");
    const [importMode, setImportMode] = React.useState<"merge" | "replace">("merge");
    const [importStatus, setImportStatus] = React.useState<{ ok: boolean; text: string; } | null>(null);
    const importFileRef = React.useRef<HTMLInputElement | null>(null);

    const [showQuickEditModal, setShowQuickEditModal] = React.useState(false);
    const [qeIconSearch, setQeIconSearch] = React.useState("");
    const [qeIconTab, setQeIconTab] = React.useState<"all" | "scraped">("all");
    const [qeIconLimit, setQeIconLimit] = React.useState(120);

    const [showPresetsModal, setShowPresetsModal] = React.useState(false);
    const [newPresetName, setNewPresetName] = React.useState("");
    const [presetStatus, setPresetStatus] = React.useState<{ ok: boolean; text: string; } | null>(null);

    React.useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                if (confirmDialog) {
                    e.preventDefault();
                    e.stopPropagation();
                    setConfirmDialog(null);
                    return;
                }
                if (showPresetsModal) {
                    e.preventDefault();
                    e.stopPropagation();
                    setShowPresetsModal(false);
                    return;
                }
                if (showQuickEditModal) {
                    e.preventDefault();
                    e.stopPropagation();
                    setShowQuickEditModal(false);
                    return;
                }
                if (showBackupModal) {
                    e.preventDefault();
                    e.stopPropagation();
                    setShowBackupModal(false);
                    return;
                }
            }
            const tag = (e.target as HTMLElement | null)?.tagName;
            if (tag === "INPUT" || tag === "TEXTAREA" || (e.target as HTMLElement | null)?.isContentEditable) return;
            if (!(e.ctrlKey || e.metaKey)) return;
            const key = e.key.toLowerCase();
            if (key === "z" && !e.shiftKey) {
                if (canUndo()) {
                    e.preventDefault();
                    undo();
                }
            } else if (key === "y" || (key === "z" && e.shiftKey)) {
                if (canRedo()) {
                    e.preventDefault();
                    redo();
                }
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [confirmDialog, showBackupModal, showQuickEditModal, showPresetsModal]);

    const allMenus = getAllMenus();
    const scrapedIcons = getAllScrapedIcons();
    const userPresets = getUserPresets();
    const quickEditAppearance = getQuickEditAppearance();
    const showQuickEditSetting = getShowQuickEditItem();

    const [iconSourceTab, setIconSourceTab] = React.useState<"all" | "scraped">("all");
    const [visibleIconLimit, setVisibleIconLimit] = React.useState(120);
    const [iconPickerTarget, setIconPickerTarget] = React.useState<EntryPickerTarget | null>(null);

    const needsIconLibrary = Boolean(iconPickerTarget || showQuickEditModal);
    const discordIcons = React.useMemo(
        () => (needsIconLibrary ? getDiscordIconLibrary() : []),
        [needsIconLibrary]
    );

    const { mergedIcons, scrapedUniqueCount } = React.useMemo(() => {
        if (!needsIconLibrary) return { mergedIcons: [] as MergedIconItem[], scrapedUniqueCount: 0 };
        const byGeo = new Map<string, MergedIconItem>();
        let scrapedCount = 0;

        for (const ic of discordIcons) {
            const geoKey = computeIconGeometryKey(ic);
            if (byGeo.has(geoKey)) continue;
            byGeo.set(geoKey, {
                icon: ic,
                geoKey,
                searchTerms: ic.name.toLowerCase(),
                displayName: ic.name,
                isScraped: false,
                allIds: new Set([ic.id]),
            });
        }

        for (const ic of Object.values(scrapedIcons)) {
            const geoKey = computeIconGeometryKey(ic);
            const existing = byGeo.get(geoKey);
            if (existing) {
                existing.isScraped = true;
                existing.scrapedId = ic.id;
                existing.allIds.add(ic.id);
                const lowerName = ic.name.toLowerCase();
                if (!existing.searchTerms.includes(lowerName)) {
                    existing.searchTerms = `${existing.searchTerms} ${lowerName}`;
                }
                if (existing.displayName.startsWith("Discord Icon ") && !ic.name.startsWith("Discord Icon ")) {
                    existing.displayName = ic.name;
                }
            } else {
                byGeo.set(geoKey, {
                    icon: ic,
                    geoKey,
                    searchTerms: ic.name.toLowerCase(),
                    displayName: ic.name,
                    isScraped: true,
                    scrapedId: ic.id,
                    allIds: new Set([ic.id]),
                });
            }
        }

        const list = Array.from(byGeo.values()).sort((a, b) => {
            const aGeneric = a.displayName.startsWith("Discord Icon ");
            const bGeneric = b.displayName.startsWith("Discord Icon ");
            if (aGeneric !== bGeneric) return aGeneric ? 1 : -1;
            return a.displayName.localeCompare(b.displayName);
        });

        for (const item of list) {
            if (item.isScraped) scrapedCount++;
        }

        return { mergedIcons: list, scrapedUniqueCount: scrapedCount };
    }, [needsIconLibrary, discordIcons, scrapedIcons]);

    const menuChoices = React.useMemo(() => {
        const list: Array<{ navId: string; name: string; category: string; data?: MenuData; }> = [];
        for (const [navId, data] of Object.entries(allMenus)) {
            if (!data) continue;
            const itemCount = countMenuItems(data);
            if (itemCount === 0 && !data.customized && !data.seenLive && navId !== initialNavId) continue;
            list.push({
                navId,
                name: getMenuDisplayName(navId),
                category: categorizeMenu(navId),
                data,
            });
        }
        if (initialNavId && !allMenus[initialNavId]) {
            list.push({
                navId: initialNavId,
                name: getMenuDisplayName(initialNavId),
                category: categorizeMenu(initialNavId),
                data: undefined,
            });
        }
        list.sort((a, b) => a.name.localeCompare(b.name));
        return list;
    }, [allMenus, initialNavId]);

    const [selectedNavId, setSelectedNavId] = React.useState<string>(() => {
        if (initialNavId) return initialNavId;
        if (allMenus["message"]) return "message";
        if (allMenus["user-context"]) return "user-context";
        const firstPopulated = menuChoices.find(m => countMenuItems(m.data) > 0);
        return firstPopulated?.navId ?? "message";
    });

    React.useEffect(() => {
        if (!allMenus[selectedNavId] && menuChoices.length > 0 && selectedNavId !== initialNavId) {
            const preferred = menuChoices.find(m => m.navId === "message") ?? menuChoices[0];
            if (preferred) setSelectedNavId(preferred.navId);
        }
    }, [allMenus, menuChoices, selectedNavId, initialNavId]);

    const [menuSearch, setMenuSearch] = React.useState("");
    const [hiddenSearch, setHiddenSearch] = React.useState("");
    const [iconSearch, setIconSearch] = React.useState("");
    const [openSubmenuPath, setOpenSubmenuPath] = React.useState<string[]>([]);
    const [confirmUnwrapId, setConfirmUnwrapId] = React.useState<string | null>(null);
    const [quickReactOpen, setQuickReactOpen] = React.useState(false);
    const [colorPickerTarget, setColorPickerTarget] = React.useState<EntryPickerTarget | null>(null);
    const [autoFocusRenameId, setAutoFocusRenameId] = React.useState<string | null>(null);
    const [renamingItemId, setRenamingItemId] = React.useState<string | null>(null);
    const [renamingDraft, setRenamingDraft] = React.useState("");
    const [showAddAction, setShowAddAction] = React.useState(false);
    const [actionInsertTarget, setActionInsertTarget] = React.useState<ActionInsertTarget | null>(null);
    const [actionEmojiInput, setActionEmojiInput] = React.useState("");
    const [actionLabelInput, setActionLabelInput] = React.useState("");
    const [showAddCustom, setShowAddCustom] = React.useState(false);
    const [customIdInput, setCustomIdInput] = React.useState("");
    const [customLabelInput, setCustomLabelInput] = React.useState("");
    const [dragPayload, setDragPayload] = React.useState<DragPayload | null>(null);
    const [dropIndicator, setDropIndicator] = React.useState<DropIndicator | null>(null);

    const menusRowRef = React.useRef<HTMLDivElement | null>(null);
    const rowRefs = React.useRef<Map<string, HTMLDivElement>>(new Map());
    const [submenuPopoutTops, setSubmenuPopoutTops] = React.useState<Record<string, number>>({});
    const [iconPopoutTop, setIconPopoutTop] = React.useState(0);
    const [colorPopoutTop, setColorPopoutTop] = React.useState(0);
    const [qrPopoutTop, setQrPopoutTop] = React.useState(0);

    const currentMenu = allMenus[selectedNavId];
    const layout = currentMenu?.layout ?? [];
    const itemsMeta = currentMenu?.items ?? {};
    const quickReactions = currentMenu?.quickReactions ?? ["", "", "", ""];

    const resolvedOpenSubmenus = React.useMemo(() => {
        const list: LayoutEntry[] = [];
        for (const id of openSubmenuPath) {
            const entry = findEntryInLayout(layout, id);
            if (!entry) break;
            if (entry.type === "item") {
                const meta = itemsMeta[entry.id];
                if (meta?.isVariableSubmenu || isVariableSubmenu(entry.id, meta?.label)) break;
            }
            list.push(entry);
        }
        return list;
    }, [layout, itemsMeta, openSubmenuPath]);

    const deepestOpenSubmenu = resolvedOpenSubmenus.length > 0
        ? resolvedOpenSubmenus[resolvedOpenSubmenus.length - 1]
        : null;

    const iconPickerEntry = iconPickerTarget ? findEntryInLayout(layout, iconPickerTarget.entryId) : null;
    const colorPickerEntry = colorPickerTarget ? findEntryInLayout(layout, colorPickerTarget.entryId) : null;

    React.useLayoutEffect(() => {
        const container = menusRowRef.current;
        if (!container) return;
        const containerTop = container.getBoundingClientRect().top;

        const nextTops: Record<string, number> = {};
        for (const sub of resolvedOpenSubmenus) {
            const row = rowRefs.current.get(sub.id);
            nextTops[sub.id] = row ? Math.max(0, Math.round(row.getBoundingClientRect().top - containerTop - 36)) : 0;
        }
        setSubmenuPopoutTops(nextTops);

        if (quickReactOpen) {
            const row = rowRefs.current.get("quickreact-bar");
            setQrPopoutTop(row ? Math.max(0, Math.round(row.getBoundingClientRect().top - containerTop)) : 0);
        } else {
            setQrPopoutTop(0);
        }

        if (iconPickerTarget) {
            const row = rowRefs.current.get(iconPickerTarget.entryId) ?? (iconPickerTarget.submenuId ? rowRefs.current.get(iconPickerTarget.submenuId) : undefined);
            setIconPopoutTop(row ? Math.max(0, Math.round(row.getBoundingClientRect().top - containerTop)) : 0);
        } else {
            setIconPopoutTop(0);
        }

        if (colorPickerTarget) {
            const row = rowRefs.current.get(colorPickerTarget.entryId) ?? (colorPickerTarget.submenuId ? rowRefs.current.get(colorPickerTarget.submenuId) : undefined);
            setColorPopoutTop(row ? Math.max(0, Math.round(row.getBoundingClientRect().top - containerTop)) : 0);
        } else {
            setColorPopoutTop(0);
        }
    }, [resolvedOpenSubmenus, quickReactOpen, iconPickerTarget, colorPickerTarget, layout]);

    const sidebarGroups = React.useMemo(() => {
        const q = menuSearch.trim().toLowerCase();
        const groups = new Map<string, typeof menuChoices>();
        for (const cat of MENU_CATEGORY_ORDER) groups.set(cat, []);
        for (const m of menuChoices) {
            if (q && !m.name.toLowerCase().includes(q) && !m.navId.toLowerCase().includes(q)) continue;
            const arr = groups.get(m.category) ?? [];
            arr.push(m);
            groups.set(m.category, arr);
        }
        return Array.from(groups.entries()).filter(([, arr]) => arr.length > 0);
    }, [menuChoices, menuSearch]);

    const filteredIcons = React.useMemo(() => {
        const q = iconSearch.trim().toLowerCase();
        return mergedIcons.filter(item => {
            if (iconSourceTab === "scraped" && !item.isScraped) return false;
            if (q && !item.searchTerms.includes(q)) return false;
            return true;
        });
    }, [mergedIcons, iconSourceTab, iconSearch]);

    const filteredQeIcons = React.useMemo(() => {
        const q = qeIconSearch.trim().toLowerCase();
        return mergedIcons.filter(item => {
            if (qeIconTab === "scraped" && !item.isScraped) return false;
            if (q && !item.searchTerms.includes(q)) return false;
            return true;
        });
    }, [mergedIcons, qeIconTab, qeIconSearch]);

    let totalItems = 0;
    let shownItems = 0;
    const allHidden: Array<{ entry: LayoutEntry; parentLabel?: string; }> = [];

    const collectStats = (entries: LayoutEntry[], parentLabel?: string) => {
        for (const entry of entries) {
            if (entry.type === "item") {
                totalItems++;
                if (entry.hidden) allHidden.push({ entry, parentLabel });
                else shownItems++;
                const meta = itemsMeta[entry.id];
                const isVarSub = Boolean(meta?.isVariableSubmenu) || isVariableSubmenu(entry.id, meta?.label);
                if (!isVarSub && Array.isArray(entry.children) && entry.children.length > 0) {
                    const label = entry.customLabel || meta?.label || prettifyItemId(entry.id);
                    collectStats(entry.children, label);
                }
            } else if (entry.type === "action") {
                totalItems++;
                if (!entry.hidden) shownItems++;
            } else if (entry.type === "submenu" && Array.isArray(entry.children)) {
                collectStats(entry.children, entry.label || "Submenu");
            }
        }
    };
    collectStats(layout);

    const hiddenQuery = hiddenSearch.trim().toLowerCase();
    const visibleHiddenPool = allHidden.filter(({ entry }) => {
        if (!hiddenQuery) return true;
        const label = (entry.customLabel || itemsMeta[entry.id]?.label || prettifyItemId(entry.id)).toLowerCase();
        return label.includes(hiddenQuery) || entry.id.toLowerCase().includes(hiddenQuery);
    });

    const editedMenusCount = Object.values(allMenus).filter(m => m.customized).length;

    const lookupIconById = (iconId?: string): ScrapedIcon | undefined => {
        if (!iconId) return undefined;
        return scrapedIcons[iconId] ?? getDiscordLibraryIcon(iconId);
    };

    const getEffectiveColor = (entry: LayoutEntry): CustomColorId => {
        if (entry.customColor) return entry.customColor;
        if (entry.type === "item" && itemsMeta[entry.id]?.isDanger) return "danger";
        return "default";
    };

    const getColorPreviewClass = (color: CustomColorId): string => {
        if (color === "default") return "";
        if (color === "danger") return "vc-cme-preview-danger";
        return `vc-cme-preview-color-${color}`;
    };

    const resolveEntryIcon = (entry: LayoutEntry): {
        icon?: ScrapedIcon;
        activeIconId?: string;
        isRemoved: boolean;
        hasDefault: boolean;
    } => {
        if (entry.type === "item") {
            const defaultId = itemsMeta[entry.id]?.defaultIconId;
            if (entry.customIcon === "") return { isRemoved: true, hasDefault: Boolean(defaultId) };
            if (typeof entry.customIcon === "string" && entry.customIcon.length > 0) {
                return { icon: lookupIconById(entry.customIcon), activeIconId: entry.customIcon, isRemoved: false, hasDefault: Boolean(defaultId) };
            }
            return { icon: lookupIconById(defaultId), activeIconId: defaultId, isRemoved: false, hasDefault: Boolean(defaultId) };
        }
        if (entry.type === "submenu") {
            if (typeof entry.customIcon === "string" && entry.customIcon.length > 0) {
                return { icon: lookupIconById(entry.customIcon), activeIconId: entry.customIcon, isRemoved: false, hasDefault: false };
            }
            return { isRemoved: false, hasDefault: false };
        }
        if (entry.type === "action") {
            if (entry.customIcon === "") return { isRemoved: true, hasDefault: Boolean(entry.emoji) };
            if (typeof entry.customIcon === "string" && entry.customIcon.length > 0) {
                return { icon: lookupIconById(entry.customIcon), activeIconId: entry.customIcon, isRemoved: false, hasDefault: Boolean(entry.emoji) };
            }
            return { isRemoved: false, hasDefault: Boolean(entry.emoji) };
        }
        return { isRemoved: false, hasDefault: false };
    };

    const closeAllPopouts = () => {
        setOpenSubmenuPath([]);
        setConfirmUnwrapId(null);
        setQuickReactOpen(false);
        setIconPickerTarget(null);
        setColorPickerTarget(null);
        setRenamingItemId(null);
    };

    const toggleSubmenuAtDepth = (entryId: string, depth: number) => {
        setQuickReactOpen(false);
        setIconPickerTarget(null);
        setColorPickerTarget(null);
        setConfirmUnwrapId(null);
        setOpenSubmenuPath(prev => {
            if (prev[depth] === entryId) return prev.slice(0, depth);
            return [...prev.slice(0, depth), entryId];
        });
    };

    const openIconPickerFor = (entry: LayoutEntry, label: string, submenuId: string | null, depth: number) => {
        setQuickReactOpen(false);
        setColorPickerTarget(null);
        setConfirmUnwrapId(null);
        setOpenSubmenuPath(prev => prev.slice(0, depth));
        setIconSearch("");
        setVisibleIconLimit(120);
        setIconPickerTarget(prev =>
            prev?.entryId === entry.id
                ? null
                : { entryId: entry.id, entryType: entry.type as "item" | "submenu" | "action", label, submenuId }
        );
    };

    const openColorPickerFor = (entry: LayoutEntry, label: string, submenuId: string | null, depth: number) => {
        setQuickReactOpen(false);
        setIconPickerTarget(null);
        setConfirmUnwrapId(null);
        setOpenSubmenuPath(prev => prev.slice(0, depth));
        setColorPickerTarget(prev =>
            prev?.entryId === entry.id
                ? null
                : { entryId: entry.id, entryType: entry.type as "item" | "submenu" | "action", label, submenuId }
        );
    };

    const toggleQuickReactPanel = () => {
        setOpenSubmenuPath([]);
        setConfirmUnwrapId(null);
        setIconPickerTarget(null);
        setColorPickerTarget(null);
        setQuickReactOpen(v => !v);
    };

    const handleRescanMenus = () => {
        const res = runStaticMenuDiscovery(true);
        scrapeSettingsTabIcons();
        setScanNotice(`Found ${res.menusFound} menus (${res.itemsFound} options)`);
        setTimeout(() => setScanNotice(null), 3200);
        forceUpdate();
    };

    const startDrag = (e: React.DragEvent, payload: DragPayload) => {
        e.stopPropagation();
        if (renamingItemId) return;
        setDragPayload(payload);
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", JSON.stringify(payload));
    };

    const clearDrag = () => {
        setDragPayload(null);
        setDropIndicator(null);
    };

    const canDropIntoTarget = (targetContainerId: string | null): boolean => {
        if (!dragPayload) return false;
        if (!targetContainerId) return true;
        const targetEntry = findEntryInLayout(layout, targetContainerId);
        if (targetEntry?.type === "item") {
            const meta = itemsMeta[targetEntry.id];
            if (meta?.isVariableSubmenu || isVariableSubmenu(targetEntry.id, meta?.label)) return false;
        }
        if (dragPayload.kind === "entry") {
            const draggedEntry = findEntryInLayout(layout, dragPayload.entryId);
            if (isEntryDescendant(draggedEntry, targetContainerId)) return false;
        } else {
            const draggedEntry = findEntryInLayout(layout, dragPayload.itemId);
            if (isEntryDescendant(draggedEntry, targetContainerId)) return false;
        }
        return true;
    };

    const executeDrop = (target: EntryDropTarget) => {
        if (!dragPayload) return;
        if (!canDropIntoTarget(target.submenuId)) return;
        if (dragPayload.kind === "hidden") {
            restoreHiddenAt(selectedNavId, dragPayload.itemId, target);
        } else {
            moveEntryAcross(selectedNavId, { submenuId: dragPayload.submenuId, index: dragPayload.index }, target);
        }
    };

    const handleRowDragOver = (
        e: React.DragEvent,
        key: string,
        targetSubmenuId: string | null,
        insideSubmenuId?: string
    ) => {
        e.stopPropagation();
        if (!dragPayload) return;
        if (!canDropIntoTarget(targetSubmenuId)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        const rect = e.currentTarget.getBoundingClientRect();
        const relY = (e.clientY - rect.top) / Math.max(1, rect.height);
        const canDropInside = Boolean(insideSubmenuId) && canDropIntoTarget(insideSubmenuId!);
        const mode: DropIndicator["mode"] = canDropInside && relY > 0.25 && relY < 0.75 ? "inside" : relY < 0.5 ? "before" : "after";
        if (!dropIndicator || dropIndicator.key !== key || dropIndicator.mode !== mode) {
            setDropIndicator({ key, mode });
        }
    };

    const handleRowDrop = (
        e: React.DragEvent,
        targetSubmenuId: string | null,
        realIndex: number,
        insideSubmenuId?: string
    ) => {
        e.preventDefault();
        e.stopPropagation();
        if (!dragPayload) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const relY = (e.clientY - rect.top) / Math.max(1, rect.height);
        const canDropInside = Boolean(insideSubmenuId) && canDropIntoTarget(insideSubmenuId!);
        if (canDropInside && relY > 0.25 && relY < 0.75) {
            executeDrop({ submenuId: insideSubmenuId!, insertSlot: "append" });
        } else {
            executeDrop({ submenuId: targetSubmenuId, insertSlot: relY < 0.5 ? realIndex : realIndex + 1 });
        }
        clearDrag();
    };

    const handleTailDragOver = (e: React.DragEvent, key: string, targetSubmenuId: string | null) => {
        e.stopPropagation();
        if (!dragPayload) return;
        if (!canDropIntoTarget(targetSubmenuId)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        if (!dropIndicator || dropIndicator.key !== key) setDropIndicator({ key, mode: "inside" });
    };

    const handleTailDrop = (e: React.DragEvent, targetSubmenuId: string | null) => {
        e.preventDefault();
        e.stopPropagation();
        executeDrop({ submenuId: targetSubmenuId, insertSlot: "append" });
        clearDrag();
    };

    const handleCreateSubmenuAt = (parentId: string | null, insertAtIndex: number | undefined, depth: number) => {
        const id = addSubmenu(selectedNavId, "New Submenu", insertAtIndex, parentId);
        if (!id) return;
        setQuickReactOpen(false);
        setIconPickerTarget(null);
        setColorPickerTarget(null);
        setConfirmUnwrapId(null);
        setOpenSubmenuPath(prev => [...prev.slice(0, depth), id]);
        setAutoFocusRenameId(id);
    };

    const handleCreateSubmenu = () => {
        const parentId = deepestOpenSubmenu ? deepestOpenSubmenu.id : null;
        handleCreateSubmenuAt(parentId, undefined, resolvedOpenSubmenus.length);
    };

    const openAddReactionBelow = (submenuId: string | null, insertAtIndex: number, belowLabel: string) => {
        setActionInsertTarget({ submenuId, insertAtIndex, belowLabel });
        setShowAddAction(true);
    };

    const handleConfirmUnwrapSubmenu = (subId: string) => {
        setOpenSubmenuPath(prev => {
            const idx = prev.indexOf(subId);
            return idx === -1 ? prev : prev.slice(0, idx);
        });
        if (iconPickerTarget?.entryId === subId || iconPickerTarget?.submenuId === subId) setIconPickerTarget(null);
        if (colorPickerTarget?.entryId === subId || colorPickerTarget?.submenuId === subId) setColorPickerTarget(null);
        setConfirmUnwrapId(null);
        removeSubmenu(selectedNavId, subId);
    };

    const handleAddActionSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!actionEmojiInput.trim()) return;
        if (actionInsertTarget) {
            addCustomAction(
                selectedNavId,
                actionEmojiInput,
                actionLabelInput,
                actionInsertTarget.submenuId,
                actionInsertTarget.insertAtIndex
            );
        } else {
            addCustomAction(
                selectedNavId,
                actionEmojiInput,
                actionLabelInput,
                deepestOpenSubmenu ? deepestOpenSubmenu.id : null
            );
        }
        setActionEmojiInput("");
        setActionLabelInput("");
        setActionInsertTarget(null);
        setShowAddAction(false);
    };

    const handleAddCustomSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!customIdInput.trim()) return;
        addCustomItemById(selectedNavId, customIdInput, customLabelInput);
        setCustomIdInput("");
        setCustomLabelInput("");
        setShowAddCustom(false);
    };

    const beginItemRename = (id: string, currentDisplay: string) => {
        setRenamingItemId(id);
        setRenamingDraft(currentDisplay);
    };

    const commitItemRename = (id: string) => {
        renameItem(selectedNavId, id, renamingDraft);
        setRenamingItemId(null);
    };

    const handleIconGridScroll = (e: React.UIEvent<HTMLDivElement>) => {
        const el = e.currentTarget;
        if (el.scrollTop + el.clientHeight >= el.scrollHeight - 120) {
            setVisibleIconLimit(prev => (prev < filteredIcons.length ? prev + 120 : prev));
        }
    };

    const handleQeIconGridScroll = (e: React.UIEvent<HTMLDivElement>) => {
        const el = e.currentTarget;
        if (el.scrollTop + el.clientHeight >= el.scrollHeight - 120) {
            setQeIconLimit(prev => (prev < filteredQeIcons.length ? prev + 120 : prev));
        }
    };

    const attachRowRef = (entryId: string) => (el: HTMLDivElement | null) => {
        if (el) rowRefs.current.set(entryId, el);
        else rowRefs.current.delete(entryId);
    };

    const requestResetThisMenu = () => {
        const name = getMenuDisplayName(selectedNavId);
        setConfirmDialog({
            title: `Reset "${name}"?`,
            message: "This will restore this menu's default layout, unhiding hidden options, removing custom submenus/separators/reactions, and resetting custom labels, icons, and colors for this menu.",
            confirmLabel: "Reset Menu",
            onConfirm: () => {
                closeAllPopouts();
                resetMenu(selectedNavId);
                setConfirmDialog(null);
            },
        });
    };

    const requestResetAllMenus = () => {
        setConfirmDialog({
            title: `Reset All ${editedMenusCount} Customized Menus?`,
            message: "All customizations across every edited context menu will be reset to their defaults. Your discovered menus and scraped icons will be kept.",
            confirmLabel: "Reset All Menus",
            onConfirm: () => {
                closeAllPopouts();
                resetAllMenus();
                setConfirmDialog(null);
            },
        });
    };

    const requestWipeCache = () => {
        setConfirmDialog({
            title: "Wipe Discovered Cache & Scraped Data?",
            message: "This permanently clears all discovered menus, all menu customizations, all scraped icons, and undo history. Export a backup first if you want to keep your setup.",
            confirmLabel: "Wipe Everything",
            onConfirm: () => {
                closeAllPopouts();
                clearDiscoveredCache();
                setConfirmDialog(null);
            },
        });
    };

    const requestDeleteScrapedIcon = (scrapedId: string, displayName: string) => {
        setConfirmDialog({
            title: `Delete Scraped Icon "${displayName}"?`,
            message: "This removes the saved scraped icon from your scraped icons cache.",
            confirmLabel: "Delete Icon",
            onConfirm: () => {
                deleteScrapedIcon(scrapedId);
                setConfirmDialog(null);
            },
        });
    };

    const requestApplyPreset = (presetId: string, presetName: string) => {
        setConfirmDialog({
            title: `Apply Preset "${presetName}"?`,
            message: presetId === "builtin:discord-original"
                ? "This will reset all context menus and Quick Edit button styling back to Discord's original layout. Your discovered menus, scraped icons, and saved presets will be kept."
                : `This will replace your current context menu customizations with "${presetName}". Your discovered menus, scraped icons, and saved presets will be kept.`,
            confirmLabel: "Apply Preset",
            onConfirm: () => {
                setConfirmDialog(null);
                closeAllPopouts();
                const res = applyPreset(presetId);
                if (res.ok) {
                    setPresetStatus({ ok: true, text: `Applied preset "${presetName}".` });
                    forceUpdate();
                } else {
                    setPresetStatus({ ok: false, text: res.error });
                }
            },
        });
    };

    const requestOverwritePreset = (presetId: string, presetName: string) => {
        setConfirmDialog({
            title: `Overwrite Preset "${presetName}"?`,
            message: "This will replace the saved layout in this preset with your current context menu customizations and Quick Edit button style.",
            confirmLabel: "Overwrite Preset",
            onConfirm: () => {
                setConfirmDialog(null);
                if (updateUserPreset(presetId)) {
                    setPresetStatus({ ok: true, text: `Updated preset "${presetName}".` });
                }
            },
        });
    };

    const requestDeletePreset = (presetId: string, presetName: string) => {
        setConfirmDialog({
            title: `Delete Preset "${presetName}"?`,
            message: "This permanently removes this saved preset. Your active context menu layout will not be changed.",
            confirmLabel: "Delete Preset",
            onConfirm: () => {
                setConfirmDialog(null);
                if (deleteUserPreset(presetId)) {
                    setPresetStatus({ ok: true, text: `Deleted preset "${presetName}".` });
                }
            },
        });
    };

    const handleSaveNewPreset = (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = newPresetName.trim();
        if (!trimmed) return;
        const created = saveUserPreset(trimmed);
        if (created) {
            setNewPresetName("");
            setPresetStatus({ ok: true, text: `Saved preset "${created.name}".` });
        }
    };

    const handleDownloadExport = () => {
        if (!exportIncludeMenus && !exportIncludeIcons) return;
        const json = exportBackupData({ includeMenus: exportIncludeMenus, includeIcons: exportIncludeIcons });
        const blob = new Blob([json], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const dateStr = new Date().toISOString().slice(0, 10);
        const a = document.createElement("a");
        a.href = url;
        a.download = `context-menu-editor-backup-${dateStr}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setExportStatus("Downloaded backup file.");
        setTimeout(() => setExportStatus(null), 2600);
    };

    const handleCopyExport = async () => {
        if (!exportIncludeMenus && !exportIncludeIcons) return;
        const json = exportBackupData({ includeMenus: exportIncludeMenus, includeIcons: exportIncludeIcons });
        try {
            await navigator.clipboard.writeText(json);
            setExportStatus("Copied JSON to clipboard.");
        } catch {
            setExportStatus("Clipboard write failed — use Download .json instead.");
        }
        setTimeout(() => setExportStatus(null), 2600);
    };

    const handleImportFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === "string") {
                setImportJsonText(reader.result);
                setImportStatus(null);
            }
        };
        reader.readAsText(file);
        e.target.value = "";
    };

    const performImport = (mode: "merge" | "replace") => {
        const res = importBackupData(importJsonText, mode);
        if (res.ok) {
            setImportStatus({
                ok: true,
                text: `Imported ${res.menusImported} menu${res.menusImported === 1 ? "" : "s"} and ${res.iconsImported} new icon${res.iconsImported === 1 ? "" : "s"}.`,
            });
            forceUpdate();
        } else {
            setImportStatus({ ok: false, text: res.error });
        }
    };

    const handleImportSubmit = () => {
        if (!importJsonText.trim()) {
            setImportStatus({ ok: false, text: "Paste JSON or upload a backup file first." });
            return;
        }
        if (importMode === "replace") {
            setConfirmDialog({
                title: "Replace Existing Settings & Scraped Data?",
                message: "Replace mode will overwrite your current menu layouts and/or scraped icons with the imported JSON. Choose Merge mode instead if you want to preserve existing scraped data.",
                confirmLabel: "Replace & Import",
                onConfirm: () => {
                    setConfirmDialog(null);
                    performImport("replace");
                },
            });
            return;
        }
        performImport("merge");
    };

    const openQuickEditCustomizer = () => {
        setQeIconSearch("");
        setQeIconLimit(120);
        setShowQuickEditModal(true);
    };

    const qeDisplayLabel = quickEditAppearance.label?.trim() || "Edit Context Menu...";
    const qeColor: CustomColorId = quickEditAppearance.customColor ?? "default";
    const qeDefaultEditIconId =
        allMenus["message"]?.items?.["edit"]?.defaultIconId ??
        allMenus["message-actions"]?.items?.["edit"]?.defaultIconId;
    const qeResolvedIcon = quickEditAppearance.customIcon === ""
        ? null
        : quickEditAppearance.customIcon
            ? lookupIconById(quickEditAppearance.customIcon)
            : lookupIconById(qeDefaultEditIconId);
    const qeIsCustomized = Boolean(
        quickEditAppearance.label ||
        quickEditAppearance.customColor ||
        quickEditAppearance.customIcon !== undefined
    );

    const renderQuickEditIconPreview = (size = 16) => {
        if (quickEditAppearance.customIcon === "") return null;
        if (qeResolvedIcon) return <ScrapedIconSvg icon={qeResolvedIcon} size={size} />;
        return <DefaultQuickEditPenSvg size={size} />;
    };

    const renderInsertBelowTools = (submenuId: string | null, realIndex: number, depth: number, belowLabel: string) => (
        <>
            <span className="vc-cme-tool-divider" aria-hidden="true" />
            <button
                type="button"
                className="vc-cme-tool-btn"
                onClick={e => {
                    e.stopPropagation();
                    handleCreateSubmenuAt(submenuId, realIndex + 1, depth);
                }}
                title="Add submenu below"
            >
                <SubmenuAddSvg />
            </button>
            <button
                type="button"
                className="vc-cme-tool-btn"
                onClick={e => {
                    e.stopPropagation();
                    openAddReactionBelow(submenuId, realIndex + 1, belowLabel);
                }}
                title="Add reaction below"
            >
                <ReactionAddSvg />
            </button>
            <button
                type="button"
                className="vc-cme-tool-btn"
                onClick={e => {
                    e.stopPropagation();
                    addSeparator(selectedNavId, realIndex + 1, submenuId);
                }}
                title="Insert separator below"
            >
                <SeparatorAddSvg />
            </button>
            <span className="vc-cme-tool-divider" aria-hidden="true" />
        </>
    );

    const renderInteractiveMenuEntries = (entries: LayoutEntry[], submenuId: string | null, depth: number) => {
        const visible = entries.map((entry, realIndex) => ({ entry, realIndex })).filter(({ entry }) => !entry.hidden);
        const tailKey = `tail:${submenuId ?? "root"}`;
        const isTailHot = dropIndicator?.key === tailKey;

        return (
            <>
                {visible.length === 0 ? (
                    <div
                        className={`vc-cme-menu-drop-empty ${isTailHot ? "vc-cme-drop-inside" : ""}`}
                        onDragOver={e => handleTailDragOver(e, tailKey, submenuId)}
                        onDrop={e => handleTailDrop(e, submenuId)}
                    >
                        {submenuId
                            ? "No options here yet — drag options here or open this submenu in Discord to capture items"
                            : "All options hidden — drag or click options on the right to add them back"}
                    </div>
                ) : (
                    visible.map(({ entry, realIndex }, visIdx) => {
                        const rowKey = `${submenuId ?? "root"}:${entry.id}`;
                        const isDragging =
                            dragPayload?.kind === "entry" &&
                            dragPayload.submenuId === submenuId &&
                            dragPayload.index === realIndex;
                        const ind = dropIndicator?.key === rowKey && !isDragging ? dropIndicator.mode : null;
                        const isEditingEntry =
                            iconPickerTarget?.entryId === entry.id ||
                            colorPickerTarget?.entryId === entry.id;

                        if (entry.type === "separator") {
                            const hasOptionAbove = visible.slice(0, visIdx).some(v => v.entry.type !== "separator");
                            const hasOptionBelow = visible.slice(visIdx + 1).some(v => v.entry.type !== "separator");
                            const prevIsSep = visIdx > 0 && visible[visIdx - 1].entry.type === "separator";
                            const isInactive = !hasOptionAbove || !hasOptionBelow || prevIsSep;

                            return (
                                <div
                                    key={entry.id}
                                    className={`vc-cme-preview-sep ${isInactive ? "vc-cme-preview-sep-inactive" : ""} ${isDragging ? "vc-cme-is-dragging" : ""} ${ind === "before" ? "vc-cme-ind-before" : ""} ${ind === "after" ? "vc-cme-ind-after" : ""}`}
                                    draggable
                                    onDragStart={e => startDrag(e, { kind: "entry", submenuId, index: realIndex, entryId: entry.id, entryType: "separator" })}
                                    onDragOver={e => handleRowDragOver(e, rowKey, submenuId)}
                                    onDrop={e => handleRowDrop(e, submenuId, realIndex)}
                                    onDragEnd={clearDrag}
                                    title={
                                        isInactive
                                            ? "Hidden automatically when no option appears below it • Drag or click remove"
                                            : "Drag separator to move, or click remove"
                                    }
                                >
                                    <div className="vc-cme-preview-sep-line" />
                                    <button
                                        type="button"
                                        className="vc-cme-sep-remove"
                                        onClick={e => {
                                            e.stopPropagation();
                                            removeSeparator(selectedNavId, entry.id, submenuId);
                                        }}
                                        title="Remove separator"
                                    >
                                        <CloseSvg size={11} />
                                    </button>
                                </div>
                            );
                        }

                        if (entry.type === "submenu") {
                            const isOpen = openSubmenuPath[depth] === entry.id;
                            const isConfirming = confirmUnwrapId === entry.id;
                            const effColor = getEffectiveColor(entry);
                            const colorHex = COLOR_HEX_MAP.get(effColor) ?? "#dbdee1";
                            const childCount = countVisibleChildItems(entry.children);
                            const resolved = resolveEntryIcon(entry);
                            const subLabel = entry.label || "Submenu";

                            return (
                                <div
                                    key={entry.id}
                                    ref={attachRowRef(entry.id)}
                                    className={`vc-cme-preview-item vc-cme-preview-submenu ${getColorPreviewClass(effColor)} ${isOpen || isEditingEntry ? "vc-cme-preview-item-active" : ""} ${isConfirming ? "vc-cme-preview-item-pinned" : ""} ${isDragging ? "vc-cme-is-dragging" : ""} ${ind === "before" ? "vc-cme-ind-before" : ""} ${ind === "after" ? "vc-cme-ind-after" : ""} ${ind === "inside" ? "vc-cme-drop-inside" : ""}`}
                                    draggable
                                    onClick={() => toggleSubmenuAtDepth(entry.id, depth)}
                                    onDragStart={e => startDrag(e, { kind: "entry", submenuId, index: realIndex, entryId: entry.id, entryType: "submenu" })}
                                    onDragOver={e => handleRowDragOver(e, rowKey, submenuId, entry.id)}
                                    onDrop={e => handleRowDrop(e, submenuId, realIndex, entry.id)}
                                    onDragEnd={clearDrag}
                                    title="Click to open & edit submenu • Drag options onto this to add them inside"
                                >
                                    <span className="vc-cme-drag-grip"><GripSvg /></span>
                                    {resolved.icon && (
                                        <button
                                            type="button"
                                            className="vc-cme-item-icon-btn"
                                            onClick={e => {
                                                e.stopPropagation();
                                                openIconPickerFor(entry, subLabel, submenuId, depth);
                                            }}
                                            title="Click to change or remove icon"
                                        >
                                            <ScrapedIconSvg icon={resolved.icon} size={16} />
                                        </button>
                                    )}
                                    <span className="vc-cme-preview-label">{subLabel}</span>
                                    {ind === "inside" ? (
                                        <span className="vc-cme-drop-pill">Drop inside</span>
                                    ) : (
                                        <>
                                            <span className="vc-cme-sub-count">{childCount}</span>
                                            <span className="vc-cme-chevron">›</span>
                                        </>
                                    )}

                                    {!isDragging && (
                                        isConfirming ? (
                                            <span
                                                className="vc-cme-hover-tools vc-cme-hover-tools-pinned"
                                                onClick={e => e.stopPropagation()}
                                            >
                                                <button
                                                    type="button"
                                                    className="vc-cme-tool-btn vc-cme-tool-danger-solid"
                                                    onClick={e => {
                                                        e.stopPropagation();
                                                        handleConfirmUnwrapSubmenu(entry.id);
                                                    }}
                                                    title="Confirm unwrap & delete submenu"
                                                >
                                                    Unwrap
                                                </button>
                                                <button
                                                    type="button"
                                                    className="vc-cme-tool-btn"
                                                    onClick={e => {
                                                        e.stopPropagation();
                                                        setConfirmUnwrapId(null);
                                                    }}
                                                    title="Cancel"
                                                >
                                                    <CloseSvg size={11} />
                                                </button>
                                            </span>
                                        ) : (
                                            <span
                                                className="vc-cme-hover-tools"
                                                onClick={e => e.stopPropagation()}
                                            >
                                                {submenuId && (
                                                    <button
                                                        type="button"
                                                        className="vc-cme-tool-btn"
                                                        onClick={e => {
                                                            e.stopPropagation();
                                                            moveEntryOutOneLevel(selectedNavId, entry.id);
                                                        }}
                                                        title="Move out one level"
                                                    >
                                                        <MoveOutSvg />
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    className="vc-cme-tool-btn"
                                                    onClick={e => {
                                                        e.stopPropagation();
                                                        openColorPickerFor(entry, subLabel, submenuId, depth);
                                                    }}
                                                    title="Change color"
                                                >
                                                    <span className="vc-cme-color-dot" style={{ background: colorHex }} />
                                                </button>
                                                <button
                                                    type="button"
                                                    className="vc-cme-tool-btn"
                                                    onClick={e => {
                                                        e.stopPropagation();
                                                        openIconPickerFor(entry, subLabel, submenuId, depth);
                                                    }}
                                                    title="Change, add, or remove icon"
                                                >
                                                    <IconEditSvg />
                                                </button>
                                                {renderInsertBelowTools(submenuId, realIndex, depth, subLabel)}
                                                <button
                                                    type="button"
                                                    className="vc-cme-tool-btn vc-cme-tool-danger"
                                                    onClick={e => {
                                                        e.stopPropagation();
                                                        setConfirmUnwrapId(entry.id);
                                                    }}
                                                    title="Unwrap & delete submenu"
                                                >
                                                    <CloseSvg />
                                                </button>
                                            </span>
                                        )
                                    )}
                                </div>
                            );
                        }

                        if (entry.type === "action") {
                            const displayLabel = entry.label || `React ${entry.emoji ?? ""}`;
                            const isRenaming = renamingItemId === entry.id;
                            const effColor = getEffectiveColor(entry);
                            const colorHex = COLOR_HEX_MAP.get(effColor) ?? "#dbdee1";
                            const resolved = resolveEntryIcon(entry);

                            return (
                                <div
                                    key={entry.id}
                                    ref={attachRowRef(entry.id)}
                                    className={`vc-cme-preview-item vc-cme-preview-action ${getColorPreviewClass(effColor)} ${isEditingEntry ? "vc-cme-preview-item-active" : ""} ${isDragging ? "vc-cme-is-dragging" : ""} ${ind === "before" ? "vc-cme-ind-before" : ""} ${ind === "after" ? "vc-cme-ind-after" : ""}`}
                                    draggable={!isRenaming}
                                    onDragStart={e => startDrag(e, { kind: "entry", submenuId, index: realIndex, entryId: entry.id, entryType: "action" })}
                                    onDragOver={e => handleRowDragOver(e, rowKey, submenuId)}
                                    onDrop={e => handleRowDrop(e, submenuId, realIndex)}
                                    onDragEnd={clearDrag}
                                    onDoubleClick={() => beginItemRename(entry.id, displayLabel)}
                                    title={`Custom reaction button (${entry.emoji}) • Double-click to rename`}
                                >
                                    <span className="vc-cme-drag-grip"><GripSvg /></span>
                                    {resolved.icon ? (
                                        <button
                                            type="button"
                                            className="vc-cme-item-icon-btn"
                                            onClick={e => {
                                                e.stopPropagation();
                                                openIconPickerFor(entry, displayLabel, submenuId, depth);
                                            }}
                                            title="Click to change or remove icon"
                                        >
                                            <ScrapedIconSvg icon={resolved.icon} size={16} />
                                        </button>
                                    ) : (!resolved.isRemoved && entry.emoji) ? (
                                        <button
                                            type="button"
                                            className="vc-cme-item-icon-btn"
                                            onClick={e => {
                                                e.stopPropagation();
                                                openIconPickerFor(entry, displayLabel, submenuId, depth);
                                            }}
                                            title="Click to change or remove icon"
                                        >
                                            {renderActionEmojiBadge(entry.emoji)}
                                        </button>
                                    ) : null}

                                    {isRenaming ? (
                                        <input
                                            type="text"
                                            className="vc-cme-inline-rename"
                                            value={renamingDraft}
                                            autoFocus
                                            onClick={e => e.stopPropagation()}
                                            onChange={e => setRenamingDraft(e.target.value)}
                                            onBlur={() => commitItemRename(entry.id)}
                                            onKeyDown={e => {
                                                if (e.key === "Enter") commitItemRename(entry.id);
                                                else if (e.key === "Escape") setRenamingItemId(null);
                                            }}
                                        />
                                    ) : (
                                        <span className="vc-cme-preview-label">{displayLabel}</span>
                                    )}

                                    {!isRenaming && !isDragging && (
                                        <span className="vc-cme-hover-tools" onClick={e => e.stopPropagation()}>
                                            {submenuId && (
                                                <button
                                                    type="button"
                                                    className="vc-cme-tool-btn"
                                                    onClick={e => {
                                                        e.stopPropagation();
                                                        moveEntryOutOneLevel(selectedNavId, entry.id);
                                                    }}
                                                    title="Move out one level"
                                                >
                                                    <MoveOutSvg />
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                className="vc-cme-tool-btn"
                                                onClick={e => {
                                                    e.stopPropagation();
                                                    openColorPickerFor(entry, displayLabel, submenuId, depth);
                                                }}
                                                title="Change color"
                                            >
                                                <span className="vc-cme-color-dot" style={{ background: colorHex }} />
                                            </button>
                                            <button
                                                type="button"
                                                className="vc-cme-tool-btn"
                                                onClick={e => {
                                                    e.stopPropagation();
                                                    openIconPickerFor(entry, displayLabel, submenuId, depth);
                                                }}
                                                title="Change, add, or remove icon"
                                            >
                                                <IconEditSvg />
                                            </button>
                                            <button
                                                type="button"
                                                className="vc-cme-tool-btn"
                                                onClick={e => {
                                                    e.stopPropagation();
                                                    beginItemRename(entry.id, displayLabel);
                                                }}
                                                title="Rename button"
                                            >
                                                <RenameSvg />
                                            </button>
                                            {renderInsertBelowTools(submenuId, realIndex, depth, displayLabel)}
                                            <button
                                                type="button"
                                                className="vc-cme-tool-btn vc-cme-tool-danger"
                                                onClick={e => {
                                                    e.stopPropagation();
                                                    if (iconPickerTarget?.entryId === entry.id) setIconPickerTarget(null);
                                                    if (colorPickerTarget?.entryId === entry.id) setColorPickerTarget(null);
                                                    removeCustomAction(selectedNavId, entry.id, submenuId);
                                                }}
                                                title="Delete custom button"
                                            >
                                                <CloseSvg />
                                            </button>
                                        </span>
                                    )}
                                </div>
                            );
                        }

                        const meta = itemsMeta[entry.id];
                        const origLabel = meta?.label ?? prettifyItemId(entry.id);
                        const displayLabel = entry.customLabel || origLabel;
                        const isQuickReactBar = entry.id === "quickreact-bar";
                        const isVarSub = Boolean(meta?.isVariableSubmenu) || isVariableSubmenu(entry.id, meta?.label);
                        const isNativeSubmenu = !isQuickReactBar && (Boolean(meta?.isSubmenu) || (!isVarSub && Array.isArray(entry.children) && entry.children.length > 0));
                        const isEditableNativeSubmenu = isNativeSubmenu && !isVarSub;
                        const isSubOpen = isEditableNativeSubmenu && openSubmenuPath[depth] === entry.id;
                        const nativeSubCount = isEditableNativeSubmenu ? countVisibleChildItems(entry.children) : 0;
                        const isRenaming = renamingItemId === entry.id;
                        const effColor = getEffectiveColor(entry);
                        const colorHex = COLOR_HEX_MAP.get(effColor) ?? "#dbdee1";
                        const resolved = resolveEntryIcon(entry);

                        return (
                            <div
                                key={entry.id}
                                ref={attachRowRef(entry.id)}
                                className={`vc-cme-preview-item ${getColorPreviewClass(effColor)} ${isQuickReactBar ? "vc-cme-preview-quickreact" : ""} ${isEditableNativeSubmenu ? "vc-cme-preview-submenu" : ""} ${(isQuickReactBar && quickReactOpen) || isSubOpen || isEditingEntry ? "vc-cme-preview-item-active" : ""} ${isDragging ? "vc-cme-is-dragging" : ""} ${ind === "before" ? "vc-cme-ind-before" : ""} ${ind === "after" ? "vc-cme-ind-after" : ""} ${ind === "inside" ? "vc-cme-drop-inside" : ""}`}
                                draggable={!isRenaming}
                                onClick={
                                    isQuickReactBar
                                        ? toggleQuickReactPanel
                                        : isEditableNativeSubmenu && !isRenaming
                                            ? () => toggleSubmenuAtDepth(entry.id, depth)
                                            : undefined
                                }
                                onDragStart={e => startDrag(e, { kind: "entry", submenuId, index: realIndex, entryId: entry.id, entryType: "item" })}
                                onDragOver={e => handleRowDragOver(e, rowKey, submenuId, isEditableNativeSubmenu ? entry.id : undefined)}
                                onDrop={e => handleRowDrop(e, submenuId, realIndex, isEditableNativeSubmenu ? entry.id : undefined)}
                                onDragEnd={clearDrag}
                                onDoubleClick={() => {
                                    if (!isQuickReactBar) beginItemRename(entry.id, displayLabel);
                                }}
                                title={
                                    isQuickReactBar
                                        ? "Click to edit fixed Quick Reactions"
                                        : isEditableNativeSubmenu
                                            ? `${displayLabel} (${entry.id}) • Click to open & edit submenu options`
                                            : isNativeSubmenu && isVarSub
                                                ? `${displayLabel} (${entry.id}) • Dynamic submenu (contents vary by context)`
                                                : entry.customLabel
                                                    ? `${entry.customLabel} (originally "${origLabel}" • ${entry.id})`
                                                    : `${origLabel} (${entry.id})`
                                }
                            >
                                <span className="vc-cme-drag-grip"><GripSvg /></span>

                                {isQuickReactBar ? (
                                    <div className="vc-cme-quickreact-visual">
                                        {[0, 1, 2, 3].map(slotIdx => {
                                            const configured = quickReactions[slotIdx]?.trim();
                                            const shown = configured || DEFAULT_QR_PREVIEW[slotIdx];
                                            return (
                                                <span
                                                    key={slotIdx}
                                                    className={`vc-cme-qr-pill ${configured ? "vc-cme-qr-pill-fixed" : "vc-cme-qr-pill-auto"}`}
                                                    title={configured ? `Slot ${slotIdx + 1}: ${configured}` : `Slot ${slotIdx + 1}: Automatic`}
                                                >
                                                    {renderActionEmojiBadge(shown, "vc-cme-qr-emoji-img", "vc-cme-qr-emoji-text")}
                                                </span>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <>
                                        {resolved.icon && (
                                            <button
                                                type="button"
                                                className="vc-cme-item-icon-btn"
                                                onClick={e => {
                                                    e.stopPropagation();
                                                    openIconPickerFor(entry, displayLabel, submenuId, depth);
                                                }}
                                                title="Click to change or remove icon"
                                            >
                                                <ScrapedIconSvg icon={resolved.icon} size={16} />
                                            </button>
                                        )}

                                        {isRenaming ? (
                                            <input
                                                type="text"
                                                className="vc-cme-inline-rename"
                                                value={renamingDraft}
                                                placeholder={origLabel}
                                                autoFocus
                                                onClick={e => e.stopPropagation()}
                                                onChange={e => setRenamingDraft(e.target.value)}
                                                onBlur={() => commitItemRename(entry.id)}
                                                onKeyDown={e => {
                                                    if (e.key === "Enter") commitItemRename(entry.id);
                                                    else if (e.key === "Escape") setRenamingItemId(null);
                                                }}
                                            />
                                        ) : (
                                            <span className="vc-cme-preview-label">{displayLabel}</span>
                                        )}
                                    </>
                                )}

                                {ind === "inside" ? (
                                    <span className="vc-cme-drop-pill">Drop inside</span>
                                ) : (
                                    <>
                                        {!isRenaming && isEditableNativeSubmenu && (
                                            <span className="vc-cme-sub-count">{nativeSubCount}</span>
                                        )}
                                        {!isRenaming && isNativeSubmenu && (
                                            <span className={`vc-cme-chevron ${isVarSub ? "vc-cme-chevron-muted" : ""}`}>›</span>
                                        )}
                                    </>
                                )}

                                {!isRenaming && !isDragging && (
                                    <span className="vc-cme-hover-tools" onClick={e => e.stopPropagation()}>
                                        {submenuId && (
                                            <button
                                                type="button"
                                                className="vc-cme-tool-btn"
                                                onClick={e => {
                                                    e.stopPropagation();
                                                    moveEntryOutOneLevel(selectedNavId, entry.id);
                                                }}
                                                title="Move out one level"
                                            >
                                                <MoveOutSvg />
                                            </button>
                                        )}
                                        {isQuickReactBar ? (
                                            <button
                                                type="button"
                                                className="vc-cme-tool-btn"
                                                onClick={e => {
                                                    e.stopPropagation();
                                                    toggleQuickReactPanel();
                                                }}
                                                title="Edit 4 quick reactions"
                                            >
                                                <RenameSvg />
                                            </button>
                                        ) : (
                                            <>
                                                <button
                                                    type="button"
                                                    className="vc-cme-tool-btn"
                                                    onClick={e => {
                                                        e.stopPropagation();
                                                        openColorPickerFor(entry, displayLabel, submenuId, depth);
                                                    }}
                                                    title="Change color"
                                                >
                                                    <span className="vc-cme-color-dot" style={{ background: colorHex }} />
                                                </button>
                                                <button
                                                    type="button"
                                                    className="vc-cme-tool-btn"
                                                    onClick={e => {
                                                        e.stopPropagation();
                                                        openIconPickerFor(entry, displayLabel, submenuId, depth);
                                                    }}
                                                    title="Change, add, or remove icon"
                                                >
                                                    <IconEditSvg />
                                                </button>
                                                <button
                                                    type="button"
                                                    className="vc-cme-tool-btn"
                                                    onClick={e => {
                                                        e.stopPropagation();
                                                        beginItemRename(entry.id, displayLabel);
                                                    }}
                                                    title="Rename option (supports <user>, <channel>, <server>, <role>, <suggestion>, <selection>, <device>, <value>)"
                                                >
                                                    <RenameSvg />
                                                </button>
                                            </>
                                        )}
                                        {renderInsertBelowTools(submenuId, realIndex, depth, isQuickReactBar ? "Quick Reactions" : displayLabel)}
                                        <button
                                            type="button"
                                            className="vc-cme-tool-btn vc-cme-tool-danger"
                                            onClick={e => {
                                                e.stopPropagation();
                                                if (iconPickerTarget?.entryId === entry.id) setIconPickerTarget(null);
                                                if (colorPickerTarget?.entryId === entry.id) setColorPickerTarget(null);
                                                if (isQuickReactBar) setQuickReactOpen(false);
                                                setOpenSubmenuPath(prev => {
                                                    const idx = prev.indexOf(entry.id);
                                                    return idx === -1 ? prev : prev.slice(0, idx);
                                                });
                                                setItemHidden(selectedNavId, entry.id, true);
                                            }}
                                            title="Remove from menu"
                                        >
                                            <CloseSvg />
                                        </button>
                                    </span>
                                )}
                            </div>
                        );
                    })
                )}

                {visible.length > 0 && (
                    <div
                        className={`vc-cme-tail-zone ${isTailHot ? "vc-cme-tail-hot" : ""}`}
                        onDragOver={e => handleTailDragOver(e, tailKey, submenuId)}
                        onDrop={e => handleTailDrop(e, submenuId)}
                    />
                )}
            </>
        );
    };

    const pickerResolved = iconPickerEntry ? resolveEntryIcon(iconPickerEntry) : null;
    const shownIcons = filteredIcons.slice(0, visibleIconLimit);
    const shownQeIcons = filteredQeIcons.slice(0, qeIconLimit);

    return (
        <div className="vc-cme-studio">
            <HiddenIconHarvester navId={selectedNavId} menu={currentMenu} />

            <aside className="vc-cme-sidebar">
                <div className="vc-cme-sidebar-top">
                    <div className="vc-cme-brand-row">
                        <div className="vc-cme-brand-title">Context Menus</div>
                        <button
                            type="button"
                            className="vc-cme-mini-icon-btn"
                            onClick={handleRescanMenus}
                            title="Rescan Discord & plugins for context menus"
                        >
                            <RefreshSvg />
                        </button>
                    </div>
                    {scanNotice && <div className="vc-cme-scan-notice">{scanNotice}</div>}
                    <input
                        type="text"
                        className="vc-cme-search-input"
                        placeholder={`Search ${menuChoices.length} menus`}
                        value={menuSearch}
                        onChange={e => setMenuSearch(e.target.value)}
                    />
                </div>

                <div className="vc-cme-sidebar-scroll">
                    {sidebarGroups.length === 0 ? (
                        <div className="vc-cme-drawer-empty">No matching menus.</div>
                    ) : (
                        sidebarGroups.map(([category, list]) => (
                            <div key={category} className="vc-cme-nav-group">
                                <div className="vc-cme-nav-header">{category}</div>
                                {list.map(m => {
                                    const isActive = m.navId === selectedNavId;
                                    const count = countMenuItems(m.data);
                                    const isEdited = Boolean(m.data?.customized);
                                    return (
                                        <button
                                            key={m.navId}
                                            type="button"
                                            className={`vc-cme-nav-item ${isActive ? "vc-cme-nav-active" : ""}`}
                                            onClick={() => {
                                                setSelectedNavId(m.navId);
                                                closeAllPopouts();
                                                setShowAddAction(false);
                                                setActionInsertTarget(null);
                                                setHiddenSearch("");
                                            }}
                                            title={m.navId}
                                        >
                                            <span className="vc-cme-nav-name">{m.name}</span>
                                            <span className="vc-cme-nav-right">
                                                {isEdited && <span className="vc-cme-edited-dot" title="Customized" />}
                                                {count > 0 && <span className="vc-cme-nav-count">{count}</span>}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        ))
                    )}
                </div>

                <div className="vc-cme-sidebar-footer">
                    <div className="vc-cme-confirm-row">
                        <button
                            type="button"
                            className="vc-cme-side-btn vc-cme-side-btn-row"
                            onClick={() => {
                                setPresetStatus(null);
                                setShowPresetsModal(true);
                            }}
                            title="Switch or save context menu presets"
                        >
                            <PresetsSvg />
                            <span>Presets</span>
                        </button>
                        <button
                            type="button"
                            className="vc-cme-side-btn vc-cme-side-btn-row"
                            onClick={() => {
                                setExportStatus(null);
                                setImportStatus(null);
                                setShowBackupModal(true);
                            }}
                            title="Import or export settings & scraped data"
                        >
                            <TransferSvg />
                            <span>Backup</span>
                        </button>
                    </div>

                    <button
                        type="button"
                        className="vc-cme-side-btn vc-cme-side-btn-row"
                        onClick={openQuickEditCustomizer}
                        title="Customize the appearance of the Quick Edit Context Menu button"
                    >
                        <RenameSvg />
                        <span>Quick Edit Button</span>
                    </button>

                    <button
                        type="button"
                        className="vc-cme-side-btn"
                        disabled={!currentMenu?.customized}
                        onClick={requestResetThisMenu}
                    >
                        Reset This Menu
                    </button>

                    <button
                        type="button"
                        className="vc-cme-side-btn vc-cme-side-danger"
                        disabled={editedMenusCount === 0}
                        onClick={requestResetAllMenus}
                    >
                        Reset All ({editedMenusCount})
                    </button>
                </div>
            </aside>

            <main className="vc-cme-main">
                <header className="vc-cme-main-header">
                    <div className="vc-cme-main-title-block">
                        <h2 className="vc-cme-main-title">{getMenuDisplayName(selectedNavId)}</h2>
                        <span className="vc-cme-main-sub">
                            <code>{selectedNavId}</code>
                            {` • ${categorizeMenu(selectedNavId)}`}
                            {totalItems > 0 && ` • ${shownItems} of ${totalItems} options shown`}
                        </span>
                    </div>

                    <div className="vc-cme-main-header-actions">
                        <div className="vc-cme-undo-group">
                            <button
                                type="button"
                                className="vc-cme-action-btn vc-cme-icon-btn-header"
                                disabled={!canUndo()}
                                onClick={() => {
                                    setConfirmUnwrapId(null);
                                    undo();
                                }}
                                title="Undo (Ctrl+Z)"
                            >
                                <UndoSvg />
                            </button>
                            <button
                                type="button"
                                className="vc-cme-action-btn vc-cme-icon-btn-header"
                                disabled={!canRedo()}
                                onClick={() => {
                                    setConfirmUnwrapId(null);
                                    redo();
                                }}
                                title="Redo (Ctrl+Y / Ctrl+Shift+Z)"
                            >
                                <RedoSvg />
                            </button>
                        </div>
                        <button
                            type="button"
                            className="vc-cme-action-btn vc-cme-action-primary"
                            onClick={handleCreateSubmenu}
                            title="Create a new custom submenu to group options"
                        >
                            + Submenu
                        </button>
                        <button
                            type="button"
                            className="vc-cme-action-btn"
                            onClick={() => {
                                setActionInsertTarget(null);
                                setShowAddAction(v => !v);
                            }}
                            title="Add a custom button that reacts to a message with an emoji"
                        >
                            + Reaction
                        </button>
                        <button
                            type="button"
                            className="vc-cme-action-btn"
                            onClick={() => addSeparator(selectedNavId, deepestOpenSubmenu ? (deepestOpenSubmenu.children ?? []).length : layout.length, deepestOpenSubmenu ? deepestOpenSubmenu.id : null)}
                            title="Add a separator line"
                        >
                            + Separator
                        </button>
                        {onClose && (
                            <button
                                type="button"
                                className="vc-cme-close-btn"
                                onClick={onClose}
                                title="Close"
                            >
                                <CloseSvg size={18} />
                            </button>
                        )}
                    </div>
                </header>

                <div className="vc-cme-workspace">
                    <section className="vc-cme-canvas">
                        {showAddAction && (
                            <form className="vc-cme-action-bar" onSubmit={handleAddActionSubmit}>
                                <input
                                    type="text"
                                    className="vc-cme-search-input vc-cme-emoji-input"
                                    placeholder="Emoji (🔥 or <:name:id>)"
                                    value={actionEmojiInput}
                                    onChange={e => setActionEmojiInput(e.target.value)}
                                    autoFocus
                                    required
                                />
                                <input
                                    type="text"
                                    className="vc-cme-search-input vc-cme-label-input"
                                    placeholder="Button label (optional)"
                                    value={actionLabelInput}
                                    onChange={e => setActionLabelInput(e.target.value)}
                                />
                                <button type="submit" className="vc-cme-action-btn vc-cme-action-primary">
                                    {actionInsertTarget
                                        ? `Add below "${actionInsertTarget.belowLabel}"`
                                        : deepestOpenSubmenu
                                            ? `Add to ${deepestOpenSubmenu.label || deepestOpenSubmenu.customLabel || itemsMeta[deepestOpenSubmenu.id]?.label || "Submenu"}`
                                            : "Add"}
                                </button>
                                <button
                                    type="button"
                                    className="vc-cme-action-btn"
                                    onClick={() => {
                                        setShowAddAction(false);
                                        setActionInsertTarget(null);
                                    }}
                                >
                                    Cancel
                                </button>
                            </form>
                        )}

                        {layout.length === 0 ? (
                            <div className="vc-cme-empty-stage">
                                <div className="vc-cme-empty-title">
                                    No options captured for {getMenuDisplayName(selectedNavId)} yet
                                </div>
                                <p className="vc-cme-empty-desc">
                                    This menu&apos;s options are generated dynamically at runtime. Right-click the matching element in Discord once and its options, icons &amp; submenus will appear here.
                                </p>
                            </div>
                        ) : (
                            <div className="vc-cme-stage-hint">
                                Drag to reorder • Click fixed submenus to edit nested options • Hover any option for the floating toolbar
                            </div>
                        )}

                        {layout.length > 0 && (
                            <div ref={menusRowRef} className="vc-cme-menus-row">
                                <div className="vc-cme-menu-column">
                                    <div className="vc-cme-floating-menu">
                                        {renderInteractiveMenuEntries(layout, null, 0)}

                                        {showQuickEditSetting && (
                                            <div className="vc-cme-pinned-qe-wrap">
                                                <div className="vc-cme-preview-sep vc-cme-pinned-qe-sep-row" aria-hidden="true">
                                                    <div className="vc-cme-preview-sep-line" />
                                                </div>
                                                <div
                                                    role="button"
                                                    tabIndex={0}
                                                    className={`vc-cme-preview-item vc-cme-preview-quickedit ${getColorPreviewClass(qeColor)}`}
                                                    onClick={openQuickEditCustomizer}
                                                    onKeyDown={e => {
                                                        if (e.key === "Enter" || e.key === " ") {
                                                            e.preventDefault();
                                                            openQuickEditCustomizer();
                                                        }
                                                    }}
                                                    title="Pinned Quick Edit button (click to customize its appearance globally)"
                                                >
                                                    <span className="vc-cme-drag-grip vc-cme-drag-grip-spacer" aria-hidden="true">
                                                        <GripSvg />
                                                    </span>
                                                    {quickEditAppearance.customIcon !== "" && (
                                                        <span className="vc-cme-item-icon-btn">
                                                            {renderQuickEditIconPreview(16)}
                                                        </span>
                                                    )}
                                                    <span className="vc-cme-preview-label">{qeDisplayLabel}</span>
                                                    <span className="vc-cme-pinned-tag">Style</span>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {resolvedOpenSubmenus.map((subEntry, idx) => {
                                    const isCustomSub = subEntry.type === "submenu";
                                    const subMeta = itemsMeta[subEntry.id];
                                    const subDisplayName = isCustomSub
                                        ? (subEntry.label || "Submenu")
                                        : (subEntry.customLabel || subMeta?.label || prettifyItemId(subEntry.id));
                                    const topOffset = submenuPopoutTops[subEntry.id] ?? 0;

                                    return (
                                        <div
                                            key={subEntry.id}
                                            className="vc-cme-menu-column vc-cme-submenu-popout-col"
                                            style={{ marginTop: topOffset }}
                                        >
                                            <div className="vc-cme-submenu-popout-bar">
                                                <input
                                                    key={`${subEntry.id}-${subDisplayName}`}
                                                    type="text"
                                                    className="vc-cme-submenu-rename"
                                                    defaultValue={subDisplayName}
                                                    autoFocus={autoFocusRenameId === subEntry.id}
                                                    onFocus={e => {
                                                        if (autoFocusRenameId === subEntry.id) {
                                                            e.currentTarget.select();
                                                            setAutoFocusRenameId(null);
                                                        }
                                                    }}
                                                    onBlur={e => {
                                                        if (isCustomSub) renameSubmenu(selectedNavId, subEntry.id, e.target.value);
                                                        else renameItem(selectedNavId, subEntry.id, e.target.value);
                                                    }}
                                                    onKeyDown={e => {
                                                        if (e.key === "Enter") e.currentTarget.blur();
                                                    }}
                                                    placeholder="Submenu name"
                                                    title="Click to rename submenu"
                                                />
                                                {!isCustomSub && (
                                                    <span className="vc-cme-sub-badge">
                                                        {subMeta?.isPlugin ? "Plugin" : "Native"}
                                                    </span>
                                                )}
                                                <button
                                                    type="button"
                                                    className="vc-cme-popout-btn vc-cme-popout-icon-btn"
                                                    onClick={() => addSeparator(selectedNavId, (subEntry.children ?? []).length, subEntry.id)}
                                                    title="Add separator inside this submenu"
                                                >
                                                    <SeparatorAddSvg />
                                                </button>
                                                {isCustomSub ? (
                                                    confirmUnwrapId === subEntry.id ? (
                                                        <>
                                                            <button
                                                                type="button"
                                                                className="vc-cme-popout-btn vc-cme-popout-danger-solid"
                                                                onClick={() => handleConfirmUnwrapSubmenu(subEntry.id)}
                                                                title="Confirm delete submenu"
                                                            >
                                                                Confirm
                                                            </button>
                                                            <button
                                                                type="button"
                                                                className="vc-cme-popout-btn"
                                                                onClick={() => setConfirmUnwrapId(null)}
                                                                title="Cancel"
                                                            >
                                                                Cancel
                                                            </button>
                                                        </>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            className="vc-cme-popout-btn vc-cme-popout-danger"
                                                            onClick={() => setConfirmUnwrapId(subEntry.id)}
                                                            title="Delete submenu (moves options back to parent)"
                                                        >
                                                            Unwrap
                                                        </button>
                                                    )
                                                ) : (
                                                    <button
                                                        type="button"
                                                        className="vc-cme-popout-btn vc-cme-popout-icon-btn"
                                                        onClick={() => setOpenSubmenuPath(prev => prev.slice(0, idx))}
                                                        title="Close submenu panel"
                                                    >
                                                        <CloseSvg size={12} />
                                                    </button>
                                                )}
                                            </div>

                                            <div className="vc-cme-floating-menu vc-cme-floating-submenu">
                                                {renderInteractiveMenuEntries(subEntry.children ?? [], subEntry.id, idx + 1)}
                                            </div>
                                        </div>
                                    );
                                })}

                                {quickReactOpen && (
                                    <div
                                        className="vc-cme-menu-column vc-cme-popout-panel-col"
                                        style={{ marginTop: qrPopoutTop }}
                                    >
                                        <div className="vc-cme-popout-card">
                                            <div className="vc-cme-popout-card-header">
                                                <span className="vc-cme-popout-card-title">Quick Reactions</span>
                                                <div className="vc-cme-popout-card-actions">
                                                    <button
                                                        type="button"
                                                        className="vc-cme-popout-btn"
                                                        disabled={!quickReactions.some(Boolean)}
                                                        onClick={() => resetQuickReactions(selectedNavId)}
                                                        title="Reset all 4 slots back to automatic"
                                                    >
                                                        Reset
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="vc-cme-popout-btn vc-cme-popout-icon-btn"
                                                        onClick={() => setQuickReactOpen(false)}
                                                        title="Close"
                                                    >
                                                        <CloseSvg size={12} />
                                                    </button>
                                                </div>
                                            </div>

                                            <div className="vc-cme-qr-slots">
                                                {[0, 1, 2, 3].map(slotIdx => {
                                                    const val = quickReactions[slotIdx] ?? "";
                                                    return (
                                                        <div key={slotIdx} className="vc-cme-qr-slot-row">
                                                            <div className={`vc-cme-qr-slot-preview ${val ? "vc-cme-qr-slot-preview-set" : ""}`}>
                                                                {val
                                                                    ? renderActionEmojiBadge(val, "vc-cme-qr-emoji-img", "vc-cme-qr-emoji-text")
                                                                    : <span className="vc-cme-qr-slot-num">{slotIdx + 1}</span>}
                                                            </div>
                                                            <input
                                                                type="text"
                                                                className="vc-cme-search-input vc-cme-qr-slot-input"
                                                                placeholder={`Slot ${slotIdx + 1} (Auto)`}
                                                                value={val}
                                                                onChange={e => setQuickReactionSlot(selectedNavId, slotIdx, e.target.value)}
                                                            />
                                                            {val && (
                                                                <button
                                                                    type="button"
                                                                    className="vc-cme-popout-btn vc-cme-popout-icon-btn vc-cme-popout-danger"
                                                                    onClick={() => setQuickReactionSlot(selectedNavId, slotIdx, "")}
                                                                    title="Reset slot to automatic"
                                                                >
                                                                    <CloseSvg size={12} />
                                                                </button>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>

                                            <div className="vc-cme-popout-hint">
                                                Leave blank for Discord&apos;s automatic emoji. Accepts Unicode emojis or custom Discord syntax like <code>&lt;:name:id&gt;</code>.
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {colorPickerTarget && colorPickerEntry && (
                                    <div
                                        className="vc-cme-menu-column vc-cme-popout-panel-col"
                                        style={{ marginTop: colorPopoutTop }}
                                    >
                                        <div className="vc-cme-popout-card">
                                            <div className="vc-cme-popout-card-header">
                                                <span className="vc-cme-popout-card-title" title={colorPickerTarget.label}>
                                                    Color • {colorPickerTarget.label}
                                                </span>
                                                <button
                                                    type="button"
                                                    className="vc-cme-popout-btn vc-cme-popout-icon-btn"
                                                    onClick={() => setColorPickerTarget(null)}
                                                    title="Close"
                                                >
                                                    <CloseSvg size={12} />
                                                </button>
                                            </div>

                                            <div className="vc-cme-color-grid">
                                                {COLOR_OPTIONS.map(opt => {
                                                    const eff = getEffectiveColor(colorPickerEntry);
                                                    const isSelected = eff === opt.id;
                                                    return (
                                                        <button
                                                            key={opt.id}
                                                            type="button"
                                                            className={`vc-cme-color-pill ${isSelected ? "vc-cme-color-pill-active" : ""}`}
                                                            onClick={() => setEntryColor(selectedNavId, colorPickerEntry.id, opt.id)}
                                                        >
                                                            <span className="vc-cme-color-swatch" style={{ background: opt.hex }} />
                                                            <span style={{ color: opt.hex }}>{opt.label}</span>
                                                        </button>
                                                    );
                                                })}
                                            </div>

                                            {colorPickerEntry.customColor !== undefined && (
                                                <button
                                                    type="button"
                                                    className="vc-cme-popout-btn"
                                                    onClick={() => setEntryColor(selectedNavId, colorPickerEntry.id, undefined)}
                                                >
                                                    Reset to Original Color
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                )}

                                {iconPickerTarget && iconPickerEntry && pickerResolved && (
                                    <div
                                        className="vc-cme-menu-column vc-cme-popout-panel-col"
                                        style={{ marginTop: iconPopoutTop }}
                                    >
                                        <div className="vc-cme-popout-card vc-cme-icon-picker-card">
                                            <div className="vc-cme-popout-card-header">
                                                <span className="vc-cme-popout-card-title" title={iconPickerTarget.label}>
                                                    Icon • {iconPickerTarget.label}
                                                </span>
                                                <button
                                                    type="button"
                                                    className="vc-cme-popout-btn vc-cme-popout-icon-btn"
                                                    onClick={() => setIconPickerTarget(null)}
                                                    title="Close"
                                                >
                                                    <CloseSvg size={12} />
                                                </button>
                                            </div>

                                            <div className="vc-cme-icon-actions-row">
                                                <button
                                                    type="button"
                                                    className={`vc-cme-popout-btn vc-cme-icon-mode-btn ${iconPickerEntry.customIcon === undefined ? "vc-cme-icon-mode-active" : ""}`}
                                                    onClick={() => setEntryIcon(selectedNavId, iconPickerEntry.id, undefined)}
                                                >
                                                    Default
                                                </button>
                                                <button
                                                    type="button"
                                                    className={`vc-cme-popout-btn vc-cme-icon-mode-btn ${iconPickerEntry.customIcon === "" ? "vc-cme-icon-mode-active" : ""}`}
                                                    onClick={() => setEntryIcon(selectedNavId, iconPickerEntry.id, "")}
                                                >
                                                    No Icon
                                                </button>
                                            </div>

                                            <div className="vc-cme-icon-tabs-row">
                                                <button
                                                    type="button"
                                                    className={`vc-cme-icon-tab ${iconSourceTab === "all" ? "vc-cme-icon-tab-active" : ""}`}
                                                    onClick={() => {
                                                        setIconSourceTab("all");
                                                        setVisibleIconLimit(120);
                                                    }}
                                                >
                                                    All ({mergedIcons.length})
                                                </button>
                                                <button
                                                    type="button"
                                                    className={`vc-cme-icon-tab ${iconSourceTab === "scraped" ? "vc-cme-icon-tab-active" : ""}`}
                                                    onClick={() => {
                                                        setIconSourceTab("scraped");
                                                        setVisibleIconLimit(120);
                                                    }}
                                                >
                                                    Scraped ({scrapedUniqueCount})
                                                </button>
                                            </div>

                                            <input
                                                type="text"
                                                className="vc-cme-search-input"
                                                placeholder="Search icons (pencil, bell, star...)"
                                                value={iconSearch}
                                                onChange={e => {
                                                    setIconSearch(e.target.value);
                                                    setVisibleIconLimit(120);
                                                }}
                                            />

                                            {filteredIcons.length === 0 ? (
                                                <div className="vc-cme-icon-empty">No matching icons.</div>
                                            ) : (
                                                <div className="vc-cme-icon-grid" onScroll={handleIconGridScroll}>
                                                    {shownIcons.map(item => {
                                                        const isSelected = Boolean(
                                                            pickerResolved.activeIconId &&
                                                            !pickerResolved.isRemoved &&
                                                            item.allIds.has(pickerResolved.activeIconId)
                                                        );
                                                        return (
                                                            <button
                                                                key={item.geoKey}
                                                                type="button"
                                                                className={`vc-cme-icon-tile ${isSelected ? "vc-cme-icon-tile-active" : ""}`}
                                                                onClick={() => {
                                                                    const savedId = ensureScrapedIconSaved(item.icon);
                                                                    setEntryIcon(selectedNavId, iconPickerEntry.id, savedId);
                                                                }}
                                                                onContextMenu={e => {
                                                                    if (item.scrapedId) {
                                                                        e.preventDefault();
                                                                        requestDeleteScrapedIcon(item.scrapedId, item.displayName);
                                                                    }
                                                                }}
                                                                title={item.scrapedId ? `${item.displayName} (Right-click to delete scraped)` : item.displayName}
                                                            >
                                                                <ScrapedIconSvg icon={item.icon} size={20} />
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            )}

                                            <div className="vc-cme-popout-hint">
                                                Showing {shownIcons.length} of {filteredIcons.length} unique icons
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </section>

                    <aside className="vc-cme-drawer">
                        <div className="vc-cme-drawer-header">
                            <span>Removed ({allHidden.length})</span>
                            {allHidden.length > 0 && (
                                <button
                                    type="button"
                                    className="vc-cme-text-link"
                                    onClick={() => restoreAllHidden(selectedNavId)}
                                >
                                    Restore All
                                </button>
                            )}
                        </div>

                        {allHidden.length > 0 && (
                            <input
                                type="text"
                                className="vc-cme-search-input vc-cme-drawer-search"
                                placeholder="Filter removed…"
                                value={hiddenSearch}
                                onChange={e => setHiddenSearch(e.target.value)}
                            />
                        )}

                        <div className="vc-cme-drawer-list">
                            {allHidden.length === 0 ? (
                                <div className="vc-cme-drawer-empty">
                                    Hover any option in the menu and click remove to hide it. Removed
                                    options stay here so you can drag or click them back anytime.
                                </div>
                            ) : visibleHiddenPool.length === 0 ? (
                                <div className="vc-cme-drawer-empty">No matching removed options.</div>
                            ) : (
                                visibleHiddenPool.map(({ entry, parentLabel }) => {
                                    const meta = itemsMeta[entry.id];
                                    const label = entry.customLabel || meta?.label || prettifyItemId(entry.id);
                                    const colorCls = getColorPreviewClass(getEffectiveColor(entry));
                                    const resolved = resolveEntryIcon(entry);
                                    return (
                                        <div
                                            key={entry.id}
                                            className="vc-cme-hidden-chip"
                                            draggable
                                            onDragStart={e => startDrag(e, { kind: "hidden", itemId: entry.id })}
                                            onDragEnd={clearDrag}
                                            onClick={() => setItemHidden(selectedNavId, entry.id, false)}
                                            title={`Click to add back or drag into menu (${entry.id})`}
                                        >
                                            {resolved.icon && (
                                                <span className={`vc-cme-hidden-chip-icon ${colorCls}`}>
                                                    <ScrapedIconSvg icon={resolved.icon} size={15} />
                                                </span>
                                            )}
                                            <div className="vc-cme-hidden-chip-info">
                                                <span className={`vc-cme-hidden-chip-label ${colorCls}`}>
                                                    {label}
                                                </span>
                                                <span className="vc-cme-hidden-chip-meta">
                                                    {parentLabel ? `from ${parentLabel}` : entry.id}
                                                </span>
                                            </div>
                                            <span className="vc-cme-hidden-add">+</span>
                                        </div>
                                    );
                                })
                            )}
                        </div>

                        <div className="vc-cme-drawer-footer">
                            {!showAddCustom ? (
                                <button
                                    type="button"
                                    className="vc-cme-side-btn"
                                    onClick={() => setShowAddCustom(true)}
                                >
                                    + Add Option by ID
                                </button>
                            ) : (
                                <form className="vc-cme-add-id-form" onSubmit={handleAddCustomSubmit}>
                                    <input
                                        type="text"
                                        className="vc-cme-search-input"
                                        placeholder="Option ID"
                                        value={customIdInput}
                                        onChange={e => setCustomIdInput(e.target.value)}
                                        required
                                    />
                                    <input
                                        type="text"
                                        className="vc-cme-search-input"
                                        placeholder="Label (optional)"
                                        value={customLabelInput}
                                        onChange={e => setCustomLabelInput(e.target.value)}
                                    />
                                    <div className="vc-cme-confirm-row">
                                        <button type="submit" className="vc-cme-action-btn vc-cme-action-primary">
                                            Add
                                        </button>
                                        <button
                                            type="button"
                                            className="vc-cme-side-btn"
                                            onClick={() => setShowAddCustom(false)}
                                        >
                                            Cancel
                                        </button>
                                    </div>
                                </form>
                            )}

                            <div className="vc-cme-wipe-row">
                                <button
                                    type="button"
                                    className="vc-cme-text-link vc-cme-text-danger"
                                    onClick={requestWipeCache}
                                >
                                    Wipe Discovered Cache
                                </button>
                            </div>
                        </div>
                    </aside>
                </div>
            </main>

            {showPresetsModal && (
                <div className="vc-cme-overlay" onClick={() => setShowPresetsModal(false)}>
                    <div className="vc-cme-dialog vc-cme-presets-dialog" onClick={e => e.stopPropagation()}>
                        <div className="vc-cme-dialog-header">
                            <span className="vc-cme-dialog-title">Context Menu Presets</span>
                            <button
                                type="button"
                                className="vc-cme-popout-btn vc-cme-popout-icon-btn"
                                onClick={() => setShowPresetsModal(false)}
                                title="Close"
                            >
                                <CloseSvg size={13} />
                            </button>
                        </div>

                        <div className="vc-cme-qe-section">
                            <div className="vc-cme-qe-label">Built-in Presets</div>
                            <div className="vc-cme-preset-list">
                                {BUILT_IN_PRESETS.map(bp => (
                                    <div key={bp.id} className="vc-cme-preset-row">
                                        <div className="vc-cme-preset-info">
                                            <div className="vc-cme-preset-title-row">
                                                <span className="vc-cme-preset-name">{bp.name}</span>
                                                <span className="vc-cme-sub-badge">Built-in</span>
                                            </div>
                                            <span className="vc-cme-preset-meta">{bp.description}</span>
                                        </div>
                                        <div className="vc-cme-preset-actions">
                                            <button
                                                type="button"
                                                className="vc-cme-action-btn vc-cme-action-primary vc-cme-preset-btn"
                                                onClick={() => requestApplyPreset(bp.id, bp.name)}
                                            >
                                                Apply
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="vc-cme-qe-section">
                            <div className="vc-cme-qe-label">Your Saved Presets ({userPresets.length})</div>
                            {userPresets.length === 0 ? (
                                <div className="vc-cme-icon-empty">
                                    No custom presets saved yet. Save your current setup below to switch back anytime.
                                </div>
                            ) : (
                                <div className="vc-cme-preset-list vc-cme-preset-list-scroll">
                                    {userPresets.map(up => {
                                        const menuCount = Object.keys(up.menus ?? {}).length;
                                        return (
                                            <div key={up.id} className="vc-cme-preset-row">
                                                <div className="vc-cme-preset-info">
                                                    <span className="vc-cme-preset-name">{up.name}</span>
                                                    <span className="vc-cme-preset-meta">
                                                        {menuCount} customized menu{menuCount === 1 ? "" : "s"}
                                                    </span>
                                                </div>
                                                <div className="vc-cme-preset-actions">
                                                    <button
                                                        type="button"
                                                        className="vc-cme-action-btn vc-cme-action-primary vc-cme-preset-btn"
                                                        onClick={() => requestApplyPreset(up.id, up.name)}
                                                    >
                                                        Apply
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="vc-cme-action-btn vc-cme-preset-btn"
                                                        onClick={() => requestOverwritePreset(up.id, up.name)}
                                                        title="Overwrite this preset with your current layout"
                                                    >
                                                        Save
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="vc-cme-popout-btn vc-cme-popout-icon-btn vc-cme-popout-danger"
                                                        onClick={() => requestDeletePreset(up.id, up.name)}
                                                        title="Delete preset"
                                                    >
                                                        <CloseSvg size={12} />
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        <form className="vc-cme-preset-create-row" onSubmit={handleSaveNewPreset}>
                            <input
                                type="text"
                                className="vc-cme-search-input"
                                placeholder="New preset name..."
                                value={newPresetName}
                                onChange={e => setNewPresetName(e.target.value)}
                            />
                            <button
                                type="submit"
                                className="vc-cme-action-btn vc-cme-action-primary"
                                disabled={!newPresetName.trim()}
                            >
                                Save Current
                            </button>
                        </form>

                        {presetStatus && (
                            <div className={`vc-cme-status-banner ${presetStatus.ok ? "vc-cme-status-ok" : "vc-cme-status-err"}`}>
                                {presetStatus.text}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {showQuickEditModal && (
                <div className="vc-cme-overlay" onClick={() => setShowQuickEditModal(false)}>
                    <div className="vc-cme-dialog vc-cme-qe-dialog" onClick={e => e.stopPropagation()}>
                        <div className="vc-cme-dialog-header">
                            <span className="vc-cme-dialog-title">Quick Edit Button Appearance</span>
                            <button
                                type="button"
                                className="vc-cme-popout-btn vc-cme-popout-icon-btn"
                                onClick={() => setShowQuickEditModal(false)}
                                title="Close"
                            >
                                <CloseSvg size={13} />
                            </button>
                        </div>

                        <div className="vc-cme-popout-hint">
                            Always pinned at the very bottom of every context menu with a separator above it when enabled in plugin settings ({showQuickEditSetting ? "Currently Enabled" : "Currently Disabled"}).
                        </div>

                        <div className="vc-cme-qe-preview-box">
                            <div className="vc-cme-qe-preview-ghost">Last Menu Option</div>
                            <div className="vc-cme-pinned-qe-sep" />
                            <div className={`vc-cme-preview-item vc-cme-preview-quickedit-static ${getColorPreviewClass(qeColor)}`}>
                                {quickEditAppearance.customIcon !== "" && (
                                    <span className="vc-cme-item-icon-btn">
                                        {renderQuickEditIconPreview(16)}
                                    </span>
                                )}
                                <span className="vc-cme-preview-label">{qeDisplayLabel}</span>
                            </div>
                        </div>

                        <div className="vc-cme-qe-section">
                            <div className="vc-cme-qe-label">Label</div>
                            <input
                                type="text"
                                className="vc-cme-search-input"
                                placeholder="Edit Context Menu..."
                                value={quickEditAppearance.label ?? ""}
                                onChange={e => setQuickEditAppearance({ label: e.target.value })}
                            />
                        </div>

                        <div className="vc-cme-qe-section">
                            <div className="vc-cme-qe-label">Color</div>
                            <div className="vc-cme-color-grid vc-cme-color-grid-wide">
                                {COLOR_OPTIONS.map(opt => {
                                    const isSelected = qeColor === opt.id;
                                    return (
                                        <button
                                            key={opt.id}
                                            type="button"
                                            className={`vc-cme-color-pill ${isSelected ? "vc-cme-color-pill-active" : ""}`}
                                            onClick={() => setQuickEditAppearance({ customColor: opt.id })}
                                        >
                                            <span className="vc-cme-color-swatch" style={{ background: opt.hex }} />
                                            <span style={{ color: opt.hex }}>{opt.label}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="vc-cme-qe-section">
                            <div className="vc-cme-qe-label">Icon</div>
                            <div className="vc-cme-icon-actions-row">
                                <button
                                    type="button"
                                    className={`vc-cme-popout-btn vc-cme-icon-mode-btn ${quickEditAppearance.customIcon === undefined ? "vc-cme-icon-mode-active" : ""}`}
                                    onClick={() => setQuickEditAppearance({ customIcon: undefined })}
                                >
                                    Default Pen
                                </button>
                                <button
                                    type="button"
                                    className={`vc-cme-popout-btn vc-cme-icon-mode-btn ${quickEditAppearance.customIcon === "" ? "vc-cme-icon-mode-active" : ""}`}
                                    onClick={() => setQuickEditAppearance({ customIcon: "" })}
                                >
                                    No Icon
                                </button>
                            </div>

                            <div className="vc-cme-icon-tabs-row">
                                <button
                                    type="button"
                                    className={`vc-cme-icon-tab ${qeIconTab === "all" ? "vc-cme-icon-tab-active" : ""}`}
                                    onClick={() => {
                                        setQeIconTab("all");
                                        setQeIconLimit(120);
                                    }}
                                >
                                    All ({mergedIcons.length})
                                </button>
                                <button
                                    type="button"
                                    className={`vc-cme-icon-tab ${qeIconTab === "scraped" ? "vc-cme-icon-tab-active" : ""}`}
                                    onClick={() => {
                                        setQeIconTab("scraped");
                                        setQeIconLimit(120);
                                    }}
                                >
                                    Scraped ({scrapedUniqueCount})
                                </button>
                            </div>

                            <input
                                type="text"
                                className="vc-cme-search-input"
                                placeholder="Search icons..."
                                value={qeIconSearch}
                                onChange={e => {
                                    setQeIconSearch(e.target.value);
                                    setQeIconLimit(120);
                                }}
                            />

                            {filteredQeIcons.length === 0 ? (
                                <div className="vc-cme-icon-empty">No matching icons.</div>
                            ) : (
                                <div className="vc-cme-icon-grid vc-cme-icon-grid-compact" onScroll={handleQeIconGridScroll}>
                                    {shownQeIcons.map(item => {
                                        const isSelected = Boolean(
                                            quickEditAppearance.customIcon &&
                                            item.allIds.has(quickEditAppearance.customIcon)
                                        );
                                        return (
                                            <button
                                                key={item.geoKey}
                                                type="button"
                                                className={`vc-cme-icon-tile ${isSelected ? "vc-cme-icon-tile-active" : ""}`}
                                                onClick={() => {
                                                    const savedId = ensureScrapedIconSaved(item.icon);
                                                    setQuickEditAppearance({ customIcon: savedId });
                                                }}
                                                title={item.displayName}
                                            >
                                                <ScrapedIconSvg icon={item.icon} size={20} />
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        <div className="vc-cme-dialog-actions">
                            <button
                                type="button"
                                className="vc-cme-action-btn"
                                disabled={!qeIsCustomized}
                                onClick={() => resetQuickEditAppearance()}
                            >
                                Reset to Default
                            </button>
                            <button
                                type="button"
                                className="vc-cme-action-btn vc-cme-action-primary"
                                onClick={() => setShowQuickEditModal(false)}
                            >
                                Done
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {showBackupModal && (
                <div className="vc-cme-overlay" onClick={() => setShowBackupModal(false)}>
                    <div className="vc-cme-dialog vc-cme-backup-dialog" onClick={e => e.stopPropagation()}>
                        <div className="vc-cme-dialog-header">
                            <span className="vc-cme-dialog-title">Import / Export Settings &amp; Scraped Data</span>
                            <button
                                type="button"
                                className="vc-cme-popout-btn vc-cme-popout-icon-btn"
                                onClick={() => setShowBackupModal(false)}
                                title="Close"
                            >
                                <CloseSvg size={13} />
                            </button>
                        </div>

                        <div className="vc-cme-icon-tabs-row">
                            <button
                                type="button"
                                className={`vc-cme-icon-tab ${backupTab === "export" ? "vc-cme-icon-tab-active" : ""}`}
                                onClick={() => setBackupTab("export")}
                            >
                                Export Backup
                            </button>
                            <button
                                type="button"
                                className={`vc-cme-icon-tab ${backupTab === "import" ? "vc-cme-icon-tab-active" : ""}`}
                                onClick={() => setBackupTab("import")}
                            >
                                Import Backup
                            </button>
                        </div>

                        {backupTab === "export" ? (
                            <div className="vc-cme-backup-body">
                                <label className="vc-cme-check-row">
                                    <input
                                        type="checkbox"
                                        checked={exportIncludeMenus}
                                        onChange={e => setExportIncludeMenus(e.target.checked)}
                                    />
                                    <span>Menu layouts, presets &amp; Quick Edit style ({Object.keys(allMenus).length} menus)</span>
                                </label>
                                <label className="vc-cme-check-row">
                                    <input
                                        type="checkbox"
                                        checked={exportIncludeIcons}
                                        onChange={e => setExportIncludeIcons(e.target.checked)}
                                    />
                                    <span>Scraped icons ({Object.keys(scrapedIcons).length} icons)</span>
                                </label>

                                {exportStatus && (
                                    <div className="vc-cme-status-banner vc-cme-status-ok">{exportStatus}</div>
                                )}

                                <div className="vc-cme-dialog-actions">
                                    <button
                                        type="button"
                                        className="vc-cme-action-btn"
                                        disabled={!exportIncludeMenus && !exportIncludeIcons}
                                        onClick={handleCopyExport}
                                    >
                                        Copy JSON
                                    </button>
                                    <button
                                        type="button"
                                        className="vc-cme-action-btn vc-cme-action-primary"
                                        disabled={!exportIncludeMenus && !exportIncludeIcons}
                                        onClick={handleDownloadExport}
                                    >
                                        Download .json
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div className="vc-cme-backup-body">
                                <input
                                    ref={importFileRef}
                                    type="file"
                                    accept=".json,application/json"
                                    className="vc-cme-hidden-file"
                                    onChange={handleImportFileChange}
                                />
                                <div className="vc-cme-import-top-row">
                                    <button
                                        type="button"
                                        className="vc-cme-action-btn"
                                        onClick={() => importFileRef.current?.click()}
                                    >
                                        Choose .json File
                                    </button>
                                    <span className="vc-cme-popout-hint">or paste JSON below</span>
                                </div>

                                <textarea
                                    className="vc-cme-json-textarea"
                                    placeholder='{"version": 1, "menus": { ... }, "icons": { ... }}'
                                    value={importJsonText}
                                    onChange={e => {
                                        setImportJsonText(e.target.value);
                                        setImportStatus(null);
                                    }}
                                    spellCheck={false}
                                />

                                <div className="vc-cme-mode-row">
                                    <label className="vc-cme-check-row">
                                        <input
                                            type="radio"
                                            name="vc-cme-import-mode"
                                            checked={importMode === "merge"}
                                            onChange={() => setImportMode("merge")}
                                        />
                                        <span>Merge (keep existing scraped data &amp; extra menus)</span>
                                    </label>
                                    <label className="vc-cme-check-row">
                                        <input
                                            type="radio"
                                            name="vc-cme-import-mode"
                                            checked={importMode === "replace"}
                                            onChange={() => setImportMode("replace")}
                                        />
                                        <span>Replace all existing data</span>
                                    </label>
                                </div>

                                {importStatus && (
                                    <div className={`vc-cme-status-banner ${importStatus.ok ? "vc-cme-status-ok" : "vc-cme-status-err"}`}>
                                        {importStatus.text}
                                    </div>
                                )}

                                <div className="vc-cme-dialog-actions">
                                    <button
                                        type="button"
                                        className="vc-cme-action-btn"
                                        onClick={() => setShowBackupModal(false)}
                                    >
                                        Close
                                    </button>
                                    <button
                                        type="button"
                                        className={`vc-cme-action-btn ${importMode === "replace" ? "vc-cme-side-danger-solid" : "vc-cme-action-primary"}`}
                                        onClick={handleImportSubmit}
                                    >
                                        {importMode === "replace" ? "Replace & Import" : "Merge & Import"}
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {confirmDialog && (
                <div className="vc-cme-overlay vc-cme-overlay-top" onClick={() => setConfirmDialog(null)}>
                    <div className="vc-cme-dialog vc-cme-confirm-dialog" onClick={e => e.stopPropagation()}>
                        <div className="vc-cme-dialog-header">
                            <span className="vc-cme-dialog-title">{confirmDialog.title}</span>
                            <button
                                type="button"
                                className="vc-cme-popout-btn vc-cme-popout-icon-btn"
                                onClick={() => setConfirmDialog(null)}
                                title="Cancel"
                            >
                                <CloseSvg size={13} />
                            </button>
                        </div>
                        <p className="vc-cme-dialog-message">{confirmDialog.message}</p>
                        <div className="vc-cme-dialog-actions">
                            <button
                                type="button"
                                className="vc-cme-action-btn"
                                onClick={() => setConfirmDialog(null)}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                className="vc-cme-action-btn vc-cme-side-danger-solid"
                                onClick={confirmDialog.onConfirm}
                            >
                                {confirmDialog.confirmLabel}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export function ContextMenuEditorSettingsLauncher() {
    const [, forceUpdate] = React.useReducer(x => x + 1, 0);
    React.useEffect(() => subscribe(forceUpdate), []);
    React.useEffect(() => {
        if (!hasRunStaticMenuDiscovery()) {
            runStaticMenuDiscovery(false);
            forceUpdate();
        }
        scrapeSettingsTabIcons();
        const t = setTimeout(() => scrapeSettingsTabIcons(), 250);
        return () => clearTimeout(t);
    }, []);

    const allMenus = getAllMenus();
    const discovered = Object.values(allMenus).filter(m => countMenuItems(m) > 0);
    const editedCount = discovered.filter(m => m.customized).length;

    return (
        <div className="vc-cme-launcher">
            <div className="vc-cme-launcher-top">
                <div>
                    <div className="vc-cme-launcher-title">Visual Context Menu Editor</div>
                    <div className="vc-cme-launcher-sub">
                        {editedCount} customized • {discovered.length} discovered
                    </div>
                </div>
                <button
                    type="button"
                    className="vc-cme-action-btn vc-cme-action-primary"
                    onClick={() => openMenuEditorModal()}
                >
                    Open Editor
                </button>
            </div>

            {discovered.length > 0 && (
                <div className="vc-cme-launcher-chips">
                    {discovered.slice(0, 8).map(m => (
                        <button
                            key={m.navId}
                            type="button"
                            className="vc-cme-launcher-chip"
                            onClick={() => openMenuEditorModal(m.navId)}
                        >
                            <span>{getMenuDisplayName(m.navId)}</span>
                            {m.customized && <span className="vc-cme-edited-dot" />}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

export function openMenuEditorModal(navId?: string) {
    openModal(modalProps => (
        <ModalRoot {...modalProps} size={ModalSize.LARGE} className="vc-cme-modal-root">
            <ContextMenuEditorUI initialNavId={navId} onClose={modalProps.onClose} />
        </ModalRoot>
    ));
}