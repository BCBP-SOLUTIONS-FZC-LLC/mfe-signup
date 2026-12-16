import { readdirSync } from 'node:fs'
import { describe, expect, it } from '@rstest/core'

describe('source layout (LLD §3)', () => {
  it('has exactly the six components', () => {
    const dirs = readdirSync('src', { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()
    expect(dirs).toEqual(['app', 'application', 'domain', 'infrastructure', 'presentation', 'shared'])
  })
})
