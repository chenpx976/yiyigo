// Keep the calling sheet open under the decision. Esc and backdrop taps cancel.
export function confirmAction(title: string, detail: string, accept: string) {
  const dialog = document.getElementById("confirm-action") as HTMLDialogElement;
  if (dialog.open) return Promise.resolve(false);
  dialog.querySelector("h2")!.textContent = title;
  dialog.querySelector("p")!.textContent = detail;
  dialog.querySelector<HTMLButtonElement>("#accept-action")!.textContent =
    accept;
  dialog.returnValue = "";
  return new Promise<boolean>((resolve) => {
    dialog.addEventListener(
      "close",
      () => resolve(dialog.returnValue === "accept"),
      { once: true },
    );
    dialog.showModal();
  });
}
