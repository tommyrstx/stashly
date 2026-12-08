/**
 * Suggests one of your own Wishlist categories from a product's name. Rules are keyed by category
 * name, so they only apply to categories you actually have; a name that contains a category's own
 * name (e.g. "DJI Osmo Pocket" → Osmo) also matches. Returns null when nothing is a confident match.
 */
const RULES: Record<string, RegExp> = {
  coffee: /\b(coffee|kopi|dripper|v60|grinder|espresso|moka|aeropress|french ?press|kettle leher angsa|gooseneck|biji kopi|beans?|barista|chemex|kalita|hario|timemore)\b/i,
  kitchen: /\b(pan|wajan|panci|pisau(?! cukur)|knife|talenan|cutting board|spatula|kitchen|dapur|teflon|blender|rice cooker|air fryer|oven|mangkok|bowl|piring|plate)\b/i,
  audio: /\b(headphones?|headset|earphones?|earbuds?|iem|tws|speaker|soundbar|amp(lifier)?|dac|turntable|mic(rophone)?|sennheiser|sony wh|airpods|jbl|moondrop|fiio)\b/i,
  xbox: /\b(xbox|game ?pass|controller|stik|joystick|gamepad)\b/i,
  bike: /\b(sepeda|bike|bicycle|cycling|gowes|sadel|saddle|pedal|crankset|derailleur|ban sepeda|helm sepeda|brompton|shimano)\b/i,
  badminton: /\b(badminton|bulu ?tangkis|raket|racket|shuttle(cock)?|kok|yonex|li-?ning|victor|grip raket|senar)\b/i,
  run: /\b(running|lari|jogging|marathon|trail|garmin|coros|run(ning)? shoes?|sepatu lari)\b/i,
  glasses: /\b(kacamata|kaca mata|eyeglass(es)?|glasses|sunglass(es)?|eyewear|lensa|lens(es)?|frame kacamata)\b/i,
  vape: /\b(vape|vaporizer|pod|liquid|liquid saltnic|coil|atomizer|mod vape|cartridge)\b/i,
  tools: /\b(obeng|screwdriver|drill|bor|kunci|wrench|tang|plier|toolbox|tool ?kit|multimeter|solder|gergaji|saw|meteran)\b/i,
  outdoors: /\b(tenda|tent|camping|hiking|carrier|daypack|sleeping bag|matras|trekking|gunung|flysheet|kompor portable|headlamp|outdoor)\b/i,
  travel: /\b(koper|luggage|suitcase|travel|passport|paspor|neck pillow|packing cube|duffel)\b/i,
  workspace: /\b(desk|meja kerja|monitor|keyboard|mouse|mousepad|desk ?mat|kursi kerja|office chair|monitor arm|laptop stand|webcam|usb hub|dock(ing)?)\b/i,
  care: /\b(skincare|serum|sabun|soap|shampoo|conditioner|moisturi[sz]er|sunscreen|sunblock|toner|cleanser|facial|deodorant|parfum|perfume|cologne|lotion|pomade|razor|cukur|sikat gigi|toothbrush|hair|hairnerds|hairpro|sea salt|wax rambut|balm)\b/i,
  fasyun: /\b(kaos|t-?shirt|kemeja|shirt|celana|pants|jeans|chino|jaket|jacket|hoodie|sweater|cardigan|sepatu|sneakers?|shoes?|sandal|topi|cap|hat|tas|bag|backpack|dompet|wallet|ikat pinggang|belt|overshirt|polo)\b/i,
  house: /\b(lampu|lamp|rak|shelf|sprei|bedsheet|bantal|pillow|selimut|blanket|gorden|curtain|karpet|rug|vas|vase|cermin|mirror|sofa|furniture|diffuser|tanaman|plant)\b/i,
  seikomod: /\b(seiko ?mod|nh3[5-9]|nh7\d|dial|bezel|chapter ring|watch ?hands?|sapphire crystal|case seiko|jam tangan|watch strap|strap jam)\b/i,
  osmo: /\b(osmo|dji|gimbal|pocket 3|action ?cam)\b/i,
};

export function suggestCategory<T extends { id: string; name: string }>(title: string | null | undefined, categories: T[]): string | null {
  if (!title) return null;
  const text = title.toLowerCase();
  // A category named in the title wins (e.g. "DJI Osmo Pocket 3" → Osmo).
  for (const c of categories) {
    const name = c.name.toLowerCase();
    if (name.length >= 3 && new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text)) return c.id;
  }
  // Rules run in the order above, most specific first ("running shoes" is Run before Fasyun).
  const byName = new Map(categories.map((c) => [c.name.toLowerCase(), c.id]));
  for (const [name, rule] of Object.entries(RULES)) {
    const id = byName.get(name);
    if (id && rule.test(text)) return id;
  }
  return null;
}

/** Reads a price like "Rp1.299.000", "$85.50" or "RM 1,250" as a number, for sorting. */
export function priceValue(price: string | null | undefined): number | null {
  if (!price) return null;
  const raw = price.replace(/[^\d.,]/g, "");
  if (!raw) return null;
  // Indonesian style: dots group thousands ("1.299.000"); otherwise commas group thousands.
  const idr = /rp/i.test(price) || /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(raw);
  const normalised = idr ? raw.replace(/\./g, "").replace(",", ".") : raw.replace(/,/g, "");
  const n = Number.parseFloat(normalised);
  return Number.isFinite(n) ? n : null;
}
