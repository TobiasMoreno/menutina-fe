import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { api, unwrap, type Schemas } from '@/api/client';
import { useUserId } from '@/features/auth/session';
import { recipesKey } from '@/features/recipes/queries';

export type EditorialRecipe = Schemas['EditorialRecipeDto'];
export type RecipeStatus = EditorialRecipe['versions'][number]['status'];
export type EditorialAction = Schemas['TransitionDto']['action'];
export type ImageLicense = Schemas['RecipeImageDto']['license'];

const editorialKey = (userId: string) =>
  ['user', userId, 'admin', 'recipes'] as const;

export const statusLabels: Record<RecipeStatus, string> = {
  DRAFT: 'Borrador',
  PENDING_REVIEW: 'En revisión',
  APPROVED: 'Aprobada',
  PUBLISHED: 'Publicada',
  ARCHIVED: 'Archivada',
};
export const licenseLabels: Record<ImageLicense, string> = {
  OWN: 'Propia',
  GENERATED: 'Generada',
  LICENSED: 'Con derechos comerciales comprobados',
};

export function useEditorialList(status: RecipeStatus | '') {
  const userId = useUserId();
  return useInfiniteQuery({
    queryKey: [...editorialKey(userId), 'list', status],
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET('/api/v1/admin/recipes', {
          params: {
            query: { status: status || undefined, cursor: pageParam },
          },
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
}
export function useEditorialRecipe(id: string) {
  const userId = useUserId();
  return useQuery({
    queryKey: [...editorialKey(userId), 'detail', id],
    queryFn: () =>
      unwrap(
        api.GET('/api/v1/admin/recipes/{id}', { params: { path: { id } } }),
      ),
  });
}
/** Las escrituras editoriales cambian también el catálogo que ven las personas. */
function useAfterWrite() {
  const userId = useUserId();
  const client = useQueryClient();
  return (data: EditorialRecipe) => {
    client.setQueryData([...editorialKey(userId), 'detail', data.id], data);
    void client.invalidateQueries({
      queryKey: [...editorialKey(userId), 'list'],
    });
    void client.invalidateQueries({ queryKey: recipesKey(userId) });
  };
}
export function useCreateEditorial() {
  const after = useAfterWrite();
  return useMutation({
    mutationFn: (body: Schemas['EditorialRecipeInputDto']) =>
      unwrap(api.POST('/api/v1/admin/recipes', { body })),
    onSuccess: after,
  });
}
export function useAddDraft(id: string) {
  const after = useAfterWrite();
  return useMutation({
    mutationFn: (body: Schemas['NewDraftDto']) =>
      unwrap(
        api.POST('/api/v1/admin/recipes/{id}/versions', {
          params: { path: { id } },
          body,
        }),
      ),
    onSuccess: after,
  });
}
export function useTransition(id: string) {
  const after = useAfterWrite();
  return useMutation({
    mutationFn: ({
      version,
      ...body
    }: Schemas['TransitionDto'] & { version: number }) =>
      unwrap(
        api.POST('/api/v1/admin/recipes/{id}/versions/{version}/transitions', {
          params: { path: { id, version } },
          body,
        }),
      ),
    onSuccess: after,
  });
}
export function useUploadImage() {
  return useMutation({
    mutationFn: (input: {
      file: File;
      license: ImageLicense;
      credit: string;
    }) =>
      unwrap(
        api.POST('/api/v1/admin/recipe-images', {
          // El cuerpo viaja como multipart; el navegador fija el boundary.
          body: { file: '', license: input.license, credit: input.credit },
          bodySerializer: () => {
            const data = new FormData();
            data.set('license', input.license);
            data.set('credit', input.credit);
            data.set('file', input.file);
            return data;
          },
        }),
      ),
  });
}
