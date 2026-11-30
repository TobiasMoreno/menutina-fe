import { formatDecimal } from '@/features/recipes/model';
import type { Plan, PlanItem } from './queries';

export const slotLabels = { LUNCH: 'Almuerzo', DINNER: 'Cena' } as const;
export const planStatusLabels: Record<Plan['status'], string> = {
  PROPOSED: 'Propuesta',
  ACTIVE: 'Activo',
  ARCHIVED: 'Archivado',
};
/** Motivo de exclusión en singular y plural. */
export const exclusionLabels: Record<string, [string, string]> = {
  UNAVAILABLE_INGREDIENT: [
    'tiene ingredientes no disponibles',
    'tienen ingredientes no disponibles',
  ],
  INCOMPLETE_RECIPE: [
    'tiene datos incompletos o circulares',
    'tienen datos incompletos o circulares',
  ],
  INSUFFICIENT_EVIDENCE: [
    'no tiene información suficiente para confirmar tus restricciones',
    'no tienen información suficiente para confirmar tus restricciones',
  ],
  REJECTED_INGREDIENT: [
    'contiene algo que marcaste como “No lo como”',
    'contienen algo que marcaste como “No lo como”',
  ],
  ALLERGEN: [
    'contiene alérgenos que declaraste',
    'contienen alérgenos que declaraste',
  ],
  DIET: [
    'no es compatible con tu alimentación',
    'no son compatibles con tu alimentación',
  ],
};
export const incompatibleLabels: Record<string, string> = {
  UNAVAILABLE_INGREDIENT: 'tiene ingredientes no disponibles',
  INCOMPLETE_RECIPE: 'tiene datos incompletos',
  INSUFFICIENT_EVIDENCE: 'no tiene información suficiente',
  REJECTED_INGREDIENT: 'contiene algo que no comés',
  ALLERGEN: 'contiene un alérgeno que declaraste',
  DIET: 'no es compatible con tu alimentación',
};
export const gapLabels: Record<string, string> = {
  NO_ELIGIBLE_RECIPES: 'ninguna receta cumple tus restricciones.',
  REPEAT_INTERVAL:
    'todas las recetas aptas se repetirían antes de lo que elegiste.',
  INCOMPATIBLE: 'la receta copiada ya no es compatible con tus restricciones.',
};
export const nutrientLabels: Record<string, [string, string]> = {
  KCAL: ['Energía', 'kcal'],
  PROTEIN: ['Proteínas', 'g'],
  CARBS: ['Carbohidratos', 'g'],
  FAT: ['Grasas', 'g'],
};

/** Fecha civil a texto local sin pasar por el huso del navegador. */
export function formatDate(date: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat('es-AR', {
    ...options,
    timeZone: 'UTC',
  }).format(new Date(date + 'T00:00:00Z'));
}
export const addDays = (date: string, days: number) =>
  new Date(Date.parse(date + 'T00:00:00Z') + days * 86_400_000)
    .toISOString()
    .slice(0, 10);
export const localToday = () => {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 10);
};
export const percent = (x: number) => Math.round(x * 100) + '%';

/** Estado visible de un turno: siempre con texto, nunca sólo color. */
export function itemState(item: PlanItem): {
  label: string;
  tone: 'ok' | 'muted' | 'error';
} {
  if (item.status === 'PLANNED' && item.compatible === false)
    return { label: 'Incompatible con tus restricciones', tone: 'error' };
  if (item.status === 'AWAY') return { label: 'Fuera de casa', tone: 'muted' };
  if (item.status === 'REMOVED') return { label: 'Eliminada', tone: 'muted' };
  if (item.status === 'UNFILLED')
    return { label: 'Sin asignar', tone: 'error' };
  return { label: slotLabels[item.slot], tone: 'ok' };
}

export function dayTotalText(total: Plan['dayTotals'][number] | undefined) {
  if (!total || total.meals === 0) return null;
  const kcal = total.totals.KCAL;
  const protein = total.totals.PROTEIN;
  if (kcal === null && protein === null)
    return 'Aporte del día incompleto: faltan datos nutricionales.';
  return (
    'Por persona: ' +
    [
      kcal === null ? 'energía desconocida' : formatDecimal(kcal, 0) + ' kcal',
      protein === null
        ? 'proteínas desconocidas'
        : formatDecimal(protein, 1) + ' g de proteínas',
    ].join(' · ')
  );
}
