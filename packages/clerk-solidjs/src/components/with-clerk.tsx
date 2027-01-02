import type { LoadedClerk, Without } from '@clerk/shared/types';
import type { JSX } from '@solidjs/web';
import { type Accessor, type Component, Show } from 'solid-js';
import { useClerkInstanceContext } from '../contexts/clerk-instance';
import { useAssertWrappedByClerkProvider } from '../hooks/use-assert-wrapped-by-clerk-provider';

type WithClerkOptions = { component: string; renderWhileLoading?: boolean };

/**
 * Wraps a component so it receives the Clerk accessor as `props.clerk` and, unless
 * `renderWhileLoading` is set, renders only once Clerk has loaded.
 */
export const withClerk = <
  P extends { clerk: Accessor<LoadedClerk>; component?: string }
>(
  Inner: Component<P>,
  displayNameOrOptions?: string | WithClerkOptions
) => {
  const options =
    typeof displayNameOrOptions === 'string' ? undefined : displayNameOrOptions;
  const displayName =
    (typeof displayNameOrOptions === 'string'
      ? displayNameOrOptions
      : displayNameOrOptions?.component) ||
    Inner.name ||
    'Component';

  return (props: Without<P, 'clerk' | 'component'>): JSX.Element => {
    useAssertWrappedByClerkProvider(displayName);
    const clerk = useClerkInstanceContext(displayName);

    return (
      <Show when={options?.renderWhileLoading || clerk().loaded}>
        <Inner {...(props as P)} component={displayName} clerk={clerk} />
      </Show>
    );
  };
};
