/**
 * metadata.js — AI-VAOM Platform Router
 *
 * No fake data. When user says "order masala dosa from Swiggy",
 * the app opens the REAL Swiggy page searching for "masala dosa".
 *
 * Each platform entry defines:
 *   - name, logo, color
 *   - searchUrl(query)  — real search/results page
 *   - category          — what it sells
 *   - keywords          — words in user speech that suggest this platform
 */

const PLATFORMS = {

  swiggy: {
    name: 'Swiggy',
    logo: '🟠',
    color: '#FC8019',
    category: 'food',
    keywords: ['swiggy'],
    searchUrl: q => `https://www.swiggy.com/search?query=${encodeURIComponent(q)}`,
    homeUrl: 'https://www.swiggy.com',
    deliveryTime: '25-45 min',
    deliveryFee: '₹30–₹60',
  },

  zomato: {
    name: 'Zomato',
    logo: '🔴',
    color: '#E23744',
    category: 'food',
    keywords: ['zomato'],
    searchUrl: q => `https://www.zomato.com/hyderabad/order-food-online?query=${encodeURIComponent(q)}`,
    homeUrl: 'https://www.zomato.com',
    deliveryTime: '30-50 min',
    deliveryFee: '₹30–₹80',
  },

  dominos: {
    name: "Domino's",
    logo: '🔵',
    color: '#006491',
    category: 'food',
    keywords: ['dominos', "domino's", 'dominoes'],
    searchUrl: q => `https://www.dominos.co.in/menu?search=${encodeURIComponent(q)}`,
    homeUrl: 'https://www.dominos.co.in',
    deliveryTime: '20-35 min',
    deliveryFee: 'Free above ₹199',
  },

  amazon: {
    name: 'Amazon',
    logo: '🟡',
    color: '#FF9900',
    category: 'shopping',
    keywords: ['amazon'],
    searchUrl: q => `https://www.amazon.in/s?k=${encodeURIComponent(q)}`,
    homeUrl: 'https://www.amazon.in',
    deliveryTime: '1-3 days',
    deliveryFee: 'Free above ₹499',
  },

  flipkart: {
    name: 'Flipkart',
    logo: '🔷',
    color: '#2874F0',
    category: 'shopping',
    keywords: ['flipkart'],
    searchUrl: q => `https://www.flipkart.com/search?q=${encodeURIComponent(q)}`,
    homeUrl: 'https://www.flipkart.com',
    deliveryTime: '2-5 days',
    deliveryFee: 'Free above ₹499',
  },

  myntra: {
    name: 'Myntra',
    logo: '🩷',
    color: '#FF3F6C',
    category: 'fashion',
    keywords: ['myntra'],
    searchUrl: q => `https://www.myntra.com/${encodeURIComponent(q.replace(/\s+/g,'-'))}`,
    homeUrl: 'https://www.myntra.com',
    deliveryTime: '3-5 days',
    deliveryFee: '₹99 (free above ₹799)',
  },

  ajio: {
    name: 'Ajio',
    logo: '🟣',
    color: '#8B008B',
    category: 'fashion',
    keywords: ['ajio'],
    searchUrl: q => `https://www.ajio.com/search/?text=${encodeURIComponent(q)}`,
    homeUrl: 'https://www.ajio.com',
    deliveryTime: '3-6 days',
    deliveryFee: '₹99 (free above ₹999)',
  },

  blinkit: {
    name: 'Blinkit',
    logo: '🟡',
    color: '#F8CB2E',
    category: 'grocery',
    keywords: ['blinkit', 'grofers'],
    searchUrl: q => `https://blinkit.com/s/?q=${encodeURIComponent(q)}`,
    homeUrl: 'https://blinkit.com',
    deliveryTime: '10-20 min',
    deliveryFee: '₹25–₹40',
  },

  zepto: {
    name: 'Zepto',
    logo: '🟣',
    color: '#7B2FBE',
    category: 'grocery',
    keywords: ['zepto'],
    searchUrl: q => `https://www.zeptonow.com/search?query=${encodeURIComponent(q)}`,
    homeUrl: 'https://www.zeptonow.com',
    deliveryTime: '10-20 min',
    deliveryFee: '₹25–₹40',
  },

  onemg: {
    name: '1mg',
    logo: '💊',
    color: '#FF6F61',
    category: 'medicine',
    keywords: ['1mg', 'one mg', 'tata 1mg'],
    searchUrl: q => `https://www.1mg.com/search/all?name=${encodeURIComponent(q)}`,
    homeUrl: 'https://www.1mg.com',
    deliveryTime: '2-4 hours',
    deliveryFee: '₹49 (free above ₹599)',
  },

  pharmeasy: {
    name: 'PharmEasy',
    logo: '🏥',
    color: '#4CAF50',
    category: 'medicine',
    keywords: ['pharmeasy', 'pharm easy'],
    searchUrl: q => `https://pharmeasy.in/search/all?name=${encodeURIComponent(q)}`,
    homeUrl: 'https://pharmeasy.in',
    deliveryTime: '2-4 hours',
    deliveryFee: '₹49 (free above ₹599)',
  },

  nykaa: {
    name: 'Nykaa',
    logo: '🌸',
    color: '#FC2779',
    category: 'beauty',
    keywords: ['nykaa'],
    searchUrl: q => `https://www.nykaa.com/search/result/?q=${encodeURIComponent(q)}`,
    homeUrl: 'https://www.nykaa.com',
    deliveryTime: '2-4 days',
    deliveryFee: '₹99 (free above ₹599)',
  },

  decathlon: {
    name: 'Decathlon',
    logo: '🏅',
    color: '#0082C3',
    category: 'sports',
    keywords: ['decathlon'],
    searchUrl: q => `https://www.decathlon.in/search?Ntt=${encodeURIComponent(q)}`,
    homeUrl: 'https://www.decathlon.in',
    deliveryTime: '2-4 days',
    deliveryFee: 'Free above ₹999',
  },

  pepperfry: {
    name: 'Pepperfry',
    logo: '🛋️',
    color: '#F05A22',
    category: 'furniture',
    keywords: ['pepperfry', 'pepper fry'],
    searchUrl: q => `https://www.pepperfry.com/site-search.html#q=${encodeURIComponent(q)}`,
    homeUrl: 'https://www.pepperfry.com',
    deliveryTime: '5-10 days',
    deliveryFee: 'Free above ₹3,000',
  },
};

// ─── Auto-detect best platform from item keywords ─────────────────────────────
const CATEGORY_RULES = [
  // Food
  { pattern: /\b(pizza|burger|biryani|dosa|idli|noodles|pasta|shawarma|sandwich|chai|coffee|cake|roll|paratha|thali|chicken|mutton|paneer|dal|rice|roti|curry|veg|non.?veg|meal|food|eat|hungry|restaurant)\b/i,
    platforms: ['swiggy', 'zomato', 'dominos'] },

  // Grocery & daily essentials
  { pattern: /\b(milk|bread|eggs?|rice|atta|flour|oil|sugar|salt|vegetables?|fruits?|onion|tomato|potato|butter|curd|dahi|paneer|grocery|groceries|maggi|biscuit|chips|snack|shampoo|soap|detergent|toothpaste)\b/i,
    platforms: ['blinkit', 'zepto'] },

  // Medicine & health
  { pattern: /\b(medicine|tablet|capsule|syrup|paracetamol|dolo|crocin|vitamin|supplement|protein|bandage|antiseptic|pharmacy|pharma|drug|health|medical)\b/i,
    platforms: ['onemg', 'pharmeasy'] },

  // Fashion & clothing
  { pattern: /\b(shirt|t.shirt|tshirt|jeans|trouser|pant|kurta|kurti|saree|dupatta|dress|skirt|top|jacket|hoodie|sweater|shoes?|sneakers?|sandals?|slippers?|chappal|bag|handbag|wallet|cap|hat|sunglasses|watch|belt)\b/i,
    platforms: ['myntra', 'ajio', 'amazon'] },

  // Beauty & cosmetics
  { pattern: /\b(lipstick|foundation|makeup|concealer|mascara|kajal|moisturizer|cream|lotion|sunscreen|serum|perfume|deodorant|hair.?oil|shampoo|conditioner|face.?wash|toner|nykaa|beauty|cosmetic|skincare)\b/i,
    platforms: ['nykaa', 'amazon'] },

  // Sports & fitness
  { pattern: /\b(yoga|gym|dumbbell|barbell|cricket|football|badminton|tennis|cycle|bicycle|fitness|sports?|running|workout|mat|gloves|helmet)\b/i,
    platforms: ['decathlon', 'amazon'] },

  // Furniture & home
  { pattern: /\b(sofa|chair|table|desk|bed|mattress|curtain|bedsheet|pillow|almirah|wardrobe|shelf|rack|furniture|home.?decor)\b/i,
    platforms: ['pepperfry', 'amazon'] },

  // Electronics & gadgets
  { pattern: /\b(phone|mobile|laptop|earphone|earbuds|headphone|charger|cable|speaker|tv|television|keyboard|mouse|camera|tablet|ipad|smartwatch|router|wifi|power.?bank|gadget|electronic)\b/i,
    platforms: ['amazon', 'flipkart'] },
];

/**
 * detectPlatform(userText)
 * Returns the best matching platform key from user's spoken text.
 * Priority: explicit mention > category auto-detect
 */
function detectPlatform(userText) {
  const t = userText.toLowerCase();

  // 1. Explicit platform mention — highest priority
  for (const [key, p] of Object.entries(PLATFORMS)) {
    if (p.keywords.some(kw => t.includes(kw))) return key;
  }

  // 2. Category auto-detect
  for (const rule of CATEGORY_RULES) {
    if (rule.pattern.test(t)) return rule.platforms[0];
  }

  // 3. Default fallback
  return 'amazon';
}

/**
 * buildSearchUrl(platformKey, query, size, color)
 * Returns the real platform URL to open in browser.
 */
function buildSearchUrl(platformKey, query, size, color) {
  const p = PLATFORMS[platformKey];
  if (!p) return `https://www.google.com/search?q=${encodeURIComponent(query + ' buy online india')}`;

  // Enrich query with size/color if present
  let enriched = query;
  if (color) enriched = color + ' ' + enriched;
  if (size)  enriched = enriched + ' ' + size;

  return p.searchUrl(enriched.trim());
}
