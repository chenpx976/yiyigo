import "./menu-picker.css";

export function setupMenuPickers() {
  for (const [id, title] of Object.entries({
    games: "选择棋谱",
    "course-jump": "选择本课进度",
    "course-delay": "自动继续",
  })) {
    const select = document.getElementById(id) as HTMLSelectElement;
    const dialog = document.createElement("dialog");
    dialog.id = "menu-" + id;
    dialog.className = "menu-picker";
    dialog.setAttribute("aria-labelledby", dialog.id + "-title");
    dialog.innerHTML = `
      <div class="dialog-head">
        <h2 id="${dialog.id}-title">${title}</h2>
        <button type="button" aria-label="关闭">✕</button>
      </div>
      <div class="menu-options" role="radiogroup" aria-labelledby="${dialog.id}-title"></div>`;
    document.body.append(dialog);
    const list = dialog.querySelector<HTMLElement>(".menu-options")!;
    dialog.querySelector("button")!.onclick = () => dialog.close();
    dialog.onclick = (event) => {
      if (event.target === dialog) dialog.close();
    };

    const button = document.createElement("button");
    button.type = "button";
    button.id = dialog.id + "-button";
    button.className = "menu-trigger";
    button.setAttribute("aria-haspopup", "dialog");
    button.setAttribute("aria-controls", dialog.id);
    const caption = document.createElement("span");
    button.append(caption);
    select.before(button);
    select.classList.add("menu-source");
    const label = select.closest("label");
    if (label) label.after(select);

    function sync() {
      caption.textContent =
        select.dataset.imported || select.selectedOptions[0]?.label || title;
      button.setAttribute("aria-label", title + "，" + caption.textContent);
      button.hidden = select.hidden;
      button.disabled = select.disabled || !select.options.length;
      if (dialog.open && button.hidden) dialog.close();
    }
    select.addEventListener("change", sync);
    new MutationObserver(sync).observe(select, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true,
    });
    sync();

    button.onclick = () => {
      list.replaceChildren();
      let group: HTMLOptGroupElement | null = null;
      for (const option of select.options) {
        const parent = option.closest("optgroup");
        if (parent && parent !== group) {
          const heading = document.createElement("h3");
          heading.textContent = parent.label;
          list.append(heading);
        }
        group = parent;
        const row = document.createElement("label");
        const radio = document.createElement("input");
        radio.type = "radio";
        radio.name = dialog.id;
        radio.value = option.value;
        radio.checked = !select.dataset.imported && option.selected;
        radio.disabled = option.disabled || !!parent?.disabled;
        radio.onclick = () => {
          dialog.close();
          if (option.selected && id !== "games") return;
          select.value = option.value;
          select.dispatchEvent(new Event("change", { bubbles: true }));
        };
        radio.onkeydown = (event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            radio.click();
          }
        };
        row.append(radio, option.label);
        list.append(row);
      }
      dialog.showModal();
      const selected = list.querySelector<HTMLInputElement>(":checked");
      selected?.focus({ preventScroll: true });
      selected?.scrollIntoView({ block: "center" });
    };
  }
}
