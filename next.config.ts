import type { NextConfig } from "next";

// Validate environment variables at build/startup time
// This import triggers the validation on module load
import '@/lib/env';

const nextConfig: NextConfig = {
  /* config options here */
};

export default nextConfig;
