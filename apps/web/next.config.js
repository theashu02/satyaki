const nextConfig = {
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ["@repo/ui"],
  allowedDevOrigins: ["nonpresidential-lukas-postaxial.ngrok-free.dev"],
  experimental: {
    optimizePackageImports: [
      "@base-ui/react",
      "@reduxjs/toolkit",
      "@tanstack/react-query",
      "ai",
      "@ai-sdk/react",
    ],
  },
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [{ hostname: "**" }],
    dangerouslyAllowLocalIP: globalThis.process?.env?.NODE_ENV !== "production",
  },
};

export default nextConfig;