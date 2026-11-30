import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, isApiError, unwrap, type Schemas } from '@/api/client';
import { useUserId } from '@/features/auth/session';
import { meKey } from '@/features/account/member';
import { plansKey } from '@/features/planning/queries';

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
      void client.invalidateQueries({ queryKey: plansKey(userId) });
    },
  });
}

// Consultas de catálogo compartidas con Recetas.
export {
  useAllergens,
  useIngredientNames,
  useIngredientSearch,
  useRecipeGroups,
} from '@/features/catalog/queries';
