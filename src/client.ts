/**
 * AnyList API client wrapper
 */

// @ts-expect-error - anylist has no type definitions
import AnyList from "anylist";
import type {
  AnyListClient,
  AnyListList,
  AnyListItem,
  AnyListMealPlanEvent,
  AnyListMealPlanLabel,
  AnyListRecipe,
  ListInfo,
  ItemInfo,
  MealPlanEventInfo,
  MealPlanLabelInfo,
  RecipeInfo,
} from "./types.js";

let clientInstance: AnyListClient | null = null;

export interface AddMealPlanNoteOptions {
  date: string;
  title: string;
  details?: string;
  labelId?: string;
}

export interface AddMealPlanRecipeOptions {
  date: string;
  recipeId: string;
  title?: string;
  details?: string;
  labelId?: string;
  recipeScaleFactor?: number;
}

function toDateOnlyString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function isUtcMidnight(date: Date): boolean {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    return false;
  }
  return date.toISOString().endsWith("T00:00:00.000Z");
}

function isScheduledMealPlanEvent(
  event: AnyListMealPlanEvent
): event is AnyListMealPlanEvent & { date: Date } {
  return event.date instanceof Date && isUtcMidnight(event.date);
}

async function getScheduledMealPlanEventsRaw(
  client: AnyListClient
): Promise<Array<AnyListMealPlanEvent & { date: Date }>> {
  const events = await client.getMealPlanningCalendarEvents(true);
  return events.filter(isScheduledMealPlanEvent);
}

function normalizeMealPlanEvent(
  event: AnyListMealPlanEvent & { date: Date }
): MealPlanEventInfo {
  return {
    identifier: event.identifier,
    date: toDateOnlyString(event.date),
    title: event.title || "",
    details: event.details || "",
    labelId: event.labelId || "",
    labelName: event.label?.name || "",
    recipeId: event.recipeId || "",
    recipeName: event.recipe?.name || "",
    recipeScaleFactor:
      typeof event.recipeScaleFactor === "number" ? event.recipeScaleFactor : null,
  };
}

/**
 * Get an authenticated AnyList client
 */
export async function getClient(
  email: string,
  password: string
): Promise<AnyListClient> {
  const client = new AnyList({ email, password }) as AnyListClient;
  await client.login(false);
  clientInstance = client;
  return client;
}

/**
 * Clean up the client connection
 */
export function teardown(): void {
  if (clientInstance) {
    clientInstance.teardown();
    clientInstance = null;
  }
}

/**
 * Get all lists
 */
export async function getLists(client: AnyListClient): Promise<ListInfo[]> {
  const lists = await client.getLists();
  return lists.map((list: AnyListList) => ({
    name: list.name,
    identifier: list.identifier,
    itemCount: list.items.length,
    checkedCount: list.items.filter((i: AnyListItem) => i.checked).length,
  }));
}

/**
 * Get a list by name (case-insensitive)
 */
export async function getListByName(
  client: AnyListClient,
  name: string
): Promise<AnyListList | undefined> {
  // Ensure lists are loaded
  await client.getLists();

  // Try exact match first
  const exactMatch = client.getListByName(name);
  if (exactMatch) return exactMatch;

  // Try case-insensitive match
  const lists = await client.getLists();
  const lowerName = name.toLowerCase();
  return lists.find((l: AnyListList) => l.name.toLowerCase() === lowerName);
}

/**
 * Get items from a list
 */
export function getItems(list: AnyListList, uncheckedOnly = false): ItemInfo[] {
  let items = list.items;
  if (uncheckedOnly) {
    items = items.filter((i: AnyListItem) => !i.checked);
  }
  return items.map((item: AnyListItem) => ({
    name: item.name,
    quantity: item.quantity || "",
    checked: Boolean(item.checked), // Normalize null/undefined to false
    identifier: item.identifier,
    categoryMatchId: item.categoryMatchId || "other",
  }));
}

/**
 * Find an item by name (case-insensitive)
 */
export function findItemByName(
  list: AnyListList,
  name: string
): AnyListItem | undefined {
  // Try exact match first
  const exactMatch = list.getItemByName(name);
  if (exactMatch) return exactMatch;

  // Try case-insensitive match
  const lowerName = name.toLowerCase();
  return list.items.find(
    (i: AnyListItem) => i.name.toLowerCase() === lowerName
  );
}

/**
 * Add an item to a list
 * If item exists, it will be unchecked and updated
 */
export async function addItem(
  client: AnyListClient,
  list: AnyListList,
  name: string,
  quantity?: string,
  categoryMatchId?: string
): Promise<ItemInfo> {
  // Check if item already exists
  const existing = findItemByName(list, name);
  if (existing) {
    // Update all properties at once before saving
    let needsSave = false;

    // Uncheck it if it's checked
    if (existing.checked) {
      existing.checked = false;
      needsSave = true;
    }
    // Update quantity if provided
    if (quantity) {
      existing.quantity = quantity;
      needsSave = true;
    }
    // Update category if provided
    if (categoryMatchId) {
      existing.categoryMatchId = categoryMatchId;
      needsSave = true;
    }

    // Save once with all changes
    if (needsSave) {
      await existing.save();
    }

    return {
      name: existing.name,
      quantity: existing.quantity || "",
      checked: existing.checked,
      identifier: existing.identifier,
      categoryMatchId: existing.categoryMatchId || "other",
    };
  }

  // Create new item
  const options: { name: string; quantity?: string; categoryMatchId?: string } =
    { name };
  if (quantity) {
    options.quantity = quantity;
  }
  if (categoryMatchId) {
    options.categoryMatchId = categoryMatchId;
  }
  const item = client.createItem(options);
  const added = await list.addItem(item);
  return {
    name: added.name,
    quantity: added.quantity || "",
    checked: added.checked,
    identifier: added.identifier,
    categoryMatchId: added.categoryMatchId || "other",
  };
}

/**
 * Check an item (mark as done)
 */
export async function checkItem(
  list: AnyListList,
  name: string
): Promise<ItemInfo | null> {
  const item = findItemByName(list, name);
  if (!item) return null;

  item.checked = true;
  await item.save();
  return {
    name: item.name,
    quantity: item.quantity || "",
    checked: item.checked,
    identifier: item.identifier,
    categoryMatchId: item.categoryMatchId || "other",
  };
}

/**
 * Uncheck an item
 */
export async function uncheckItem(
  list: AnyListList,
  name: string
): Promise<ItemInfo | null> {
  const item = findItemByName(list, name);
  if (!item) return null;

  item.checked = false;
  await item.save();
  return {
    name: item.name,
    quantity: item.quantity || "",
    checked: item.checked,
    identifier: item.identifier,
    categoryMatchId: item.categoryMatchId || "other",
  };
}

/**
 * Remove an item from a list
 */
export async function removeItem(
  list: AnyListList,
  name: string
): Promise<boolean> {
  const item = findItemByName(list, name);
  if (!item) return false;

  await list.removeItem(item);
  return true;
}

/**
 * Clear all checked items from a list
 */
export async function clearChecked(list: AnyListList): Promise<number> {
  const checkedItems = list.items.filter((i: AnyListItem) => i.checked);
  let count = 0;

  for (const item of checkedItems) {
    await list.removeItem(item);
    count++;
  }

  return count;
}

/**
 * Get scheduled meal plan events.
 * Excludes queue/undated items affected by anylist date bug.
 */
export async function getMealPlanEvents(
  client: AnyListClient
): Promise<MealPlanEventInfo[]> {
  const events = await getScheduledMealPlanEventsRaw(client);
  return events.map(normalizeMealPlanEvent);
}

/**
 * Find a meal plan event by identifier.
 */
export function findMealPlanEventById<T extends AnyListMealPlanEvent>(
  events: T[],
  identifier: string
): T | undefined {
  return events.find((event) => event.identifier === identifier);
}

/**
 * Get all meal plan labels.
 */
export async function getMealPlanLabels(
  client: AnyListClient
): Promise<MealPlanLabelInfo[]> {
  // Labels are populated as a side effect of loading events.
  await client.getMealPlanningCalendarEvents(true);
  const labels = client.mealPlanningCalendarEventLabels ?? [];

  return labels
    .map((label: AnyListMealPlanLabel) => ({
      identifier: label.identifier,
      name: label.name,
      hexColor: label.hexColor || "",
      sortIndex: typeof label.sortIndex === "number" ? label.sortIndex : null,
    }))
    .sort((a, b) => {
      const aSort = a.sortIndex ?? Number.MAX_SAFE_INTEGER;
      const bSort = b.sortIndex ?? Number.MAX_SAFE_INTEGER;
      if (aSort !== bSort) return aSort - bSort;
      return a.name.localeCompare(b.name);
    });
}

/**
 * Find meal plan labels by identifier or case-insensitive name.
 */
export function findMealLabelsByNameOrId(
  labels: MealPlanLabelInfo[],
  value: string
): MealPlanLabelInfo[] {
  const idMatch = labels.find((label) => label.identifier === value);
  if (idMatch) {
    return [idMatch];
  }

  const lower = value.toLowerCase();
  return labels.filter((label) => label.name.toLowerCase() === lower);
}

/**
 * Get recipes from account.
 */
export async function getRecipes(client: AnyListClient): Promise<RecipeInfo[]> {
  const recipes = await client.getRecipes(true);
  return recipes.map((recipe: AnyListRecipe) => ({
    identifier: recipe.identifier,
    name: recipe.name,
  }));
}

/**
 * Find recipes by identifier or case-insensitive name.
 */
export function findRecipesByNameOrId(
  recipes: RecipeInfo[],
  value: string
): RecipeInfo[] {
  const idMatch = recipes.find((recipe) => recipe.identifier === value);
  if (idMatch) {
    return [idMatch];
  }

  const lower = value.toLowerCase();
  return recipes.filter((recipe) => recipe.name.toLowerCase() === lower);
}

/**
 * Add a note meal plan event.
 */
export async function addMealPlanNote(
  client: AnyListClient,
  options: AddMealPlanNoteOptions
): Promise<MealPlanEventInfo> {
  const event = await client.createEvent({
    date: options.date,
    title: options.title,
    details: options.details,
    labelId: options.labelId,
  });
  await event.save();

  const date =
    event.date instanceof Date && !Number.isNaN(event.date.getTime())
      ? event.date
      : new Date(`${options.date}T00:00:00.000Z`);

  return normalizeMealPlanEvent({
    ...event,
    date,
  });
}

/**
 * Add a recipe meal plan event.
 */
export async function addMealPlanRecipe(
  client: AnyListClient,
  options: AddMealPlanRecipeOptions
): Promise<MealPlanEventInfo> {
  const event = await client.createEvent({
    date: options.date,
    recipeId: options.recipeId,
    title: options.title,
    details: options.details,
    labelId: options.labelId,
    recipeScaleFactor: options.recipeScaleFactor,
  });
  await event.save();

  // Refresh events so recipe/label expansions are populated for output.
  const events = await getScheduledMealPlanEventsRaw(client);
  const saved = findMealPlanEventById(events, event.identifier);

  if (!saved || !(saved.date instanceof Date)) {
    const date = new Date(`${options.date}T00:00:00.000Z`);
    return normalizeMealPlanEvent({
      ...event,
      date,
    });
  }

  return normalizeMealPlanEvent(saved);
}

/**
 * Remove a scheduled meal plan event by identifier.
 */
export async function removeMealPlanEvent(
  client: AnyListClient,
  eventId: string
): Promise<boolean> {
  const events = await getScheduledMealPlanEventsRaw(client);
  const event = findMealPlanEventById(events, eventId);
  if (!event) {
    return false;
  }

  await event.delete();
  return true;
}
