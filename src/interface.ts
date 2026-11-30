/** Native modal focus handling keeps secondary tools off the board. */
export function setupInterface(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-dialog]').forEach(button => {
    button.addEventListener('click', () => {
      const dialog = document.getElementById(button.dataset.dialog!) as HTMLDialogElement;
      dialog.showModal();
    });
  });
  document.querySelectorAll<HTMLDialogElement>('dialog').forEach(dialog => {
    dialog.querySelector('[data-close]')?.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
    });
  });
  for (const id of ['new', 'import']) {
    document.getElementById(id)?.addEventListener(id === 'import' ? 'change' : 'click', () => {
      document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach(dialog => dialog.close());
    });
  }
  const focus = document.getElementById('focus-toggle')!;
  focus.addEventListener('click', () => {
    const active = document.body.classList.toggle('focus-mode');
    focus.setAttribute('aria-pressed', String(active));
    focus.textContent = active ? '退出专注' : '专注棋盘';
  });
  for (const id of ['play-tab', 'review-tab']) document.getElementById(id)?.addEventListener('click', () => {
    for (const tab of ['play-tab', 'review-tab']) document.getElementById(tab)?.setAttribute('aria-pressed', String(tab === id));
  });
}
