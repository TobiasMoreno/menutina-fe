import { useQuery } from '@tanstack/react-query';
import { api, unwrap, type Schemas } from '@/api/client';
import { useUserId } from '@/features/auth/session';

export type Ingredient = Schemas['IngredientDto'];
export type Evidence = Schemas['EvidenceDto'];
export type CodeLabel = Schemas['CodeLabelDto'];

// El catálogo es común a personas admitidas, pero se pide con su sesión y su clave de usuario.
const catalogKey = (userId: string, ...rest: unknown[]) =>
  ['user', userId, 'catalog', ...rest] as const;

export function useAllergens() {
  const userId = useUserId();
  return useQuery({
    queryKey: catalogKey(userId, 'allergens'),
    queryFn: () => unwrap(api.GET('/api/v1/allergens')),
    staleTime: 3_600_000,
  });
}
export function useRecipeGroups() {
  const userId = useUserId();
  return useQuery({
    queryKey: catalogKey(userId, 'groups'),
    queryFn: () => unwrap(api.GET('/api/v1/recipe-groups')),
    staleTime: 3_600_000,
  });
}
/** Etiqueta legible de un código, o el código si todavía no cargó. */
export function labelOf(list: CodeLabel[] | undefined, code: string) {
  return list?.find((c) => c.code === code)?.label ?? code;
}
/** Busca por nombre o alias, sin distinguir tildes. */
export function useIngredientSearch(q: string, limit = 30) {
  const userId = useUserId();
  return useQuery({
    queryKey: catalogKey(userId, 'ingredients', q, limit),
    queryFn: () =>
      unwrap(
        api.GET('/api/v1/ingredients', { params: { query: { q, limit } } }),
      ),
    select: (page) => page.items,
    staleTime: 600_000,
  });
}
/** Resuelve IDs guardados, incluso alimentos que dejaron de estar disponibles. */
export function useIngredientNames(ids: string[]) {
  const userId = useUserId();
  const sorted = [...new Set(ids)].sort();
  return useQuery({
    queryKey: catalogKey(userId, 'ingredients', 'ids', sorted.join(',')),
    queryFn: () =>
      unwrap(
        api.GET('/api/v1/ingredients', {
          params: { query: { ids: sorted.join(',') } },
        }),
      ),
    select: (page) => page.items,
    enabled: sorted.length > 0,
    staleTime: 600_000,
  });
}
