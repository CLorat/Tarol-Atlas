import { expect, test } from '@playwright/test';

// My landscape (D-45) on the seeded example landscape. The development sign-in is "dev", whom no person in the seed matches
// by login, mail or name; the page then asks whose landscape to show. Anna Berg is in Platform and Security.
test('the start page is My landscape; an unknown sign-in chooses a person', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'My landscape', level: 1 })).toBeVisible();
    await expect(page.getByRole('main')).toContainText('You are signed in as "dev"');
    await page.getByLabel('Show the landscape of').selectOption({ label: 'Anna Berg' });
    await expect(page.getByRole('heading', { name: 'My landscape: Anna Berg', level: 1 })).toBeVisible();
    await expect(page).toHaveURL(/#\/me\/[0-9a-f-]+$/);
});

test("a person's teams, what they own, what is due and the recent changes by others", async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Show the landscape of').selectOption({ label: 'Anna Berg' });
    const teams = page.getByRole('region', { name: 'Teams' });
    await expect(teams.getByRole('link', { name: 'Platform', exact: true })).toBeVisible();
    await expect(teams.getByRole('link', { name: 'Security', exact: true })).toBeVisible();
    // the teams' contact cards are there too
    await teams.getByRole('button', { name: 'How to reach Security' }).click();
    await expect(page.getByRole('dialog', { name: 'Security' })).toContainText('Clara Wolf');
    await page.keyboard.press('Escape');

    const systems = page.getByRole('region', { name: /^Systems \(\d+\)$/ });
    await expect(systems.getByRole('link', { name: 'Integration Platform' })).toBeVisible();
    await expect(page.getByRole('region', { name: /^Regimes/ })).toContainText('GDPR');
    // a host's link opens its page
    await page
        .getByRole('region', { name: /^Hosts/ })
        .getByRole('link', { name: 'int-fra1-01' })
        .click();
    await expect(page.getByRole('heading', { name: 'int-fra1-01', level: 1 })).toBeVisible();
    await page.goBack();

    // what comes due for Platform and Security (the Due inbox's lines, D-51): svc-wms is Platform's, its rotation has passed
    const due = page.getByRole('region', { name: 'Due for me' });
    await expect(due.getByRole('link', { name: 'Credential of svc-wms is due for rotation' })).toBeVisible();
    await expect(due).toContainText('Rotate');
    // svc-shop-api's rotation has passed too, but it is Payments'
    await expect(due).not.toContainText('svc-shop-api');
    await expect(due.getByRole('link', { name: 'Everything that comes due' })).toHaveAttribute('href', '#/due');
    // the seed made every item: its changes are others' (the signed-in "dev" made none)
    await expect(
        page.getByRole('list', { name: 'Recent changes by others' }).getByRole('listitem').first(),
    ).toBeVisible();
});
