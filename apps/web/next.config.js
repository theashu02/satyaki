function buildApiTemplatesRemotePattern() {
  const raw =
    globalThis.process?.env?.NEXT_PUBLIC_API_URL || "http://localhost:4000";
  try {
    const parsed = new URL(raw);
    return {
      protocol: parsed.protocol.replace(":", ""),
      hostname: parsed.hostname,
      ...(parsed.port ? { port: parsed.port } : {}),
      pathname: "/api/images/templates/**",
    };
  } catch {
    return null;
  }
}

const apiTemplatesRemotePattern = buildApiTemplatesRemotePattern();

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ["@repo/ui"],
  allowedDevOrigins: [
    "nonpresidential-lukas-postaxial.ngrok-free.dev",
  ],
  experimental: {
    optimizePackageImports: [
      "@base-ui/react",
      "lucide-react",
      "ai",
      "@ai-sdk/react",
    ],
  },
  images: {
    dangerouslyAllowLocalIP: true,
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "http",
        hostname: "localhost",
        port: "9000",
        pathname: "/generated-images/**",
      },
      ...(apiTemplatesRemotePattern ? [apiTemplatesRemotePattern] : []),
    ],
  },
};

export default nextConfig;
