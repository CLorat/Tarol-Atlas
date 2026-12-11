// Opens the chooser of the filter `label` the way each option does it; returns the taps it took.
async function press(loc) {
  // a tap; where the zoomed-out phone page misplaces it (its header is wider than the screen), the keyboard
  try {
    await loc.click({ timeout: 3000 });
  } catch {
    await loc.focus();
    await loc.press('Enter');
  }
}
module.exports = async function choose(option, page, label) {
  if (option === 'fields') {
    // a native select's list is drawn by the OS, not in a screenshot: focus it to show where the choice is made
    await page.getByLabel(label, { exact: true }).focus();
    return 1;
  }
  if (option === 'fold') {
    const b = page.getByRole('button', { name: /^Filters/ });
    if (await b.isVisible()) {
      await press(b);
      await page.getByLabel(label, { exact: true }).focus();
      return 2;
    }
    await page.getByLabel(label, { exact: true }).focus();
    return 1;
  }
  if (option === 'sheet') {
    await press(page.getByRole('button', { name: /^Filters/ }));
    await page.getByLabel(label, { exact: true }).focus();
    return 2;
  }
  if (option === 'chips') {
    await press(page.locator('.t-list-chips').getByRole('button', { name: new RegExp(`^${label}`) }));
    return 1;
  }
  if (option === 'columns') {
    await press(page.getByRole('button', { name: new RegExp(`^Filter by ${label}`) }));
    return 1;
  }
};
