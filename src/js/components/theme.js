import { STORAGE_KEYS } from "../config/constants.js";
import { storage } from "../store/storage.js";

const root = document.documentElement;

function systemPrefersDark() {
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
}

function currentTheme() {
  const saved = storage.get(STORAGE_KEYS.theme);
  if (saved === "light" || saved === "dark") return saved;
  return systemPrefersDark() ? "dark" : "light";
}

function paint(theme, button) {
  const isDark = theme === "dark";
  root.dataset.theme = theme;
  button.innerHTML = `<i class="bi ${isDark ? "bi-sun" : "bi-moon-stars"}"></i>`;
  button.setAttribute(
    "aria-label",
    isDark ? "Switch to light mode" : "Switch to dark mode",
  );
  button.title = isDark ? "Light mode" : "Dark mode";
}

/**
 * Topbar-e theme toggle button boshay.
 * User toggle korar age porjonto OS preference follow kore, toggle korle seta save hoy.
 */
export function initTheme(container) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "icon-btn";
  container.appendChild(button);

  let theme = currentTheme();
  paint(theme, button);

  button.addEventListener("click", () => {
    theme = theme === "dark" ? "light" : "dark";
    paint(theme, button);
    storage.set(STORAGE_KEYS.theme, theme);
  });
}
