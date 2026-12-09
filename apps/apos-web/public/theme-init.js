/* Apply the stored APOS theme before first paint to avoid a light-theme flash. */
(function () {
  try {
    var mode = window.localStorage.getItem("apos.theme");
    if (mode !== "light" && mode !== "dark" && mode !== "system") {
      mode = "system";
    }
    var dark =
      mode === "dark" ||
      (mode === "system" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);
    var root = document.documentElement;
    root.classList.toggle("dark", dark);
    root.dataset.theme = mode;
    root.style.colorScheme = dark ? "dark" : "light";
  } catch (error) {
    /* Storage or matchMedia may be unavailable; the app falls back to system. */
  }
})();
