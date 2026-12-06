# context menu editor

basically discord's right click menus have like 40 options and i only ever click 5 of them so i made a visual editor for vencord to hide the junk, reorder stuff, change icons/colors, make submenus, fix quick reactions, and whatever else because why not

my website is at https://devicals.github.io/ btw go send me gimmicks now RIGHT NOW DONT COME BACK UNTIL YOU DO IT

**important: this is a Vencord userplugin so you need a local Vencord dev build to install it. if you just download the files and stare at them nothing will happen womp womp**

i originally made this for my own setup so discord stops looking like a 2007 browser toolbar but decided to throw it on github too maybe someone else hates scrolling past a billion options to find whatever they need as much as i do ¯\\\_(ツ)\_/¯


# how to install this thing

since it's a Vencord userplugin:
just. install it like any other userplugin. smh. theres a tutorial on [vencord.dev](https://docs.vencord.dev/installing/custom-plugins/).


# anyway so what does it actually do

open the editor either from the plugin settings or by clicking **Edit Context Menu...** at the bottom of any right-click menu

uhhh i forgot if edit context menu option is on by default so check the plugin settings!!!!

## auto-discovery & categories

- automatically scans Discord and your Vencord plugins for all real context menus and their options/submenus instead of waiting for you to hunt down and right-click every single thing first (which was the original version cuz i didnt care)
- auto-categorizes menus into **Messages**, **Users & Profiles**, **Channels & Threads**, **Servers & Roles**, **Voice & Video**, **Settings & App**, **Plugins**, and **Other**
- still scrapes menus live when you open them so dynamic/conditional options and icons that couldn't be seen statically get picked up too (and it never overrides your existing edits, new options just show up underneath your custom order)
- hit the little refresh button next to **Context Menus** if you install a new plugin and want to rescan

## editing a menu

- **drag & drop** options and separators to reorder them (or drag them straight into submenus)
- **hover** any option to get the floating toolbar above it:
  - change **color** (Default, Red, Orange, Yellow, Green, Blue, Purple)
  - change, add, or remove its **icon** (picks from Discord's built-in icons + icons scraped from menus & settings tabs)
  - **rename** it (or just double-click the option)
  - **insert submenu / custom reaction / separator** directly below that option
  - **remove** (hide) it — hidden stuff goes into the **Removed** drawer on the right so you can click or drag it back anytime
- **undo / redo** works with `Ctrl+Z` and `Ctrl+Y` / `Ctrl+Shift+Z` (or the buttons in the top bar)

## submenus (custom, native, and plugin)

- click **+ Submenu** (or the add-submenu-below button on any row) to group options into your own custom submenus — even nested ones
- click any **fixed** native Discord or plugin submenu (like `Vencord Buttons` etc.) to pop it open and edit the options inside it too
- **heads up:** variable/dynamic submenus whose contents change depending on context (like `App Actions`, `Roles`, `Remove Reaction`, `Invite to Server`, `Languages`, etc.) intentionally don't open for submenu editing because their items aren't fixed. you can still reorder, hide, rename, recolor, and re-icon the submenu row itself though. also some options have variables but not all variables / text that changes is supported so idk

## variables & variable buttons

if you rename an option, you can use dynamic placeholders that get filled in live when you right-click:

- `<user>` — username / nickname
- `<channel>` — `#channel-name`
- `<server>` — server name
- `<role>` — `@role-name`
- `<suggestion>`, `<selection>`, `<device>`, `<value>` — the live text of dynamic buttons

dynamic buttons like spellcheck suggestions (`<suggestion>`) and audio/video devices (`<input device>`, `<output device>`, `<video device>`) automatically collapse into a single variable entry instead of cluttering your editor with every misspelled word you've ever typed. hiding, moving, coloring, or renaming it applies to all of them live.

## quick reactions & custom reaction buttons

- click the **Quick Reactions** bar in message menus to pin any of the 4 slots to a specific emoji (leave a slot blank to keep Discord's automatic emoji)
- click **+ Reaction** (or add reaction below from the hover bar) to add a custom one-click reaction button anywhere in a message menu
- both accept regular Unicode emojis (`🔥`) or custom Discord emoji syntax (`<:name:id>` / `<a:name:id>`)

## the "Edit Context Menu..." button

- toggleable in the plugin settings (**Show Quick Edit Item**) once you're done decluttering
- when enabled, it's always pinned at the very bottom of every context menu with a single clean separator above it
- click **Quick Edit Button** in the sidebar (or click the pinned preview row at the bottom of the menu) to customize its label, color, and icon separately

## presets & backups

- **Presets** (sidebar bottom):
  - `Discord (Original)`: built-in, resets all menus and Quick Edit styling back to default
  - `Default Plus (Plugin)`: built-in, loads my decluttered and super duper awesome and colorized preset
  - save your own presets, overwrite them, switch between them, or delete them (built-in ones can't be deleted ha)
  - switching presets keeps all your discovered menus and scraped icons intact
- **Backup** (Import / Export):
  - export menus, presets, Quick Edit style, and scraped icons to a `.json` file or copy to clipboard
  - import in **Merge** mode (keeps existing scraped data & extra menus) or **Replace** mode

# credits

entirely made by i, me, and myself (error dev)

if you use this or fork it or whatever give me credit for the original work cuz i made this shit