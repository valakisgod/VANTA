// تستِ منطقِ خودِ برنامه‌ی وب (index.html) بدونِ مرورگر: توابعِ لازم از همون فایل بیرون کشیده و
// توی یه vm اجرا می‌شن. اجرا: npm run test-web
'use strict';
const fs = require('fs'), vm = require('vm');
const html = fs.readFileSync(__dirname + '/index.html', 'utf8');

function grab(name) {
  const i = html.indexOf('function ' + name + '(');
  if (i < 0) throw new Error('تابع پیدا نشد: ' + name);
  let d = 0;
  const m = /\)\s*\{/.exec(html.slice(i));   // «){» پایانِ پارامترها؛ بدنه‌ی تابع از همین‌جا شروع می‌شه (پارامترِ destructure شده هم اشکالی نداره)
  for (let k = i + m.index + m[0].length - 1; k < html.length; k++) {
    if (html[k] === '{') d++;
    else if (html[k] === '}' && --d === 0) return html.slice(i, k + 1);
  }
}
function load(names, ctx) {
  const tagDefs = html.slice(html.indexOf('const NO_LOAN_RE'), html.indexOf('];', html.indexOf('const TAG_DEFS')) + 2);
  const tagIds = html.match(/const TAG_FILTER_IDS = [^;]+;/)[0];
  const baleConsts = ['BALE_KEEP_DAYS', 'BALE_QUERY_LIMIT', 'TODAY_WINDOW_MS', 'TODAY_SECTION_LIMIT', 'TODAY_CHEAP_PCT', 'TODAY_LATE_KEEP_DAYS'].map(c => html.match(new RegExp('const ' + c + ' = [^;]+;'))[0]).join('\n') + '\n';
  const life = baleConsts + ['STALE_DAYS', 'DAY_MS', 'TEHRAN_OFFSET_MS'].map(c => html.match(new RegExp('const ' + c + ' = [^;]+;'))[0]).join('\n') + '\nlet freshOnly = false;\n';
  const consts = life + tagDefs + '\n' + tagIds + '\nlet activeTags = new Set();\n' + ['CMP_MIN_UNITS', 'CMP_SHOW_PCT'].map(c => html.match(new RegExp('const ' + c + ' = [^;]+;'))[0]).join('\n');
  const code = consts + '\nlet publicationHistory = [];\nlet _blockStatsFor = null, _blockStats = null;\n' + names.map(grab).join('\n') + '\nthis.activeTags = activeTags; this.setFresh = v => { freshOnly = v; };';
  vm.createContext(ctx); vm.runInContext(code, ctx); return ctx;
}

let failures = 0, n = 0;
const assert = (c, m) => { n++; if (!c) { failures++; console.error('FAIL:', m); } };

// Public shell worker: no account data, no replacement of push worker.
{
 const source=fs.readFileSync(__dirname+'/vanta-shell-sw.js','utf8');
 const handlers={};
 const c={URL,Set,Request:class{},self:{registration:{scope:'https://example.test/vanta/'},addEventListener:(k,fn)=>handlers[k]=fn}};
 vm.createContext(c);vm.runInContext(source,c);
 let intercepted=0;
 const probe=(url,method='GET',mode='cors')=>handlers.fetch({request:{url,method,mode},respondWith:()=>intercepted++,waitUntil:()=>{}});
 probe('https://firestore.googleapis.com/v1/documents');
 probe('https://example.test/vanta/private.json');
 probe('https://example.test/vanta/index.html','POST');
 assert(intercepted===0,'Private/API/non-GET requests bypass shell cache');
 assert(source.includes("k.startsWith('vanta-shell-')"),'Only own cache versions are removed');
 assert(source.includes('cache.match(key))||update'),'Cached shell is preferred to network');
 assert(grab('registerVantaShell').includes('w.scriptURL!==script'),'Existing notification registration is preserved');
}
// Only failed startup may reload on network restoration.
{
 let online,reloads=0;
 const c={db:null,navigator:{onLine:false},window:{addEventListener:(name,fn)=>{if(name==='online')online=fn;}},location:{reload:()=>reloads++}};
 vm.createContext(c);vm.runInContext(grab('armStartupRecovery'),c);c.armStartupRecovery();
 online();assert(reloads===0,'Offline events cannot trigger recovery');
 c.navigator.onLine=true;c.db={};online();assert(reloads===0,'Connected session is never reloaded');
 c.db=null;online();online();assert(reloads===1,'Failed startup retries once when connectivity returns');
}
// Cached listing warning is independent of the selected tab.
{
 let hidden=true,status='offline';
 const notice={textContent:'',classList:{toggle:(k,v)=>hidden=v}};
 const c={document:{getElementById:()=>notice},allListings:[{}],getAtlasLiveStatus:()=>status};
 vm.createContext(c);vm.runInContext(grab('updateOfflineListingNotice'),c);
 c.updateOfflineListingNotice();assert(!hidden&&notice.textContent.includes('آفلاین'),'Offline records are labeled');
 status='checking';c.updateOfflineListingNotice();assert(!hidden,'Partial data remains labeled');
 status='received';c.updateOfflineListingNotice();assert(hidden,'Confirmed data removes warning');
 c.allListings=[];status='offline';c.updateOfflineListingNotice();assert(hidden,'No stale data warning for empty list');
}
// Auth must be restored before anonymous sign-in; a failed login is not readiness.
{
 assert(html.includes("finish(new Error('Auth restoration timed out'))"),'Auth restoration timeout rejects rather than replacing an unknown session');
 assert(html.includes("clearTimeout(timer);")&&html.includes("if(settled&&unsubscribe)unsubscribe();"),'Temporary auth listener is released');
 assert(html.includes("فعال باشه):', e); throw e;"),'Anonymous sign-in failure propagates to startup recovery');
}
// Account-scoped operator preview is bounded and excludes contact data.
{
 const store=new Map(),now=Date.now();
 const c={localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}};
 vm.createContext(c);for(const n of ['operatorPreviewKey','readOperatorPreview','saveOperatorPreview'])vm.runInContext(grab(n),c);
 c.saveOperatorPreview('a',[{id:'operator_1',createdAt:new Date(now).toISOString(),phone:'123456789',raw:'private',price:9},{id:'operator_2',createdAt:new Date(now-90000000).toISOString()}],now);
 const rows=c.readOperatorPreview('a',now);
 assert(rows.length===1&&rows[0].price===9&&!('phone' in rows[0])&&!('raw' in rows[0]),'Preview excludes contact and expired records');
 assert(c.readOperatorPreview('b',now).length===0,'Preview is scoped to authenticated UID');
 assert(c.readOperatorPreview('a',now+86400001).length===0,'Preview expires');
 c.saveOperatorPreview('a',[],now);assert(c.readOperatorPreview('a',now).length===0,'Confirmed empty result replaces preview');
}
// Storage must not participate in the initial SDK import batch.
{
 const batch=html.match(/const \[appM, authM, fsM\] = await Promise\.all\(\[([\s\S]*?)\]\)/);
 assert(batch&&!batch[1].includes('storage'),'Startup imports only essential SDK modules');
 assert(html.includes('loadStorage: async()=>')&&html.includes('await getMediaStorage()'),'Media operations load Storage on demand');
}
// Startup shell must not wait for Firebase imports or authentication.
{
  const calls=[];
  const c={document:{getElementById:()=>({classList:{remove:x=>calls.push(x)}})},navigator:{onLine:true},finishStartupSplash:x=>calls.push(x),setHeaderConnection:x=>calls.push(x)};
  vm.createContext(c);vm.runInContext(grab('openStartupShell'),c);
  c.openStartupShell();
  assert(calls[0]==='hidden'&&calls[1]===true&&calls[2]===null,'Shell opens while backend is pending');
  c.navigator.onLine=false;c.openStartupShell();
  assert(calls.at(-1)===false,'Offline startup status is explicit');
  const initSource=grab('init');
  assert(initSource.indexOf('openStartupShell();')<initSource.indexOf('await window.__backendReady'),'UI opens before backend resolves');
  assert(initSource.includes('clearTimeout(slowStartup)')&&initSource.includes('12000'),'Slow connection has a bounded status timer');
  assert(html.includes('media="print" onload="this.media=\'all\'"'),'Remote font does not block initial rendering');
}
// VANTA startup branding: the existing local icon replaces the text-only screen.
{
  const manifest=JSON.parse(fs.readFileSync(__dirname+'/manifest.json','utf8'));
  assert(html.includes('id="notReady" class="startup-splash"')&&html.includes('src="icons/icon-512.png" alt="" width="512" height="512"'),'Startup screen uses the original full-size icon');
  assert(!html.includes('در حال اتصال به دیتابیس زنده…'),'Old startup text removed');
  assert(/#notReady\.startup-splash\{[^}]*position:fixed;inset:0/.test(html)&&html.includes('object-fit:contain;object-position:center;'),'Splash fills viewport without stretching or clipping artwork');
  assert(manifest.icons.some(i=>i.src==='icons/icon-512.png'&&i.purpose.split(' ').includes('maskable')),'Adaptive icon uses the larger approved artwork');
  const scheduled=[],hidden=[];
  const c={document:{getElementById:()=>({classList:{add:x=>hidden.push(x)}})},performance:{now:()=>200},window:{__startupSplashStartedAt:0},setTimeout:(fn,delay)=>scheduled.push({fn,delay}),Math,Number};
  vm.createContext(c);vm.runInContext(grab('finishStartupSplash'),c);
  c.finishStartupSplash(true);
  assert(scheduled.length===1&&scheduled[0].delay===1000&&!hidden.length,'Fast startup displays the icon for about 1.2 seconds');
  scheduled.shift().fn();assert(hidden.pop()==='hidden','Scheduled splash dismisses normally');
  c.performance.now=()=>2000;c.finishStartupSplash(true);
  assert(hidden.pop()==='hidden'&&!scheduled.length,'Slow startup is not delayed further');
  c.performance.now=()=>200;c.finishStartupSplash(false);
  assert(hidden.pop()==='hidden'&&!scheduled.length,'Connection failure reveals existing error without a forced delay');
}

const ctx = load(['buildTodaySummary', 'groupListings', 'createPublicationLookup', 'buildGroup', 'archivedPublicationsFor', 'withPublicationHistory', 'parsePriceToMillions', 'adMatchesRule', 'describeRule', 'fsValueToJs', 'fsFieldsToObj', 'baleQueryBody', 'parseRunQuery', 'mapBaleDoc', 'repairLegacyBaleContactPrice','sourcePriceText','sourceMeterPriceText', 'mergeBale', 'lastSeenOf', 'daysSince', 'isStale', 'matchesFresh', 'staleBadgeHtml', 'timeLineHtml', 'relTime', 'tehranMidnightTimestamp', 'followUpTime', 'floorLabel', 'zoneLabel', 'followUpLabel', 'normalizeNumbers', 'normalizeChars', 'extractTags', 'displayTags', 'listingTags', 'matchesTags', 'tagsHtml', 'dedupKey', 'unitId', 'getBlockStats', 'medianOf', 'fmtMillions', 'priceVsBlock', 'cmpBadgeHtml', 'cmpDetailHtml'],
  { allListings: [], esc: x => String(x), Intl, Date, Math });
const L = (o) => Object.assign({ id: Math.random(), zone: 3, block: 12, floor: 1, direction: 'شمالی', price: 6000, phone: '0912', createdAt: '2026-10-01T00:00:00Z' }, o);
const setAll = (arr) => { ctx.allListings = arr; };   // آرایه‌ی تازه = کش باطل می‌شه، مثل mergeListingSources

// بلوک با ۴ واحدِ دیگه: میانه ۶۰۰۰
const base = [L({ floor: 2, price: 5800 }), L({ floor: 3, price: 6000 }), L({ floor: 4, price: 6200 }), L({ floor: 5, price: 6400 })];
const cheap = L({ floor: 1, price: 5100 });
setAll([...base, cheap]);
let c = ctx.priceVsBlock(cheap);
assert(c && c.median === 6100 && c.n === 4 && c.min === 5800 && c.max === 6400, 'میانه‌ی بقیه‌ی واحدها: ' + JSON.stringify(c));
assert(c.pct === -16, 'درصدِ اختلاف: ' + c.pct);
assert(ctx.cmpBadgeHtml(cheap).includes('16٪ ارزون‌تر') && ctx.cmpBadgeHtml(cheap).includes('cmp-low'), 'برچسبِ ارزون');
const pricey = L({ floor: 1, price: 7300 });
setAll([...base, pricey]);
assert(ctx.cmpBadgeHtml(pricey).includes('گران‌تر') && ctx.cmpBadgeHtml(pricey).includes('cmp-high'), 'برچسبِ گران');
const near = L({ floor: 1, price: 6100 });
setAll([...base, near]);
assert(ctx.cmpBadgeHtml(near) === '', 'نزدیکِ میانه برچسب نمی‌گیره');
assert(ctx.cmpDetailHtml(near).includes('نزدیکِ میانه'), 'ولی توی جزئیات نوشته می‌شه');

// کمتر از ۳ واحدِ دیگه → هیچ مقایسه‌ای
setAll([...base.slice(0, 2), cheap]);
assert(ctx.priceVsBlock(cheap) === null, 'با ۲ واحدِ دیگه مقایسه نشه');

// یک واحدِ تکراری (چند بار آپلود) فقط یک‌بار شمرده بشه، با قیمتِ تازه‌ترین
const rep = [L({ floor: 2, price: 9000, createdAt: '2026-09-01T00:00:00Z' }), L({ floor: 2, price: 5800, createdAt: '2026-10-05T00:00:00Z' }), ...base.slice(1)];
setAll([...rep, cheap]);
c = ctx.priceVsBlock(cheap);
assert(c.n === 4 && c.median === 6100 && c.max === 6400, 'تکراری یه‌بار و با قیمتِ تازه‌تر: ' + JSON.stringify(c));

// آرشیوشده، بدونِ بلوک، بدونِ قیمت، و بلوکِ زونِ دیگه نادیده گرفته بشن
setAll([...base, L({ floor: 6, price: 1000, archived: true }), L({ floor: 7, price: 1, zone: 4 }), L({ floor: 8, block: null }), cheap]);
c = ctx.priceVsBlock(cheap);
assert(c.n === 4 && c.min === 5800, 'آرشیو/زونِ دیگه/بدونِ بلوک حساب نشن: ' + JSON.stringify(c));
assert(ctx.priceVsBlock(L({ price: null })) === null && ctx.priceVsBlock(L({ block: null })) === null, 'بدونِ قیمت/بلوک → null');

// ---- فیلترِ برچسب‌ها ----
const T = (raw, tags) => L({ raw, tags, floor: Math.floor(Math.random() * 1e6) });
const loanFull = T('زون 3 بلوک 12 وام ب روز تخلیه ب روز', undefined);   // قدیمی: برچسبِ ذخیره‌شده ندارد
const guar = T('ضامن وام ت', ['guarantor', 'loan']);                      // جدید: برچسبِ ذخیره‌شده دارد
const plain = T('قیمت 7000', []);
assert(ctx.listingTags(loanFull).includes('loan_current') && ctx.listingTags(loanFull).includes('vacant_now'), 'فایلِ قدیمی از روی متنِ اصلی برچسب می‌گیرد');
assert(ctx.listingTags(guar).join() === 'guarantor,loan', 'برچسبِ ذخیره‌شده ملاک است');
const pass = (l) => ctx.matchesTags(l);
assert([loanFull, guar, plain].every(pass), 'بدونِ فیلتر همه رد می‌شن');
ctx.activeTags.add('loan');
assert(pass(loanFull) && pass(guar) && !pass(plain), 'فیلترِ وام‌دار');
ctx.activeTags.add('guarantor');
assert(!pass(loanFull) && pass(guar), 'دو برچسب با هم «و» می‌شن');
ctx.activeTags.clear();
ctx.activeTags.add('loan_current'); ctx.activeTags.add('vacant_now');
assert(pass(loanFull) && !pass(guar), 'وام به‌روز و تخلیه به‌روز');
assert(ctx.tagsHtml(loanFull).includes('وام به‌روز') && !ctx.tagsHtml(loanFull).includes('>وام‌دار<'), 'کارت فقط برچسبِ دقیق‌تر را نشان می‌دهد');
assert(ctx.tagsHtml(plain) === '', 'بدونِ برچسب، چیزی نشون داده نمی‌شه');
ctx.activeTags.clear();

// ---- چرخه‌ی عمر: آخرین تأیید، قدیمی، پیگیری ----
const NOW = Date.parse('2026-10-20T12:00:00Z');
const ago = (d) => new Date(NOW - d * 86400000).toISOString();
assert(ctx.daysSince(ago(3), NOW) === 3 && ctx.daysSince('نامعتبر', NOW) === null, 'محاسبه‌ی روز');
assert(ctx.isStale({ createdAt: ago(8) }, NOW) && !ctx.isStale({ createdAt: ago(6) }, NOW), 'مرزِ ۷ روز');
assert(!ctx.isStale({ createdAt: ago(30), lastSeen: ago(1) }, NOW), 'پست‌شدنِ دوباره (آخرین تأیید تازه) یعنی قدیمی نیست');
assert(ctx.isStale({ createdAt: ago(30), lastSeen: ago(9) }, NOW), 'آخرین تأییدِ قدیمی → قدیمی');
assert(!ctx.isStale({ createdAt: ago(30), status: 'فروخته شد' }, NOW) && !ctx.isStale({ createdAt: ago(30), status: 'رزرو شد' }, NOW), 'فایل با وضعیت «قدیمی» نیست');
assert(!ctx.isStale({}, NOW), 'بدونِ تاریخ قدیمی حساب نمی‌شه');
ctx.setFresh(false); assert(ctx.matchesFresh({ createdAt: ago(40) }), 'بدونِ فیلتر همه رد می‌شن');
ctx.setFresh(true);
const realNow = Date.now; 
assert(ctx.matchesFresh({ createdAt: new Date().toISOString() }) && !ctx.matchesFresh({ createdAt: ago(0 + 400) }), 'فیلترِ «فقط تازه‌ها»');
ctx.setFresh(false);
// خطِ زمانِ کارت
const once = ctx.timeLineHtml({ createdAt: new Date().toISOString(), uploadCount: 1 });
assert(once.includes('class="time"') && !once.includes('آخرین تأیید'), 'یک‌بار آپلود: زمانِ ساده');
// cross-source observations collapse into one semantic group and preserve counts/sources
const cross = ctx.buildGroup([
  L({ id:'wa1', source:'operator', sources:['whatsapp'], uploadCount:2, createdAt:ago(4), lastSeen:ago(2) }),
  L({ id:'ba1', source:'bale', sources:['bale'], uploadCount:3, createdAt:ago(3), lastSeen:ago(1) })
]);
assert(cross.uploadCount === 5 && cross.sources.includes('whatsapp') && cross.sources.includes('bale') && cross.lastSeen === ago(1),
  'ادغام سراسری واتساپ/بله + شمارش مشاهده‌ها: ' + JSON.stringify(cross));

const rep2 = ctx.timeLineHtml({ createdAt: ago(10), lastSeen: ago(1), uploadCount: 3 });
assert(rep2.includes('اولین بار') && rep2.includes('آخرین تأیید'), 'چندبار آپلود: اولین بار / آخرین تأیید');
// ساعتِ یادآوریِ پیگیری: ۱۰ صبحِ تهران (= ۰۶:۳۰ UTC)، N روز بعد، و همیشه آینده
const t1 = new Date(ctx.followUpTime(1, NOW));
assert(t1.getUTCHours() === 6 && t1.getUTCMinutes() === 30, 'ساعتِ ۱۰ تهران: ' + t1.toISOString());
assert(ctx.followUpTime(1, NOW) > NOW && ctx.followUpTime(7, NOW) - ctx.followUpTime(1, NOW) === 6 * 86400000, 'فاصله‌ی روزها');
assert(ctx.followUpLabel({ zone: 3, block: 52, floor: 1, phone: '0912' }) === 'پیگیری: زون 3 · بلوک 52 · طبقه 1 — هنوز هست؟ 0912', 'برچسبِ یادآوری: ' + ctx.followUpLabel({ zone: 3, block: 52, floor: 1, phone: '0912' }));

// ---- خواندنِ کم‌حجمِ آگهی‌های ربات ----
const body = ctx.baleQueryBody('2026-10-01T00:00:00.000Z', 500).structuredQuery;
assert(body.from[0].collectionId === 'bale_listings' && body.limit === 500 && body.where.fieldFilter.op === 'GREATER_THAN_OR_EQUAL'
  && body.where.fieldFilter.value.timestampValue === '2026-10-01T00:00:00.000Z' && body.orderBy[0].direction === 'ASCENDING', 'بدنه‌ی کوئری');
const fsDoc = (id, extra) => ({ name: 'projects/p/databases/(default)/documents/bale_listings/' + id, fields: Object.assign({
  zone: { integerValue: '3' }, block: { integerValue: '12' }, floor: { integerValue: '2' }, price: { integerValue: '6250' },
  priceText: { stringValue: '6/250' }, createdAt: { timestampValue: '2026-10-19T10:00:00Z' },
  tags: { arrayValue: { values: [{ stringValue: 'loan' }] } },
  priceDrop: { mapValue: { fields: { fromText: { stringValue: '6/500' }, toText: { stringValue: '6/250' } } } },
}, extra || {}) });
const parsed = ctx.parseRunQuery([{ readTime: 'x' }]);
assert(parsed.length === 0 && ctx.parseRunQuery(null).length === 0, 'پاسخِ خالی (فقط readTime) یعنی هیچ سندی');
const mapped = ctx.mapBaleDoc(ctx.parseRunQuery([{ document: fsDoc('abc') }, { readTime: 'y' }])[0]);
assert(mapped.id === 'bale_abc' && mapped.block === 12 && mapped.priceText === '6/250' && mapped.tags.join() === 'loan' && mapped.priceDrop.toText === '6/250' && mapped.source === 'bale', 'نگاشتِ سند: ' + JSON.stringify(mapped));
// ادغام: بدونِ تکرار، قدیمی‌ها (بیش از ۳۰ روز) حذف، و تازه‌ترین createdAt برگردد
const M = new Map(); const nowMs = Date.parse('2026-10-20T12:00:00Z');
const B = (id, iso) => ({ id, createdAt: iso });
let newest = ctx.mergeBale(M, [B('a', '2026-10-19T10:00:00Z'), B('b', '2026-10-18T10:00:00Z'), B('old', '2026-08-01T00:00:00Z')], nowMs);
assert(M.size === 2 && !M.has('old') && newest === '2026-10-19T10:00:00Z', 'قدیمی‌ها حذف و newest درست');
newest = ctx.mergeBale(M, [B('a', '2026-10-19T10:00:00Z'), B('c', '2026-10-20T08:00:00Z')], nowMs);
assert(M.size === 3 && newest === '2026-10-20T08:00:00Z', 'هم‌پوشانیِ درخواست‌ها تکرار نمی‌سازه');
newest = ctx.mergeBale(M, [], Date.parse('2026-12-31T00:00:00Z'));
assert(M.size === 0 && newest === null, 'با گذشتِ زمان کشِ قدیمی خالی می‌شه');

// ---- فیلترهای سفارشی در وب: ورودیِ قیمت، و هم‌خوانی با منطقِ ربات ----
assert(ctx.parsePriceToMillions('') === null && ctx.parsePriceToMillions('  ') === null, 'خالی = بدونِ شرط');
assert(ctx.parsePriceToMillions('7') === 7000 && ctx.parsePriceToMillions('۷') === 7000, '«7» = ۷ میلیارد');
assert(ctx.parsePriceToMillions('7/5') === 7500 && ctx.parsePriceToMillions('6/250') === 6250 && ctx.parsePriceToMillions('۶/۲۵۰') === 6250, 'قالبِ x/xxx');
assert(ctx.parsePriceToMillions('7500') === 7500 && ctx.parsePriceToMillions('950') === 950, 'عددِ میلیونی');
assert(Number.isNaN(ctx.parsePriceToMillions('abc')) && Number.isNaN(ctx.parsePriceToMillions('7/5000')), 'ورودیِ نامعتبر');
const bot = require('./ads-parser');
const rulesToTry = [
  { zones: ['3'], maxPrice: 7000, tags: ['loan'] }, { zones: [], minPrice: 5000 }, { zones: ['kuhsar'] },
  { tags: ['loan', 'guarantor'] }, {}, { zones: ['2', '3'], minPrice: 4000, maxPrice: 6000, tags: [] }, { name: 'دلخواه', zones: ['1'] },
];
const adsToTry = [{ zone: 3, price: 6500, tags: ['loan'] }, { zone: 'kuhsar', price: null, tags: [] }, { zone: 2, price: 4500, tags: ['loan', 'guarantor'] }, { zone: 1, price: 9000 }];
let parity = true;
for (const r of rulesToTry) {
  const full = Object.assign({ zones: [], minPrice: null, maxPrice: null, tags: [] }, r);
  if (ctx.describeRule(full) !== bot.describeRule(full)) { parity = false; console.error('describeRule parity:', JSON.stringify(full)); }
  for (const a of adsToTry) if (ctx.adMatchesRule(a, full) !== bot.adMatchesRule(a, full)) { parity = false; console.error('match parity:', JSON.stringify([full, a])); }
}
assert(parity, 'منطقِ فیلترِ وب و ربات باید دقیقاً یکی باشه');

// ---- داشبوردِ «امروز» ----
{
  const NOWT = Date.parse('2026-10-20T05:00:00Z');                 // ۰۸:۳۰ صبحِ تهران
  const hrs = (h) => new Date(NOWT - h * 3600000).toISOString();
  const mk = (id, o) => Object.assign({ id, zone: 3, block: 10, floor: 1, direction: 'شمالی', price: 6000, phone: '0912' + id, createdAt: hrs(2), raw: '' }, o);
  const listings = [
    mk('1', { createdAt: hrs(2) }),                                                      // جدید
    mk('2', { block: 11, createdAt: hrs(5), priceDrop: { fromText: '7', toText: '6/500' }, price: 6500 }),   // جدید + کاهش
    mk('3', { block: 12, createdAt: hrs(30) }),                                          // قدیمیِ ۳۰ ساعته: جدید نیست
    mk('4', { block: 13, createdAt: hrs(1), archived: true }),                           // آرشیو: نادیده
    mk('5', { zone: 4, block: 20, createdAt: hrs(3), price: 4000, tags: ['loan'] }),     // جدید، ارزون، با فیلتر
    // فایلِ قدیمیِ دوباره‌پست‌شده: همون کلید، اولین‌بار ۵ روز پیش → جدید نیست
    mk('6', { block: 30, createdAt: hrs(120) }), mk('6b', { block: 30, createdAt: hrs(1), phone: '0912' + '6' }),
  ];
  listings[5].phone = listings[6].phone = '09126';
  const S = ctx.buildTodaySummary({
    listings, nowMs: NOWT,
    rules: [{ id: 'r', zones: ['4'], tags: ['loan'] }, { id: 'r2', zones: ['5'] }],
    alarms: [
      { id: 'a1', time: new Date(NOWT - 3600000).toISOString(), label: 'دیروز-امروز', firedAt: null },       // گذشته
      { id: 'a2', time: new Date(NOWT + 5 * 3600000).toISOString(), label: 'امروز عصر', firedAt: null },     // امروز
      { id: 'a3', time: new Date(NOWT + 30 * 3600000).toISOString(), label: 'فردا', firedAt: null },         // فردا: نه
      { id: 'a4', time: new Date(NOWT - 3600000).toISOString(), label: 'زنگ خورده', firedAt: 'x' },         // زنگ‌خورده: نه
    ],
    buyersFor: (l) => (l.zone === 3 && l.price <= 6500 ? [{ phone: '0999', text: 'خریدار' }] : []),
    cmpFor: (l) => (l.zone === 4 ? { pct: -20 } : { pct: -3 }),
    tagsFor: (l) => l.tags || [],
  });
  const ids = S.fresh.map(l => l.id).sort().join();
  assert(ids === '1,2,5', 'فقط فایل‌های ۲۴ ساعتِ اخیر، بدونِ آرشیو و بدونِ بازپستِ قدیمی: ' + ids);
  assert(S.fresh[0].id === '1' && S.fresh[2].id === '2', 'جدیدترین اول: ' + S.fresh.map(l => l.id));
  assert(S.byZone[3] === 2 && S.byZone[4] === 1, 'تفکیکِ زون: ' + JSON.stringify(S.byZone));
  assert(S.drops.length === 1 && S.drops[0].id === '2', 'کاهش قیمت');
  assert(S.cheap.length === 1 && S.cheap[0].id === '5', 'ارزون‌تر از بلوک (≥۱۰٪)');
  assert(S.matches.length === 2 && S.matches.every(m => m.buyers.length === 1), 'خریدارِ مناسبِ فایل‌های جدید: ' + S.matches.length);
  assert(S.ruleHits.length === 1 && S.ruleHits[0].rule.id === 'r' && S.ruleHits[0].listings[0].id === '5', 'فقط فیلترِ دارای نتیجه');
  assert(S.followUps.map(a => a.id).join() === 'a1,a2' && S.followUps[0].late === true && S.followUps[1].late === false, 'پیگیری‌های امروز + گذشته، نه فردا/زنگ‌خورده: ' + S.followUps.map(a => a.id));
  // یادآوریِ زنگ‌نخورده‌ی ۸ روز پیش دیگه توی پیگیری‌های امروز نیست، ولی ۶ روز پیش هنوز هست
  const old = ctx.buildTodaySummary({ listings: [], nowMs: NOWT, rules: [], alarms: [
    { id: 'o8', time: new Date(NOWT - 8 * 86400000).toISOString(), firedAt: null }, { id: 'o6', time: new Date(NOWT - 6 * 86400000).toISOString(), firedAt: null } ],
    buyersFor: () => [], cmpFor: () => null, tagsFor: () => [] });
  assert(old.followUps.map(a => a.id).join() === 'o6', 'مرزِ ۷ روزِ یادآوریِ گذشته: ' + old.followUps.map(a => a.id));
  const empty = ctx.buildTodaySummary({ listings: [], nowMs: NOWT, rules: [], alarms: [], buyersFor: () => [], cmpFor: () => null, tagsFor: () => [] });
  assert(empty.fresh.length === 0 && empty.followUps.length === 0 && empty.stale === 0, 'حالتِ خالی کرش نمی‌کنه');
  // پایانِ «امروز» به وقتِ تهران: ۲۰ اکتبر ۲۳:۵۰ تهران هنوز امروزه، ۲۱ اکتبر ۰۰:۱۰ تهران نه
  const late = ctx.buildTodaySummary({ listings: [], nowMs: Date.parse('2026-10-20T00:30:00Z'), rules: [], alarms: [
    { id: 'x', time: '2026-10-20T20:00:00Z', label: 'نزدیکِ نیمه‌شب' }, { id: 'y', time: '2026-10-20T21:30:00Z', label: 'بعد از نیمه‌شب' } ],
    buyersFor: () => [], cmpFor: () => null, tagsFor: () => [] });
  assert(late.followUps.map(a => a.id).join() === 'x', 'مرزِ نیمه‌شبِ تهران: ' + late.followUps.map(a => a.id));
}

// ---- رندرِ داشبورد (با تابع‌های وابسته‌ی ساختگی) ----
{
  const NOWR = Date.now();
  const box = { innerHTML: '' };
  const stubs = {
    allListings: [
      { id: 'n1', zone: 3, block: 10, floor: 1, price: 6000, createdAt: new Date(NOWR - 3600000).toISOString(), phone: '0912' },
      { id: 'n2', zone: 3, block: 11, floor: 2, price: 6500, createdAt: new Date(NOWR - 7200000).toISOString(), phone: '0913', priceDrop: { fromText: '7', toText: '6/500' } },
    ],
    alertRules: [{ id: 'r', zones: ['3'] }],
    alarms: [{ id: 'a', time: new Date(NOWR - 60000).toISOString(), label: '<b>x</b>', firedAt: null }],
    esc: (x) => String(x).replace(/</g, '&lt;'),
    findMatchingBuyers: () => [{ phone: '0999', text: 'خریدار زون 3' }], priceVsBlock: () => null, listingTags: () => [],
    listingCardHtml: (l) => `<card ${l.id}>`, buyerSnippet: (t) => t, formatAlarmTime: () => 'ساعت',
    document: { getElementById: (id) => (id === 'todayBody' ? box : null), querySelectorAll: () => [] },
    userTab: 'today', sortMode: 'block', setUserTab() {}, render() {},
  };
  const c2 = load(['renderToday', 'todaySectionHtml', 'zoneLabel', 'tehranMidnightTimestamp', 'isStale', 'lastSeenOf', 'daysSince', 'buildTodaySummary', 'groupListings', 'createPublicationLookup', 'buildGroup', 'archivedPublicationsFor', 'withPublicationHistory', 'dedupKey', 'adMatchesRule', 'describeRule', 'fmtMillions'], Object.assign({ Intl, Date, Math, Object }, stubs));
  c2.getListingView = () => ({grouped:c2.groupListings(c2.allListings.filter(l=>!l.archived))});
  c2.renderToday();
  const h = box.innerHTML;
  assert(h.includes('<b>۲</b><span>فایل جدید') && h.includes('<b>۱</b><span>کاهش قیمت'), 'شمارنده‌ها رندر بشن');
  assert(h.includes('<card n1>') && h.includes('<card n2>'), 'کارت‌ها رندر بشن');
  assert(h.includes('گذشته') && h.includes('&lt;b>x') && !h.includes('<b>x</b>'), 'پیگیریِ گذشته رندر و متنش escape می‌شه');
  assert(h.includes('0999') && h.includes('🙋'), 'بخشِ خریدارِ مناسب');
  assert(h.includes('🎯 زون 3'), 'بخشِ فیلتر');
}

// قالبِ قیمت
assert(ctx.fmtMillions(6250) === '6/250' && ctx.fmtMillions(8000) === '8/000' && ctx.fmtMillions(950) === '950', 'قالبِ قیمت');

// Mobile regression: bursts of incoming data should render once, and the
// active tab at paint time (not at arrival time) decides which panel updates.
{
  const vmRender = require('vm');
  const pending = [];
  const calls = [];
  let liveUpdates = 0;
  const renderCtx = {
    requestAnimationFrame: cb => { pending.push(cb); return pending.length; },
    ownListings: [{ id: 'own' }], baleListings: [], operatorListings: [],
    allListings: [], listingViewCache: {},
    userTab: 'explore',navRenderPending:false,
    atlasLiveRequested: false,
    sendAtlasLiveCounts: () => { liveUpdates++; },
    render: () => calls.push('explore'),
    renderManual: () => calls.push('manual'),
    renderSaved: () => calls.push('saved'),
    renderToday: () => calls.push('today'),
    renderGhadir: () => calls.push('ghadir'),
  };
  vmRender.createContext(renderCtx);
  vmRender.runInContext('let listingRenderPending = false;\n' +
    grab('externalContentKey') + '\n' + grab('suppressExternalDuplicates') + '\n' + grab('scheduleListingRender') + '\n' + grab('mergeListingSources'), renderCtx);
  renderCtx.mergeListingSources();
  renderCtx.baleListings = [{ id: 'bale' }];
  renderCtx.mergeListingSources();
  assert(pending.length === 1 && calls.length === 0, 'دو دریافت پشت سر هم فقط یک رندر صف کنند');
  assert(renderCtx.allListings.length === 2, 'اطلاعات جدید پیش از رندر در دسترس باشند');
  renderCtx.userTab = 'saved';
  pending.shift()();
  assert(calls.join(',') === 'saved', 'پنل فعال در زمان رندر انتخاب شود');
  renderCtx.mergeListingSources();
  pending.shift()();
  assert(calls.join(',') === 'saved,saved', 'پس از اجرای رندر، نوبت جدید مجاز باشد');
  assert(liveUpdates === 0, 'LIVE خاموش نباید به‌روزرسانی نقشه بفرستد');
  renderCtx.atlasLiveRequested = true;
  renderCtx.mergeListingSources();
  assert(liveUpdates === 1, 'LIVE فعال باید با دریافت فایل به‌روزرسانی شود');
  pending.shift()();
  renderCtx.atlasLiveRequested = false;
  renderCtx.mergeListingSources();
  assert(liveUpdates === 1, 'بعد از بستن LIVE ارسال دوباره انجام نشود');
  pending.shift()();
}

// Argus ingestion: invalid timestamps must not crash a whole fetch,
// and missing values must remain stable between polling cycles.
{
  const timeCtx = load(['operatorTimestamp'], { Date, Number });
  assert(timeCtx.operatorTimestamp(1700000000000) === '2023-11-14T22:13:20.000Z', 'زمان معتبر آرگوس تبدیل شود');
  assert(timeCtx.operatorTimestamp('bad', 'fallback') === 'fallback', 'زمان خراب باعث خطا نشود');
  assert(timeCtx.operatorTimestamp(undefined, 'fallback') === 'fallback', 'زمان غایب ثابت بماند');
  assert(timeCtx.operatorTimestamp(999999999999999999, null) === null, 'زمان خارج از بازه امن باشد');
}

// Bale live Firestore fields must survive mapping to the listing UI.
{
  const baleCtx = load(['mapBaleDoc','repairLegacyBaleContactPrice','sourcePriceText','sourceMeterPriceText','normalizeNumbers','normalizeChars'], { fsFieldsToObj: fields => Object.fromEntries(
    Object.entries(fields).map(([k,v])=>[k,v.integerValue != null ? Number(v.integerValue) : v.stringValue])
  ) });
  const doc = baleCtx.mapBaleDoc({
    name:'projects/p/databases/(default)/documents/bale_listings/-100_1_0',
    fields:{zone:{integerValue:'3'},block:{integerValue:'12'},floor:{integerValue:'2'},
      area:{integerValue:'85'},rooms:{integerValue:'2'},price:{integerValue:'5200'},
      phone:{stringValue:'09121234567'}}
  });
  assert(doc.area===85 && doc.rooms===2 && doc.price===5200 && doc.phone==='09121234567',
    'متراژ و اتاق و قیمت و تلفن بله تا نمایش حفظ شوند');
}

// Neon dashboard counters must reflect real records, not mock design numbers.
{
  for (const id of ['exploreStats','statTotal','statNew','statDrops','statSaved']){
    assert(html.includes('id="' + id + '"'), 'آمار داشبورد وجود داشته باشد: ' + id);
  }
  assert(html.includes("grouped.filter(l => !!l.priceDrop)") &&
    html.includes("savedListingIds.size.toLocaleString('fa-IR')"),
    'آمار کاهش قیمت و ذخیره‌شده از داده واقعی محاسبه شود');
}
// Card click opens details; no duplicate text save/detail buttons.
{
  assert(html.includes('class="u-card" onclick="showDetail('),'کارت با لمس جزئیات را باز کند');
  assert(!html.includes('ⓘ جزئیات</button>') && !html.includes('♧ ذخیره'),
    'دکمه‌های تکراری جزئیات و ذخیره حذف شوند');
  assert(html.includes('listing-call'),'تماس مستقیم در صورت داشتن شماره معتبر حفظ شود');
}
// Header menu was intentionally removed; the approved dock and Today shortcuts remain.
{
  for(const tab of ['explore','today','manual','ghadir','buyers']){
    assert(html.includes('data-tab="' + tab + '"'), 'منوی پایین: ' + tab);
  }
  assert(!html.includes('class="nav-burger"') && !html.includes('id="navMenu"'),
    'دکمه منوی بالایی حذف شده باشد');
  assert(html.includes('class="today-shortcuts"') &&
    html.includes("onclick=\"selectNavTab('saved')\"") &&
    html.includes("onclick=\"selectNavTab('map')\""),
    'منوهای ذخیره‌ها و نقشه از خانه قابل استفاده باشند');
  assert(grab('listingCardHtml').includes('savedHeartSvg()') &&
    grab('listingCardHtml').includes('aria-pressed=') && grab('listingCardHtml').includes('toggleSaveListing(this.dataset.saveListing)'),
    'ذخیره با قلب و وضعیت قابل دسترس نمایش داده شود');
}
// Detail features are extracted from original text without inventing missing fields.
{
  const c=load(['detailTextFeatures'],{});
  const get=raw=>Object.fromEntries(c.detailTextFeatures(raw));
  const present=get('زون ۱ بلوک ۲۳ پارکینگ اختصاصی، انباری، آسانسور، سند تک برگ، ساخت ۱۴۰۲، فروش فوری');
  assert(present['پارکینگ']==='دارد' && present['انباری']==='دارد' &&
    present['آسانسور']==='دارد' && present['سند']==='تک برگ' &&
    present['سال ساخت']==='1402' && present['فروش']==='فوری',
    'ویژگی‌های صریح از متن اصلی استخراج شوند');
  const absent=get('بدون پارکینگ، انباری ندارد، فاقد آسانسور');
  assert(absent['پارکینگ']==='ندارد' && absent['انباری']==='ندارد' &&
    absent['آسانسور']==='ندارد','عبارت‌های منفی به دارد تبدیل نشوند');
  const unknown=get('زون ۱ بلوک ۲۳ طبقه ۳ قیمت ۹۸۵۰');
  assert(Object.keys(unknown).length===0,'ویژگی ناموجود حدس زده نشود');
  const ambiguous=get('پارکینگ دارد اما بدون پارکینگ هم نوشته شده');
  assert(!Object.hasOwn(ambiguous,'پارکینگ'),'تناقض در متن نمایش داده نشود');
  assert(!html.includes('>نکات مهم</h3>'),'بخش نکات مهم به طرح اضافه نشود');
}
// Explore and Kuhsar/Ghadir share the same tag and freshness filters.
{
  assert(html.includes('id="ghadirTagFilters"'),'کوهسار و غدیر فیلترهای پیشرفته داشته باشند');
  const elements = new Map();
  const element = id => { if (!elements.has(id)) elements.set(id,{innerHTML:''}); return elements.get(id); };
  const filterCtx = load(['renderTagFilters'], {document:{getElementById:element},esc:String,updateExploreFilterCount:()=>{}});
  filterCtx.renderTagFilters();
  assert(element('tagFilters').innerHTML.length > 0 && element('tagFilters').innerHTML === element('ghadirTagFilters').innerHTML &&
    element('extraTagFilters').innerHTML.length > 0 && element('extraTagFilters').innerHTML === element('ghadirExtraTagFilters').innerHTML,
    'فیلترهای اصلی و فرعی در هر دو بخش همگام باشند');
  filterCtx.activeTags.add('loan'); filterCtx.setFresh(true); filterCtx.renderTagFilters();
  assert(element('tagFilters').innerHTML === element('ghadirTagFilters').innerHTML &&
    (element('ghadirTagFilters').innerHTML.match(/aria-pressed="true"/g)||[]).length === 2 &&
    element('extraTagFilters').innerHTML === element('ghadirExtraTagFilters').innerHTML,
    'انتخاب و تازگی در هر دو بخش همگام باشند');
  assert(html.includes('inGhadirPriceRange(l) && matchesTags(l) && matchesFresh(l)'),
    'فیلتر برچسب و تازگی روی نتایج کوهسار و غدیر اعمال شود');
}
// Today dashboard uses actual summary counters, not mock design figures.
{
  assert(html.includes('class="today-hero"') && html.includes('امروز در VANTA'),
    'سربرگ امروز مطابق طراحی جدید باشد');
  for(const key of ['fresh','drops','matches','cheap']){
    assert(html.includes("${S."+key+".length.toLocaleString('fa-IR')}"),
      'آمار واقعی امروز نمایش داده شود: '+key);
  }
}
// Manual screen reproduces the reference while retaining real listing selection.
{
  const area=html.slice(html.indexOf('<div id="manualPanel"'),html.indexOf('<div id="buyersPanel"'));
  for(const id of ['manualStepZone','manualStepBlock','manualStepFiles','manualBlockTitle','manualResultsTitle',
    'manualBlockGrid','manualZoneGrid','manualExpandBlocks']){
    assert(area.includes('id="' + id + '"'),'مراحل و نشانگرهای انتخاب دستی: '+id);
  }
  assert(area.includes('class="manual-v2"') || area.includes('hidden manual-v2"'),
    'طراحی جدید انتخاب دستی فعال باشد');
  assert(area.includes('انتخاب منطقه و بلوک') && area.includes('فاز ۱۱ پردیس') &&
    area.includes('نمایش همه بلوک‌ها') && !area.includes('پاکسازی انتخاب') && !area.includes('id="manualShowFiles"') && !area.includes('class="manual-action-row"'),
    'دکمه‌های اضافی حذف شوند و نمایش همه بلوک‌ها باقی بماند');
  assert(!area.includes('class="manual-summary"')&&!area.includes('manualSummary'),'پنل خلاصه پایین حذف شود');
  assert(area.includes('class="manual-legend-dot no-listings"')&&!area.includes('class="manual-legend-dot empty"')&&html.includes('flex:0 0 8px;padding:0;margin:0'),'نقطه بدون فایل مستقل از استایل empty و گرد بماند');
  const occupiedStyle=html.match(/#manualPanel \.manual-grid\.small button\.manual-block-btn\.has-listings\{([^}]+)\}/)?.[1]||'';
  assert(occupiedStyle.includes('background:#087344')&&occupiedStyle.includes('color:#fff'),'بلوک دارای فایل کاملاً سبز با شماره سفید باشد');
  assert(html.includes('.manual-block-btn.has-listings::after{content:none;display:none}'),'نقطه سبز کوچک حذف شود');
  assert(html.includes("font:800 1rem 'Vazirmatn',Tahoma,sans-serif"),'شماره بلوک بزرگ‌تر و خواناتر باشد');
  assert(html.includes('.manual-block-btn.has-listings.selected{')&&html.includes('background:#087344;color:#fff;border:2px solid #e6b1ff'),'بلوک دارای فایل پس از انتخاب هم سبز بماند');
  assert(html.includes('MANUAL_PREVIEW_BLOCK_COUNT = 40') && html.includes('MANUAL_BLOCK_COUNT = 140'),
    'ابتدا ۴۰ بلوک نمایش داده شود و همه ۱۴۰ بلوک در دسترس باشند');
  assert(!html.includes('class="nav-burger"') && !html.includes('id="navMenu"'),
    'دکمه سه‌خط و منوی اضافی در برنامه وجود نداشته باشند');

  const elements={};
  const get=id => {
    if (!elements[id]){
      const classes=new Set();
      elements[id]={
        id,innerHTML:'',textContent:'',disabled:false,attributes:{},
        classList:{toggle(key,on){if(on) classes.add(key);else classes.delete(key);},contains(key){return classes.has(key)}},
        setAttribute(k,v){this.attributes[k]=v},removeAttribute(k){delete this.attributes[k]},
        querySelector(){return {textContent:''}}
      };
    }
    return elements[id];
  };
  const manualGroups=[
    {id:'z1b23',zone:1,block:23,price:200},
    {id:'z3b23',zone:3,block:23,price:300},
    {id:'z1b70',zone:1,block:70,price:400}
  ];
  const ctx={
    userTab:'manual',manualZone:1,manualBlock:null,manualResultsVisible:false,manualShowAllBlocks:false,
    document:{getElementById:get},
    getListingView:()=>({grouped:manualGroups}),
    matchesTags:()=>true,matchesFresh:()=>true,
    listingCardHtml:l=>'<article>'+l.id+'</article>'
  };
  vm.createContext(ctx);
  vm.runInContext('const MANUAL_BLOCK_COUNT=140;const MANUAL_PREVIEW_BLOCK_COUNT=40;let manualIndexCache=null;\n' +
    ['selectManualZone','selectManualBlock','toggleManualAllBlocks','manualBack','getManualIndex','renderManual'].map(grab).join('\n'),ctx);

  const grid = get('manualBlockGrid');
  let gridBuilds=0,gridHTML='';
  Object.defineProperty(grid,'innerHTML',{
    get(){return gridHTML;},
    set(v){gridHTML=v;gridBuilds++;}
  });
  ctx.renderManual();
  assert(/data-block="23" class="manual-block-btn has-listings"/.test(gridHTML)&&/data-block="24" class="manual-block-btn"/.test(gridHTML),'فقط بلوک دارای فایل کلاس سبز بگیرد');
  assert(!get('manualZoneGrid').innerHTML.includes('selectManualZone(null)') &&
    [1,2,3,4,5].every(z=>get('manualZoneGrid').innerHTML.includes('selectManualZone('+z+')')) &&
    (get('manualZoneGrid').innerHTML.match(/<button/g)||[]).length===5,
    'فقط پنج زون انتخاب دستی نمایش داده شوند');
  assert(get('manualBlockGrid').innerHTML.includes('selectManualBlock(40)') &&
    !get('manualBlockGrid').innerHTML.includes('selectManualBlock(41)'),
    'نمای اولیه انتخاب بلوک کوتاه بماند');
  assert(!ctx.manualResultsVisible && !get('manualBlockWrap').classList.contains('hidden'),
    'پیش از انتخاب بلوک فقط شبکه بلوک‌ها دیده شود');

  ctx.selectManualBlock(23);
  assert(gridBuilds===1,
    'لمس بلوک بدون بازسازی شبکه مستقیماً فایل‌ها را باز کند');
  assert(ctx.manualBlock===23 && ctx.manualResultsVisible &&
    get('manualBlockWrap').classList.contains('hidden') && !get('manualResultsWrap').classList.contains('hidden'),
    'لمس بلوک مستقیماً لیست فایل‌ها را باز کند');
  assert(get('manualResultsCount').textContent==='۱ فایل',
    'تعداد واقعی فایل‌های بلوک انتخابی نمایش داده شود');
  assert(ctx.manualResultsVisible && get('manualList').innerHTML.includes('z1b23') &&
    !get('manualList').innerHTML.includes('z3b23'),
    'لمس مستقیم فقط فایل‌های همان زون و بلوک را نشان دهد');
  ctx.manualBack();
  assert(gridBuilds===1,
    'بازگشت از لیست فایل‌ها بدون بازسازی گرید قبلی انجام شود');
  assert(!ctx.manualResultsVisible && ctx.manualBlock===23,
    'بازگشت از فایل‌ها انتخاب بلوک را حفظ کند');
  ctx.selectManualZone(null);
  assert(ctx.manualZone===1,'گزینه همه یا زون نامعتبر پذیرفته نشود');
  ctx.selectManualZone(3);ctx.selectManualBlock(23);
  assert(get('manualList').innerHTML.includes('z3b23')&&!get('manualList').innerHTML.includes('z1b23'),
    'فقط فایل‌های زون انتخاب‌شده نمایش داده شوند');
  ctx.manualBack();
  ctx.selectManualZone(1);
  ctx.toggleManualAllBlocks();
  assert(get('manualBlockGrid').innerHTML.includes('selectManualBlock(140)'),
    'دکمه نمایش همه بلوک‌ها تا بلوک ۱۴۰ را باز کند');
  ctx.selectManualBlock(70);
  assert(ctx.manualResultsVisible && get('manualList').innerHTML.includes('z1b70') &&
    get('manualResultsTitle').textContent==='زون ۱ · بلوک ۷۰',
    'بلوک‌های بزرگ‌تر از ۴۰ نیز مستقیم باز شوند');
  ctx.manualBack();
  assert(ctx.manualShowAllBlocks && !ctx.manualResultsVisible,'بازگشت حالت گسترش شبکه را حفظ کند');
  ctx.toggleManualAllBlocks();
  assert(!ctx.manualShowAllBlocks && ctx.manualBlock===null,'بستن شبکه گسترده انتخاب پنهان را پاک کند');
  ctx.selectManualBlock(2);
  assert(ctx.manualResultsVisible && get('manualList').innerHTML.includes('فایلی برای این بلوک'),'بلوک خالی هم مستقیم پیام بدون فایل نشان دهد');
  ctx.manualBack();ctx.selectManualBlock(141);
  assert(!ctx.manualResultsVisible,'بلوک نامعتبر باز نشود');
}
// Buyer cards retain detail click and use the same heart save affordance.
{
  assert(html.includes('id="buyersCount"') && html.includes('class="buyers-intro"'),
    'خواهان‌ها سربرگ و شمارنده واقعی داشته باشند');
  assert(grab('buyerCardHtml').includes('savedHeartSvg()') &&
    grab('buyerCardHtml').includes('aria-pressed=') && grab('buyerCardHtml').includes('toggleSaveBuyer(this.dataset.saveBuyer)'),
    'قلب ذخیره خواهان همان رفتار قبلی را حفظ کند');
  assert(html.includes('class="detail-info buyer-detail-head"'),
    'جزئیات خواهان با طراحی مشترک نمایش داده شود');
}
// Approved reference hero is static, with one and only one action: day/night.
{
  const header = html.slice(html.indexOf('<header class="u-top pardis-header"'), html.indexOf('</header>') + 9);
  assert(header.includes('VANTA') && header.includes('فاز ۱۱ پردیس'),
    'عنوان فارسی و موقعیت فاز ۱۱ در سربرگ بماند');
  assert(header.includes('assets/pardis-header-skyline.webp'),
    'تصویر سبکِ مرجع به جای آسمان‌خراش SVG قبلی استفاده شود');
  assert((header.split('<button').slice(1) || []).length === 1 && header.includes('id="themeToggle"'),
    'سربرگ دقیقاً یک دکمه، فقط برای تغییر تم، داشته باشد');
  assert(!header.includes('nav-burger') && !header.includes('navMenu') && !header.includes('bell'),
    'منو و اعلان از سربرگ حذف شوند');
  assert(!html.includes('class="roof-scene"') && !html.includes('class="skyline-brand"'),
    'طرح‌های سنگین و جایگزین قبلی از DOM حذف شوند');
  assert(html.includes('id="clockTime"') && html.includes('id="clockDate"') &&
    html.includes('class="today-shortcuts"'),
    'ساعت و مسیرهای بیشتر به خانه منتقل شوند');
  assert(html.includes("localStorage.setItem('pardis-theme'") &&
    html.includes("document.documentElement.dataset.theme"),
    'تم انتخاب‌شده ذخیره شود');
  assert(html.includes('--bg:#eee7f5') && html.includes('data-theme="light"'),
    'تم روز سفید خیلی ملایم با ته‌رنگ بنفش باشد');
  assert(fs.statSync(__dirname + '/assets/pardis-header-skyline.webp').size < 100000,
    'تصویر سربرگ زیر ۱۰۰ کیلوبایت باشد');
}
// Avoid rebuilding large DOM trees for hidden panels.
{
  for(const name of ['renderManual','renderToday','renderGhadir','renderBuyers','renderSaved']){
    assert(html.includes("function "+name+"(){\\n  if (userTab !== '") || html.includes("function "+name+"(){\n  if (userTab !== '"),
      'پنل پنهان بدون رندر اضافی: '+name);
  }
}
// Five-tab dock follows the supplied reference while preserving extra menu routes.
{
  assert(html.includes('id="neonDock"') && html.includes('class="neon-dock"'),
    'منوی پنج‌دکمه‌ای نئونی موجود باشد');
  for(const tab of ['explore','manual','ghadir','buyers','today']){
    assert(html.includes('data-tab="'+tab+'"'), 'دکمه منو: '+tab);
  }
  assert(html.includes("button.dataset.tab === tab") && html.includes("button.setAttribute('aria-current'"),
    'وضعیت دکمه فعال همراه با تب عوض شود');
  assert(html.includes("onclick=\"selectNavTab('saved')\"") && html.includes("onclick=\"selectNavTab('map')\""),
    'ذخیره‌ها و نقشه همچنان از میانبرهای خانه در دسترس باشند');
}
// Approved two-state Explore filters match the provided reference and keep their behavior.
{
  const open = html.indexOf('<div id="explorePanel">');
  const end = html.indexOf('<div class="neon-stats" id="exploreStats"', open);
  const controls = html.slice(open,end);
  assert(controls.includes('id="exploreAdvancedFilters"') && controls.includes('<summary class="pff-more-trigger"'),
    'فیلترهای بیشتر به صورت آکاردئون با حالت باز و بسته باشد');
  assert(controls.indexOf('id="sortFilters"') < controls.indexOf('id="exploreAdvancedFilters"'),
    'مرتب‌سازی مانند طرح مرجع همیشه بالای فیلترهای بیشتر باشد');
  assert(controls.includes('id="priceMinInput"') && controls.includes('id="priceMaxInput"') &&
    controls.includes('محدوده قیمت (قیمت صافی)') && controls.includes('تومان'),
    'بازه‌ی قیمت در پنل بازشونده با واحد تومان نمایش داده شود');
  assert(controls.includes('id="tagFilters"') && controls.includes('id="extraTagFilters"') &&
    controls.includes('سایر ویژگی‌ها'),
    'فیلترهای پرکاربرد و سایر ویژگی‌ها همگی قابل انتخاب باشند');
  assert(controls.includes('id="exploreActiveBadge"') &&
    html.includes('function updateExploreFilterCount()'),
    'تعداد واقعی فیلترهای فعال در حالت بسته نشان داده شود');
  assert(controls.includes('onclick="closeExploreFilters()"') &&
    html.includes('function closeExploreFilters()'),
    'دکمه بستن پنل فعال باشد');
  assert(html.includes('function onPriceRangeInput()') &&
    html.includes('parseTomanToMillion(') && html.includes('formatTomanField(this)'),
    'مقدار تومان بدون تغییر معنای قیمت دیتابیس به فیلتر منتقل شود');
  const ctx = {normalizeNumbers: raw => String(raw)
    .replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c)))
    .replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)))};
  vm.createContext(ctx);
  vm.runInContext(grab('parseTomanToMillion'),ctx);
  assert(ctx.parseTomanToMillion('۷,۸۰۰,۰۰۰,۰۰۰') === 7800,
    'تبدیل هفت میلیارد و هشتصد میلیون تومان به قیمت داخلی ۷۸۰۰');
  assert(ctx.parseTomanToMillion('۱۰٬۰۰۰٬۰۰۰٬۰۰۰') === 10000,
    'تبدیل ده میلیارد تومان به قیمت داخلی ۱۰۰۰۰');
  assert(ctx.parseTomanToMillion('') === null && ctx.parseTomanToMillion('۰') === 0,
    'ورودی خالی بازه را اعمال نکند و صفر درست تشخیص داده شود');
  assert(controls.includes('data-zone="5"') && controls.includes('data-sort="time"'),
    'تمام پنج زون و سه نوع مرتب‌سازی حفظ شده باشند');
}

// Mobile nav must mark selected tabs immediately and only render the last
// destination if several buttons were tapped while the phone was busy.
{
  const frames=[],timers=[],renders=[];
  const panes={};
  const get=id=>{
    if (!panes[id]){
      const chosen=new Set(['hidden']);
      panes[id]={classList:{
        toggle(k,on){if(on)chosen.add(k);else chosen.delete(k);},
        contains(k){return chosen.has(k)}
      }};
    }
    return panes[id];
  };
  const navButtons=['explore','manual','ghadir','buyers','today'].map(tab=>{
    const chosen=new Set();
    return {dataset:{tab},attributes:{},classList:{
      toggle(k,on){if(on)chosen.add(k);else chosen.delete(k);},
      contains:k=>chosen.has(k)
    },setAttribute(k,v){this.attributes[k]=v}};
  });
  const navCtx={
    document:{getElementById:get,querySelectorAll:()=>navButtons},
    requestAnimationFrame:cb=>frames.push(cb),
    setTimeout:cb=>timers.push(cb),
    render:()=>renders.push('explore'),
    renderManual:()=>renders.push('manual'),
    renderGhadir:()=>renders.push('ghadir'),
    renderBuyers:()=>renders.push('buyers'),
    renderToday:()=>renders.push('today'),
    renderSaved:()=>renders.push('saved'),
    renderMapPanel:()=>renders.push('map'),
  };
  vm.createContext(navCtx);
  vm.runInContext("let userTab='explore';let navRenderGeneration=0;let navRenderPending=false;\n"+
    ['selectNavTab','renderActiveTab','setUserTab'].map(grab).join('\n'),navCtx);
  navCtx.selectNavTab('manual');
  assert(get('manualPanel').classList.contains('hidden')===false &&
    navButtons[1].attributes['aria-current']==='page' && renders.length===0,
    'انتخاب دستی و دکمه منو فوراً فعال شوند، بدون مسدودکردن لمس برای رندر');
  navCtx.selectNavTab('today');
  assert(get('manualPanel').classList.contains('hidden') &&
    !get('todayPanel').classList.contains('hidden') && renders.length===0,
    'جابجایی سریع به خانه منتظر ساخت بلوک‌ها نماند');
  frames.splice(0).forEach(cb=>cb());
  timers.splice(0).forEach(cb=>cb());
  assert(renders.join(',')==='today',
    'رندر قدیمی انتخاب دستی لغو و فقط صفحه آخر ساخته شود');
  navCtx.selectNavTab('explore');
  assert(renders.join(',')==='today' && !get('explorePanel').classList.contains('hidden') && navButtons[0].attributes['aria-current']==='page',
    'اکسپلور فوراً فعال شود و رندر پس از بازخورد لمس انجام شود');
  frames.splice(0).forEach(cb=>cb());
  timers.splice(0).forEach(cb=>cb());
  assert(renders.join(',')==='today,explore', 'اکسپلور پس از بازخورد دقیقاً یک بار رندر شود');
  navCtx.selectNavTab('explore');
  assert(frames.length===0 && timers.length===0 && renders.join(',')==='today,explore', 'لمس مجدد منوی فعال رندر اضافی ایجاد نکند');
}

// History lookup must remain source-safe and indexed even for larger input.
{
  const m=load(['groupListings','createPublicationLookup','buildGroup',
    'archivedPublicationsFor','withPublicationHistory','dedupKey'],{allListings:[]});
  const docs=Array.from({length:500},(_,i)=>({
    id:'live-'+i,zone:1,block:i+1,floor:1,price:6000+i,
    phone:'09'+i,createdAt:'2026-10-01',source:'manual'
  }));
  const history=docs.map((d,i)=>({
    originalId:'old-'+i,identityKey:m.dedupKey(d),uploadCount:2,
    createdAt:'2026-09-01',zone:1,block:d.block,source:'manual'
  }));
  m.allListings=docs;
  m.fixtureHistory=history;
  vm.runInContext('publicationHistory = this.fixtureHistory',m);
  const groups=m.groupListings(docs);
  assert(groups.length===500 && groups.every(g=>g.uploadCount===3),
    'صدها فایل با تاریخچه بدون اسکن تکراری و با تعداد آپلود صحیح گروه‌بندی شوند');
  const unrelated={...history[0],originalId:'other',source:'bale',propertyId:'different'};
  m.fixtureHistory=[unrelated];
  vm.runInContext('publicationHistory = this.fixtureHistory',m);
  assert(m.groupListings([docs[0]])[0].uploadCount===1,
    'تاریخچه منبع بی‌ارتباط بدون شناسه مشترک به فایل نچسبد');
}
// PARDIS LIVE V2.1: exercise the map's own syntax and live card helpers.
{
  const mapHtml=fs.readFileSync(__dirname+'/pardis-map-vector-v3.html','utf8');
  for(const [,source] of mapHtml.matchAll(/<script>([\s\S]*?)<\/script>/gi)) new vm.Script(source);
  // Cosmetic polish: keep both card actions in the same physical left column.
  const cssRule=(source,selector)=>{
    const start=source.indexOf(selector+'{');
    if(start<0)throw Error('Missing style: '+selector);
    return source.slice(start+selector.length+1,source.indexOf('}',start));
  };
  const heart=cssRule(html,'body.show-user .u-card .save-btn,body.show-user #explorePanel #uList .u-card .save-btn');
  const pin=cssRule(html,'body.show-user .u-card .listing-map-pin');
  assert(['left:8px','width:36px','height:36px','padding:7px','position:absolute'].every(v=>heart.includes(v)&&pin.includes(v))&&heart.includes('top:8px')&&pin.includes('bottom:8px'),'Heart and location pin share size and physical left inset');
  assert(['width:20px','height:20px'].every(v=>cssRule(html,'body.show-user .u-card .save-btn svg').includes(v)&&cssRule(html,'body.show-user .u-card .listing-map-pin svg').includes(v))&&cssRule(html,'body.show-user .listing-card-footer').includes('padding-left:44px'),'Equal icon glyph sizes and reserved footer space prevent overlap');
  assert(!mapHtml.includes('id="clear"')&&!mapHtml.includes("getElementById('clear')")&&mapHtml.includes('function clearSelect()'),'Remove only visible clear button; preserve reset and zone selection logic');
  const homeTheme=html.match(/<button[^>]*id="themeToggle"[^>]*>([\s\S]*?)<\/button>/)?.[1].replace(/\s+/g,'');
  const mapTheme=mapHtml.match(/<button[^>]*id="theme"[^>]*>([\s\S]*?)<\/button>/)?.[1].replace(/\s+/g,'');
  assert(homeTheme&&homeTheme===mapTheme,'ATLAS and home use identical moon and sun SVGs');
  assert(['width:37px','height:37px','padding:7px','border-radius:50%','background:linear-gradient(150deg,#241333,#100b20)'].every(v=>cssRule(html,'  .theme-toggle').includes(v)&&cssRule(mapHtml,'.top #theme.theme-toggle').includes(v)),'Theme control matches home visual styling');
  assert(cssRule(mapHtml,'.app button,#orbit button').includes('color:#fff8ff')&&cssRule(mapHtml,'body.light .app button,body.light #orbit button').includes('color:#291b3a'),'Button lettering has contrast in both modes');

  const take=name=>{
    const i=mapHtml.indexOf('function '+name+'(');
    if(i<0)throw new Error('Missing map helper: '+name);
    const start=mapHtml.indexOf('{',i);
    let depth=0;
    for(let k=start;k<mapHtml.length;k++){
      if(mapHtml[k]==='{')depth++;
      if(mapHtml[k]==='}'&&--depth===0)return mapHtml.slice(i,k+1);
    }
    throw new Error('Unclosed map helper: '+name);
  };
  const themeAttrs={};let mapLight=false;
  const themeNode={setAttribute:(k,v)=>themeAttrs[k]=v,title:''};
  const themeCtx={document:{body:{classList:{contains:()=>mapLight}},getElementById:()=>themeNode}};
  vm.createContext(themeCtx);vm.runInContext(take('applyAtlasThemeVisual'),themeCtx);
  themeCtx.applyAtlasThemeVisual();
  assert(themeAttrs['aria-pressed']==='true'&&themeNode.title==='حالت روز','Dark map theme offers day mode');
  mapLight=true;themeCtx.applyAtlasThemeVisual();
  assert(themeAttrs['aria-pressed']==='false'&&themeNode.title==='حالت شب','Light map theme offers night mode without replacing SVGs');
  const makeEl=()=>({hidden:true,children:[],textContent:'',scrollTop:0,scrollLeft:0,classList:{toggle(){}},append(...nodes){this.children.push(...nodes)},removeChild(node){const i=this.children.indexOf(node);if(i<0)throw Error('Missing child');this.children.splice(i,1);},insertBefore(node,before){const i=this.children.indexOf(node);if(i>=0)this.children.splice(i,1);const j=before?this.children.indexOf(before):this.children.length;if(j<0)throw Error('Missing anchor');this.children.splice(j,0,node);}});
  const els={atlasCards:makeEl(),orbitCards:makeEl(),orbitUnknown:makeEl()};
  const selectedFloors=[],messages=[];
  const m={document:{getElementById:id=>els[id],createElement:makeEl},
    floorBox:{children:Array.from({length:15},(_,i)=>({...makeEl(),dataset:{floor:String(i)}}))},
    orbit:{hidden:false},selected:'1B1',liveEnabled:true,atlasCardsOpen:true,orbitLiveFloor:null,listingFocusRow:null,
    orbitFloorCounts:new Map(),orbitDraw(){},orbitSelect:f=>selectedFloors.push(f),
    parent:{postMessage:x=>messages.push(x)},
    liveRows:[{id:'a',block:'1B1',floor:0,price:'1',specs:'87 متر'},
      {id:'b',block:'1B1',floor:0,price:'2',specs:'90 متر'},
      {id:'c',block:'1B1',floor:7},{id:'u',block:'1B1',floor:null},
      {id:'other',block:'1B2',floor:7}]};
  vm.createContext(m);
  vm.runInContext(['sameLiveCounts','syncLiveCardList','refreshLiveCards','orbitSelectLiveFloor','dismissOrbitLiveCards'].map(take).join('\n'),m);
  m.refreshLiveCards();
  assert(m.orbitFloorCounts.get(0)===2&&m.orbitFloorCounts.get(7)===1&&m.orbitFloorCounts.get(null)===1,'LIVE floor counts include ground and unknown, exclude other blocks');
  assert(!els.orbitUnknown.hidden&&els.orbitCards.hidden,'Unknown floor remains independently accessible; no cards on initial entry');
  m.orbitSelectLiveFloor(0);
  assert(!els.orbitCards.hidden&&els.orbitCards.children.length===2&&selectedFloors[0]===0,'Ground floor opens its own two cards');
  els.orbitCards.children[0].children.at(-1).onclick();
  assert(messages[0].id==='a'&&messages[0].type==='pff-live-detail','Compact card routes to original listing');
  const first=els.orbitCards.children[0],second=els.orbitCards.children[1];els.orbitCards.scrollTop=42;
  m.refreshLiveCards();
  assert(els.orbitCards.children[0]===first&&els.orbitCards.children[1]===second&&els.orbitCards.scrollTop===42,'Unchanged snapshot preserves card nodes and scroll');
  m.liveRows[1]={...m.liveRows[1],price:'new'};m.refreshLiveCards();
  assert(els.orbitCards.children[0]===first&&els.orbitCards.children[1]!==second&&els.orbitCards.scrollTop===42,'Price update replaces only the changed card');
  const saved=m.liveRows[1];m.liveRows.splice(1,1);m.refreshLiveCards();
  assert(els.orbitCards.children.length===1&&els.orbitCards.children[0]===first&&m.orbitFloorCounts.get(0)===1,'Deletion updates the floor count and removes only its card');
  m.liveRows.splice(1,0,saved);m.refreshLiveCards();
  assert(els.orbitCards.children.length===2&&els.orbitCards.children[0]===first&&m.orbitFloorCounts.get(0)===2,'New listing appears in the currently open floor without replacing existing cards');
  assert(m.dismissOrbitLiveCards()&&els.orbitCards.hidden&&m.orbitLiveFloor===null,'Background closes cards without changing selected floor');
  assert(!m.dismissOrbitLiveCards(),'Empty panel does not consume subsequent background tap');
  m.orbitSelectLiveFloor(5);
  assert(els.orbitCards.hidden,'Empty floor has no cards');
  m.orbitLiveFloor='unknown';m.refreshLiveCards();
  assert(els.orbitCards.children.length===1,'Unknown floor cards do not mix with numbered floors');
  m.liveEnabled=false;m.refreshLiveCards();
  assert(m.orbitFloorCounts.size===0&&els.orbitCards.hidden&&els.orbitUnknown.hidden,'LIVE off clears markers and cards');
  m.liveEnabled=true;m.orbit.hidden=true;m.refreshLiveCards();
  assert(els.atlasCards.children.length===4&&els.orbitCards.hidden,'ATLAS still shows all selected block files');
  // Count badges use projected floor positions, never the number of wall faces.
  vm.runInContext(['layoutOrbitLiveBadges','hitOrbitLiveBadge'].map(take).join('\n'),m);
  const wall=(f,x,y)=>({f,roof:false,p:[[x,y+8],[x+40,y+8],[x+40,y-8],[x,y-8]]});
  const visible=[wall(0,100,270),wall(0,150,270),wall(1,100,230),wall(2,100,223),
    wall(3,100,180),wall(4,8,140),wall(5,100,20),wall(6,100,330),{...wall(7,100,120),roof:true}];
  const counts=new Map([[0,2],[1,1],[2,4],[4,2],[5,1],[6,120],[7,1],[null,2]]);
  const badges=m.layoutOrbitLiveBadges(visible,counts,360,600,2);
  assert(badges.map(b=>b.f).sort().join(',')==='0,2,6','Badges avoid collisions, empty floors, clipped positions and roof');
  assert(badges.find(b=>b.f===0).edge===100&&badges.find(b=>b.f===0).label==='2','Only one badge per floor, anchored to visible outer edge');
  assert(badges.find(b=>b.f===6).label==='99+','Large counts fit the compact badge');
  const chosen=badges.find(b=>b.f===2);
  assert(m.hitOrbitLiveBadge(chosen.x,chosen.y,badges).f===2&&!m.hitOrbitLiveBadge(350,400,badges),'Badge taps target the corresponding floor');
  assert(m.layoutOrbitLiveBadges(visible,new Map(),360,600,2).length===0,'No badges without live counts');
  vm.runInContext(['normalizeLiveStatus','liveStatusLabel'].map(take).join('\n'),m);
  assert(m.normalizeLiveStatus(undefined)==='unconfirmed'&&m.normalizeLiveStatus('bogus')==='unconfirmed','Legacy or invalid status is never assumed fresh');
  assert(m.liveStatusLabel('offline').includes('آفلاین')&&m.liveStatusLabel('unconfirmed').includes('تأیید نشده'),'Connection labels distinguish offline and unconfirmed data');

  // Final gate: actual parent payload -> actual receiver -> actual cards/counts.
  const source={};let mapPaints=0;
  Object.assign(m,{parent:source,byId:new Map([['1B1',{}],['1B2',{}]]),
    liveCounts:new Map(),liveReady:false,liveStatus:'checking',apply:()=>mapPaints++,updateLiveCount(){}});
  m.orbit.hidden=true;m.selected='1B1';m.atlasCardsOpen=true;m.liveEnabled=true;
  vm.runInContext(['validateLiveRows','receiveLiveSnapshot'].map(take).join('\n'),m);
  const data=[
    {id:'manual-1',zone:1,block:1,floor:0,price:5000,area:90,rooms:2},
    {id:'operator_2',zone:1,block:1,floor:7,price:6000},
    {id:'bale_3',zone:1,block:1,floor:null,price:7000},
    {id:'other',zone:1,block:2,floor:7,price:8000},
    {id:'unmapped',zone:1,block:999,floor:2},
    {id:'ghadir',zone:'ghadir',block:1,floor:2},
    {id:'kuhsar',zone:'kuhsar',block:1,floor:2}
  ];
  const payloads=[];
  const frame={contentWindow:{postMessage:p=>payloads.push(p)}};
  const bridge={atlasLiveRequested:true,atlasLiveSignature:null,document:{getElementById:()=>frame,body:{classList:{contains:()=>true}}},getListingView:()=>({grouped:data}),priceShown:()=>'',getAtlasLiveStatus:()=> 'received'};
  vm.createContext(bridge);vm.runInContext(grab('flushAtlasLiveCounts'),bridge);
  bridge.flushAtlasLiveCounts();
  const valid=payloads[0];
  const deliver=p=>m.receiveLiveSnapshot({source,data:p});
  deliver(valid);
  assert(m.liveCounts.get('1B1')===3&&m.liveCounts.get('1B2')===1&&!m.liveCounts.has('1B999')&&els.atlasCards.children.length===3,'Parent-to-map payload renders exactly the supported block listings');
  assert(!valid.rows.some(r=>r.id==='ghadir'||r.id==='kuhsar'),'Special zones remain outside LIVE map scope');
  m.receiveLiveSnapshot({source:{},data:{...valid,rows:[]}});
  assert(m.liveCounts.get('1B1')===3,'Foreign frame cannot clear map listings');
  deliver({...valid,counts:[['1B1',999]],rows:[...valid.rows,valid.rows[0],{id:'bad',block:'1B1',floor:99},{id:'',block:'1B1',floor:0}]});
  assert(m.liveCounts.get('1B1')===3&&els.atlasCards.children.length===3,'Duplicate and invalid rows cannot inflate counts; contradictory count hints do not override rows');
  const paintBefore=mapPaints;
  deliver({...valid,status:'offline'});
  assert(m.liveStatus==='offline'&&m.liveCounts.get('1B1')===3&&mapPaints===paintBefore,'Connection-only transition retains cards and does not repaint map');
  deliver({type:'pff-live-counts',status:'received'});
  assert(m.liveStatus==='unconfirmed'&&m.liveCounts.get('1B1')===3,'Incomplete payload retains existing data and cannot claim freshness');
  m.orbit.hidden=false;m.orbitSelectLiveFloor(7);
  assert(els.orbitCards.children.length===1&&m.orbitFloorCounts.get(7)===1,'ORBIT uses exactly the same validated rows as ATLAS');
  deliver({...valid,rows:valid.rows.filter(r=>r.id!=='operator_2')});
  assert(els.orbitCards.hidden&&!m.orbitFloorCounts.has(7)&&m.liveCounts.get('1B1')===2,'Deletion reconciles block count, floor count and cards together');
  deliver({...valid,rows:[]});
  assert(m.liveCounts.size===0&&m.orbitFloorCounts.size===0&&els.orbitCards.hidden&&els.orbitUnknown.hidden,'Explicit empty snapshot clears all indicators consistently');
  m.liveEnabled=false;deliver(valid);
  assert(m.liveCounts.size===0,'Late payload after LIVE off cannot repopulate map');

  // A location shortcut is independent of LIVE subscription and uses the exact ID.
  const focusMessages=[],navigation=[],alerts=[];
  const focusParent={postMessage:p=>focusMessages.push(p)};
  const mapFrame={contentWindow:focusParent};
  const link={allListings:[{id:'raw-id',zone:2,block:69,floor:3,priceText:'۹ صافی',area:90},{id:'missing',zone:2},{id:'special',zone:'ghadir',block:1}],
    userTab:'saved',atlasListingTarget:null,atlasFocusSequence:0,atlasLiveRequested:false,atlasLiveSignature:null,
    priceShown:l=>l.priceText||'',esc:x=>String(x),alert:x=>alerts.push(x),closeDetail:()=>navigation.push('close'),
    setUserTab:tab=>{link.userTab=tab;navigation.push(tab);},document:{body:{classList:{remove(){}}}}};
  vm.createContext(link);
  vm.runInContext(['listingMapTarget','listingMapPinHtml','openListingMap','sendListingMapFocus','handleListingMapResult','closeListingMap'].map(grab).join('\n'),link);
  assert(link.listingMapPinHtml(link.allListings[0]).includes('event.stopPropagation();openListingMap(this.dataset.mapListing)')&&grab('listingCardHtml').includes('listingMapPinHtml(l)'),'All property cards use the small direct pin without opening the whole card');
  link.openListingMap('missing');link.openListingMap('special');
  assert(alerts.length===2&&link.userTab==='saved','Unknown blocks and unsupported projects do not open guessed locations');
  link.openListingMap('raw-id');
  assert(link.userTab==='map'&&link.atlasListingTarget.returnTab==='saved'&&link.atlasListingTarget.pending,'Listing shortcut enters internal map and remembers origin');
  link.sendListingMapFocus(mapFrame);link.sendListingMapFocus(mapFrame);
  assert(focusMessages.length===2&&focusMessages[0].row.block==='2B69'&&focusMessages[0].row.id==='raw-id'&&focusMessages[0].row.price==='۹ صافی'&&focusMessages[0].row.floor===3,'Cold/warm iframe handshake carries exact ID, zone, block, floor and original price');
  assert(link.listingMapTarget({id:'ground',zone:1,block:1,floor:0}).floor===0&&link.listingMapTarget({id:'unknown',zone:1,block:1}).floor===null,'Ground floor and unknown remain distinct');
  const replies=[],focusChoices=[];
  Object.assign(m,{parent:{postMessage:p=>replies.push(p)},byId:new Map([['2B69',{id:'2B69'}]]),
    flightGeneration:0,flightBusy:true,returnCamera:{scale:5},lastListingFocusRequest:null,listingFocusRow:null,
    orbit:{hidden:true,classList:{remove(){}}},choose:(b,focus)=>{focusChoices.push([b.id,focus]);m.selected=b.id;m.listingFocusRow=null;},
    releaseOrbitRender(){},resumeAtlasAfterOrbit(){}});
  els.orbitOpen=makeEl();
  vm.runInContext(take('receiveListingFocus'),m);
  const event={source:m.parent,data:focusMessages[0]};
  m.receiveListingFocus({...event,source:{}});
  assert(focusChoices.length===0,'Foreign messages cannot change map focus');
  m.receiveListingFocus(event);m.receiveListingFocus(event);
  assert(focusChoices.length===1&&focusChoices[0][0]==='2B69'&&focusChoices[0][1]===true&&replies.every(r=>r.ok),'Map centers the exact building and repeated handshake does not move camera again');
  assert(els.atlasCards.children.length===1&&els.atlasCards.children[0].children[0].textContent==='۹ صافی'&&m.liveCounts.size===0,'Focused ad visible with LIVE disabled and without inflating counts');
  els.atlasCards.children[0].children.at(-1).onclick();
  assert(replies.at(-1).id==='raw-id','Focused card opens original exact listing ID');
  m.orbit.hidden=false;m.orbitSelectLiveFloor(3);
  assert(els.orbitCards.children.length===1&&m.orbitFloorCounts.size===0,'Known floor can show focused ad without inventing LIVE counts');
  m.receiveListingFocus({source:m.parent,data:{...event.data,request:99,row:{...event.data.row,block:'2B999'}}});
  assert(replies.at(-1).ok===false&&focusChoices.length===1,'Unmapped block never selects a substitute building');
  link.handleListingMapResult({request:999,ok:false});
  assert(link.userTab==='map','Stale result cannot close current map');
  link.handleListingMapResult({request:focusMessages[0].request,ok:true});link.sendListingMapFocus(mapFrame);
  assert(!link.atlasListingTarget.pending&&focusMessages.length===2,'Acknowledged focus is not re-sent on routine renders');
  link.closeListingMap();
  assert(link.userTab==='saved'&&link.atlasListingTarget===null,'Map close returns to original listing tab');
  m.listingFocusRow=null;

  // ORBIT performance: pause the covered map, coalesce paints and release transient buffers.
  const scheduled=new Map();let seq=0,atlasPaints=0,towerPaints=0;
  const perf={frame:0,oframe:0,atlasRenderPaused:false,orbit:{hidden:false},
    requestAnimationFrame:cb=>{scheduled.set(++seq,cb);return seq;},
    cancelAnimationFrame:id=>scheduled.delete(id),
    renderCanvas:()=>atlasPaints++,paintOrbit:()=>towerPaints++,
    moved:false,op:new Map(),faces:[{}],outline:[{}],orbitLiveBadges:[{}],
    origin:[10,20],oc:{width:720,height:1280}};
  const tick=()=>{const list=[...scheduled.values()];scheduled.clear();list.forEach(cb=>cb());};
  vm.createContext(perf);
  vm.runInContext(['apply','pauseAtlasForOrbit','resumeAtlasAfterOrbit','orbitDraw','orbitFullDetail','orbitEndPointer','releaseOrbitRender'].map(take).join('\n'),perf);
  perf.apply();perf.pauseAtlasForOrbit();perf.apply();tick();
  assert(atlasPaints===0&&perf.frame===0,'Covered ATLAS cancels pending frame and ignores further redraw requests');
  perf.resumeAtlasAfterOrbit();perf.apply();tick();
  assert(atlasPaints===1,'Returning to ATLAS paints the latest state exactly once');
  perf.orbitDraw();perf.orbitDraw();tick();
  assert(towerPaints===1,'ORBIT coalesces repeated draw requests');
  perf.op.set(1,[]);perf.op.set(2,[]);perf.moved=true;
  assert(!perf.orbitFullDetail(),'Active rotation or pinch skips only decorative detail');
  perf.orbitEndPointer(1);
  assert(!perf.orbitFullDetail()&&scheduled.size===0,'Remaining pointer keeps gesture mode active');
  perf.orbitEndPointer(2);perf.orbitEndPointer(2);
  assert(perf.orbitFullDetail()&&scheduled.size===1,'Last pointer release or cancellation restores full quality once');
  tick();
  perf.orbitDraw();perf.orbit.hidden=true;perf.releaseOrbitRender();tick();
  assert(perf.oc.width===1&&perf.oc.height===1&&perf.faces.length===0&&perf.outline.length===0&&perf.orbitLiveBadges.length===0&&scheduled.size===0&&towerPaints===2,'Closing ORBIT cancels pending draw and releases canvas and transient geometry');
  perf.orbitDraw();tick();
  assert(towerPaints===2,'Hidden tower does not repaint');


}
// LIVE bridge: batch bursts, suppress identical payloads, and stop while off.
{
  const frames=[],sent=[];
  const frame={contentWindow:{postMessage:payload=>sent.push(payload)}};
  const b={atlasLiveRequested:true,atlasLivePending:false,atlasLiveSignature:null,
    atlasOnline:true,atlasSourceState:{own:'pending',operator:'pending',bale:'pending'},atlasBaleConfirmedAt:0,Date:{now:()=>600000},

    requestAnimationFrame:cb=>frames.push(cb),
    document:{getElementById:()=>frame,body:{classList:{contains:()=>true}}},
    rows:[{id:'one',zone:1,block:2,floor:0,price:5000,area:90}],
    priceShown:()=>'', getListingView:()=>({grouped:b.rows})};
  vm.createContext(b);
  vm.runInContext(['sendAtlasLiveCounts','flushAtlasLiveCounts','snapshotLiveState','getAtlasLiveStatus','markAtlasSource','setAtlasOnline'].map(grab).join('\n'),b);
  b.sendAtlasLiveCounts();b.sendAtlasLiveCounts();b.sendAtlasLiveCounts();
  assert(frames.length===1&&sent.length===0,'LIVE bridge coalesces burst into one frame');
  frames.shift()();
  assert(sent.length===1&&sent[0].rows[0].floor===0&&sent[0].counts[0][1]===1,'Latest grouped data sent with correct count');
  b.sendAtlasLiveCounts();frames.shift()();
  assert(sent.length===1,'Identical payload is not reposted');
  b.rows=[];b.sendAtlasLiveCounts();frames.shift()();
  assert(sent.length===2&&sent[1].counts.length===0&&sent[1].rows.length===0,'Deleting final listing sends empty snapshot');
  b.sendAtlasLiveCounts();b.atlasLiveRequested=false;frames.shift()();
  assert(sent.length===2,'Pending update is dropped when LIVE is stopped');
  b.atlasLiveRequested=true;b.sendAtlasLiveCounts(true);frames.shift()();
  assert(sent.length===3,'Explicit request forces initial snapshot after re-opening');
  assert(b.getAtlasLiveStatus()==='checking','Initial connection is not treated as fresh');
  assert(b.snapshotLiveState({metadata:{fromCache:false,hasPendingWrites:false}})==='server'&&b.snapshotLiveState({metadata:{fromCache:true}})==='cache'&&b.snapshotLiveState({metadata:{fromCache:false,hasPendingWrites:true}})==='cache'&&b.snapshotLiveState({})==='cache','Only confirmed server metadata counts as received');
  b.rows=[{id:'cached',zone:1,block:2,floor:0}];b.markAtlasSource('own','server');b.markAtlasSource('operator','server');b.markAtlasSource('bale','server');frames.shift()();
  assert(sent.at(-1).status==='received'&&sent.at(-1).rows.length===1,'All three sources must respond before reporting received');
  b.setAtlasOnline(false);frames.shift()();
  assert(sent.at(-1).status==='offline'&&sent.at(-1).rows[0].id==='cached','Offline warning keeps the last listings visible');
  b.markAtlasSource('own','server');frames.shift()();
  assert(sent.at(-1).status==='offline','Late callbacks cannot claim a live connection offline');
  b.setAtlasOnline(true);frames.shift()();
  assert(sent.at(-1).status!=='received','Browser reconnect alone cannot certify freshness');
  b.markAtlasSource('own','server');b.markAtlasSource('operator','server');b.markAtlasSource('bale','server');frames.shift()();
  assert(sent.at(-1).status==='received','Source confirmations restore received state');
  assert(b.getAtlasLiveStatus(780001)==='unconfirmed','Old Bale response expires even if browser stays online');
  b.markAtlasSource('operator','error');frames.shift()();
  assert(sent.at(-1).status==='unconfirmed'&&sent.at(-1).rows.length===1,'Source error marks cached data without deleting it');

}
// LIVE V2.6: manual listener recovery is bounded and retains loaded listings.
{
  let now=600000,opened=0,closed=0,merges=0;
  const callbacks=[],states=[],headers=[];
  const collection={orderBy:()=>collection,onSnapshot:(next,error,options)=>{
    opened++;callbacks.push({next,error,options});
    return ()=>{closed++;};
  }};
  const c={db:{collection:()=>collection},atlasOnline:true,ownListener:null,
    ownRetryAt:0,ownRetryDelay:60000,ownListings:[],savedIdsLoaded:false,
    Date:{now:()=>now},console:{warn(){}},
    markAtlasSource:(source,state)=>states.push([source,state]),
    setHeaderConnection:state=>headers.push(state),mergeListingSources:()=>merges++};
  vm.createContext(c);
  vm.runInContext(['listingRetryWait','snapshotLiveState','fetchOwnListings'].map(grab).join('\n'),c);
  const snapshot=(ids,fromCache=false,changes=true)=>({metadata:{fromCache,hasPendingWrites:false},
    docs:ids.map(id=>({id,data:()=>({price:5000})})),docChanges:()=>changes?[{}]:[]});
  c.fetchOwnListings();c.fetchOwnListings();
  assert(opened===1&&callbacks[0].options.includeMetadataChanges,'Only one active listener; receives server/cache metadata');
  callbacks[0].next(snapshot(['a']));
  assert(c.ownListings[0].id==='a'&&merges===1,'Confirmed listing delivered');
  callbacks[0].error({code:'unavailable'});
  assert(closed===1&&c.ownListener===null&&c.ownListings[0].id==='a'&&c.ownRetryAt===now+60000,'Terminal transient error preserves data and schedules bounded recovery');
  c.fetchOwnListings();assert(opened===1,'Retry blocked during cooldown');
  now+=60000;c.atlasOnline=false;c.fetchOwnListings();
  assert(opened===1,'Offline state prevents new subscription');
  c.atlasOnline=true;c.fetchOwnListings();c.fetchOwnListings();
  assert(opened===2,'Reconnect after cooldown opens only one subscription');
  callbacks[0].next(snapshot(['obsolete']));callbacks[0].error({code:'unavailable'});
  assert(c.ownListings[0].id==='a'&&closed===1,'Obsolete callbacks cannot overwrite current data or close the new listener');
  callbacks[1].next(snapshot([],true,false));
  assert(c.ownListings[0].id==='a'&&c.ownRetryDelay===120000,'Empty unconfirmed cache preserves data and does not reset backoff');
  callbacks[1].next(snapshot([],false,false));
  assert(c.ownListings.length===0&&c.ownRetryDelay===60000&&c.ownRetryAt===0,'Confirmed empty server response clears data and resets backoff');
  callbacks[1].error({code:'resource-exhausted'});
  assert(c.ownRetryAt===now+900000,'Quota failures wait at least 15 minutes');
  assert(c.listingRetryWait({code:'permission-denied'},60000)===900000&&c.listingRetryWait({code:'firestore/unauthenticated'},60000)===900000&&c.listingRetryWait({code:'unavailable'},1800000)===900000,'Permission/auth and excessive retries are rate-limited');
  now+=900000;
  for(let i=0;i<100;i++){
    c.fetchOwnListings();c.fetchOwnListings();
    callbacks.at(-1).next(snapshot(['current']));
    callbacks.at(-1).error({code:'unavailable'});
    now+=60000;
  }
  assert(opened===102&&closed===102&&c.ownListener===null&&c.ownListings[0].id==='current','100 simulated reconnect cycles leave no orphan manual subscriptions and preserve last data');
}
// Legacy Bale correction affects all views before grouping/statistics, but never Firestore.
{
  const bad={id:'bale_example',source:'bale',zone:2,block:69,floor:3,price:912,priceText:'0912',phone:null,
    priceDrop:{from:9700,to:912},raw:'فاز 11 زون 2 بلوک 69\nطبقه 3 جنوب غربی\n۹ صافی\n0912 345 67 89'};
  const fixed=ctx.repairLegacyBaleContactPrice(bad);
  assert(fixed.id===bad.id&&fixed.raw===bad.raw&&fixed.price===9000&&fixed.priceText==='۹ صافی'&&fixed.phone==='09123456789'&&!fixed.priceDrop,'Historical safi/phone correction keeps ID and original text and drops false discount');
  assert(bad.price===912&&bad.phone===null,'Historical source object is not mutated');
  const commercial=ctx.repairLegacyBaleContactPrice({...bad,raw:'زون 4 جنوبی\nهمکف\n28 متر\nمتری 850\n0912 01234 56'});
  assert(commercial.phone==='09120123456'&&commercial.price===null&&commercial.priceText==='متری 850','Historical commercial price remains unknown instead of guessing total');
  const valid={...bad,price:9700,priceText:'9/700'};
  assert(ctx.repairLegacyBaleContactPrice(valid)===valid,'Valid existing price not overwritten');
  const ambiguous={...bad,raw:bad.raw+'\n0935 222 33 44'};
  assert(ctx.repairLegacyBaleContactPrice(ambiguous)===ambiguous,'Multiple contact numbers not assigned by guess');
  const record=ctx.mapBaleDoc({name:'x/bad',fields:{zone:{integerValue:'2'},block:{integerValue:'69'},price:{integerValue:'912'},priceText:{stringValue:'0912'},raw:{stringValue:bad.raw}}});
  assert(record.price===9000&&record.phone==='09123456789','Actual Bale document mapper corrects historical price/phone before grouping');
}
// UI must use the original written quote, never format its calculation value.
{
  const c={};vm.createContext(c);vm.runInContext(grab('priceShown'),c);
  assert(c.priceShown({price:9000,priceText:'۹ صافی'})==='۹ صافی','Display exact safi quote');
  assert(c.priceShown({price:null,priceText:'متری ۸۵۰'})==='متری ۸۵۰','Display per-meter quote without a total');
  assert(c.priceShown({price:9000})==='','No invented display amount when source text is missing');
  assert(grab('flushAtlasLiveCounts').includes("price:String(priceShown(l)||'')")&&html.includes('قیمت: ${esc(price)}'),'Map and detail use price label instead of numeric conversion');
}
// Saved listing flow: actual save state, cloud reconciliation, hearts and saved panel.
async function testSavedFlow(){
  const local=new Map(),callbacks=[],writes=[],remote={listingIds:new Set(['existing']),buyerIds:new Set(['buyer-old'])};
  const storage={getItem:k=>local.get(k)||null,setItem:(k,v)=>local.set(k,v)};
  const node=(dataset={},detail=false)=>({
    dataset,hidden:false,textContent:'',innerHTML:'',attrs:{},classes:new Set(detail?['detail-save-btn']:[]),
    hasAttribute(k){return k==='data-save-buyer'&&this.dataset.saveBuyer!==undefined;},
    classList:null,setAttribute(k,v){this.attrs[k]=String(v);}
  });
  const button=node({saveListing:'123'}),detail=node({saveListing:'123'},true),buyer=node({saveBuyer:'buyer-new'});
  for(const n of [button,detail,buyer])n.classList={toggle:(k,on)=>on?n.classes.add(k):n.classes.delete(k),contains:k=>n.classes.has(k)};
  const elements={statSaved:node(),savedSyncStatus:node(),savedList:node()};
  let cleanup=0,now=1000000,failWrites=false;
  const snapshot=(fromCache=false,hasPendingWrites=false)=>({exists:true,metadata:{fromCache,hasPendingWrites},data:()=>({listingIds:[...remote.listingIds],buyerIds:[...remote.buyerIds]})});
  const db={doc:path=>({
    onSnapshot:(next,error,opts)=>{const entry={path,next,error,opts,closed:false};callbacks.push(entry);return ()=>{entry.closed=true;};},
    changeSaved:(field,id,add)=>new Promise((resolve,reject)=>writes.push({path,field,id,add,resolve,reject}))
  })};
  const c={localStorage:storage,db,userId:'user-a',savedSync:null,unsubSaved:null,savedIdsLoaded:false,
    savedListingIds:new Set(),savedBuyerIds:new Set(),atlasOnline:true,Date:{now:()=>now},userTab:'explore',
    allListings:[{id:123},{id:'existing'},{id:'other'}],allBuyers:[{id:'buyer-old'},{id:'buyer-new'}],savedVisibleCount:30,SAVED_PAGE_SIZE:30,
    document:{querySelectorAll:()=>[button,detail,buyer],getElementById:id=>elements[id]},
    listingCardHtml:l=>'[listing:'+l.id+']',buyerCardHtml:b=>'[buyer:'+b.id+']',runAutoCleanup:()=>cleanup++};
  vm.createContext(c);
  const names=['savedCacheKey','loadSavedCache','writeSavedCache','applySavedOperations','publishSavedState','attachSavedListener','ensureSavedListener','refreshSavedUI','toggleSavedItem','toggleSaveListing','toggleSaveBuyer','renderSaved','listingRetryWait','savedHeartSvg'];
  vm.runInContext(names.map(grab).join('\n')+'\nasync '+grab('flushSaved'),c);
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  const ack=async()=>{
    const w=writes.shift();if(!w)throw Error('Missing pending cloud write');
    if(w.add)remote[w.field].add(w.id);else remote[w.field].delete(w.id);
    // SDK listener can report its confirmed snapshot before the promise resolves.
    callbacks.at(-1).next(snapshot());
    w.resolve();await settle();
  };
  c.attachSavedListener();
  assert(callbacks.length===1&&callbacks[0].opts.includeMetadataChanges,'Saved listener observes confirmed snapshots');
  callbacks[0].next(snapshot());
  assert(c.savedListingIds.has('existing')&&c.savedBuyerIds.has('buyer-old')&&c.savedIdsLoaded,'Cloud listing and buyer IDs loaded before cleanup');
  c.toggleSaveListing(123);
  assert(button.classes.has('saved')&&button.attrs['aria-pressed']==='true'&&detail.textContent==='ذخیره شد'&&c.savedListingIds.has('123'),'Tap immediately fills heart and updates detail across numeric/string IDs');
  c.userTab='saved';c.renderSaved();
  assert(elements.savedList.innerHTML.includes('[listing:123]'),'Saved listing is actually present in saved panel');
  callbacks[0].next(snapshot(true));
  callbacks[0].next(snapshot());
  assert(c.savedListingIds.has('123')&&!c.savedIdsLoaded,'Cache and older server snapshots cannot undo pending tap');
  assert(writes.length===1&&writes[0].field==='listingIds'&&writes[0].id==='123'&&writes[0].add,'Only the tapped ID is written atomically');
  await ack();
  assert(c.savedIdsLoaded&&c.savedListingIds.has('existing')&&c.savedBuyerIds.has('buyer-old'),'Successful write preserves unrelated cloud saves');
  c.toggleSaveListing(123);c.toggleSaveListing(123);
  assert(button.classes.has('saved')&&writes.length===1&&!writes[0].add,'Rapid taps are immediate and serialize cloud writes');
  await ack();assert(writes.length===1&&writes[0].add&&c.savedListingIds.has('123'),'Earlier write cannot override newer tap');
  await ack();
  c.toggleSaveListing('123');
  assert(!button.classes.has('saved')&&button.attrs['aria-pressed']==='false'&&!elements.savedList.innerHTML.includes('[listing:123]'),'Unsave clears heart and removes card immediately');
  await ack();
  c.atlasOnline=false;c.toggleSaveListing('123');
  assert(c.savedListingIds.has('123')&&writes.length===0&&!elements.savedSyncStatus.hidden,'Offline save remains local without sending writes');
  c.attachSavedListener();
  assert(c.savedListingIds.has('123')&&c.savedSync.pending.size===1&&callbacks.length===1,'Reload while offline restores cached save and pending operation');
  c.atlasOnline=true;c.ensureSavedListener();c.flushSaved();
  assert(callbacks.length===2&&writes.length===1,'Reconnect starts one listener and pending write');
  writes.shift().reject({code:'permission-denied'});await settle();
  assert(c.savedListingIds.has('123')&&c.savedSync.pending.size===1&&c.savedSync.failed&&!c.savedIdsLoaded,'Failed write keeps local heart and blocks destructive cleanup');
  c.flushSaved();assert(writes.length===0,'Failed write respects retry cooldown');
  now+=900000;c.flushSaved();await ack();
  assert(c.savedListingIds.has('123')&&c.savedSync.pending.size===0,'Later successful retry clears pending operation');
  const previous=callbacks.at(-1);
  c.userId='user-b';c.attachSavedListener();
  assert(!c.savedListingIds.has('123')&&previous.closed,'Switching accounts isolates local saved IDs');
  previous.next(snapshot());
  assert(!c.savedListingIds.has('123'),'Previous account callback cannot modify new account');
  c.userId='user-a';c.attachSavedListener();
  assert(c.savedListingIds.has('123'),'Returning to same account restores its cached selection');
  assert(c.savedHeartSvg().includes('<svg')&&html.includes('data-save-listing=')&&html.includes('fill:currentColor')&&html.includes('selectNavTab(\'saved\')'),'SVG hearts have a red filled state and existing saved tile opens the saved panel');
}
testSavedFlow().then(()=>{
  console.log(failures ? '\n'+failures+' خطا از '+n : 'همه‌ی '+n+' بررسیِ منطقِ وب درسته ✅');
  process.exit(failures ? 1 : 0);
}).catch(error=>{console.error(error);process.exit(1);});
