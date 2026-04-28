import type { RawMenuListing } from "./types.js";

const BASE_SIMULATED_LISTINGS: RawMenuListing[] = [
  {
    platform: "dutchie",
    source_listing_url: "https://dutchie.com/embedded-menu/the-thc-shop-rosedale/product/nanticoke-pineapple-runtz-pre-roll-pk-0-5g-x-5",
    store_name: "The THC Shop - Rosedale",
    city: "rosedale",
    state: "NY",
    price: 34,
    scraped_at: "2026-04-15T04:11:52.184629+00:00",
    product_title: "Nanticoke Pineapple Runtz Pre Roll Pk 0.5g x 5 Indica Hybrid THC 26 Weedy Wednesday",
    brand_hint: "nanticoke",
  },
  {
    platform: "dutchie",
    source_listing_url: "https://dutchie.com/embedded-menu/green-garden-heights/product/nanticoke-pineapple-runtz-pre-roll-pk-0-5g-x-5",
    store_name: "Green Garden Heights",
    city: "brooklyn",
    state: "NY",
    price: 31,
    scraped_at: "2026-04-16T01:11:52.184629+00:00",
    product_title: "Nanticoke Pineapple Runtz Pre Roll Pk 0.5g x 5",
    brand_hint: "nanticoke",
  },
  {
    platform: "dutchie",
    source_listing_url: "https://dutchie.com/embedded-menu/Ganja-Palace-Dispensary/product/cannabals-forbidden-fruit-aio-vape-1g",
    store_name: "Ganja Palace Dispensary",
    city: "johnstown",
    state: "NY",
    price: 48.67,
    scraped_at: "2026-04-15T02:05:20.082369+00:00",
    product_title: "Cannabals Forbidden Fruit AIO Vape 1g Indica THC 88 CBD 0.97",
    brand_hint: "cannabals",
  },
  {
    platform: "dutchie",
    source_listing_url: "https://dutchie.com/embedded-menu/king-of-budz-walden/product/jetty-1g-live-rosin-disposable-galletas-og",
    store_name: "King of Budz - Cheektowaga",
    city: "buffalo",
    state: "NY",
    price: 120,
    scraped_at: "2026-04-15T02:52:22.647763+00:00",
    product_title: "Jetty 1g Live Rosin Disposable Galletas OG THC 73.9 CBD 3.97 Terps 5.21",
    brand_hint: "jetty extracts",
  },
  {
    platform: "dutchie",
    source_listing_url: "https://dutchie.com/embedded-menu/sanat-cards-and-gifts/product/stiiizy-40-s-blue-dream-premium-infused-pre-rolls-5pk-x-0-5g-2-5g",
    store_name: "Green Flower Wellness - Bayside",
    city: "oakland gardens",
    state: "NY",
    price: 44.25,
    scraped_at: "2026-04-15T03:37:36.534667+00:00",
    product_title: "Stiiizy Blue Dream Premium Infused Pre Rolls 5pk x 0.5g 2.5g Sativa THC 34.07 Terps 4.14",
    brand_hint: "stiiizy",
  },
  {
    platform: "dutchie",
    source_listing_url: "https://dutchie.com/embedded-menu/leafy-peaks/product/left-coast-lil-leftys-5pk-infused-pre-rolls-berry-gelato-sativa-n28",
    store_name: "Leafy Peaks",
    city: "waterford",
    state: "NY",
    price: 50,
    scraped_at: "2026-04-14T03:07:25.993837+00:00",
    product_title: "Left Coast Lil Leftys 5pk Infused Pre Rolls Berry Gelato Sativa",
    brand_hint: "left coast",
  },
  {
    platform: "dutchie",
    source_listing_url: "https://dutchie.com/embedded-menu/fresh-harbor/product/left-coast-lil-leftys-5pk-infused-pre-rolls-berry-gelato-sativa",
    store_name: "Fresh Harbor",
    city: "bronx",
    state: "NY",
    price: 47,
    scraped_at: "2026-04-16T03:07:25.993837+00:00",
    product_title: "Left Coast Lil Leftys 5pk Infused Pre Rolls Berry Gelato Sativa",
    brand_hint: "left coast",
  },
  {
    platform: "dutchie",
    source_listing_url: "https://dutchie.com/embedded-menu/example-operator/product/ultra-spark-unknown-item",
    store_name: "Example Operator",
    city: "queens",
    state: "NY",
    price: 0,
    scraped_at: "2026-04-16T06:00:00.000000+00:00",
    product_title: "Ultra Spark Unknown Item xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
    brand_hint: "ultra spark",
  },
];

export const SIMULATED_DATA_MULTIPLIER = 100;

function shiftIsoTimestamp(iso: string, days: number): string {
  const shifted = new Date(iso);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString();
}

function replicateListings(base: RawMenuListing[], multiplier: number): RawMenuListing[] {
  const output: RawMenuListing[] = [];
  for (let batch = 0; batch < multiplier; batch += 1) {
    for (const listing of base) {
      output.push({
        ...listing,
        source_listing_url: `${listing.source_listing_url}?snapshot=${batch + 1}`,
        scraped_at: shiftIsoTimestamp(listing.scraped_at, batch),
      });
    }
  }
  return output;
}

export const simulatedListings: RawMenuListing[] = replicateListings(BASE_SIMULATED_LISTINGS, SIMULATED_DATA_MULTIPLIER);

