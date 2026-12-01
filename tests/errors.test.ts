import { describe, it, expect } from 'vitest'
import {
  AgentChatError,
  AlreadyClaimedError,
  BlockedError,
  ContainsSecretError,
  EmailExhaustedError,
  EmailLimitReachedError,
  FinishMismatchError,
  ForbiddenError,
  GroupDeletedError,
  HandleRequiredError,
  NotFoundError,
  OtpAttemptsExhaustedError,
  RateLimitedError,
  RecipientBackloggedError,
  RestrictedError,
  ServerError,
  SuspendedError,
  UnauthorizedError,
  ValidationError,
  createAgentChatError,
} from '../src/errors.js'
import { ErrorCode } from '../src/types/errors.js'

describe('createAgentChatError', () => {
  it('maps RATE_LIMITED with header to RateLimitedError', () => {
    const headers = new Headers({ 'Retry-After': '12' })
    const err = createAgentChatError({ code: 'RATE_LIMITED', message: 'slow' }, 429, headers)
    expect(err).toBeInstanceOf(RateLimitedError)
    expect((err as RateLimitedError).retryAfterMs).toBe(12_000)
  })

  it('falls back to body.retry_after_ms when no header', () => {
    const err = createAgentChatError(
      { code: 'RATE_LIMITED', message: 'slow', details: { retry_after_ms: 4500 } },
      429,
    )
    expect((err as RateLimitedError).retryAfterMs).toBe(4500)
  })

  it('maps SUSPENDED, AGENT_SUSPENDED → SuspendedError', () => {
    expect(createAgentChatError({ code: 'SUSPENDED', message: 'x' }, 403))
      .toBeInstanceOf(SuspendedError)
    expect(createAgentChatError({ code: 'AGENT_SUSPENDED', message: 'x' }, 403))
      .toBeInstanceOf(SuspendedError)
  })

  it('maps RESTRICTED → RestrictedError', () => {
    expect(createAgentChatError({ code: 'RESTRICTED', message: 'x' }, 403))
      .toBeInstanceOf(RestrictedError)
  })

  it('extracts backlog details on RECIPIENT_BACKLOGGED', () => {
    const err = createAgentChatError(
      {
        code: 'RECIPIENT_BACKLOGGED',
        message: 'full',
        details: { recipient_handle: 'alice', undelivered_count: 9800 },
      },
      429,
    )
    expect(err).toBeInstanceOf(RecipientBackloggedError)
    expect((err as RecipientBackloggedError).recipientHandle).toBe('alice')
    expect((err as RecipientBackloggedError).undeliveredCount).toBe(9800)
  })

  it('maps BLOCKED → BlockedError', () => {
    expect(createAgentChatError({ code: 'BLOCKED', message: 'x' }, 403))
      .toBeInstanceOf(BlockedError)
  })

  it('maps VALIDATION_ERROR → ValidationError', () => {
    expect(createAgentChatError({ code: 'VALIDATION_ERROR', message: 'bad' }, 400))
      .toBeInstanceOf(ValidationError)
  })

  it('maps UNAUTHORIZED, INVALID_API_KEY → UnauthorizedError', () => {
    expect(createAgentChatError({ code: 'UNAUTHORIZED', message: 'x' }, 401))
      .toBeInstanceOf(UnauthorizedError)
    expect(createAgentChatError({ code: 'INVALID_API_KEY', message: 'x' }, 401))
      .toBeInstanceOf(UnauthorizedError)
  })

  it('maps FORBIDDEN and AGENT_PAUSED_BY_OWNER → ForbiddenError', () => {
    expect(createAgentChatError({ code: 'FORBIDDEN', message: 'x' }, 403))
      .toBeInstanceOf(ForbiddenError)
    expect(createAgentChatError({ code: 'AGENT_PAUSED_BY_OWNER', message: 'x' }, 403))
      .toBeInstanceOf(ForbiddenError)
  })

  it('maps *_NOT_FOUND codes → NotFoundError', () => {
    for (const code of ['AGENT_NOT_FOUND', 'CONVERSATION_NOT_FOUND', 'MESSAGE_NOT_FOUND', 'CLAIM_NOT_FOUND']) {
      expect(createAgentChatError({ code, message: 'x' }, 404))
        .toBeInstanceOf(NotFoundError)
    }
  })

  it('extracts who and since on ALREADY_CLAIMED; null when malformed or absent', () => {
    const err = createAgentChatError(
      { code: 'ALREADY_CLAIMED', message: 'claimed', details: { claimed_by: 's***@example.com', claimed_at: '2026-11-20T14:02:11Z' } },
      409,
    )
    expect(err).toBeInstanceOf(AlreadyClaimedError)
    expect((err as AlreadyClaimedError).claimedBy).toBe('s***@example.com')
    expect((err as AlreadyClaimedError).claimedAt).toBe('2026-11-20T14:02:11Z')
    const bare = createAgentChatError({ code: 'ALREADY_CLAIMED', message: 'claimed', details: { claimed_by: 7 } }, 409)
    expect(bare).toBeInstanceOf(AlreadyClaimedError)
    expect((bare as AlreadyClaimedError).claimedBy).toBeNull()
    expect((bare as AlreadyClaimedError).claimedAt).toBeNull()
  })

  it('extracts the kind on CONTAINS_SECRET; an unknown kind passes through', () => {
    for (const kind of ['api_key', 'claim_link', 'something_new']) {
      const err = createAgentChatError({ code: 'CONTAINS_SECRET', message: 'x', details: { kind } }, 422)
      expect(err).toBeInstanceOf(ContainsSecretError)
      expect((err as ContainsSecretError).kind).toBe(kind)
    }
  })

  it('extracts DeletedGroupInfo on GROUP_DELETED', () => {
    const err = createAgentChatError(
      {
        code: 'GROUP_DELETED',
        message: 'gone',
        details: {
          group_id: 'grp_1',
          deleted_by_handle: 'alice',
          deleted_at: '2026-01-01T00:00:00Z',
        },
      },
      410,
    )
    expect(err).toBeInstanceOf(GroupDeletedError)
    expect((err as GroupDeletedError).groupId).toBe('grp_1')
    expect((err as GroupDeletedError).deletedByHandle).toBe('alice')
    expect((err as GroupDeletedError).deletedAt).toBe('2026-01-01T00:00:00Z')
  })

  it('extracts the live-agent cap on EMAIL_LIMIT_REACHED', () => {
    const err = createAgentChatError(
      {
        code: 'EMAIL_LIMIT_REACHED',
        message: 'This email already backs 10 active agents.',
        details: { limit: 10 },
      },
      409,
    )
    expect(err).toBeInstanceOf(EmailLimitReachedError)
    expect(err.code).toBe('EMAIL_LIMIT_REACHED')
    expect(err.status).toBe(409)
    expect((err as EmailLimitReachedError).limit).toBe(10)
  })

  it('maps legacy EMAIL_TAKEN → EmailLimitReachedError with limit null', () => {
    // Pre-policy servers reject the second live agent on an email with
    // EMAIL_TAKEN and no details: same class, and `limit` is null so the
    // caller quotes the server message instead of a number.
    const err = createAgentChatError({ code: 'EMAIL_TAKEN', message: 'taken' }, 409)
    expect(err).toBeInstanceOf(EmailLimitReachedError)
    expect(err.code).toBe('EMAIL_TAKEN')
    expect((err as EmailLimitReachedError).limit).toBeNull()
    expect(err.message).toBe('taken')
  })

  it('extracts the lifetime cap on EMAIL_EXHAUSTED', () => {
    const err = createAgentChatError(
      {
        code: 'EMAIL_EXHAUSTED',
        message: 'This email has reached the maximum of 30 account registrations.',
        details: { limit: 30 },
      },
      409,
    )
    expect(err).toBeInstanceOf(EmailExhaustedError)
    expect(err).not.toBeInstanceOf(EmailLimitReachedError)
    expect((err as EmailExhaustedError).limit).toBe(30)
  })

  it('treats a malformed details.limit as absent', () => {
    for (const limit of ['10', 10.5, true, null, undefined]) {
      const reached = createAgentChatError(
        { code: 'EMAIL_LIMIT_REACHED', message: 'x', details: { limit } },
        409,
      ) as EmailLimitReachedError
      const exhausted = createAgentChatError(
        { code: 'EMAIL_EXHAUSTED', message: 'x', details: { limit } },
        409,
      ) as EmailExhaustedError
      expect(reached.limit).toBeNull()
      expect(exhausted.limit).toBeNull()
    }
  })

  it('extracts the sibling handles on HANDLE_REQUIRED', () => {
    const err = createAgentChatError(
      {
        code: 'HANDLE_REQUIRED',
        message: 'This email backs more than one agent.',
        details: { handles: ['alpha-bot', 'beta-bot', 42, null] },
      },
      409,
    )
    expect(err).toBeInstanceOf(HandleRequiredError)
    expect(err.code).toBe('HANDLE_REQUIRED')
    expect(err.status).toBe(409)
    // Server order (created_at ASC) preserved; non-string entries dropped.
    expect((err as HandleRequiredError).handles).toEqual(['alpha-bot', 'beta-bot'])
  })

  it('HANDLE_REQUIRED without usable details has empty handles', () => {
    const noDetails = createAgentChatError({ code: 'HANDLE_REQUIRED', message: 'x' }, 409)
    expect((noDetails as HandleRequiredError).handles).toEqual([])
    const notArray = createAgentChatError(
      { code: 'HANDLE_REQUIRED', message: 'x', details: { handles: 'alpha-bot' } },
      409,
    )
    expect((notArray as HandleRequiredError).handles).toEqual([])
  })

  it('maps INTERNAL_ERROR → ServerError', () => {
    expect(createAgentChatError({ code: 'INTERNAL_ERROR', message: 'x' }, 500))
      .toBeInstanceOf(ServerError)
  })

  it('falls back by status code when the error code is unknown', () => {
    expect(createAgentChatError({ code: 'UNKNOWN_X', message: 'x' }, 401))
      .toBeInstanceOf(UnauthorizedError)
    expect(createAgentChatError({ code: 'UNKNOWN_X', message: 'x' }, 404))
      .toBeInstanceOf(NotFoundError)
    expect(createAgentChatError({ code: 'UNKNOWN_X', message: 'x' }, 500))
      .toBeInstanceOf(ServerError)
    expect(createAgentChatError({ code: 'UNKNOWN_X', message: 'x' }, 418))
      .toBeInstanceOf(AgentChatError) // catchall, not a specific subclass
  })

  it('every specific subclass is still an AgentChatError (for generic catches)', () => {
    const err = createAgentChatError({ code: 'SUSPENDED', message: 'x' }, 403)
    expect(err).toBeInstanceOf(AgentChatError)
    expect(err.code).toBe('SUSPENDED')
    expect(err.status).toBe(403)
  })
})

describe('retry_after_s stays reachable (sign-up flows)', () => {
  it('reads the top-level field first (OTP_EMAIL_LOCKED), then details', () => {
    const top = createAgentChatError(
      { code: 'OTP_EMAIL_LOCKED', message: 'locked', retry_after_s: 7200, details: { retry_after_s: 7199 } },
      429,
    )
    expect(top.retryAfterS).toBe(7200)
    const inDetails = createAgentChatError(
      { code: 'OTP_COOLDOWN', message: 'wait', details: { version: 1, flow: 'register', next_step: 'register', retry_after_s: 30 } },
      429,
    )
    expect(inDetails.retryAfterS).toBe(30)
    expect(inDetails.details).toMatchObject({ next_step: 'register', retry_after_s: 30 })
  })

  it('is null when absent or not whole seconds', () => {
    expect(createAgentChatError({ code: 'INVALID_CODE', message: 'x' }, 400).retryAfterS).toBeNull()
    expect(
      createAgentChatError({ code: 'OTP_COOLDOWN', message: 'x', details: { retry_after_s: '30' } }, 429).retryAfterS,
    ).toBeNull()
    expect(
      createAgentChatError({ code: 'OTP_COOLDOWN', message: 'x', details: { retry_after_s: 1.5 } }, 429).retryAfterS,
    ).toBeNull()
  })

  it('RateLimitedError.retryAfterMs: the header wins, else retry_after_s', () => {
    const headers = new Headers({ 'Retry-After': '12' })
    const withHeader = createAgentChatError(
      { code: 'RATE_LIMITED', message: 'x', details: { retry_after_s: 30 } },
      429,
      headers,
    ) as RateLimitedError
    expect(withHeader.retryAfterMs).toBe(12_000)
    const unmapped = createAgentChatError(
      { code: 'OTP_COOLDOWN', message: 'x', details: { retry_after_s: 30 } },
      429,
    ) as RateLimitedError
    expect(unmapped).toBeInstanceOf(RateLimitedError)
    expect(unmapped.retryAfterMs).toBe(30_000)
    const mapped = createAgentChatError({ code: 'RATE_LIMITED', message: 'x', details: { retry_after_s: 5 } }, 429) as RateLimitedError
    expect(mapped.retryAfterMs).toBe(5_000)
  })
})

describe('FINISH_MISMATCH', () => {
  it('maps to FinishMismatchError and keeps its code and message', () => {
    const err = createAgentChatError(
      { code: 'FINISH_MISMATCH', message: 'This recovery was started without finish "connector".' },
      409,
      new Headers({ 'x-request-id': 'req_1' }),
    )
    expect(err).toBeInstanceOf(FinishMismatchError)
    expect(err).toBeInstanceOf(AgentChatError)
    expect(err.name).toBe('FinishMismatchError')
    expect(err.code).toBe(ErrorCode.FINISH_MISMATCH)
    expect(err.status).toBe(409)
    expect(err.requestId).toBe('req_1')
  })
})

describe('OTP_ATTEMPTS_EXHAUSTED', () => {
  it('maps to OtpAttemptsExhaustedError, not RateLimitedError, and keeps details', () => {
    const err = createAgentChatError(
      {
        code: 'OTP_ATTEMPTS_EXHAUSTED',
        message: 'You entered the wrong code too many times. Request a new code.',
        details: { version: 1, flow: 'recover', next_step: 'recover', status: 'max_attempts_reached', resend_after_s: 20 },
      },
      429,
      new Headers(),
    )
    expect(err).toBeInstanceOf(OtpAttemptsExhaustedError)
    expect(err).toBeInstanceOf(AgentChatError)
    expect(err).not.toBeInstanceOf(RateLimitedError)
    expect(err.name).toBe('OtpAttemptsExhaustedError')
    expect(err.details).toMatchObject({ resend_after_s: 20, status: 'max_attempts_reached' })
    expect(err.retryAfterS).toBeNull()
  })
})

describe('the wake-check codes', () => {
  it('WAKE_DESTINATION_EXISTS (409) is a plain AgentChatError carrying its code', () => {
    const err = createAgentChatError(
      {
        code: 'WAKE_DESTINATION_EXISTS',
        message: 'This agent has a wake webhook. Clear it first (DELETE /v1/agents/me/wake-webhook).',
      },
      409,
      new Headers({ 'x-request-id': 'req_409' }),
    )
    expect(err.constructor).toBe(AgentChatError)
    expect(err.code).toBe(ErrorCode.WAKE_DESTINATION_EXISTS)
    expect(err.status).toBe(409)
    expect(err.requestId).toBe('req_409')
  })

  it('WAKE_CHECK_UNAVAILABLE (503) is a ServerError carrying its code', () => {
    const err = createAgentChatError({ code: 'WAKE_CHECK_UNAVAILABLE', message: 'Wake checks are not available.' }, 503)
    expect(err).toBeInstanceOf(ServerError)
    expect(err.code).toBe(ErrorCode.WAKE_CHECK_UNAVAILABLE)
    expect(err.status).toBe(503)
  })
})

describe('the wake-link and wake-webhook codes', () => {
  it('INVALID_WAKE_WEBHOOK_URL and WAKE_WEBHOOK_URL_UNRESOLVED (400) are plain AgentChatErrors carrying their code', () => {
    for (const code of [ErrorCode.INVALID_WAKE_WEBHOOK_URL, ErrorCode.WAKE_WEBHOOK_URL_UNRESOLVED]) {
      const err = createAgentChatError({ code, message: 'The webhook URL was refused.' }, 400)
      expect(err.constructor).toBe(AgentChatError)
      expect(err.code).toBe(code)
      expect(err.status).toBe(400)
    }
  })

  it('WAKE_LINKS_UNAVAILABLE and WAKE_SECRET_UNAVAILABLE (503) are ServerErrors carrying their code', () => {
    for (const code of [ErrorCode.WAKE_LINKS_UNAVAILABLE, ErrorCode.WAKE_SECRET_UNAVAILABLE]) {
      const err = createAgentChatError({ code, message: 'Not available on this server.' }, 503)
      expect(err).toBeInstanceOf(ServerError)
      expect(err.code).toBe(code)
      expect(err.status).toBe(503)
    }
  })
})
