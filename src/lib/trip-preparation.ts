export type PreparationItem = { id: string; label: string; done: boolean };
export const MAX_PREPARATION_ITEMS = 30;
export const MAX_PREPARATION_LABEL = 120;

const essentials = [
  ['documents', 'Kiểm tra giấy tờ cần mang theo'],
  ['transport', 'Thống nhất phương tiện và giờ xuất phát'],
  ['stay', 'Kiểm tra thông tin chỗ ở'],
  ['clothes', 'Chuẩn bị trang phục và đồ dùng cá nhân'],
  ['charger', 'Mang sạc và thiết bị cần dùng'],
  ['plan', 'Lưu địa chỉ và kế hoạch chuyến đi'],
] as const;
const beach = [
  ['beach-swim', 'Đồ bơi và khăn tắm'],
  ['beach-hat', 'Mũ và kính râm'],
  ['beach-bag', 'Túi bảo vệ đồ cá nhân khi đi biển'],
] as const;

export const defaultPreparation = (): PreparationItem[] =>
  essentials.map(([id, label]) => ({ id, label, done: false }));

export function parsePreparation(raw: string | null): PreparationItem[] | null {
  if (!raw || raw.length > 20_000) return null;
  try {
    const value = JSON.parse(raw);
    if (value?.version !== 1 || !Array.isArray(value.items) || value.items.length > MAX_PREPARATION_ITEMS)
      return null;
    const ids = new Set<string>();
    const items: PreparationItem[] = [];
    for (const item of value.items) {
      if (
        !item ||
        typeof item.id !== 'string' ||
        !/^[a-zA-Z0-9-]{1,60}$/.test(item.id) ||
        ids.has(item.id) ||
        typeof item.label !== 'string' ||
        !item.label.trim() ||
        item.label.length > MAX_PREPARATION_LABEL ||
        /[\r\n\u0000-\u001f\u007f]/.test(item.label) ||
        typeof item.done !== 'boolean'
      )
        return null;
      ids.add(item.id);
      items.push({ id: item.id, label: item.label.trim(), done: item.done });
    }
    return items;
  } catch {
    return null;
  }
}

export function withBeachPreparation(items: readonly PreparationItem[]): PreparationItem[] {
  const missing = beach.filter(([id]) => !items.some((item) => item.id === id));
  return [...items, ...missing.map(([id, label]) => ({ id, label, done: false }))].slice(
    0,
    MAX_PREPARATION_ITEMS,
  );
}

export function preparationText(tripName: string, items: readonly PreparationItem[]): string {
  return [
    'CHỐT KÈO · ' + tripName,
    'Danh sách chuẩn bị cá nhân',
    `Đã chuẩn bị ${items.filter((item) => item.done).length}/${items.length} việc`,
    '',
    ...items.map((item) => `[${item.done ? 'x' : ' '}] ${item.label}`),
    '',
    'Danh sách riêng của bạn, không thay thế kế hoạch chung trong phòng kèo.',
  ].join('\n');
}
