// expo-sqlite's web implementation bundles a wa-sqlite.wasm file. Metro's default asset
// extension list does not include "wasm", so on web the bundler fails to resolve
// "./wa-sqlite/wa-sqlite.wasm" from node_modules/expo-sqlite/web/worker.ts. Registering "wasm" as
// an asset extension lets Metro treat it as a static asset instead of trying (and failing) to
// parse it as source.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('wasm');

module.exports = config;
