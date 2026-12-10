import { expect, test } from '@playwright/test'

import { toPdfjsFactoryUrl } from '../../electron/services/pdf-assets'

test.describe('PDF.js asset URLs', () => {
  test('normalizes Windows paths to forward-slash factory URLs', () => {
    expect(toPdfjsFactoryUrl('C:\\app\\node_modules\\pdfjs-dist\\cmaps')).toBe(
      'C:/app/node_modules/pdfjs-dist/cmaps/',
    )
  })

  test('keeps POSIX paths and exactly one trailing slash', () => {
    expect(toPdfjsFactoryUrl('/opt/app/cmaps/')).toBe('/opt/app/cmaps/')
    expect(toPdfjsFactoryUrl('/opt/app/cmaps')).toBe('/opt/app/cmaps/')
  })
})
