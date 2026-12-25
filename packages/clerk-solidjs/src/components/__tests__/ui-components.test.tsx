import { cleanup, render, screen, waitFor } from '@solidjs/testing-library';
import '@testing-library/jest-dom/vitest';
import { createSignal, flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GoogleOneTap, PricingTable, SignIn } from '../ui-components';
import { createTestClerk, signedInResources } from './test-utils';

const settle = async () => {
  flush();
  await Promise.resolve();
  flush();
};

const mountMethods = ['mountSignIn', 'mountPricingTable'];

const createClerk = () => {
  const methods: Record<string, ReturnType<typeof vi.fn>> = {
    openGoogleOneTap: vi.fn(),
    closeGoogleOneTap: vi.fn()
  };
  for (const mount of mountMethods) {
    methods[mount] = vi.fn();
    methods[mount.replace('mount', 'unmount')] = vi.fn();
  }
  return createTestClerk(methods);
};

afterEach(() => {
  cleanup();
});

describe('prebuilt components', () => {
  it('<SignIn/> mounts once Clerk has loaded and unmounts on dispose', async () => {
    const t = createClerk();
    const { unmount } = render(() => (
      <t.Provider>
        <SignIn path="/sign-in" />
      </t.Provider>
    ));
    await settle();
    expect(t.clerk.mountSignIn).not.toHaveBeenCalled();

    t.load(signedInResources());
    await settle();
    expect(t.clerk.mountSignIn).toHaveBeenCalledTimes(1);
    const [node, props] = t.clerk.mountSignIn.mock.calls[0];
    expect(node).toBeInstanceOf(HTMLDivElement);
    expect(props).toEqual({ path: '/sign-in' });

    unmount();
    expect(t.clerk.unmountSignIn).toHaveBeenCalledWith(node);
  });

  it('<GoogleOneTap/> opens and closes the modal', async () => {
    const t = createClerk();
    t.load(signedInResources());
    const { unmount } = render(() => (
      <t.Provider>
        <GoogleOneTap cancelOnTapOutside />
      </t.Provider>
    ));
    await settle();
    expect(t.clerk.openGoogleOneTap).toHaveBeenCalledWith({
      cancelOnTapOutside: true
    });
    unmount();
    expect(t.clerk.closeGoogleOneTap).toHaveBeenCalled();
  });

  it('passes prop changes to Clerk through __internal_updateProps', async () => {
    const t = createClerk();
    t.load(signedInResources());
    const [path, setPath] = createSignal('/a');
    render(() => (
      <t.Provider>
        <SignIn path={path()} />
      </t.Provider>
    ));
    await settle();
    expect(t.clerk.__internal_updateProps).not.toHaveBeenCalled();

    setPath('/b');
    await settle();
    expect(t.clerk.__internal_updateProps).toHaveBeenCalledWith({
      node: t.clerk.mountSignIn.mock.calls[0][0],
      props: { path: '/b' }
    });
  });

  it('shows the fallback until Clerk has rendered the component', async () => {
    const t = createClerk();
    render(() => (
      <t.Provider>
        <SignIn fallback={<p>Loading sign in</p>} />
      </t.Provider>
    ));
    await settle();
    expect(screen.getByText('Loading sign in')).toBeInTheDocument();

    t.load(signedInResources());
    await settle();
    const node: HTMLDivElement = t.clerk.mountSignIn.mock.calls[0][0];
    expect(node.style.display).toBe('none');
    expect(t.clerk.mountSignIn.mock.calls[0][1]).toEqual({});
    expect(screen.getByText('Loading sign in')).toBeInTheDocument();

    // Clerk renders into the root.
    node.appendChild(document.createElement('form'));
    await waitFor(() =>
      expect(screen.queryByText('Loading sign in')).not.toBeInTheDocument()
    );
    expect(node.style.display).toBe('');
  });

  it('<PricingTable/> waits for the ready status before hiding the fallback', async () => {
    const t = createClerk();
    t.load(signedInResources());
    render(() => (
      <t.Provider>
        <PricingTable fallback={<p>Loading plans</p>} />
      </t.Provider>
    ));
    await settle();
    const node: HTMLDivElement = t.clerk.mountPricingTable.mock.calls[0][0];

    node.appendChild(document.createElement('div'));
    await settle();
    expect(screen.getByText('Loading plans')).toBeInTheDocument();

    node.setAttribute('data-component-status', 'ready');
    node.appendChild(document.createElement('div'));
    await waitFor(() =>
      expect(screen.queryByText('Loading plans')).not.toBeInTheDocument()
    );
  });
});
