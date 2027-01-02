import { transform } from '@solidjs/compiler';
import { spawn } from 'node:child_process';
import {
  defineConfig,
  type ResolvedConfig,
  type Rolldown,
  type UserConfig
} from 'tsdown';
import clerkJsPackage from './node_modules/@clerk/clerk-js/package.json' with { type: 'json' };
import thisPackage from './package.json' with { type: 'json' };

/**
 * Entries that render JSX. Each one is published three ways:
 * - `index.jsx`  preserved JSX, picked up by the `solid` export condition
 * - `index.js`   compiled for the DOM (browser/default)
 * - `server.js`  compiled for SSR (node/worker/deno)
 */
const jsxEntries = {
  'index/index': 'src/index.tsx',
  'experimental/index': 'src/experimental.ts',
  'legacy/index': 'src/legacy.ts',
  'start/index': 'src/start/index.tsx',
  'internal/index': 'src/internal.ts'
};

/** Entries without JSX, published once. */
const plainEntries = {
  'errors/index': 'src/errors.ts',
  'start/server/index': 'src/start/server/index.ts'
};

const solidOxc = (generate: 'dom' | 'ssr', dev: boolean): Rolldown.Plugin => ({
  name: `solid-oxc-${generate}`,
  transform: {
    filter: { id: { include: /\.[cm]?[jt]sx$/, exclude: /node_modules/ } },
    handler(code, id) {
      const result = transform(code, {
        filename: id,
        generate,
        hydratable: true,
        dev,
        sourceMap: true
      });
      return {
        code: result.code,
        map: result.map ?? undefined,
        moduleType: 'ts'
      };
    }
  }
});

/** Runs `publish:local` only after all configs finish, and debounces watch rebuilds. */
const createPublishOnSuccess = (total: number) => {
  const ready = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: ReturnType<typeof spawn> | undefined;

  return (cfg: ResolvedConfig, signal: AbortSignal) => {
    ready.add(cfg.name ?? '');
    if (ready.size < total) return;

    clearTimeout(timer);
    running?.kill();

    const run = () => {
      if (signal.aborted) return;
      running = spawn('pnpm', ['run', 'publish:local'], {
        stdio: 'inherit',
        cwd: cfg.cwd
      });
      running.once('exit', (code) => {
        if (code && !signal.aborted) process.exitCode = code;
      });
    };

    if (cfg.watch) {
      timer = setTimeout(run, 150);
      signal.addEventListener(
        'abort',
        () => {
          clearTimeout(timer);
          running?.kill();
        },
        { once: true }
      );
    } else {
      run();
    }
  };
};

export default defineConfig((config) => {
  const watching = !!config.watch;
  const shouldPublish = !!config.env?.publish;

  // `tsdown` auto-externalizes `dependencies` and `peerDependencies`; keep regexes for subpath imports.
  const neverBundle = [/^solid-js/, /^@solidjs\//];

  const define = {
    PACKAGE_NAME: JSON.stringify(thisPackage.name),
    PACKAGE_VERSION: JSON.stringify(thisPackage.version),
    JS_PACKAGE_VERSION: JSON.stringify(clerkJsPackage.version),
    __DEV__: JSON.stringify(watching)
  };

  const shared: UserConfig = {
    format: 'esm',
    target: 'esnext',
    platform: 'neutral',
    outDir: 'dist',
    fixedExtension: false,
    treeshake: !watching,
    sourcemap: true,
    clean: false,
    hash: 'content',
    deps: { neverBundle },
    define,
    dts: false
  };

  const configs: UserConfig[] = [
    {
      ...shared,
      name: 'jsx',
      entry: jsxEntries,
      clean: !watching,
      // Preserves JSX via `tsconfig.json` (`jsx: "preserve"`); duplicating it here triggers CONFIGURATION_FIELD_CONFLICT.
      outExtensions: () => ({ js: '.jsx' })
    },
    {
      ...shared,
      name: 'dom',
      entry: jsxEntries,
      plugins: [solidOxc('dom', watching)]
    },
    {
      ...shared,
      name: 'ssr',
      entry: Object.fromEntries(
        Object.entries(jsxEntries).map(([out, src]) => [
          out.replace(/index$/, 'server'),
          src
        ])
      ),
      plugins: [solidOxc('ssr', watching)]
    },
    {
      ...shared,
      name: 'plain',
      entry: plainEntries,
      platform: 'node'
    }
  ];

  if (shouldPublish) {
    const onSuccess = createPublishOnSuccess(configs.length);
    for (const c of configs) {
      c.onSuccess = onSuccess;
    }
  }

  return configs;
});
