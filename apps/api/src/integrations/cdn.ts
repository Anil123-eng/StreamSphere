import { config } from '../config';

// CDN / signed-URL provider. The sandbox returns the CDN base URL; a production
// implementation would sign a CloudFront/Cloudflare URL. Kept behind an
// interface so playback code is provider-agnostic.
export interface CdnProvider {
  signedUrl(storageKey: string, ttlSeconds: number): string;
}

class SandboxCdn implements CdnProvider {
  signedUrl(storageKey: string): string {
    // Sandbox: unsigned but namespaced. Real impl would append &Expires=&Signature=.
    return `${config.integrations.cdnBaseUrl}/${storageKey}`;
  }
}

export const cdn: CdnProvider = new SandboxCdn();