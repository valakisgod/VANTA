// ------------------------------------------------------------------
// همون منطقِ تشخیصِ آگهی که توی pardis-live.html استفاده می‌شه، عیناً پورت‌شده
// به Node.js تا سرویسِ ربات دقیقاً همون‌طوری آگهی‌ها رو تشخیص بده که خودِ برنامه می‌ده.
// ------------------------------------------------------------------
'use strict';

function normalizeNumbers(text) {
  const fa = '۰۱۲۳۴۵۶۷۸۹', ar = '٠١٢٣٤٥٦٧٨٩';
  return text.replace(/[۰-۹٠-٩]/g, ch => {
    let i = fa.indexOf(ch); if (i === -1) i = ar.indexOf(ch);
    return i === -1 ? ch : String(i);
  }).replace(/٬/g, ',').replace(/٫/g, '.');
}

function normalizeChars(text) {
  return text
    .replace(/[‌‍‎‏]/g, ' ')
    .replace(/[ً-ْ]/g, '')
    .replace(/ي/g, 'ی').replace(/ك/g, 'ک');
}

const zoneRe = /(?:زون|zone|ز|ض|ظ|ذ|z)\s*[:\-]?\s*([1-5])(?!\d)/i;
const kuhsarRe = /کوهسار/;
const ghadirOnlyRe = /غدیر/;
const blockRe = /(?:بلوک|بلاک|ب)\s*[:\-]?\s*(\d{1,3})(?!\d)/i;
const floorRe = /(?:طبقه|ط)\s*[:\-]?\s*(\d{1,2})(?!\d)/i;
const groundFloorRe = /هم\s*کف/i;
const priceSlashRe = /(?<!\d)(\d{1,2})\s*[/.,]\s*(\d{3})(?!\d)/;
// شکلِ خیلی فشرده‌ای که در فایل‌های واقعی دیده می‌شود: «9,0ص» یعنی 9/000.
// عمداً فقط صفرِ تک‌رقمی + «ص/صافی» را می‌پذیریم تا هر اعشار مبهمی را قیمت فرض نکنیم.
const priceShortZeroRe = /(?<!\d)(\d{1,2})\s*[/.,]\s*0\s*(?:ص|صافی)(?![آ-ی])/;
const priceFlatRe = /(?<!\d)([1-9]\d{3,4})(?!\d)/;
const phoneRe = /(?<!\d)(0[ \t\u00a0]*9(?:[ \t\u00a0-]*\d){9}|9\d{9})(?!\d)/;
function stripPhoneNumbers(text){
  return text.replace(new RegExp(phoneRe.source,'g'),' ');
}
// Preserve the written price token; numeric amount is for calculations only.
function sourceMeterPriceText(raw){
  const m=String(raw||'').match(/متری[ \t]*[:：]?[ \t]*[۰-۹٠-٩0-9]+(?:[\/.,٬٫][۰-۹٠-٩0-9]+)?(?:[ \t]*(?:میلیون(?:[ \t]+تومان)?|تومان))?/);
  return m?m[0]:null;
}
function sourcePriceText(raw,token){
  if(!token||!raw)return token;
  const offsets=[];let flat='';
  const original=String(raw);
  for(let i=0;i<original.length;i++){
    const c=normalizeNumbers(normalizeChars(original[i]));
    flat+=c;for(let j=0;j<c.length;j++)offsets.push(i);
  }
  const masked=flat.replace(/(?<!\d)(0[ \t\u00a0]*9(?:[ \t\u00a0-]*\d){9}|9\d{9})(?!\d)/g,m=>' '.repeat(m.length));
  const digits=normalizeNumbers(String(token)).match(/\d+/g);
  if(!digits)return token;
  const numeric=digits.join('[ \\t]*[/.,][ \\t]*');
  const unit='(?:صافی|ص(?![آ-ی])|میلیارد(?:[ \\t]+تومان)?|میلیون(?:[ \\t]+تومان)?|تومان|ت(?![آ-ی]))';
  const base='(?<![\\d/.,])'+numeric+'(?![\\d/.,])';
  const matches=[...masked.matchAll(new RegExp(base+'[ \\t]*'+unit,'g'))];
  let m=matches.length===1?matches[0]:null;
  if(!m){
    const re=digits.length===1&&digits[0].length<=2?new RegExp('^[ \\t]*'+numeric+'[ \\t]*
  const m=text.match(/(?<![\d/.,])([1-9]\d?)[ \t]*(?:صافی|ص)(?![آ-ی])/);
  return m?{price:Number(m[1])*1000,priceText:m[0]}:{price:null,priceText:null};
}
const letterBoundary = '(?<![آ-ی])%s(?![آ-ی])';
const phase11Re = /فاز\s*[:\-]?\s*(?:11|یازده)(?!\d)|(?<![آ-ی])ف(?![آ-ی])\s*[:\-]?\s*11(?!\d)/i;
const phaseAnyRe = /(?:فاز|(?<![آ-ی])ف(?![آ-ی]))\s*[:\-]?\s*(\d{1,2}|یازده)(?!\d)/gi;
const buyerRe = /خریدار|خواهان|خرید\s*داریم|خریداریم|متقاضی|مشتری\s*دارم/;
const buyerStartRe = /^[^\p{L}\p{N}]{0,16}(?:خریدار|خواهان|خرید\s*داریم|خریداریم|متقاضی|مشتری\s*دارم)/u;
// «شروع رکورد» باید واقعاً ابتدای خط باشد. این جلوی شکستنِ اشتباهِ عباراتی مثل
// «تراس زون ۵» یا «ویو کل فاز ۱۱» در وسط توضیحاتِ یک فایل را می‌گیرد.
const recordZoneStartRe = /^\s*(?:\d{1,2}\s*[\)\].،\-]\s*)?[^\p{L}\p{N}]{0,16}(?:زون|zone|ز|ض|ظ|ذ|z)\s*[:\-]?\s*[1-5](?!\d)/iu;
const recordPhaseStartRe = /^\s*(?:\d{1,2}\s*[\)\].،\-]\s*)?[^\p{L}\p{N}]{0,16}(?:فاز\s*[:\-]?\s*(?:11|یازده)(?!\d)|ف\s*[:\-]?\s*11(?!\d))/iu;
const recordNamedStartRe = /^\s*(?:\d{1,2}\s*[\)\].،\-]\s*)?[^\p{L}\p{N}]{0,16}(?:طراوت|کوهسار|غدیر)(?=$|[\s،,:;\-\d])/iu;
const recordNeighborhoodStartRe = /^\s*(?:\d{1,2}\s*[\)\].،\-]\s*)?[^\p{L}\p{N}]{0,16}محله(?=$|[\s،,:;\-])/iu;

function isRecordZoneStart(line) {
  if (recordZoneStartRe.test(line)) return true;
  const z = line.search(zoneRe), b = line.search(blockRe);
  return z >= 0 && b > z && z < 40;
}
const dirMap = [
  [/جنوب\s*غرب|ج\s*غ/, 'جنوب‌غربی'], [/جنوب\s*شرق|ج\s*ش/, 'جنوب‌شرقی'],
  [/شمال\s*غرب|ش\s*غ/, 'شمال‌غربی'], [/شمال\s*شرق|ش\s*ش/, 'شمال‌شرقی'],
  [/شمال/, 'شمالی'], [/جنوب/, 'جنوبی'], [/شرق/, 'شرقی'], [/غرب/, 'غربی'],
  [new RegExp(letterBoundary.replace('%s', 'ش')), 'شمالی'],
  [new RegExp(letterBoundary.replace('%s', 'ج')), 'جنوبی'],
  [new RegExp(letterBoundary.replace('%s', 'غ')), 'غربی'],
];

// ---------------------------------------------------------------------
// برچسب‌های آگهی (از روی متنِ خودِ آگهی). مخفف‌ها طبقِ توضیحِ کاربر: «ت» بعد از وام/ورودی/عرصه یعنی
// «تسویه»، ولی «ت» کنارِ قیمت یعنی «تومان» — برای همین «ت» فقط اون‌جا که پشتِ کلمه‌ی وام/ورودی
// می‌آد معنی‌دار حساب می‌شه، و برچسبِ «ورودی تسویه» فقط وقتی داده می‌شه که «ت» (یا «تسویه»)
// بلافاصله بعدِ «ورودی» بیاد، نه وقتی یه عدد بینشون هست (مثل «ورودی 300 ت» = ۳۰۰ تومان).
// «وام به‌روز» و «تخلیه به‌روز» هم «وام/تخلیه + ب روز / به روز» هستن.
// ---------------------------------------------------------------------
const NO_LOAN_RE = /(?<![آ-ی])(?:بدون|بی|فاقد)\s*وام|وام\s*ندار/;
const TAG_DEFS = [
  { id: 'loan',          label: 'وام‌دار',        re: /وام/, not: NO_LOAN_RE },
  { id: 'loan_current',  label: 'وام به‌روز',     re: /وام\s*(?:ب\s*روز|به\s*روز)/, not: NO_LOAN_RE },
  { id: 'no_loan',       label: 'بدون وام',       re: NO_LOAN_RE },
  { id: 'entry_settled', label: 'ورودی تسویه',    re: /ورودی\s*(?:ت(?![آ-ی])|تسویه)/ },
  { id: 'guarantor',     label: 'ضامن',           re: /ضامن/ },
  { id: 'vacant',        label: 'تخلیه',          re: /تخلیه/ },
  { id: 'vacant_now',    label: 'تخلیه به‌روز',   re: /تخلیه\s*(?:ب\s*روز|به\s*روز|فوری)/ },
  { id: 'docs_named',    label: 'مدارک به نام',   re: /مدارک\s*(?:ب|به)\s*نام/ },
  { id: 'land',          label: 'عرصه',           re: /عرصه/ },
  { id: 'full',          label: 'فول',            re: /(?<![آ-ی])فول(?![آ-ی])/ },
  { id: 'view',          label: 'ویو',            re: /ویو/ },
  { id: 'notary',        label: 'محضر',           re: /محضر/ },
];

// شناسه‌ی برچسب‌های یه متن. «وام به‌روز» حتماً «وام‌دار» هم هست و «تخلیه به‌روز» «تخلیه» هم.
function extractTags(text){
  const t = normalizeNumbers(normalizeChars(text || ''));
  return TAG_DEFS.filter(d => d.re.test(t) && !(d.not && d.not.test(t))).map(d => d.id);
}

// برچسب‌هایی که نشون داده می‌شن: اگه «وام به‌روز» هست «وام‌دار» جدا نشون داده نمی‌شه (و مشابهش تخلیه)
function displayTags(ids){
  const has = new Set(ids || []);
  return TAG_DEFS.filter(d => has.has(d.id)
    && !(d.id === 'loan' && has.has('loan_current'))
    && !(d.id === 'vacant' && has.has('vacant_now')));
}

function trimSeparatorLines(lines) {
  const hasContent = l => /[\p{L}\p{N}]/u.test(l);
  let a = 0, b = lines.length;
  while (a < b && !hasContent(lines[a])) a++;
  while (b > a && !hasContent(lines[b - 1])) b--;
  return lines.slice(a, b);
}

function splitIntoRecords(rawText) {
  const originalLines = rawText.replace(/\r\n/g, '\n').split('\n');
  let normalizedLines = normalizeNumbers(normalizeChars(rawText)).replace(/\r\n/g, '\n').split('\n');
  if (normalizedLines.length !== originalLines.length) normalizedLines = originalLines;

  const blocks = []; let block = []; let blankRun = 0;
  for (let i = 0; i < normalizedLines.length; i++) {
    const line = normalizedLines[i].trim();
    if (!line) {
      blankRun++;
      if (blankRun >= 2 && block.length) { blocks.push(block); block = []; }
    } else {
      blankRun = 0; block.push({ n: line, o: originalLines[i].trim() });
    }
  }
  if (block.length) blocks.push(block);

  const records = [];
  let blockIndex = -1;
  const push = cur => { if (cur.length) records.push({ lines: cur.map(x => x.n), raw: trimSeparatorLines(cur.map(x => x.o)).join('\n'), blockIndex }); };
  for (const b of blocks) {
    blockIndex++;
    let current = []; let hasMarker = false;
    for (const item of b) {
      const isBuyerStart = buyerStartRe.test(item.n);
      const phaseMatches = [...item.n.matchAll(new RegExp(phaseAnyRe.source, 'gi'))].map(m => m[1]);
      const isOtherPhaseBoundary = hasMarker && phaseMatches.some(p => p !== '11' && p !== 'یازده');
      const isMarker = isRecordZoneStart(item.n) || recordPhaseStartRe.test(item.n)
        || recordNamedStartRe.test(item.n) || recordNeighborhoodStartRe.test(item.n)
        || isOtherPhaseBoundary;

      // footer خریدار بعد از یک فایل، جزو همان فایل نیست.
      if (isBuyerStart && hasMarker) {
        push(current); current = []; hasMarker = false;
      }

      // فازِ غیر ۱۱ بعد از یک فایل، شروعِ بخشِ دیگری است و نباید فایل قبلی را آلوده کند.
      if (isOtherPhaseBoundary && current.length) {
        push(current); current = []; hasMarker = false;
      }

      // اگر قبل از اولین فایل یک درخواستِ خریدار/متنِ مستقل آمده، با شروع فایل آن را جدا کن.
      if (isMarker && !hasMarker && current.length && current.some(x => buyerRe.test(x.n))) {
        push(current); current = [];
      } else if (isMarker && hasMarker) {
        push(current); current = []; hasMarker = false;
      }

      current.push(item);
      if (isMarker) hasMarker = true;
    }
    push(current);
  }
  return records;
}

function parsePrice(text){
  text=stripPhoneNumbers(text).replace(/متری[ \t]*[:：]?[ \t]*\d+(?:[\/.,]\d+)?/g,' ');
  const explicit=parseExplicitSafi(text);
  if(explicit.price!==null)return explicit;
  const slash = text.match(priceSlashRe);
  if (slash) return { price: parseInt(slash[1]) * 1000 + parseInt(slash[2].padEnd(3, '0')), priceText: slash[0].replace(/\s+/g, '') };

  const shortZero = text.match(priceShortZeroRe);
  if (shortZero) return { price: parseInt(shortZero[1]) * 1000, priceText: shortZero[0].replace(/\s+/g, '') };

  // برای عددهای ۴-۵ رقمی، آخرین کاندید را می‌گیریم؛ در پیام واقعی ممکن است بالای رکورد
  // تاریخ ۱۴۰۵ باشد و قیمت واقعی پایین‌تر بیاید.
  let flat = null;
  const re = new RegExp(priceFlatRe.source, 'g');
  for (const m of text.matchAll(re)) flat = m;
  if (flat) return { price: parseInt(flat[1]), priceText: flat[1] };
  return { price: null, priceText: null };
}

function parseSharedMessagePrice(rawText) {
  const norm = normalizeNumbers(normalizeChars(rawText || ''));
  const m = norm.match(/(?:هر\s*(?:عدد|کدام|کدوم)|هر\s*دو)\s*[:：]?\s*([^\n]{1,40})/i);
  if (!m) return { price: null, priceText: null };
  const p=parsePrice(m[1]);
  if(p.priceText!=null)p.priceText=sourcePriceText(rawText,p.priceText);
  return p;
}

// قیمتِ «تک‌عددی»: بعضی‌ها قیمت رو فقط به‌صورت یه عددِ تنها (۱ یا ۲ رقمی، به میلیارد) توی یه خط
// می‌نویسن (مثل «8» یا «7») — یعنی ۸ یا ۷ میلیارد = ۸۰۰۰ یا ۷۰۰۰ میلیون. فقط وقتی استفاده می‌شه که
// هیچ قیمتِ دیگه‌ای (x/xxx یا ۴-۵ رقمی) توی آگهی پیدا نشده باشه، و آخرین خطِ تک‌عددی انتخاب می‌شه.
function normalizePhone(phone) {
  if (!phone) return null;
  phone=phone.replace(/[ \t\u00a0-]/g,'');
  return /^9\d{9}$/.test(phone) ? '0' + phone : phone;
}

function parseLonePrice(lines) {
  for (let i = lines.length - 1; i >= 0; i--) {
    const m = lines[i].trim().match(/^(\d{1,2})\s*(?:تومان|ت|میلیارد)?$/);
    if (m && +m[1] > 0) return { price: +m[1] * 1000, priceText: m[1] };
  }
  return { price: null, priceText: null };
}

function extractAds(rawText, opts = {}) {
  const records = splitIntoRecords(rawText);
  const ads = [];
  for (const rec of records) {
    const joined = rec.lines.join(' ');

    // فقط وقتی «خریدار/خواهان…» قبل از شروع مشخصات فایل آمده، رکورد درخواست خرید است.
    // اگر این عبارت در footer بعد از یک فایل باشد، نباید فایل آخر را حذف کند.
    const buyerPos = joined.search(buyerRe);
    const zonePos = joined.search(zoneRe);
    const blockPos = joined.search(blockRe);
    const listingPositions = [zonePos, blockPos].filter(x => x >= 0);
    const firstListingPos = listingPositions.length ? Math.min(...listingPositions) : -1;
    if (buyerPos >= 0 && (firstListingPos < 0 || buyerPos < firstListingPos)) continue;

    const isKuhsar = kuhsarRe.test(joined);
    const isGhadirOnly = !isKuhsar && ghadirOnlyRe.test(joined);
    const isGhadir = isKuhsar || isGhadirOnly;

    if (!isGhadir) {
      const mentionedPhases = [...joined.matchAll(phaseAnyRe)].map(m => m[1]);
      const mentionsOtherPhase = mentionedPhases.some(p => p !== '11' && p !== 'یازده');
      const mentionsPhase11 = phase11Re.test(joined);
      if (mentionsOtherPhase && !mentionsPhase11) continue;
    }

    const zm = joined.match(zoneRe);
    if (!isGhadir && !zm) continue;
    const bm = joined.match(blockRe);

    const fm = joined.match(floorRe); const phm = rec.lines.join('\n').match(phoneRe);
    const floor = fm ? +fm[1] : (groundFloorRe.test(joined) ? 0 : null);
    let { price, priceText } = parsePrice(rec.lines.join('\n'));
    if (price == null) ({ price, priceText } = parseLonePrice(rec.lines));
    if(priceText!=null)priceText=sourcePriceText(rec.raw,priceText);
    else priceText=sourceMeterPriceText(rec.raw);
    let direction = null;
    for (const [re, label] of dirMap) { if (re.test(joined)) { direction = label; break; } }
    const zoneVal = isKuhsar ? 'kuhsar' : (isGhadirOnly ? 'ghadir' : +zm[1]);
    ads.push({ zone: zoneVal, block: bm ? +bm[1] : null, floor, price, priceText, phone: phm ? normalizePhone(phm[1]) : null, direction, raw: rec.raw, tags: extractTags(joined), _blockIndex: rec.blockIndex });
  }

  // Phone scope inside ONE original message/template:
  // - a phone already parsed inside a record is local and always wins for that record;
  // - with one phone in the whole template, it is the shared/default phone;
  // - with multiple phones, the bottom-most phone is the template default and fills
  //   only records that do not already have a local phone.
  // Context never crosses the rawText/message boundary.
  if (opts.sharedPhone) {
    const normAll = normalizeNumbers(normalizeChars(rawText || ''));
    const allPhones = normAll.match(new RegExp(phoneRe.source,'g')) || [];
    const normalizedPhones = allPhones.map(normalizePhone);
    const templatePhone = normalizedPhones.length ? normalizedPhones[normalizedPhones.length - 1] : null;
    if (templatePhone) for (const ad of ads) if (!ad.phone) ad.phone = templatePhone;
  } else {
    const groups = new Map();
    for (const ad of ads) {
      const k = ad._blockIndex;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(ad);
    }
    for (const group of groups.values()) {
      const distinct = [...new Set(group.map(a => a.phone).filter(Boolean))];
      if (distinct.length === 1) for (const ad of group) if (!ad.phone) ad.phone = distinct[0];
    }
  }

  // قیمتِ مشترکِ صریح مثل «هر عدد 10,300» فقط به فایل‌هایی می‌رسد که خودشان قیمت ندارند.
  const sharedPrice = parseSharedMessagePrice(rawText);
  if (sharedPrice.price != null) {
    for (const ad of ads) if (ad.price == null) {
      ad.price = sharedPrice.price;
      ad.priceText = sharedPrice.priceText;
    }
  }

  for (const ad of ads) delete ad._blockIndex;
  return ads;
}

function dedupKey(l) {
  // Global semantic identity: source is deliberately excluded.
  // Any meaningful parsed detail change creates a new listing.
  return [
    l.zone ?? 'x',
    l.block ?? 'x',
    l.floor ?? 'x',
    l.direction ?? 'x',
    l.price ?? 'x',
    l.phone ?? 'x',
  ].join('|');
}

// ----------------------------------------------------------------------
// فیلترهای سفارشیِ اعلان («زون ۳، زیر ۷ میلیارد، وام‌دار»). قانون = { zones, minPrice, maxPrice, tags }
// (قیمت‌ها به میلیون تومان). همه‌ی شرط‌های پرشده باید برقرار باشن؛ قانونِ کاملاً خالی هیچ‌چیز رو
// مچ نمی‌کنه. اگه حداقل/حداکثر قیمت گذاشته شده باشه، آگهیِ بدونِ قیمت مچ نمی‌شه.
// ----------------------------------------------------------------------
function adMatchesRule(ad, rule) {
  if (!rule) return false;
  const zones = (rule.zones || []).map(String);
  const tags = rule.tags || [];
  const hasMin = rule.minPrice != null, hasMax = rule.maxPrice != null;
  if (!zones.length && !hasMin && !hasMax && !tags.length) return false;
  if (zones.length && !zones.includes(String(ad.zone))) return false;
  if ((hasMin || hasMax) && ad.price == null) return false;
  if (hasMin && ad.price < rule.minPrice) return false;
  if (hasMax && ad.price > rule.maxPrice) return false;
  const have = new Set(ad.tags || []);
  return tags.every(t => have.has(t));
}

function fmtMillions(n) {
  const r = Math.round(n);
  return r >= 1000 ? Math.floor(r / 1000) + '/' + String(r % 1000).padStart(3, '0') : String(r);
}

function describeRule(rule) {
  if (rule.name) return rule.name;
  const parts = [];
  const zones = (rule.zones || []).map(String);
  if (zones.length) parts.push(zones.map(z => z === 'kuhsar' ? 'کوهسار' : z === 'ghadir' ? 'غدیر' : 'زون ' + z).join('، '));
  if (rule.minPrice != null && rule.maxPrice != null) parts.push(`${fmtMillions(rule.minPrice)} تا ${fmtMillions(rule.maxPrice)}`);
  else if (rule.maxPrice != null) parts.push('تا ' + fmtMillions(rule.maxPrice));
  else if (rule.minPrice != null) parts.push('از ' + fmtMillions(rule.minPrice));
  for (const t of rule.tags || []) { const d = TAG_DEFS.find(x => x.id === t); if (d) parts.push(d.label); }
  return parts.join(' · ') || 'فیلتر';
}

// ----------------------------------------------------------------------
// کاهش قیمت: یه «واحد» رو با (زون، بلوک، طبقه، جهت) می‌شناسیم — قیمت توش نیست، پس همون واحد با
// قیمتِ جدید «یه آگهیِ دیگه برای همون واحد» حساب می‌شه. اگه قیمتِ تازه از کمترین قیمتیِ که قبلاً
// برای همون واحد دیده شده کمتر باشه، کاهش قیمته. (کمترین، نه آخرین: تا یه فایلِ قدیمیِ دوباره‌پست‌شده
// با قیمتِ بالاتر، بعداً یه «کاهشِ کاذب» نسازه.) بلوک/طبقه‌ی نامشخص → تشخیص نمی‌دیم.
// prevDocs: آگهی‌های قبلیِ هم‌بلوک (هر منبعی)؛ هر کدوم {zone, block, floor, direction, price, priceText}.
// ----------------------------------------------------------------------
function sameUnit(a, b) {
  return a.block != null && a.floor != null
    && String(a.zone) === String(b.zone) && a.block === b.block && a.floor === b.floor
    && (a.direction || null) === (b.direction || null);
}

function findPriceDrop(ad, prevDocs) {
  if (ad.price == null) return null;
  let low = null;
  for (const d of prevDocs) {
    if (d.price == null || !sameUnit(ad, d)) continue;
    if (low === null || d.price < low.price) low = d;
  }
  if (!low || ad.price >= low.price) return null;
  return { from: low.price, to: ad.price, fromText: low.priceText || String(low.price), toText: ad.priceText || String(ad.price) };
}

// ----------------------------------------------------------------------
// خریدارها: پیام‌هایی که کلمه‌ی خریدار/خواهان/... دارن، آگهیِ فروش نیستن؛ جدا ذخیره می‌شن
// (مجموعه‌ی buyers، همون که برنامه‌ی وب می‌خونه) و برای تطبیقِ خودکار با آگهی‌های تازه
// معیارهایی ازشون درمیاد: زون(ها) و سقفِ قیمت. فقط همین دو تا «شرطِ سخت» هستن؛ چیزی که
// مشخص نشده، یعنی «فرقی نمی‌کنه».
// ----------------------------------------------------------------------
function extractBuyerRequests(rawText) {
  const requests = [];
  for (const rec of splitIntoRecords(rawText)) {
    const joined = rec.lines.join(' ');
    if (!buyerRe.test(joined)) continue;
    const phm = rec.lines.join('\n').match(phoneRe);
    requests.push({ text: rec.raw, phone: phm ? normalizePhone(phm[1]) : null, criteria: buyerCriteria(rec.raw) });
  }
  return requests;
}

function buyerCriteria(text) {
  const norm = normalizeNumbers(normalizeChars(text || ''));
  // «فاز ۲» و مشابهش نباید به‌عنوان «زون ۲» خونده بشه
  const noPhase = norm.replace(phaseAnyRe, ' ');
  phaseAnyRe.lastIndex = 0;
  const zones = new Set();
  for (const m of noPhase.matchAll(new RegExp(zoneRe.source, 'gi'))) zones.add(m[1]);
  if (kuhsarRe.test(norm)) zones.add('kuhsar');
  if (ghadirOnlyRe.test(norm) && !kuhsarRe.test(norm)) zones.add('ghadir');

  // سقفِ قیمت: «تا ۷» / «حداکثر ۶/۵» / «بودجه ۸» (میلیارد) یا یه قیمتِ معمولی توی متن
  let maxPrice = null;
  const upTo = norm.match(/(?:تا|حداکثر|سقف|بودجه)\s*:?\s*(\d{1,2})(?:\s*[/.]\s*(\d{1,3}))?(?!\d)/);
  if (upTo) maxPrice = +upTo[1] * 1000 + (upTo[2] ? parseInt(upTo[2].padEnd(3, '0')) : 0);
  else {
    const { price } = parsePrice(norm);
    if (price != null) maxPrice = price;
  }
  return { zones: [...zones], maxPrice };
}

// آگهی با معیارِ خریدار می‌خونه؟ خریدارِ بدونِ هیچ معیار هیچ‌وقت مچ نمی‌شه (وگرنه همه‌چی مچ می‌شد).
function adMatchesBuyer(ad, criteria) {
  if (!criteria) return false;
  const zones = criteria.zones || [];
  const hasMax = criteria.maxPrice != null;
  if (!zones.length && !hasMax) return false;
  if (zones.length && !zones.includes(String(ad.zone))) return false;
  if (hasMax && ad.price != null && ad.price > criteria.maxPrice) return false;
  return true;
}

module.exports = { extractAds, splitIntoRecords, parsePrice, dedupKey, extractBuyerRequests, buyerCriteria, adMatchesBuyer, sameUnit, findPriceDrop, adMatchesRule, describeRule, fmtMillions, extractTags, displayTags, TAG_DEFS };
,'gm'):new RegExp(base,'g');
    const plain=[...masked.matchAll(re)];
    if(plain.length!==1)return token;
    m=plain[0];
  }
  return original.slice(offsets[m.index],offsets[m.index+m[0].length-1]+1).trim();
}
function parseExplicitSafi(text){
  const m=text.match(/(?<![\d/.,])([1-9]\d?)[ \t]*(?:صافی|ص)(?![آ-ی])/);
  return m?{price:Number(m[1])*1000,priceText:m[1]}:{price:null,priceText:null};
}
const letterBoundary = '(?<![آ-ی])%s(?![آ-ی])';
const phase11Re = /فاز\s*[:\-]?\s*(?:11|یازده)(?!\d)|(?<![آ-ی])ف(?![آ-ی])\s*[:\-]?\s*11(?!\d)/i;
const phaseAnyRe = /(?:فاز|(?<![آ-ی])ف(?![آ-ی]))\s*[:\-]?\s*(\d{1,2}|یازده)(?!\d)/gi;
const buyerRe = /خریدار|خواهان|خرید\s*داریم|خریداریم|متقاضی|مشتری\s*دارم/;
const buyerStartRe = /^[^\p{L}\p{N}]{0,16}(?:خریدار|خواهان|خرید\s*داریم|خریداریم|متقاضی|مشتری\s*دارم)/u;
// «شروع رکورد» باید واقعاً ابتدای خط باشد. این جلوی شکستنِ اشتباهِ عباراتی مثل
// «تراس زون ۵» یا «ویو کل فاز ۱۱» در وسط توضیحاتِ یک فایل را می‌گیرد.
const recordZoneStartRe = /^\s*(?:\d{1,2}\s*[\)\].،\-]\s*)?[^\p{L}\p{N}]{0,16}(?:زون|zone|ز|ض|ظ|ذ|z)\s*[:\-]?\s*[1-5](?!\d)/iu;
const recordPhaseStartRe = /^\s*(?:\d{1,2}\s*[\)\].،\-]\s*)?[^\p{L}\p{N}]{0,16}(?:فاز\s*[:\-]?\s*(?:11|یازده)(?!\d)|ف\s*[:\-]?\s*11(?!\d))/iu;
const recordNamedStartRe = /^\s*(?:\d{1,2}\s*[\)\].،\-]\s*)?[^\p{L}\p{N}]{0,16}(?:طراوت|کوهسار|غدیر)(?=$|[\s،,:;\-\d])/iu;
const recordNeighborhoodStartRe = /^\s*(?:\d{1,2}\s*[\)\].،\-]\s*)?[^\p{L}\p{N}]{0,16}محله(?=$|[\s،,:;\-])/iu;

function isRecordZoneStart(line) {
  if (recordZoneStartRe.test(line)) return true;
  const z = line.search(zoneRe), b = line.search(blockRe);
  return z >= 0 && b > z && z < 40;
}
const dirMap = [
  [/جنوب\s*غرب|ج\s*غ/, 'جنوب‌غربی'], [/جنوب\s*شرق|ج\s*ش/, 'جنوب‌شرقی'],
  [/شمال\s*غرب|ش\s*غ/, 'شمال‌غربی'], [/شمال\s*شرق|ش\s*ش/, 'شمال‌شرقی'],
  [/شمال/, 'شمالی'], [/جنوب/, 'جنوبی'], [/شرق/, 'شرقی'], [/غرب/, 'غربی'],
  [new RegExp(letterBoundary.replace('%s', 'ش')), 'شمالی'],
  [new RegExp(letterBoundary.replace('%s', 'ج')), 'جنوبی'],
  [new RegExp(letterBoundary.replace('%s', 'غ')), 'غربی'],
];

// ---------------------------------------------------------------------
// برچسب‌های آگهی (از روی متنِ خودِ آگهی). مخفف‌ها طبقِ توضیحِ کاربر: «ت» بعد از وام/ورودی/عرصه یعنی
// «تسویه»، ولی «ت» کنارِ قیمت یعنی «تومان» — برای همین «ت» فقط اون‌جا که پشتِ کلمه‌ی وام/ورودی
// می‌آد معنی‌دار حساب می‌شه، و برچسبِ «ورودی تسویه» فقط وقتی داده می‌شه که «ت» (یا «تسویه»)
// بلافاصله بعدِ «ورودی» بیاد، نه وقتی یه عدد بینشون هست (مثل «ورودی 300 ت» = ۳۰۰ تومان).
// «وام به‌روز» و «تخلیه به‌روز» هم «وام/تخلیه + ب روز / به روز» هستن.
// ---------------------------------------------------------------------
const NO_LOAN_RE = /(?<![آ-ی])(?:بدون|بی|فاقد)\s*وام|وام\s*ندار/;
const TAG_DEFS = [
  { id: 'loan',          label: 'وام‌دار',        re: /وام/, not: NO_LOAN_RE },
  { id: 'loan_current',  label: 'وام به‌روز',     re: /وام\s*(?:ب\s*روز|به\s*روز)/, not: NO_LOAN_RE },
  { id: 'no_loan',       label: 'بدون وام',       re: NO_LOAN_RE },
  { id: 'entry_settled', label: 'ورودی تسویه',    re: /ورودی\s*(?:ت(?![آ-ی])|تسویه)/ },
  { id: 'guarantor',     label: 'ضامن',           re: /ضامن/ },
  { id: 'vacant',        label: 'تخلیه',          re: /تخلیه/ },
  { id: 'vacant_now',    label: 'تخلیه به‌روز',   re: /تخلیه\s*(?:ب\s*روز|به\s*روز|فوری)/ },
  { id: 'docs_named',    label: 'مدارک به نام',   re: /مدارک\s*(?:ب|به)\s*نام/ },
  { id: 'land',          label: 'عرصه',           re: /عرصه/ },
  { id: 'full',          label: 'فول',            re: /(?<![آ-ی])فول(?![آ-ی])/ },
  { id: 'view',          label: 'ویو',            re: /ویو/ },
  { id: 'notary',        label: 'محضر',           re: /محضر/ },
];

// شناسه‌ی برچسب‌های یه متن. «وام به‌روز» حتماً «وام‌دار» هم هست و «تخلیه به‌روز» «تخلیه» هم.
function extractTags(text){
  const t = normalizeNumbers(normalizeChars(text || ''));
  return TAG_DEFS.filter(d => d.re.test(t) && !(d.not && d.not.test(t))).map(d => d.id);
}

// برچسب‌هایی که نشون داده می‌شن: اگه «وام به‌روز» هست «وام‌دار» جدا نشون داده نمی‌شه (و مشابهش تخلیه)
function displayTags(ids){
  const has = new Set(ids || []);
  return TAG_DEFS.filter(d => has.has(d.id)
    && !(d.id === 'loan' && has.has('loan_current'))
    && !(d.id === 'vacant' && has.has('vacant_now')));
}

function trimSeparatorLines(lines) {
  const hasContent = l => /[\p{L}\p{N}]/u.test(l);
  let a = 0, b = lines.length;
  while (a < b && !hasContent(lines[a])) a++;
  while (b > a && !hasContent(lines[b - 1])) b--;
  return lines.slice(a, b);
}

function splitIntoRecords(rawText) {
  const originalLines = rawText.replace(/\r\n/g, '\n').split('\n');
  let normalizedLines = normalizeNumbers(normalizeChars(rawText)).replace(/\r\n/g, '\n').split('\n');
  if (normalizedLines.length !== originalLines.length) normalizedLines = originalLines;

  const blocks = []; let block = []; let blankRun = 0;
  for (let i = 0; i < normalizedLines.length; i++) {
    const line = normalizedLines[i].trim();
    if (!line) {
      blankRun++;
      if (blankRun >= 2 && block.length) { blocks.push(block); block = []; }
    } else {
      blankRun = 0; block.push({ n: line, o: originalLines[i].trim() });
    }
  }
  if (block.length) blocks.push(block);

  const records = [];
  let blockIndex = -1;
  const push = cur => { if (cur.length) records.push({ lines: cur.map(x => x.n), raw: trimSeparatorLines(cur.map(x => x.o)).join('\n'), blockIndex }); };
  for (const b of blocks) {
    blockIndex++;
    let current = []; let hasMarker = false;
    for (const item of b) {
      const isBuyerStart = buyerStartRe.test(item.n);
      const phaseMatches = [...item.n.matchAll(new RegExp(phaseAnyRe.source, 'gi'))].map(m => m[1]);
      const isOtherPhaseBoundary = hasMarker && phaseMatches.some(p => p !== '11' && p !== 'یازده');
      const isMarker = isRecordZoneStart(item.n) || recordPhaseStartRe.test(item.n)
        || recordNamedStartRe.test(item.n) || recordNeighborhoodStartRe.test(item.n)
        || isOtherPhaseBoundary;

      // footer خریدار بعد از یک فایل، جزو همان فایل نیست.
      if (isBuyerStart && hasMarker) {
        push(current); current = []; hasMarker = false;
      }

      // فازِ غیر ۱۱ بعد از یک فایل، شروعِ بخشِ دیگری است و نباید فایل قبلی را آلوده کند.
      if (isOtherPhaseBoundary && current.length) {
        push(current); current = []; hasMarker = false;
      }

      // اگر قبل از اولین فایل یک درخواستِ خریدار/متنِ مستقل آمده، با شروع فایل آن را جدا کن.
      if (isMarker && !hasMarker && current.length && current.some(x => buyerRe.test(x.n))) {
        push(current); current = [];
      } else if (isMarker && hasMarker) {
        push(current); current = []; hasMarker = false;
      }

      current.push(item);
      if (isMarker) hasMarker = true;
    }
    push(current);
  }
  return records;
}

function parsePrice(text){
  text=stripPhoneNumbers(text);
  const explicit=parseExplicitSafi(text);
  if(explicit.price!==null)return explicit;
  const slash = text.match(priceSlashRe);
  if (slash) return { price: parseInt(slash[1]) * 1000 + parseInt(slash[2].padEnd(3, '0')), priceText: slash[0].replace(/\s+/g, '') };

  const shortZero = text.match(priceShortZeroRe);
  if (shortZero) return { price: parseInt(shortZero[1]) * 1000, priceText: shortZero[0].replace(/\s+/g, '') };

  // برای عددهای ۴-۵ رقمی، آخرین کاندید را می‌گیریم؛ در پیام واقعی ممکن است بالای رکورد
  // تاریخ ۱۴۰۵ باشد و قیمت واقعی پایین‌تر بیاید.
  let flat = null;
  const re = new RegExp(priceFlatRe.source, 'g');
  for (const m of text.matchAll(re)) flat = m;
  if (flat) return { price: parseInt(flat[1]), priceText: flat[1] };
  return { price: null, priceText: null };
}

function parseSharedMessagePrice(rawText) {
  const norm = normalizeNumbers(normalizeChars(rawText || ''));
  const m = norm.match(/(?:هر\s*(?:عدد|کدام|کدوم)|هر\s*دو)\s*[:：]?\s*([^\n]{1,40})/i);
  if (!m) return { price: null, priceText: null };
  return parsePrice(m[1]);
}

// قیمتِ «تک‌عددی»: بعضی‌ها قیمت رو فقط به‌صورت یه عددِ تنها (۱ یا ۲ رقمی، به میلیارد) توی یه خط
// می‌نویسن (مثل «8» یا «7») — یعنی ۸ یا ۷ میلیارد = ۸۰۰۰ یا ۷۰۰۰ میلیون. فقط وقتی استفاده می‌شه که
// هیچ قیمتِ دیگه‌ای (x/xxx یا ۴-۵ رقمی) توی آگهی پیدا نشده باشه، و آخرین خطِ تک‌عددی انتخاب می‌شه.
function normalizePhone(phone) {
  if (!phone) return null;
  phone=phone.replace(/[ \t\u00a0-]/g,'');
  return /^9\d{9}$/.test(phone) ? '0' + phone : phone;
}

function parseLonePrice(lines) {
  for (let i = lines.length - 1; i >= 0; i--) {
    const m = lines[i].trim().match(/^(\d{1,2})\s*(?:تومان|ت|میلیارد)?$/);
    if (m && +m[1] > 0) return { price: +m[1] * 1000, priceText: m[1] };
  }
  return { price: null, priceText: null };
}

function extractAds(rawText, opts = {}) {
  const records = splitIntoRecords(rawText);
  const ads = [];
  for (const rec of records) {
    const joined = rec.lines.join(' ');

    // فقط وقتی «خریدار/خواهان…» قبل از شروع مشخصات فایل آمده، رکورد درخواست خرید است.
    // اگر این عبارت در footer بعد از یک فایل باشد، نباید فایل آخر را حذف کند.
    const buyerPos = joined.search(buyerRe);
    const zonePos = joined.search(zoneRe);
    const blockPos = joined.search(blockRe);
    const listingPositions = [zonePos, blockPos].filter(x => x >= 0);
    const firstListingPos = listingPositions.length ? Math.min(...listingPositions) : -1;
    if (buyerPos >= 0 && (firstListingPos < 0 || buyerPos < firstListingPos)) continue;

    const isKuhsar = kuhsarRe.test(joined);
    const isGhadirOnly = !isKuhsar && ghadirOnlyRe.test(joined);
    const isGhadir = isKuhsar || isGhadirOnly;

    if (!isGhadir) {
      const mentionedPhases = [...joined.matchAll(phaseAnyRe)].map(m => m[1]);
      const mentionsOtherPhase = mentionedPhases.some(p => p !== '11' && p !== 'یازده');
      const mentionsPhase11 = phase11Re.test(joined);
      if (mentionsOtherPhase && !mentionsPhase11) continue;
    }

    const zm = joined.match(zoneRe);
    if (!isGhadir && !zm) continue;
    const bm = joined.match(blockRe);

    const fm = joined.match(floorRe); const phm = rec.lines.join('\n').match(phoneRe);
    const floor = fm ? +fm[1] : (groundFloorRe.test(joined) ? 0 : null);
    let { price, priceText } = parsePrice(rec.lines.join('\n'));
    if (price == null) ({ price, priceText } = parseLonePrice(rec.lines));
    let direction = null;
    for (const [re, label] of dirMap) { if (re.test(joined)) { direction = label; break; } }
    const zoneVal = isKuhsar ? 'kuhsar' : (isGhadirOnly ? 'ghadir' : +zm[1]);
    ads.push({ zone: zoneVal, block: bm ? +bm[1] : null, floor, price, priceText, phone: phm ? normalizePhone(phm[1]) : null, direction, raw: rec.raw, tags: extractTags(joined), _blockIndex: rec.blockIndex });
  }

  // Phone scope inside ONE original message/template:
  // - a phone already parsed inside a record is local and always wins for that record;
  // - with one phone in the whole template, it is the shared/default phone;
  // - with multiple phones, the bottom-most phone is the template default and fills
  //   only records that do not already have a local phone.
  // Context never crosses the rawText/message boundary.
  if (opts.sharedPhone) {
    const normAll = normalizeNumbers(normalizeChars(rawText || ''));
    const allPhones = normAll.match(new RegExp(phoneRe.source,'g')) || [];
    const normalizedPhones = allPhones.map(normalizePhone);
    const templatePhone = normalizedPhones.length ? normalizedPhones[normalizedPhones.length - 1] : null;
    if (templatePhone) for (const ad of ads) if (!ad.phone) ad.phone = templatePhone;
  } else {
    const groups = new Map();
    for (const ad of ads) {
      const k = ad._blockIndex;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(ad);
    }
    for (const group of groups.values()) {
      const distinct = [...new Set(group.map(a => a.phone).filter(Boolean))];
      if (distinct.length === 1) for (const ad of group) if (!ad.phone) ad.phone = distinct[0];
    }
  }

  // قیمتِ مشترکِ صریح مثل «هر عدد 10,300» فقط به فایل‌هایی می‌رسد که خودشان قیمت ندارند.
  const sharedPrice = parseSharedMessagePrice(rawText);
  if (sharedPrice.price != null) {
    for (const ad of ads) if (ad.price == null) {
      ad.price = sharedPrice.price;
      ad.priceText = sharedPrice.priceText;
    }
  }

  for (const ad of ads) delete ad._blockIndex;
  return ads;
}

function dedupKey(l) {
  // Global semantic identity: source is deliberately excluded.
  // Any meaningful parsed detail change creates a new listing.
  return [
    l.zone ?? 'x',
    l.block ?? 'x',
    l.floor ?? 'x',
    l.direction ?? 'x',
    l.price ?? 'x',
    l.phone ?? 'x',
  ].join('|');
}

// ----------------------------------------------------------------------
// فیلترهای سفارشیِ اعلان («زون ۳، زیر ۷ میلیارد، وام‌دار»). قانون = { zones, minPrice, maxPrice, tags }
// (قیمت‌ها به میلیون تومان). همه‌ی شرط‌های پرشده باید برقرار باشن؛ قانونِ کاملاً خالی هیچ‌چیز رو
// مچ نمی‌کنه. اگه حداقل/حداکثر قیمت گذاشته شده باشه، آگهیِ بدونِ قیمت مچ نمی‌شه.
// ----------------------------------------------------------------------
function adMatchesRule(ad, rule) {
  if (!rule) return false;
  const zones = (rule.zones || []).map(String);
  const tags = rule.tags || [];
  const hasMin = rule.minPrice != null, hasMax = rule.maxPrice != null;
  if (!zones.length && !hasMin && !hasMax && !tags.length) return false;
  if (zones.length && !zones.includes(String(ad.zone))) return false;
  if ((hasMin || hasMax) && ad.price == null) return false;
  if (hasMin && ad.price < rule.minPrice) return false;
  if (hasMax && ad.price > rule.maxPrice) return false;
  const have = new Set(ad.tags || []);
  return tags.every(t => have.has(t));
}

function fmtMillions(n) {
  const r = Math.round(n);
  return r >= 1000 ? Math.floor(r / 1000) + '/' + String(r % 1000).padStart(3, '0') : String(r);
}

function describeRule(rule) {
  if (rule.name) return rule.name;
  const parts = [];
  const zones = (rule.zones || []).map(String);
  if (zones.length) parts.push(zones.map(z => z === 'kuhsar' ? 'کوهسار' : z === 'ghadir' ? 'غدیر' : 'زون ' + z).join('، '));
  if (rule.minPrice != null && rule.maxPrice != null) parts.push(`${fmtMillions(rule.minPrice)} تا ${fmtMillions(rule.maxPrice)}`);
  else if (rule.maxPrice != null) parts.push('تا ' + fmtMillions(rule.maxPrice));
  else if (rule.minPrice != null) parts.push('از ' + fmtMillions(rule.minPrice));
  for (const t of rule.tags || []) { const d = TAG_DEFS.find(x => x.id === t); if (d) parts.push(d.label); }
  return parts.join(' · ') || 'فیلتر';
}

// ----------------------------------------------------------------------
// کاهش قیمت: یه «واحد» رو با (زون، بلوک، طبقه، جهت) می‌شناسیم — قیمت توش نیست، پس همون واحد با
// قیمتِ جدید «یه آگهیِ دیگه برای همون واحد» حساب می‌شه. اگه قیمتِ تازه از کمترین قیمتیِ که قبلاً
// برای همون واحد دیده شده کمتر باشه، کاهش قیمته. (کمترین، نه آخرین: تا یه فایلِ قدیمیِ دوباره‌پست‌شده
// با قیمتِ بالاتر، بعداً یه «کاهشِ کاذب» نسازه.) بلوک/طبقه‌ی نامشخص → تشخیص نمی‌دیم.
// prevDocs: آگهی‌های قبلیِ هم‌بلوک (هر منبعی)؛ هر کدوم {zone, block, floor, direction, price, priceText}.
// ----------------------------------------------------------------------
function sameUnit(a, b) {
  return a.block != null && a.floor != null
    && String(a.zone) === String(b.zone) && a.block === b.block && a.floor === b.floor
    && (a.direction || null) === (b.direction || null);
}

function findPriceDrop(ad, prevDocs) {
  if (ad.price == null) return null;
  let low = null;
  for (const d of prevDocs) {
    if (d.price == null || !sameUnit(ad, d)) continue;
    if (low === null || d.price < low.price) low = d;
  }
  if (!low || ad.price >= low.price) return null;
  return { from: low.price, to: ad.price, fromText: low.priceText || String(low.price), toText: ad.priceText || String(ad.price) };
}

// ----------------------------------------------------------------------
// خریدارها: پیام‌هایی که کلمه‌ی خریدار/خواهان/... دارن، آگهیِ فروش نیستن؛ جدا ذخیره می‌شن
// (مجموعه‌ی buyers، همون که برنامه‌ی وب می‌خونه) و برای تطبیقِ خودکار با آگهی‌های تازه
// معیارهایی ازشون درمیاد: زون(ها) و سقفِ قیمت. فقط همین دو تا «شرطِ سخت» هستن؛ چیزی که
// مشخص نشده، یعنی «فرقی نمی‌کنه».
// ----------------------------------------------------------------------
function extractBuyerRequests(rawText) {
  const requests = [];
  for (const rec of splitIntoRecords(rawText)) {
    const joined = rec.lines.join(' ');
    if (!buyerRe.test(joined)) continue;
    const phm = rec.lines.join('\n').match(phoneRe);
    requests.push({ text: rec.raw, phone: phm ? normalizePhone(phm[1]) : null, criteria: buyerCriteria(rec.raw) });
  }
  return requests;
}

function buyerCriteria(text) {
  const norm = normalizeNumbers(normalizeChars(text || ''));
  // «فاز ۲» و مشابهش نباید به‌عنوان «زون ۲» خونده بشه
  const noPhase = norm.replace(phaseAnyRe, ' ');
  phaseAnyRe.lastIndex = 0;
  const zones = new Set();
  for (const m of noPhase.matchAll(new RegExp(zoneRe.source, 'gi'))) zones.add(m[1]);
  if (kuhsarRe.test(norm)) zones.add('kuhsar');
  if (ghadirOnlyRe.test(norm) && !kuhsarRe.test(norm)) zones.add('ghadir');

  // سقفِ قیمت: «تا ۷» / «حداکثر ۶/۵» / «بودجه ۸» (میلیارد) یا یه قیمتِ معمولی توی متن
  let maxPrice = null;
  const upTo = norm.match(/(?:تا|حداکثر|سقف|بودجه)\s*:?\s*(\d{1,2})(?:\s*[/.]\s*(\d{1,3}))?(?!\d)/);
  if (upTo) maxPrice = +upTo[1] * 1000 + (upTo[2] ? parseInt(upTo[2].padEnd(3, '0')) : 0);
  else {
    const { price } = parsePrice(norm);
    if (price != null) maxPrice = price;
  }
  return { zones: [...zones], maxPrice };
}

// آگهی با معیارِ خریدار می‌خونه؟ خریدارِ بدونِ هیچ معیار هیچ‌وقت مچ نمی‌شه (وگرنه همه‌چی مچ می‌شد).
function adMatchesBuyer(ad, criteria) {
  if (!criteria) return false;
  const zones = criteria.zones || [];
  const hasMax = criteria.maxPrice != null;
  if (!zones.length && !hasMax) return false;
  if (zones.length && !zones.includes(String(ad.zone))) return false;
  if (hasMax && ad.price != null && ad.price > criteria.maxPrice) return false;
  return true;
}

module.exports = { extractAds, splitIntoRecords, parsePrice, dedupKey, extractBuyerRequests, buyerCriteria, adMatchesBuyer, sameUnit, findPriceDrop, adMatchesRule, describeRule, fmtMillions, extractTags, displayTags, TAG_DEFS };
