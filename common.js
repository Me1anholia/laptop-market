"use strict";
/* Спільні функції для варіантів 2 і 3 */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const fmtPrice = (n) => n.toLocaleString("uk-UA").replace(/,/g, " ") + " ₴";
const fmtStorage = (gb) => (gb >= 1024 ? gb / 1024 + " ТБ" : gb + " ГБ");
const fmtNum = (n) => String(n).replace(".", ",");
const discountPct = (l) => (l.oldPrice ? Math.round((1 - l.price / l.oldPrice) * 100) : 0);

function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
  return many;
}

// Однаковий порядок результатів в усіх варіантах: спершу в наявності, далі за рейтингом
const byBestMatch = (a, b) =>
  (a.inStock === b.inStock ? 0 : a.inStock ? -1 : 1) || b.rating - a.rating || b.reviews - a.reviews;

function laptopSVG(l, suffix = "") {
  const scr = l.panel === "OLED" || l.panel.includes("Retina") || l.panel === "Mini-LED"
    ? ["#1e3a8a", "#7c3aed", "#ec4899"] : l.purpose === "gaming" ? ["#0f172a", "#16a34a", "#22d3ee"] : ["#1e40af", "#3b82f6", "#93c5fd"];
  const gid = `g${l.id}${suffix}`;
  return `
  <svg viewBox="0 0 200 130" class="laptop-img" role="img" aria-label="${l.brand} ${l.model}">
    <defs><linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${scr[0]}"/><stop offset=".6" stop-color="${scr[1]}"/><stop offset="1" stop-color="${scr[2]}"/>
    </linearGradient></defs>
    <rect x="38" y="14" width="124" height="82" rx="6" fill="${l.color}"/>
    <rect x="43" y="19" width="114" height="72" rx="2" fill="url(#${gid})"/>
    <path d="M43 19h60L60 91H43z" fill="#fff" opacity=".08"/>
    <path d="M22 98h156l-8 12H30z" fill="${l.color}"/>
    <path d="M22 98h156v3H22z" fill="#000" opacity=".15"/>
    <text x="100" y="60" text-anchor="middle" font-family="system-ui,sans-serif" font-size="11" font-weight="700" fill="#fff" opacity=".9">${l.brand}</text>
  </svg>`;
}

function stars(r) {
  const full = Math.round(r);
  return `<span class="stars" aria-label="Рейтинг ${r} з 5">${"★".repeat(full)}<span class="stars__off">${"★".repeat(5 - full)}</span></span>`;
}

let toastTimer;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  requestAnimationFrame(() => t.classList.add("is-shown"));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.classList.remove("is-shown"); setTimeout(() => (t.hidden = true), 250); }, 2400);
}

let cart = 0;
function buy(id) {
  const l = LAPTOPS.find((x) => x.id === id);
  cart++;
  $("#cartCount").hidden = false;
  $("#cartCount").textContent = cart;
  toast(`${l.brand} ${l.model} додано до кошика`);
}

document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-buy]");
  if (b) buy(+b.dataset.buy);
  if (e.target.closest("#cartBtn")) toast(cart ? `У кошику ${cart} ${plural(cart, "товар", "товари", "товарів")}` : "Кошик порожній");
});

// Короткий рядок характеристик для списків результатів
const specShort = (l) =>
  `${l.cpu} · ${l.ram} ГБ · SSD ${fmtStorage(l.ssd)} · ${fmtNum(l.screen)}″ · ${fmtNum(l.weight)} кг`;

// Рядок результату (спільний для варіантів 2 і 3)
function resultRow(l, { best = false, idx = 0 } = {}) {
  const d = discountPct(l);
  return `
  <article class="rrow${best ? " rrow--best" : ""}${l.inStock ? "" : " is-out"}">
    ${best ? `<span class="rrow__badge">Найкращий збіг</span>` : ""}
    <div class="rrow__img">${laptopSVG(l, "r" + idx)}</div>
    <div class="rrow__info">
      <span class="card__purpose">${PURPOSE_LABELS[l.purpose]}</span>
      <h3 class="rrow__title">${l.brand} ${l.model}</h3>
      <div class="card__rating">${stars(l.rating)} <b>${fmtNum(l.rating)}</b> <span>(${l.reviews})</span></div>
      <p class="rrow__specs">${specShort(l)}</p>
    </div>
    <div class="rrow__buy">
      <div class="price">
        ${l.oldPrice ? `<s>${fmtPrice(l.oldPrice)}</s>` : ""}
        <strong class="${l.oldPrice ? "is-sale" : ""}">${fmtPrice(l.price)}</strong>
        ${d ? `<span class="tag tag--sale">−${d}%</span>` : ""}
      </div>
      ${l.inStock
        ? `<button type="button" class="btn btn--primary${best ? " btn--lg" : ""}" data-buy="${l.id}">Купити</button>`
        : `<button type="button" class="btn btn--ghost" disabled>Немає в наявності</button>`}
    </div>
  </article>`;
}
