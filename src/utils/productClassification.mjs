// Broad tariff headings help narrow the directory. Final tariff items depend on
// material, construction, function and other details of the goods.
const entry = (pattern, category, heading, label, detail = '') =>
  ({ pattern, category, heading, label, detail });

// Specific articles and accessories precede the devices mentioned in their names.
const RULES = [
  entry(/\b(laptop|notebook|macbook|computer)\b.{0,30}\b(sleeve|case|bag|cover|pouch)\b|\b(sleeve|case|bag|pouch)\b.{0,20}\b(laptop|notebook|macbook)\b/, 'Bags and cases', '4202', 'Laptop carrying case', 'Check construction and outer material. A fitted cover may classify differently.'),
  entry(/\b(iphone|galaxy|pixel|phone|mobile)\b.{0,25}\b(case|cover|pouch)\b|\b(phone case|phone cover)\b/, 'Accessories', '4202', 'Phone carrying case', 'Check the material and whether it is a carrying case or a fitted cover.'),
  entry(/\b(screen protector|tempered glass)\b/, 'Accessories', '', 'Screen protector', 'Material and construction are needed to classify this article.'),
  entry(/\b(keyboard|monitor|laptop|tablet|computer)\b.{0,20}\b(cover|skin|protector|sleeve)\b/, 'Accessories', '', 'Protective accessory', 'Check the material and construction of the accessory.'),
  entry(/\b(power ?bank)\b/, 'Electronics', '8507', 'Portable battery', 'Check battery chemistry and product specifications.'),
  entry(/\b(charger|adapter|adaptor|power supply|charging brick)\b/, 'Electronics', '8504', 'Power supply / charger', 'Check the type and function of the power supply.'),
  entry(/\b((usb|hdmi|lightning|type[ -]?c|charging|data|ethernet) (charging |data )?cables?|cables? for (laptop|phone))\b/, 'Electronics', '8544', 'Insulated cable', 'Check connectors, voltage and cable construction.'),
  entry(/\b(keyboards?|computer mouse|wireless mouse|optical mouse|mouse for computer)\b/, 'Computer accessories', '8471', 'Computer input device', 'Check whether it is an input unit for a computer.'),
  entry(/\b(monitors?|computer display|computer screen)\b/, 'Electronics', '8528', 'Monitor', 'Check display type and intended use.'),
  entry(/\b(printers?|inkjet|laser printer)\b/, 'Office equipment', '8443', 'Printer', 'Check printing functions and whether it is multifunctional.'),
  entry(/\b(headphones?|earphones?|earbuds|airpods|headsets?|speakers?)\b/, 'Electronics', '8518', 'Audio equipment', 'Check whether it is a speaker, headset or other audio device.'),
  entry(/\b(smart ?watch|fitness band)\b/, 'Electronics', '', 'Smart wearable', 'Functions determine classification. Review the tariff description.'),
  entry(/\b(laptop|notebook computer|macbook|chromebook)\b/, 'Electronics', '8471', 'Portable computer', 'Check weight and whether the unit includes keyboard and display.'),
  entry(/\b(ipad|galaxy tab|tablet pc|android tablet)\b/, 'Electronics', '8471', 'Tablet computer', 'Check whether it is a computing tablet or a phone.'),
  entry(/\b(smart ?phone|mobile phone|cell ?phone|iphone|redmi|oneplus|galaxy (s|a|z|note|m|f)\s?\d+[a-z]*|pixel \d+[a-z]*|nothing phone)\b/, 'Electronics', '8517', 'Mobile phone', 'Check whether it is a smartphone and confirm the applicable tariff item.'),
  entry(/\b(digital camera|dslr|mirrorless camera|action camera)\b/, 'Electronics', '8525', 'Digital camera'),
  entry(/\b(television|smart ?tv|led tv)\b/, 'Electronics', '8528', 'Television'),
  entry(/\b(refrigerator|fridge|freezer)\b/, 'Appliances', '8418', 'Refrigerating equipment'),
  entry(/\b(air conditioner|air conditioning unit)\b/, 'Appliances', '8415', 'Air conditioning equipment'),
  entry(/\b(washing machine)\b/, 'Appliances', '8450', 'Washing machine'),
  entry(/\b(microwave|electric kettle|electric iron|hair dryer|toaster)\b/, 'Appliances', '8516', 'Electric heating appliance', 'Check the appliance type and function.'),
  entry(/\b(mixer grinder|juicer|food processor|electric blender)\b/, 'Appliances', '8509', 'Domestic motor appliance', 'Check domestic versus industrial use.'),
  entry(/\b(backpack|rucksack|school bag|handbag|suitcase|luggage)\b/, 'Bags and cases', '4202', 'Bags and luggage', 'Check outer material and use.'),
  entry(/\b(notebooks?|exercise book|diary)\b/, 'Stationery', '4820', 'Paper stationery', 'Check the type of notebook or diary.'),
  entry(/\b(books?|novel|paperback|hardcover)\b/, 'Printed goods', '4901', 'Printed books'),
  entry(/\b(ballpoint pen|fountain pen|gel pen)\b/, 'Stationery', '9608', 'Writing instrument'),
  entry(/\b(toys?|teddy|doll|lego|jigsaw puzzle)\b/, 'Toys', '9503', 'Toys'),
  entry(/\b(wooden chair|office chair|sofa|armchair)\b/, 'Furniture', '9401', 'Seats'),
  entry(/\b(dining table|office desk|wardrobe|cabinet|bookshelf)\b/, 'Furniture', '9403', 'Furniture', 'Check material and use.'),
  entry(/\b(shampoo)\b/, 'Personal care', '3305', 'Hair preparations'),
  entry(/\b(tooth ?paste)\b/, 'Personal care', '3306', 'Oral hygiene preparations'),
  entry(/\b(perfume|eau de parfum|eau de toilette)\b/, 'Personal care', '3303', 'Perfume'),
  entry(/\b(face cream|moisturi[sz]er|lipstick|sunscreen)\b/, 'Personal care', '3304', 'Beauty preparations'),
  entry(/\b(cotton|polyester|wool)? ?t[ -]?shirts?\b/, 'Clothing', '6109', 'T-shirt', 'Check knit construction and fibre composition.'),
  entry(/\b(shirts?|jeans|trousers?)\b/, 'Clothing', '', 'Garment', 'Check garment type, fibre, knit or woven construction and intended wearer.'),
  entry(/\b(sneakers?|sports shoes?|running shoes?|leather shoes?|sandals?|slippers?)\b/, 'Footwear', '', 'Footwear', 'Check upper and sole materials and footwear type.'),
  entry(/\b(potato chips|potato crisps|potato wafers)\b/, 'Food', '2005', 'Prepared potatoes', 'Check ingredients and preparation.'),
  entry(/\b(biscuits?|cookies)\b/, 'Food', '1905', 'Baked goods'),
  entry(/\b(chocolates?)\b/, 'Food', '1806', 'Chocolate preparations'),
  entry(/\b(protein powder|whey|dietary supplement)\b/, 'Food supplement', '', 'Food supplement', 'Check ingredients and intended use.'),
  entry(/\b(medicines?|paracetamol|tablets? (ip|bp|usp)|capsules?|\d+ ?mg)\b/, 'Medicine', '3004', 'Medicinal preparations', 'Check ingredients, dosage and packaging.'),
];

export function suggestProductClassification(description, sourceCategory = '') {
  const normalize = (text) => String(text || '').toLowerCase().replace(/[_/]+/g, ' ').replace(/\s+/g, ' ').trim();
  const match = (text) => RULES.find((rule) => rule.pattern.test(text));
  const found = match(normalize(description)) || match(normalize(sourceCategory));
  if (!found) return null;
  const { category, heading, label, detail } = found;
  return { category, heading, label, detail };
}

// The bundled directory contains trade descriptions. Rank within the suggested
// heading and require a meaningful word match before offering a tariff item.
export function rankTariffItems(entries, classification, description, limit = 3) {
  if (!classification?.heading) return [];
  const stop = new Set(['with', 'from', 'that', 'other', 'type', 'the', 'and', 'for', 'new', 'pcs', 'piece']);
  const words = (text) => new Set((String(text || '').toLowerCase().match(/[a-z]{3,}/g) || [])
    .filter((w) => !stop.has(w)).map((w) => w.endsWith('s') ? w.slice(0, -1) : w));
  const terms = {
    'Laptop carrying case': ['laptop', 'sleeve', 'briefcase'],
    'Phone carrying case': ['case', 'cover', 'pouch'],
    'Portable computer': ['laptop', 'notebook'],
    'Tablet computer': ['tablet', 'ipad'],
    'Mobile phone': ['smartphone', 'mobile', 'cellular', 'telephone'],
    'Power supply / charger': ['charger', 'adapter', 'adaptor', 'converter'],
    'Computer input device': /mouse/i.test(description) ? ['mouse'] : ['keyboard'],
    'Insulated cable': ['cable', 'conductor'],
    'Audio equipment': ['headphone', 'earphone', 'speaker', 'headset'],
    'T-shirt': ['shirt', 'tshirt'],
    'Printed books': ['book', 'novel'],
    'Paper stationery': ['notebook', 'diary', 'exercise'],
    'Seats': ['chair', 'sofa', 'armchair', 'seat'],
    'Prepared potatoes': ['potato'],
  };
  const anchors = terms[classification.label] || [...words(classification.label)];
  const device = ['Portable computer', 'Tablet computer', 'Mobile phone'].includes(classification.label);
  const queryWords = words(description);
  const qualifiers = ['leather', 'plastic', 'cotton', 'steel', 'car', 'vehicle', 'used', 'refurbished',
    'iphone', 'samsung', 'dell', 'lenovo', 'hp', 'serial', 'imei'];
  const accessoryWords = ['cover', 'case', 'cable', 'charger', 'sleeve', 'adapter'];
  const best = new Map();
  for (const item of entries) {
    if (!/^(\d{6}|\d{8})$/.test(item.code) || !item.code.startsWith(classification.heading)) continue;
    const tokens = words(item.description);
    if (qualifiers.some((word) => tokens.has(word) && !queryWords.has(word))) continue;
    if (device && ['charger', 'cable', 'case', 'cover', 'bag', 'mouse', 'keyboard', 'sleeve'].some((w) => tokens.has(w))) continue;
    if (classification.category !== 'Accessories' && classification.category !== 'Bags and cases' &&
        accessoryWords.some((word) => tokens.has(word) && !queryWords.has(word))) continue;
    const hits = anchors.filter((word) => tokens.has(word));
    if (!hits.length) continue;
    let score = hits.length * 8;
    for (const word of queryWords) if (tokens.has(word)) score += 2;
    const previous = best.get(item.code);
    if (!previous || score > previous.score) best.set(item.code, { ...item, score });
  }
  return [...best.values()].sort((a, b) => b.score - a.score || a.code.localeCompare(b.code))
    .slice(0, limit).map(({ code, description: text }) => ({ code, description: text }));
}
