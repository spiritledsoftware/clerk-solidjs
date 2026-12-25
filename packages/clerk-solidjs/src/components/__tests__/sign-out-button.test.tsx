import { cleanup, render, screen, waitFor } from '@solidjs/testing-library';
import userEvent from '@testing-library/user-event';

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SignOutButton } from '../sign-out-button';

const mockSignOut = vi.fn();

const mockClerk = {
  signOut: mockSignOut
} as any;

vi.mock('../with-clerk', () => {
  return {
    withClerk: (Component: any) => (props: any) => {
      return <Component {...props} clerk={() => mockClerk} />;
    }
  };
});

const url = 'https://www.clerk.com';

describe('<SignOutButton />', () => {
  beforeEach(() => {
    cleanup();
    mockSignOut.mockReset();
  });

  it('handles redirectUrl prop', async () => {
    render(() => <SignOutButton redirectUrl={url} />);
    await userEvent.click(screen.getByText('Sign out'));
    await waitFor(() => {
      expect(mockSignOut).toHaveBeenCalledWith({ redirectUrl: url });
    });
  });

  it('handles sessionId prop', async () => {
    render(() => (
      <SignOutButton sessionId="sess_1yDceUR8SIKtQ0gIOO8fNsW7nhe" />
    ));
    await userEvent.click(screen.getByText('Sign out'));
    await waitFor(() => {
      expect(mockSignOut).toHaveBeenCalledWith({
        redirectUrl: '/',
        sessionId: 'sess_1yDceUR8SIKtQ0gIOO8fNsW7nhe'
      });
    });
  });

  it('handles signOutOptions prop', async () => {
    render(() => (
      <SignOutButton
        signOutOptions={{
          redirectUrl: url,
          sessionId: 'sess_1yDceUR8SIKtQ0gIOO8fNsW7nhe'
        }}
      />
    ));
    await userEvent.click(screen.getByText('Sign out'));
    await waitFor(() => {
      expect(mockSignOut).toHaveBeenCalledWith({
        redirectUrl: url,
        sessionId: 'sess_1yDceUR8SIKtQ0gIOO8fNsW7nhe'
      });
    });
  });
});
