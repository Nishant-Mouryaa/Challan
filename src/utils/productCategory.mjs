// Suggests a category and HSN code from product text. These are suggestions only:
// the user still confirms the classification before the item is added.
// Order matters: accessories come before the devices they belong to.
const rule = (match, category, hsnCode, label) => ({ match, category, hsnCode, label });

const RULES = [
  // Medicines and health
  rule(/\bayurved\w*|chyawanprash|kashayam|arishtam|thailam/, 'Medicine', '30049011', 'Ayurvedic medicine'),
  rule(/homoeopath\w*|homeopath\w*/, 'Medicine', '30049014', 'Homoeopathic medicine'),
  rule(/\b(protein powder|whey|food supplement|dietary supplement|gumm(y|ies))\b/, 'Food supplement', '21069099', 'Food supplement'),
  rule(/\b(\d+(\.\d+)? ?(mg|mcg)|capsules?|syrup ip|tablets? (ip|bp|usp)|strip of|paracetamol|ointment|inhaler|medicines?)\b/, 'Medicine', '30049099', 'Packaged medicine'),

  // Electronics accessories
  rule(/\bpower ?bank\b/, 'Electronics', '85076000', 'Power bank'),
  rule(/\b(charger|adapter|adaptor)\b/, 'Electronics', '85044030', 'Charger / adapter'),
  rule(/\b(usb|hdmi|charging|type-?c|lightning) .{0,20}cable\b|\bdata cable\b/, 'Electronics', '85444299', 'Cable'),
  rule(/\b(headphones?|earphones?|earbuds|airpods|headset|speakers?)\b/, 'Electronics', '85183000', 'Headphones / audio'),
  rule(/\b(phone|mobile|iphone) .{0,15}(case|cover)\b/, 'Accessory', '39269099', 'Plastic phone cover'),

  // Bags (before laptop, so "laptop bag" is a bag)
  rule(/\b(backpack|rucksack|laptop bag|school bag)\b/, 'Bags', '42029200', 'Backpack / textile bag'),
  rule(/\bleather .{0,20}(hand ?bag|purse)\b/, 'Bags', '42022110', 'Leather handbag'),

  // Devices
  rule(/\bsmart ?watch\b|\bfitness band\b/, 'Electronics', '85176290', 'Smartwatch / fitness band'),
  rule(/\b(laptop|notebook computer|macbook|chromebook)\b/, 'Electronics', '84713010', 'Laptop'),
  rule(/\b(ipad|galaxy tab|tablet pc|android tablet)\b/, 'Electronics', '84713090', 'Tablet computer'),
  rule(/\b(smart ?phone|mobile phone|cell ?phone|iphone|redmi|oneplus)\b/, 'Electronics', '85171300', 'Smartphone'),
  rule(/\b(digital camera|dslr|mirrorless|action camera)\b/, 'Electronics', '85258900', 'Camera'),
  rule(/\bwatch\b/, 'Watches', '91021100', 'Analog wrist watch'),

  // Personal care
  rule(/\bshampoo\b/, 'Personal care', '33051090', 'Shampoo'),
  rule(/\btooth ?paste\b/, 'Personal care', '33061020', 'Toothpaste'),
  rule(/\bsoap\b/, 'Personal care', '34011190', 'Toilet soap'),
  rule(/\b(perfume|deo|eau de (parfum|toilette))\b/, 'Personal care', '33030090', 'Perfume'),
  rule(/\bface cream\b|\bmoisturi[sz]er\b/, 'Personal care', '33049910', 'Face cream'),
  rule(/\b(lotion|sunscreen|cosmetic|lipstick|face ?wash|kajal)\b/, 'Personal care', '33049990', 'Beauty / skin care'),

  // Footwear
  rule(/\b(sneakers?|sports shoes?|running shoes?)\b/, 'Footwear', '64041190', 'Sports shoes'),
  rule(/\b(slippers?|flip[ -]?flops?|chappals?)\b/, 'Footwear', '64022090', 'Rubber / plastic slippers'),
  rule(/\bleather .{0,20}(shoes?|sandals?|boots?)\b/, 'Footwear', '64039990', 'Leather footwear'),

  // Other goods
  rule(/\b(books?|novel|paperback|hardcover)\b/, 'Books', '49019900', 'Printed book'),
  rule(/\b(toys?|teddy|doll|puzzle|lego)\b/, 'Toys', '95030090', 'Toy'),
  rule(/\b(sunglass(es)?)\b/, 'Accessory', '90041000', 'Sunglasses'),
  rule(/\b(imitation|artificial) .{0,15}(jewell?ery|bangles?|necklace|earrings?)\b/, 'Jewellery', '71171990', 'Imitation jewellery'),
  rule(/\b(stainless|steel) .{0,20}(utensil|bowl|plate|bottle|tiffin)s?\b/, 'Kitchenware', '73239390', 'Steel utensil'),

  // Food
  rule(/\bpickles?\b/, 'Food', '20019000', 'Pickle'),
  rule(/\bchocolates?\b/, 'Food', '18069010', 'Chocolate'),
  rule(/\b(biscuits?|cookies)\b/, 'Food', '19053100', 'Sweet biscuits'),
  rule(/\b(masala|mixed spices)\b/, 'Food', '09109100', 'Mixed spices'),
  rule(/\b(sweets?|laddu|barfi|candy)\b/, 'Food', '17049090', 'Sweets (sugar confectionery)'),
  rule(/\b(namkeen|snacks?|bhujia|chips)\b/, 'Food', '21069099', 'Packaged snacks'),
];

function clothing(text) {
  if (/\bt[ -]?shirts?\b|\btee\b/.test(text)) {
    return /cotton/.test(text) && !/polyester/.test(text)
      ? rule(null, 'Clothing', '61091000', 'Cotton T-shirt (knitted)')
      : rule(null, 'Clothing', '61099090', 'T-shirt, other material (check fabric)');
  }
  if (/\bshirt\b/.test(text) && !/\b(women|ladies|girls)/.test(text)) {
    return /polyester/.test(text)
      ? rule(null, 'Clothing', '62053000', "Men's shirt, man-made fibre")
      : rule(null, 'Clothing', '62052000', "Men's cotton shirt (woven, check fabric)");
  }
  if (/\b(jeans|trousers?)\b/.test(text)) {
    return /\b(women|ladies|girls)/.test(text)
      ? rule(null, 'Clothing', '62046200', "Women's cotton trousers / jeans")
      : rule(null, 'Clothing', '62034200', "Men's cotton trousers / jeans");
  }
  return null;
}

const find = (value) => {
  const text = String(value || '').toLowerCase();
  if (!text.trim()) return null;
  return clothing(text) || RULES.find((item) => item.match.test(text)) || null;
};

// The product name is tried first, then the database's own category text.
export function suggestClassification(description, sourceCategory = '') {
  const found = find(description) || find(sourceCategory);
  return found && { category: found.category, hsnCode: found.hsnCode, label: found.label };
}
