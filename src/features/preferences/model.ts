import { z } from 'zod';
import type { Schemas } from '@/api/client';

export type Preferences = Schemas['PreferencesDto'];
export type Diet = Schemas['Diet'];
export type IngredientKind = Schemas['IngredientPreferenceKind'];
export type RestrictionKind = Schemas['RestrictionKind'];
export type Preset = Schemas['PlanningPreset'];

export const dietLabels: Record<Diet, string> = {
  OMNIVORE: 'Como de todo',
  PESCATARIAN: 'Pescetariana',
  VEGETARIAN: 'Vegetariana',
  VEGAN: 'Vegana',
};
export const ingredientLabels: Record<IngredientKind, string> = {
  FAVORITE: 'Favorito',
  ACCEPTED: 'Lo como',
  REJECTED: 'No lo como',
};
export const restrictionLabels: Record<RestrictionKind, string> = {
  ALLERGY: 'Alergia',
  INTOLERANCE: 'Intolerancia',
};
export const presetLabels: Record<Preset, { title: string; detail: string }> = {
  BALANCED: {
    title: 'Equilibrado',
    detail: 'Gustos, nutrición y compras por igual.',
  },
  FITNESS: { title: 'Fitness', detail: 'Prioriza acercarse a tus objetivos.' },
  VARIETY: {
    title: 'Variedad',
    detail: 'Más platos distintos y tus favoritos.',
  },
  EFFICIENT_SHOPPING: {
    title: 'Compras eficientes',
    detail: 'Reutiliza ingredientes durante la semana.',
  },
  CUSTOM: {
    title: 'Personalizado',
    detail: 'Elegís cuánto pesa cada criterio.',
  },
};
export const SLOTS_PER_WEEK = 14;

const weight = z.number().min(0, 'Mínimo 0.').max(10, 'Máximo 10.');
/** Validación de experiencia. El servidor vuelve a validar todo. */
export const preferencesSchema = z
  .object({
    people: z
      .number()
      .int()
      .min(1, 'Al menos 1 persona.')
      .max(12, 'Hasta 12 personas.'),
    diet: z.enum(['OMNIVORE', 'PESCATARIAN', 'VEGETARIAN', 'VEGAN']),
    minRepeatDays: z.number().int().min(0).max(30),
    preset: z.enum([
      'BALANCED',
      'FITNESS',
      'VARIETY',
      'EFFICIENT_SHOPPING',
      'CUSTOM',
    ]),
    weights: z.object({ taste: weight, nutrition: weight, shopping: weight }),
    ingredients: z.record(
      z.string(),
      z.enum(['FAVORITE', 'ACCEPTED', 'REJECTED']),
    ),
    restrictions: z.record(z.string(), z.enum(['ALLERGY', 'INTOLERANCE'])),
    frequencies: z.record(z.string(), z.number().int().min(0).max(14)),
  })
  .superRefine((value, ctx) => {
    const total = Object.values(value.frequencies).reduce((a, b) => a + b, 0);
    if (total > SLOTS_PER_WEEK)
      ctx.addIssue({
        code: 'custom',
        path: ['frequencies'],
        message:
          'Las frecuencias suman más que los 14 almuerzos y cenas de la semana.',
      });
    const w = value.weights;
    if (value.preset === 'CUSTOM' && w.taste + w.nutrition + w.shopping <= 0)
      ctx.addIssue({
        code: 'custom',
        path: ['weights'],
        message: 'Al menos un criterio tiene que pesar más que 0.',
      });
  });
export type PreferencesForm = z.infer<typeof preferencesSchema>;

export const emptyForm: PreferencesForm = {
  people: 2,
  diet: 'OMNIVORE',
  minRepeatDays: 7,
  preset: 'BALANCED',
  weights: { taste: 1, nutrition: 1, shopping: 1 },
  ingredients: {},
  restrictions: {},
  frequencies: {},
};
export function toForm(p: Preferences): PreferencesForm {
  return {
    people: p.people,
    diet: p.diet,
    minRepeatDays: p.minRepeatDays,
    preset: p.preset,
    weights: p.weights,
    ingredients: Object.fromEntries(
      p.ingredients.map((i) => [i.ingredientId, i.kind]),
    ),
    restrictions: Object.fromEntries(
      p.restrictions.map((r) => [r.allergen, r.kind]),
    ),
    frequencies: Object.fromEntries(
      p.groupFrequencies.map((g) => [g.group, g.perWeek]),
    ),
  };
}
export function toRequest(
  form: PreferencesForm,
  expectedRevision: number | null,
  completeOnboarding = false,
): Schemas['SavePreferencesDto'] {
  return {
    expectedRevision,
    completeOnboarding,
    people: form.people,
    diet: form.diet,
    minRepeatDays: form.minRepeatDays,
    preset: form.preset,
    ...(form.preset === 'CUSTOM' ? { weights: form.weights } : {}),
    ingredients: Object.entries(form.ingredients).map(
      ([ingredientId, kind]) => ({
        ingredientId,
        kind,
      }),
    ),
    restrictions: Object.entries(form.restrictions).map(([allergen, kind]) => ({
      allergen,
      kind,
    })),
    groupFrequencies: Object.entries(form.frequencies).map(
      ([group, perWeek]) => ({
        group,
        perWeek,
      }),
    ),
  };
}
