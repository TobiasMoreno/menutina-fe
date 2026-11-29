import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, isApiError, unwrap, type Schemas } from '@/api/client';
import { useUserId } from '@/features/auth/session';
import { meKey } from '@/features/account/member';

export const preferencesKey = (userId: string) =>
  ['user', userId, 'preferences'] as const;

/** null cuando todavía no hay configuración. */
export function usePreferences() {
  const userId = useUserId();
  return useQuery({
    queryKey: preferencesKey(userId),
    queryFn: async () => {
      try {
        return await unwrap(api.GET('/api/v1/me/preferences'));
      } catch (error) {
        if (isApiError(error, 'PREFERENCES_NOT_SET')) return null;
        throw error;
      }
    },
  });
}
export function useSavePreferences() {
  const userId = useUserId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: Schemas['SavePreferencesDto']) =>
      unwrap(api.PUT('/api/v1/me/preferences', { body })),
    onSuccess: (result) => {
      client.setQueryData(preferencesKey(userId), result.preferences);
      void client.invalidateQueries({ queryKey: meKey(userId) });
    },
  });
}

// El catálogo es público para personas admitidas, pero se pide con su sesión.
export function useAllergens() {
  const userId = useUserId();
  return useQuery({
    queryKey: ['user', userId, 'catalog', 'allergens'],
    queryFn: () => unwrap(api.GET('/api/v1/allergens')),
    staleTime: 3_600_000,
  });
}
export function useRecipeGroups() {
  const userId = useUserId();
  return useQuery({
    queryKey: ['user', userId, 'catalog', 'groups'],
    queryFn: () => unwrap(api.GET('/api/v1/recipe-groups')),
    staleTime: 3_600_000,
  });
}
export function useIngredientSearch(q: string) {
  const userId = useUserId();
  return useQuery({
    queryKey: ['user', userId, 'catalog', 'ingredients', q],
    queryFn: () =>
      unwrap(
        api.GET('/api/v1/ingredients', { params: { query: { q, limit: 30 } } }),
      ),
    staleTime: 600_000,
  });
}
export function useIngredientNames(ids: string[]) {
  const userId = useUserId();
  const sorted = [...ids].sort();
  return useQuery({
    queryKey: [
      'user',
      userId,
      'catalog',
      'ingredients',
      'ids',
      sorted.join(','),
    ],
    queryFn: () =>
      unwrap(
        api.GET('/api/v1/ingredients', {
          params: { query: { ids: sorted.join(',') } },
        }),
      ),
    enabled: sorted.length > 0,
    staleTime: 600_000,
  });
}
