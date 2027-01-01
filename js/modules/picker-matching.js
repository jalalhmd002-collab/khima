// Recipient lookup only. The registry is never a write target.
window.__tamkeenModules.pickerMatching = function ({ normAr, toEnDigits, isValidNationalID }) {
  const clean = value => toEnDigits(String(value ?? ''))
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').trim();
  const number = value => clean(value).replace(/[\s().+/_-]/g, '');
  const normalize = value => normAr(clean(value).replace(/[\u0610-\u061a\u06d6-\u06ed]/g, '').replace(/ی/g, 'ي'))
    .replace(/[^\p{L}\d]+/gu, ' ').trim();
  const folded = value => value.replace(/(^| )(عبد|ابو|ام|بن|بنت|ال) +/g, '$1$2')
    .split(' ').map(word => word.length > 3 ? word.replace(/^ال/, '') : word).join(' ');
  const skeleton = value => value.replace(/[بتث]/g, 'ب').replace(/[جحخ]/g, 'ح')
    .replace(/ذ/g, 'د').replace(/ز/g, 'ر').replace(/ش/g, 'س').replace(/ض/g, 'ص')
    .replace(/ظ/g, 'ط').replace(/غ/g, 'ع').replace(/ق/g, 'ف');

  function parse(text) {
    const entries = new Map();
    for (const line of clean(text).split(/[\r\n,،;؛]+/)) {
      const raw = line.replace(/^(?:\(?\d{1,4}[.)\-–—]\s+|[-•*▪●–—]+\s*)/, '').trim();
      if (!raw) continue;
      const parts = raw.split(/[\t|]/).map(clean).filter(Boolean);
      const nums = parts.map(number).filter(n => /^\d+$/.test(n));
      let id = nums.find(n => n.length === 9) || nums.sort((a,b) => b.length - a.length)[0] || '';
      let name = parts.find(p => /\p{L}/u.test(p)) || '';
      if (!id && name) {
        const embedded = name.match(/(?<!\d)\d(?:[ -]?\d){7,11}(?!\d)/);
        if (embedded) {
          id = number(embedded[0]);
          name = name.replace(embedded[0], '');
        }
      }
      name = normalize(name.replace(/(?:رقم\s*)?(?:الهوية|الهويه|الهاتف|الجوال|الاسم)\s*[:：]/g, ''));
      const key = id + '|' + name;
      if ((id || name) && !entries.has(key)) entries.set(key, { raw, id, name });
    }
    return [...entries.values()];
  }

  // Optimal string alignment, allowing an adjacent transposition as one edit.
  function similarity(a, b) {
    const size = Math.max(a.length, b.length);
    const limit = Math.floor(size * 0.15);
    if (!a || !b || Math.abs(a.length - b.length) > limit) return 0;
    if (a === b) return 1;
    if (!limit) return 0;
    let prev = Array.from({length:b.length + 1}, (_,i) => i), older;
    for (let i = 1; i <= a.length; i++) {
      const row = [i];
      let min = i;
      for (let j = 1; j <= b.length; j++) {
        row[j] = Math.min(row[j-1]+1, prev[j]+1, prev[j-1]+Number(a[i-1] !== b[j-1]));
        if (i > 1 && j > 1 && a[i-1] === b[j-2] && a[i-2] === b[j-1])
          row[j] = Math.min(row[j], older[j-2]+1);
        min = Math.min(min, row[j]);
      }
      if (min > limit) return 0;
      older = prev;
      prev = row;
    }
    return 1 - prev[b.length] / size;
  }

  function profile(value) {
    const name = normalize(value), soft = folded(name);
    return { name, soft, shape: skeleton(soft), words: soft.split(' ') };
  }

  function ordered(short, long) {
    let i = 0;
    for (const word of long) if (word === short[i]) i++;
    return i === short.length;
  }

  function rank(query, p) {
    let score = 0, reason = '';
    function offer(value, label) {
      if (value > score) { score = value; reason = label; }
    }
    const {id, name, words, soft, shape} = query;
    if (id.length >= 8) {
      offer(similarity(id, p.id), 'تشابه رقم الهوية');
      for (const phone of p.phones) offer(similarity(id, phone), id === phone ? 'تطابق الهاتف' : 'تشابه الهاتف');
    }
    if (name && name === p.name) offer(1, 'تطابق الاسم');
    else if (words.length >= 2 && p.words.length >= 2) {
      if (soft === p.soft) offer(.96, 'اختلاف المسافات أو أل التعريف');
      if (shape === p.shape) offer(.92, 'تشابه الحروف والنقاط');
      if (ordered(words,p.words) || ordered(p.words,words)) offer(.91, 'تطابق جزئي بالترتيب');
      if (words[0] === p.words[0] && words.at(-1) === p.words.at(-1))
        offer(.90, 'تطابق الاسم الأول والأخير');
      else if (skeleton(words[0]) === skeleton(p.words[0]) && skeleton(words.at(-1)) === skeleton(p.words.at(-1)))
        offer(.87, 'تشابه الاسم الأول والأخير');
      if (soft !== p.soft) offer(similarity(soft,p.soft), 'تشابه إملائي');
      if (shape !== p.shape) offer(Math.min(.89, similarity(shape,p.shape)), 'تشابه مع تجاهل النقاط');
    }
    return { person:p.person, score, reason };
  }

  function phones(person) {
    return [person.phone, person.altPhone, person.whatsapp, person.citizenFamily?.altPhone,
      person.citizenFamily?.whatsapp].map(number).filter(Boolean);
  }

  function match(entries, people, limit) {
    const pool = people.map(person => ({
      person, id:person.nationalId, ...profile(person.fullName),
      phones:phones(person)
    }));
    const byId = new Map(pool.map(p => [p.id,p]));
    const byName = new Map(), byPhone = new Map();
    function index(map, key, item) {
      if (!key) return;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(item);
    }
    for (const p of pool) {
      index(byName, p.name, p);
      for (const phone of new Set(p.phones)) index(byPhone, phone, p);
    }
    return entries.map(entry => {
      const id = number(entry.id);
      const query = { ...profile(entry.name), id };
      const hit = byId.get(id);
      if (hit && isValidNationalID(id)) {
        const conflict = query.name && query.soft !== hit.soft;
        return { ...entry, type:conflict ? 'review' : 'exact', matches:[{
          person:hit.person, score:1, reason:conflict ? 'تطابق الهوية مع اختلاف الاسم' : 'تطابق الهوية'
        }] };
      }
      const incomplete = id ? id.length < 9 : query.words.length < 2;
      if (!id && !query.name) return { ...entry, type:'incomplete', matches:[] };
      const candidates = byPhone.get(id) || byName.get(query.name) || pool;
      const matches = candidates.map(p => rank(query,p)).filter(m => m.score >= .85)
        .sort((a,b) => b.score-a.score || a.person.fullName.localeCompare(b.person.fullName,'ar')).slice(0,limit);
      if (id.length === 9) for (const m of matches) m.reason += ' · تحقق من اختلاف الهوية';
      return { ...entry, type:incomplete ? 'incomplete' : matches.length ? 'review' : 'none', matches };
    });
  }

  function search(person, text) {
    const q = normalize(text), digits = number(text);
    return (q && (normalize(person.fullName).includes(q) ||
      normalize(person.region ?? person.citizenFamily?.region ?? '').includes(q) ||
      normalize(person.address ?? '').includes(q))) || (/^\d+$/.test(digits) &&
      [person.nationalId, ...phones(person)].some(v => v.includes(digits)));
  }
  return { parse, match, search };
};
