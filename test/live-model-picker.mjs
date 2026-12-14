import {verifyPicker} from './model-picker-check.mjs';
import {chromium} from 'playwright';
import {runningService} from '../codex/service-client.mjs';
const browser=await chromium.connectOverCDP('http://127.0.0.1:'+(await runningService()).state.host.port);
const page=browser.contexts().flatMap(c=>c.pages()).find(p=>p.url()==='app://-/index.html');
page.setDefaultTimeout(5000);
const menu=page.locator('[role=menu][data-state=open]:visible');
try{
await page.locator('[data-composer-navigation-target=reasoning]:visible').press('Enter');
if(!await menu.locator('[data-model-picker-view=advanced]').count()) await menu.locator('[data-model-picker-view-toggle]:visible').press('Enter');
await page.waitForTimeout(500);
await verifyPicker(menu);
}finally{await page.keyboard.press('Escape');await browser.close()}
