/**
 * Type definitions for the anylist library
 */

export interface AnyListItem {
  name: string;
  quantity: string;
  checked: boolean;
  identifier: string;
  categoryMatchId: string;
  save(): Promise<void>;
}

export interface AnyListList {
  name: string;
  identifier: string;
  items: AnyListItem[];
  addItem(item: AnyListItem): Promise<AnyListItem>;
  removeItem(item: AnyListItem): Promise<void>;
  getItemByName(name: string): AnyListItem | undefined;
}

export interface AnyListMealPlanLabel {
  identifier: string;
  calendarId: string;
  hexColor?: string;
  logicalTimestamp?: number;
  name: string;
  sortIndex?: number;
}

export interface AnyListRecipe {
  identifier: string;
  name: string;
}

export interface AnyListMealPlanEvent {
  identifier: string;
  date: Date | null | undefined;
  title?: string;
  details?: string;
  labelId?: string;
  label?: AnyListMealPlanLabel | null;
  recipeId?: string;
  recipe?: AnyListRecipe | null;
  recipeScaleFactor?: number;
  save(): Promise<void>;
  delete(): Promise<void>;
}

export interface AnyListClient {
  login(connectWebSocket?: boolean): Promise<void>;
  teardown(): void;
  getLists(): Promise<AnyListList[]>;
  getListByName(name: string): AnyListList | undefined;
  createItem(options: {
    name: string;
    quantity?: string;
    categoryMatchId?: string;
  }): AnyListItem;
  getMealPlanningCalendarEvents(
    refreshCache?: boolean
  ): Promise<AnyListMealPlanEvent[]>;
  createEvent(options: {
    date: string | Date | null;
    title?: string;
    details?: string;
    labelId?: string;
    recipeId?: string;
    recipeScaleFactor?: number;
  }): Promise<AnyListMealPlanEvent>;
  getRecipes(refreshCache?: boolean): Promise<AnyListRecipe[]>;
  mealPlanningCalendarEventLabels?: AnyListMealPlanLabel[];
}

/**
 * Serializable list info for JSON output
 */
export interface ListInfo {
  name: string;
  identifier: string;
  itemCount: number;
  checkedCount: number;
}

/**
 * Serializable item info for JSON output
 */
export interface ItemInfo {
  name: string;
  quantity: string;
  checked: boolean;
  identifier: string;
  categoryMatchId: string;
}

/**
 * Serializable meal plan event info for JSON output
 */
export interface MealPlanEventInfo {
  identifier: string;
  date: string;
  title: string;
  details: string;
  labelId: string;
  labelName: string;
  recipeId: string;
  recipeName: string;
  recipeScaleFactor: number | null;
}

/**
 * Serializable meal plan label info for JSON output
 */
export interface MealPlanLabelInfo {
  identifier: string;
  name: string;
  hexColor: string;
  sortIndex: number | null;
}

/**
 * Serializable recipe info for lookups/output
 */
export interface RecipeInfo {
  identifier: string;
  name: string;
}

/**
 * Common category IDs used by AnyList
 * Maps friendly names to AnyList's internal category IDs
 */
export const ANYLIST_CATEGORIES = {
  produce: "produce",
  meat: "meat-seafood",
  seafood: "meat-seafood",
  dairy: "dairy",
  bakery: "bakery-bread",
  bread: "bakery-bread",
  frozen: "frozen",
  canned: "canned-goods",
  condiments: "condiments",
  beverages: "beverages",
  snacks: "snacks",
  pasta: "pasta-rice",
  rice: "pasta-rice",
  cereal: "breakfast",
  breakfast: "breakfast",
  baking: "baking",
  spices: "spices-seasonings",
  seasonings: "spices-seasonings",
  household: "household",
  "personal care": "personal-care",
  other: "other",
} as const;

export type CategoryName = keyof typeof ANYLIST_CATEGORIES;

/**
 * Exit codes following CLI conventions
 */
export const ExitCode = {
  Success: 0,
  Failure: 1,
  InvalidUsage: 2,
  AuthFailure: 3,
} as const;
