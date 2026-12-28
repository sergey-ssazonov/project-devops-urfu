/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  output: "standalone",
  // Image sources are same-origin API paths, with no host-specific allowlist.
};

export default nextConfig;
