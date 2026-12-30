import { type Platform, platform } from '../state/platform.ts';

/** Konsta theme of this device; fixed for the session. */
export const usePlatform = (): Platform => platform;
