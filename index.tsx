import "./styles.css";

import {
    addGlobalContextMenuPatch,
    GlobalContextMenuPatchCallback,
    removeGlobalContextMenuPatch,
} from "@api/ContextMenu";
import { definePluginSettings } from "@api/Settings";
import definePlugin, { OptionType } from "@utils/types";

import { ContextMenuEditorSettingsLauncher } from "./EditorUI";
import { createContextMenuPatch, scheduleBackgroundMenuDiscovery, startSettingsIconScraper } from "./patcher";
import { bindStorage } from "./store";

const settings = definePluginSettings({
    showQuickEditItem: {
        type: OptionType.BOOLEAN,
        description: "Show an 'Edit Context Menu...' button at the bottom of right-click menus for fast editing (turn off once you're done decluttering)",
        default: true,
    },
    menusJson: {
        type: OptionType.STRING,
        description: "Serialized context menu layouts",
        default: "{}",
        hidden: true,
    },
    iconsJson: {
        type: OptionType.STRING,
        description: "Scraped context menu icons",
        default: "{}",
        hidden: true,
    },
    quickEditJson: {
        type: OptionType.STRING,
        description: "Quick Edit button custom appearance",
        default: "{}",
        hidden: true,
    },
    presetsJson: {
        type: OptionType.STRING,
        description: "Saved user presets",
        default: "[]",
        hidden: true,
    },
    editor: {
        type: OptionType.COMPONENT,
        component: () => <ContextMenuEditorSettingsLauncher />,
    },
});

bindStorage(
    () => settings.store.menusJson ?? "{}",
    val => {
        settings.store.menusJson = val;
    },
    () => settings.store.iconsJson ?? "{}",
    val => {
        settings.store.iconsJson = val;
    },
    () => settings.store.quickEditJson ?? "{}",
    val => {
        settings.store.quickEditJson = val;
    },
    () => Boolean(settings.store.showQuickEditItem),
    () => settings.store.presetsJson ?? "[]",
    val => {
        settings.store.presetsJson = val;
    }
);

let activePatch: GlobalContextMenuPatchCallback | null = null;
let reorderTimer: ReturnType<typeof setTimeout> | null = null;
let stopSettingsScraper: (() => void) | null = null;
let stopBackgroundDiscovery: (() => void) | null = null;

export default definePlugin({
    name: "ContextMenuEditor",
    description: "Declutter Discord's context menus visually: auto-discover menus and submenus, hide, restore, rename, edit icons and quick reactions, group into submenus, add custom reaction buttons, reorder options and separators, manage presets, import/export backups, or reset menus.",
    authors: [{ name: "Custom Userplugin", id: 0n }],
    settings,

    start() {
        activePatch = createContextMenuPatch(() => Boolean(settings.store.showQuickEditItem));
        addGlobalContextMenuPatch(activePatch);
        stopSettingsScraper = startSettingsIconScraper();
        stopBackgroundDiscovery = scheduleBackgroundMenuDiscovery();

        reorderTimer = setTimeout(() => {
            reorderTimer = null;
            if (!activePatch) return;
            removeGlobalContextMenuPatch(activePatch);
            addGlobalContextMenuPatch(activePatch);
        }, 0);
    },

    stop() {
        if (reorderTimer) {
            clearTimeout(reorderTimer);
            reorderTimer = null;
        }
        if (stopBackgroundDiscovery) {
            stopBackgroundDiscovery();
            stopBackgroundDiscovery = null;
        }
        if (stopSettingsScraper) {
            stopSettingsScraper();
            stopSettingsScraper = null;
        }
        if (activePatch) {
            removeGlobalContextMenuPatch(activePatch);
            activePatch = null;
        }
    },
});