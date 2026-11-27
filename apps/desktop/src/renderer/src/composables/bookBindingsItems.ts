import type { BookBindingsPickerItem } from "../components/bookBindingsTypes";
import { bindingsT } from "../components/bookBindingsLabels";

/** Missing references remain removable; the catalog supplies metadata only. */
export function bindingPickerItems(
  candidates: readonly BookBindingsPickerItem[],
  selected: readonly string[],
  query: string
): BookBindingsPickerItem[] {
  const known = new Set(candidates.map(({ id }) => id));
  const missing: BookBindingsPickerItem[] = selected
    .filter((id) => !known.has(id))
    .map((id) => ({
      id,
      title: id,
      meta: bindingsT("unavailable"),
      missing: true
    }));
  const search = query.trim().toLocaleLowerCase();
  return [...candidates, ...missing]
    .filter((item) =>
      `${item.title} ${item.meta ?? ""} ${item.tag ?? ""}`
        .toLocaleLowerCase()
        .includes(search)
    )
    .sort(
      (a, b) =>
        Number(selected.includes(b.id)) - Number(selected.includes(a.id))
    );
}
