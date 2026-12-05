import * as jwt from 'jsonwebtoken';
import { Role } from '@streamsphere/db';
import { config } from '../config';

export interface AccessClaims {
  sub: string; // user id
  email: string;
  role: Role;
}

export interface RefreshClaims {
  sub: string;
  tv: number; // token version (for revocation)
}

export function signAccessToken(claims: AccessClaims): string {
  return jwt.sign(claims, config.jwt.accessSecret, { expiresIn: config.jwt.accessTtl as any });
}

export function signRefreshToken(claims: RefreshClaims): string {
  return jwt.sign(claims, config.jwt.refreshSecret, { expiresIn: config.jwt.refreshTtl as any });
}

export function verifyAccessToken(token: string): AccessClaims {
  return jwt.verify(token, config.jwt.accessSecret) as AccessClaims;
}

export function verifyRefreshToken(token: string): RefreshClaims {
  return jwt.verify(token, config.jwt.refreshSecret) as RefreshClaims;
}

// Short-lived signed playback token. `sub` = session id (== jti), `cid` content,
// `uid` user. Verified independently of the access token on the media path.
export interface PlaybackClaims {
  sub: string; // playback session id
  uid: string;
  cid: string;
}

export function signPlaybackToken(claims: PlaybackClaims): string {
  return jwt.sign(claims, config.playback.signingSecret, {
    expiresIn: config.playback.tokenTtlSeconds,
    jwtid: claims.sub,
  } as any);
}

export function verifyPlaybackToken(token: string): PlaybackClaims {
  return jwt.verify(token, config.playback.signingSecret) as PlaybackClaims;
}