/** Native modal focus handling keeps secondary tools off the board. */
export function setupInterface(prepare: (id: string) => void): void {
  const active = () =>
    document.querySelector("nav .active")?.id.replace("-tab", "") ??
    (location.hash.slice(1).split("/")[0] || "play");
  let restoring = false;
  const sheets = ["settings", "new", "assist"];
  const route = () => {
    const [page, sheet] = location.hash.slice(1).split("/");
    const tab = ["play", "review", "learn"].includes(page) ? page : "play";
    for (const dialog of document.querySelectorAll<HTMLDialogElement>(
      "dialog[open]",
    ))
      if (dialog.id !== sheet + "-dialog") dialog.close();
    if (active() !== tab) {
      restoring = true;
      try {
        document.getElementById(tab + "-tab")!.click();
      } finally {
        restoring = false;
      }
    }
    if (sheets.includes(sheet) && (sheet !== "new" || tab === "play") && (sheet !== "assist" || tab !== "learn")) {
      const dialog = document.getElementById(
        sheet + "-dialog",
      ) as HTMLDialogElement;
      if (!dialog.open) {
        prepare(dialog.id);
        dialog.showModal();
      }
    }
  };
  const navigate = (path: string) => {
    if (location.hash !== "#" + path)
      history.pushState({ page: path }, "", "#" + path);
  };
  document.addEventListener("modechange", () => {
    if (restoring) return;
    queueMicrotask(() => {
      if (active() !== (location.hash.slice(1).split("/")[0] || "play"))
        navigate(active());
    });
  });
  document.querySelector(".brand")!.addEventListener("click", (event) => {
    event.preventDefault();
    document.getElementById("play-tab")!.click();
  });
  window.addEventListener("popstate", route);
  for (const sheet of sheets) {
    const dialog = document.getElementById(
      sheet + "-dialog",
    ) as HTMLDialogElement;
    dialog.addEventListener("close", () => {
      if (dialog.open || !location.hash.endsWith("/" + sheet)) return;
      if (history.state?.page === location.hash.slice(1)) history.back();
      else history.replaceState(null, "", "#" + active());
    });
  }
  if (location.hash) route();
  document
    .querySelectorAll<HTMLButtonElement>("[data-dialog]")
    .forEach((button) => {
      button.addEventListener("click", () => {
        const dialog = document.getElementById(
          button.dataset.dialog!,
        ) as HTMLDialogElement;
        if (dialog.classList.contains("preferences")) {
          prepare(dialog.id);
          navigate(active() + "/" + dialog.id.replace("-dialog", ""));
        }
        dialog.showModal();
      });
    });
  document.querySelectorAll<HTMLDialogElement>("dialog").forEach((dialog) => {
    dialog
      .querySelector("[data-close]")
      ?.addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (event) => {
      if (event.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (
        event.clientX < r.left ||
        event.clientX > r.right ||
        event.clientY < r.top ||
        event.clientY > r.bottom
      )
        dialog.close();
    });
  });
  document.getElementById("import")?.addEventListener("change", () => {
    document
      .querySelectorAll<HTMLDialogElement>("dialog[open]")
      .forEach((dialog) => dialog.close());
  });
  const focus = document.getElementById("focus-toggle")!;
  focus.addEventListener("click", () => {
    const active = document.body.classList.toggle("focus-mode");
    focus.setAttribute("aria-pressed", String(active));
    focus.textContent = active ? "退出专注" : "专注棋盘";
  });
}
