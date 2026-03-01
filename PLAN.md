# Meal Planning Command Plan

## Goal
Add `anylist-cli` meal-planning commands so users can:

- View scheduled meal-plan events.
- Schedule a note on a specific day/meal label.
- Schedule a recipe on a specific day/meal label.
- Remove a scheduled event.

No implementation in this phase; this file defines the command/API plan.

## What Exists Today

### CLI Structure
- [`src/cli.ts`](/Users/tim/src/anylist-cli/src/cli.ts) contains all command definitions and user-facing formatting.
- [`src/client.ts`](/Users/tim/src/anylist-cli/src/client.ts) wraps raw `anylist` client calls and returns normalized plain objects.
- [`src/types.ts`](/Users/tim/src/anylist-cli/src/types.ts) defines minimal interfaces for the untyped `anylist` package and CLI JSON models.

### anylist Package APIs Relevant to Meal Planning
From `node_modules/anylist` (v`0.8.5`):

- `client.getMealPlanningCalendarEvents(refreshCache?)`
  - Loads events and also maps `event.label` and `event.recipe`.
  - Side effect: populates `client.mealPlanningCalendarEventLabels`.
- `client.createEvent(eventObject)`
  - Factory for unsaved meal-plan event objects.
- `event.save()`
  - Creates (`new-event`) or updates (`set-event-details`) event.
- `event.delete()`
  - Deletes event (`delete-event`).
- `client.getRecipes(refreshCache?)`
  - Loads all recipes for lookup before scheduling recipe events.

Important behavior from the package internals:

- Event date is encoded as `YYYY-MM-DD` (date-only, no time).
- Label CRUD methods are not exposed; only existing labels can be referenced by `labelId`.
- No built-in `getRecipeByName` or `getMealPlanningEventById`; we need local lookup helpers.
- Known bug (current `anylist` npm package): queue/undated meal-plan items (`date = null`) are constructed as `new Date()` in memory, which can incorrectly look like "scheduled today".

## Proposed Command Surface
Add a new parent command with subcommands:

- `anylist meal list`
- `anylist meal labels`
- `anylist meal add-note`
- `anylist meal add-recipe`
- `anylist meal remove`

### 1) List events
Command:

- `anylist meal list [--date <YYYY-MM-DD>] [--from <YYYY-MM-DD>] [--to <YYYY-MM-DD>] [--json]`

Behavior:

- Without filters: list all events.
- `--date`: single-day filter.
- `--from/--to`: inclusive date range filter.
- Text output grouped by date; JSON output is flat structured data.

### 2) List labels
Command:

- `anylist meal labels [--json]`

Behavior:

- Shows available meal labels (`Breakfast`, `Lunch`, etc.) including identifier and color if present.
- Enables users to choose `--label` values for create commands.

### 3) Add note event
Command:

- `anylist meal add-note --date <YYYY-MM-DD> --title <text> [--details <text>] [--label <label-or-id>] [--json]`

Behavior:

- Creates a meal-planning calendar event with text title/details.
- Optional label association via existing label name or direct label identifier.

### 4) Add recipe event
Command:

- `anylist meal add-recipe --date <YYYY-MM-DD> --recipe <name-or-id> [--label <label-or-id>] [--details <text>] [--scale <number>] [--title <text>] [--json]`

Behavior:

- Resolves recipe by exact id match or case-insensitive name match.
- Creates event with `recipeId` plus optional metadata.
- Default title: recipe name unless `--title` provided.

### 5) Remove event
Command:

- `anylist meal remove <event-id>`

Behavior:

- Finds existing event by identifier and deletes it.
- Clear not-found error when ID does not exist.

## API Mapping (Command -> anylist calls)

### `meal list`
- `getMealPlanningCalendarEvents(client, refresh = true)`
  - Underlying: `client.getMealPlanningCalendarEvents(true)`
- Filter out queue/undated events affected by upstream bug:
  - Keep events only when the UTC time portion is exactly `00:00:00.000`.
  - Practical check: `event.date instanceof Date && event.date.toISOString().endsWith("T00:00:00.000Z")`.
- Optional local filtering by `date` range.
- Return normalized `MealPlanEventInfo[]`.

### `meal labels`
- `getMealPlanningLabels(client)`
  - Call `client.getMealPlanningCalendarEvents(true)` first (ensures labels are loaded).
  - Read `client.mealPlanningCalendarEventLabels`.
  - Normalize to `MealPlanLabelInfo[]`.

### `meal add-note`
- Resolve label (`findMealLabelByNameOrId`) if `--label` passed.
- `const event = await client.createEvent({ date, title, details, labelId })`
- `await event.save()`
- Return normalized saved event payload.

### `meal add-recipe`
- `const recipes = await client.getRecipes(true)`
- Resolve recipe (`findRecipeByNameOrId`).
- Resolve label if provided.
- `const event = await client.createEvent({ date, recipeId, title, details, labelId, recipeScaleFactor })`
- `await event.save()`
- Return normalized saved event payload.

### `meal remove`
- Load events: `await client.getMealPlanningCalendarEvents(true)`
- Apply the same scheduled-event filter (UTC midnight only) before ID lookup.
- Resolve event by identifier.
- `await event.delete()`

## Planned Internal Changes

### `src/types.ts`
Add interfaces for:

- `AnyListMealPlanEvent`
- `AnyListMealPlanLabel`
- `AnyListRecipe`
- New `AnyListClient` methods/properties:
  - `getMealPlanningCalendarEvents(refreshCache?: boolean)`
  - `createEvent(event: {...})`
  - `getRecipes(refreshCache?: boolean)`
  - `mealPlanningCalendarEventLabels?: AnyListMealPlanLabel[]`
- Serializable JSON models:
  - `MealPlanEventInfo`
  - `MealPlanLabelInfo`
  - `RecipeInfo` (minimal fields needed for lookup/output)

### `src/client.ts`
Add wrappers/helpers:

- `getMealPlanEvents(client)`
- `getMealPlanLabels(client)`
- `findMealPlanEventById(events, id)`
- `findMealLabelByNameOrId(labels, value)`
- `getRecipes(client)`
- `findRecipeByNameOrId(recipes, value)`
- `addMealPlanNote(...)`
- `addMealPlanRecipe(...)`
- `removeMealPlanEvent(...)`

These follow existing conventions: keep raw package calls in `client.ts`, keep CLI formatting concerns in `cli.ts`.
`getMealPlanEvents(client)` will centralize the queue bug mitigation so all callers get the same behavior.

### `src/cli.ts`
Add new `meal` parent command and subcommands, using existing patterns for:

- Auth bootstrap via `getAuthenticatedClient()`
- Error handling + exit codes
- `--json` output behavior
- Human-readable success/error messages

## Validation and UX Rules
- Date validation: strict `YYYY-MM-DD`; invalid values return `ExitCode.InvalidUsage` (2).
- Ambiguous recipe/label name matches return a clear error and prompt using IDs.
- Queue bug mitigation: commands in this version operate on scheduled events only (UTC-midnight dates) and intentionally exclude undated queue items until first-class queue support is added.
- Not-found cases:
  - unknown recipe
  - unknown label
  - unknown event id
  return `ExitCode.Failure` (1).
- JSON output should be stable and script-friendly.

## Scope Notes
Included in first implementation:

- Event list/read
- Label list
- Create note event
- Create recipe event
- Delete event

Deferred (possible future follow-up):

- Update/edit existing event fields (without delete/recreate flow)
- Move/copy events between days
- Label management (create/update/delete), since the package does not currently expose dedicated label mutation helpers
- Recipe CRUD commands in this CLI (not required for scheduling existing recipes)
