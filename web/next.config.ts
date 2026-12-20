import type { NextConfig } from "next";

// FastAPI backend adresi. Yalnızca yerel (loopback) demo içindir.
const BACKEND_URL = (process.env.BACKEND_URL ?? "http://127.0.0.1:8000").replace(/\/+$/, "");

const nextConfig: NextConfig = {
  agentRules: false,
  // Tarayıcıdan gelen göreli /api isteklerini backend'e aktarır (aynı-origin).
  // Yalnızca dashboard'un kullandığı demo uçları yönlendirilir; cihaz uçları
  // (/api/device/v1/*) bilinçli olarak dışarıda bırakılır. İş mantığı yoktur.
  async rewrites() {
    return [
      { source: "/api/health", destination: `${BACKEND_URL}/api/health` },
      { source: "/api/state", destination: `${BACKEND_URL}/api/state` },
      { source: "/api/son-goruntu", destination: `${BACKEND_URL}/api/son-goruntu` },
      { source: "/api/demo/:action(scan|clear)", destination: `${BACKEND_URL}/api/demo/:action` },
      { source: "/api/plates/:action(add|remove)", destination: `${BACKEND_URL}/api/plates/:action` },
      { source: "/api/plate-routing", destination: `${BACKEND_URL}/api/plate-routing` },
      { source: "/api/demo/plate-image", destination: `${BACKEND_URL}/api/demo/plate-image` },
      { source: "/api/system", destination: `${BACKEND_URL}/api/system` },
    ];
  },
};

export default nextConfig;
