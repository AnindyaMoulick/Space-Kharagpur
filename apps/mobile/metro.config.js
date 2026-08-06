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

module.exports = config;
