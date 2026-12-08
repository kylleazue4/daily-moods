/* Decorative landing page photos from the original design (Unsplash).
   The shop's own hero picture and product photos take priority where they exist. */
const photo = (id: string, width = 1000) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${width}&q=85`;

export const PHOTOS = {
  hero: photo("1790356316623-75d958f790d5", 1800),
  burger: photo("1648775170273-dcbe48fb12a0"),
  burger2: photo("1778221489553-9730e52f46fe"),
  chicken: photo("1679279726946-a158b8bcaa23"),
  chicken2: photo("1788090485545-26c4d90f9c9f", 1800),
  sandwich: photo("1709689156424-16fe0e05b47b"),
  sandwich2: photo("1709689155464-90d6ca1e9f62"),
  drink: photo("1602748707705-d886a98bbfc0"),
};
