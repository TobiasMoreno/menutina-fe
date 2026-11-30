import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, isApiError, unwrap, type Schemas } from '@/api/client';
import { useUserId } from '@/features/auth/session';

export type Plan = Schemas['PlanDto'];
export type PlanItem = Plan['items'][number];
export type PlanStatus = Plan['status'];
export const plansKey = (userId: string) =>
  ['user', userId, 'meal-plans'] as const;

export function usePlans(status?: PlanStatus) {
  const userId = useUserId();
  return useQuery({
    queryKey: [...plansKey(userId), 'list', status ?? 'all'],
    queryFn: () =>
      unwrap(
        api.GET('/api/v1/meal-plans', {
          params: { query: { limit: 10, status } },
        }),
      ),
  });
}
export function usePlan(id: string) {
  const userId = useUserId();
  return useQuery({
    queryKey: [...plansKey(userId), 'detail', id],
    queryFn: () =>
      unwrap(api.GET('/api/v1/meal-plans/{id}', { params: { path: { id } } })),
  });
}
/** null si todavía no hay menú activo. */
export function useActivePlan() {
  const userId = useUserId();
  return useQuery({
    queryKey: [...plansKey(userId), 'active'],
    queryFn: async () => {
      try {
        return await unwrap(api.GET('/api/v1/meal-plans/active'));
      } catch (error) {
        if (isApiError(error, 'NO_ACTIVE_PLAN')) return null;
        throw error;
      }
    },
  });
}
export function usePlanItem(planId: string, itemId: string, enabled: boolean) {
  const userId = useUserId();
  return useQuery({
    queryKey: [...plansKey(userId), 'items', planId, itemId],
    queryFn: () =>
      unwrap(
        api.GET('/api/v1/meal-plans/{id}/items/{itemId}', {
          params: { path: { id: planId, itemId } },
        }),
      ),
    enabled,
  });
}
export function useAlternatives(
  planId: string,
  itemId: string,
  enabled: boolean,
) {
  const userId = useUserId();
  return useQuery({
    queryKey: [...plansKey(userId), 'alternatives', planId, itemId],
    queryFn: () =>
      unwrap(
        api.GET('/api/v1/meal-plans/{id}/items/{itemId}/alternatives', {
          params: { path: { id: planId, itemId } },
        }),
      ),
    enabled,
  });
}

/** Tras escribir: el plan devuelto reemplaza su detalle y se recarga lo derivado. */
function useAfterWrite() {
  const userId = useUserId();
  const client = useQueryClient();
  return (plan: Plan) => {
    const key = plansKey(userId);
    client.setQueryData([...key, 'detail', plan.id], plan);
    for (const part of ['list', 'active', 'items', 'alternatives', 'shopping'])
      void client.invalidateQueries({ queryKey: [...key, part] });
  };
}

/**
 * La clave de idempotencia acompaña al cuerpo: reintentar la misma solicitud tras un corte
 * de red devuelve el mismo plan en lugar de crear otro.
 */
export function useGeneratePlan() {
  const after = useAfterWrite();
  return useMutation({
    mutationFn: ({
      key,
      body,
    }: {
      key: string;
      body: Schemas['CreatePlanDto'];
    }) =>
      unwrap(
        api.POST('/api/v1/meal-plans', {
          params: { header: { 'Idempotency-Key': key } },
          body,
        }),
      ),
    onSuccess: after,
  });
}
export function useDuplicatePlan(id: string) {
  const after = useAfterWrite();
  return useMutation({
    mutationFn: ({
      key,
      body,
    }: {
      key: string;
      body: Schemas['DuplicatePlanDto'];
    }) =>
      unwrap(
        api.POST('/api/v1/meal-plans/{id}/duplicate', {
          params: { path: { id }, header: { 'Idempotency-Key': key } },
          body,
        }),
      ),
    onSuccess: after,
  });
}
export function useActivatePlan(id: string) {
  const after = useAfterWrite();
  return useMutation({
    mutationFn: (body: Schemas['ActivatePlanDto']) =>
      unwrap(
        api.POST('/api/v1/meal-plans/{id}/activate', {
          params: { path: { id } },
          body,
        }),
      ),
    onSuccess: after,
  });
}
export function usePatchItem(planId: string) {
  const after = useAfterWrite();
  return useMutation({
    mutationFn: ({
      itemId,
      body,
    }: {
      itemId: string;
      body: Schemas['PatchItemDto'];
    }) =>
      unwrap(
        api.PATCH('/api/v1/meal-plans/{id}/items/{itemId}', {
          params: { path: { id: planId, itemId } },
          body,
        }),
      ),
    onSuccess: after,
  });
}
export function useSwapItems(planId: string) {
  const after = useAfterWrite();
  return useMutation({
    mutationFn: (body: Schemas['SwapItemsDto']) =>
      unwrap(
        api.POST('/api/v1/meal-plans/{id}/swap', {
          params: { path: { id: planId } },
          body,
        }),
      ),
    onSuccess: after,
  });
}
