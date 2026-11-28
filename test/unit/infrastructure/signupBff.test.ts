import { afterEach, describe, expect, it, rs } from '@rstest/core'
import { createTestPlatform } from '@bcbp-solutions-fzc-llc/frontend-sdk/testing'
import { createApiClient, type ApiClient } from '@bcbp-solutions-fzc-llc/frontend-sdk/http'
import { createSignupBff } from '../../../src/infrastructure/api/signupBff'
import { SignupFailure } from '../../../src/domain/entities/SignupOutcome'
import { MalformedAnswer } from '../../../src/infrastructure/api/mappers'

afterEach(() => rs.unstubAllGlobals())
const clientThatThrows = (error: unknown): ApiClient => ({ get: () => Promise.reject(error), post: () => Promise.reject(error), put: rs.fn(), patch: rs.fn(), delete: rs.fn() }) as unknown as ApiClient

describe('signupBff error handling', () => {
  it('rethrows an abort untouched', async () => {
    const abort = new DOMException('x', 'AbortError')
    await expect(createSignupBff(clientThatThrows(abort)).startSession()).rejects.toBe(abort)
  })
  it('passes a SignupFailure through and turns a malformed answer into unexpected', async () => {
    const failure = new SignupFailure({ kind: 'timeout' })
    await expect(createSignupBff(clientThatThrows(failure)).startSession()).rejects.toBe(failure)
    await expect(createSignupBff(clientThatThrows(new MalformedAnswer('x'))).getStatus('s')).rejects.toMatchObject({ outcome: { kind: 'unexpected' } })
  })
  it('classifies an unknown throw', async () => {
    await expect(createSignupBff(clientThatThrows(new Error('boom'))).getStatus('s')).rejects.toMatchObject({ outcome: { kind: 'unexpected' } })
  })
  it('builds its own client by default (same origin, mfe signup)', async () => {
    createTestPlatform()
    rs.stubGlobal('fetch', async () => new Response(JSON.stringify({ status: 'failed' }), { status: 200, headers: { 'content-type': 'application/json' } }))
    expect(await createSignupBff().getStatus('s')).toEqual({ kind: 'failed' })
    expect(createApiClient).toBeDefined()
  })
})
