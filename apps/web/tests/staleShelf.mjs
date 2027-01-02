export async function withStaleShelf(page, check) {
  // Force a genuine stale-shelf rejection in this disposable database.
  const epoch = await page.evaluate(async () => {
    const {get, put} = await import('./src/storage/database.js')
    const current = await get('shelf:epoch')
    await put('shelf:epoch', 'test-other-tab')
    return current
  })
  try {
    await check()
  } finally {
    await page.evaluate(async epoch => {
      const {put, remove} = await import('./src/storage/database.js')
      if (epoch === undefined) await remove('shelf:epoch')
      else await put('shelf:epoch', epoch)
    }, epoch)
  }
}
