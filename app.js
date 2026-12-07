"use strict";

/* =========================================================
   НоутМаркет — вибір ноутбука з каталогу за критеріями
   ========================================================= */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const fmtPrice = (n) => n.toLocaleString("uk-UA").replace(/,/g, " ") + " ₴";
const fmtStorage = (gb) => (gb >= 1024 ? gb / 1024 + " ТБ" : gb + " ГБ");
const fmtNum = (n) => String(n).replace(".", ",");

const PRICE_MIN = Math.floor(Math.min(...LAPTOPS.map((l) => l.price)) / 1000) * 1000;
const PRICE_MAX = Math.ceil(Math.max(...LAPTOPS.map((l) => l.price)) / 1000) * 1000;
const COMPARE_LIMIT = 3;

/* ---------- Опис груп фільтрів ---------- */
// type "set": значення беруться з поля товару (field) або обчислюються функцією bucket()
const FILTER_GROUPS = [
  { key: "purpose", title: "Призначення", type: "set", field: "purpose",
    order: ["office", "gaming", "work", "ultrabook"], label: (v) => PURPOSE_LABELS[v] },
  { key: "ram", title: "Оперативна пам'ять", type: "set", field: "ram", numeric: true, pinned: true,
    label: (v) => v + " ГБ" },
  { key: "brand", title: "Виробник", type: "set", field: "brand" },
  { key: "cpuFamily", title: "Процесор", type: "set", field: "cpuFamily",
    order: ["Intel Core i3", "Intel Core i5", "Intel Core i7", "Intel Core i9", "Intel Core Ultra",
            "AMD Ryzen 5", "AMD Ryzen 7", "AMD Ryzen 9", "Apple M3", "Apple M4"] },
  { key: "ssd", title: "Обсяг SSD", type: "set", field: "ssd", numeric: true, label: fmtStorage },
  { key: "screen", title: "Діагональ екрана", type: "set",
    bucket: (l) => (l.screen < 14.9 ? "s" : l.screen < 16.9 ? "m" : "l"),
    order: ["s", "m", "l"], label: (v) => ({ s: "13–14,5″", m: "15–16,2″", l: "17″ і більше" }[v]) },
  { key: "gpu", title: "Відеокарта", type: "set", field: "gpu",
    order: ["Інтегрована", "RTX 2050", "RTX 3050", "RTX 4050", "RTX 4060", "RTX 4070", "RTX 4090"],
    label: (v) => (v.startsWith("RTX") ? "NVIDIA GeForce " + v : v) },
  { key: "panel", title: "Тип матриці", type: "set", field: "panel", collapsed: true },
  { key: "hz", title: "Частота оновлення", type: "set", collapsed: true,
    bucket: (l) => (l.hz <= 60 ? "60" : l.hz <= 120 ? "120" : "144"),
    order: ["60", "120", "144"], label: (v) => ({ "60": "60 Гц", "120": "90–120 Гц", "144": "144 Гц і вище" }[v]) },
  { key: "weight", title: "Вага", type: "set",
    bucket: (l) => (l.weight < 1.5 ? "light" : l.weight <= 2 ? "mid" : "heavy"),
    order: ["light", "mid", "heavy"], label: (v) => ({ light: "до 1,5 кг", mid: "1,5–2 кг", heavy: "понад 2 кг" }[v]) },
  { key: "battery", title: "Автономність", type: "set", collapsed: true,
    bucket: (l) => (l.battery >= 12 ? "12" : l.battery >= 8 ? "8" : "0"),
    order: ["12", "8", "0"], label: (v) => ({ "12": "12 год і більше", "8": "8–11 год", "0": "до 8 год" }[v]) },
  { key: "os", title: "Операційна система", type: "set", field: "os", collapsed: true },
];

const TOGGLES = [
  { key: "inStock", label: "Тільки в наявності", test: (l) => l.inStock },
  { key: "discount", label: "Зі знижкою", test: (l) => !!l.oldPrice },
  { key: "topRated", label: "Рейтинг 4,7 і вище", test: (l) => l.rating >= 4.7 },
];

const valueOf = (group, item) => String(group.bucket ? group.bucket(item) : item[group.field]);

/* ---------- Стан ---------- */
const state = {
  q: "",
  sort: "popular",
  priceMin: PRICE_MIN,
  priceMax: PRICE_MAX,
  sets: Object.fromEntries(FILTER_GROUPS.map((g) => [g.key, new Set()])),
  toggles: Object.fromEntries(TOGGLES.map((t) => [t.key, false])),
  compare: [],
  cart: 0,
};

/* ---------- Фільтрація ---------- */
function matchesSearch(item, q) {
  if (!q) return true;
  const hay = `${item.brand} ${item.model} ${item.cpu} ${item.gpu} ${item.ram}gb ${PURPOSE_LABELS[item.purpose]}`.toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}

// except — ключ групи, яку не враховуємо (для підрахунку кількостей у фасетах)
function passes(item, s = state, except = null) {
  if (!matchesSearch(item, s.q)) return false;
  if (except !== "price" && (item.price < s.priceMin || item.price > s.priceMax)) return false;
  for (const g of FILTER_GROUPS) {
    if (g.key === except) continue;
    const set = s.sets[g.key];
    if (set.size && !set.has(valueOf(g, item))) return false;
  }
  for (const t of TOGGLES) {
    if (t.key === except) continue;
    if (s.toggles[t.key] && !t.test(item)) return false;
  }
  return true;
}

const SORTS = {
  popular: (a, b) => b.reviews * b.rating - a.reviews * a.rating,
  cheap: (a, b) => a.price - b.price,
  expensive: (a, b) => b.price - a.price,
  rating: (a, b) => b.rating - a.rating || b.reviews - a.reviews,
  new: (a, b) => b.year - a.year || b.id - a.id,
  discount: (a, b) => discountPct(b) - discountPct(a),
};
const discountPct = (l) => (l.oldPrice ? Math.round((1 - l.price / l.oldPrice) * 100) : 0);

function getResults(s = state) {
  return LAPTOPS.filter((l) => passes(l, s)).sort((a, b) => {
    // товари, яких немає в наявності, — в кінці
    if (a.inStock !== b.inStock) return a.inStock ? -1 : 1;
    return SORTS[s.sort](a, b);
  });
}

function groupOptions(group) {
  const values = new Set(LAPTOPS.map((l) => valueOf(group, l)));
  let list = [...values];
  if (group.order) list = group.order.map(String).filter((v) => values.has(v));
  else if (group.numeric) list.sort((a, b) => a - b);
  else list.sort((a, b) => a.localeCompare(b, "uk"));
  return list;
}

function facetCount(groupKey, value) {
  const g = FILTER_GROUPS.find((x) => x.key === groupKey);
  return LAPTOPS.filter((l) => passes(l, state, groupKey) && valueOf(g, l) === value).length;
}

/* ---------- Побудова панелі фільтрів ---------- */
const form = $("#filterForm");

function buildFilters() {
  let html = "";

  // Ціна
  html += `
  <details class="fgroup" open data-group="price">
    <summary>Ціна, ₴</summary>
    <div class="fgroup__body">
      <div class="price-inputs">
        <label><span>від</span><input type="number" id="priceMinInput" min="${PRICE_MIN}" max="${PRICE_MAX}" step="500" inputmode="numeric"></label>
        <span class="price-inputs__dash">—</span>
        <label><span>до</span><input type="number" id="priceMaxInput" min="${PRICE_MIN}" max="${PRICE_MAX}" step="500" inputmode="numeric"></label>
      </div>
      <div class="range" id="priceRange">
        <div class="range__track"><div class="range__fill" id="rangeFill"></div></div>
        <input type="range" id="priceMinRange" min="${PRICE_MIN}" max="${PRICE_MAX}" step="500" aria-label="Мінімальна ціна">
        <input type="range" id="priceMaxRange" min="${PRICE_MIN}" max="${PRICE_MAX}" step="500" aria-label="Максимальна ціна">
      </div>
      <div class="price-presets">
        <button type="button" data-preset="0-25000">до 25 тис.</button>
        <button type="button" data-preset="25000-50000">25–50 тис.</button>
        <button type="button" data-preset="50000-80000">50–80 тис.</button>
        <button type="button" data-preset="80000-">від 80 тис.</button>
      </div>
    </div>
  </details>`;

  // Найважливіші групи — одразу під ціною (видно без прокручування)
  const groupHTML = (g) => {
    const opts = groupOptions(g);
    return `
    <details class="fgroup" ${g.collapsed ? "" : "open"} data-group="${g.key}">
      <summary>${g.title}<span class="fgroup__sel" data-sel="${g.key}"></span></summary>
      <div class="fgroup__body">
        ${opts.map((v) => `
          <label class="opt">
            <input type="checkbox" data-group="${g.key}" value="${v}">
            <span class="opt__box" aria-hidden="true"></span>
            <span class="opt__label">${g.label ? g.label(v) : v}</span>
            <span class="opt__count" data-count="${g.key}|${v}"></span>
          </label>`).join("")}
      </div>
    </details>`;
  };
  html += FILTER_GROUPS.filter((g) => g.pinned).map(groupHTML).join("");

  // Перемикачі
  html += `<div class="fgroup fgroup--toggles">` + TOGGLES.map((t) => `
    <label class="switch">
      <input type="checkbox" data-toggle="${t.key}">
      <span class="switch__ui" aria-hidden="true"></span>
      <span class="switch__label">${t.label}</span>
      <span class="opt__count" data-toggle-count="${t.key}"></span>
    </label>`).join("") + `</div>`;

  // Групи-множини
  html += FILTER_GROUPS.filter((g) => !g.pinned).map(groupHTML).join("");
  form.innerHTML = html;
}

function buildPurposeTiles() {
  const icons = {
    office: '<path d="M4 6h16v10H4z"/><path d="M2 19h20"/><path d="M8 10h8M8 13h5"/>',
    gaming: '<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M7 11v4M5 13h4"/><circle cx="16" cy="12" r="1"/><circle cx="18" cy="14" r="1"/>',
    work: '<path d="M12 3 3 8l9 5 9-5z"/><path d="M3 13l9 5 9-5"/>',
    ultrabook: '<path d="M5 15h14l2 3H3z"/><path d="M6 15V6h12v9"/><path d="M15 3l3 3"/>',
  };
  const hints = {
    office: "документи, браузер, онлайн-пари",
    gaming: "сучасні ігри, дискретна відеокарта",
    work: "монтаж, дизайн, програмування",
    ultrabook: "легкий, довго тримає заряд",
  };
  $("#purposeList").innerHTML = Object.keys(PURPOSE_LABELS).map((k) => `
    <button type="button" class="ptile" data-purpose="${k}" aria-pressed="false">
      <svg viewBox="0 0 24 24" aria-hidden="true">${icons[k]}</svg>
      <span class="ptile__text"><b>${PURPOSE_LABELS[k]}</b><small>${hints[k]}</small></span>
      <span class="ptile__count" data-pcount="${k}"></span>
    </button>`).join("");
}

/* ---------- Синхронізація UI зі станом ---------- */
function syncControls() {
  $("#searchInput").value = state.q;
  $("#sortSelect").value = state.sort;
  $("#priceMinInput").value = state.priceMin;
  $("#priceMaxInput").value = state.priceMax;
  $("#priceMinRange").value = state.priceMin;
  $("#priceMaxRange").value = state.priceMax;
  updateRangeFill();
  $$('input[data-group]', form).forEach((cb) => (cb.checked = state.sets[cb.dataset.group].has(cb.value)));
  $$('input[data-toggle]', form).forEach((cb) => (cb.checked = state.toggles[cb.dataset.toggle]));
  $$(".price-presets button").forEach((b) => {
    const [mn, mx] = presetRange(b.dataset.preset);
    b.classList.toggle("is-active", state.priceMin === mn && state.priceMax === mx);
  });
}

function presetRange(p) {
  const [a, b] = p.split("-");
  return [a ? Math.max(+a, PRICE_MIN) : PRICE_MIN, b ? Math.min(+b, PRICE_MAX) : PRICE_MAX];
}

function updateRangeFill() {
  const span = PRICE_MAX - PRICE_MIN;
  const l = ((state.priceMin - PRICE_MIN) / span) * 100;
  const r = ((state.priceMax - PRICE_MIN) / span) * 100;
  const fill = $("#rangeFill");
  fill.style.left = l + "%";
  fill.style.width = r - l + "%";
}

function updateFacetCounts() {
  $$("[data-count]", form).forEach((el) => {
    const [g, v] = el.dataset.count.split("|");
    const n = facetCount(g, v);
    const checked = state.sets[g].has(v);
    el.textContent = n;
    const label = el.closest(".opt");
    label.classList.toggle("is-disabled", n === 0 && !checked);
    label.querySelector("input").disabled = n === 0 && !checked;
  });
  $$("[data-toggle-count]", form).forEach((el) => {
    const t = TOGGLES.find((x) => x.key === el.dataset.toggleCount);
    el.textContent = LAPTOPS.filter((l) => passes(l, state, t.key) && t.test(l)).length;
  });
  $$("[data-sel]", form).forEach((el) => {
    const n = state.sets[el.dataset.sel].size;
    el.textContent = n ? n : "";
  });
  $$("[data-pcount]").forEach((el) => {
    el.textContent = facetCount("purpose", el.dataset.pcount);
  });
  $$(".ptile").forEach((b) => {
    const on = state.sets.purpose.has(b.dataset.purpose);
    b.classList.toggle("is-active", on);
    b.setAttribute("aria-pressed", on);
  });
}

/* ---------- Активні фільтри (чипи) ---------- */
function activeFilters() {
  const list = [];
  if (state.q) list.push({ type: "q", label: `«${state.q}»` });
  if (state.priceMin > PRICE_MIN || state.priceMax < PRICE_MAX)
    list.push({ type: "price", label: `${state.priceMin.toLocaleString("uk-UA")} – ${fmtPrice(state.priceMax)}` });
  for (const t of TOGGLES) if (state.toggles[t.key]) list.push({ type: "toggle", key: t.key, label: t.label });
  for (const g of FILTER_GROUPS)
    for (const v of state.sets[g.key])
      list.push({ type: "set", key: g.key, value: v, label: g.label ? g.label(v) : v, group: g.title });
  return list;
}

function removeFilter(f, s = state) {
  if (f.type === "q") s.q = "";
  if (f.type === "price") { s.priceMin = PRICE_MIN; s.priceMax = PRICE_MAX; }
  if (f.type === "toggle") s.toggles[f.key] = false;
  if (f.type === "set") s.sets[f.key].delete(f.value);
}

function renderChips() {
  const list = activeFilters();
  const box = $("#activeChips");
  if (!list.length) { box.innerHTML = ""; return; }
  box.innerHTML = list.map((f, i) => `
    <button type="button" class="chip" data-chip="${i}" title="Прибрати фільтр">
      ${f.group ? `<span class="chip__group">${f.group}:</span>` : ""}${f.label}
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>
    </button>`).join("") +
    (list.length > 1 ? `<button type="button" class="link-btn" id="resetAllChips">Скинути все</button>` : "");
  $$("[data-chip]", box).forEach((b) => b.addEventListener("click", () => {
    removeFilter(list[+b.dataset.chip]);
    update();
  }));
  $("#resetAllChips")?.addEventListener("click", resetAll);
}

/* ---------- Картки товарів ---------- */
function laptopSVG(l, big = false) {
  const scr = l.panel === "OLED" || l.panel.includes("Retina") || l.panel === "Mini-LED"
    ? ["#1e3a8a", "#7c3aed", "#ec4899"] : l.purpose === "gaming" ? ["#0f172a", "#16a34a", "#22d3ee"] : ["#1e40af", "#3b82f6", "#93c5fd"];
  const gid = `g${l.id}${big ? "b" : ""}`;
  return `
  <svg viewBox="0 0 200 130" class="laptop-img" role="img" aria-label="${l.brand} ${l.model}">
    <defs>
      <linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="${scr[0]}"/><stop offset=".6" stop-color="${scr[1]}"/><stop offset="1" stop-color="${scr[2]}"/>
      </linearGradient>
    </defs>
    <rect x="38" y="14" width="124" height="82" rx="6" fill="${l.color}"/>
    <rect x="43" y="19" width="114" height="72" rx="2" fill="url(#${gid})"/>
    <path d="M43 19h60L60 91H43z" fill="#fff" opacity=".08"/>
    <path d="M22 98h156l-8 12H30z" fill="${l.color}"/>
    <path d="M22 98h156v3H22z" fill="#000" opacity=".15"/>
    <rect x="88" y="99" width="24" height="3" rx="1.5" fill="#000" opacity=".2"/>
    <text x="100" y="60" text-anchor="middle" font-family="system-ui,sans-serif" font-size="11" font-weight="700" fill="#fff" opacity=".9">${l.brand}</text>
  </svg>`;
}

function stars(r) {
  const full = Math.round(r);
  return `<span class="stars" aria-label="Рейтинг ${r} з 5">${"★".repeat(full)}<span class="stars__off">${"★".repeat(5 - full)}</span></span>`;
}

function specLine(l) {
  // підсвічуємо характеристики, за якими користувач фільтрує
  const hl = (key) => (state.sets[key]?.size ? " is-match" : "");
  return `
    <ul class="specs">
      <li class="${hl("cpuFamily")}"><span>Процесор</span>${l.cpu}</li>
      <li class="${hl("ram") || hl("ssd")}"><span>Пам'ять</span>${l.ram} ГБ ОЗП · SSD ${fmtStorage(l.ssd)}</li>
      <li class="${hl("screen") || hl("panel") || hl("hz")}"><span>Екран</span>${fmtNum(l.screen)}″ ${l.panel} · ${l.hz} Гц</li>
      <li class="${hl("gpu")}"><span>Відео</span>${l.gpu === "Інтегрована" ? "Інтегрована графіка" : "NVIDIA " + l.gpu}</li>
      <li class="${hl("weight")}"><span>Вага</span>${fmtNum(l.weight)} кг · до ${l.battery} год</li>
    </ul>`;
}

function card(l) {
  const inCompare = state.compare.includes(l.id);
  const d = discountPct(l);
  return `
  <article class="card${l.inStock ? "" : " is-out"}" data-id="${l.id}">
    <div class="card__media" data-open="${l.id}">
      ${laptopSVG(l)}
      <div class="card__tags">
        ${d ? `<span class="tag tag--sale">−${d}%</span>` : ""}
        ${l.year === 2024 && l.reviews < 70 ? `<span class="tag tag--new">Новинка</span>` : ""}
      </div>
    </div>
    <div class="card__body">
      <span class="card__purpose">${PURPOSE_LABELS[l.purpose]}</span>
      <h3 class="card__title"><button type="button" data-open="${l.id}">${l.brand} ${l.model}</button></h3>
      <div class="card__rating">${stars(l.rating)} <b>${fmtNum(l.rating)}</b> <span>(${l.reviews})</span></div>
      ${specLine(l)}
    </div>
    <div class="card__foot">
      <div class="price">
        ${l.oldPrice ? `<s>${fmtPrice(l.oldPrice)}</s>` : ""}
        <strong class="${l.oldPrice ? "is-sale" : ""}">${fmtPrice(l.price)}</strong>
        <span class="stock ${l.inStock ? "stock--in" : "stock--out"}">${l.inStock ? "В наявності" : "Немає в наявності"}</span>
      </div>
      <div class="card__actions">
        <label class="cmp" title="Додати до порівняння">
          <input type="checkbox" data-compare="${l.id}" ${inCompare ? "checked" : ""}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7"/></svg>
          <span class="sr-only">Порівняти</span>
        </label>
        ${l.inStock
          ? `<button type="button" class="btn btn--primary" data-buy="${l.id}">Купити</button>`
          : `<button type="button" class="btn btn--ghost" data-notify="${l.id}">Повідомити</button>`}
      </div>
    </div>
  </article>`;
}

function renderGrid(results) {
  const grid = $("#grid");
  grid.innerHTML = results.map(card).join("");
  $("#emptyState").hidden = results.length > 0;
  grid.hidden = results.length === 0;
  if (!results.length) renderEmptySuggestions();
}

function renderEmptySuggestions() {
  // підказуємо, який фільтр прибрати, щоб з'явилися результати
  const list = activeFilters();
  const tips = list.map((f) => {
    const s = cloneState();
    removeFilter(f, s);
    return { f, n: getResults(s).length };
  }).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 3);
  const box = $("#emptySuggest");
  box.innerHTML = tips.length
    ? `<p>Спробуйте прибрати:</p>` + tips.map((t, i) => `<button type="button" class="chip chip--suggest" data-tip="${i}">${t.f.group ? t.f.group + ": " : ""}${t.f.label} <span>→ ${t.n} шт.</span></button>`).join("")
    : "";
  $$("[data-tip]", box).forEach((b) => b.addEventListener("click", () => { removeFilter(tips[+b.dataset.tip].f); update(); }));
}

function cloneState() {
  return {
    ...state,
    sets: Object.fromEntries(Object.entries(state.sets).map(([k, v]) => [k, new Set(v)])),
    toggles: { ...state.toggles },
  };
}

function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
  return many;
}

/* ---------- Порівняння ---------- */
function renderCompareBar() {
  const n = state.compare.length;
  $("#compareCount").hidden = !n;
  $("#compareCount").textContent = n;
  $("#compareBar").hidden = !n;
  document.body.classList.toggle("has-compare", n > 0);
  $("#compareBarItems").innerHTML = state.compare.map((id) => {
    const l = LAPTOPS.find((x) => x.id === id);
    return `<div class="cbar-item">${laptopSVG(l)}<span>${l.brand} ${l.model}</span>
      <button type="button" aria-label="Прибрати" data-uncompare="${id}"><svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7 7 17"/></svg></button></div>`;
  }).join("") + Array.from({ length: COMPARE_LIMIT - n }, () => `<div class="cbar-item cbar-item--empty">Додайте ще модель</div>`).join("");
}

function toggleCompare(id, on) {
  if (on) {
    if (state.compare.length >= COMPARE_LIMIT) {
      toast(`Можна порівнювати до ${COMPARE_LIMIT} моделей`);
      return false;
    }
    if (!state.compare.includes(id)) state.compare.push(id);
  } else {
    state.compare = state.compare.filter((x) => x !== id);
  }
  renderCompareBar();
  $$(`[data-compare="${id}"]`).forEach((cb) => (cb.checked = on));
  return true;
}

function openCompare() {
  const items = state.compare.map((id) => LAPTOPS.find((l) => l.id === id));
  if (items.length < 2) { toast("Додайте до порівняння хоча б 2 моделі"); return; }
  const rows = [
    ["Ціна", (l) => fmtPrice(l.price), (l) => -l.price],
    ["Рейтинг", (l) => `${fmtNum(l.rating)} (${l.reviews})`, (l) => l.rating],
    ["Призначення", (l) => PURPOSE_LABELS[l.purpose]],
    ["Процесор", (l) => l.cpu],
    ["Оперативна пам'ять", (l) => l.ram + " ГБ", (l) => l.ram],
    ["SSD", (l) => fmtStorage(l.ssd), (l) => l.ssd],
    ["Екран", (l) => `${fmtNum(l.screen)}″, ${l.resolution}`],
    ["Матриця", (l) => `${l.panel}, ${l.hz} Гц`, (l) => l.hz],
    ["Відеокарта", (l) => l.gpu],
    ["Вага", (l) => fmtNum(l.weight) + " кг", (l) => -l.weight],
    ["Автономність", (l) => "до " + l.battery + " год", (l) => l.battery],
    ["ОС", (l) => l.os],
    ["Наявність", (l) => (l.inStock ? "✔ в наявності" : "— немає")],
  ];
  const body = rows.map(([name, show, score]) => {
    let best = null;
    if (score) {
      const vals = items.map(score);
      const max = Math.max(...vals);
      if (vals.some((v) => v !== max)) best = max;
    }
    const same = items.every((l) => show(l) === show(items[0]));
    return `<tr class="${same ? "is-same" : ""}"><th>${name}</th>${items.map((l) =>
      `<td class="${best !== null && score(l) === best ? "is-best" : ""}">${show(l)}</td>`).join("")}</tr>`;
  }).join("");

  openModal(`
    <h2 id="modalTitle" class="modal__title">Порівняння моделей</h2>
    <label class="switch switch--sm"><input type="checkbox" id="diffOnly"><span class="switch__ui"></span><span class="switch__label">Тільки відмінності</span></label>
    <div class="cmp-table-wrap">
      <table class="cmp-table" id="cmpTable">
        <thead><tr><th></th>${items.map((l) => `<th>${laptopSVG(l)}<div>${l.brand} ${l.model}</div></th>`).join("")}</tr></thead>
        <tbody>${body}</tbody>
        <tfoot><tr><th></th>${items.map((l) => `<td>${l.inStock
          ? `<button class="btn btn--primary btn--block" data-buy="${l.id}">Купити</button>`
          : `<button class="btn btn--ghost btn--block" data-notify="${l.id}">Повідомити</button>`}</td>`).join("")}</tr></tfoot>
      </table>
    </div>
    <p class="hint">Зеленим позначено найкраще значення в рядку.</p>`, "wide");
  $("#diffOnly").addEventListener("change", (e) => $("#cmpTable").classList.toggle("diff-only", e.target.checked));
}

/* ---------- Картка товару (детально) ---------- */
function openDetails(id) {
  const l = LAPTOPS.find((x) => x.id === id);
  const d = discountPct(l);
  const inCompare = state.compare.includes(id);
  const specs = [
    ["Призначення", PURPOSE_LABELS[l.purpose]],
    ["Процесор", l.cpu],
    ["Оперативна пам'ять", l.ram + " ГБ"],
    ["Накопичувач", "SSD " + fmtStorage(l.ssd)],
    ["Діагональ екрана", fmtNum(l.screen) + "″"],
    ["Роздільна здатність", l.resolution],
    ["Тип матриці", l.panel],
    ["Частота оновлення", l.hz + " Гц"],
    ["Відеокарта", l.gpu === "Інтегрована" ? "Інтегрована" : "NVIDIA GeForce " + l.gpu],
    ["Вага", fmtNum(l.weight) + " кг"],
    ["Автономна робота", "до " + l.battery + " год"],
    ["Операційна система", l.os],
    ["Рік випуску", l.year],
  ];
  openModal(`
    <div class="pd">
      <div class="pd__media">${laptopSVG(l, true)}</div>
      <div class="pd__info">
        <span class="card__purpose">${PURPOSE_LABELS[l.purpose]}</span>
        <h2 id="modalTitle" class="pd__title">${l.brand} ${l.model}</h2>
        <div class="card__rating">${stars(l.rating)} <b>${fmtNum(l.rating)}</b> <span>${l.reviews} ${plural(l.reviews, "відгук", "відгуки", "відгуків")}</span></div>
        <div class="price price--big">
          ${l.oldPrice ? `<s>${fmtPrice(l.oldPrice)}</s> <span class="tag tag--sale">−${d}%</span>` : ""}
          <strong class="${l.oldPrice ? "is-sale" : ""}">${fmtPrice(l.price)}</strong>
          <span class="stock ${l.inStock ? "stock--in" : "stock--out"}">${l.inStock ? "В наявності, відправка сьогодні" : "Немає в наявності"}</span>
        </div>
        <div class="pd__actions">
          ${l.inStock
            ? `<button class="btn btn--primary btn--lg" data-buy="${l.id}">Купити</button>`
            : `<button class="btn btn--ghost btn--lg" data-notify="${l.id}">Повідомити про наявність</button>`}
          <label class="btn btn--ghost btn--lg cmp-btn"><input type="checkbox" data-compare="${l.id}" ${inCompare ? "checked" : ""}> До порівняння</label>
        </div>
      </div>
    </div>
    <h3 class="pd__h">Характеристики</h3>
    <dl class="pd__specs">${specs.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`);
}

/* ---------- Модальне вікно, тост, кошик ---------- */
let lastFocus = null;
function openModal(html, size = "") {
  lastFocus = document.activeElement;
  $("#modalBody").innerHTML = html;
  $(".modal__dialog").className = "modal__dialog" + (size ? " modal__dialog--" + size : "");
  $("#modal").hidden = false;
  document.body.classList.add("no-scroll");
  $(".modal__close").focus();
}
function closeModal() {
  $("#modal").hidden = true;
  document.body.classList.remove("no-scroll");
  lastFocus?.focus();
}

let toastTimer;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  t.classList.add("is-shown");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.classList.remove("is-shown"); setTimeout(() => (t.hidden = true), 250); }, 2400);
}

function buy(id) {
  const l = LAPTOPS.find((x) => x.id === id);
  state.cart++;
  $("#cartCount").hidden = false;
  $("#cartCount").textContent = state.cart;
  toast(`${l.brand} ${l.model} додано до кошика`);
}

/* ---------- URL (щоб можна було поділитися добіркою) ---------- */
function writeURL() {
  const p = new URLSearchParams();
  if (state.q) p.set("q", state.q);
  if (state.sort !== "popular") p.set("sort", state.sort);
  if (state.priceMin > PRICE_MIN) p.set("min", state.priceMin);
  if (state.priceMax < PRICE_MAX) p.set("max", state.priceMax);
  for (const [k, set] of Object.entries(state.sets)) if (set.size) p.set(k, [...set].join(","));
  for (const [k, v] of Object.entries(state.toggles)) if (v) p.set(k, "1");
  const str = p.toString();
  history.replaceState(null, "", str ? "#" + str : location.pathname + location.search);
}

function readURL() {
  const p = new URLSearchParams(location.hash.slice(1));
  state.q = p.get("q") || "";
  state.sort = SORTS[p.get("sort")] ? p.get("sort") : "popular";
  state.priceMin = clamp(+p.get("min") || PRICE_MIN);
  state.priceMax = clamp(+p.get("max") || PRICE_MAX);
  for (const g of FILTER_GROUPS) state.sets[g.key] = new Set((p.get(g.key) || "").split(",").filter(Boolean));
  for (const t of TOGGLES) state.toggles[t.key] = p.get(t.key) === "1";
}
const clamp = (v) => Math.min(PRICE_MAX, Math.max(PRICE_MIN, v));

/* ---------- Головне оновлення ---------- */
function update({ syncInputs = true } = {}) {
  const results = getResults();
  if (syncInputs) syncControls();
  updateFacetCounts();
  renderChips();
  renderGrid(results);
  const n = results.length;
  $("#resultCount").innerHTML = `Знайдено <b>${n}</b> ${plural(n, "ноутбук", "ноутбуки", "ноутбуків")}`;
  $("#applyCount").textContent = `${n} ${plural(n, "товар", "товари", "товарів")}`;
  const active = activeFilters().length;
  $("#activeCountMobile").hidden = !active;
  $("#activeCountMobile").textContent = active;
  writeURL();
}

function resetAll() {
  state.q = "";
  state.priceMin = PRICE_MIN;
  state.priceMax = PRICE_MAX;
  Object.values(state.sets).forEach((s) => s.clear());
  Object.keys(state.toggles).forEach((k) => (state.toggles[k] = false));
  update();
}

/* ---------- Обробники подій ---------- */
function bindEvents() {
  form.addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset.group) {
      const set = state.sets[t.dataset.group];
      t.checked ? set.add(t.value) : set.delete(t.value);
      update();
    } else if (t.dataset.toggle) {
      state.toggles[t.dataset.toggle] = t.checked;
      update();
    } else if (t.id === "priceMinInput" || t.id === "priceMaxInput") {
      let mn = clamp(+$("#priceMinInput").value || PRICE_MIN);
      let mx = clamp(+$("#priceMaxInput").value || PRICE_MAX);
      if (mn > mx) [mn, mx] = [mx, mn];
      state.priceMin = mn; state.priceMax = mx;
      update();
    }
  });

  // повзунки ціни — живе оновлення
  const onRange = (which) => (e) => {
    let v = +e.target.value;
    if (which === "min") state.priceMin = Math.min(v, state.priceMax - 500);
    else state.priceMax = Math.max(v, state.priceMin + 500);
    $("#priceMinInput").value = state.priceMin;
    $("#priceMaxInput").value = state.priceMax;
    e.target.value = which === "min" ? state.priceMin : state.priceMax;
    updateRangeFill();
    debounced();
  };
  const debounced = debounce(() => update({ syncInputs: false }), 120);
  $("#priceMinRange").addEventListener("input", onRange("min"));
  $("#priceMaxRange").addEventListener("input", onRange("max"));

  form.addEventListener("click", (e) => {
    const b = e.target.closest("[data-preset]");
    if (!b) return;
    const [mn, mx] = presetRange(b.dataset.preset);
    const already = state.priceMin === mn && state.priceMax === mx;
    state.priceMin = already ? PRICE_MIN : mn;
    state.priceMax = already ? PRICE_MAX : mx;
    update();
  });

  $("#purposeList").addEventListener("click", (e) => {
    const b = e.target.closest("[data-purpose]");
    if (!b) return;
    const set = state.sets.purpose;
    const k = b.dataset.purpose;
    set.has(k) ? set.delete(k) : set.add(k);
    update();
  });

  $("#searchInput").addEventListener("input", debounce((e) => { state.q = e.target.value.trim(); update({ syncInputs: false }); }, 200));
  $("#sortSelect").addEventListener("change", (e) => { state.sort = e.target.value; update(); });

  ["#resetAllSide", "#resetAllEmpty"].forEach((s) => $(s).addEventListener("click", resetAll));
  $("#logoLink").addEventListener("click", (e) => { e.preventDefault(); resetAll(); window.scrollTo({ top: 0, behavior: "smooth" }); });

  // делегування: картки, модалка, панель порівняння
  document.addEventListener("click", (e) => {
    const open = e.target.closest("[data-open]");
    if (open) return openDetails(+open.dataset.open);
    const b = e.target.closest("[data-buy]");
    if (b) return buy(+b.dataset.buy);
    const n = e.target.closest("[data-notify]");
    if (n) return toast("Повідомимо, щойно модель з'явиться в наявності");
    const u = e.target.closest("[data-uncompare]");
    if (u) return toggleCompare(+u.dataset.uncompare, false);
    if (e.target.closest("[data-close]")) return closeModal();
  });
  document.addEventListener("change", (e) => {
    const c = e.target.closest("[data-compare]");
    if (!c) return;
    if (!toggleCompare(+c.dataset.compare, c.checked)) c.checked = false;
  });

  $("#compareOpen").addEventListener("click", openCompare);
  $("#compareOpenBar").addEventListener("click", openCompare);
  $("#compareClear").addEventListener("click", () => { [...state.compare].forEach((id) => toggleCompare(id, false)); });
  $("#cartBtn").addEventListener("click", () => toast(state.cart ? `У кошику ${state.cart} ${plural(state.cart, "товар", "товари", "товарів")}` : "Кошик порожній"));

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { if (!$("#modal").hidden) closeModal(); else closeFilters(); }
  });

  // мобільна панель фільтрів
  $("#filtersOpen").addEventListener("click", openFilters);
  $("#filtersClose").addEventListener("click", closeFilters);
  $("#filtersApply").addEventListener("click", closeFilters);
  $("#overlay").addEventListener("click", closeFilters);

  window.addEventListener("hashchange", () => { readURL(); update(); });
}

function openFilters() {
  $("#filters").classList.add("is-open");
  $("#overlay").hidden = false;
  document.body.classList.add("no-scroll");
}
function closeFilters() {
  $("#filters").classList.remove("is-open");
  $("#overlay").hidden = true;
  document.body.classList.remove("no-scroll");
}

function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

/* ---------- Старт ---------- */
buildPurposeTiles();
buildFilters();
readURL();
bindEvents();
renderCompareBar();
update();
