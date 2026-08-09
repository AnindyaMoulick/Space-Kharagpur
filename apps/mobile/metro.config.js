// expo/metro-config has built-in monorepo support for pnpm since SDK 52
// (auto-detects the workspace root and resolves pnpm's per-package
// symlinked node_modules correctly). The only thing to add by hand is
// watchFolders, so editing sibling packages (@space-kharagpur/api,
// @space-kharagpur/ui) triggers a rebuild.
//
// Do NOT set `resolver.disableHierarchicalLookup` here — pnpm keeps each
// package's dependencies in its own nested node_modules (symlinked from
// the content-addressable store), and hierarchical lookup is exactly what
// lets Metro walk up to find them. Disabling it breaks resolution of
// transitive deps like @expo/log-box.
const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, "../..");

const config = getDefaultConfig(projectRoot);

config.watchFolders = [workspaceRoot];

// Resolve the workspace packages to their real directories rather than to the
// `node_modules/@space-kharagpur/*` symlinks pnpm creates.
//
// This is not cosmetic. @expo/metro-config decides whether a file is a node
// module with a plain `filename.includes('node_modules')`, and
// babel-preset-expo refuses to inline `process.env.EXPO_PUBLIC_*` in anything
// it considers a node module. Reached through the symlink path,
// packages/api/src/client.ts therefore kept a literal
// `process.env.EXPO_PUBLIC_SUPABASE_URL` in the bundle — undefined at runtime,
// so every build silently fell back to the placeholder Supabase URL and no
// request could ever succeed. Mapped to the real path, the env vars inline
// normally.
config.resolver.extraNodeModules = {
  ...config.resolver.extraNodeModules,
  "@space-kharagpur/api": path.resolve(workspaceRoot, "packages/api"),
  "@space-kharagpur/ui": path.resolve(workspaceRoot, "packages/ui"),
};

module.exports = config;
