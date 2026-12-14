/** @type {import('next').NextConfig} */
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
const staticExport = process.env.STATIC_EXPORT === "1";

const nextConfig = {
  ...(staticExport ? { output: "export" } : {}),
  trailingSlash: true,
  basePath,
  assetPrefix: basePath || undefined,
  images: { unoptimized: true },
  serverExternalPackages: ["pg"],
  // En desarrollo/servidor los JSON salen de PostGIS.
  // En la exportación estática se sirven los archivos de web/public/data.
  ...(staticExport
    ? {}
    : {
        async rewrites() {
          return {
            beforeFiles: [{ source: "/data/:archivo", destination: "/api/datos/:archivo" }],
          };
        },
      }),
};

export default nextConfig;
