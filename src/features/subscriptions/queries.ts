import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { api, unwrap, type Schemas } from '@/api/client';
import { useUserId } from '@/features/auth/session';

export type CommercialPlan = Schemas['CommercialPlanDto'];
export type Subscription = Schemas['SubscriptionDto'];
export type Assignment = Schemas['AssignmentDto'];

const subscriptionKey = (userId: string) =>
  ['user', userId, 'subscription'] as const;

export function usePlans() {
  const userId = useUserId();
  return useQuery({
    queryKey: [...subscriptionKey(userId), 'plans'],
    queryFn: () => unwrap(api.GET('/api/v1/subscriptions/plans')),
    staleTime: 5 * 60_000,
  });
}
export function useSubscription() {
  const userId = useUserId();
  return useQuery({
    queryKey: [...subscriptionKey(userId), 'mine'],
    queryFn: () => unwrap(api.GET('/api/v1/me/subscription')),
  });
}
export function useSimulate() {
  const userId = useUserId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (planCode: string) =>
      unwrap(
        api.POST('/api/v1/me/subscription/simulate', { body: { planCode } }),
      ),
    onSuccess: (result) =>
      client.setQueryData([...subscriptionKey(userId), 'mine'], result),
  });
}

export function useAssignments() {
  const userId = useUserId();
  return useInfiniteQuery({
    queryKey: [...subscriptionKey(userId), 'admin'],
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET('/api/v1/admin/subscriptions', {
          params: { query: { cursor: pageParam } },
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
}
export function useAssign() {
  const userId = useUserId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { userId: string; planCode: string | null }) =>
      unwrap(
        api.PUT('/api/v1/admin/subscriptions/{userId}', {
          params: { path: { userId: input.userId } },
          body: { planCode: input.planCode },
        }),
      ),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: subscriptionKey(userId) }),
  });
}

export const sourceLabels: Record<Subscription['source'], string> = {
  DEFAULT: 'Plan inicial',
  SIMULATED: 'Simulado por vos',
  ADMIN: 'Asignado por administración',
};
