import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { api, unwrap, type Schemas } from '@/api/client';
import { useUserId } from '@/features/auth/session';
import type { RecipeInput } from './model';

export type RecipeScope = 'mine' | 'catalog' | 'favorites';
export const recipesKey = (userId: string) =>
  ['user', userId, 'recipes'] as const;

export function useRecipeList(scope: RecipeScope, q: string) {
  const userId = useUserId();
  return useInfiniteQuery({
    queryKey: [...recipesKey(userId), 'list', scope, q],
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET('/api/v1/recipes', {
          params: {
            query: { scope, q: q || undefined, cursor: pageParam, limit: 20 },
          },
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
}
export function useRecipe(id: string) {
  const userId = useUserId();
  return useQuery({
    queryKey: [...recipesKey(userId), 'detail', id],
    queryFn: () =>
      unwrap(api.GET('/api/v1/recipes/{id}', { params: { path: { id } } })),
  });
}
export function useRecipeVersion(id: string, version: number) {
  const userId = useUserId();
  return useQuery({
    queryKey: [...recipesKey(userId), 'detail', id, 'version', version],
    queryFn: () =>
      unwrap(
        api.GET('/api/v1/recipes/{id}/versions/{version}', {
          params: { path: { id, version } },
        }),
      ),
  });
}
/** Tras escribir, se recargan listas y detalle: no hay fuentes de verdad paralelas. */
function useInvalidate() {
  const userId = useUserId();
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: recipesKey(userId) });
}
export function useCreateRecipe() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: RecipeInput) =>
      unwrap(api.POST('/api/v1/recipes', { body })),
    onSuccess: () => invalidate(),
  });
}
export function useUpdateRecipe(id: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: Schemas['UpdateRecipeDto']) =>
      unwrap(
        api.PUT('/api/v1/recipes/{id}', { params: { path: { id } }, body }),
      ),
    onSuccess: () => invalidate(),
  });
}
export function useDeleteRecipe(id: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: () =>
      unwrap(api.DELETE('/api/v1/recipes/{id}', { params: { path: { id } } })),
    onSuccess: () => invalidate(),
  });
}
export function useToggleFavorite(id: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (favorite: boolean) => {
      const params = { params: { path: { recipeId: id } } };
      return unwrap(
        favorite
          ? api.PUT('/api/v1/favorites/{recipeId}', params)
          : api.DELETE('/api/v1/favorites/{recipeId}', params),
      );
    },
    onSuccess: () => invalidate(),
  });
}
/** Imagen editorial: se pide con la sesión y se muestra como URL local temporal. */
export function useRecipeImage(imageId: string | null) {
  const userId = useUserId();
  return useQuery({
    queryKey: ['user', userId, 'recipe-image', imageId],
    queryFn: async () => {
      const blob = await unwrap(
        api.GET('/api/v1/recipe-images/{id}', {
          params: { path: { id: imageId as string } },
          parseAs: 'blob',
        }),
      );
      return URL.createObjectURL(blob as Blob);
    },
    enabled: Boolean(imageId),
    staleTime: Infinity,
  });
}
