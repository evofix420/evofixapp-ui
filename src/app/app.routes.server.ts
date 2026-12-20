import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  {
    path: 'panel',
    renderMode: RenderMode.Client
  },
  {
    path: '**',
    renderMode: RenderMode.Client // Cambia a Client si no necesitas SEO en ninguna ruta
  }
];