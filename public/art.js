// 숨숨집 그림들: 픽셀 고양이·강아지·숨숨집 스티커와 수채화 고양이.
const n = (k, c) => Array.from({ length: c }, (_, i) => `/art/px-${k}-${i + 1}.webp`);
export const ART = {
  cats: n('cat', 7),
  dogs: n('dog', 7),
  houses: n('house', 7),
  scenes: n('scene', 7),
  // 수채화 (가로 / 세로)
  wide: ['pillow-look', 'kitten-pillow', 'pillow-close', 'dark-cushion', 'sleep-pillow', 'paw-raise', 'paws-up', 'stretch', 'look-paw', 'roll', 'lie-side'].map((x) => `/art/wc-${x}.webp`),
  tall: ['curl', 'belly-1', 'belly-2', 'belly-tile', 'belly-floor'].map((x) => `/art/wc-${x}.webp`)
};
const st = (x) => `/art/st-${x}.webp`;
ART.cats.push(...['cat-sit', 'cat-lick', 'cat-lie', 'cat-yarn', 'cat-box', 'cat-roll'].map(st));
ART.dogs.push(...['dog-sit', 'dog-lie', 'dog-bone', 'dog-play', 'dog-sleep', 'dog-roll'].map(st));
ART.houses.push(st('house-8'));
ART.scenes.push(st('scene-8'), st('scene-9'));
ART.pairs = ['pair-peek', 'pair-eat', 'pair-back', 'cuddle', 'heads'].map(st);
ART.sleepy = ['dog-sleep', 'cuddle', 'cat-lie'].map(st);
ART.items = ['paw-pink', 'paw-brown', 'heart', 'fish', 'fishbone', 'toys', 'plant-books', 'lantern'].map(st);
// 품종별 아기 고양이·강아지 (30마리) · 테마 숨숨집 (12채)
ART.breedCats = ['cheese', 'grayw', 'calico', 'siamese', 'whitefluff', 'black', 'tabbyw', 'fold', 'tux', 'grayfluff', 'sphinx', 'tabbyg'].map((x) => `/art/pet-${x}.webp`);
ART.breedDogs = ['corgi', 'shiba', 'bichon', 'poodle', 'dachs', 'beagle', 'schnauzer', 'frenchie', 'pug', 'pom', 'papillon', 'husky', 'golden', 'westie', 'maltese', 'yorkie', 'border', 'dalmatian'].map((x) => `/art/pet-${x}.webp`);
ART.breeds = [...ART.breedCats, ...ART.breedDogs];
ART.hideouts = ['cat', 'dog', 'strawberry', 'shark', 'bear', 'night', 'tent', 'pumpkin', 'igloo', 'sakura', 'cake', 'library'].map((x) => `/art/hide-${x}.webp`);
ART.HELPER = '/art/st-cat-roll.webp'; // 도우미 숨숨이 얼굴은 늘 같게
ART.cats.push(...ART.breedCats);
ART.dogs.push(...ART.breedDogs);
ART.houses.push(...ART.hideouts);
ART.pets = [...ART.cats, ...ART.dogs];
ART.stickers = [...ART.cats, ...ART.dogs, ...ART.houses];

// 같은 글자면 늘 같은 그림 (캐릭터·대화마다 자기 스티커가 생기게)
export function hashPick(list, key) {
  let h = 2166136261;
  for (const ch of String(key || '')) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return list[(h >>> 0) % list.length];
}
export const randPick = (list) => list[Math.floor(Math.random() * list.length)];
