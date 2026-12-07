"use strict";
/* Варіант 2 — покроковий підбір: три питання, на кожному 4 великі плитки */

const ICONS = {
  office: '<path d="M4 6h16v10H4z"/><path d="M2 19h20"/><path d="M8 10h8M8 13h5"/>',
  gaming: '<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M7 11v4M5 13h4"/><circle cx="16" cy="12" r="1"/><circle cx="18" cy="14" r="1"/>',
  work: '<path d="M12 3 3 8l9 5 9-5z"/><path d="M3 13l9 5 9-5"/>',
  ultrabook: '<path d="M5 15h14l2 3H3z"/><path d="M6 15V6h12v9"/><path d="M15 3l3 3"/>',
  coin: '<circle cx="12" cy="12" r="8"/><path d="M9.5 9.5h4a1.75 1.75 0 0 1 0 3.5h-3a1.75 1.75 0 0 0 0 3.5h4M12 7v2M12 17v-1"/>',
  chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  any: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.3 2.4c-.5.2-.8.6-.8 1.1V14M12 17h.01"/>',
};

const STEPS = [
  {
    key: "purpose",
    short: "Призначення",
    question: "Для чого вам ноутбук?",
    hint: "Оберіть, що ви робитимете найчастіше",
    options: [
      { v: "office", label: "Навчання та офіс", sub: "документи, браузер, онлайн-пари", icon: "office", test: (l) => l.purpose === "office" },
      { v: "gaming", label: "Ігри", sub: "сучасні ігри, дискретна відеокарта", icon: "gaming", test: (l) => l.purpose === "gaming" },
      { v: "work", label: "Робота та творчість", sub: "монтаж, дизайн, програмування", icon: "work", test: (l) => l.purpose === "work" },
      { v: "ultrabook", label: "Легкий для поїздок", sub: "мала вага, довга автономність", icon: "ultrabook", test: (l) => l.purpose === "ultrabook" },
    ],
  },
  {
    key: "budget",
    short: "Бюджет",
    question: "Який у вас бюджет?",
    hint: "Покажемо лише моделі в цьому діапазоні",
    options: [
      { v: "25", label: "до 25 000 ₴", sub: "базові моделі", icon: "coin", test: (l) => l.price <= 25000 },
      { v: "45", label: "25 000 – 45 000 ₴", sub: "середній клас", icon: "coin", test: (l) => l.price > 25000 && l.price <= 45000 },
      { v: "80", label: "45 000 – 80 000 ₴", sub: "потужні та преміальні", icon: "coin", test: (l) => l.price > 45000 && l.price <= 80000 },
      { v: "max", label: "понад 80 000 ₴", sub: "топові конфігурації", icon: "coin", test: (l) => l.price > 80000 },
    ],
  },
  {
    key: "ram",
    short: "Пам'ять",
    question: "Скільки оперативної пам'яті потрібно?",
    hint: "Від неї залежить, скільки програм можна тримати відкритими",
    options: [
      { v: "8", label: "8 ГБ", sub: "браузер і документи", icon: "chip", test: (l) => l.ram === 8 },
      { v: "16", label: "16 ГБ", sub: "оптимально для більшості", icon: "chip", test: (l) => l.ram === 16 },
      { v: "32", label: "32 ГБ і більше", sub: "монтаж, віртуальні машини", icon: "chip", test: (l) => l.ram >= 32 },
      { v: "any", label: "Не знаю", sub: "підберіть самі", icon: "any", test: () => true },
    ],
  },
];

const answers = []; // обрані опції по кроках

const matches = (upTo) =>
  LAPTOPS.filter((l) => answers.slice(0, upTo).every((a) => a.test(l)));

function answersBar() {
  if (!answers.length) return "";
  return `<div class="wiz__answers">${answers.map((a, i) =>
    `<button type="button" class="chip" data-back="${i}" title="Змінити відповідь">${STEPS[i].short}: <b>${a.label}</b></button>`).join("")}</div>`;
}

function renderStep(i) {
  const step = STEPS[i];
  const base = matches(i);
  $("#wiz").innerHTML = `
    <div class="wiz__progress" aria-label="Крок ${i + 1} з ${STEPS.length}">
      ${STEPS.map((_, k) => `<span class="${k < i ? "is-done" : k === i ? "is-current" : ""}"></span>`).join("")}
    </div>
    <p class="wiz__step">Крок ${i + 1} / ${STEPS.length}</p>
    <h1 class="wiz__q">${step.question}</h1>
    <p class="wiz__hint">${step.hint}</p>
    <div class="wiz__tiles">
      ${step.options.map((o, k) => {
        const n = base.filter(o.test).length;
        return `
        <button type="button" class="wtile" data-opt="${k}" ${n ? "" : "disabled"}>
          <svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[o.icon]}</svg>
          <span class="wtile__label">${o.label}</span>
          <span class="wtile__sub">${o.sub}</span>
          <span class="wtile__count">${n ? `${n} ${plural(n, "модель", "моделі", "моделей")}` : "немає моделей"}</span>
          <kbd class="wtile__key">${k + 1}</kbd>
        </button>`;
      }).join("")}
    </div>
    <div class="wiz__foot">
      ${i > 0 ? `<button type="button" class="link-btn" data-back="${i - 1}">← Назад</button>` : `<span></span>`}
      ${answersBar()}
    </div>`;
  $$("[data-opt]").forEach((b) => b.addEventListener("click", () => choose(i, +b.dataset.opt)));
  bindBack();
  currentStep = i;
}

function choose(i, k) {
  answers.length = i;
  answers.push(STEPS[i].options[k]);
  if (i + 1 < STEPS.length) renderStep(i + 1);
  else renderResults();
}

function renderResults() {
  const list = matches(STEPS.length).sort(byBestMatch);
  const [best, ...rest] = list;
  const toCatalog = `index.html#purpose=${answers[0].v}${answers[1].v === "25" ? "&max=25000" : ""}${/^\d+$/.test(answers[2].v) && answers[2].v !== "32" ? "&ram=" + answers[2].v : ""}`;
  $("#wiz").innerHTML = `
    <div class="wiz__progress">${STEPS.map(() => `<span class="is-done"></span>`).join("")}</div>
    <p class="wiz__step">Готово</p>
    <h1 class="wiz__q">Ми підібрали ${list.length} ${plural(list.length, "ноутбук", "ноутбуки", "ноутбуків")}</h1>
    ${answersBar()}
    <div class="wiz__results">
      ${best ? resultRow(best, { best: true }) : `<p class="wiz__hint">За такими відповідями нічого немає — змініть одну з них.</p>`}
      ${rest.length ? `<h2 class="wiz__sub">Інші варіанти</h2>` + rest.map((l, k) => resultRow(l, { idx: k + 1 })).join("") : ""}
    </div>
    <div class="wiz__foot">
      <button type="button" class="link-btn" data-restart>↺ Почати спочатку</button>
      <a class="link-btn" href="${toCatalog}">Уточнити у фільтрах (варіант 1) →</a>
    </div>`;
  bindBack();
  $("[data-restart]").addEventListener("click", () => { answers.length = 0; renderStep(0); });
  currentStep = STEPS.length;
}

function bindBack() {
  $$("[data-back]").forEach((b) => b.addEventListener("click", () => {
    const i = +b.dataset.back;
    answers.length = i;
    renderStep(i);
  }));
}

// Клавіші 1–4 обирають плитку
let currentStep = 0;
document.addEventListener("keydown", (e) => {
  if (currentStep >= STEPS.length) return;
  const k = +e.key - 1;
  if (k >= 0 && k < 4) {
    const btn = $(`[data-opt="${k}"]`);
    if (btn && !btn.disabled) btn.click();
  }
});

renderStep(0);
