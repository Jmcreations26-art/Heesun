/**
 * Pure formatting helpers for future admin views.
 */
export function formatDisplayDate(isoString) {
  if (!isoString) return "—";
  const d = new Date(isoString);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en-IN");
}
