import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';

export async function verifyPicker(menu, mode = 'codex') {
  const list = menu.locator('[data-model-picker-view="advanced"] [data-model-picker-list]:visible');
  await list.waitFor();
  await list.page().waitForTimeout(900);
  const paint = await list.evaluate(async list => {
    const header = list.querySelector('[data-menu-section-label]');
    const current = list.querySelector('[aria-checked=true]');
    const check = current.querySelector('[data-menu-row-content] > svg:last-child');
    const files = await Promise.all([getComputedStyle(header,'::before'), getComputedStyle(check)].map(async style => {
      const image = new Image();
      image.src = style.backgroundImage.split('"')[1];
      await image.decode();
      return image.src.split('/').pop();
    }));
    const panel = getComputedStyle(list.closest('[role=menu]'));
    return {padding:panel.padding,panelBg:panel.backgroundImage,files, radius:panel.borderRadius, blur:panel.backdropFilter, bg:getComputedStyle(current).backgroundImage};
  });
  assert.deepEqual(paint.files,['icon_header_star.svg','icon_selected_star_check.svg']);
  assert.equal(paint.radius,'18px');
  assert.match(paint.bg,/linear-gradient/);
  assert.match(paint.panelBg,/172deg/);
  assert.equal(paint.padding,'8px');
  assert.equal(paint.blur,'none');

  const other = list.locator('[role=menuitemradio][aria-checked=false]').first();
  await other.hover();
  await menu.screenshot({path:fileURLToPath(new URL('../artifacts/model-picker-'+mode+'.png',import.meta.url))});
  await menu.page().keyboard.press('ArrowDown');
  await list.locator('[role=menuitemradio]:focus').waitFor();
  console.log(mode,paint.files,paint.radius,paint.blur);
}
