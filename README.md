# Menutina Web

Entrada pública y estado de la beta. React, TypeScript strict, Vite, Tailwind, botón local basado en el patrón de shadcn/ui, Lucide, React Router y TanStack Query. La pantalla de beta consulta la readiness real y permite reintentar. Google, onboarding, menús, PWA y compras tienen sus propias fases en el backlog.

Con Node 22.23.5 y pnpm 10.34.9, desde este directorio:

```powershell
pnpm install --frozen-lockfile
Copy-Item .env.example .env
pnpm dev
```

Visitar http://127.0.0.1:5173. .env es opcional para los puertos locales por defecto. VITE_API_BASE_URL es pública y se incorpora en build. La API permite el origen configurado en WEB_ORIGIN. La tipografía Inter se sirve localmente. La imagen verduras.webp es una ilustración editorial original generada con ImageGen para esta fundación, sin atribución a una receta publicada. Identidad provisional.

```sh
pnpm format:check
pnpm api:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
docker build -t menutina-fe:local .
docker run --rm -p 127.0.0.1:8080:8080 menutina-fe:local
```

El test E2E usa respuestas controladas de readiness. Para usar Chrome ya instalado establecer PLAYWRIGHT_CHANNEL=chrome. El frontend desplegado en el puerto 8080 requiere ese origen autorizado en la API. El fallback de Nginx admite recargar rutas SPA. Usar --build-arg VITE_API_BASE_URL al preparar una imagen para otro origen.

Los tipos de src/api/schema.d.ts derivan de openapi/openapi.json. Para actualizar, copiar el contrato publicado por backend, ejecutar pnpm api:types, revisar tipos y volver a probar. api:check detecta diferencias locales. No hay acceso al otro repositorio durante instalación, build o CI.
