/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Mapbox GL requires this for proper CSS loading
  transpilePackages: ["mapbox-gl"],
};

module.exports = nextConfig;
