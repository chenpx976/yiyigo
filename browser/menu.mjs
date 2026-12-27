export async function choose(page, id, value) {
  await page.click("#menu-" + id + "-button");
  await page.click("#menu-" + id + ' input[value="' + value + '"]');
}
// Playwright check() sends mouse events, even on touch-only WebKit pages.
export async function tapCheck(page, selector, checked = true) {
  if ((await page.isChecked(selector)) !== checked) await page.tap(selector);
  if ((await page.isChecked(selector)) !== checked)
    throw Error("Touch did not set " + selector);
}
export async function startBot(page, level, touch = false) {
  const press = (selector) =>
    touch ? page.tap(selector) : page.click(selector);
  const check = (selector) =>
    touch ? tapCheck(page, selector) : page.check(selector);
  await press('[data-dialog="new-dialog"]');
  await check("[name=opponent][value=bot]");
  if (level) await check("[name=new-level][value=" + level + "]");
  await press("#new");
}
