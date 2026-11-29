# Menutina Web

Entrada pública, ingreso con Google (PKCE con supabase-js, sólo Auth) y zona privada /app: admisión por invitación, onboarding de cuatro pasos, preferencias, objetivos nutricionales opcionales y cuenta (zona horaria, descarga de datos, cierre de sesión y eliminación). React, TypeScript strict, Vite, Tailwind, componentes locales con el patrón de shadcn/ui, Lucide, React Router, TanStack Query, React Hook Form, Zod y openapi-fetch tipado desde el contrato. Las claves privadas de Query empiezan con el id de usuario y se purgan al salir o cambiar de cuenta. Menús, PWA y compras tienen sus propias fases en el backlog.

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

Los E2E compilan con `--mode e2e` (.env.e2e sin secretos, salida dist-e2e), inyectan una sesión sintética y simulan la API. El login con Google real queda fuera de las pruebas habituales. Para usar Chrome ya instalado establecer PLAYWRIGHT_CHANNEL=chrome. El frontend desplegado en el puerto 8080 requiere ese origen autorizado en la API. El fallback de Nginx admite recargar rutas SPA. Usar --build-arg VITE_API_BASE_URL, VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY al preparar la imagen.

Los tipos de src/api/schema.d.ts derivan de openapi/openapi.json. Para actualizar, copiar el contrato publicado por backend, ejecutar pnpm api:types, revisar tipos y volver a probar. api:check detecta diferencias locales. No hay acceso al otro repositorio durante instalación, build o CI.
