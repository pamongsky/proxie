import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Izinkan HP di LAN akses dev server (untuk QR mobile teleprompter)
  allowedDevOrigins: ["192.168.1.8", "192.168.1.6", "192.168.1.*"],
};

export default nextConfig;
