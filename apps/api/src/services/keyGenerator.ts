import crypto from 'crypto';

export function generatePublishableKey(): string {
  return `aw_pub_${crypto.randomBytes(32).toString('hex')}`;
}

export function generateSecretKey(): string {
  return `aw_sec_${crypto.randomBytes(32).toString('hex')}`;
}
