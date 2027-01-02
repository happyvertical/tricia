// Only the settings Commerce needs from the owner. The server chooses the
// recipe and binding, and the package decides which records are valid.
export interface MarketStockSettings {
  locationId: string;
  skuUnits: Record<string, string>;
}

export interface MarketStockSetup {
  waiting: boolean;
  settings: MarketStockSettings | null;
  locations: { id: string; name: string }[];
  products: { skuId: string; name: string; code?: string; active: boolean }[];
}
