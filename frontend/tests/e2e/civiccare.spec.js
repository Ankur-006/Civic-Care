import { test, expect } from '@playwright/test';

test.describe('CivicCare E2E Flows', () => {
  test('landing page loads and opens Capture & Report flow', async ({ page }) => {
    await page.goto('http://localhost:5173');
    await expect(page.getByText('CivicCare')).toBeVisible();
    await page.getByRole('link', { name: /Capture & Report/i }).first().click();
    await expect(page.getByText(/Smart Civic Issue Reporting/i)).toBeVisible();
  });

  test('demo citizen sign-in and dashboard access', async ({ page }) => {
    await page.goto('http://localhost:5173/auth');
    await page.getByRole('button', { name: /Citizen \(Aarav\)/i }).click();
    await expect(page.getByText(/Civic Coins/i)).toBeVisible();
  });
});

