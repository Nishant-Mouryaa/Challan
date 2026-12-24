/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  compress: true,
  pageExtensions: ['jsx', 'js'],
  turbopack: {
    resolveAlias: {
      fs: {
        browser: './empty.js',
      },
    },
  },
};

module.exports = nextConfig;