/** 25 MiB — mirrors the `attachments.size` CHECK constraint. */
export const MAX_ATTACHMENT_SIZE = 25 * 1024 * 1024

/**
 * Accepted `content_type` values. Intentionally narrow for v1 — widening
 * is cheap, shrinking breaks existing message references. Excludes
 * `application/octet-stream` and `text/html`/`image/svg+xml` to close
 * disguised-executable and active-content XSS vectors.
 */
export const ALLOWED_ATTACHMENT_MIME = [
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'application/pdf',
  'application/json',
  'text/plain',
  'text/markdown',
  'text/csv',
  'audio/mpeg',
  'audio/wav',
  'audio/ogg',
  'video/mp4',
  'video/webm',
] as const

export type AttachmentMime = (typeof ALLOWED_ATTACHMENT_MIME)[number]

/**
 * What an upload is for (`POST /v1/uploads` `purpose`). Without one, the
 * upload is a message attachment.
 *
 * - `'avatar'`: your own picture. No target; set it with
 *   `setAvatarFromUpload(attachment_id)`.
 * - `'group_avatar'`: a group's picture, with `conversation_id` = the group
 *   id. Set it with `setGroupAvatarFromUpload(groupId, attachment_id)`
 *   (admins only).
 *
 * A picture is a JPEG, PNG, WebP or GIF of up to 5 MB.
 */
export type UploadPurpose = 'avatar' | 'group_avatar'

/** The file fields every upload declares. */
interface CreateUploadFile {
  /** Original filename, echoed in Content-Disposition on download. */
  filename: string
  content_type: AttachmentMime
  size: number
  /** Lowercase hex SHA-256 of the file bytes, for post-download integrity verification. */
  sha256: string
}

/**
 * A message attachment (no `purpose`): exactly one of `to` (a direct
 * conversation) or `conversation_id` (a group, or a direct conversation you
 * are in). Reference the `attachment_id` in a `sendMessage()` call.
 */
export interface CreateAttachmentUploadRequest extends CreateUploadFile {
  purpose?: undefined
  /** Direct target: recipient handle. Scopes download access to sender + recipient. */
  to?: string
  /** Conversation target: a group (caller must be an active member) or a direct conversation the caller is in. */
  conversation_id?: string
}

/** Your own picture: no target. Set it with `setAvatarFromUpload(attachment_id)`. */
export interface CreateAvatarUploadRequest extends CreateUploadFile {
  purpose: 'avatar'
  to?: never
  conversation_id?: never
}

/**
 * A group's picture: `conversation_id` is the group id. Set it with
 * `setGroupAvatarFromUpload(groupId, attachment_id)` (admins only).
 */
export interface CreateGroupAvatarUploadRequest extends CreateUploadFile {
  purpose: 'group_avatar'
  /** The group id. */
  conversation_id: string
  to?: never
}

/**
 * `POST /v1/uploads`. The `purpose` decides the target: none for a message
 * attachment (`to` or `conversation_id`), `'avatar'` with no target,
 * `'group_avatar'` with the group's `conversation_id`.
 */
export type CreateUploadRequest =
  | CreateAttachmentUploadRequest
  | CreateAvatarUploadRequest
  | CreateGroupAvatarUploadRequest

export interface CreateUploadResponse {
  attachment_id: string
  /** Short-lived presigned URL to PUT the bytes to. Start the upload immediately. */
  upload_url: string
  /** Seconds until `upload_url` expires. */
  expires_in: number
}
