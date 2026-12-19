import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Colca', short_name: 'Colca', lang: 'es-PE', start_url: '/inventario', display: 'standalone',
    background_color: '#F3F7FF', theme_color: '#0B63F6',
    icons: [{ src: '/icono.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
