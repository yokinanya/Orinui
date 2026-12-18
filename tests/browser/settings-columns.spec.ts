import { expect, test } from '@playwright/test';

for (const width of [1440, 900]) {
  test(`设置按内容宽度切换列数 ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/newtab.html');
    await page.getByRole('button', { name: '设置', exact: true }).click();
    for (const name of ['主页', '外观', '搜索', 'Live2D', '数据']) {
      await page.getByRole('tab', { name, exact: true }).click();
      const panel = page.getByRole('tabpanel', { name, exact: true });
      const grid = panel.locator('.settings-columns');
      await expect(grid).toBeVisible();
      const dimensions = await grid.evaluate((element) => ({
        columns: getComputedStyle(element).gridTemplateColumns.split(' ').length,
        overflow: element.scrollWidth > element.clientWidth,
      }));
      expect(dimensions.columns).toBe(width === 1440 ? 2 : 1);
      expect(dimensions.overflow).toBe(false);
      const columns = await grid.evaluate((element) => [...element.children].map((column) => {
        const sections = column.matches('.settings-section') ? [column] : [...column.querySelectorAll(':scope > .settings-section')];
        return {
          cards: sections.map((section) => {
            const bounds = section.getBoundingClientRect();
            return { top: bounds.top, bottom: bounds.bottom };
          }),
          overflow: sections.some((section) => section.scrollWidth > section.clientWidth),
        };
      }));
      expect(columns.every(({ overflow }) => !overflow)).toBe(true);
      if (width === 1440) {
        for (const column of columns) {
          for (let index = 1; index < column.cards.length; index += 1) {
            expect(Math.abs(column.cards[index]!.top - column.cards[index - 1]!.bottom - 16)).toBeLessThan(1);
          }
        }
      }
    }
  });
}
