import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, isApiError, unwrap, type Schemas } from '@/api/client';
import { useUserId } from '@/features/auth/session';
import { plansKey } from '@/features/planning/queries';

export type ShoppingList = Schemas['ShoppingListDto'];
export type ShoppingRow = ShoppingList['sections'][number]['rows'][number];
export interface ShoppingQuery {
  period: ShoppingList['period'];
  week: number;
  month?: string;
  category?: string;
  show: 'pending' | 'all';
}
const shoppingKey = (userId: string, planId: string) =>
  [...plansKey(userId), 'shopping', planId] as const;
const params = (planId: string, q: ShoppingQuery) => ({
  path: { id: planId },
  query: {
    period: q.period,
    week: q.period === 'week' ? q.week : undefined,
    month: q.period === 'month' ? q.month : undefined,
    category: q.category,
    show: q.show,
  },
});

export function useShoppingList(planId: string, q: ShoppingQuery) {
  const userId = useUserId();
  return useQuery({
    queryKey: [...shoppingKey(userId, planId), q],
    queryFn: () =>
      unwrap(
        api.GET('/api/v1/meal-plans/{id}/shopping-list', {
          params: params(planId, q),
        }),
      ),
    // Al cambiar de período se conserva la lista anterior: las pestañas no desaparecen.
    placeholderData: (previous) => previous,
  });
}
/** Lo comprado cambia todas las vistas: se recargan juntas. */
export function useSetPurchases(planId: string) {
  const userId = useUserId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: Schemas['SetPurchasesDto']) =>
      unwrap(
        api.PUT('/api/v1/meal-plans/{id}/purchases', {
          params: { path: { id: planId } },
          body,
        }),
      ),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: shoppingKey(userId, planId) }),
    onError: (error) => {
      if (
        isApiError(error, 'SHOPPING_LIST_CHANGED') ||
        isApiError(error, 'PLAN_NOT_ACTIVE')
      )
        return client.invalidateQueries({ queryKey: plansKey(userId) });
    },
  });
}
/** Texto para WhatsApp: el servidor lo arma desde la misma proyección. */
export async function fetchShoppingText(planId: string, q: ShoppingQuery) {
  const text = await unwrap(
    api.GET('/api/v1/meal-plans/{id}/shopping-list/text', {
      params: params(planId, q),
      parseAs: 'text',
    }),
  );
  return text as unknown as string;
}
export async function fetchShoppingPdf(planId: string, q: ShoppingQuery) {
  const blob = await unwrap(
    api.GET('/api/v1/meal-plans/{id}/shopping-list/pdf', {
      params: params(planId, q),
      parseAs: 'blob',
    }),
  );
  return blob as unknown as Blob;
}
