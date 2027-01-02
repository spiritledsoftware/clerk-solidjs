import { transform } from '@solidjs/compiler';
import { defineConfig, type Rolldown, type UserConfig } from 'tsdown';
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
    filter: { id: /\.[cm]?[jt]sx$/ },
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

export default defineConfig((config) => {
  const watching = !!config.watch;
  const shouldPublish = !!config.env?.publish;

  const neverBundle = [
    ...Object.keys(thisPackage.peerDependencies),
    /^solid-js/,
    /^@solidjs\//
  ];

  const define = {
    PACKAGE_NAME: JSON.stringify(thisPackage.name),
    PACKAGE_VERSION: JSON.stringify(thisPackage.version),
    JS_PACKAGE_VERSION: JSON.stringify(clerkJsPackage.version),
    __DEV__: `${watching}`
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
    configs[configs.length - 1].onSuccess = 'pnpm run publish:local';
  }

  return configs;
});
