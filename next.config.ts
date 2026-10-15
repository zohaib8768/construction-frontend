import type { NextConfig } from "next";
const config: NextConfig = { output: "standalone", poweredByHeader: false, skipTrailingSlashRedirect: true, experimental: { cpus: 2 } };
export default config;
