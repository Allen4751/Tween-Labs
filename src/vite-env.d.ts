/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface AppBuildInfo {
  version: string;
  buildTime: string;
  gitCommit: string;
  defaultLiveUrl: string;
}

declare const __APP_BUILD_INFO__: AppBuildInfo;
