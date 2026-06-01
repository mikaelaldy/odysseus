# Pugmode MVP Design

## Summary

Pugmode adds an optional pixel/flat pug companion to the Odysseus UI. The companion is a small, always-visible bottom-right overlay that stays generic in behavior, remains off by default, and can be enabled per user from `Settings > Appearance > Pugmode (beta)`.

The MVP is intentionally narrow:

- one self-contained frontend overlay module
- one inline SVG mascot
- one per-user preference flag
- one small set of idle and event-driven animations

This is not a chat feature, assistant surface, or content-aware agent. It is a decorative ambient companion with a tight behavioral budget.

## Goals

- Add a distinct, playful UI mode that fits Odysseus's existing personality.
- Keep the implementation isolated from theme logic and the main app flow.
- Make the feature easy to disable, remove, and iterate on.
- Ensure the mascot feels alive without becoming noisy or obstructive.

## Non-Goals

- No content-aware reactions based on prompt text, email contents, or model output.
- No draggable pet, free-roaming movement, or docking logic.
- No speech bubbles, helper tips, onboarding, or assistant actions.
- No multi-frame asset pack, sprite sheet, or canvas renderer.
- No server-side business logic beyond saving the preference.

## User Experience

When enabled, a small pixel/flat pug appears as a fixed overlay in the bottom-right corner of the main app UI. It remains visible while the user works, with subtle idle animation:

- periodic blink
- low-amplitude tail wag
- tiny bounce on selected app events

The companion does not block normal app usage. It should stay visually present but peripheral. On mobile, it should scale down and shift inward enough to avoid colliding with browser UI, compose controls, and bottom-sheet gestures.

Pugmode is disabled by default. Users enable or disable it from `Settings > Appearance > Pugmode (beta)`, and the choice persists through the existing per-user preferences API.

## Behavior

### Idle state

The mascot loops through light ambient motion while enabled:

- blink at semi-random intervals
- small tail wag loop
- no continuous bobbing that draws too much attention

The idle loop should be CSS-driven and cheap to run.

### Event reactions

The mascot performs a tiny bounce when any of these events occur:

- user sends a message
- user saves a setting
- user completes a task
- user opens a major panel
- user closes a major panel

The bounce must be throttled so rapid bursts of events do not create constant motion. If several triggers fire in quick succession, they collapse into one bounce.

### Visibility and defaults

- Default state: off
- Scope: per user
- Persistence: existing `/api/prefs/{key}` storage
- Control surface: `Settings > Appearance` only

## Visual Design

### Rendering

The pug is rendered as inline SVG embedded by the overlay module. The SVG should be structured into simple addressable parts so animation can target them cleanly:

- body/head container
- eyes
- tail
- optional ears

The SVG should be simple, flat, and readable at small sizes. It should not depend on raster assets.

### Placement

- Desktop default: fixed bottom-right overlay
- Mobile default: fixed bottom-right overlay with reduced size and larger safe-area offset

The overlay must not cover:

- the send button area
- common bottom controls on mobile
- modal close buttons
- panel resize handles

### Motion

Animations should be CSS-first:

- blink via eye group scale or opacity
- tail wag via transform rotation on a tail pivot
- bounce via short translateY animation on the mascot root

Motion should respect reduced-motion preferences. Under `prefers-reduced-motion: reduce`, the mascot remains visible but disables idle animation and uses either no bounce or a very minimal opacity/pulse change.

## Architecture

### Frontend module

Add a dedicated module, for example `static/js/pugmode.js`, responsible for:

- reading and writing the Pugmode preference
- injecting or removing the overlay
- rendering the inline SVG
- managing idle timers and CSS state classes
- subscribing to app-level events that trigger bounce reactions

This module should expose a narrow API such as:

- `initPugmode()`
- `setEnabled(boolean)`
- `isEnabled()`
- `triggerReaction(name)`

### App integration

Load the module from the main app entry path and initialize it once after the base UI is ready. The module should not own unrelated startup logic.

App events should reach Pugmode through a lightweight event mechanism instead of direct cross-module entanglement. For MVP, the cleanest approach is DOM custom events fired on `window`, for example:

- `odysseus:pugmode:bounce`
- or a more general `odysseus:ui:event` with a small event type payload

Modules that already handle the relevant actions can dispatch those events after success paths complete.

### Settings integration

Add a `Pugmode (beta)` toggle in `Settings > Appearance`. The settings module should:

- load the current pref value
- render the toggle state
- save on change through `/api/prefs/pugmode_enabled`
- notify the overlay module immediately so the UI updates live

### Preference storage

Use the existing per-user preferences routes in [prefs_routes.py](C:\side projects\odysseus\routes\prefs_routes.py). Add one key:

- `pugmode_enabled: boolean`

No schema migration is required because the prefs store is key/value JSON and missing keys can default to `false`.

## Implementation Steps

1. Create the self-contained `pugmode.js` module.
2. Add the fixed overlay container and inline SVG render path.
3. Add CSS for layout, sizing, blink, tail wag, bounce, and reduced-motion behavior.
4. Add the `Pugmode (beta)` toggle to `Settings > Appearance`.
5. Persist the toggle through `/api/prefs/pugmode_enabled`.
6. Initialize the module from the app startup path.
7. Dispatch bounce events from:
   - chat send success path
   - settings save success path
   - task completion success path
   - major panel open/close paths
8. Verify desktop and mobile placement against the existing UI.

## File Plan

Expected touch points:

- `static/js/pugmode.js`
- `static/style.css`
- `static/index.html`
- `static/js/settings.js`
- `static/app.js` or `static/js/init.js`, depending on current startup ownership
- small event hook points in chat, settings, tasks, and panel management modules

The exact event hook files should be chosen by the current code paths that already own those successful actions, not by duplicating logic elsewhere.

## Error Handling

- If prefs load fails, default to disabled.
- If prefs save fails, keep the toggle UI honest and show an existing toast/error pattern.
- If the SVG or overlay mount fails, fail closed with no companion and no app regression.
- If an event fires before the module is initialized, ignore it.

## Testing

### Manual

- Enable and disable Pugmode from `Settings > Appearance`.
- Reload and confirm the preference persists per user.
- Verify desktop placement in the main chat view and while panels/modals are open.
- Verify mobile placement does not interfere with input controls or gestures.
- Confirm bounce triggers for:
  - send message
  - save setting
  - complete task
  - open panel
  - close panel
- Confirm reduced-motion behavior.

### Automated

Add focused frontend regression coverage where practical:

- settings toggle persists and reflects the stored pref
- overlay appears only when enabled
- bounce class/state is applied when the module receives the event

The MVP does not need a heavy animation test harness. Presence, preference persistence, and event wiring are the important checks.

## Risks

### UI collision risk

Bottom-right placement can conflict with mobile controls or existing floating UI. This must be checked against real app layouts before shipping.

### Event fan-out risk

If bounce hooks are scattered ad hoc across modules, the feature will become fragile. The implementation should standardize on one small event contract.

### Animation noise risk

Too much motion will make the feature feel cheap. The idle loop and bounce amplitude need to stay restrained.

## Open Decisions Resolved

- Companion type: generic companion, MVP first
- Visibility: always visible when enabled
- Position: bottom-right
- Style: pixel/flat UI mascot
- Animation set: blink, tail wag, bounce
- Reaction triggers: send message, save setting, complete task, open/close panels
- Persistence: per-user existing prefs
- Module boundary: self-contained overlay module
- Default state: off
- Rendering: inline SVG
- Settings location: `Settings > Appearance > Pugmode (beta)`

## Acceptance Criteria

- A user can enable `Pugmode (beta)` from `Settings > Appearance`.
- The preference persists per user across reloads.
- When enabled, a bottom-right pug overlay appears throughout the app.
- The pug idles with blink and tail wag.
- The pug performs a tiny bounce on the selected app events.
- The overlay does not materially obstruct the UI on desktop or mobile.
- Reduced-motion users are not forced into continuous animation.
