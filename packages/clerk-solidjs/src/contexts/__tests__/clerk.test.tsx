import { cleanup, render } from '@solidjs/testing-library';
import { createSignal, flush } from 'solid-js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { IsomorphicClerk } from '../../isomorphic-clerk';
import { ClerkProvider } from '../clerk';

vi.mock('../../isomorphic-clerk', () => {
  let instance: any;
  class IsomorphicClerk {
    status = 'loading';
    on = vi.fn();
    off = vi.fn();
    addListener = vi.fn(() => () => {});
    __internal_updateProps = vi.fn().mockResolvedValue(undefined);
    static getOrCreateInstance() {
      instance ??= new IsomorphicClerk();
      return instance;
    }
    static clearInstance() {
      instance = undefined;
    }
  }
  return { IsomorphicClerk };
});

describe('ClerkProvider', () => {
  describe('prop updates', () => {
    const pk = 'pk_test_Y2xlcmsuY2xlcmsuZGV2JA';

    it('pushes appearance and localization changes to Clerk, and nothing else', () => {
      const [appearance, setAppearance] = createSignal<any>({});
      const [localization, setLocalization] = createSignal<any>({});
      const [signInUrl, setSignInUrl] = createSignal('/sign-in');
      render(() => (
        <ClerkProvider
          publishableKey={pk}
          appearance={appearance()}
          localization={localization()}
          signInUrl={signInUrl()}
        >
          <div />
        </ClerkProvider>
      ));
      flush();
      const clerk = IsomorphicClerk.getOrCreateInstance({} as any) as any;
      const updateProps = clerk.__internal_updateProps as ReturnType<
        typeof vi.fn
      >;
      updateProps.mockClear();

      setSignInUrl('/other-sign-in');
      flush();
      expect(updateProps).not.toHaveBeenCalled();

      const nextAppearance = { variables: { colorPrimary: 'red' } };
      setAppearance(nextAppearance);
      flush();
      expect(updateProps).toHaveBeenCalledTimes(1);
      expect(updateProps).toHaveBeenLastCalledWith({
        appearance: nextAppearance
      });

      const nextLocalization = { signIn: { start: { title: 'Hi' } } };
      setLocalization(nextLocalization);
      flush();
      expect(updateProps).toHaveBeenCalledTimes(2);
      expect(updateProps.mock.calls[1][0].options).toMatchObject({
        localization: nextLocalization,
        signInUrl: '/other-sign-in'
      });

      cleanup();
    });
  });

  describe('duplicate detection', () => {
    const pk = 'pk_test_Y2xlcmsuY2xlcmsuZGV2JA';
    const originalError = console.error;

    beforeAll(() => {
      console.error = vi.fn();
    });

    afterAll(() => {
      console.error = originalError;
    });

    it('throws when a ClerkProvider is nested inside another ClerkProvider', () => {
      expect(() =>
        render(() => (
          <ClerkProvider publishableKey={pk}>
            <ClerkProvider publishableKey={pk}>
              <div />
            </ClerkProvider>
          </ClerkProvider>
        ))
      ).toThrow(/multiple <ClerkProvider>/);
    });

    it('does not throw when a second render root mounts while the first is still mounted', () => {
      const first = render(() => (
        <ClerkProvider publishableKey={pk}>
          <div />
        </ClerkProvider>
      ));
      expect(() =>
        render(() => (
          <ClerkProvider publishableKey={pk}>
            <div />
          </ClerkProvider>
        ))
      ).not.toThrow();
      first.unmount();
    });
  });
});
