// Logs in through the local Zitadel's login page as each test user and reports what the web app shows (eng/apphost.sh).
// usage: node eng/apphost-login.cjs <users.txt> <screenshot dir> <login>…   (Playwright from ui/node_modules)
const { chromium } = require(require.resolve('playwright', { paths: [require('path').join(__dirname, '..', 'ui')] }));
const fs = require('fs');
const path = require('path');

const [usersFile, shots, ...logins] = process.argv.slice(2);
const users = Object.fromEntries(fs.readFileSync(usersFile, 'utf8').trim().split('\n').map(l => l.split(' ')).map(([, login, password]) => [login, password]));

(async () => {
    const browser = await chromium.launch();
    let failed = false;
    for (const login of logins) {
        const page = await browser.newPage({ viewport: { width: 1400, height: 850 } });
        try {
            await page.goto('http://localhost:5080/');
            await page.waitForSelector('#loginName', { timeout: 30000 });   // the silent attempt failed: Zitadel's login page
            await page.fill('#loginName', login);
            await page.click('#submit-button');
            await page.fill('#password', users[login]);
            await page.click('#submit-button');
            const shown = await page.waitForSelector('.toolbar .user, [role=alert]', { timeout: 30000 });
            console.log(`${login}: ${(await shown.textContent()).trim().replace(/\s+/g, ' ')}`);
            await page.screenshot({ path: path.join(shots, `login-${login}.png`) });
        } catch (e) {
            failed = true;
            console.log(`${login}: FAILED ${e.message.split('\n')[0]} at ${page.url()}`);
        }
        await page.close();
    }
    await browser.close();
    process.exit(failed ? 1 : 0);
})();
