import { expect, test, type Page } from '@playwright/test';

// Contact cards (D-44): wherever an owner team appears, its card says how to reach it, who is in it and how it is on call.
// On the seeded landscape Payments owns the webshop and the ERP, Platform the hosts.
const rows = (page: Page) => page.locator('table[role=grid] tbody tr:not([aria-hidden])');
const row = (page: Page, name: string) =>
    rows(page).filter({ has: page.locator('td:first-child').getByRole('link', { name, exact: true }) });

async function openCard(page: Page, team: string) {
    await page
        .getByRole('button', { name: `How to reach ${team}` })
        .first()
        .click();
    const card = page.getByRole('dialog', { name: team });
    await expect(card).toBeVisible();
    return card;
}

test('a list cell: the owner team with its card', async ({ page }) => {
    await page.goto('/#/systems');
    await row(page, 'Webshop').getByRole('button', { name: 'How to reach Payments' }).click();
    const card = page.getByRole('dialog', { name: 'Payments' });
    await expect(card).toContainText('payments@example.com');
    await expect(card).toContainText('duty phone +49 171 5550-130');
    await expect(card).toContainText('Tobias Lang');
    await expect(card.getByRole('link', { name: 'Rota' })).toHaveAttribute(
        'href',
        'https://oncall.example.com/schedules/payments',
    );
    // Escape closes it
    await page.keyboard.press('Escape');
    await expect(card).toBeHidden();
});

test("a system's page and a generated detail page", async ({ page }) => {
    await page.goto('/#/systems');
    await row(page, 'ERP').getByRole('link', { name: 'ERP', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'ERP', level: 1 })).toBeVisible();
    await expect(await openCard(page, 'Payments')).toContainText('Elif Yılmaz');
    await page.keyboard.press('Escape');

    await page.goto('/#/hosts');
    await row(page, 'app-fra1-01').getByRole('link', { name: 'app-fra1-01', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'app-fra1-01', level: 1 })).toBeVisible();
    await expect(await openCard(page, 'Platform')).toContainText('platform@example.com');
});

test('the map: the chosen box names its owner team', async ({ page }) => {
    await page.goto('/#/map');
    await page
        .getByRole('application', { name: 'Landscape map' })
        .getByRole('button', { name: /^Webshop (Planned|Live|Sunset|Retired)/ })
        .locator('text.title')
        .click();
    const selection = page.getByRole('group', { name: 'Selected box' });
    await expect(selection).toContainText('Payments');
    await selection.getByRole('button', { name: 'How to reach Payments' }).click();
    await expect(page.getByRole('dialog', { name: 'Payments' })).toContainText('#team-payments');
});

test('what goes down in a patch window: each system with whom to tell', async ({ page }) => {
    await page.goto('/#/patch-impact');
    await expect(rows(page).first()).toBeVisible();
    const card = await openCard(page, 'Payments');
    await expect(card).toContainText('Tobias Lang');
});

test('what is affected: each affected system with its owner team and card', async ({ page }) => {
    await page.goto('/#/hosts');
    await page.getByRole('link', { name: 'app-fra1-01', exact: true }).click();
    await page.getByRole('link', { name: 'What is affected?' }).click();
    const card = await openCard(page, 'Payments');
    await expect(card).toContainText('payments@example.com');
});
