export function resolveVisual(item, catalog) {
  if (!item || typeof item !== 'object') {
    return { kind: 'error', code: 'MISSING_PICTURE' };
  }

  const items =
    catalog &&
    typeof catalog === 'object' &&
    catalog.items &&
    typeof catalog.items === 'object' &&
    !('src' in catalog)
      ? catalog.items
      : catalog || {};

  if (
    typeof item.artKey === 'string' &&
    item.artKey &&
    Object.prototype.hasOwnProperty.call(items, item.artKey)
  ) {
    const entry = items[item.artKey];
    const rawSrc =
      typeof entry === 'string'
        ? entry
        : entry && typeof entry === 'object'
          ? entry.src
          : null;
    if (typeof rawSrc === 'string' && rawSrc.trim()) {
      return { kind: 'image', src: rawSrc.trim() };
    }
  }

  if (typeof item.emoji === 'string' && item.emoji.trim()) {
    return { kind: 'emoji', emoji: item.emoji.trim() };
  }

  return { kind: 'error', code: 'MISSING_PICTURE' };
}
