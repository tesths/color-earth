export const STUDENT_COUNT = 10;
export const words = Object.fromEntries([
  ['red', '红色', '#e9564f'], ['orange', '橙色', '#ed873e'], ['yellow', '黄色', '#edbd37'],
  ['green', '绿色', '#50a256'], ['blue', '蓝色', '#398cc5'], ['purple', '紫色', '#9466c8'],
  ['pink', '粉色', '#e482ad'], ['brown', '棕色', '#9c6d4e'], ['white', '白色', '#faf8ed'],
].map(([key, label, color]) => [key, { key, label, color }]));

export const regions = {
  ocean: { label: '海洋', word: 'blue', tint: '#229ddd' },
  land: { label: '草地', word: 'green', tint: '#88c953' },
  sand: { label: '沙滩', word: 'yellow', tint: '#e9c477' },
  river: { label: '河流', word: 'blue', tint: '#37b5dc' },
  mountain: { label: '山体', word: 'brown', tint: '#a37150' },
  snow: { label: '雪顶', word: 'white', tint: '#fff9e8' },
  trees: { label: '树冠', word: 'green', tint: '#269859' },
  trunks: { label: '树干', word: 'brown', tint: '#8f593c' },
  redFlowers: { label: '红花圃', word: 'red', tint: '#ef5d4d' },
  pinkFlowers: { label: '背面花圃', word: 'pink', tint: '#ef79ad' },
  purpleFlowers: { label: '紫花圃', word: 'purple', tint: '#9b6bd3' },
  sun: { label: '太阳', word: 'orange', tint: '#ffb44f' },
  cloud: { label: '云朵', word: 'white', tint: '#f4fbff' },
  schoolRoof: { label: '学校屋顶', word: 'red', tint: '#cf5742' },
  schoolWalls: { label: '学校墙壁', word: 'yellow', tint: '#edbb68' },
  boatSail: { label: '船帆', word: 'white', tint: '#fff9e8' },
  boatHull: { label: '船身', word: 'red', tint: '#d95c56' },
  mushroomCaps: { label: '蘑菇伞盖', word: 'pink', tint: '#dc78a0' },
  mushroomStems: { label: '蘑菇柄', word: 'white', tint: '#f5e7cc' },
  pond: { label: '池塘', word: 'blue', tint: '#44b3c8' },
  duck: { label: '小鸭', word: 'yellow', tint: '#f6c34b' },
  duckBill: { label: '鸭嘴', word: 'orange', tint: '#ed823e' },
  windmillTower: { label: '风车塔身', word: 'brown', tint: '#b98a65' },
  windmillBlades: { label: '风车叶片', word: 'purple', tint: '#936dce' },
  apple: { label: '苹果', word: 'red', tint: '#ea5b4d' },
  appleLeaf: { label: '苹果叶子', word: 'green', tint: '#579346' },
  pumpkin: { label: '南瓜', word: 'orange', tint: '#ee953e' },
  pumpkinStem: { label: '南瓜柄', word: 'green', tint: '#598147' },
  cactus: { label: '仙人掌', word: 'green', tint: '#448e54' },
  flower: { label: '花瓣', word: 'pink', tint: '#ed85ad' },
  flowerCenter: { label: '花心', word: 'yellow', tint: '#f2c953' },
  pot: { label: '花盆', word: 'brown', tint: '#aa7151' },
  fish: { label: '小鱼', word: 'blue', tint: '#409acf' },
  fishFin: { label: '鱼鳍', word: 'orange', tint: '#ef9951' },
};

export const rainbowBands = {
  red: { tint: '#fa485e', label: '彩虹第一道' },
  orange: { tint: '#ff902f', label: '彩虹第二道' },
  yellow: { tint: '#ffdf36', label: '彩虹第三道' },
  green: { tint: '#32cd85', label: '彩虹第四道' },
  blue: { tint: '#3795fa', label: '彩虹第五道' },
  purple: { tint: '#a06beb', label: '彩虹第六道' },
};
for (const [word, { tint }] of Object.entries(rainbowBands)) {
  regions[`rainbow-${word}`] = { label: '彩虹', word, tint };
}
