import { cleanup, render, screen, waitFor } from '@solidjs/testing-library';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuth } from '../../hooks/use-auth';
import { CheckoutButton } from '../checkout-button';

vi.mock('../../hooks/use-auth', () => ({
  useAuth: vi.fn()
}));

const mockOpenCheckout = vi.fn();

const mockClerk = {
  __internal_openCheckout: mockOpenCheckout
};

vi.mock('../with-clerk', () => {
  return {
    withClerk: (Component: any) => (props: any) => {
      return <Component {...props} clerk={() => mockClerk} />;
    }
  };
});

const mockAuth = (userId: string | null, orgId: string | null) =>
  (useAuth as any).mockReturnValue({
    userId: () => userId,
    orgId: () => orgId
  });

describe('<CheckoutButton/>', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  describe('Authentication Validation', () => {
    it('throws error when rendered without authenticated user', () => {
      mockAuth(null, null);
      expect(() => render(() => <CheckoutButton planId="test_plan" />)).toThrow(
        'Ensure that `<CheckoutButton />` is rendered only when the user is signed in (wrap with `<Show when="signed-in">` or guard with `useAuth()`).'
      );
    });

    it('throws error when using org subscriber type without active organization', () => {
      mockAuth('user_123', null);
      expect(() =>
        render(() => <CheckoutButton planId="test_plan" for="organization" />)
      ).toThrow(
        'Wrap `<CheckoutButton for="organization" />` with a check for an active organization. Retrieve `orgId` from `useAuth()` and confirm it is defined.'
      );
    });
  });

  describe('Event Handling', () => {
    beforeEach(() => {
      mockAuth('user_123', null);
    });

    it('executes child onClick handler before opening checkout', async () => {
      const order: string[] = [];
      mockOpenCheckout.mockImplementation(() => order.push('checkout'));

      render(() => (
        <CheckoutButton planId="test_plan">
          <button onClick={() => order.push('child')}>Custom Button</button>
        </CheckoutButton>
      ));
      await userEvent.click(screen.getByText('Custom Button'));

      await waitFor(() => {
        expect(order).toEqual(['child', 'checkout']);
        expect(mockOpenCheckout).toHaveBeenCalledWith(
          expect.objectContaining({ planId: 'test_plan' })
        );
      });
    });
  });
});
