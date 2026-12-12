# Changelog

## 1.12.7 (2026-12-12)

- Every count on an app's icon in the rail and the phone's tab bar now looks like Mail's: the Sunrise's middle step
  (Coral to Amber) with a Graphite numeral in Mono, and the same dot under the "dot" style. A plugin's page (its count
  from `api.ui.setPageBadge`, e.g. Teams, Sign, Meet) and an administrator's sidebar app carry the webmail's same badge,
  but the theme's rule reached only the built-in apps' entries, so theirs stayed the webmail's plain red. The badge's
  size and place were already the same; the person's unread count setting (count, dot, hidden) still decides whether
  and how it shows. A sidebar app's "!" or "?" (no count to give) keeps the webmail's colours. A sidebar app's count in
  the Mountain View layout's app menu takes the same look.

## 1.12.6 (2026-12-09)

- For a public release: `manifest.json` names its licence (`AGPL-3.0-only`; the extension directory shows MIT for a
  theme that names none), `skin.css` gives the Tabler Icons notice (MIT) beside the panel marks drawn from them, and
  the comments and this changelog cite public Bulwark pull requests instead of a private build. No rule changed.

## 1.12.5 (2026-12-09)

- A switch that is turned off, or that cannot be changed, shows its track and its knob again. On Settings > Add-ons a
  plugin the administrator made Required has a locked switch, and it drew as an empty pale pill: the theme's rule for a
  disabled primary button also matched the switch (its track is `bg-primary` when on) and gave it the disabled button's
  pale fill, and the webmail then faded the whole switch to half (`opacity-50`), knob and edge too. The switch is no
  longer a primary button to the theme, and a disabled switch is dimmed by its colours instead of by fading: on, a
  Neutral track with a field-coloured knob; off, the sunken field with its edge and a dimmer knob. Every state (off, on,
  disabled off, disabled on, hover, keyboard focus) keeps an edge and a knob of at least 3 : 1 against what is behind
  it, light and dark, on the page, a card, a dialog and the Settings sidebar. The off switch's edge is one step stronger: in
  light Neutral 56 (Neutral 66 was 2.7 : 1 on the Ivory Settings sidebar), in dark Neutral 66 (Neutral 56 was 2.6 : 1
  on a dialog).
- A switch on a setting the organisation locked is drawn the same way. Bulwark does not disable it: it makes the row's
  controls inert and fades them to 60 %, which took the off switch's edge to 2.3 : 1; the theme lifts that fade where
  the control is a switch and gives it the disabled colours.
- The same holds wherever the webmail draws its switch: every Settings page, a plugin's settings, the sidebar apps form.

Why: reported 2026-12-09: "on webmail Settings > Plugins, disabled toggles draw as empty pale pills with no knob
or outline".

## 1.12.4 (2026-12-08)

- The phone's bottom bar never shows a button cut at its start edge. When the bar brought the current page's button into
  view (bulwarkmail/webmail PR #2057, Bulwark's "nearest" scroll) it moved the row by whatever put that button at the end, and
  the first button on screen, badge and all, was cut (at 390 px with six plugins: 16 of its 52 px showing, on CRM,
  Teams, Meet and Sales). The row now rests only where a button starts at its start edge (`scroll-snap-type: x
  mandatory`, each button `scroll-snap-align: start`), by a finger too. Bulwark's own peek stays: it sizes the buttons
  of a row that scrolls so that whole buttons and half the next one show, half a button at the end saying there is
  more. The room after the last button is half a button (at least 10 px, as before), so the far end of the row is a
  button start too: there the last button is whole and clear of the 10 px fade, with half a button of room after it.

Why: reported 2026-12-08: "the LEFTMOST tab is cut in half at x=0, and so is its unread badge".

## 1.12.3 (2026-12-08)

- A heading that is meant to stay on one line stays on one line: the phone bar's title over a plugin page ("Open
  opportunities" at 390 px) is one line cut with an ellipsis again, before the page's action and the ⋮, instead of
  two lines (four for a 40-character title). Headings are balanced with `text-wrap-style: balance`, which only says how
  a heading that wraps breaks; the `text-wrap: balance` shorthand also turned wrapping back on and overrode Bulwark's
  `truncate` (white-space: nowrap) on every h1-h4. Seen over a plugin page's phone bar.

Why: reported 2026-12-08: "the webmail's phone bar title ... wraps to two lines instead of staying on one line
and truncating with an ellipsis".

## 1.12.2 (2026-12-07)

- The phone's bottom bar: the row ends 10 px past its last button and scrolls a button 10 px clear of its end, so the
  10 px fade at the end never lies over the last button, nor over the current one when the webmail brings it into
  view (bulwarkmail/webmail PR #2057 fixes the cut-off itself).

Why: 2026-12-07: "the webmail's bottom rail at 390 cuts off its last items".

## 1.12.1 (2026-12-04)

- A row with a menu of its own (an address book, a group, a category) is as high as every other row,
  28 px. It was taller: the three-dot button had a place of its own in the row.
- Counts stand in one column at the row's end in every row. In a row with a menu the count had moved
  in by the button's width.
- The three-dot button is drawn in the count's place while the row is pointed at or reached with the
  keyboard, and the count is not drawn meanwhile. It no longer stays drawn after a click on the row.
  (With its menu open and the pointer on the menu the button is not drawn: Bulwark does not mark the
  button as open. The rule is ready for `aria-expanded` should Bulwark set it.)
- On touch the button is always drawn at the row's end and the counts of that pane stand one button's
  width in, in one column.

Why: 2026-12-04: "the thickness and the order of the number and menu is off".

## 1.12.0 (2026-12-04)

- One line of 48 px: the webmail's top bars and panel heads (Mail, Calendar, Contacts, Files, Settings and
  the side panels) come down from 56 px to 48 px, the line the plugin shell stands on. The boot
  skeletons come down with them. Phones keep their 56 px bars; the rail stays as it is.
- Thinner controls in those bars: 24 px buttons and icon buttons, 32 px search fields. Items in a side
  pane are 28 px, as Mail's folders already were.
- Text is 13 px throughout: lists, menus, forms, settings and the reader's own text around a message
  (it was 14 px, and 16 px in places). Secondary lines stay 12 px, labels 11 px. A received message's own
  HTML keeps its sizes; a field under a finger keeps 16 px so phones do not zoom. The person's text size
  setting still scales all of it.
- Panel heads read like the head of a plugin's panel: the app's mark at 24 px (it was 20), the name at
  13 px semibold and, where Bulwark shows the account, that account under it at 11 px. Mail's head shows
  the account the same way.
- Section names follow: 0.85 of the item text as before, now 11 px, still medium weight.

Why: 2026-12-04, the unified design: "Go all-13."

## 1.11.1 (2026-12-04)

- One start line in every side pane: each section name and each top-level item starts where Contacts'
  "All" starts, 12 px in (an item's icon, a section's name). Mail's folders and section names were at
  30 px, Contacts' books, groups and categories and Calendar's calendars at 20 px, Files at 26 px.
- Only the children of a parent item step in, by one step (24 px), along the line.
- Settings' rows keep their rounded shape and start on the same line.
- `--sol-start` in skin.css is that line.

Why: 2026-12-04: "The first indent is too far in. Do you see where All in contacts starts?
That is where every section and top level menu item start."

## 1.11.0 (2026-12-03)

- Parent items: a menu item that holds items is drawn like any menu item (the item font and size, its
  icon) with a chevron after its name that is always shown, down when open and to the side when closed.
- Its children stand one step in (24 px, so a child's icon is under the parent's name) with a quiet
  line down from the parent's icon and a short elbow into each child. Items directly under a section
  header are not indented.
- Where: a shared mailbox's account in Mail (it was drawn as a section header), each account where
  several are signed in (Mail, Calendar, Contacts), the books an account shares in Contacts, Mail
  folders with folders inside, My files and Files folders with folders inside.
- An account row folds or opens with a click anywhere on it. A folder is a place: its row still opens
  it, and its arrow, now after the name, folds it.
- A Mail row's depth is read from `data-depth` where Bulwark sets it (Soluma's webmail image) and
  from Bulwark's inline indent otherwise, five levels deep.
- Two values in skin.css turn it: `--sol-nest-step`, `--sol-guide`.
- The folded folder pane's count bubbles are drawn like the rail's: the Sunrise's middle step with a
  dark numeral, instead of an ink bubble.
- Phones: the page no longer scrolls sideways when the bottom bar holds more apps than fit. The names
  hidden under the icons had been placed outside the row that scrolls, which made the page as wide as
  the whole row (a fault of 1.8.2).
- Phones: a short rule stands before Settings at the end of the bottom bar, and the scrolling icons fade
  out as they reach it.

Why: 2026-12-03, with the CRM's "Automations" as the model: "This is the pattern for menu
items that contain nested items. Parent item has always visible carrot."

## 1.10.0 (2026-12-03)

- Section headers in every side pane follow one standard (Folders, Tags, a plugin's section, My
  calendars, Address books, Groups, Categories, Favorites and the rest). At rest a header is quiet:
  its name in sentence case, no chevron, no gear. Under the pointer or with keyboard focus the row
  takes a menu item's hover fill, a small chevron appears after the name and the section's own
  buttons (gear, add) at the end of the row.
- A click anywhere on the header row folds or opens the section. A click on the gear or the add
  button does what that button does.
- A header's box is a menu item's: the same height and padding, the name on the line of the items'
  icons, and no extra space above it.
- The name is set in the menu items' own font, at 0.85 of their size (11.9 px beside 14 px, the ratio
  in the model), medium weight, quiet, no capitals and no tracking.
- On a touch screen, where nothing hovers, the chevron and the buttons are always drawn.
- The Mono capitals for section names are gone from the side panes. Settings' group names (Mail,
  Apps) take the same name style and box.
- Four values in skin.css turn it: `--sol-section-gap`, `--sol-section-chevron-rest` (a folded
  section's chevron at rest), `--sol-section-indent`, `--sol-section-font-size`.

Why: 2026-12-03, with the CRM's side panel as the model: "This should become the standard
panel section style. All section headers should have an equal gap/pad/margin that is no different
to a regular menu item." And: "the same font size from the ref image but [...] the same font as the
menu items."

## 1.9.0 (2026-12-03)

- The sign-in page is drawn like the rest: a flat ground instead of the grey wash, the form on a card
  with a hairline and no shadow, notices on one compact line with a 28 px icon.
- An account that waits for a new sign-in is one compact card: the address, "Sign in again" as the
  page's main action, and a quiet "Remove" at the end of the line (English; other languages keep
  Bulwark's wording, which now wraps instead of spilling out of the button). The server's address is
  left out while the list has one account. The button under the list is then an outline.
- Where single sign-on is the only way in, the button reads "Sign in" instead of "Sign in with SSO"
  (English only).

## 1.8.3 (2026-12-01)

- A selected entry in the account switcher (the current account, "All inboxes") keeps its selected look
  under the pointer and when pressed: it no longer takes the menu's hover tint.

## 1.8.2 (2026-12-01)

- The phone's bottom bar is drawn like the rail: the same dark ground in light and dark, quiet icons, a
  faint slab under the finger, and the current app on a slab with the Sunrise along its edge.
- It shows icons only. The names stay for screen readers. The bar is 56 px high with 44 px entries.

## 1.8.1 (2026-12-01)

- The rail and the phone's bottom bar show Bulwark's own Files icon again, untouched.
- The Files panel title is preceded by that same folder icon in the Sunrise, as in 1.7.0 and like
  Calendar, Tasks and Contacts. The Soluma Files brand mark of 1.8.0 is gone from both places.

## 1.8.0 (2026-12-01)

- One rule for the current row of every side pane: lit, the Sunrise 3 px wide along its start edge, a
  hairline around it, the name at weight 500. It now also covers the rows that kept Bulwark's plain
  tint: Contacts' address books, groups and "No category", and Files' folder tree and Trash. Mail's
  folders and tags are drawn the same way (a hairline all round, weight 500 instead of 600).
- The folded folder pane no longer marks the open folder three times (lit row, a tinted square and an
  ink bar): the lit row with the Sunrise edge is the one mark.
- The contact list is flat and square like the message list, and the open contact takes the Gold wash
  with the Sunrise edge. (The rules for floating menus had rounded its rows and greyed the open one.)
- The hover actions at the end of a message row sit on the row's own ground, also on the open message.
- The phone's bottom bar marks the current app with the Sunrise.
- Files shows Soluma Files' mark: in the rail and the phone's bottom bar instead of the folder icon, and
  before the Files panel title.
- Tasks' panel shows its mark also when Tasks has no entry of its own in the rail.
- Settings' group names (Mail, Apps) are eyebrows like every other pane's section names.

## 1.7.0 (2026-12-01)

- The side panels of Calendar, Tasks, Contacts and Files show the app's icon in the Sunrise before their
  title, the icon each has in the app rail, the way a plugin's panel shows its mark before its name.
  Mail's and Settings' panel headers have no title, so they have no mark.

## 1.6.0 (2026-11-24)

- Notices above a message (blocked images, read receipts, invitations, parcel and booking cards) share
  one compact layout: a 28 px icon, label and title on one line, actions at the end of that line.
- Attachments are one 32 px line each; in a wide reading pane the count, the files and Download all
  share a single line.
- The heading of a plugin's sidebar section matches Folders and Tags.
- "Always trust this sender" reads "Trust sender" (English only).
- Floating hover actions are smaller, and team mailbox and plugin actions in them are drawn like the
  built-in ones.

## 1.4.1 (2026-11-24)

First release in the Bulwark Extensions directory.

- Warm Paper (light) and Graphite (dark) grounds, Geist and Geist Mono type, ink actions.
- An always-dark navigation rail in both modes.
- The Sunrise gradient kept for small marks: what is current, what is unread, and Compose.
