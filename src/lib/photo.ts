import { PHOTOS } from "../customer/photos.ts";

/** The product's own picture, or the menu photo for its category when it has none. */
export function productPhoto(image: string, category: string) {
  if (image) return image;
  const name = category.toLowerCase();
  return name.includes("drink") ? PHOTOS.drink
    : name.includes("sandwich") ? PHOTOS.sandwich
    : name.includes("rice") || name.includes("chicken") ? PHOTOS.chicken
    : PHOTOS.burger;
}
