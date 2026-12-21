'use strict';

const fs = require('fs');
const vm = require('vm');
const canonical = require('./ads-parser');

const html = fs.readFileSync(__dirname + '/index.html', 'utf8');
const start = html.indexOf('function normalizeNumbers(text)');
const end = html.indexOf('function findMatchingBuyers(ad)', start);
if (start < 0 || end < 0) throw new Error('web parser block not found');

const parserCode = html.slice(start, end) + '\nthis.webExtractAds = extractAds;\n';
const ctx = { console, Set, Map, Math, Date, Intl, RegExp, String, Number, Object, Array, JSON };
vm.createContext(ctx);
vm.runInContext(parserCode, ctx);

function shape(ad) {
  return {
    zone: ad.zone,
    block: ad.block == null ? null : ad.block,
    floor: ad.floor == null ? null : ad.floor,
    price: ad.price == null ? null : ad.price,
    priceText: ad.priceText == null ? null : ad.priceText,
    phone: ad.phone == null ? null : ad.phone,
    direction: ad.direction == null ? null : ad.direction,
  };
}

const cases = [
'فاز 11 زون 2 بلوک 69\nطبقه 3 جنوب غربی\n۹ صافی\n0912 345 67 89',
'زون 4 جنوبی\nهمکف\n28 متر\nمتری 850\n0912 01234 56',
'زون 2 ب69 ط3\n9/700 صافی\n۰۹۱۲ ۳۴۵ ۶۷ ۸۹',

`زون 2
بلوک 56
طبقه 2 ش غ
عرصه تسویه
09120000001`,

`🏠 فایل‌های دفتر | فاز ۱۱ پردیس
۲۷ آذر ۱۴۰۵ | مبالغ به میلیون تومان
۱) زون ۳، بلوک ۵۲، طبقه ۱۲، شمال‌شرقی | قیمت مالک: ۱۰٬۳۰۰
۲) زون ۲، بلوک ۲۹، طبقه ۱۰، شمال‌شرقی | قیمت مالک: ۱۱٬۵۰۰
۳) طراوت ۴، زون ۴، بلوک ۱۰۵، طبقه ۹، شمال‌غربی | ۱۲٬۰۰۰
۴) زون ۲، بلوک ۳۶، طبقه ۴، شمال‌شرقی | قیمت مالک: ۷٬۶۰۰
۵) زون ۱، بلوک ۳۵، طبقه ۹، جنوب‌شرقی | استعلام قیمت
۶) توحید، زون ۴، بلوک ۶۳، طبقه ۹، جنوب‌شرقی | قیمت فروش: ۱۳٬۰۰۰
فروش تجاری ۴۴ متر بر خیابان طراوت | استعلام
09120000001`,

`زون 2
بلوک 116
ط 4ج غ
قیمت :10/750ص
زون 5
بلوک 48
ط 9ج ش
قیمت12/100ص
زون 5
بلوک 111
ط 11ش غ
قیمت:11/800ص
زون 2
بلوک 5
ط 8 ش ش
قیمت :12/150ص
زون 2
بلوک 64
ط 8 ش ش
قیمت:11/550ص
خریدارهمیشگی فایل فاز11
خانم نمونه
09120000001
09350000002`,

`خرید داری بجنب
مدارک دستمه
زون ۳ ب۵۲ ط ۱۲ ج غ
تراس زون ۵
9,550ص
زون ۲ ب۶۹ ط ۴ ش ش
عرصه وام تسویه
9,500ص`,

`زون ۲ ب۱۳ ط ۷ ش غ
کلید خام

زون ۲ ب۱۳ ط ۸ ش غ
کلید کارگاهی

هر عدد 10,300`,

`زون ۳ ب۷۱ همکف ش ش
عرصه تسویه
9,0ص
زون ۳ ب۴۱ همکف ش غ
9,200ص
بــــا ـــم
زون ۵ ب۴۹ همکف ج غ
9,700ص`,

`زون 2
بلوک 50
طبقه 3 جنوبی
قیمت 4500
09120000009

نخلستان ۴ فاز۲
زون 1
بلوک 10
قیمت 3000
09120000000`,
];

let failures = 0;
for (let i = 0; i < cases.length; i++) {
  const a = canonical.extractAds(cases[i], { sharedPhone: true }).map(shape);
  const b = ctx.webExtractAds(cases[i], { sharedPhone: true }).map(shape);
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    failures++;
    console.error('PARITY FAIL case', i + 1);
    console.error('canonical=', JSON.stringify(a));
    console.error('web      =', JSON.stringify(b));
  }
}

if (failures) {
  console.error('\n' + failures + ' parser parity failure(s)');
  process.exit(1);
}
console.log('PARDIS canonical/web parser parity OK: ' + cases.length + ' cases');
