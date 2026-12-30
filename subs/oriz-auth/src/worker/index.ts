// Worker entry (`@chirag127/oriz-auth/worker`): framework-free, uses only fetch and WebCrypto.

export {
  buildSignInEmail,
  createEmailLinkHandler,
  type EmailLinkEnv,
  type EmailLinkErrorCode,
  type EmailLinkHandlerOptions,
  identityToolkitSendOobCodeUrl,
  parseAllowedOrigins,
  RESEND_EMAILS_URL,
  TURNSTILE_VERIFY_URL,
} from './email-link.js';
export { base64UrlDecode, base64UrlEncode } from './encoding.js';
export {
  type AccessTokenOptions,
  GOOGLE_CLOUD_PLATFORM_SCOPE,
  GOOGLE_TOKEN_URL,
  GoogleTokenError,
  GoogleTokenProvider,
  parseServiceAccount,
  type ServiceAccount,
} from './google-token.js';
export { importPrivateKeyPem, signJwtRS256 } from './jwt.js';
export {
  DEFAULT_EMAIL_LIMIT,
  DEFAULT_IP_LIMIT,
  MemoryRateLimiter,
  type RateLimitBinding,
} from './rate-limit.js';
export {
  clearIdTokenKeyCache,
  IdTokenError,
  type IdTokenErrorCode,
  SECURETOKEN_JWKS_URL,
  type VerifiedIdToken,
  verifyFirebaseIdToken,
} from './verify-id-token.js';
