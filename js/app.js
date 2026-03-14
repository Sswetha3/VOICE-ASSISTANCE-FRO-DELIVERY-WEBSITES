/**
 * app.js — AI-VAOM  |  Full order lifecycle
 *
 * FLOW:
 *   Voice/Text  →  NLP parse  →  DRAFT SLIP (editable)
 *   User reviews / edits  →  Confirm  →  Order placed  →  My Orders
 *
 *   "Modify order of shoes"  →  My Orders  →  Modify panel opens
 *   User edits fields  →  Verify  →  Old order cancelled  →  New order created
 */

// ─── State ────────────────────────────────────────────────────────────────────
let orders        = JSON.parse(localStorage.getItem('vaom_orders') || '[]');
let isListening   = false;
let isProcessing  = false;
let recognition   = null;
let currentFilter = 'all';
let draftOrder    = null;   // order being reviewed before confirm
let modifyTarget  = null;   // order ID being modified

// ─── Persistence ──────────────────────────────────────────────────────────────
function saveOrders()  { localStorage.setItem('vaom_orders', JSON.stringify(orders)); }
function genId()       { return 'VAOM-' + Math.random().toString(36).substr(2,6).toUpperCase(); }
function formatPrice(n){ return '₹' + Number(n).toLocaleString('en-IN'); }

function calcTotal(unitPriceStr, qty) {
  const n = parseFloat(String(unitPriceStr).replace(/[^0-9.]/g,'')) || 0;
  return formatPrice(n * qty);
}

// ─── Toast ────────────────────────────────────────────────────────────────────
function showToast(msg, type = 'success') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span class="toast-icon">${type==='success'?'✓':'✗'}</span><span>${msg}</span>`;
  document.getElementById('toast-container').appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

// ─── TTS ──────────────────────────────────────────────────────────────────────
function speak(text) {
  if (!window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 1.05;
  const voices = speechSynthesis.getVoices();
  const v = voices.find(v => v.name.includes('Google') && v.lang==='en-IN') || voices.find(v => v.lang.startsWith('en'));
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}

// ─── Pages ────────────────────────────────────────────────────────────────────
function showPage(pg) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('page-'+pg).classList.add('active');
  document.getElementById('btn-'+pg).classList.add('active');
  if (pg === 'orders') renderOrders();
}

// ─── Orb states ───────────────────────────────────────────────────────────────
function setOrbState(state) {
  // state: 'idle' | 'listening' | 'thinking'
  const core   = document.getElementById('orb-core');
  const waves  = document.getElementById('voice-waves');
  const status = document.getElementById('orb-status');
  const icon   = document.getElementById('mic-icon');
  core.style.background = '';
  core.style.boxShadow  = '';
  core.classList.remove('listening');
  waves.classList.remove('active');
  status.classList.remove('active');
  if (state === 'listening') {
    core.classList.add('listening');
    waves.classList.add('active');
    status.textContent = 'Listening… speak your order';
    status.classList.add('active');
    icon.textContent = '🎤';
  } else if (state === 'thinking') {
    core.style.background = 'radial-gradient(circle at 35% 35%,#fbbf24,#f59e0b,#d97706)';
    core.style.boxShadow  = '0 0 40px rgba(251,191,36,.6)';
    status.textContent = 'AI is thinking…';
    status.classList.add('active');
    icon.textContent = '🤔';
  } else {
    status.textContent = 'Tap to speak your order';
    icon.textContent = '🎙️';
  }
}

// ─── Voice ────────────────────────────────────────────────────────────────────
function toggleListening() {
  if (isListening) stopListening(); else startListening();
}
function startListening() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { showToast('Voice not supported — use the text box','error'); return; }
  recognition = new SR();
  recognition.lang = 'en-IN';
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.onresult = (e) => {
    const t = Array.from(e.results).map(x=>x[0].transcript).join(' ');
    const tb = document.getElementById('transcript-box');
    tb.textContent = t;
    tb.classList.add('active');
    if (e.results[e.results.length-1].isFinal) { stopListening(); handleInput(t); }
  };
  recognition.onerror = (e) => { stopListening(); if (e.error!=='no-speech') showToast('Mic: '+e.error,'error'); };
  recognition.onend   = () => { if (isListening) stopListening(); };
  isListening = true;
  setOrbState('listening');
  try { recognition.start(); } catch(e){}
  speak("I'm listening.");
}
function stopListening() {
  isListening = false;
  if (recognition) { try { recognition.stop(); } catch(e){} }
  setOrbState('idle');
}

// ─── Input routing ────────────────────────────────────────────────────────────
function processManualInput() {
  const val = document.getElementById('manual-input').value.trim();
  if (!val) return;
  document.getElementById('transcript-box').textContent = val;
  document.getElementById('transcript-box').classList.add('active');
  document.getElementById('manual-input').value = '';
  handleInput(val);
}
function simulateOrder(text) {
  document.getElementById('transcript-box').textContent = text;
  document.getElementById('transcript-box').classList.add('active');
  handleInput(text);
}

// ─── Central input handler ────────────────────────────────────────────────────
async function handleInput(text) {
  if (isProcessing) return;
  const lower = text.toLowerCase().trim();
  if (!lower) return;

  const intent = detectIntent(lower);

  // ── MODIFY intent ──────────────────────────────────────────────────────────
  if (intent === 'modify') {
    // Find which order to modify from text
    const target = findOrderInText(lower) || orders.find(o => !o.deleted && o.status !== 'delivered');
    if (!target) {
      showAIResponse('No active order found to modify. Check My Orders.');
      speak('No active order found to modify.');
      return;
    }
    showPage('orders');
    setTimeout(() => openModifyPanel(target.id), 300);
    speak(`Opening modify panel for your ${target.item} order.`);
    return;
  }

  // ── CANCEL / DELETE intent ─────────────────────────────────────────────────
  if (intent === 'cancel') {
    const target = findOrderInText(lower);
    if (target) {
      deleteOrderById(target.id, true);
    } else {
      // No specific item found — cancel latest active order
      const latest = orders.find(o => !o.deleted && o.status !== 'delivered');
      if (latest) {
        deleteOrderById(latest.id, true);
      } else {
        showAIResponse('No active orders found to cancel. All your orders may already be delivered or cancelled.');
        speak('You have no active orders to cancel.');
        document.getElementById('ai-response-area').classList.add('visible');
      }
    }
    return;
  }

  // ── ORDER intent ───────────────────────────────────────────────────────────
  isProcessing = true;
  setOrbState('thinking');
  showAIResponse('🔍 Searching across platforms…');
  document.getElementById('ai-response-area').classList.add('visible');
  document.getElementById('draft-slip-area').style.display = 'none';

  let parsed;
  try {
    parsed = await analyzeOrderWithAI(text);
  } catch(e) {
    isProcessing = false; setOrbState('idle');
    showAIResponse('⚠️ Could not process. Try again.');
    return;
  }
  isProcessing = false;
  setOrbState('idle');

  if (!parsed || !parsed.itemClean) {
    showAIResponse("Couldn't find that. Try: 'I want masala dosa', 'Buy Nike shoes size 9 black'");
    return;
  }

  showDraftSlip(parsed);
}

// ═══════════════════════════════════════════════════════════════════════════════
//  DRAFT SLIP  — voice-controlled review before confirming
// ═══════════════════════════════════════════════════════════════════════════════

let draftMicActive = false;
let draftRecognition = null;

function showDraftSlip(parsed) {
  draftOrder = {
    ...parsed,
    deliveryTime: parsed.deliveryTime || '2-4 days',
    deliveryFee:  parsed.deliveryFee  || 'Free',
    unitPrice:    parsed.unitPrice    || '',
    qty:          parsed.qty          || 1,
    unit:         parsed.unit         || 'piece',
    size:         parsed.size         || '',
    color:        parsed.color        || '',
    notes:        parsed.notes        || '',
  };

  const d = draftOrder;
  const isFood     = d.category === 'food' || d.category === 'grocery';
  const isExpress  = d.deliveryType === 'express';
  const platformObj = PLATFORMS[d.platformKey] || {};

  // Auto-open the real platform search in a new tab immediately
  if (d.searchUrl) {
    window.open(d.searchUrl, '_blank', 'noopener');
  }

  showAIResponse(`🔗 Opening ${d.platform} for "${d.itemClean}"… Review your order below, add details by voice, then confirm.`);
  speak(`Opening ${d.platform} for ${d.itemClean}. Review the details and confirm your order.`);

  const sizeRow = !isFood ? `
    <div class="draft-row">
      <div class="draft-row-label">Size</div>
      <div class="draft-row-value" id="dv-size">${d.size || '<span class="dv-empty">Say size e.g. L, XL, 10</span>'}</div>
    </div>` : '';

  const colorRow = !isFood ? `
    <div class="draft-row">
      <div class="draft-row-label">Color</div>
      <div class="draft-row-value" id="dv-color">${d.color || '<span class="dv-empty">Say color e.g. Black, Navy</span>'}</div>
    </div>` : '';

  document.getElementById('draft-slip-area').innerHTML = `
    <div class="draft-slip">

      <!-- Header -->
      <div class="draft-header">
        <div>
          <div class="ai-label" style="margin-bottom:4px">Review Order</div>
          <div class="draft-title">${d.emoji} ${d.itemClean}</div>
          <div style="font-size:.75rem;color:var(--muted);margin-top:3px">
            ${d.platformLogo||'🛒'} ${d.platform}
            ${isExpress ? '<span style="font-size:.65rem;background:rgba(52,211,153,.15);color:#34d399;border:1px solid rgba(52,211,153,.3);padding:2px 7px;border-radius:99px;margin-left:6px">⚡ Express</span>' : ''}
          </div>
        </div>
        <div class="draft-voice-badge">🎙️ Voice editable</div>
      </div>

      <!-- Platform link banner -->
      <a class="platform-link-banner" href="${d.searchUrl}" target="_blank" rel="noopener">
        <span>${d.platformLogo||'🛒'} View "${d.itemClean}" on ${d.platform} ↗</span>
        <span style="font-size:.68rem;opacity:.7">Opens in new tab</span>
      </a>

      <!-- Order details -->
      <div class="draft-details">
        <div class="draft-row">
          <div class="draft-row-label">${isFood ? 'Qty / Plates' : 'Quantity'}</div>
          <div class="draft-row-value qty-control-row">
            <button class="qty-btn" onclick="draftChangeQty(-1)">−</button>
            <span class="qty-display" id="dv-qty">${d.qty}</span>
            <span class="qty-unit-lbl">${d.unit}</span>
            <button class="qty-btn" onclick="draftChangeQty(1)">+</button>
          </div>
        </div>
        ${sizeRow}
        ${colorRow}
        <div class="draft-row">
          <div class="draft-row-label">Platform</div>
          <div class="draft-row-value" id="dv-platform">${d.platform}</div>
        </div>
        <div class="draft-row">
          <div class="draft-row-label">Delivery</div>
          <div class="draft-row-value" id="dv-delivery">${d.deliveryTime}
            <span style="font-size:.72rem;color:var(--muted);margin-left:6px">(fee: ${d.deliveryFee})</span>
          </div>
        </div>
        <div class="draft-row">
          <div class="draft-row-label">Instructions</div>
          <div class="draft-row-value" id="dv-notes">${d.notes || '<span class="dv-empty">None</span>'}</div>
        </div>
      </div>

      <!-- Note: price shown after viewing platform -->
      <div class="draft-price-note">
        💡 Check the price on ${d.platform} after it opens, then confirm your order here.
      </div>

      <!-- Voice edit panel -->
      <div class="voice-edit-panel">
        <div class="vep-header">
          <div class="vep-title">🎙️ Speak to edit your order</div>
          <div class="vep-status" id="vep-status">Ready</div>
        </div>
        <div class="vep-transcript" id="vep-transcript">Tap the mic and say what you want to change…</div>
        <div class="vep-commands">
          <span class="vep-cmd" onclick="runDraftVoiceCmd('change quantity to 3')">"quantity 3"</span>
          <span class="vep-cmd" onclick="runDraftVoiceCmd('make it black')">"make it black"</span>
          <span class="vep-cmd" onclick="runDraftVoiceCmd('size 10')">"size 10"</span>
          <span class="vep-cmd" onclick="runDraftVoiceCmd('size extra large')">"size extra large"</span>
          <span class="vep-cmd" onclick="runDraftVoiceCmd('add note no onions')">"add note no onions"</span>
          <span class="vep-cmd" onclick="runDraftVoiceCmd('confirm order')">"confirm order"</span>
          <span class="vep-cmd" onclick="runDraftVoiceCmd('discard')">"discard"</span>
        </div>
        <button class="draft-mic-btn" id="draft-mic-btn" onclick="toggleDraftMic()">
          <span id="draft-mic-icon">🎙️</span>
          <span id="draft-mic-label">Tap to edit by voice</span>
        </button>
      </div>

      <!-- Confirm / Discard -->
      <div class="draft-actions">
        <button class="confirm-order-btn" id="confirm-order-btn" onclick="confirmDraftOrder()">
          ✓ Confirm &amp; Place Order
        </button>
        <button class="discard-btn" onclick="discardDraft()">✕ Discard</button>
      </div>
    </div>
  `;

  document.getElementById('draft-slip-area').style.display = 'block';
  document.getElementById('draft-slip-area').scrollIntoView({ behavior:'smooth', block:'nearest' });
}


// ── Draft mic toggle ──────────────────────────────────────────────────────────
function toggleDraftMic() {
  if (draftMicActive) stopDraftMic();
  else startDraftMic();
}

function startDraftMic() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { showToast('Voice not supported in this browser','error'); return; }

  draftRecognition = new SR();
  draftRecognition.lang = 'en-IN';
  draftRecognition.continuous = false;
  draftRecognition.interimResults = true;

  draftRecognition.onresult = (e) => {
    const t = Array.from(e.results).map(x => x[0].transcript).join(' ');
    const el = document.getElementById('vep-transcript');
    if (el) el.textContent = t;
    if (e.results[e.results.length-1].isFinal) {
      stopDraftMic();
      runDraftVoiceCmd(t);
    }
  };
  draftRecognition.onerror  = () => stopDraftMic();
  draftRecognition.onend    = () => stopDraftMic();

  draftMicActive = true;
  const btn   = document.getElementById('draft-mic-btn');
  const icon  = document.getElementById('draft-mic-icon');
  const lbl   = document.getElementById('draft-mic-label');
  const sts   = document.getElementById('vep-status');
  if (btn)  btn.classList.add('listening');
  if (icon) icon.textContent = '🔴';
  if (lbl)  lbl.textContent  = 'Listening… speak now';
  if (sts)  sts.textContent  = '● Listening';

  const tr = document.getElementById('vep-transcript');
  if (tr) tr.textContent = '';

  try { draftRecognition.start(); } catch(e){}
  speak('Go ahead, what would you like to change?');
}

function stopDraftMic() {
  draftMicActive = false;
  if (draftRecognition) { try { draftRecognition.stop(); } catch(e){} }
  const btn  = document.getElementById('draft-mic-btn');
  const icon = document.getElementById('draft-mic-icon');
  const lbl  = document.getElementById('draft-mic-label');
  const sts  = document.getElementById('vep-status');
  if (btn)  btn.classList.remove('listening');
  if (icon) icon.textContent = '🎙️';
  if (lbl)  lbl.textContent  = 'Tap to edit by voice';
  if (sts)  sts.textContent  = 'Ready';
}

// ── Parse and apply voice command to draft ────────────────────────────────────
function runDraftVoiceCmd(text) {
  if (!draftOrder) return;
  const t = text.toLowerCase().trim();
  let changed = false;
  let feedback = '';

  // ── CONFIRM ──
  if (/\bconfirm\b/.test(t) && !/cancel|discard/.test(t)) {
    speak('Confirming your order now.');
    setTimeout(confirmDraftOrder, 600);
    return;
  }

  // ── DISCARD ──
  if (/\bdiscard\b/.test(t)) {
    speak('Order discarded.');
    discardDraft();
    return;
  }

  // ── QUANTITY  "change quantity to 5" / "5 pieces" / "make it 3" ──
  const qm = t.match(/(?:change\s+(?:quantity|qty)|(?:quantity|qty)\s+to|make\s+it|set\s+(?:quantity|qty)(?:\s+to)?|order)\s+(\d+)/);
  const qm2 = !qm && t.match(/^(\d+)\s*(?:pieces?|pcs?|pairs?|plates?|kg|packets?)?$/);
  const numWord = !qm && !qm2 && _wordToNum(t);
  if (qm) {
    const v = Math.max(1, +qm[1]);
    draftOrder.qty = v;
    _refreshDraftField('dv-qty', v, 'qty');
    feedback = `Quantity set to ${v}.`;
    changed = true;
  } else if (qm2) {
    const v = Math.max(1, +qm2[1]);
    draftOrder.qty = v;
    _refreshDraftField('dv-qty', v, 'qty');
    feedback = `Quantity set to ${v}.`;
    changed = true;
  } else if (numWord) {
    draftOrder.qty = numWord;
    _refreshDraftField('dv-qty', numWord, 'qty');
    feedback = `Quantity set to ${numWord}.`;
    changed = true;
  }

  // ── SIZE  "size 10" / "extra large" / "size L" ──
  const sm = t.match(/\bsize\s+([a-z0-9]+)/i)
           || t.match(/\b(xs|s|m|l|xl|xxl|xxxl|2xl|3xl)\b/i)
           || t.match(/\b(extra\s+small|small|medium|large|extra\s+large)\b/i)
           || t.match(/\bsize\s*(6|7|8|9|10|11|12)\b/);
  if (sm) {
    const sval = (sm[1]||sm[0]).trim().replace(/extra large/i,'XL').replace(/extra small/i,'XS').toUpperCase();
    draftOrder.size = sval;
    _refreshDraftField('dv-size', sval, 'size');
    feedback = `Size set to ${sval}.`;
    changed = true;
  }

  // ── COLOR  "make it black" / "change color to navy" ──
  const COLORS = ['red','blue','green','black','white','yellow','orange','pink','purple',
    'grey','gray','brown','navy','beige','cream','maroon','violet','indigo','turquoise',
    'coral','gold','silver','dark blue','light blue','sky blue','royal blue',
    'dark green','olive','off white','pearl white','multicolor'];
  let bestColor = null, bestLen = 0;
  for (const c of COLORS) {
    if (t.includes(c) && c.length > bestLen) { bestColor = c; bestLen = c.length; }
  }
  if (bestColor) {
    const cval = bestColor.split(' ').map(w => w[0].toUpperCase()+w.slice(1)).join(' ');
    draftOrder.color = cval;
    _refreshDraftField('dv-color', cval, 'color');
    feedback += ` Color set to ${cval}.`;
    changed = true;
  }

  // ── INSTRUCTIONS  "add note no onions" / "gift wrap" / "add instructions ..." ──
  const nm = t.match(/(?:add\s+(?:note|notes|instruction|instructions?)\s+)(.*)/i)
           || t.match(/(?:note|notes)[:]\s*(.*)/i);
  if (nm) {
    const nval = nm[1].trim();
    draftOrder.notes = nval;
    _refreshDraftField('dv-notes', nval, 'notes');
    feedback += ` Note added: ${nval}.`;
    changed = true;
  } else if (/\b(gift\s*wrap|urgent|express|fast|fragile|no\s+onion|less\s+spice)\b/.test(t)) {
    const nval = t.replace(/^(add|with|please|i\s+want)\s*/i,'').trim();
    draftOrder.notes = nval;
    _refreshDraftField('dv-notes', nval, 'notes');
    feedback += ` Note: ${nval}.`;
    changed = true;
  }

  // ── PLATFORM override  "change to Amazon" ──
  const PLATS = {'swiggy':'Swiggy','zomato':'Zomato','dominos':"Domino's",'amazon':'Amazon',
    'flipkart':'Flipkart','myntra':'Myntra','ajio':'Ajio','blinkit':'Blinkit',
    'zepto':'Zepto','1mg':'1mg','nykaa':'Nykaa','decathlon':'Decathlon','pepperfry':'Pepperfry'};
  for (const [kw,pv] of Object.entries(PLATS)) {
    if (t.includes(kw)) {
      draftOrder.platform = pv;
      _refreshDraftField('dv-platform', pv, 'platform');
      feedback += ` Platform changed to ${pv}.`;
      changed = true; break;
    }
  }

  if (!changed) {
    feedback = "Sorry, I didn't catch that. Try saying: 'quantity 3', 'size 10', 'make it black', or 'confirm'.";
    showToast('Not understood — try a different command', 'error');
  } else {
    // Recalculate total
    _recalcDraftTotal();
    showToast('✓ Updated!');
  }

  // Update transcript display and speak feedback
  const tr = document.getElementById('vep-transcript');
  if (tr) tr.textContent = `You said: "${text}" → ${changed ? '✓ Applied' : '⚠ Not recognised'}`;
  if (feedback) speak(feedback);
}

// ── Field refresh helpers ─────────────────────────────────────────────────────
function _refreshDraftField(elId, value, field) {
  const el = document.getElementById(elId);
  if (!el) return;
  if (field === 'qty') {
    el.textContent = value;
  } else {
    el.innerHTML = value ? String(value) : '<span class="dv-empty">Not set</span>';
  }
}

function _recalcDraftTotal() {
  if (!draftOrder) return;
  const total = calcTotal(draftOrder.unitPrice || draftOrder.price, draftOrder.qty || 1);
  draftOrder.price = total;
  const tel = document.getElementById('dv-total');
  const bel = document.getElementById('dv-breakdown');
  if (tel) tel.textContent = total;
  if (bel) bel.textContent = `${draftOrder.unitPrice} × ${draftOrder.qty} ${draftOrder.unit}`;
}

function _wordToNum(t) {
  const map = {'one':1,'two':2,'three':3,'four':4,'five':5,'six':6,'seven':7,
    'eight':8,'nine':9,'ten':10,'eleven':11,'twelve':12,'fifteen':15,
    'twenty':20,'thirty':30,'fifty':50,'hundred':100};
  for (const [w,n] of Object.entries(map)) {
    if (new RegExp('\\b'+w+'\\b').test(t)) return n;
  }
  return null;
}

function draftChangeQty(delta) {
  if (!draftOrder) return;
  const v = Math.max(1, (draftOrder.qty||1) + delta);
  draftOrder.qty = v;
  _refreshDraftField('dv-qty', v, 'qty');
  _recalcDraftTotal();
}

function discardDraft() {
  draftOrder = null;
  stopDraftMic();
  document.getElementById('draft-slip-area').style.display = 'none';
  showAIResponse('Order discarded. Tap the orb to start a new order.');
  speak('Order discarded.');
}

// ─── Voice shortcuts while draft is open (called from main orb too) ───────────
function applyVoiceEditToDraft(text) {
  runDraftVoiceCmd(text);
}

// ─── Confirm draft → place order ──────────────────────────────────────────────
function confirmDraftOrder() {
  if (!draftOrder) return;
  const btn = document.querySelector('.confirm-order-btn');
  if (btn) { btn.disabled=true; btn.textContent='Placing order…'; }

  runOrderFlow(draftOrder);
}

// ═══════════════════════════════════════════════════════════════════════════════
//  ORDER FLOW  — processing overlay → confirmed order
// ═══════════════════════════════════════════════════════════════════════════════
function runOrderFlow(parsed, replacingId = null) {
  const overlay   = document.getElementById('processing-overlay');
  const isInstant = parsed.deliveryType === 'express';

  const stepTexts = [
    `Finding "${parsed.itemClean}"…`,
    `Connecting to ${parsed.platform}…`,
    `Verifying stock…`,
    `Placing order with ${parsed.seller}…`,
    'Generating order slip…',
  ];
  stepTexts.forEach((txt, i) => {
    const el = document.getElementById('step'+(i+1));
    if (el) el.lastChild.textContent = txt;
  });

  overlay.classList.add('active');
  [1,2,3,4,5].forEach(i => { document.getElementById('step'+i).className='p-step'; });
  let delay = 0;
  [1,2,3,4,5].forEach((num, idx) => {
    setTimeout(() => {
      if (idx>0) document.getElementById('step'+idx).classList.add('done');
      document.getElementById('step'+num).classList.add('active');
    }, delay);
    delay += 500;
  });

  setTimeout(() => {
    document.getElementById('step5').classList.add('done');
    overlay.classList.remove('active');

    // Cancel replaced order (modify flow)
    if (replacingId) {
      const old = orders.find(o => o.id === replacingId);
      if (old) { old.status='cancelled'; old.deleted=true; }
    }

    const orderId = genId();
    const now     = new Date();

    const order = {
      id:           orderId,
      item:         parsed.itemClean || parsed.item,   // support both field names
      emoji:        parsed.emoji         || '🛒',
      qty:          parsed.qty           || 1,
      unit:         parsed.unit          || 'piece',
      size:         parsed.size          || null,
      color:        parsed.color         || null,
      notes:        parsed.notes         || null,
      unitPrice:    parsed.unitPrice     || parsed.price || '₹299',
      price:        parsed.price         || '₹299',
      seller:       parsed.seller,
      platform:     parsed.platform,
      platformColor:parsed.platformColor || '#7c6af7',
      category:     parsed.category      || 'other',
      deliveryTime: parsed.deliveryTime  || '2-4 days',
      deliveryFee:  parsed.deliveryFee   || 'Free',
      deliveryType: parsed.deliveryType  || 'standard',
      brand:        parsed.brand         || null,
      rating:       parsed.rating        || null,
      reviews:      parsed.reviews       || null,
      restaurantName:    parsed.restaurantName    || null,
      restaurantRating:  parsed.restaurantRating  || null,
      restaurantAddress: parsed.restaurantAddress || null,
      replacedOrderId:   replacingId     || null,
      status:       'placed',
      createdAt:    now.toISOString(),
      timeStr:      now.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}),
      dateStr:      now.toLocaleDateString(),
      deleted:      false,
    };

    orders.unshift(order);
    saveOrders();
    draftOrder = null;
    modifyTarget = null;
    updateOrderCount();

    const qtyLabel = order.qty>1 ? `${order.qty} ${order.unit} of ` : '';
    const isModify = !!replacingId;

    if (isModify) {
      const attrs = [
        order.size  ? `Size: ${order.size}`   : '',
        order.color ? `Color: ${order.color}` : '',
        order.qty > 1 ? `Qty: ${order.qty} ${order.unit}` : '',
      ].filter(Boolean).join(' · ');

      showToast(`✅ Order updated! ${order.emoji} ${order.item}${attrs ? ' — '+attrs : ''} — ${order.price}`);
      speak(`Order updated! Your ${order.item} has been modified. Total is ${order.price}. Delivery in ${order.deliveryTime}.`);

      // Switch to orders page and re-render with updated data
      document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
      document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
      document.getElementById('page-orders').classList.add('active');
      document.getElementById('btn-orders').classList.add('active');

      // renderOrders right now — order is already in array
      renderOrders();

      // Highlight the new card
      setTimeout(() => {
        const newCard = document.getElementById('card-' + orderId);
        if (newCard) {
          newCard.style.transition = 'border-color .3s, box-shadow .3s';
          newCard.style.borderColor = 'rgba(52,211,153,0.7)';
          newCard.style.boxShadow   = '0 0 20px rgba(52,211,153,0.25)';
          newCard.scrollIntoView({ behavior:'smooth', block:'nearest' });
          setTimeout(() => { newCard.style.borderColor=''; newCard.style.boxShadow=''; }, 2500);
        }
      }, 100);
    } else {
      // Normal new order from Home page
      showAIResponse(`✅ Order placed! ${qtyLabel}"${order.item}" via ${order.platform} — ${order.price}. Delivery: ${order.deliveryTime}. ID: ${orderId}`);
      renderConfirmedSlip(order);
      document.getElementById('draft-slip-area').style.display = 'none';
      showToast(`${order.emoji} ${order.qty>1?order.qty+'× ':''}${order.item} ordered!`);
      speak(`Order placed! Your ${order.item} will be delivered in ${order.deliveryTime}.`);
    }

    // Status progression
    setTimeout(()=>{ const o=orders.find(x=>x.id===orderId); if(o&&!o.deleted){o.status='preparing';saveOrders();} }, isInstant?10000:15000);
    setTimeout(()=>{ const o=orders.find(x=>x.id===orderId); if(o&&!o.deleted){o.status='delivered';saveOrders();renderOrders();} }, isInstant?28000:50000);

  }, delay+200);
}

// ─── Confirmed slip (read-only, shown after placing) ─────────────────────────
function renderConfirmedSlip(order) {
  const slip   = document.getElementById('confirmed-slip');
  const isFood = order.category === 'food';
  const hasQty = order.qty > 1;

  const attrRow = [
    order.size  ? `<div class="slip-row"><span>Size</span><strong>${order.size}</strong></div>`   : '',
    order.color ? `<div class="slip-row"><span>Color</span><strong>${order.color}</strong></div>` : '',
    order.notes ? `<div class="slip-row"><span>Notes</span><strong>${order.notes}</strong></div>` : '',
  ].join('');

  const qtyRow = hasQty ? `
    <div class="slip-row"><span>Quantity</span><strong>${order.qty} ${order.unit}</strong></div>` : '';

  const platformObj = PLATFORMS[order.platformKey] || {};
  const searchUrl   = order.searchUrl || (platformObj.searchUrl ? platformObj.searchUrl(order.item) : '#');

  slip.innerHTML = `
    <div class="slip-header">
      <div>
        <div class="ai-label" style="margin-bottom:4px">Order Confirmed</div>
        <div class="slip-title">${order.emoji} ${order.item}
          ${hasQty ? `<span class="qty-badge">× ${order.qty} ${order.unit}</span>` : ''}
        </div>
      </div>
      <span class="slip-badge">✓ Placed</span>
    </div>

    <div class="platform-pill" style="--pc:${order.platformColor||'#7c6af7'}">
      ${order.platformLogo || getPlatformLogo(order.platform)}
      <span>${order.platform}</span>
      ${order.deliveryType==='express'?'<span class="express-tag">⚡ Express</span>':''}
    </div>

    <!-- Real platform link -->
    <a class="platform-link-banner" href="${searchUrl}" target="_blank" rel="noopener">
      <span>🔗 View "${order.item}" on ${order.platform} ↗</span>
      <span style="font-size:.68rem;opacity:.7">Opens real platform</span>
    </a>

    ${attrRow}
    ${qtyRow}
    <div class="slip-row"><span>Delivery estimate</span><strong>${order.deliveryTime}</strong></div>
    <div class="slip-row"><span>Delivery fee</span><strong>${order.deliveryFee}</strong></div>
    <div class="slip-row"><span>Order ID</span><strong class="order-id-text">${order.id}</strong></div>
    <div class="slip-row"><span>Placed at</span><strong>${order.timeStr}, ${order.dateStr}</strong></div>

    <div class="slip-actions">
      <button class="slip-btn primary" onclick="window.open('${searchUrl}','_blank','noopener')">Open ${order.platform} ↗</button>
      <button class="slip-btn ghost"   onclick="showPage('orders')">My Orders</button>
      <button class="slip-btn ghost"   onclick="openModifyPanel('${order.id}')">✏️ Modify</button>
      <button class="slip-btn danger"  onclick="deleteOrderById('${order.id}',true)">Cancel</button>
    </div>
  `;
  slip.style.display = 'block';
  slip.scrollIntoView({behavior:'smooth', block:'nearest'});
}

// ═══════════════════════════════════════════════════════════════════════════════
//  MODIFY FLOW  — 100% voice controlled
// ═══════════════════════════════════════════════════════════════════════════════

let modMicActive      = false;
let modRecognition    = null;
let modState          = {};   // live editable copy of the order being modified

function openModifyPanel(orderId) {
  const order = orders.find(o => o.id === orderId);
  if (!order || order.deleted) return;
  modifyTarget = orderId;

  showPage('orders');
  document.querySelectorAll('.modify-panel').forEach(el => el.remove());

  // Copy current order values into live state
  modState = {
    qty:       order.qty       ?? 1,
    unit:      order.unit      || 'piece',
    size:      order.size      ?? '',
    color:     order.color     ?? '',
    unitPrice: order.unitPrice || order.price || '₹299',
    notes:     order.notes     ?? '',
    price:     order.price     || '₹299',
  };

  const isFood = order.category === 'food';

  const sizeRow = !isFood ? `
    <div class="mod-row">
      <div class="mod-row-label">Size</div>
      <div class="mod-row-value" id="mv-size">${modState.size || '<span class="dv-empty">Not set</span>'}</div>
    </div>` : '';

  const colorRow = !isFood ? `
    <div class="mod-row">
      <div class="mod-row-label">Color</div>
      <div class="mod-row-value" id="mv-color">${modState.color || '<span class="dv-empty">Not set</span>'}</div>
    </div>` : '';

  const panel = document.createElement('div');
  panel.className = 'modify-panel';
  panel.id = 'modify-' + orderId;
  panel.innerHTML = `
    <div class="mod-header">
      <div>
        <div style="font-size:.68rem;color:var(--amber);letter-spacing:.5px;text-transform:uppercase;margin-bottom:2px">Modifying Order</div>
        <div style="font-size:.95rem;font-weight:600">${order.emoji} ${order.item}</div>
        <div style="font-size:.72rem;color:var(--muted);margin-top:2px">${getPlatformLogo(order.platform)} ${order.platform} · ${order.seller}</div>
      </div>
      <button class="mod-close" onclick="closeModifyPanel()">✕</button>
    </div>

    <!-- Current values — read only, updated by voice -->
    <div class="mod-details">
      <div class="mod-row">
        <div class="mod-row-label">Quantity</div>
        <div class="mod-row-value qty-control-row">
          <button class="qty-btn" onclick="modChangeQty(-1)">−</button>
          <span class="qty-display" id="mv-qty">${modState.qty}</span>
          <span class="qty-unit-lbl">${modState.unit}</span>
          <button class="qty-btn" onclick="modChangeQty(1)">+</button>
        </div>
      </div>
      ${sizeRow}
      ${colorRow}
      <div class="mod-row">
        <div class="mod-row-label">Unit Price</div>
        <div class="mod-row-value" id="mv-unitprice">${modState.unitPrice}</div>
      </div>
      <div class="mod-row">
        <div class="mod-row-label">Instructions</div>
        <div class="mod-row-value" id="mv-notes">${modState.notes || '<span class="dv-empty">None</span>'}</div>
      </div>
    </div>

    <!-- Live total -->
    <div class="mod-total-row">
      <span>New Total</span>
      <div>
        <strong id="mv-total">${modState.price}</strong>
        <div style="font-size:.68rem;color:var(--muted);margin-top:2px" id="mv-breakdown">${modState.unitPrice} × ${modState.qty} ${modState.unit}</div>
      </div>
    </div>

    <!-- VOICE CONTROL PANEL -->
    <div class="voice-edit-panel" style="margin-top:12px">
      <div class="vep-header">
        <div class="vep-title">🎙️ Speak to modify</div>
        <div class="vep-status" id="mvep-status">Ready</div>
      </div>
      <div class="vep-transcript" id="mvep-transcript">Tap the mic and say what you want to change…</div>
      <div class="vep-commands">
        <span class="vep-cmd" onclick="runModVoiceCmd('change quantity to 3')">"quantity 3"</span>
        <span class="vep-cmd" onclick="runModVoiceCmd('size 10')">"size 10"</span>
        <span class="vep-cmd" onclick="runModVoiceCmd('make it black')">"make it black"</span>
        <span class="vep-cmd" onclick="runModVoiceCmd('size extra large')">"size extra large"</span>
        <span class="vep-cmd" onclick="runModVoiceCmd('add note gift wrap')">"add note gift wrap"</span>
        <span class="vep-cmd" onclick="runModVoiceCmd('confirm changes')">"confirm changes"</span>
        <span class="vep-cmd" onclick="runModVoiceCmd('cancel')">"cancel"</span>
      </div>
      <button class="draft-mic-btn" id="mod-mic-btn" onclick="toggleModMic()">
        <span id="mod-mic-icon">🎙️</span>
        <span id="mod-mic-label">Tap to modify by voice</span>
      </button>
    </div>

    <!-- ── SAVE BAR — always visible, updates after every voice change ── -->
    <div class="mod-save-bar" id="mod-save-bar">
      <div class="mod-save-left">
        <div class="mod-save-label">Changes made</div>
        <div class="mod-changes-summary" id="mod-changes-summary">No changes yet</div>
      </div>
      <div class="mod-save-actions">
        <button class="mod-save-btn" id="mod-save-btn" onclick="applyModify(modifyTarget)" disabled>
          💾 Save Changes
        </button>
        <button class="mod-discard-btn" onclick="closeModifyPanel()">✕</button>
      </div>
    </div>
  `;

  const card = document.getElementById('card-' + orderId);
  if (card) card.after(panel);
  else document.getElementById('orders-list').prepend(panel);

  panel.scrollIntoView({ behavior:'smooth', block:'nearest' });
  speak(`Modify panel opened for ${order.item}. Tap the mic and say what you'd like to change — quantity, size, color, or instructions. Then tap Save Changes.`);
}

// ── Modify mic ────────────────────────────────────────────────────────────────
function toggleModMic() {
  if (modMicActive) stopModMic(); else startModMic();
}

function startModMic() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { showToast('Voice not supported','error'); return; }

  modRecognition = new SR();
  modRecognition.lang = 'en-IN';
  modRecognition.continuous = false;
  modRecognition.interimResults = true;

  modRecognition.onresult = (e) => {
    const t = Array.from(e.results).map(x => x[0].transcript).join(' ');
    const el = document.getElementById('mvep-transcript');
    if (el) el.textContent = t;
    if (e.results[e.results.length-1].isFinal) {
      stopModMic();
      runModVoiceCmd(t);
    }
  };
  modRecognition.onerror = () => stopModMic();
  modRecognition.onend   = () => stopModMic();

  modMicActive = true;
  _setModMicUI(true);
  try { modRecognition.start(); } catch(e) {}
  speak('Go ahead, what would you like to change?');
}

function stopModMic() {
  modMicActive = false;
  if (modRecognition) { try { modRecognition.stop(); } catch(e){} }
  _setModMicUI(false);
}

function _setModMicUI(on) {
  const btn  = document.getElementById('mod-mic-btn');
  const icon = document.getElementById('mod-mic-icon');
  const lbl  = document.getElementById('mod-mic-label');
  const sts  = document.getElementById('mvep-status');
  if (btn)  btn.classList.toggle('listening', on);
  if (icon) icon.textContent = on ? '🔴' : '🎙️';
  if (lbl)  lbl.textContent  = on ? 'Listening… speak now' : 'Tap to modify by voice';
  if (sts)  sts.textContent  = on ? '● Listening' : 'Ready';
  if (!on) {
    const tr = document.getElementById('mvep-transcript');
    if (tr && tr.textContent === '') tr.textContent = 'Tap the mic and say what you want to change…';
  }
}

// ── Parse and apply voice command to modify state ─────────────────────────────
function runModVoiceCmd(text) {
  const t = text.toLowerCase().trim();
  let changed = false;
  let feedback = '';

  // ── CONFIRM / SAVE ──
  if (/\b(confirm|yes|apply|save|done|proceed|place)\b/.test(t) && !/\b(cancel|no|discard)\b/.test(t)) {
    if (!modifyTarget) return;
    speak('Saving your changes now.');
    setTimeout(() => applyModify(modifyTarget), 400);
    return;
  }

  // ── CANCEL / CLOSE ──
  if (/\b(cancel|close|discard|never mind)\b/.test(t)) {
    speak('Modification cancelled.');
    closeModifyPanel();
    return;
  }

  // ── QUANTITY ──
  const qm = t.match(/(?:change\s+(?:quantity|qty)|(?:quantity|qty)\s+to|make\s+it|set\s+(?:quantity|qty)(?:\s+to)?)\s+(\d+)/);
  const qm2 = !qm && t.match(/^(\d+)\s*(?:pieces?|pcs?|pairs?|plates?|kg|packets?)?$/);
  const qWord = !qm && !qm2 && _wordToNum(t);
  if (qm) {
    const v = Math.max(1, +qm[1]);
    modState.qty = v;
    _refreshModField('mv-qty', v, 'qty');
    feedback = `Quantity set to ${v}.`;
    changed = true;
  } else if (qm2) {
    const v = Math.max(1, +qm2[1]);
    modState.qty = v;
    _refreshModField('mv-qty', v, 'qty');
    feedback = `Quantity set to ${v}.`;
    changed = true;
  } else if (qWord) {
    modState.qty = qWord;
    _refreshModField('mv-qty', qWord, 'qty');
    feedback = `Quantity set to ${qWord}.`;
    changed = true;
  }

  // ── SIZE ──
  const sm = t.match(/\bsize\s+([a-z0-9]+)/i)
           || t.match(/\b(xs|s|m|l|xl|xxl|xxxl|2xl|3xl)\b/i)
           || t.match(/\b(extra\s+small|small|medium|large|extra\s+large)\b/i);
  if (sm) {
    const sval = (sm[1]||sm[0]).replace(/extra large/i,'XL').replace(/extra small/i,'XS').toUpperCase().trim();
    modState.size = sval;
    _refreshModField('mv-size', sval, 'text');
    feedback += ` Size set to ${sval}.`;
    changed = true;
  }

  // ── COLOR ──
  const COLORS = ['red','blue','green','black','white','yellow','orange','pink','purple',
    'grey','gray','brown','navy','beige','cream','maroon','violet','indigo','turquoise',
    'coral','gold','silver','dark blue','light blue','sky blue','royal blue',
    'dark green','olive','off white','pearl white','multicolor'];
  let bestColor = null, bestLen = 0;
  for (const c of COLORS) {
    if (t.includes(c) && c.length > bestLen) { bestColor = c; bestLen = c.length; }
  }
  if (bestColor) {
    const cval = bestColor.split(' ').map(w => w[0].toUpperCase()+w.slice(1)).join(' ');
    modState.color = cval;
    _refreshModField('mv-color', cval, 'text');
    feedback += ` Color set to ${cval}.`;
    changed = true;
  }

  // ── NOTES / INSTRUCTIONS ──
  const nm = t.match(/(?:add\s+(?:note|notes|instruction|instructions?)\s+)(.*)/i)
           || t.match(/(?:note|notes)[:]\s*(.*)/i);
  if (nm) {
    const nval = nm[1].trim();
    modState.notes = nval;
    _refreshModField('mv-notes', nval, 'text');
    feedback += ` Note: ${nval}.`;
    changed = true;
  } else if (/\b(gift\s*wrap|urgent|express|fast|fragile|no\s+onion|less\s+spice)\b/.test(t)) {
    const nval = t.replace(/^(add|with|please|i\s+want)\s*/i,'').trim();
    modState.notes = nval;
    _refreshModField('mv-notes', nval, 'text');
    feedback += ` Note: ${nval}.`;
    changed = true;
  }

  if (!changed) {
    feedback = "Didn't catch that. Try: 'quantity 3', 'size L', 'make it black', 'confirm changes'.";
    showToast('Not understood — try again', 'error');
  } else {
    _recalcModTotal(); // recalcs total AND refreshes save bar
    showToast('✓ Updated!');
  }

  const tr = document.getElementById('mvep-transcript');
  if (tr) tr.textContent = `"${text}" → ${changed ? '✓ Applied' : '⚠ Not recognised'}`;
  if (feedback) speak(feedback);
}

function _refreshModField(elId, value, type) {
  const el = document.getElementById(elId);
  if (!el) return;
  if (type === 'qty') {
    el.textContent = value;
  } else {
    el.innerHTML = value ? String(value) : '<span class="dv-empty">Not set</span>';
  }
}

function _recalcModTotal() {
  const total = calcTotal(modState.unitPrice, modState.qty);
  modState.price = total;
  const tel = document.getElementById('mv-total');
  const bel = document.getElementById('mv-breakdown');
  if (tel) tel.textContent = total;
  if (bel) bel.textContent = `${modState.unitPrice} × ${modState.qty} ${modState.unit}`;
  _refreshSaveBar();
}

function _refreshSaveBar() {
  const orderId = modifyTarget;
  if (!orderId) return;
  const orig = orders.find(o => o.id === orderId);
  if (!orig) return;

  const norm = v => (v === null || v === undefined) ? '' : String(v).trim();
  const changes = [];

  if ((modState.qty || 1) !== (orig.qty || 1))
    changes.push(`Qty: ${orig.qty||1} → <b>${modState.qty} ${modState.unit}</b>`);
  if (modState.size !== '' && norm(modState.size) !== norm(orig.size))
    changes.push(`Size: ${norm(orig.size)||'—'} → <b>${norm(modState.size)}</b>`);
  if (modState.color !== '' && norm(modState.color) !== norm(orig.color))
    changes.push(`Color: ${norm(orig.color)||'—'} → <b>${norm(modState.color)}</b>`);
  if (modState.notes !== '' && norm(modState.notes) !== norm(orig.notes))
    changes.push(`Notes: <b>${norm(modState.notes)}</b>`);

  const newTotal = calcTotal(modState.unitPrice || orig.unitPrice || orig.price, modState.qty || orig.qty || 1);
  if (newTotal !== orig.price)
    changes.push(`Total: ${orig.price} → <b>${newTotal}</b>`);

  const summaryEl = document.getElementById('mod-changes-summary');
  const saveBtn   = document.getElementById('mod-save-btn');

  if (changes.length === 0) {
    if (summaryEl) summaryEl.innerHTML = 'No changes yet';
    if (saveBtn)   { saveBtn.disabled = true; saveBtn.classList.remove('has-changes'); }
  } else {
    if (summaryEl) summaryEl.innerHTML = changes.join(' &nbsp;·&nbsp; ');
    if (saveBtn)   { saveBtn.disabled = false; saveBtn.classList.add('has-changes'); }
  }
}

function modChangeQty(delta) {
  const v = Math.max(1, (modState.qty||1) + delta);
  modState.qty = v;
  _refreshModField('mv-qty', v, 'qty');
  _recalcModTotal(); // also calls _refreshSaveBar
}

// ── Verify strip ──────────────────────────────────────────────────────────────
function showModVerify() {
  const strip   = document.getElementById('mod-verify-strip');
  const summary = document.getElementById('mod-verify-summary');
  if (!strip) return;

  const orderId = modifyTarget;
  const orig    = orders.find(o => o.id === orderId);
  if (!orig) return;

  // Normalize: treat null/undefined/'' as the same for comparison
  const norm = v => (v === null || v === undefined) ? '' : String(v).trim();

  const lines = [];
  if ((modState.qty || 1) !== (orig.qty || 1))
    lines.push(`Quantity: ${orig.qty || 1} ${orig.unit||'piece'} → <strong>${modState.qty} ${modState.unit||orig.unit||'piece'}</strong>`);
  if (norm(modState.size)  !== norm(orig.size))
    lines.push(`Size: ${norm(orig.size)||'—'} → <strong>${norm(modState.size)||'—'}</strong>`);
  if (norm(modState.color) !== norm(orig.color))
    lines.push(`Color: ${norm(orig.color)||'—'} → <strong>${norm(modState.color)||'—'}</strong>`);
  if (norm(modState.notes) !== norm(orig.notes))
    lines.push(`Notes: ${norm(orig.notes)||'—'} → <strong>${norm(modState.notes)||'—'}</strong>`);

  // Always show new total
  const newTotal = calcTotal(modState.unitPrice || orig.unitPrice || orig.price, modState.qty || orig.qty || 1);
  if (newTotal !== orig.price)
    lines.push(`Total: ${orig.price} → <strong>${newTotal}</strong>`);

  if (lines.length === 0) {
    speak('No changes detected yet. Make a change first, then say confirm.');
    showToast('No changes made yet — speak a change first', 'error');
    return;
  }

  summary.innerHTML = lines.join('<br>');
  strip.style.display = 'block';
  strip.scrollIntoView({ behavior:'smooth', block:'nearest' });
  speak(`Ready to update. ${lines.length} change${lines.length>1?'s':''} detected. Tap Yes to apply.`);
}

function hideModVerify() {
  const strip = document.getElementById('mod-verify-strip');
  if (strip) strip.style.display = 'none';
}

function closeModifyPanel() {
  stopModMic();
  document.querySelectorAll('.modify-panel').forEach(el => el.remove());
  modifyTarget = null;
  modState     = {};
}

function applyModify(orderId) {
  // Use modifyTarget as source of truth — the HTML-baked orderId can get stale
  const resolvedId = modifyTarget || orderId;
  const order = orders.find(o => o.id === resolvedId);
  if (!order) {
    showToast('Order not found — please try again', 'error');
    speak('Could not find the order to update.');
    return;
  }

  const qty       = Number(modState.qty)       || order.qty  || 1;
  const unit      = modState.unit              || order.unit || 'piece';
  const size      = (modState.size  !== undefined && modState.size  !== '') ? modState.size  : (order.size  || null);
  const color     = (modState.color !== undefined && modState.color !== '') ? modState.color : (order.color || null);
  const notes     = (modState.notes !== undefined && modState.notes !== '') ? modState.notes : (order.notes || null);
  const unitPrice = modState.unitPrice || order.unitPrice || order.price || '₹299';
  const total     = calcTotal(unitPrice, qty);

  // Snapshot the full newParsed BEFORE closing panel (closeModifyPanel clears modState)
  const newParsed = {
    ...order,
    itemClean:     order.item,
    qty,  unit,  size,  color,  notes,  unitPrice,
    price:         total,
    deliveryTime:  order.deliveryTime || '2-4 days',
    deliveryFee:   order.deliveryFee  || 'Free',
    deliveryType:  order.deliveryType || 'standard',
    platform:      order.platform,
    platformColor: order.platformColor,
    seller:        order.seller,
    category:      order.category,
    emoji:         order.emoji,
    brand:         order.brand,
    rating:        order.rating,
    reviews:       order.reviews,
    restaurantName:    order.restaurantName,
    restaurantRating:  order.restaurantRating,
    restaurantAddress: order.restaurantAddress,
  };

  // Close panel first, THEN run flow (panel close removes DOM, flow adds new order)
  closeModifyPanel();

  console.log('applyModify — running flow with:', { qty, size, color, notes, unitPrice, total, item: order.item });

  runOrderFlow(newParsed, resolvedId);
  speak(`Updating your ${order.item}. New total is ${total}.`);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function showAIResponse(text) {
  document.getElementById('ai-response-text').textContent = text;
  document.getElementById('ai-response-area').classList.add('visible');
}

function getPlatformLogo(platform) {
  const m = {'Swiggy':'🟠','Zomato':'🔴',"Domino's":'🔵','Amazon':'🟡',
    'Flipkart':'🔷','Myntra':'🩷','Ajio':'🟣','Blinkit':'🟡',
    'Zepto':'🟣','1mg':'💊','Nykaa':'🌸','Decathlon':'🏅','Pepperfry':'🛋️'};
  return m[platform] || '🛒';
}

// ─── Find order by spoken text — fuzzy multi-word match ───────────────────────
function findOrderInText(lower) {
  // Strip common intent words so only item keywords remain
  const stripped = lower
    .replace(/\b(delete|cancel|remove|stop|order|my|the|an|a|of|please|i want to|i need to)\b/g, '')
    .trim();

  if (!stripped) return null;

  // Score each active order against the stripped query
  let bestScore = 0;
  let bestOrder = null;

  for (const o of orders) {
    if (o.deleted) continue;
    const itemLower = o.item.toLowerCase();
    let score = 0;

    // Exact substring match — strongest signal
    if (lower.includes(itemLower)) {
      score += itemLower.length * 3;
    }
    // Word-by-word match
    const queryWords  = stripped.split(/\s+/).filter(w => w.length > 2);
    const itemWords   = itemLower.split(/\s+/).filter(w => w.length > 2);
    for (const qw of queryWords) {
      for (const iw of itemWords) {
        if (iw === qw)                              { score += qw.length * 2; break; }
        if (iw.startsWith(qw) && qw.length >= 3)   { score += qw.length;     break; }
        if (qw.startsWith(iw) && iw.length >= 3)   { score += iw.length;     break; }
      }
    }

    if (score > bestScore) { bestScore = score; bestOrder = o; }
  }

  return bestScore >= 3 ? bestOrder : null;
}

// ─── Delete / Cancel ──────────────────────────────────────────────────────────
function deleteLatestOrder() {
  const a = orders.find(o => !o.deleted);
  if (!a) { showAIResponse('No active orders to cancel.'); speak('You have no active orders.'); return; }
  deleteOrderById(a.id, true);
}

function deleteOrderById(id, withVoice = false) {
  const o = orders.find(x => x.id === id);
  if (!o) return;

  o.deleted = true;
  o.status  = 'cancelled';
  saveOrders();

  // Safe: confirmed-slip only exists on Home page
  const slip = document.getElementById('confirmed-slip');
  if (slip) slip.style.display = 'none';

  showToast(`🗑️ "${o.item}" cancelled`, 'error');

  // Show response in whichever panel is visible
  showAIResponse(`✅ "${o.item}" (${o.id}) has been cancelled and removed from your orders.`);
  document.getElementById('ai-response-area').classList.add('visible');

  if (withVoice) speak(`Done! Your order of ${o.item} has been cancelled.`);

  updateOrderCount();
  renderOrders();

  // If on orders page, navigate there to show the change
  const ordersPage = document.getElementById('page-orders');
  if (ordersPage && ordersPage.classList.contains('active')) {
    // already on orders page, renderOrders() above is enough
  } else {
    // Navigate to orders to confirm deletion visually
    showPage('orders');
  }
}

// ─── Order count badge ────────────────────────────────────────────────────────
function updateOrderCount() {
  const n  = orders.filter(o=>!o.deleted).length;
  const el = document.getElementById('order-count');
  if (el) el.textContent = n>0 ? n : '';
}

// ─── Orders page ──────────────────────────────────────────────────────────────
function filterOrders(f, btn) {
  currentFilter = f;
  document.querySelectorAll('.filter-tab').forEach(t=>t.classList.remove('active'));
  btn.classList.add('active');
  renderOrders();
}

function renderOrders() {
  const list  = document.getElementById('orders-list');
  const empty = document.getElementById('empty-state');

  let filtered = orders.filter(o=>!o.deleted);
  if (currentFilter==='active')    filtered = filtered.filter(o=>o.status!=='delivered'&&o.status!=='cancelled');
  if (currentFilter==='delivered') filtered = filtered.filter(o=>o.status==='delivered');

  if (!filtered.length) { list.innerHTML=''; empty.style.display='block'; return; }
  empty.style.display = 'none';

  const SL = {placed:'Placed',preparing:'Preparing',delivered:'Delivered',cancelled:'Cancelled'};
  const TL = ['Placed','Preparing','Out for Delivery','Delivered'];

  list.innerHTML = filtered.map(o => {
    const si = o.status==='placed'?0:o.status==='preparing'?1:o.status==='delivered'?3:-1;
    const tl = TL.map((s,i)=>`
      <div class="tl-step">
        <div class="tl-dot ${i<si?'done':i===si?'current':''}"></div>
        <div class="tl-label ${i<si?'done':i===si?'current':''}">${s}</div>
      </div>`).join('');

    const attrs = [
      o.size  ? `<span class="attr-tag">📐 ${o.size}</span>`  : '',
      o.color ? `<span class="attr-tag">🎨 ${o.color}</span>` : '',
      o.notes ? `<span class="attr-tag">📝 ${o.notes}</span>` : '',
    ].filter(Boolean).join('');

    return `
    <div class="order-card" id="card-${o.id}">
      <div class="order-main">
        <div class="order-emoji">${o.emoji||'🛒'}</div>
        <div class="order-info">
          <div class="order-name">
            ${o.item}
            ${o.qty>1?`<span class="qty-badge-sm">× ${o.qty} ${o.unit}</span>`:''}
          </div>
          <div class="order-meta">
            <span style="color:${o.platformColor||'var(--accent)'};">${getPlatformLogo(o.platform)} ${o.platform}</span>
            · ${o.seller||o.restaurantName||''} · ${o.timeStr} ${o.dateStr}
          </div>
          ${attrs?`<div class="order-attrs">${attrs}</div>`:''}
          ${o.restaurantAddress?`<div class="order-meta" style="margin-top:2px">📍 ${o.restaurantAddress}</div>`:''}
        </div>
      </div>
      <div class="order-right">
        <span class="order-status status-${o.status}">${SL[o.status]||o.status}</span>
        <span class="order-price">${o.price}</span>
        ${o.qty>1?`<span style="font-size:.68rem;color:var(--muted)">${o.unitPrice} × ${o.qty}</span>`:''}
      </div>
      ${si>=0?`<div class="order-timeline">${tl}</div>`:''}
      <div class="order-actions">
        <button class="order-action-btn" title="Order ID">📋 ${o.id}</button>
        <button class="order-action-btn">🚚 ${o.deliveryTime||''}</button>
        ${o.status!=='delivered'&&o.status!=='cancelled'?`
          <button class="order-action-btn modify" onclick="openModifyPanel('${o.id}')">✏️ Modify</button>
          <button class="order-action-btn delete" onclick="deleteOrderById('${o.id}', false)">🗑️ Cancel</button>
        `:''}
      </div>
    </div>`;
  }).join('');
}

// ─── Init ─────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('manual-input').addEventListener('keydown', e => {
    if (e.key==='Enter') processManualInput();
  });
  window.speechSynthesis && window.speechSynthesis.getVoices();
  renderOrders();
  updateOrderCount();
});
