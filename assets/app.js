(() => {
'use strict';
const D = window.SNAPT, $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const TRUST = {o: '官方名稱', r: '零售商名稱', c: '收藏圈名稱', s: '賣家宣稱，未核實', i: '只見索引摘要', q: '推測，待確認', u: '名稱待查'};
const MOTIF = {leaf: '樹葉和花草', animal: '動物', land: '山水風景', weave: '織紋和圖騰', check: '格子和條紋', blur: '迷彩和暈染'};
const EN = {leaf: 'leaf leaves flower floral 葉子 花', animal: 'animal bird fish 鳥 魚', land: 'mountain landscape water 山 水', weave: 'geometric tribal aztec 幾何', check: 'stripe plaid check 條紋 格紋', blur: 'camo tie dye 迷彩 暈染'};
const ERA = [['90', '2011 年以前', 0, 2011], ['12', '2012–2015', 2012, 2015], ['16', '2016–2019', 2016, 2019], ['20', '2020 年以後', 2020, 9998], ['?', '年份待查', 0, 0]];
const OLD = {plaid: 'snowbeam', unknown: 'valley', more: 'records'}; // 舊版連結
const by = new Map(D.prints.map(p => [p.id, p]));
const tag = k => `<b class="tag ${k}">${TRUST[k]}</b>`;
const GONE = /^https:\/\/wornwear\.patagonia\.com\//; // 舊商品網址全部轉到 Worn Wear 首頁
const links = a => a.map(([t, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}<span class="vh">（開新分頁）</span></a>${GONE.test(u) ? '<span class="gone">（舊頁，現在轉到首頁）</span>' : ''}`);
const sub = p => [p.zh, p.years].filter(Boolean).join('，');
const alt = (p, f) => `${p.name}，${f.color}。${f.note}`;

/* ---------- 年份 ---------- */
function yearsOf(s) {
  const out = new Set();
  for (const m of s.matchAll(/((?:19|20)\d\d)(?:\s*[秋春])?\s*[–-]\s*((?:19|20)\d\d)/g)) for (let y = +m[1]; y <= +m[2]; y++) out.add(y);
  for (const m of s.matchAll(/(?:19|20)\d\d/g)) out.add(+m[0]);
  return [...out].sort((a, b) => a - b);
}
/* ---------- 搜尋 ---------- */
const norm = s => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’`´.]/g, '');
const squash = s => norm(s).replace(/[\s\-_/:,，、。（）()]+/g, '');
function index(x) {
  x.ys = yearsOf(x.years ?? x.desc);
  x.unk = !x.ys.length || /年份待查/.test(x.years ?? '');
  const shots = (x.photos || []).map(f => f.color + ' ' + f.note).join(' ');
  x.f = [
    ['name', '', [x.name]], ['zh', '', [x.zh || '']], ['alias', '別名', x.aliases || []],
    ['color', '配色', [...new Set((x.photos || []).map(f => f.color))].concat(x.colors ? x.colors.split('、') : [], (x.more || []).map(m => m[0]))],
    ['text', '說明', [x.desc, x.note, x.claim || '', x.years || '', x.line || '', x.added ? '新增 ' + x.added : '', shots, TRUST[x.trust], ...x.motifs.map(m => MOTIF[m] + ' ' + EN[m])]]
  ].map(([k, l, v]) => ({k, l, v, n: v.map(norm), s: v.map(squash)}));
  x.words = [x.name, ...(x.aliases || [])].flatMap(s => norm(s).split(/[^a-z0-9]+/)).filter(w => w.length > 3);
}
D.prints.forEach(index); D.records.forEach(index);
function near(a, b) { // 差一個字以內
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  const A = a.slice(i), B = b.slice(i);
  return A.slice(1) === B.slice(1) || A === B.slice(1) || A.slice(1) === B || (A[0] === B[1] && A[1] === B[0] && A.slice(2) === B.slice(2));
}
const FIELD = {name: 100, zh: 70, alias: 60, color: 30, text: 10};
function score(x, q) {
  const full = squash(q); if (!full) return {s: 1};
  const one = (t, loose) => {
    let m;
    if ((m = t.match(/^((?:19|20)\d\d)年?$/))) return x.ys.includes(+m[1]) ? {s: 40} : x.claim?.includes(m[1]) ? {s: 5} : null;
    if ((m = t.match(/^((?:19|20)?\d0)(?:年代|s)$/))) { const d = +(m[1].length === 2 ? (m[1] > 50 ? '19' : '20') + m[1] : m[1]); return x.ys.some(y => y >= d && y < d + 10) ? {s: 40} : null; }
    if ((m = t.match(/^(fa|f|sp|s)(\d\d)$/))) { const y = (m[2] > 50 ? 1900 : 2000) + +m[2]; const h = m[1][0] === 'f' ? '秋' : '春'; return x.ys.includes(y) && (x.years ?? x.desc).includes(h) ? {s: 40} : x.claim?.includes(y + ' ' + h) ? {s: 5} : null; }
    let best = null;
    for (const f of x.f) f.s.forEach((v, i) => {
      if (!v || !v.includes(t)) return;
      const s = FIELD[f.k] + (v === t ? 30 : v.startsWith(t) ? 20 : f.n[i].split(/[^\p{L}\p{N}]+/u).some(w => w.startsWith(t)) ? 10 : 0);
      if (!best || s > best.s) best = {s, why: f.l && f.k !== 'text' ? `${f.l}：${f.v[i]}` : ''};
    });
    if (!best && loose && /^[a-z]{5,}$/.test(t)) { const w = x.words.find(w => near(w, t)); if (w) best = {s: 5, why: '拼字相近'}; }
    return best;
  };
  const whole = one(full, score.loose); if (whole) return {s: whole.s + 50, why: whole.why};
  let s = 0, why = '';
  for (const t of q.trim().split(/[\s,，、]+/).map(squash).filter(Boolean)) { const r = one(t, score.loose); if (!r) return null; s += r.s; why ||= r.why; }
  return {s, why};
}

/* ---------- 狀態 ---------- */
const S = {q: '', era: '', motif: '', trust: '', cut: '', sort: ''};
const KEYS = Object.keys(S);
const inEra = (x, e) => { if (!e) return true; const r = ERA.find(v => v[0] === e); return e === '?' ? x.unk : x.ys.some(y => y >= r[2] && y <= r[3]); };
const pass = (x, skip) => (skip === 'era' || inEra(x, S.era)) && (skip === 'motif' || !S.motif || x.motifs.includes(S.motif)) && (skip === 'trust' || !S.trust || x.trust === S.trust) && (skip === 'cut' || !S.cut || x.women);
let shown = [], cmp = [];

function find(list) {
  const run = () => list.map(x => ({x, r: score(x, S.q)})).filter(o => o.r);
  score.loose = false; return run();
}
function search() {
  let a = find(D.prints), b = find(D.records), loose = false;
  if (S.q && !a.length && !b.length) { score.loose = true; const run = l => l.map(x => ({x, r: score(x, S.q)})).filter(o => o.r); a = run(D.prints); b = run(D.records); loose = a.length + b.length > 0; score.loose = false; }
  return {a, b, loose};
}
const card = (p, r, lead, eager) => `<li class="card${lead ? ' lead-card' : ''}"><button type="button" class="open" data-open="${p.id}"><span class="ph"><img ${eager ? '' : 'loading="lazy" '}decoding="async" src="${p.photos[0].img}" width="600" height="600" alt=""></span><h3>${esc(p.name)}</h3><span class="m">${esc(sub(p))}</span>${r?.why ? `<span class="why">${esc(r.why)}</span>` : ''}</button><div class="f">${tag(p.trust)}<span>${p.photos.length} 張照片</span></div>${snap(p)}</li>`;
const snap = (p, txt) => `<button type="button" class="snap${txt ? ' txt' : ''}" data-snap="${p.id}" aria-pressed="${cmp.includes(p.id)}"${txt ? '' : ` aria-label="加入比較：${esc(p.name)}" title="加入比較"`}><i></i>${txt ? '<span>加入比較</span>' : ''}</button>`;

function render() {
  const {a, b, loose} = search(), any = KEYS.some(k => k !== 'sort' && S[k]);
  const hit = a.filter(o => pass(o.x)), rec = b.filter(o => pass(o.x));
  const first = x => x.ys.length ? x.ys[0] : 9999, last = x => x.ys.length ? x.ys.at(-1) : 0;
  if (S.sort === 'old') hit.sort((m, n) => first(m.x) - first(n.x));
  else if (S.sort === 'new') hit.sort((m, n) => last(n.x) - last(m.x));
  else if (S.sort === 'az') hit.sort((m, n) => m.x.name.localeCompare(n.x.name, 'en'));
  else if (S.q) hit.sort((m, n) => n.r.s - m.r.s);
  shown = hit.map(o => o.x.id);
  let h = '';
  if (!hit.length && !rec.length) h = `<div class="none"><h2>沒有符合的花色</h2><p>${S.q ? `「${esc(S.q)}」在名稱、別名、配色和說明裡都找不到。` : '這幾個條件加在一起沒有結果。'}${KEYS.some(k => k !== 'q' && k !== 'sort' && S[k]) ? '可以先拿掉篩選條件，' : ''}試試英文名稱的一部分、年份，或描述圖案的字。</p><ul>${['樹葉', '烏龜', '1995', 'Leaf', '雷鳥'].map(t => `<li><button type="button" class="pill" data-try="${t}">${t}</button></li>`).join('')}</ul></div>`;
  else if (!hit.length) h = `<div class="none"><h2>有照片的花色沒有符合</h2><p>有 ${rec.length} 筆只有名稱的紀錄符合。</p><ul><li><a class="pill" href="#records">看文字紀錄</a></li></ul></div>`;
  else if (!any && !S.sort) { let n = 0; h = [...new Set(D.prints.map(p => p.group))].map(g => { const l = hit.filter(o => o.x.group === g); return `<section class="grp"><h2>${esc(g)}<small>${l.length} 種</small></h2><ul class="grid">${l.map((o, i) => card(o.x, null, i === 0 && l.length > 6, n++ < 6)).join('')}</ul></section>`; }).join(''); }
  else h = `<div class="grp"><h2 class="vh">搜尋結果</h2><ul class="grid">${hit.map((o, i) => card(o.x, o.r, false, i < 6)).join('')}</ul></div>`;
  $('results').innerHTML = h;
  $('count').innerHTML = any ? `<b>${hit.length + rec.length}</b> 筆符合：有照片 ${hit.length} 種，只有名稱 ${rec.length} 種${loose ? '。沒有完全相同的字，這些是拼字相近的結果' : ''}` : `<b>${D.prints.length}</b> 種有照片的花色，另有 ${D.records.length} 種只有名稱`;
  $('reset').hidden = !any;
  const lines = [...new Set(D.records.map(r => r.line))];
  $('rec').innerHTML = rec.length ? lines.map(l => { const v = rec.filter(o => o.x.line === l); return v.length ? `<h3>${esc(l)}</h3><ul class="rec">${v.map(({x}) => `<li><h4>${esc(x.name)}</h4><p>${esc(x.colors)}</p><p>${esc(x.desc)}</p>${x.more ? `<p>其他配色：${links(x.more).join('、')}</p>` : ''}${x.aliases?.length ? `<p>別名：${x.aliases.map(esc).join('、')}</p>` : ''}${x.claim ? `<p class="claim">${esc(x.claim)}</p>` : ''}${x.note ? `<p>${esc(x.note)}</p>` : ''}<p class="f">${tag(x.trust)}${links(x.links).join('、') || '沒有可核對的頁面'}</p>${x.unread ? `<p class="f">未能打開核對：${links(x.unread).join('、')}</p>` : ''}${x.dead ? `<p class="f">已失效，不能用來核對：${links(x.dead).join('、')}</p>` : ''}${x.added ? `<p class="added">${x.added} 新增</p>` : ''}</li>`).join('')}</ul>` : ''; }).join('') : `<p class="lead">目前的條件沒有符合的文字紀錄。全部共 ${D.records.length} 筆，清除條件就會出現。</p>`;
  const on = new Set(shown); document.querySelectorAll('.sw').forEach(e => e.classList.toggle('off', any && !on.has(e.dataset.open)));
  // 每個選項後面的數字，是在其他條件不變時會有幾筆
  const pool = k => [...a, ...b].filter(o => pass(o.x, k)).map(o => o.x);
  const pe = pool('era'); document.querySelectorAll('#eras input').forEach(i => { i.checked = i.value === S.era; i.nextSibling.textContent = i.dataset.l + (i.value ? ` ${pe.filter(x => inEra(x, i.value)).length}` : ''); });
  const fill = (id, map, k, fn) => { const p = pool(k); $(id).innerHTML = `<option value="">全部</option>` + Object.entries(map).map(([v, t]) => { const n = p.filter(x => fn(x, v)).length; return `<option value="${v}"${n || S[k] === v ? '' : ' disabled'}>${t}（${n}）</option>`; }).join(''); $(id).value = S[k]; $(id).classList.toggle('set', !!S[k]); };
  fill('f-motif', MOTIF, 'motif', (x, v) => x.motifs.includes(v)); fill('f-trust', TRUST, 'trust', (x, v) => x.trust === v);
  $('f-cut').value = S.cut; $('f-cut').classList.toggle('set', !!S.cut); $('f-sort').value = S.sort;
  const n = ['era', 'motif', 'trust', 'cut'].filter(k => S[k]).length; $('f-n').textContent = n ? `（${n}）` : '';
  $('q-x').hidden = !S.q; if ($('q').value !== S.q) $('q').value = S.q;
}
function url() { try { const u = new URLSearchParams(); KEYS.forEach(k => S[k] && u.set(k, S[k])); const s = u.toString(); history.replaceState(history.state, '', (s ? '?' + s : location.pathname) + location.hash); } catch {} }
function set(o, scroll) { Object.assign(S, o); render(); url(); if (scroll) { const t = $('bar').offsetTop; if (scrollY > t) scrollTo({top: t}); } }

/* ---------- 布樣牆 ---------- */
const N = 17, R = Math.ceil(D.wall.length / N);
const eraOf = p => !p.ys.length ? '?' : ERA.find(e => p.ys[0] >= e[2] && p.ys[0] <= e[3])[0];
$('wall').innerHTML = ERA.map(([k, l]) => { const v = D.wall.map((id, i) => [by.get(id), i]).filter(([p]) => eraOf(p) === k); return v.length ? `<div class="era"><span class="era-h">${l}<small>${v.length}</small></span><div class="era-g">${v.map(([p, i]) => `<button type="button" class="sw" tabindex="-1" data-open="${p.id}" style="--x:${(i % N) / (N - 1) * 100}%;--y:${Math.floor(i / N) / (R - 1) * 100}%" aria-label="${esc(p.name)}，${esc(p.years)}"></button>`).join('')}</div></div>` : ''; }).join('');
const sws = [...document.querySelectorAll('.sw')]; sws[0].tabIndex = 0;
const read = p => $('wall-read').innerHTML = p ? `<b>${esc(p.name)}</b>${esc(sub(p))}` : '點布樣看詳情。搜尋或篩選時，不符合的布樣會變淡。';
read();
$('wall').addEventListener('pointerover', e => { const b = e.target.closest('.sw'); if (b) read(by.get(b.dataset.open)); });
$('wall').addEventListener('focusin', e => { const b = e.target.closest('.sw'); if (b) { sws.forEach(s => s.tabIndex = -1); b.tabIndex = 0; read(by.get(b.dataset.open)); } });
$('wall').addEventListener('keydown', e => {
  const i = sws.indexOf(document.activeElement); if (i < 0) return;
  const d = {ArrowDown: 1, ArrowUp: -1, ArrowRight: 4, ArrowLeft: -4}[e.key]; let j = d ? i + d : e.key === 'Home' ? 0 : e.key === 'End' ? sws.length - 1 : null;
  if (j === null) return; e.preventDefault(); sws[Math.max(0, Math.min(sws.length - 1, j))].focus();
});

/* ---------- 詳情 ---------- */
let cur = null, from = null;
const list = () => shown.includes(cur) ? shown : D.prints.map(p => p.id);
function detail(id, pic = 0) {
  const p = by.get(id); if (!p) return; cur = id;
  const l = list(), i = l.indexOf(id), f = p.photos[pic];
  $('detail').innerHTML = `<div class="dbar"><p>${i + 1} / ${l.length}</p><button type="button" data-step="-1"${i ? '' : ' disabled'}>上一個</button><button type="button" data-step="1"${i < l.length - 1 ? '' : ' disabled'}>下一個</button><button type="button" data-close>關閉</button></div>
<div class="dbody"><div class="dph"><button type="button" class="dbig" data-zoom="${f.img}" aria-label="放大這張照片"><img id="d-img" src="${f.img}" width="800" height="800" alt="${esc(alt(p, f))}"></button>
<ul class="thumbs">${p.photos.map((v, n) => `<li><button type="button" data-pic="${n}" aria-pressed="${n === pic}"><img loading="lazy" src="${v.img}" width="160" height="160" alt=""><b>${esc(v.color)}</b><span>${esc(v.note)}</span></button></li>`).join('')}</ul></div>
<div class="dinfo"><h2 id="d-name" tabindex="-1">${esc(p.name)}</h2>${p.zh ? `<p class="zh">${esc(p.zh)}</p>` : ''}<p class="yr">${esc(p.years)}</p><p class="ds">${esc(p.desc)}</p>
<div class="dact">${snap(p, 1)}<button type="button" data-copy="${p.id}">複製連結</button></div>
<dl class="dl"><div><dt>名稱來源</dt><dd>${tag(p.trust)}${p.note ? `<p>${esc(p.note)}</p>` : ''}${p.links.length ? `<div class="links">${links(p.links).join('')}</div>` : ''}</dd></div>
${p.aliases.length ? `<div><dt>別名和色碼</dt><dd>${p.aliases.map(esc).join('、')}</dd></div>` : ''}
${p.more ? `<div><dt>其他配色</dt><dd><p>圖鑑沒有照片。標「舊頁」的只見搜尋引擎收錄的摘要，待核實。</p><div class="links">${links(p.more).join('')}</div></dd></div>` : ''}
<div><dt>圖案</dt><dd>${p.motifs.map(m => MOTIF[m]).join('、')}</dd></div><div><dt>分類</dt><dd>${esc(p.group)}</dd></div>
${p.confuse.length ? `<div><dt>容易混淆</dt><dd><ul class="conf">${p.confuse.map(([o, w]) => `<li>${esc(w)}<br><button type="button" data-pair="${p.id} ${o}">跟 ${esc(by.get(o).name)} 比較</button></li>`).join('')}</ul></dd></div>` : ''}
<div><dt>照片</dt><dd>版權屬於原拍攝者，尚未取得授權。<a href="#credits" data-leave>看照片出處</a></dd></div></dl></div></div>`;
}
function open(id, push = true) {
  if (!by.has(id)) return; const d = $('detail'), was = d.open; if (!was) from = document.activeElement;
  detail(id); if (!was) d.showModal(); $('d-name').focus({preventScroll: true}); d.querySelector('.dbody').scrollTop = 0;
  if (push && location.hash !== '#' + id) try { history[was ? 'replaceState' : 'pushState']({d: 1}, '', '#' + id); } catch {}
}
function shut() { if ($('detail').open) $('detail').close(); }
$('detail').addEventListener('close', () => { if (location.hash === '#' + cur) try { history.replaceState(null, '', location.pathname + location.search); } catch {} const b = from?.isConnected ? from : document.querySelector(`.card [data-open="${cur}"]`); b?.focus({preventScroll: true}); });
$('detail').addEventListener('keydown', e => { if (e.target.closest('[data-pic]')) return; if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') step(e.key === 'ArrowLeft' ? -1 : 1); });
const step = n => { const l = list(), id = l[l.indexOf(cur) + n]; if (id) open(id); };

/* ---------- 比較 ---------- */
function snapTo(id) { const on = cmp.includes(id); if (!on && cmp.length > 3) cmp.shift(); cmp = on ? cmp.filter(x => x !== id) : [...cmp, id]; tray(); }
function tray() {
  document.querySelectorAll('[data-snap]').forEach(b => { const on = cmp.includes(b.dataset.snap); b.setAttribute('aria-pressed', on); const t = b.querySelector('span'); if (t) t.textContent = on ? '已加入比較' : '加入比較'; });
  $('tray').hidden = !cmp.length; document.body.classList.toggle('has-tray', !!cmp.length);
  $('tray-l').innerHTML = cmp.map(id => { const p = by.get(id); return `<li><button type="button" data-open="${id}" aria-label="看 ${esc(p.name)}"><img src="${p.photos[0].img}" width="48" height="48" alt=""></button></li>`; }).join('');
  $('tray-go').textContent = cmp.length < 2 ? '再選一種' : `比較 ${cmp.length} 種`; $('tray-go').disabled = cmp.length < 2;
}
function compare() {
  $('compare').innerHTML = `<div class="dbar"><h2 id="cmp-h" tabindex="-1">比較 ${cmp.length} 種花色</h2><button type="button" data-close>關閉</button></div><ul class="cmp" tabindex="0" aria-label="並排比較">${cmp.map(id => { const p = by.get(id), f = p.photos[0]; return `<li data-id="${id}"><button type="button" class="dbig" data-zoom="${f.img}" aria-label="放大 ${esc(p.name)}"><img src="${f.img}" width="500" height="500" alt="${esc(alt(p, f))}"></button><label><span class="vh">${esc(p.name)} 的照片</span><select data-shot>${p.photos.map((v, i) => `<option value="${i}">${esc(v.color)}，${esc(v.note)}</option>`).join('')}</select></label><h3>${esc(p.name)}</h3><p>${esc(sub(p))}</p><p>${tag(p.trust)}</p><p>${esc(p.desc)}</p><p>圖案：${p.motifs.map(m => MOTIF[m]).join('、')}</p><button type="button" class="rm" data-rm="${id}">移出比較</button></li>`; }).join('')}</ul>`;
  if (!$('compare').open) $('compare').showModal(); $('cmp-h').focus();
}

/* ---------- 事件 ---------- */
document.addEventListener('click', e => {
  const t = s => e.target.closest(s); let b;
  if ((b = t('[data-open]'))) open(b.dataset.open);
  else if ((b = t('[data-snap]'))) snapTo(b.dataset.snap);
  else if ((b = t('[data-pic]'))) { const n = +b.dataset.pic, p = by.get(cur), f = p.photos[n], i = $('d-img'); i.src = f.img; i.alt = alt(p, f); i.parentNode.dataset.zoom = f.img; b.closest('ul').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); if (innerWidth <= 720) i.scrollIntoView({block: 'nearest'}); }
  else if ((b = t('[data-zoom]'))) { const z = $('zoom').querySelector('img'); z.src = b.dataset.zoom; z.alt = b.querySelector('img').alt; $('zoom').showModal(); }
  else if ((b = t('[data-step]'))) { const n = +b.dataset.step; step(n); $('detail').querySelector(`[data-step="${n}"]:not(:disabled)`)?.focus(); }
  else if ((b = t('[data-pair]'))) { cmp = b.dataset.pair.split(' '); tray(); compare(); }
  else if ((b = t('[data-rm]'))) { cmp = cmp.filter(x => x !== b.dataset.rm); tray(); cmp.length ? compare() : $('compare').close(); }
  else if ((b = t('[data-copy]'))) { const u = location.href.split('#')[0].split('?')[0] + '#' + b.dataset.copy, done = s => b.textContent = s; (navigator.clipboard?.writeText(u) ?? Promise.reject()).then(() => done('已複製'), () => done('無法複製，請用網址列')); }
  else if ((b = t('[data-try]'))) { set({q: b.dataset.try, era: '', motif: '', trust: '', cut: ''}); $('q').focus({preventScroll: true}); }
  else if (t('[data-leave]')) { e.preventDefault(); shut(); $('credits').scrollIntoView(); }
  else if (t('[data-close]') || e.target.tagName === 'DIALOG') e.target.closest('dialog').close();
});
let tm; $('q').addEventListener('input', e => { clearTimeout(tm); tm = setTimeout(() => set({q: e.target.value.trimStart()}, true), 90); });
$('bar').addEventListener('submit', e => { e.preventDefault(); clearTimeout(tm); set({q: $('q').value.trim()}, true); $('q').blur(); });
$('q-x').onclick = () => { set({q: ''}); $('q').focus(); };
$('reset').onclick = () => { set({q: '', era: '', motif: '', trust: '', cut: ''}); $('results').focus({preventScroll: true}); };
$('eras').innerHTML = [['', '全部年代'], ...ERA].map(e => `<label><input type="radio" name="era" value="${e[0]}" data-l="${e[1]}"><span>${e[1]}</span></label>`).join('');
$('eras').addEventListener('change', e => set({era: e.target.value}, true));
for (const k of ['motif', 'trust', 'cut', 'sort']) $('f-' + k).onchange = e => set({[k]: e.target.value}, true);
const fold = o => { $('filters').classList.toggle('open', o); $('f-toggle').setAttribute('aria-expanded', o); };
$('f-toggle').onclick = () => fold($('f-toggle').getAttribute('aria-expanded') !== 'true');
document.addEventListener('pointerdown', e => { if (!e.target.closest('#bar')) fold(false); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('f-toggle').getAttribute('aria-expanded') === 'true') { fold(false); $('f-toggle').focus(); }
  if (e.key === '/' && !e.target.matches('input,select,textarea') && !document.querySelector('dialog[open]')) { e.preventDefault(); $('q').focus(); }
});
$('tray-go').onclick = compare; $('tray-x').onclick = () => { cmp = []; tray(); };
$('compare').addEventListener('change', e => { const s = e.target.closest('[data-shot]'); if (!s) return; const li = s.closest('li'), p = by.get(li.dataset.id), f = p.photos[+s.value], i = li.querySelector('img'); i.src = f.img; i.alt = alt(p, f); i.parentNode.dataset.zoom = f.img; });

/* ---------- 固定內容 ---------- */
$('cr').innerHTML = D.credits.map(c => `<li>${esc(c[0])}：${links([[c[2], c[1]]])[0]}</li>`).join('');
$('sr').innerHTML = D.sources.map(c => `<li>${esc(c[0])}：${links([[c[2], c[1]]])[0]}</li>`).join('');
const C = D.cleanup, row = (t, k) => `<tr><th scope="row">${t}</th><td>${C.before[k]}</td><td>${C.after[k]}</td></tr>`;
const did = m => `<li><b>${esc(m.from)}</b> 併入 <button type="button" class="go" data-open="${m.to}">${esc(by.get(m.to).name)}</button><p>${esc(m.why)}</p><div class="links">${links(m.links).join('')}</div></li>`;
const P = C.update, fresh = D.records.filter(r => r.added === P.date), up = (t, k) => `<tr><th scope="row">${t}</th><td>${P.before[k]}</td><td>${P.after[k]}</td></tr>`;
$('clean').innerHTML = `<h3>2026 年 12 月 29 日查漏</h3><table class="nums"><thead><tr><th scope="col">條目</th><th scope="col">更新前</th><th scope="col">更新後</th></tr></thead><tbody>${up('有照片', 'photo')}${up('只有名稱', 'record')}${up('合計', 'total')}</tbody></table>
<p class="lead">新增 ${fresh.length} 種只有名稱的花色，另外替舊花色補上 ${P.colorways} 個配色，配色不算新花色。照片沒有公開使用權，所以都只放文字和連結。這 ${fresh.length} 種都沒有核實過的年季，年份篩選一律歸在「年份待查」。</p><p class="lead">名稱來源：${['o', 'r', 's', 'i'].map(k => `${TRUST[k]} ${fresh.filter(r => r.trust === k).length} 種`).join('、')}。</p>
<div class="cols"><div><h3>新增，已用照片比對過</h3><ul class="cl">${fresh.filter(r => r.seen).map(r => `<li><b>${esc(r.name)}</b><p>${esc(r.note)}</p></li>`).join('')}</ul></div>
<div><h3>新增，還沒看到照片</h3><p>這 ${fresh.filter(r => !r.seen).length} 種只比對了名稱、別名和配色：${fresh.filter(r => !r.seen).map(r => esc(r.name)).join('、')}。</p><h3>查到但沒有加入</h3><ul class="cl">${P.held.map(m => `<li><b>${esc(m.a)}</b><p>${esc(m.why)}</p><div class="links">${links(m.links).join('')}</div></li>`).join('')}</ul></div></div>
<h3>上一次重複整併</h3><table class="nums"><thead><tr><th scope="col">條目</th><th scope="col">整併前</th><th scope="col">整併後</th></tr></thead><tbody>${row('有照片', 'photo')}${row('只有名稱', 'record')}${row('合計', 'total')}</tbody></table>
<div class="cols"><div><h3>確認同款，已合併</h3><ul class="cl">${C.merged.map(did).join('')}</ul><h3>確認正名</h3><ul class="cl">${C.renamed.map(m => did(m).replace(' 併入 ', ' 改用 ')).join('')}</ul></div>
<div><h3>疑似重複，證據不足</h3><ul class="cl">${C.suspects.map(m => `<li><b>${esc(m.a)}</b>${m.b ? ` 和 <b>${esc(m.b)}</b>` : ''}<p>${esc(m.why)}</p></li>`).join('')}</ul></div></div>
<h3>只比對了名稱的紀錄</h3><p class="lead">這 ${C.unseen.length} 種名稱都不重複，但還沒看到照片，不能排除跟某個收藏圈名稱是同一款：${C.unseen.map(esc).join('、')}。</p>`;

/* ---------- 啟動 ---------- */
try { const u = new URLSearchParams(location.search); KEYS.forEach(k => { const v = u.get(k); if (v && (k === 'q' || k === 'sort' || k === 'cut' || (k === 'era' && ERA.some(e => e[0] === v)) || (k === 'motif' && MOTIF[v]) || (k === 'trust' && TRUST[v]))) S[k] = v; }); } catch {}
render();
function hash() { let id = decodeURIComponent(location.hash.slice(1)); id = OLD[id] || id; if (by.has(id)) open(id, false); else { shut(); if (id && location.hash.slice(1) !== id) $(id)?.scrollIntoView(); } }
addEventListener('hashchange', hash); addEventListener('popstate', hash); if (location.hash) hash();
})();
