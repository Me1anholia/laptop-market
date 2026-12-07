"use strict";
/* Варіант 3 — розумний пошук: текстовий запит розбирається на критерії */

const EXAMPLES = [
  "навчання 25000 16гб",
  "ігровий rtx 4060",
  "легкий до 1,5 кг",
  "macbook 16гб",
];

const PURPOSE_WORDS = [
  [/навч|офіс|офис|студ|школ|учеб|документ/, "office"],
  [/ігр|игр|гейм|game/, "gaming"],
  [/робот|работ|дизайн|монтаж|відео|видео|програм|творч/, "work"],
  [/ультра|легк|поїзд|подорож|тонк|компакт/, "ultrabook"],
];
const BRANDS = { lenovo: "Lenovo", asus: "ASUS", acer: "Acer", hp: "HP", dell: "Dell", apple: "Apple", macbook: "Apple", mac: "Apple", msi: "MSI" };
const STOP = new Set(["для", "до", "від", "і", "та", "з", "й", "в", "у", "на", "ноутбук", "ноутбуки", "ноут", "потрібен", "треба", "хочу", "грн", "гривень", "кг", "гб", "тб", "з", "дешевий", "недорогий"]);

/** Розбирає рядок запиту на критерії */
function parseQuery(raw) {
  let s = " " + raw.toLowerCase().replace(/,/g, ".").replace(/\s+/g, " ") + " ";
  const c = {};
  const take = (re, fn) => { s = s.replace(re, (...m) => { fn(...m); return " "; }); };

  // вага: "до 1.5 кг", "1.5кг"
  take(/(?:до\s*)?(\d(?:\.\d+)?)\s*кг/g, (_, w) => (c.maxWeight = +w));
  // SSD: "1 тб", "512 ssd", "ssd 512"
  take(/(\d)\s*(?:тб|tb)/g, (_, n) => (c.ssd = +n * 1024));
  take(/(?:ssd\s*(\d{3,4})|(\d{3,4})\s*(?:гб\s*)?ssd)/g, (_, a, b) => (c.ssd = +(a || b)));
  // ОЗП: "16гб", "16 gb", "16 г"
  take(/(?<!\d)(4|8|16|32|64)\s*(?:гб|gb|г)(?![а-яіїєґa-z])/g, (_, n) => (c.ram = +n));
  // відеокарта
  take(/rtx\s*(\d{4})/g, (_, n) => (c.gpu = "RTX " + n));
  // ціна: "від 20000", "до 25000", "25 тис", "25к", просто "25000"
  take(/від\s*(\d+(?:\.\d+)?)\s*(тис\.?|к|k)?/g, (_, n, t) => (c.minPrice = Math.round(+n * (t ? 1000 : 1))));
  take(/(?:до\s*)?(\d+(?:\.\d+)?)\s*(тис\.?|к|k)(?![а-яіїєґa-z])/g, (_, n) => (c.maxPrice = Math.round(+n * 1000)));
  take(/(?:до\s*)?(\d{4,6})(?!\d)/g, (_, n) => (c.maxPrice = +n));
  // OLED
  take(/\boled\b/g, () => (c.panel = "OLED"));

  // слова: призначення, бренд, решта — пошук у назві
  const rest = [];
  for (const w of s.split(" ").filter(Boolean)) {
    const p = PURPOSE_WORDS.find(([re]) => re.test(w));
    if (p) { c.purpose = p[1]; continue; }
    if (BRANDS[w]) { c.brand = BRANDS[w]; continue; }
    if (STOP.has(w) || /^\d+$/.test(w) || w.length < 2) continue;
    rest.push(w);
  }
  if (rest.length) c.text = rest;
  return c;
}

const CRITERIA = [
  ["purpose", "Призначення", (v) => PURPOSE_LABELS[v], (l, v) => l.purpose === v],
  ["brand", "Виробник", (v) => v, (l, v) => l.brand === v],
  ["minPrice", "Ціна", (v) => "від " + fmtPrice(v), (l, v) => l.price >= v],
  ["maxPrice", "Ціна", (v) => "до " + fmtPrice(v), (l, v) => l.price <= v],
  ["ram", "ОЗП", (v) => v + " ГБ", (l, v) => l.ram === v],
  ["ssd", "SSD", (v) => fmtStorage(v), (l, v) => l.ssd === v],
  ["gpu", "Відеокарта", (v) => v, (l, v) => l.gpu === v],
  ["maxWeight", "Вага", (v) => "до " + fmtNum(v) + " кг", (l, v) => l.weight <= v],
  ["panel", "Екран", (v) => v, (l, v) => l.panel === v],
  ["text", "У назві", (v) => v.join(" "), (l, v) => v.every((w) => `${l.brand} ${l.model} ${l.cpu}`.toLowerCase().includes(w))],
];

let removed = new Set(); // критерії, які користувач прибрав чипом

function run() {
  const q = $("#q").value.trim();
  const c = parseQuery(q);
  for (const k of removed) delete c[k];
  const active = CRITERIA.filter(([k]) => c[k] !== undefined);

  // що розпізнано
  $("#understood").innerHTML = active.length
    ? `<span class="srch__label">Зрозуміли:</span>` + active.map(([k, name, show]) =>
        `<button type="button" class="chip" data-drop="${k}" title="Прибрати">${name}: <b>${show(c[k])}</b>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg></button>`).join("")
    : "";
  $$("[data-drop]").forEach((b) => b.addEventListener("click", () => { removed.add(b.dataset.drop); run(); }));

  $("#examples").hidden = q.length > 0;

  if (!q) {
    $("#results").innerHTML = "";
    return;
  }
  const list = LAPTOPS.filter((l) => active.every(([k, , , test]) => test(l, c[k]))).sort(byBestMatch);
  const shown = list.slice(0, 6);
  $("#results").innerHTML = list.length
    ? `<p class="srch__count">Знайдено <b>${list.length}</b> ${plural(list.length, "ноутбук", "ноутбуки", "ноутбуків")}</p>` +
      shown.map((l, i) => resultRow(l, { best: i === 0, idx: i })).join("") +
      (list.length > shown.length ? `<p class="srch__more">і ще ${list.length - shown.length} — уточніть запит</p>` : "")
    : `<div class="empty"><h3>Нічого не знайдено</h3><p>Приберіть один із критеріїв вище або спростіть запит.</p></div>`;
}

$("#examples").innerHTML = `<span class="srch__label">Спробуйте:</span>` +
  EXAMPLES.map((e) => `<button type="button" class="chip chip--ghost" data-ex="${e}">${e}</button>`).join("");
$$("[data-ex]").forEach((b) => b.addEventListener("click", () => { $("#q").value = b.dataset.ex; removed.clear(); run(); $("#q").focus(); }));

let t;
$("#q").addEventListener("input", () => { removed.clear(); clearTimeout(t); t = setTimeout(run, 120); });
$("#q").focus();
run();
