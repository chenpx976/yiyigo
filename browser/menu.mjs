export async function choose(page, id, value) {
  await page.click("#menu-" + id + "-button");
  await page.click("#menu-" + id + ' input[value="' + value + '"]');
}
export async function startBot(page, level) {
  await page.click('[data-dialog="new-dialog"]');
  await page.check("[name=opponent][value=bot]");
  if (level) await page.check("[name=new-level][value=" + level + "]");
  await page.click("#new");
}
