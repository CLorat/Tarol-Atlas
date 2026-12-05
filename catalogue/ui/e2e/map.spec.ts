import { expect, test } from '@playwright/test';

// The system map and a system's detail on the seeded example landscape (catalogue/seed/example-landscape.json).

test('map: every system, an arrow per pair of systems, findings per system', async ({ page }) => {
    await page.goto('/');
    const map = page.getByRole('figure', { name: 'System map' });
    const nodes = map.getByRole('link');
    await expect(nodes).toHaveCount(8);
    const arrows = map.locator('details li');
    await expect(arrows).toHaveCount(9);
    await expect(nodes.filter({ hasText: 'Document Archive' })).toContainText('6 findings');
    await expect(nodes.filter({ hasText: 'Webshop' })).toContainText('2 findings');

    await map.getByText('The arrows as a list').click();
    await expect(arrows.getByText(/^ERP → Document Archive: erp-batch → archive-share \(mounts\)$/)).toBeVisible();
});

test('detail: protection needs, neighbours, findings and history of a system', async ({ page }) => {
    await page.goto('/');
    await page
        .getByRole('figure', { name: 'System map' })
        .getByRole('link', { name: /^Document Archive/ })
        .click();
    await expect(page.getByRole('heading', { name: 'Document Archive', level: 1 })).toBeVisible();

    // archive-share serves ERP too: confidentiality inherited, availability lowered by its own assessment
    const share = page.locator('table.components tr', { hasText: 'archive-share' });
    await expect(share.locator('td').nth(2)).toHaveText('High');
    await expect(share.locator('td').nth(4)).toHaveText('Normal (own, from High)');
    await expect(share.locator('td').nth(5)).toHaveText('Document Archive, ERP');

    await expect(page.getByText('erp-batch → archive-share (mounts)')).toBeVisible();
    await expect(page.locator('.finding')).toHaveCount(6);
    await expect(page.locator('.finding', { hasText: 'certificate-expired' })).toHaveCount(1);

    // its vendor, its accounts and the certificates on its components
    await expect(page.getByRole('heading', { name: 'Vendors' })).toBeVisible();
    await expect(page.locator('dl', { hasText: 'Makes or provides it' })).toContainText('Archivium');
    await expect(page.getByText('svc-archive-web', { exact: true })).toBeVisible();
    await expect(page.getByText('archive.corp.example', { exact: true })).toBeVisible();
    await expect(page.locator('.finding', { hasText: 'major-out-of-support' })).toHaveCount(2);

    // the history: the assessment, with its fields named
    const assessed = page.locator('ol.history > li', { hasText: 'assessed' });
    await expect(assessed).toContainText('Availability: — → Normal');
    await expect(page.locator('ol.history')).not.toContainText('Something went wrong');

    await page.getByRole('link', { name: 'ERP' }).click();
    await expect(page.getByRole('heading', { name: 'ERP', level: 1 })).toBeVisible();
    // a link's account is named in the history, not shown as its id
    await expect(
        page.locator('ol.history > li', { hasText: 'reporting-etl → ERP/erp-db (reads) link added' }),
    ).toContainText('Account: — → svc-reporting-etl');
});

test('lists link to the detail', async ({ page }) => {
    await page.goto('/#/systems');
    await page.getByRole('link', { name: 'Legacy Intranet' }).click();
    await expect(page.getByRole('heading', { name: 'Legacy Intranet', level: 1 })).toBeVisible();
    await expect(page.locator('.finding', { hasText: 'component-of-retired-system' })).toHaveCount(2);
    // a lifecycle step has no fields, and is in the history all the same (Tarol-Net 0.1.0-preview.13)
    await expect(page.locator('ol.history > li', { hasText: /Legacy Intranet\s+retired/ })).toHaveCount(1);
});
