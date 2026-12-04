const sidebar = document.getElementById("sidebar");
const overlay = document.getElementById("overlay");
const menuBtn = document.getElementById("menuBtn");
const pageTitle = document.getElementById("pageTitle");
const links = document.querySelectorAll(".nav__link");

function openMenu() {
  sidebar.classList.add("open");
  overlay.classList.add("show");
}

function closeMenu() {
  sidebar.classList.remove("open");
  overlay.classList.remove("show");
}

function syncActiveLink() {
  const hash = location.hash || "#/dashboard";
  links.forEach((link) => {
    const active = link.getAttribute("href") === hash;
    link.classList.toggle("active", active);
    if (active) pageTitle.textContent = link.textContent.trim();
  });
}

menuBtn.addEventListener("click", openMenu);
overlay.addEventListener("click", closeMenu);
links.forEach((link) => link.addEventListener("click", closeMenu));
window.addEventListener("hashchange", syncActiveLink);
document.addEventListener("keydown", (e) => e.key === "Escape" && closeMenu());

syncActiveLink();
