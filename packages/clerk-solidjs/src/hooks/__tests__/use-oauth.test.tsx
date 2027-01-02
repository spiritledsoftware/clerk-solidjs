import { ClerkRuntimeError } from '@clerk/shared/error';
import type {
  OAuthDeviceVerificationInfo,
  OAuthDeviceVerificationResult
} from '@clerk/shared/types';
import { cleanup } from '@solidjs/testing-library';
import { createSignal, flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useOAuthConsent } from '../use-oauth-consent';
import { useOAuthDeviceVerification } from '../use-oauth-device-verification';
import { createTestClerk, deferred, settle } from './test-utils';

const verificationInfo: OAuthDeviceVerificationInfo = {
  oauthApplicationName: 'TV App',
  oauthApplicationLogoUrl: null,
  clientId: 'client_device',
  scopes: [],
  status: 'pending',
  expiresAt: 1_800_000_000_000
} as unknown as OAuthDeviceVerificationInfo;

const approvedResult = {
  object: 'oauth_device_verification',
  status: 'approved'
} as OAuthDeviceVerificationResult;

// Ported from @clerk/shared's useOAuthDeviceVerification.spec.tsx.
describe('useOAuthDeviceVerification', () => {
  const lookupDeviceVerification = vi.fn(() =>
    Promise.resolve(verificationInfo)
  );
  const submitDeviceVerification = vi.fn(() => Promise.resolve(approvedResult));
  const setup = (status: 'ready' | 'loading' = 'ready') =>
    createTestClerk(
      {
        oauthApplication: { lookupDeviceVerification, submitDeviceVerification }
      },
      { status }
    );

  beforeEach(() => vi.clearAllMocks());
  afterEach(() => cleanup());

  it('looks up verification information once and stores it', async () => {
    const r = setup().renderHook(() => useOAuthDeviceVerification());
    await r.lookup({ userCode: 'bcdf ghjk' });
    flush();
    expect(lookupDeviceVerification).toHaveBeenCalledWith({
      userCode: 'BCDFGHJK'
    });
    expect(r.data()).toEqual(verificationInfo);
    expect(r.error()).toBeNull();
  });

  it('coalesces equivalent lookups and rejects a distinct one while pending', async () => {
    const pending = deferred<OAuthDeviceVerificationInfo>();
    lookupDeviceVerification.mockImplementationOnce(() => pending.promise);
    const r = setup().renderHook(() => useOAuthDeviceVerification());

    const first = r.lookup({ userCode: 'BCDF-GHJK' });
    expect(r.lookup({ userCode: 'bcdf ghjk' })).toBe(first);
    await expect(r.lookup({ userCode: 'JKLM-NPQR' })).rejects.toMatchObject({
      code: 'oauth_device_verification_lookup_in_progress'
    });
    flush();
    expect(r.isLoading()).toBe(true);
    expect(lookupDeviceVerification).toHaveBeenCalledOnce();

    pending.resolve(verificationInfo);
    await first;
    flush();
    expect(r.isLoading()).toBe(false);
    expect(r.data()).toEqual(verificationInfo);
  });

  it('rejects before Clerk loads and succeeds after', async () => {
    const t = setup('loading');
    const r = t.renderHook(() => useOAuthDeviceVerification());

    await expect(r.lookup({ userCode: 'BCDF-GHJK' })).rejects.toMatchObject({
      code: 'oauth_device_verification_not_ready'
    });
    await expect(r.approve({ userCode: 'BCDF-GHJK' })).rejects.toMatchObject({
      code: 'oauth_device_verification_not_ready'
    });
    flush();
    expect(r.isLoading()).toBe(false);
    expect(r.isSubmitting()).toBe(false);
    expect(r.error()).toBeNull();

    t.setStatus('ready');
    await r.lookup({ userCode: 'BCDF-GHJK' });
    flush();
    expect(r.data()).toEqual(verificationInfo);
  });

  it('rejects a conflicting decision while another is pending', async () => {
    const pending = deferred<OAuthDeviceVerificationResult>();
    submitDeviceVerification.mockImplementationOnce(() => pending.promise);
    const r = setup().renderHook(() => useOAuthDeviceVerification());

    const first = r.approve({ userCode: 'BCDF-GHJK' });
    expect(r.approve({ userCode: 'bcdf ghjk' })).toBe(first);
    await expect(r.deny({ userCode: 'BCDF-GHJK' })).rejects.toMatchObject({
      code: 'oauth_device_verification_submission_in_progress'
    });
    pending.resolve(approvedResult);
    await first;
    flush();
    expect(r.result()).toEqual(approvedResult);
  });

  it('reset clears state and ignores a pending response', async () => {
    const pending = deferred<OAuthDeviceVerificationInfo>();
    lookupDeviceVerification.mockImplementationOnce(() => pending.promise);
    const r = setup().renderHook(() => useOAuthDeviceVerification());

    const request = r.lookup({ userCode: 'BCDF-GHJK' });
    r.reset();
    pending.resolve(verificationInfo);
    await request;
    flush();
    expect(r.isLoading()).toBe(false);
    expect(r.data()).toBeUndefined();
    expect(r.error()).toBeNull();
  });

  it('reset clears pendingSubmit so a subsequent decision runs and ignores the stale in-flight submit', async () => {
    const deniedResult = {
      object: 'oauth_device_verification',
      status: 'denied'
    } as OAuthDeviceVerificationResult;
    const first = deferred<OAuthDeviceVerificationResult>();
    const second = deferred<OAuthDeviceVerificationResult>();
    submitDeviceVerification
      .mockImplementationOnce(() => first.promise)
      .mockImplementationOnce(() => second.promise);
    const r = setup().renderHook(() => useOAuthDeviceVerification());

    const req1 = r.approve({ userCode: 'BCDF-GHJK' });
    r.reset();
    flush();
    expect(r.isSubmitting()).toBe(false);

    const req2 = r.deny({ userCode: 'BCDF-GHJK' });
    flush();
    expect(r.isSubmitting()).toBe(true);
    expect(submitDeviceVerification).toHaveBeenCalledTimes(2);

    first.resolve(approvedResult);
    await req1;
    flush();
    expect(r.result()).toBeUndefined();
    expect(r.isSubmitting()).toBe(true);

    second.resolve(deniedResult);
    await req2;
    flush();
    expect(r.result()).toEqual(deniedResult);
    expect(r.isSubmitting()).toBe(false);
  });

  it('reset does not coalesce a repeated decision onto a stale in-flight submit and ignores stale rejections', async () => {
    const first = deferred<OAuthDeviceVerificationResult>();
    const second = deferred<OAuthDeviceVerificationResult>();
    submitDeviceVerification
      .mockImplementationOnce(() => first.promise)
      .mockImplementationOnce(() => second.promise);
    const r = setup().renderHook(() => useOAuthDeviceVerification());

    const req1 = r.approve({ userCode: 'BCDF-GHJK' });
    r.reset();

    const req2 = r.approve({ userCode: 'BCDF-GHJK' });
    expect(req2).not.toBe(req1);

    first.reject(new ClerkRuntimeError('stale failure', { code: 'stale' }));
    await expect(req1).rejects.toMatchObject({ code: 'stale' });
    flush();
    expect(r.error()).toBeNull();
    expect(r.isSubmitting()).toBe(true);

    second.resolve(approvedResult);
    await req2;
    flush();
    expect(r.result()).toEqual(approvedResult);
    expect(r.isSubmitting()).toBe(false);
  });
});

// Ported from @clerk/shared's useOAuthConsent.spec.tsx.
describe('useOAuthConsent', () => {
  const getConsentInfo = vi.fn(async () => ({ oauthApplicationName: 'App' }));
  const signedIn = { user: { id: 'user_1' } } as any;

  beforeEach(() => vi.clearAllMocks());
  afterEach(() => cleanup());

  it('does not fetch when oauthClientId is empty', async () => {
    const t = createTestClerk(
      { oauthApplication: { getConsentInfo } },
      { resources: signedIn, status: 'ready' }
    );
    const r = t.renderHook(() =>
      useOAuthConsent(() => ({ oauthClientId: '  ' }))
    );
    await settle();
    expect(getConsentInfo).not.toHaveBeenCalled();
    expect(r.isLoading()).toBe(false);
  });

  it('refetches when the client id changes, keeping previous data meanwhile', async () => {
    const next = deferred<any>();
    getConsentInfo
      .mockResolvedValueOnce({ oauthApplicationName: 'First' })
      .mockImplementationOnce(() => next.promise);
    const [clientId, setClientId] = createSignal('client_1');
    const t = createTestClerk(
      { oauthApplication: { getConsentInfo } },
      { resources: signedIn }
    );
    const r = t.renderHook(() =>
      useOAuthConsent(() => ({ oauthClientId: clientId() }))
    );
    await settle();

    setClientId('client_2');
    flush();
    expect(r.data()).toEqual({ oauthApplicationName: 'First' });
    expect(r.isFetching()).toBe(true);
    next.resolve({ oauthApplicationName: 'Second' });
    await settle();
    expect(r.data()).toEqual({ oauthApplicationName: 'Second' });
  });
});
