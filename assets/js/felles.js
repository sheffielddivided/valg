// Felles hjelpefunksjoner: tema-bryter, verktøytips og tallformatering (norsk).

const THEME_KEY = "valg-tema";

export function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch { /* privat modus o.l. */ }
  if (saved === "light" || saved === "dark") document.documentElement.dataset.theme = saved;
  const btn = document.querySelector(".theme-toggle");
  if (!btn) return;
  const label = () => { btn.textContent = isDark() ? "Lys modus" : "Mørk modus"; };
  label();
  btn.addEventListener("click", () => {
    const next = isDark() ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(THEME_KEY, next); } catch { /* ignorer */ }
    label();
    document.dispatchEvent(new CustomEvent("themechange"));
  });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    label();
    document.dispatchEvent(new CustomEvent("themechange"));
  });
}

export function isDark() {
  const t = document.documentElement.dataset.theme;
  if (t === "dark") return true;
  if (t === "light") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

let tipEl = null;
export function tooltip() {
  if (!tipEl) {
    tipEl = document.createElement("div");
    tipEl.className = "tooltip";
    tipEl.setAttribute("role", "status");
    document.body.appendChild(tipEl);
  }
  return {
    show(html, event) {
      tipEl.innerHTML = html;
      tipEl.classList.add("show");
      this.move(event);
    },
    move(event) {
      const pad = 14;
      const { innerWidth: w, innerHeight: h } = window;
      const r = tipEl.getBoundingClientRect();
      let x = event.clientX + pad;
      let y = event.clientY + pad;
      if (x + r.width > w - 8) x = event.clientX - r.width - pad;
      if (y + r.height > h - 8) y = event.clientY - r.height - pad;
      tipEl.style.left = `${Math.max(8, x)}px`;
      tipEl.style.top = `${Math.max(8, y)}px`;
    },
    hide() { tipEl.classList.remove("show"); },
  };
}

const nf0 = new Intl.NumberFormat("nb-NO", { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat("nb-NO", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat("nb-NO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fmt = {
  int: (n) => nf0.format(n),
  pct: (x) => `${nf1.format(x)} %`,
  pp: (x) => `${x > 0 ? "+" : x < 0 ? "−" : "±"}${nf1.format(Math.abs(x))}`,
  dec1: (x) => nf1.format(x),
  dec2: (x) => nf2.format(x),
  signed: (n) => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${nf0.format(Math.abs(n))}`,
};

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
