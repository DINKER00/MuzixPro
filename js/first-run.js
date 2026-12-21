(() => {
  "use strict";
  const KEY = "muzixpro-first-run-notice-v1";
  const notice = document.getElementById("first-run-notice");
  const confirm = document.getElementById("first-run-confirm");
  if (!notice || !confirm) return;
  let seen = false;
  try { seen = localStorage.getItem(KEY) === "shown"; } catch (_) {}
  if (!seen) {
    notice.hidden = false;
    document.body.style.overflow = "hidden";
    confirm.focus();
  }
  confirm.addEventListener("click", () => {
    try { localStorage.setItem(KEY, "shown"); } catch (_) {}
    notice.hidden = true;
    document.body.style.overflow = "";
  });
})();
