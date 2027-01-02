import { inBrowser } from '@clerk/shared/browser';
import { clerkEvents, createClerkEventBus } from '@clerk/shared/clerkEventBus';
import {
  ALLOWED_PROTOCOLS,
  windowNavigate
} from '@clerk/shared/internal/clerk-js/windowNavigate';
import {
  loadClerkJSScript,
  loadClerkUIScript
} from '@clerk/shared/loadClerkJsScript';
import type { ModuleManager } from '@clerk/shared/moduleManager';
import type {
  __internal_AttemptToEnableEnvironmentSettingParams,
  __internal_AttemptToEnableEnvironmentSettingResult,
  __internal_CheckoutProps,
  __internal_EnableOrganizationsPromptProps,
  __internal_PlanDetailsProps,
  __internal_SubscriptionDetailsProps,
  __internal_UserVerificationModalProps,
  APIKeysNamespace,
  APIKeysProps,
  AuthenticateWithBaseParams,
  AuthenticateWithCoinbaseWalletParams,
  AuthenticateWithGoogleOneTapParams,
  AuthenticateWithMetamaskParams,
  AuthenticateWithOKXWalletParams,
  AuthenticateWithSolanaParams,
  BillingNamespace,
  Clerk,
  ClerkAuthenticateWithWeb3Params,
  ClerkOptions,
  ClerkStatus,
  ClientResource,
  ConfigureSSOProps,
  CreateOrganizationParams,
  CreateOrganizationProps,
  DomainOrProxyUrl,
  GoogleOneTapProps,
  HandleEmailLinkVerificationParams,
  HandleOAuthCallbackParams,
  InviteMembersModalProps,
  JoinWaitlistParams,
  ListenerCallback,
  ListenerOptions,
  LoadedClerk,
  OAuthApplicationNamespace,
  OAuthConsentProps,
  OAuthDeviceVerificationProps,
  OrganizationListProps,
  OrganizationProfileProps,
  OrganizationResource,
  OrganizationSwitcherProps,
  PricingTableProps,
  ProtectAssertion,
  ProtectCheckFlow,
  RedirectOptions,
  Resources,
  ResumeAfterProtectCheckParams,
  SetActiveParams,
  SignInProps,
  SignInRedirectOptions,
  SignInResource,
  SignUpProps,
  SignUpRedirectOptions,
  SignUpResource,
  State,
  TaskChooseOrganizationProps,
  TaskResetPasswordProps,
  TaskSetupMFAProps,
  TasksRedirectOptions,
  UnsubscribeCallback,
  UserAvatarProps,
  UserButtonProps,
  UserProfileProps,
  WaitlistProps,
  WaitlistResource,
  Without
} from '@clerk/shared/types';
import type { ClerkUIConstructor } from '@clerk/shared/ui';
import { handleValueOrFn } from '@clerk/shared/utils';

import { errorThrower } from './errors/error-thrower';
import { unsupportedNonBrowserDomainOrProxyUrlFunction } from './errors/messages';
import { StateProxy } from './state-proxy';
import type {
  BrowserClerk,
  BrowserClerkConstructor,
  ClerkProp,
  HeadlessBrowserClerk,
  HeadlessBrowserClerkConstructor,
  IsomorphicClerkOptions
} from './types';
import { isConstructor } from './utils/is-constructor';

if (typeof globalThis.__BUILD_DISABLE_RHC__ === 'undefined') {
  globalThis.__BUILD_DISABLE_RHC__ = false;
}

const SDK_METADATA = {
  name: PACKAGE_NAME,
  version: PACKAGE_VERSION,
  environment: process.env.NODE_ENV
};

declare global {
  var Clerk: HeadlessBrowserClerk | BrowserClerk | undefined;
  var __internal_ClerkUICtor: ClerkUIConstructor | undefined;
}

type GenericFunction<TArgs = never> = (...args: TArgs[]) => unknown;

type MethodName<T> = {
  [P in keyof T]: T[P] extends GenericFunction ? P : never;
}[keyof T];

type MethodCallback = () => Promise<unknown> | unknown;

type WithVoidReturn<F extends (...args: any) => any> = (
  ...args: Parameters<F>
) => ReturnType<F> extends Promise<infer T>
  ? Promise<T | void>
  : ReturnType<F> | void;
type WithVoidReturnFunctions<T> = {
  [K in keyof T]: T[K] extends (...args: any) => any
    ? WithVoidReturn<T[K]>
    : T[K];
};

type IsomorphicLoadedClerk = Without<
  WithVoidReturnFunctions<LoadedClerk>,
  | 'client'
  | '__internal_addNavigationListener'
  | '__internal_getCachedResources'
  | '__internal_reloadInitialResources'
  | 'billing'
  | 'apiKeys'
  | 'oauthApplication'
  | '__internal_setActiveInProgress'
> & {
  client: ClientResource | undefined;
  billing: BillingNamespace | undefined;
  apiKeys: APIKeysNamespace | undefined;
  oauthApplication: OAuthApplicationNamespace | undefined;
};

type ClerkJS = BrowserClerk | HeadlessBrowserClerk;

type PreopenMethods = {
  open: keyof ClerkJS;
  close: keyof ClerkJS;
  /** Defaults to opening unless the buffered value is `null`. */
  shouldOpen?: (value: unknown) => boolean;
};

// Insertion order is the replay order when clerk-js finishes loading.
const PREOPEN_METHODS = {
  signIn: { open: 'openSignIn', close: 'closeSignIn' },
  checkout: {
    open: '__internal_openCheckout',
    close: '__internal_closeCheckout'
  },
  planDetails: {
    open: '__internal_openPlanDetails',
    close: '__internal_closePlanDetails'
  },
  subscriptionDetails: {
    open: '__internal_openSubscriptionDetails',
    close: '__internal_closeSubscriptionDetails'
  },
  signUp: { open: 'openSignUp', close: 'closeSignUp' },
  userProfile: { open: 'openUserProfile', close: 'closeUserProfile' },
  userVerification: {
    open: '__internal_openReverification',
    close: '__internal_closeReverification'
  },
  oneTap: { open: 'openGoogleOneTap', close: 'closeGoogleOneTap' },
  organizationProfile: {
    open: 'openOrganizationProfile',
    close: 'closeOrganizationProfile'
  },
  inviteMembers: {
    open: 'openInviteMembers',
    close: 'closeInviteMembers'
  },
  createOrganization: {
    open: 'openCreateOrganization',
    close: 'closeCreateOrganization'
  },
  waitlist: { open: 'openWaitlist', close: 'closeWaitlist' },
  enableOrganizationsPrompt: {
    open: '__internal_openEnableOrganizationsPrompt',
    close: '__internal_closeEnableOrganizationsPrompt',
    shouldOpen: Boolean
  }
} satisfies Record<string, PreopenMethods>;

type PreopenKey = keyof typeof PREOPEN_METHODS;

const createPreopenState = () =>
  Object.fromEntries(
    Object.keys(PREOPEN_METHODS).map((key) => [key, null])
  ) as Record<PreopenKey, unknown>;

type PremountMethods = {
  mount: keyof ClerkJS;
  unmount: keyof ClerkJS;
  /** Older clerk-js may lack these methods; skip the call when missing. */
  requiresMethod?: boolean;
  /** Always drop the queued node on unmount, even after clerk-js loaded. */
  dequeueOnUnmount?: boolean;
  /** Components without a replay step in `replayInterceptedInvocations`. */
  skipReplay?: boolean;
};

// Insertion order is the replay order when clerk-js finishes loading.
const PREMOUNT_METHODS = {
  signIn: { mount: 'mountSignIn', unmount: 'unmountSignIn' },
  signUp: { mount: 'mountSignUp', unmount: 'unmountSignUp' },
  userProfile: { mount: 'mountUserProfile', unmount: 'unmountUserProfile' },
  userAvatar: { mount: 'mountUserAvatar', unmount: 'unmountUserAvatar' },
  userButton: { mount: 'mountUserButton', unmount: 'unmountUserButton' },
  organizationList: {
    mount: 'mountOrganizationList',
    unmount: 'unmountOrganizationList'
  },
  waitlist: { mount: 'mountWaitlist', unmount: 'unmountWaitlist' },
  pricingTable: {
    mount: 'mountPricingTable',
    unmount: 'unmountPricingTable'
  },
  apiKeys: { mount: 'mountAPIKeys', unmount: 'unmountAPIKeys' },
  configureSSO: {
    mount: '__internal_mountConfigureSSO',
    unmount: '__internal_unmountConfigureSSO'
  },
  configureDirectorySync: {
    mount: '__internal_mountConfigureDirectorySync',
    unmount: '__internal_unmountConfigureDirectorySync',
    requiresMethod: true,
    dequeueOnUnmount: true
  },
  oauthConsent: {
    mount: '__internal_mountOAuthConsent',
    unmount: '__internal_unmountOAuthConsent'
  },
  oauthDeviceVerification: {
    mount: '__internal_mountOAuthDeviceVerification',
    unmount: '__internal_unmountOAuthDeviceVerification',
    requiresMethod: true,
    dequeueOnUnmount: true
  },
  taskChooseOrganization: {
    mount: 'mountTaskChooseOrganization',
    unmount: 'unmountTaskChooseOrganization'
  },
  taskResetPassword: {
    mount: 'mountTaskResetPassword',
    unmount: 'unmountTaskResetPassword'
  },
  taskSetupMFA: { mount: 'mountTaskSetupMFA', unmount: 'unmountTaskSetupMFA' },
  organizationProfile: {
    mount: 'mountOrganizationProfile',
    unmount: 'unmountOrganizationProfile',
    skipReplay: true
  },
  createOrganization: {
    mount: 'mountCreateOrganization',
    unmount: 'unmountCreateOrganization',
    skipReplay: true
  },
  organizationSwitcher: {
    mount: 'mountOrganizationSwitcher',
    unmount: 'unmountOrganizationSwitcher',
    skipReplay: true
  }
} satisfies Record<string, PremountMethods>;

type PremountKey = keyof typeof PREMOUNT_METHODS;

const createPremountNodes = () =>
  Object.fromEntries(
    Object.keys(PREMOUNT_METHODS).map((key) => [
      key,
      new Map<HTMLDivElement, any>()
    ])
  ) as Record<PremountKey, Map<HTMLDivElement, any>>;

export class IsomorphicClerk implements IsomorphicLoadedClerk {
  private readonly mode: 'browser' | 'server';
  private readonly options: IsomorphicClerkOptions;
  private readonly Clerk: ClerkProp;
  private clerkjs: BrowserClerk | HeadlessBrowserClerk | null = null;
  // Buffered `open*` props until clerk-js loads; `null` means nothing is pending.
  private preopen = createPreopenState();
  // Buffered `mount*` nodes until clerk-js loads, keyed by component.
  private premountNodes = createPremountNodes();
  private premountMethodCalls = new Map<
    MethodName<BrowserClerk>,
    MethodCallback
  >();
  // A separate Map of `addListener` method calls to handle multiple listeners.
  private premountAddListenerCalls = new Map<
    ListenerCallback,
    {
      options?: ListenerOptions;
      handlers: {
        unsubscribe: UnsubscribeCallback;
        nativeUnsubscribe?: UnsubscribeCallback;
      };
    }
  >();
  private loadedListeners: Array<() => void> = [];

  #status: ClerkStatus = 'loading';
  #domain: DomainOrProxyUrl['domain'];
  #proxyUrl: DomainOrProxyUrl['proxyUrl'];
  #publishableKey: string;
  #eventBus = createClerkEventBus();
  #stateProxy: StateProxy;
  #redirectCallbackInFlight: Promise<unknown> | undefined;
  get publishableKey(): string {
    return this.#publishableKey;
  }

  get loaded(): boolean {
    return this.clerkjs?.loaded || false;
  }

  get status(): ClerkStatus {
    /**
     * If clerk-js is not available the returned value can either be "loading" or "error".
     */
    if (!this.clerkjs) {
      return this.#status;
    }
    return (
      this.clerkjs?.status ||
      /**
       * Support older clerk-js versions.
       * If clerk-js is available but `.status` is missing it we need to fallback to `.loaded`.
       * Since "degraded" an "error" did not exist before,
       * map "loaded" to "ready" and "not loaded" to "loading".
       */
      (this.clerkjs.loaded ? 'ready' : 'loading')
    );
  }

  static #instance: IsomorphicClerk | null | undefined;

  static getOrCreateInstance(options: IsomorphicClerkOptions) {
    // During SSR: a new instance should be created for every request
    // During CSR: use the cached instance for the whole lifetime of the app
    // Also will recreate the instance if the provided Clerk instance changes
    // This method should be idempotent in both scenarios
    if (
      !inBrowser() ||
      !this.#instance ||
      (options.Clerk && this.#instance.Clerk !== options.Clerk) ||
      // Allow hot swapping PKs on the client
      this.#instance.publishableKey !== options.publishableKey
    ) {
      this.#instance = new IsomorphicClerk(options);
    }
    return this.#instance;
  }

  static clearInstance() {
    this.#instance = null;
  }

  get domain(): string {
    // This getter can run in environments where window is not available.
    // In those cases we should expect and use domain as a string
    if (typeof window !== 'undefined' && window.location) {
      return handleValueOrFn(this.#domain, new URL(window.location.href), '');
    }
    if (typeof this.#domain === 'function') {
      return errorThrower.throw(unsupportedNonBrowserDomainOrProxyUrlFunction);
    }
    return this.#domain || '';
  }

  get proxyUrl(): string {
    // This getter can run in environments where window is not available.
    // In those cases we should expect and use proxy as a string
    if (typeof window !== 'undefined' && window.location) {
      return handleValueOrFn(this.#proxyUrl, new URL(window.location.href), '');
    }
    if (typeof this.#proxyUrl === 'function') {
      return errorThrower.throw(unsupportedNonBrowserDomainOrProxyUrlFunction);
    }
    return this.#proxyUrl || '';
  }

  /**
   * Accesses private options from the `Clerk` instance and defaults to
   * `IsomorphicClerk` options when in SSR context.
   *  @internal
   */
  public __internal_getOption<K extends keyof ClerkOptions>(
    key: K
  ): ClerkOptions[K] | undefined {
    return this.clerkjs?.__internal_getOption
      ? this.clerkjs?.__internal_getOption(key)
      : this.options[key];
  }

  public __internal_windowNavigate: Clerk['__internal_windowNavigate'] = (
    to,
    opts
  ) => {
    const clerkjs = this.clerkjs;
    if (typeof clerkjs?.__internal_windowNavigate === 'function') {
      clerkjs.__internal_windowNavigate(to, opts);
      return;
    }

    // Older clerk-js lacks this navigation chokepoint, so delegating would silently no-op. Fall back to
    // the shared helper (browser-only, it touches window.location) so newer @clerk/ui still navigates and
    // rejects disallowed protocols on an older clerk-js, honoring allowedRedirectProtocols unless opted out.
    if (!inBrowser()) {
      return;
    }
    const allowedProtocols = opts?.useStaticAllowlistOnly
      ? ALLOWED_PROTOCOLS
      : [
          ...ALLOWED_PROTOCOLS,
          ...(this.options.allowedRedirectProtocols ?? [])
        ];
    windowNavigate(to, { allowedProtocols });
  };

  /**
   * Proxies to the inner Clerk instance's ModuleManager. Returns `undefined`
   * before clerk-js has loaded; composed UI components read this getter
   * (via `useClerk()`) to resolve dynamic-imported modules and fall back to a
   * rejecting manager while it is `undefined`.
   *
   * @internal
   */
  public get __internal_moduleManager(): ModuleManager | undefined {
    return this.clerkjs?.__internal_moduleManager;
  }

  public get __internal_protectChallengeLoadTimeoutMs(): number | undefined {
    return this.clerkjs?.__internal_protectChallengeLoadTimeoutMs;
  }

  constructor(options: IsomorphicClerkOptions) {
    this.#publishableKey = options?.publishableKey;
    this.#proxyUrl = options?.proxyUrl;
    this.#domain = options?.domain;
    this.options = options;
    this.Clerk = options?.Clerk || null;
    this.mode = inBrowser() ? 'browser' : 'server';
    this.#stateProxy = new StateProxy(this);

    if (!this.options.sdkMetadata) {
      this.options.sdkMetadata = SDK_METADATA;
    }
    this.#eventBus.emit(clerkEvents.Status, 'loading');
    this.#eventBus.prioritizedOn(
      clerkEvents.Status,
      (status) => (this.#status = status)
    );

    // TODO: Please check into refactoring the type logic here, the experimental type interface is using type Autocomplete<U extends T, T = string> = U | (T & Record<never, never>);
    //       so we are casting options.experimental.runtimeEnvironment to avoid changing Autocomplete to use an intersection (&) instead of a union (|), as this could cause problems in other parts of the codebase if not also refactored.

    if (
      this.#publishableKey &&
      (this.options.experimental as { runtimeEnvironment?: string } | undefined)
        ?.runtimeEnvironment === 'headless' &&
      this.options.Clerk
    ) {
      void this.loadHeadlessClerk();
    } else if (this.#publishableKey) {
      void this.getEntryChunks();
    }
  }

  /**
   * Initialize Clerk for headless/React Native environments where a Clerk instance is provided directly.
   * Only handles Clerk construction and loading — post-load wiring is shared via replayInterceptedInvocations.
   */
  private loadHeadlessClerk(): void {
    const clerk = isConstructor<
      BrowserClerkConstructor | HeadlessBrowserClerkConstructor
    >(this.options.Clerk)
      ? new this.options.Clerk(this.#publishableKey, {
          proxyUrl: this.proxyUrl,
          domain: this.domain
        })
      : this.options.Clerk;

    if (!clerk) {
      this.#eventBus.emit(clerkEvents.Status, 'error');
      return;
    }

    const onLoaded = () => {
      this.replayInterceptedInvocations(clerk);
    };

    const onLoadFailed = (err: unknown) => {
      if (__DEV__) {
        console.error('Clerk: Failed to load:', err);
      }
      this.#eventBus.emit(clerkEvents.Status, 'error');
      this.emitLoaded();
    };

    if (!clerk.loaded) {
      clerk
        .load(this.options)
        .then(onLoaded, (err) => {
          onLoadFailed(err);
          this.replayWhenLoadIsFinished(clerk);
        })
        .catch(onLoadFailed);
    } else {
      onLoaded();
    }
  }

  /**
   * clerk-js can finish a failed load on the same instance, such as when `@clerk/expo` reloads its initial resources
   * once Clerk stops rejecting the app's version.
   */
  private replayWhenLoadIsFinished(
    clerk: HeadlessBrowserClerk | BrowserClerk
  ): void {
    if (typeof clerk.on !== 'function') {
      return;
    }
    let finished = false;
    const onStatus = (status: ClerkStatus) => {
      if (finished || (status !== 'ready' && status !== 'degraded')) {
        return;
      }
      finished = true;
      // Unsubscribing while the event bus dispatches would skip the next listener.
      queueMicrotask(() => {
        clerk.off('status', onStatus);
        this.replayFinishedLoad(clerk);
      });
    };
    clerk.on('status', onStatus, { notify: true });
  }

  // Nothing awaits this replay, so a queued call or listener that throws is handled here, as it is when the first load
  // succeeds.
  private replayFinishedLoad(clerk: HeadlessBrowserClerk | BrowserClerk): void {
    try {
      this.replayInterceptedInvocations(clerk);
    } catch (err) {
      if (__DEV__) {
        console.error('Clerk: Failed to load:', err);
      }
      this.#eventBus.emit(clerkEvents.Status, 'error');
    }
  }

  get sdkMetadata() {
    return this.clerkjs?.sdkMetadata || this.options.sdkMetadata || undefined;
  }

  get instanceType() {
    return this.clerkjs?.instanceType;
  }

  get frontendApi() {
    return this.clerkjs?.frontendApi || '';
  }

  get isStandardBrowser() {
    return (
      this.clerkjs?.isStandardBrowser || this.options.standardBrowser || false
    );
  }

  get isSatellite() {
    // This getter can run in environments where window is not available.
    // In those cases we should expect and use domain as a string
    if (typeof window !== 'undefined' && window.location) {
      return handleValueOrFn(
        this.options.isSatellite,
        new URL(window.location.href),
        false
      );
    }
    if (typeof this.options.isSatellite === 'function') {
      return errorThrower.throw(unsupportedNonBrowserDomainOrProxyUrlFunction);
    }
    return this.options.isSatellite || false;
  }

  setProtectAssertion = (assertion?: ProtectAssertion): void => {
    this.queueOrCall('setProtectAssertion', () =>
      this.clerkjs?.setProtectAssertion(assertion)
    );
  };

  buildSignInUrl = (opts?: RedirectOptions): string | void =>
    this.queueOrCall(
      'buildSignInUrl',
      () => this.clerkjs?.buildSignInUrl(opts) || ''
    );

  buildSignUpUrl = (opts?: RedirectOptions): string | void =>
    this.queueOrCall(
      'buildSignUpUrl',
      () => this.clerkjs?.buildSignUpUrl(opts) || ''
    );

  buildAfterSignInUrl = (
    ...args: Parameters<Clerk['buildAfterSignInUrl']>
  ): string | void =>
    this.queueOrCall(
      'buildAfterSignInUrl',
      () => this.clerkjs?.buildAfterSignInUrl(...args) || ''
    );

  buildAfterSignUpUrl = (
    ...args: Parameters<Clerk['buildAfterSignUpUrl']>
  ): string | void =>
    this.queueOrCall(
      'buildAfterSignUpUrl',
      () => this.clerkjs?.buildAfterSignUpUrl(...args) || ''
    );

  buildAfterSignOutUrl = (): string | void =>
    this.queueOrCall(
      'buildAfterSignOutUrl',
      () => this.clerkjs?.buildAfterSignOutUrl() || ''
    );

  buildNewSubscriptionRedirectUrl = (): string | void =>
    this.queueOrCall(
      'buildNewSubscriptionRedirectUrl',
      () => this.clerkjs?.buildNewSubscriptionRedirectUrl() || ''
    );

  buildAfterMultiSessionSingleSignOutUrl = (): string | void =>
    this.queueOrCall(
      'buildAfterMultiSessionSingleSignOutUrl',
      () => this.clerkjs?.buildAfterMultiSessionSingleSignOutUrl() || ''
    );

  buildUserProfileUrl = (): string | void =>
    this.queueOrCall(
      'buildUserProfileUrl',
      () => this.clerkjs?.buildUserProfileUrl() || ''
    );

  buildCreateOrganizationUrl = (): string | void =>
    this.queueOrCall(
      'buildCreateOrganizationUrl',
      () => this.clerkjs?.buildCreateOrganizationUrl() || ''
    );

  buildOrganizationProfileUrl = (): string | void =>
    this.queueOrCall(
      'buildOrganizationProfileUrl',
      () => this.clerkjs?.buildOrganizationProfileUrl() || ''
    );

  buildWaitlistUrl = (): string | void =>
    this.queueOrCall(
      'buildWaitlistUrl',
      () => this.clerkjs?.buildWaitlistUrl() || ''
    );

  buildTasksUrl = (): string | void =>
    this.queueOrCall(
      'buildTasksUrl',
      () => this.clerkjs?.buildTasksUrl() || ''
    );

  buildUrlWithAuth = (to: string): string | void =>
    this.queueOrCall(
      'buildUrlWithAuth',
      () => this.clerkjs?.buildUrlWithAuth(to) || ''
    );

  handleUnauthenticated = async () => {
    this.queueOrCall('handleUnauthenticated', () =>
      this.clerkjs?.handleUnauthenticated()
    );
  };

  #waitForClerkJS(): Promise<HeadlessBrowserClerk | BrowserClerk> {
    return new Promise<HeadlessBrowserClerk | BrowserClerk>((resolve) => {
      this.addOnLoaded(() => resolve(this.clerkjs!));
    });
  }

  async getEntryChunks(): Promise<void> {
    if (this.mode !== 'browser' || this.loaded) {
      return;
    }

    // Store frontendAPI value on window as a fallback. This value can be used as a
    // fallback during ClerkJS hot loading in case ClerkJS fails to find the
    // "data-clerk-frontend-api" attribute on its script tag.
    // This can happen when the DOM is altered completely during client rehydration.
    // For example, in Remix with React 18 the document changes completely via `hydrateRoot(document)`.
    // For more information refer to:
    // - https://github.com/remix-run/remix/issues/2947
    // - https://github.com/facebook/react/issues/24430
    if (typeof window !== 'undefined') {
      window.__clerk_publishable_key = this.#publishableKey;
      window.__clerk_proxy_url = this.proxyUrl;
      window.__clerk_domain = this.domain;
    }

    try {
      const clerk = await this.getClerkJsEntryChunk();

      if (!clerk.loaded) {
        this.beforeLoad(clerk);
        // Load UI when:
        // - standard browser and no pre-created Clerk instance (normal CDN path), OR
        // - a bundled ClerkUI was provided via the ui prop (e.g. chrome-extension, even with standardBrowser: false)
        const shouldLoadUi =
          (this.options.standardBrowser !== false && !this.options.Clerk) ||
          !!this.options.ui?.ClerkUI;
        const ClerkUI = shouldLoadUi
          ? await this.getClerkUIEntryChunk()
          : undefined;
        await clerk.load({
          ...this.options,
          ui: { ...this.options.ui, ClerkUI }
        });
      }
      if (clerk.loaded) {
        this.replayInterceptedInvocations(clerk);
      }
    } catch (err) {
      const error = err as Error;
      this.#eventBus.emit(clerkEvents.Status, 'error');
      console.error(error.stack || error.message || error);
      return;
    }
  }

  private async getClerkJsEntryChunk(): Promise<
    HeadlessBrowserClerk | BrowserClerk
  > {
    // Hotload bundle
    if (
      (!this.options.Clerk || this.options.__internal_clerkJSUrl) &&
      !__BUILD_DISABLE_RHC__
    ) {
      // the UMD script sets the global.Clerk instance
      // we do not want to await here as we
      await loadClerkJSScript({
        ...this.options,
        publishableKey: this.#publishableKey,
        proxyUrl: this.proxyUrl,
        domain: this.domain,
        nonce: this.options.nonce
      });
    }

    // Otherwise, set globalThis.Clerk to the bundled ctor or instance
    if (this.options.Clerk && !this.options.__internal_clerkJSUrl) {
      globalThis.Clerk = isConstructor<
        BrowserClerkConstructor | HeadlessBrowserClerkConstructor
      >(this.options.Clerk)
        ? new this.options.Clerk(this.#publishableKey, {
            proxyUrl: this.proxyUrl,
            domain: this.domain
          })
        : this.options.Clerk;
    }

    if (!globalThis.Clerk) {
      // TODO @nikos: somehow throw if clerk ui failed to load but it was not headless
      throw new Error(
        'Failed to download latest ClerkJS. Contact support@clerk.com.'
      );
    }

    return globalThis.Clerk;
  }

  private async getClerkUIEntryChunk(): Promise<
    ClerkUIConstructor | undefined
  > {
    // Support bundled UI via ui.ClerkUI prop
    const uiProp = (
      this.options as {
        ui?: { __brand?: string; ClerkUI?: ClerkUIConstructor };
      }
    ).ui;
    const hasInternalUrl = !!this.options.__internal_clerkUIUrl;
    if (uiProp?.ClerkUI && !hasInternalUrl) {
      return uiProp.ClerkUI;
    }

    // Skip CDN prefetch when ui prop is passed (bundled UI) or prefetchUI is false
    if ((uiProp || this.options.prefetchUI === false) && !hasInternalUrl) {
      return undefined;
    }

    // Skip the remote UI loader in no-RHC builds (e.g. Chrome extensions) so the CDN script
    // injector is dead-code-eliminated from the bundle, mirroring getClerkJsEntryChunk.
    if (!__BUILD_DISABLE_RHC__) {
      await loadClerkUIScript({
        ...this.options,
        publishableKey: this.#publishableKey,
        proxyUrl: this.proxyUrl,
        domain: this.domain,
        nonce: this.options.nonce
      });

      if (!globalThis.__internal_ClerkUICtor) {
        throw new Error(
          'Failed to download latest Clerk UI. Contact support@clerk.com.'
        );
      }

      return globalThis.__internal_ClerkUICtor;
    }

    return undefined;
  }

  public on: Clerk['on'] = (...args) => {
    // Support older clerk-js versions.
    if (this.clerkjs?.on) {
      return this.clerkjs.on(...args);
    } else {
      this.#eventBus.on(...args);
    }
  };

  public off: Clerk['off'] = (...args) => {
    // Support older clerk-js versions.
    if (this.clerkjs?.off) {
      return this.clerkjs.off(...args);
    } else {
      this.#eventBus.off(...args);
    }
  };

  /**
   * @deprecated Please use `addStatusListener`. This api will be removed in the next major.
   */
  public addOnLoaded = (cb: () => void) => {
    this.loadedListeners.push(cb);
    /**
     * When IsomorphicClerk is loaded execute the callback directly
     */
    if (this.loaded) {
      this.emitLoaded();
    }
  };

  /**
   * @deprecated Please use `__internal_setStatus`. This api will be removed in the next major.
   */
  public emitLoaded = () => {
    this.loadedListeners.forEach((cb) => cb());
    this.loadedListeners = [];
  };

  private queueOrCall<T>(
    method: MethodName<BrowserClerk>,
    callback: () => T
  ): T | undefined {
    if (this.clerkjs && this.loaded) {
      return callback();
    }
    this.premountMethodCalls.set(method, callback);
    return undefined;
  }

  private openOrQueue(
    key: PreopenKey,
    props: unknown,
    queuedProps: unknown = props
  ): void {
    if (this.clerkjs && this.loaded) {
      (this.clerkjs as any)[PREOPEN_METHODS[key].open](props);
    } else {
      this.preopen[key] = queuedProps;
    }
  }

  private closeOrCancel(key: PreopenKey): void {
    if (this.clerkjs && this.loaded) {
      (this.clerkjs as any)[PREOPEN_METHODS[key].close]();
    } else {
      this.preopen[key] = null;
    }
  }

  private mountOrQueue(
    key: PremountKey,
    node: HTMLDivElement,
    props: unknown
  ): void {
    if (this.clerkjs && this.loaded) {
      const { mount, requiresMethod } = PREMOUNT_METHODS[
        key
      ] as PremountMethods;
      const clerkjs = this.clerkjs as any;
      if (requiresMethod && typeof clerkjs[mount] !== 'function') {
        return;
      }
      clerkjs[mount](node, props);
    } else {
      this.premountNodes[key].set(node, props);
    }
  }

  private unmountOrDequeue(key: PremountKey, node: HTMLDivElement): void {
    const { unmount, requiresMethod, dequeueOnUnmount } = PREMOUNT_METHODS[
      key
    ] as PremountMethods;
    const loaded = Boolean(this.clerkjs && this.loaded);
    if (loaded) {
      const clerkjs = this.clerkjs as any;
      if (!requiresMethod || typeof clerkjs[unmount] === 'function') {
        clerkjs[unmount](node);
      }
    }
    if (!loaded || dequeueOnUnmount) {
      this.premountNodes[key].delete(node);
    }
  }

  private beforeLoad = (
    clerkjs: BrowserClerk | HeadlessBrowserClerk | undefined
  ) => {
    if (!clerkjs) {
      throw new Error('Failed to hydrate latest Clerk JS');
    }
  };

  private replayInterceptedInvocations = (
    clerkjs: BrowserClerk | HeadlessBrowserClerk | undefined
  ) => {
    if (!clerkjs) {
      throw new Error('Failed to hydrate latest Clerk JS');
    }

    this.clerkjs = clerkjs;

    this.premountMethodCalls.forEach((cb) => cb());
    this.premountAddListenerCalls.forEach((listenerExtras, listener) => {
      listenerExtras.handlers.nativeUnsubscribe = clerkjs.addListener(
        listener,
        listenerExtras.options
      );
    });

    this.#eventBus.internal.retrieveListeners('status')?.forEach((listener) => {
      // Since clerkjs exists it will call `this.clerkjs.on('status', listener)`
      this.on('status', listener, { notify: true });
    });

    for (const [key, { open, shouldOpen }] of Object.entries(
      PREOPEN_METHODS
    ) as Array<[PreopenKey, PreopenMethods]>) {
      const props = this.preopen[key];
      if (shouldOpen ? shouldOpen(props) : props !== null) {
        (clerkjs as any)[open](props);
      }
    }

    for (const [key, { mount, requiresMethod, skipReplay }] of Object.entries(
      PREMOUNT_METHODS
    ) as Array<[PremountKey, PremountMethods]>) {
      if (skipReplay) {
        continue;
      }
      if (requiresMethod && typeof (clerkjs as any)[mount] !== 'function') {
        continue;
      }
      this.premountNodes[key].forEach((props, node) => {
        (clerkjs as any)[mount](node, props);
      });
    }

    /**
     * Only update status in case `clerk.status` is missing. In any other case, `clerk-js` should be the orchestrator.
     */
    if (typeof this.clerkjs.status === 'undefined') {
      this.#eventBus.emit(clerkEvents.Status, 'ready');
    }

    this.emitLoaded();
    return this.clerkjs;
  };

  get version() {
    return this.clerkjs?.version;
  }

  get uiVersion(): string | undefined {
    return this.clerkjs?.uiVersion;
  }

  get client(): ClientResource | undefined {
    if (this.clerkjs) {
      return this.clerkjs.client;
      // TODO: add ssr condition
    } else {
      return undefined;
    }
  }

  get session() {
    if (this.clerkjs) {
      return this.clerkjs.session;
    } else {
      return undefined;
    }
  }

  get user() {
    if (this.clerkjs) {
      return this.clerkjs.user;
    } else {
      return undefined;
    }
  }

  get organization() {
    if (this.clerkjs) {
      return this.clerkjs.organization;
    } else {
      return undefined;
    }
  }

  get telemetry() {
    if (this.clerkjs) {
      return this.clerkjs.telemetry;
    } else {
      return undefined;
    }
  }

  get __internal_environment(): any {
    if (this.clerkjs) {
      return (this.clerkjs as any).__internal_environment;
      // TODO: add ssr condition
    } else {
      return undefined;
    }
  }

  get isSignedIn(): boolean {
    if (this.clerkjs) {
      return this.clerkjs.isSignedIn;
    } else {
      return false;
    }
  }

  get billing(): BillingNamespace | undefined {
    return this.clerkjs?.billing;
  }

  get __internal_state(): State {
    return this.loaded && this.clerkjs
      ? this.clerkjs.__internal_state
      : this.#stateProxy;
  }

  get apiKeys(): APIKeysNamespace | undefined {
    return this.clerkjs?.apiKeys;
  }

  get oauthApplication(): OAuthApplicationNamespace | undefined {
    return this.clerkjs?.oauthApplication;
  }

  __experimental_checkout = (
    ...args: Parameters<Clerk['__experimental_checkout']>
  ) => {
    return this.loaded && this.clerkjs
      ? this.clerkjs.__experimental_checkout(...args)
      : this.#stateProxy.checkoutSignal(...args);
  };

  __internal_setEnvironment(...args: any): void {
    if (this.clerkjs && '__internal_setEnvironment' in this.clerkjs) {
      (this.clerkjs as any).__internal_setEnvironment(...args);
    } else {
      return undefined;
    }
  }

  // TODO @userland-errors:
  __internal_updateProps = async (props: any): Promise<void> => {
    const clerkjs = await this.#waitForClerkJS();
    // Handle case where accounts has clerk-react@4 installed, but clerk-js@3 is manually loaded
    if (clerkjs && '__internal_updateProps' in clerkjs) {
      return (clerkjs as any).__internal_updateProps(props);
    }
  };

  get __internal_lastEmittedResources(): Resources | undefined {
    return this.clerkjs?.__internal_lastEmittedResources;
  }

  get __internal_hasOAuthTransport(): boolean {
    return this.clerkjs?.__internal_hasOAuthTransport || false;
  }

  get __internal_oauthTransport() {
    return this.clerkjs?.__internal_oauthTransport || null;
  }

  /**
   * `setActive` can be used to set the active session and/or organization.
   */
  setActive = (params: SetActiveParams): Promise<void> => {
    if (this.clerkjs) {
      return this.clerkjs.setActive(params);
    } else {
      return Promise.reject();
    }
  };

  openSignIn = (props?: SignInProps) => this.openOrQueue('signIn', props);
  closeSignIn = () => this.closeOrCancel('signIn');

  __internal_openCheckout = (props?: __internal_CheckoutProps) =>
    this.openOrQueue('checkout', props);
  __internal_closeCheckout = () => this.closeOrCancel('checkout');

  __internal_openPlanDetails = (props: __internal_PlanDetailsProps) =>
    this.openOrQueue('planDetails', props);
  __internal_closePlanDetails = () => this.closeOrCancel('planDetails');

  __internal_openSubscriptionDetails = (
    props?: __internal_SubscriptionDetailsProps
  ) => this.openOrQueue('subscriptionDetails', props, props ?? null);
  __internal_closeSubscriptionDetails = () =>
    this.closeOrCancel('subscriptionDetails');

  __internal_openReverification = (
    props?: __internal_UserVerificationModalProps
  ) => this.openOrQueue('userVerification', props);
  __internal_closeReverification = () => this.closeOrCancel('userVerification');

  __internal_openEnableOrganizationsPrompt = (
    props: __internal_EnableOrganizationsPromptProps
  ) => this.openOrQueue('enableOrganizationsPrompt', props);
  __internal_closeEnableOrganizationsPrompt = () =>
    this.closeOrCancel('enableOrganizationsPrompt');

  openGoogleOneTap = (props?: GoogleOneTapProps) =>
    this.openOrQueue('oneTap', props);
  closeGoogleOneTap = () => this.closeOrCancel('oneTap');

  openUserProfile = (props?: UserProfileProps) =>
    this.openOrQueue('userProfile', props);
  closeUserProfile = () => this.closeOrCancel('userProfile');

  openOrganizationProfile = (props?: OrganizationProfileProps) =>
    this.openOrQueue('organizationProfile', props);
  closeOrganizationProfile = () => this.closeOrCancel('organizationProfile');

  openInviteMembers = (props?: InviteMembersModalProps) =>
    this.openOrQueue('inviteMembers', props);
  closeInviteMembers = () => this.closeOrCancel('inviteMembers');

  openCreateOrganization = (props?: CreateOrganizationProps) =>
    this.openOrQueue('createOrganization', props);
  closeCreateOrganization = () => this.closeOrCancel('createOrganization');

  openWaitlist = (props?: WaitlistProps) => this.openOrQueue('waitlist', props);
  closeWaitlist = () => this.closeOrCancel('waitlist');

  openSignUp = (props?: SignUpProps) => this.openOrQueue('signUp', props);
  closeSignUp = () => this.closeOrCancel('signUp');

  mountSignIn = (node: HTMLDivElement, props?: SignInProps) =>
    this.mountOrQueue('signIn', node, props);
  unmountSignIn = (node: HTMLDivElement) =>
    this.unmountOrDequeue('signIn', node);

  mountSignUp = (node: HTMLDivElement, props?: SignUpProps) =>
    this.mountOrQueue('signUp', node, props);
  unmountSignUp = (node: HTMLDivElement) =>
    this.unmountOrDequeue('signUp', node);

  mountUserAvatar = (node: HTMLDivElement, props?: UserAvatarProps) =>
    this.mountOrQueue('userAvatar', node, props);
  unmountUserAvatar = (node: HTMLDivElement) =>
    this.unmountOrDequeue('userAvatar', node);

  mountUserProfile = (node: HTMLDivElement, props?: UserProfileProps) =>
    this.mountOrQueue('userProfile', node, props);
  unmountUserProfile = (node: HTMLDivElement) =>
    this.unmountOrDequeue('userProfile', node);

  mountOrganizationProfile = (
    node: HTMLDivElement,
    props?: OrganizationProfileProps
  ) => this.mountOrQueue('organizationProfile', node, props);
  unmountOrganizationProfile = (node: HTMLDivElement) =>
    this.unmountOrDequeue('organizationProfile', node);

  mountCreateOrganization = (
    node: HTMLDivElement,
    props?: CreateOrganizationProps
  ) => this.mountOrQueue('createOrganization', node, props);
  unmountCreateOrganization = (node: HTMLDivElement) =>
    this.unmountOrDequeue('createOrganization', node);

  mountOrganizationSwitcher = (
    node: HTMLDivElement,
    props?: OrganizationSwitcherProps
  ) => this.mountOrQueue('organizationSwitcher', node, props);
  unmountOrganizationSwitcher = (node: HTMLDivElement) =>
    this.unmountOrDequeue('organizationSwitcher', node);

  __experimental_prefetchOrganizationSwitcher = (): void => {
    this.queueOrCall('__experimental_prefetchOrganizationSwitcher', () =>
      this.clerkjs?.__experimental_prefetchOrganizationSwitcher()
    );
  };

  mountOrganizationList = (
    node: HTMLDivElement,
    props?: OrganizationListProps
  ) => this.mountOrQueue('organizationList', node, props);
  unmountOrganizationList = (node: HTMLDivElement) =>
    this.unmountOrDequeue('organizationList', node);

  mountUserButton = (node: HTMLDivElement, userButtonProps?: UserButtonProps) =>
    this.mountOrQueue('userButton', node, userButtonProps);
  unmountUserButton = (node: HTMLDivElement) =>
    this.unmountOrDequeue('userButton', node);

  mountWaitlist = (node: HTMLDivElement, props?: WaitlistProps) =>
    this.mountOrQueue('waitlist', node, props);
  unmountWaitlist = (node: HTMLDivElement) =>
    this.unmountOrDequeue('waitlist', node);

  mountPricingTable = (node: HTMLDivElement, props?: PricingTableProps) =>
    this.mountOrQueue('pricingTable', node, props);
  unmountPricingTable = (node: HTMLDivElement) =>
    this.unmountOrDequeue('pricingTable', node);

  mountAPIKeys = (node: HTMLDivElement, props?: APIKeysProps): void =>
    this.mountOrQueue('apiKeys', node, props);
  unmountAPIKeys = (node: HTMLDivElement): void =>
    this.unmountOrDequeue('apiKeys', node);

  __internal_mountConfigureSSO = (
    node: HTMLDivElement,
    props?: ConfigureSSOProps
  ): void => this.mountOrQueue('configureSSO', node, props);
  __internal_unmountConfigureSSO = (node: HTMLDivElement): void =>
    this.unmountOrDequeue('configureSSO', node);

  __internal_mountConfigureDirectorySync = (
    node: HTMLDivElement,
    props?: ConfigureSSOProps
  ): void => this.mountOrQueue('configureDirectorySync', node, props);
  __internal_unmountConfigureDirectorySync = (node: HTMLDivElement): void =>
    this.unmountOrDequeue('configureDirectorySync', node);

  __internal_mountOAuthConsent = (
    node: HTMLDivElement,
    props?: OAuthConsentProps
  ) => this.mountOrQueue('oauthConsent', node, props);
  __internal_unmountOAuthConsent = (node: HTMLDivElement) =>
    this.unmountOrDequeue('oauthConsent', node);

  mountOAuthConsent = (node: HTMLDivElement, props?: OAuthConsentProps) =>
    this.__internal_mountOAuthConsent(node, props);
  unmountOAuthConsent = (node: HTMLDivElement) =>
    this.__internal_unmountOAuthConsent(node);

  __internal_mountOAuthDeviceVerification = (
    node: HTMLDivElement,
    props?: OAuthDeviceVerificationProps
  ) => this.mountOrQueue('oauthDeviceVerification', node, props);
  __internal_unmountOAuthDeviceVerification = (node: HTMLDivElement) =>
    this.unmountOrDequeue('oauthDeviceVerification', node);

  mountTaskChooseOrganization = (
    node: HTMLDivElement,
    props?: TaskChooseOrganizationProps
  ): void => this.mountOrQueue('taskChooseOrganization', node, props);
  unmountTaskChooseOrganization = (node: HTMLDivElement): void =>
    this.unmountOrDequeue('taskChooseOrganization', node);

  mountTaskResetPassword = (
    node: HTMLDivElement,
    props?: TaskResetPasswordProps
  ): void => this.mountOrQueue('taskResetPassword', node, props);
  unmountTaskResetPassword = (node: HTMLDivElement): void =>
    this.unmountOrDequeue('taskResetPassword', node);

  mountTaskSetupMFA = (node: HTMLDivElement, props?: TaskSetupMFAProps): void =>
    this.mountOrQueue('taskSetupMFA', node, props);
  unmountTaskSetupMFA = (node: HTMLDivElement): void =>
    this.unmountOrDequeue('taskSetupMFA', node);

  addListener = (
    listener: ListenerCallback,
    options?: ListenerOptions
  ): UnsubscribeCallback => {
    if (this.clerkjs) {
      return this.clerkjs.addListener(listener, options);
    } else {
      const unsubscribe = () => {
        const listenerExtras = this.premountAddListenerCalls.get(listener);
        if (listenerExtras?.handlers) {
          listenerExtras?.handlers.nativeUnsubscribe?.();
          this.premountAddListenerCalls.delete(listener);
        }
      };
      this.premountAddListenerCalls.set(listener, {
        options,
        handlers: { unsubscribe, nativeUnsubscribe: undefined }
      });
      return unsubscribe;
    }
  };

  navigate = (to: string) => {
    this.queueOrCall('navigate', () => this.clerkjs?.navigate(to));
  };

  redirectWithAuth = async (...args: Parameters<Clerk['redirectWithAuth']>) =>
    this.queueOrCall('redirectWithAuth', () =>
      this.clerkjs?.redirectWithAuth(...args)
    );

  redirectToSignIn = async (opts?: SignInRedirectOptions) =>
    this.queueOrCall('redirectToSignIn', () =>
      this.clerkjs?.redirectToSignIn(opts as any)
    );

  redirectToSignUp = async (opts?: SignUpRedirectOptions) =>
    this.queueOrCall('redirectToSignUp', () =>
      this.clerkjs?.redirectToSignUp(opts as any)
    );

  redirectToUserProfile = async () =>
    this.queueOrCall('redirectToUserProfile', () =>
      this.clerkjs?.redirectToUserProfile()
    );

  redirectToAfterSignUp = (): void => {
    this.queueOrCall('redirectToAfterSignUp', () =>
      this.clerkjs?.redirectToAfterSignUp()
    );
  };

  redirectToAfterSignIn = () => {
    this.queueOrCall('redirectToAfterSignIn', () =>
      this.clerkjs?.redirectToAfterSignIn()
    );
  };

  redirectToAfterSignOut = () => {
    this.queueOrCall('redirectToAfterSignOut', () =>
      this.clerkjs?.redirectToAfterSignOut()
    );
  };

  redirectToOrganizationProfile = async () =>
    this.queueOrCall('redirectToOrganizationProfile', () =>
      this.clerkjs?.redirectToOrganizationProfile()
    );

  redirectToCreateOrganization = async () =>
    this.queueOrCall('redirectToCreateOrganization', () =>
      this.clerkjs?.redirectToCreateOrganization()
    );

  redirectToWaitlist = async () =>
    this.queueOrCall('redirectToWaitlist', () =>
      this.clerkjs?.redirectToWaitlist()
    );

  redirectToTasks = async (opts?: TasksRedirectOptions) =>
    this.queueOrCall('redirectToTasks', () =>
      this.clerkjs?.redirectToTasks(opts)
    );

  handleRedirectCallback: Clerk['handleRedirectCallback'] = (...args) => {
    this.#redirectCallbackInFlight ??= this.#waitForClerkJS()
      .then((clerkjs) => clerkjs.handleRedirectCallback(...args))
      .finally(() => {
        this.#redirectCallbackInFlight = undefined;
      });
    return this.#redirectCallbackInFlight;
  };

  __internal_resolvePendingProtectCheck = async (
    flow?: ProtectCheckFlow
  ): Promise<void> => {
    await this.clerkjs?.__internal_resolvePendingProtectCheck?.(flow);
  };

  __internal_resumeAfterProtectCheck = async (
    params?: ResumeAfterProtectCheckParams,
    customNavigate?: (to: string) => Promise<unknown>
  ): Promise<void> => {
    this.queueOrCall('__internal_resumeAfterProtectCheck', () => {
      const clerkjs = this.clerkjs;
      if (typeof clerkjs?.__internal_resumeAfterProtectCheck !== 'function') {
        return;
      }
      void clerkjs
        .__internal_resumeAfterProtectCheck(params, customNavigate)
        ?.catch(() => {});
    });
  };

  handleGoogleOneTapCallback: Clerk['handleGoogleOneTapCallback'] = async (
    ...args
  ) => {
    const clerkjs = await this.#waitForClerkJS();
    return clerkjs.handleGoogleOneTapCallback(...args);
  };

  __internal_handleResourceCallback = async (
    signInOrUp: SignInResource | SignUpResource,
    params: HandleOAuthCallbackParams,
    customNavigate?: (to: string) => Promise<unknown>
  ): Promise<unknown> =>
    this.queueOrCall('__internal_handleResourceCallback', () =>
      this.clerkjs?.__internal_handleResourceCallback(
        signInOrUp,
        params,
        customNavigate
      )
    );

  handleEmailLinkVerification = async (
    params: HandleEmailLinkVerificationParams
  ) =>
    this.queueOrCall('handleEmailLinkVerification', () =>
      this.clerkjs?.handleEmailLinkVerification(params)
    ) as Promise<void>;

  authenticateWithMetamask = async (params?: AuthenticateWithMetamaskParams) =>
    this.queueOrCall('authenticateWithMetamask', () =>
      this.clerkjs?.authenticateWithMetamask(params)
    ) as Promise<void>;

  authenticateWithCoinbaseWallet = async (
    params?: AuthenticateWithCoinbaseWalletParams
  ) =>
    this.queueOrCall('authenticateWithCoinbaseWallet', () =>
      this.clerkjs?.authenticateWithCoinbaseWallet(params)
    ) as Promise<void>;

  authenticateWithBase = async (params?: AuthenticateWithBaseParams) =>
    this.queueOrCall('authenticateWithBase', () =>
      this.clerkjs?.authenticateWithBase(params)
    ) as Promise<void>;

  authenticateWithOKXWallet = async (
    params?: AuthenticateWithOKXWalletParams
  ) =>
    this.queueOrCall('authenticateWithOKXWallet', () =>
      this.clerkjs?.authenticateWithOKXWallet(params)
    ) as Promise<void>;

  authenticateWithSolana = async (params: AuthenticateWithSolanaParams) =>
    this.queueOrCall('authenticateWithSolana', () =>
      this.clerkjs?.authenticateWithSolana(params)
    ) as Promise<void>;

  authenticateWithWeb3 = async (params: ClerkAuthenticateWithWeb3Params) =>
    this.queueOrCall('authenticateWithWeb3', () =>
      this.clerkjs?.authenticateWithWeb3(params)
    ) as Promise<void>;

  authenticateWithGoogleOneTap = async (
    params: AuthenticateWithGoogleOneTapParams
  ) => {
    const clerkjs = await this.#waitForClerkJS();
    return clerkjs.authenticateWithGoogleOneTap(params);
  };

  __internal_loadStripeJs = async () => {
    const clerkjs = await this.#waitForClerkJS();
    return clerkjs.__internal_loadStripeJs();
  };

  createOrganization = async (
    params: CreateOrganizationParams
  ): Promise<OrganizationResource | void> =>
    this.queueOrCall('createOrganization', () =>
      this.clerkjs?.createOrganization(params)
    ) as Promise<OrganizationResource>;

  getOrganization = async (
    organizationId: string
  ): Promise<OrganizationResource | void> =>
    this.queueOrCall('getOrganization', () =>
      this.clerkjs?.getOrganization(organizationId)
    ) as Promise<OrganizationResource>;

  joinWaitlist = async (
    params: JoinWaitlistParams
  ): Promise<WaitlistResource | void> =>
    this.queueOrCall('joinWaitlist', () =>
      this.clerkjs?.joinWaitlist(params)
    ) as Promise<WaitlistResource>;

  signOut = async (...args: Parameters<Clerk['signOut']>) =>
    this.queueOrCall('signOut', () =>
      this.clerkjs?.signOut(...args)
    ) as Promise<void>;

  __internal_attemptToEnableEnvironmentSetting = (
    options: __internal_AttemptToEnableEnvironmentSettingParams
  ): __internal_AttemptToEnableEnvironmentSettingResult | void =>
    this.queueOrCall('__internal_attemptToEnableEnvironmentSetting', () =>
      this.clerkjs?.__internal_attemptToEnableEnvironmentSetting(options)
    ) as __internal_AttemptToEnableEnvironmentSettingResult;
}
