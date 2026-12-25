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
    optimizePackageImports: ["@base-ui/react"],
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
    ],
  },
};

export default nextConfig;
