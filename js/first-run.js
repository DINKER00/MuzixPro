(() => {
  "use strict";
  const KEY = "muzixpro-first-run-notice-v1";
  const notice = document.getElementById("first-run-notice");
  const confirmButton = document.getElementById("first-run-confirm");
  if (!notice || !confirmButton) return;

  // A web app cannot invoke the operating system's own informational alert.
  // Match the familiar alert appearance of the platform hosting the PWA.
  const ua = navigator.userAgent || "";
  const isAndroid = /Android/i.test(ua);
  notice.classList.add(isAndroid ? "platform-android" : "platform-ios");

  let seen = false;
  try { seen = localStorage.getItem(KEY) === "shown"; } catch (_) {}
  if (seen) return;

  notice.hidden = false;
  document.body.style.overflow = "hidden";
  confirmButton.focus();

  const dismiss = () => {
    try { localStorage.setItem(KEY, "shown"); } catch (_) {}
    notice.hidden = true;
    document.body.style.overflow = "";
  };
  confirmButton.addEventListener("click", dismiss, { once: true });
})();
