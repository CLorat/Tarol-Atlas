// Edits the landscape in the browser as two people (eng/apphost.sh): jane (editor) opens a session, vera (viewer) joins it
// read-only; jane's field edit reaches vera's sidebar live; jane adds an interface, writes in the code editor with
// completion and looks at the impact; then discards. Prints "key: value" lines the script checks; screenshots editing-*.png.
// usage: node eng/apphost-edit.cjs <users.txt> <screenshot dir>   (Playwright from ui/node_modules)
const { chromium } = require(require.resolve('playwright', { paths: [require('path').join(__dirname, '..', 'ui')] }));
const fs = require('fs');
const path = require('path');

const [usersFile, shots] = process.argv.slice(2);
const users = Object.fromEntries(fs.readFileSync(usersFile, 'utf8').trim().split('\n').map(l => l.split(' ')).map(([, login, password]) => [login, password]));
const say = (key, value) => console.log(`${key}: ${String(value).replace(/\s+/g, ' ').trim()}`);
const text = async (page, selector) => (await page.textContent(selector)) ?? '';

async function login(browser, who) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('pageerror', (e) => say(`${who} page error`, e.message));
    await page.goto('http://localhost:5080/');
    await page.waitForSelector('#loginName', { timeout: 30000 });
    await page.fill('#loginName', who);
    await page.click('#submit-button');
    await page.fill('#password', users[who]);
    await page.click('#submit-button');
    await page.waitForSelector('.node', { timeout: 30000 });
    return page;
}

/** Selects an element by id (search, then click its box). */
async function select(page, id) {
    await page.fill('#search', id);
    await page.keyboard.press('Escape');
    await page.click(`.node[data-id="${id}"]`);
    await page.waitForSelector('.edit-form .edit-row', { timeout: 15000 });
}

(async () => {
    const browser = await chromium.launch();
    let jane;
    try {
        jane = await login(browser, 'jane');
        say('toolbar rows', (await jane.$eval('.toolbar', (e) => e.getBoundingClientRect().height)) < 60 ? 1 : 2);
        await jane.click('nav.rail button:has-text("Edit")');
        await jane.click('text=New edit session…');
        await jane.fill('dialog[aria-label="New edit session"] input', 'Harden the session cache');
        await jane.fill('dialog[aria-label="New edit session"] textarea', 'CHG-77: the cache needs an owner and an admin interface');
        await jane.click('text=Open the session');
        await jane.waitForSelector('.session-bar');
        const draft = new URL(jane.url()).searchParams.get('draft');
        say('session opened', draft ? 'yes' : 'no');

        // vera joins through the link, read-only; both are present
        const vera = await login(browser, 'vera');
        await vera.goto(`http://localhost:5080/?draft=${draft}`);
        await vera.waitForSelector('.session-bar', { timeout: 30000 });
        say('vera read-only', (await text(vera, '.session-bar')).includes('read-only') && !(await vera.$('.session-actions .primary')));
        await jane.waitForFunction(() => document.querySelectorAll('.session-bar .avatar').length === 2, null, { timeout: 15000 });
        say('present', (await jane.$$eval('.session-bar .avatar', (a) => a.map((x) => x.getAttribute('title')).join(', '))));
        await select(vera, 'redis');

        // jane sets the owner; vera sees it without reloading
        await select(jane, 'redis');
        await jane.click('.edit-form summary');
        await jane.fill('#edit-owner', 'team-platform');
        await jane.press('#edit-owner', 'Tab');
        await jane.waitForFunction(() => document.querySelector('.session-bar')?.textContent.includes('1 change'), null, { timeout: 15000 });
        say('changes after the field', '1');
        await vera.waitForFunction(() => [...document.querySelectorAll('.sidebar .edit-row input')].some((i) => i.value === 'team-platform'), null, { timeout: 15000 });
        say('vera sees the owner', 'team-platform');
        await vera.close();

        // an interface through the form
        await jane.click('.edit-actions button:has-text("interface")');
        await jane.fill('.edit-add input[pattern]', 'admin');
        await jane.fill('.edit-add input[inputmode]', '8001');
        await jane.click('.edit-add button.primary');
        await jane.waitForFunction(() => [...document.querySelectorAll('.sidebar *')].some((e) => e.children.length === 0 && e.textContent.trim() === 'admin'), null, { timeout: 15000 });
        say('interface added', 'admin');
        await jane.waitForTimeout(1000);
        await jane.$eval('.sidebar', (s) => s.scrollTo(0, 0));
        await jane.screenshot({ path: path.join(shots, 'editing-session.png') });

        // the code editor: the declaration, completion from the server, auto-save
        await jane.click('.edit-form h3 button.link');
        await jane.waitForSelector('.code-panel .cm-content', { timeout: 15000 });
        await jane.waitForFunction(() => document.querySelector('.code-panel .cm-content')?.textContent.includes('team-platform'), null, { timeout: 15000 });
        // at the line's start: Playwright scrolls a clicked element's middle into view, and the lines are wider than the panel
        await jane.click('.code-panel .cm-line:has-text("owner team-platform")', { position: { x: 4, y: 4 } });
        await jane.keyboard.press('End');
        await jane.keyboard.press('Enter');
        await jane.keyboard.type('redu');
        await jane.waitForSelector('.cm-tooltip-autocomplete', { timeout: 10000 });
        say('completion', `${await text(jane, '.cm-tooltip-autocomplete li .cm-completionLabel')} (${await text(jane, '.cm-tooltip-autocomplete li .cm-completionDetail')})`);
        await jane.screenshot({ path: path.join(shots, 'editing-code.png') });
        await jane.keyboard.press('Enter');
        await jane.keyboard.type(' active-passive');
        // `a`, `c`, `r` … are shortcuts outside the editor: none may open a panel or switch the attack surface on
        say('typing opened a panel', (await jane.$('.findings-panel, .panel[aria-label="Risk register"], .group button.danger.active')) !== null);
        await jane.waitForFunction(() => document.querySelector('.code-panel .panel-head [role=status]')?.textContent.trim() === 'saved', null, { timeout: 15000 });
        say('code saved', (await jane.$eval('.code-panel .cm-activeLine', (l) => l.textContent)).trim());
        await jane.click('.code-panel .close');

        // the impact
        await jane.click('.session-actions button:has-text("Impact")');
        await jane.waitForSelector('.impact-panel .md', { timeout: 15000 });
        await jane.waitForFunction(() => document.querySelector('.impact-panel')?.textContent.includes('redundancy'), null, { timeout: 15000 });
        say('impact risk', await text(jane, '.impact-panel .risk-pill'));
        say('impact lists the interface', (await text(jane, '.impact-panel')).includes('interfaces admin'));
        await jane.screenshot({ path: path.join(shots, 'editing-impact.png') });
        say('errors', (await text(jane, '.counts')).match(/✖\s*(\d+)/)?.[1]);

        jane.once('dialog', (d) => void d.accept());
        await jane.click('.session-actions button:has-text("Discard")');
        await jane.waitForSelector('.session-bar', { state: 'detached', timeout: 15000 });
        say('discarded', new URL(jane.url()).searchParams.has('draft') ? 'no' : 'yes');
    } catch (e) {
        say('FAILED', e.message.split('\n')[0]);
        await jane?.screenshot({ path: path.join(shots, 'editing-failed.png') });
        process.exitCode = 1;
    }
    await browser.close();
})();
