import { expect, test, type Page } from '@playwright/test';

// D-125 (the owner's T-2: "firewall rules with paste") on the seeded fictional company: an editor pastes a rule export into
// a new row; a row that reads is recorded, one naming no zone or segment is kept with the reason at its cell; a rule is
// removed from its menu. The rules are the test's own and removed or discarded, so the seed stays as other specs expect it.
const good = 'Table test: Admins to servers';
const bad = 'Table test: Lab access';

interface Rule {
    name: string;
    state: string;
    ports: string | null;
}
const rule = async (page: Page, name: string): Promise<Rule | undefined> =>
    ((await (await page.request.get('/api/firewall-rules?limit=200')).json()) as { items: Rule[] }).items.find(
        (r) => r.name === name,
    );

test('an editor pastes a rule export: rows that read are recorded, the rest keep their reason', async ({ page }) => {
    const first = async (path: string): Promise<string> =>
        ((await (await page.request.get(path)).json()) as { items: { name: string }[] }).items[0]?.name ?? '';
    const zone = await first('/api/network-zones?limit=200');
    const segment = await first('/api/segments?limit=200');

    await page.goto('/#/firewall-rules');
    await page.getByRole('link', { name: 'Edit as table' }).click();
    await page.getByRole('button', { name: 'Add a row' }).click();
    const tsv = [
        [good, 'ham-fw-01', 'Allow', zone, segment, '22/tcp', 'Admins reach the servers', ''].join('\t'),
        [bad, 'ham-fw-01', 'Deny', 'Any', 'The lab', '', '', ''].join('\t'),
    ].join('\n');
    await page.evaluate((text) => {
        const dt = new DataTransfer();
        dt.setData('text/plain', text);
        document.activeElement?.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }));
    }, tsv);

    await expect.poll(async () => (await rule(page, good))?.ports).toBe('22/tcp');
    await expect(page.getByText('Write Any, Outside, or the name of a zone or a segment.')).toBeVisible();
    expect(await rule(page, bad)).toBeUndefined();

    await page.getByRole('button', { name: `Not saved : ${bad}` }).click();
    await page.getByRole('menuitem', { name: 'Discard my changes' }).click();
    await expect(page.getByText('Write Any, Outside, or the name of a zone or a segment.')).toHaveCount(0);

    await page.getByRole('button', { name: new RegExp(`^(Actions|Saved · open) ?: ${good}$`) }).click();
    await page.getByRole('menuitem', { name: 'Remove…' }).click();
    await page
        .getByRole('dialog', { name: `Remove ${good}?` })
        .getByRole('button', { name: 'Remove' })
        .click();
    await expect.poll(async () => (await rule(page, good))?.state).toBe('Removed');
});

test('a viewer sees the plain list of firewall rules, with no table to edit', async ({ browser }) => {
    const page = await browser.newPage({ extraHTTPHeaders: { 'X-Dev-Roles': 'viewer' } });
    await page.goto('/#/firewall-rules');
    await expect(page.getByRole('link', { name: 'Edit as table' })).toHaveCount(0);
    await page.close();
});
