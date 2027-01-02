import fs from 'node:fs/promises'

export async function output(page, label) {
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: label, exact: true }).click()
  const file = await pending
  return fs.readFile(await file.path(), 'utf8')
}
