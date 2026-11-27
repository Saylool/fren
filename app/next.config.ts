import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  webpack: (config, { isServer }) => {
    if (!isServer) {
      // @anchor-lang/core's browser build references Node built-ins it never uses in the browser.
      config.resolve.fallback = { ...(config.resolve.fallback ?? {}), fs: false, path: false, os: false, crypto: false };
    }
    // Optional pretty-printer pulled in by WalletConnect's logger.
    config.externals = [...(Array.isArray(config.externals) ? config.externals : []), "pino-pretty", "lokijs", "encoding"];
    return config;
  },
};

export default nextConfig;
