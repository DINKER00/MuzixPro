(() => {
"use strict";

function setPage(id) {
  const target = document.getElementById(id);
  if (!target || !target.classList.contains("page")) return;

  document.querySelectorAll(".nav [data-page]").forEach(button => {
    const active = button.dataset.page === id;
    button.classList.toggle("active", active);
    button.setAttribute("aria-current", active ? "page" : "false");
  });

  document.querySelectorAll(".page").forEach(page => {
    page.classList.toggle("active", page.id === id);
  });

  // Give empty pages a fresh weighted illustration whenever navigation changes.
  window.MuzixProUI?.refreshEmptyStates();
}

document.querySelectorAll(".nav [data-page]").forEach(button => {
  button.addEventListener("click", () => setPage(button.dataset.page));
});

window.MuzixProNavigation = Object.freeze({ setPage });
})();
