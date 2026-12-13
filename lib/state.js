import { STUDENT_COUNT, regions, words } from '../shared/catalog.js';
const colorKeys = new Set(Object.keys(words));

export function emptyStudents() {
  return Array.from({ length: STUDENT_COUNT }, (_, index) => ({
    id: index + 1,
    colors: {},
    revision: 0,
    updatedAt: 0,
  }));
}

export function validateColors(colors) {
  if (!colors || typeof colors !== 'object' || Array.isArray(colors) || Object.getPrototypeOf(colors) !== Object.prototype) {
    return 'colors 必须是普通对象';
  }
  for (const [region, color] of Object.entries(colors)) {
    if (!Object.hasOwn(regions, region)) return `未知区域：${region}`;
    if (!colorKeys.has(color)) return `未知颜色：${color}`;
  }
  return '';
}
