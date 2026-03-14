/**
 * nlp.js — AI-VAOM NLP Engine
 * Depends on: metadata.js
 *
 * analyzeOrderWithAI(text) → parsed order with real platform URL
 */

// ─── Intent ───────────────────────────────────────────────────────────────────
function detectIntent(text) {
  const t = text.toLowerCase();
  if (/\b(modify|edit|alter|update my order|change my order|change the order)\b/.test(t)) return 'modify';
  if (/\b(cancel|delete|remove|stop|discard)\b/.test(t)) return 'cancel';
  if (/\b(change|update|edit)\b/.test(t) && /\b(order|quantity|size|color|colour)\b/.test(t)) return 'modify';
  if (/\b(track|where is|status of|check my|where's my)\b/.test(t)) return 'track';
  return 'order';
}

// ─── Size extraction ──────────────────────────────────────────────────────────
const CLOTHING_WORDS = ['shirt','tshirt','t-shirt','jeans','kurta','dress','top','trouser',
  'pant','jacket','hoodie','sweater','shoe','shoes','sandal','slipper','sneaker','cap','hat','bag','wallet'];

function extractSize(text) {
  const t = text.toLowerCase();
  const hasClothing = CLOTHING_WORDS.some(w => t.includes(w));

  // Explicit "size X"
  const ex = t.match(/\bsize\s+([a-z0-9]+)/i);
  if (ex) return ex[1].toUpperCase();

  // Unambiguous: XL, XXL, shoe numbers
  const ua = t.match(/\b(xs|xxl|xxxl|2xl|3xl|extra\s+large|extra\s+small|extra-large|extra-small)\b/i);
  if (ua) return ua[1].replace(/extra large/i,'XL').replace(/extra small/i,'XS').toUpperCase();

  // Shoe sizes
  const shoe = t.match(/\bsize\s*(6|7|8|9|10|11|12)\b/i) || t.match(/\b(size\s+)?(6|7|8|9|10|11|12)\b.*shoe/i);
  if (shoe) return shoe[2] || shoe[1];

  // Ambiguous (small/medium/large) — only if clothing context
  if (hasClothing) {
    const amb = t.match(/\b(small|medium|large)\b/i);
    if (amb) return { small:'S', medium:'M', large:'L' }[amb[1].toLowerCase()] || amb[1].toUpperCase();

    // Single letter with "size" keyword
    const sl = t.match(/\bsize\s+(s|m|l)\b/i);
    if (sl) return sl[1].toUpperCase();
  }

  return null;
}

// ─── Color extraction ─────────────────────────────────────────────────────────
const COLORS = [
  'dark blue','light blue','sky blue','royal blue','navy blue',
  'dark green','olive green','forest green','light green',
  'off white','pearl white','off-white',
  'red','blue','green','black','white','yellow','orange','pink','purple',
  'grey','gray','brown','navy','beige','cream','maroon','violet','indigo',
  'turquoise','coral','gold','silver','multicolor','printed',
];
function extractColor(text) {
  const t = text.toLowerCase();
  let best = null, bestLen = 0;
  for (const c of COLORS) {
    if (t.includes(c) && c.length > bestLen) {
      best = c.split(' ').map(w => w[0].toUpperCase()+w.slice(1)).join(' ');
      bestLen = c.length;
    }
  }
  return best;
}

// ─── Quantity extraction ──────────────────────────────────────────────────────
const NUM_WORDS = {
  'one':1,'two':2,'three':3,'four':4,'five':5,'six':6,'seven':7,'eight':8,
  'nine':9,'ten':10,'eleven':11,'twelve':12,'fifteen':15,'twenty':20,
  'thirty':30,'fifty':50,'a':1,'an':1,'single':1,'double':2,'couple':2,'dozen':12,
};
const UNITS_MAP = {
  'pairs':'pairs','pair':'pairs','kg':'kg','kgs':'kg','kilogram':'kg',
  'grams':'grams','gram':'grams','litre':'litres','litres':'litres',
  'liter':'litres','liters':'litres','ml':'ml','pieces':'pieces','piece':'piece',
  'pcs':'pieces','pc':'piece','packets':'packets','packet':'packets',
  'pack':'packets','packs':'packets','boxes':'boxes','box':'boxes',
  'bottles':'bottles','bottle':'bottles','plates':'plates','plate':'plates',
  'sets':'sets','set':'sets','strips':'strips','strip':'strips',
  'tablets':'tablets','tablet':'tablets','units':'units','unit':'unit','dozen':'dozen',
};
function extractQuantity(text) {
  const t = text.toLowerCase();
  const up = Object.keys(UNITS_MAP).join('|');

  let m = t.match(new RegExp(`(\\d+)\\s+(${up})\\s+of\\b`));
  if (m) return { qty: +m[1], unit: UNITS_MAP[m[2]]||m[2] };

  m = t.match(new RegExp(`(\\d+)\\s+(${up})\\b`));
  if (m) return { qty: +m[1], unit: UNITS_MAP[m[2]]||m[2] };

  m = t.match(/\b(\d+)\b/);
  if (m) return { qty: +m[1], unit: _guessUnit(t) };

  for (const [w,v] of Object.entries(NUM_WORDS)) {
    if (new RegExp('\\b'+w+'\\b').test(t)) return { qty:v, unit:_guessUnit(t) };
  }
  return { qty:1, unit:_guessUnit(t) };
}
function _guessUnit(t) {
  if (/shoe|pair|sandal|slipper|sneaker/.test(t)) return 'pairs';
  if (/dosa|idli|biryani|plate|burger|pizza/.test(t)) return 'plates';
  if (/\bkg\b|kilo/.test(t)) return 'kg';
  if (/litre|liter/.test(t)) return 'litres';
  if (/tablet|capsule|strip/.test(t)) return 'strips';
  if (/pack|packet/.test(t)) return 'packets';
  return 'piece';
}

// ─── Extract attributes ───────────────────────────────────────────────────────
function extractAttributes(text) {
  return {
    size:  extractSize(text),
    color: extractColor(text),
    price: null,
  };
}

// ─── Clean item name from user text ──────────────────────────────────────────
const INTENT_PHRASES = [
  'i want to buy','i want to order','i want','i need','order me',
  'order','get me','buy me','buy','give me','place order for',
  'i would like','can i get','please get','deliver','add',
];
const PLATFORM_PHRASES = Object.values(PLATFORMS || {}).flatMap(p =>
  (p.keywords || []).map(k => ['from '+k,'on '+k,'via '+k,'using '+k,'through '+k])
).flat();

function extractItemName(userText) {
  let t = userText.toLowerCase().trim();

  // Strip intent phrases
  for (const p of INTENT_PHRASES) {
    if (t.startsWith(p+' ') || t === p) { t = t.slice(p.length).trim(); break; }
  }

  // Strip platform phrases
  for (const pf of [
    'from swiggy','from zomato','from dominos','from amazon','from flipkart',
    'from myntra','from ajio','from blinkit','from zepto','from 1mg',
    'from nykaa','from decathlon','from pepperfry','from pharmeasy',
    'on swiggy','on zomato','on amazon','on flipkart','on myntra',
    'via swiggy','via zomato','via amazon','using amazon',
  ]) {
    t = t.replace(pf, '').trim();
  }

  // Strip leading articles
  t = t.replace(/^(a|an|the|some)\s+/i, '').trim();

  // Title case
  return t.replace(/\b\w/g, c => c.toUpperCase()) || userText;
}

// ─── Category → emoji mapping ─────────────────────────────────────────────────
function guessEmoji(text, category) {
  const t = text.toLowerCase();
  const emojiMap = [
    [/pizza/,'🍕'],[/biryani/,'🍛'],[/burger/,'🍔'],[/dosa|idli/,'🥞'],
    [/noodles|pasta/,'🍜'],[/chicken|mutton/,'🍗'],[/coffee|tea|chai/,'☕'],
    [/cake|dessert|ice.?cream/,'🍰'],[/sandwich|sub/,'🥪'],[/shawarma|kebab/,'🌯'],
    [/pizza/,'🍕'],[/food|meal|eat/,'🍽️'],
    [/phone|mobile/,'📱'],[/laptop/,'💻'],[/earphone|headphone/,'🎧'],
    [/charger|cable|usb/,'🔌'],[/speaker/,'🔊'],[/watch|smartwatch/,'⌚'],
    [/tv|television/,'📺'],[/camera/,'📷'],[/tablet|ipad/,'📲'],
    [/shirt|tshirt/,'👕'],[/jeans|pant/,'👖'],[/shoe|sneaker/,'👟'],
    [/dress|kurta|saree/,'👗'],[/bag|backpack/,'🎒'],[/cap|hat/,'🧢'],
    [/milk|dairy/,'🥛'],[/bread/,'🍞'],[/egg/,'🥚'],[/vegetable|onion|tomato/,'🥦'],
    [/fruit|apple|mango/,'🍎'],[/rice|atta/,'🌾'],[/grocery/,'🛒'],
    [/medicine|tablet|capsule|paracetamol|dolo/,'💊'],[/vitamin|supplement/,'💪'],
    [/lipstick|makeup/,'💄'],[/cream|moisturizer|sunscreen/,'🧴'],[/perfume/,'🌸'],
    [/yoga|mat/,'🧘'],[/dumbbell|gym/,'🏋️'],[/cricket/,'🏏'],[/football/,'⚽'],
    [/cycle|bicycle/,'🚲'],[/sofa|couch/,'🛋️'],[/chair/,'🪑'],[/table|desk/,'🪵'],
    [/book|novel/,'📚'],
  ];
  for (const [re, emoji] of emojiMap) {
    if (re.test(t)) return emoji;
  }
  return category === 'food' ? '🍽️' : '🛒';
}

// ─────────────────────────────────────────────────────────────────────────────
//  MAIN — analyzeOrderWithAI
// ─────────────────────────────────────────────────────────────────────────────
function analyzeOrderWithAI(userText) {
  return new Promise((resolve) => {
    const { qty, unit }   = extractQuantity(userText);
    const { size, color } = extractAttributes(userText);
    const platformKey     = detectPlatform(userText);
    const platform        = PLATFORMS[platformKey];
    const itemClean       = extractItemName(userText);
    const searchUrl       = buildSearchUrl(platformKey, itemClean, size, color);
    const emoji           = guessEmoji(userText, platform.category);

    resolve({
      itemClean,
      category:      platform.category,
      emoji,
      platform:      platform.name,
      platformKey,
      platformColor: platform.color,
      platformLogo:  platform.logo,
      seller:        platform.name,
      qty, unit, size, color,
      unitPrice:     null,   // unknown until user checks the real platform
      price:         null,
      deliveryTime:  platform.deliveryTime,
      deliveryFee:   platform.deliveryFee,
      deliveryType:  ['swiggy','zomato','dominos','blinkit','zepto'].includes(platformKey) ? 'express' : 'standard',
      searchUrl,               // ← REAL URL to open
      realProduct:   null,
    });
  });
}
