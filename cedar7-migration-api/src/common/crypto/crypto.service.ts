/**
 * AES-256-GCM encryption for credential storage.
 * Key is derived from APP_ENCRYPTION_KEY env var via SHA-256.
 * Storage format: base64(iv || authTag || ciphertext)
 */
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const ALGO = 'aes-256-gcm';
const IV_LEN = 12;
const TAG_LEN = 16;

@Injectable()
export class CryptoService {
  private readonly logger = new Logger(CryptoService.name);
  private readonly key: Buffer;

  constructor(configService: ConfigService) {
    const secret = configService.get<string>('APP_ENCRYPTION_KEY');
    if (!secret) {
      this.logger.warn('APP_ENCRYPTION_KEY not set — using insecure dev fallback');
    }
    this.key = createHash('sha256').update(secret ?? 'cedar7-dev-only-key').digest();
  }

  encrypt(plaintext: string): string {
    if (!plaintext) return '';
    const iv = randomBytes(IV_LEN);
    const cipher = createCipheriv(ALGO, this.key, iv);
    const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return Buffer.concat([iv, tag, ciphertext]).toString('base64');
  }

  decrypt(payload: string): string {
    if (!payload) return '';
    const buf = Buffer.from(payload, 'base64');
    const iv = buf.subarray(0, IV_LEN);
    const tag = buf.subarray(IV_LEN, IV_LEN + TAG_LEN);
    const ciphertext = buf.subarray(IV_LEN + TAG_LEN);
    const decipher = createDecipheriv(ALGO, this.key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  }
}
