import { describe, expectTypeOf, it } from 'vitest'
import { AgentChatClient, type CreateUploadRequest, type UploadPurpose } from '../src/index.js'

// Type-level only (vitest typecheck): which target goes with which upload
// purpose, and what the picture-from-upload calls answer. Nothing here runs.

const file = { filename: 'f.png', content_type: 'image/png', size: 1, sha256: 'a' } as const

describe('createUpload: the purpose decides the target', () => {
  it('accepts the three shapes', () => {
    expectTypeOf({ to: '@alice', ...file }).toMatchTypeOf<CreateUploadRequest>()
    expectTypeOf({ conversation_id: 'grp_1', ...file }).toMatchTypeOf<CreateUploadRequest>()
    expectTypeOf({ purpose: 'avatar' as const, ...file }).toMatchTypeOf<CreateUploadRequest>()
    expectTypeOf({ purpose: 'group_avatar' as const, conversation_id: 'grp_1', ...file }).toMatchTypeOf<CreateUploadRequest>()
    expectTypeOf<UploadPurpose>().toEqualTypeOf<'avatar' | 'group_avatar'>()
  })

  it('refuses a target that does not go with the purpose', () => {
    const client = {} as AgentChatClient
    // @ts-expect-error: your own picture has no target
    void client.createUpload({ purpose: 'avatar', to: '@alice', ...file })
    // @ts-expect-error: your own picture has no target
    void client.createUpload({ purpose: 'avatar', conversation_id: 'grp_1', ...file })
    // @ts-expect-error: a group's picture names the group
    void client.createUpload({ purpose: 'group_avatar', ...file })
    // @ts-expect-error: a group's picture names the group, not a recipient
    void client.createUpload({ purpose: 'group_avatar', conversation_id: 'grp_1', to: '@alice', ...file })
    // @ts-expect-error: no other purpose
    void client.createUpload({ purpose: 'banner', ...file })
  })
})

describe('the picture-from-upload calls answer as setAvatar / setGroupAvatar', () => {
  it('same resolved type', () => {
    type Picture = Awaited<ReturnType<AgentChatClient['setAvatar']>>
    expectTypeOf<Awaited<ReturnType<AgentChatClient['setAvatarFromUpload']>>>().toEqualTypeOf<Picture>()
    expectTypeOf<Awaited<ReturnType<AgentChatClient['setGroupAvatarFromUpload']>>>().toEqualTypeOf<
      Awaited<ReturnType<AgentChatClient['setGroupAvatar']>>
    >()
    expectTypeOf<AgentChatClient['setAvatarFromUpload']>().parameters.toEqualTypeOf<
      [attachmentId: string, opts?: Parameters<AgentChatClient['removeAvatar']>[1]]
    >()
  })
})
