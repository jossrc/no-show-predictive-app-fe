import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  experimental: {
    useTypeScriptCli: true,
    // `src/proxy.ts` (restricción a loopback) bufferiza el cuerpo de cada solicitud y, por encima de
    // este valor, lo truncaría. Cubre la importación de reservas: hasta 20 MiB (máximo configurable
    // del backend) más el envoltorio multipart. El Route Handler rechaza antes, por
    // `Content-Length`, cualquier solicitud mayor que su propio límite.
    proxyClientMaxBodySize: '21mb',
  },
  // El indicador de Next.js es una herramienta técnica: solo acompaña a APP_ENV=development
  // (la presentación se resuelve en `src/lib/config/presentation.ts`; aquí no puede importarse).
  devIndicators: process.env.APP_ENV?.trim() === 'development' ? undefined : false,
};

export default nextConfig;
