import { test, expect } from '@playwright/test';
import {
  confirmFixtureAddress,
  createSizedBed,
  newUser,
  openAdd,
  saveLayout,
} from './planner-helpers';

test('a tree gets its own mulched bed and stays out of a vegetable bed search', async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const page = await newUser(browser, `orchard-${Date.now()}@example.com`);
  await page.goto('/gardens');
  await page.getByPlaceholder('Property name').fill('Home place');
  await confirmFixtureAddress(page);
  await page.getByRole('button', { name: 'Create property' }).click();
  await page.getByRole('link', { name: /Home place/ }).click();
  await expect(page.getByRole('heading', { name: 'Garden Overview' })).toBeVisible();

  await openAdd(page, 'Add tree');
  await saveLayout(page);
  // The new tree bed is selected; once saved, its settings are in the side panel.
  await page.locator('select[name="selectedMulch"]').selectOption('wood_chips');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(
    page.locator('li').filter({ hasText: 'Tree' }).getByText('Wood chips'),
  ).toBeVisible();

  await createSizedBed(page, 'Veg');
  await saveLayout(page);
  await page.getByRole('button', { name: 'Open bed Veg' }).click();
  await expect(page.getByRole('heading', { name: 'Bed View' })).toBeVisible();
  await page.getByLabel('Zone').selectOption({ label: 'Any zone' });
  await page.getByLabel('Search plants').fill('Tomato');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByRole('button', { name: 'Place Tomato (Cherry)' })).toBeVisible();
  await page.getByLabel('Search plants').fill('Apple');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByRole('button', { name: 'Place Apple (Honeycrisp)' })).toHaveCount(0);
});

test('a fruit row takes cane fruit and trees beside it', async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await newUser(browser, `fruit-row-${Date.now()}@example.com`);
  await page.goto('/gardens');
  await page.getByPlaceholder('Property name').fill('Cane place');
  await confirmFixtureAddress(page);
  await page.getByRole('button', { name: 'Create property' }).click();
  await page.getByRole('link', { name: /Cane place/ }).click();
  await expect(page.getByRole('heading', { name: 'Garden Overview' })).toBeVisible();

  await openAdd(page, 'Add fruit row');
  await saveLayout(page);
  await page.reload();
  await expect(page.locator('[data-area-kind="fruit"]')).toHaveText('Fruit garden');
  await page.getByRole('button', { name: 'Open bed Fruit row' }).click();
  await expect(page.getByRole('heading', { name: 'Bed View' })).toBeVisible();
  await page.getByLabel('Zone').selectOption({ label: 'Any zone' });
  await page.getByLabel('Search plants').fill('Raspberry');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByRole('button', { name: /^Place Raspberry/ }).first()).toBeVisible();
  await page.getByLabel('Search plants').fill('Apple');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByRole('button', { name: /^Place Apple/ }).first()).toBeVisible();
});

test('a tree bed takes the tree’s spacing on its rootstock', async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await newUser(browser, `rootstock-${Date.now()}@example.com`);
  await page.goto('/gardens');
  await page.getByPlaceholder('Property name').fill('Apple place');
  await confirmFixtureAddress(page);
  await page.getByRole('button', { name: 'Create property' }).click();
  await page.getByRole('link', { name: /Apple place/ }).click();
  await openAdd(page, 'Add tree');
  await saveLayout(page);
  await expect(page.locator('li').filter({ hasText: 'Tree' }).getByText('8 × 8 ft')).toBeVisible();

  await page.getByRole('button', { name: 'Open bed Tree' }).click();
  await page.getByLabel('Rootstock').selectOption({ label: 'Standard' });
  await page.getByLabel('Zone').selectOption({ label: 'Any zone' });
  await page.getByLabel('Search plants').fill('Apple');
  await page.getByRole('button', { name: 'Apply' }).click();
  await page
    .getByRole('button', { name: 'Place Apple (Honeycrisp)' })
    .dragTo(page.locator('[data-bed-name="Tree"]'));
  await expect(page.getByRole('img', { name: 'Apple (Honeycrisp)' })).toHaveCount(1);
  await saveLayout(page);

  // A standard apple needs about 25 ft; the planting records its rootstock.
  await page.getByRole('link', { name: 'Back to overview' }).click();
  await expect(
    page.locator('li').filter({ hasText: 'Tree' }).getByText('25 × 25 ft'),
  ).toBeVisible();

  // Named later as M.9, a dwarfing rootstock: the bed shrinks to a dwarf
  // apple's 8 ft, and M.9's brittle roots need a stake for life.
  await page.getByRole('button', { name: 'Open bed Tree' }).click();
  await page.getByLabel('Rootstock').selectOption('M.9');
  await expect(page.getByText('Stake or trellis it for life.')).toBeVisible();
  await saveLayout(page);
  await page.getByRole('link', { name: 'Back to overview' }).click();
  await expect(page.locator('li').filter({ hasText: 'Tree' }).getByText('8 × 8 ft')).toBeVisible();
});
