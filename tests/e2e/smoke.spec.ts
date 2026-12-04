import { expect, test } from '@playwright/test'

test('app root loads without console errors', async ({ page }) => {
  const errors: string[] = []

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      errors.push(msg.text())
    }
  })
  page.on('pageerror', (error) => {
    errors.push(error.message)
  })

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Cashflow Quest' })).toBeVisible()
  await expect(page.getByText('Sprint 1 垂直切片開發中。')).toBeVisible()
  await page.waitForLoadState('networkidle')

  expect(errors, errors.join('\n')).toEqual([])
})
