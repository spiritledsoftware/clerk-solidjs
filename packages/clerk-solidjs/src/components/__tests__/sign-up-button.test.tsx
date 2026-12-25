import { cleanup, render, screen, waitFor } from '@solidjs/testing-library';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SignUpButton } from '../sign-up-button';

const mockRedirectToSignUp = vi.fn();
const mockOpenSignUp = vi.fn();

const mockClerk = {
  redirectToSignUp: mockRedirectToSignUp,
  openSignUp: mockOpenSignUp
} as any;

vi.mock('../with-clerk', () => {
  return {
    withClerk: (Component: any) => (props: any) => {
      return <Component {...props} clerk={() => mockClerk} />;
    }
  };
});

const url = 'https://www.clerk.com';

describe('<SignUpButton/>', () => {
  beforeEach(() => {
    cleanup();
    mockRedirectToSignUp.mockReset();
    mockOpenSignUp.mockReset();
  });

  it('opens the sign-up modal with appearance and unsafeMetadata', async () => {
    const appearance = { elements: { rootBox: 'test' } };
    const unsafeMetadata = { plan: 'pro' };
    render(() => (
      <SignUpButton
        mode="modal"
        appearance={appearance}
        unsafeMetadata={unsafeMetadata}
        fallbackRedirectUrl={url}
        oauthFlow="popup"
      />
    ));
    await userEvent.click(screen.getByText('Sign up'));
    expect(mockOpenSignUp).toHaveBeenCalledWith(
      expect.objectContaining({
        appearance,
        unsafeMetadata,
        fallbackRedirectUrl: url,
        oauthFlow: 'popup'
      })
    );
    expect(mockRedirectToSignUp).not.toHaveBeenCalled();
  });

  it('does not pass unsafeMetadata or appearance to the child element', () => {
    const { container } = render(() => (
      <SignUpButton
        mode="modal"
        appearance={{ elements: { rootBox: 'test' } }}
        unsafeMetadata={{ plan: 'pro' }}
      >
        <button type="button">Sign up</button>
      </SignUpButton>
    ));
    const button = container.querySelector('button');
    expect(button?.hasAttribute('appearance')).toBe(false);
    expect(button?.hasAttribute('unsafeMetadata')).toBe(false);
  });

  it('handles forceRedirectUrl prop', async () => {
    render(() => <SignUpButton forceRedirectUrl={url} />);
    const btn = screen.getByText('Sign up');
    await userEvent.click(btn);
    await waitFor(() => {
      expect(mockRedirectToSignUp).toHaveBeenCalledWith({
        forceRedirectUrl: url,
        signUpForceRedirectUrl: url
      });
    });
  });

  it('handles fallbackRedirectUrl prop', async () => {
    render(() => <SignUpButton fallbackRedirectUrl={url} />);
    const btn = screen.getByText('Sign up');
    await userEvent.click(btn);
    await waitFor(() => {
      expect(mockRedirectToSignUp).toHaveBeenCalledWith({
        fallbackRedirectUrl: url,
        signUpFallbackRedirectUrl: url
      });
    });
  });
});
