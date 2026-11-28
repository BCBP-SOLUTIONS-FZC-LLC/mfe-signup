import * as matchers from '@testing-library/jest-dom/matchers'
import { cleanup } from '@testing-library/react'
import { afterEach, expect } from '@rstest/core'

expect.extend(matchers)

afterEach(() => {
  cleanup()
  localStorage.clear()
  sessionStorage.clear()
})
