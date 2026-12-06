/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingIncludes: {
    '/bloodlines': ['./data/*.json'],
  },
};
export default nextConfig;
