export function componentDisplayName(item) {
  if (item == null) return '';
  if (typeof item === 'string') return item;
  const label = item.label ?? item.name ?? '';
  return String(label);
}
