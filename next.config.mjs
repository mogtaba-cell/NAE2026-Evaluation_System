// Security headers on every page and API response.
const security = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  // the camera is used to photograph boxes and IDs at collections; nothing else is needed
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'; form-action 'self'" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" }
];
export default {
  poweredByHeader: false,
  // ExcelJS is loaded from node_modules at run time on the server instead of being bundled (one of its zip helpers
  // mentions an optional Amazon S3 package that is never used here).
  serverExternalPackages: ["exceljs"],
  async headers() {
    return [
      { source: "/:path*", headers: security }
    ];
  }
};
