// Header bảo mật cho trang công khai (specs/security-headers.md). Dùng trong headers() của next.config.ts.
// /admin, /bo-me và /api không dùng bộ này: route handler tự đặt header chặt hơn.
export const PUBLIC_SECURITY_HEADERS = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
  {
    key: 'Content-Security-Policy',
    value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'; connect-src 'self'; upgrade-insecure-requests",
  },
];

// Mọi đường trừ /admin, /bo-me và /api (cú pháp path-to-regexp của Next.js).
export const PUBLIC_SOURCE = '/((?!admin(?:/|$)|bo-me(?:/|$)|api/).*)';
