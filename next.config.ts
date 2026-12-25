// import type { NextConfig } from "next";

// const nextConfig: NextConfig = {
//   /* config options here */
// };

// export default nextConfig;
//production
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // output: "standalone",
  eslint: {
    ignoreDuringBuilds: true,
  },
  experimental: {
    serverActions: {
      // برای ورود گروهی فایل HTML بانک سوال (فایل‌های ذخیره‌شده مونتا بزرگ هستند)
      // کمی بیشتر از سقف ۱۰۰ مگابایتی فایل تا سربار ارسال درخواست هم جا شود.
      bodySizeLimit: "120mb",
    },
  },
  async redirects() {
    return [
      {
        source: "/1405",
        destination: "https://rangedanesh.ir/class/", // ⬅️ آدرس مقصد
        permanent: false, // ⬅️ false = 307 (موقت)، true = 308 (دائمی)
      },
    ];
  },
};

export default nextConfig;
