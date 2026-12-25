type SearchParams = Record<string, string | string[] | undefined>;

/** Liest einen Suchparameter und lässt nur bekannte Werte zu. */
export function oneOf<T extends string>(params: SearchParams, key: string, allowed: readonly T[], fallback: T): T {
  const value = params[key];
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}
