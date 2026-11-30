import { z } from 'zod';
import type { Schemas } from '@/api/client';

export type RecipeInput = Schemas['RecipeInputDto'];
export type RecipeDetail = Schemas['RecipeDetailDto'];
export type RecipeVersion = Schemas['RecipeVersionDto'];
export type Evaluation = Schemas['EvaluationDto'];
export type Unit = RecipeInput['lines'][number]['unit'];
export type FoodState = RecipeInput['lines'][number]['state'];

export const unitLabels: Record<Unit, string> = {
  G: 'g',
  KG: 'kg',
  ML: 'ml',
  L: 'l',
  UNIT: 'unidad',
};
export const stateLabels: Record<FoodState, string> = {
  RAW: 'Crudo',
  COOKED: 'Cocido',
};
export const dietLabels: Record<string, string> = {
  VEGAN: 'Apta vegana',
  VEGETARIAN: 'Apta vegetariana',
  PESCATARIAN: 'Apta pescetariana',
  OMNIVORE: 'Omnívora',
};
export const gapLabels: Record<string, string> = {
  UNKNOWN: 'alimento desconocido',
  UNREVIEWED: 'cobertura sin revisar',
  CYCLE: 'composición circular',
};
export const missingLabels: Record<string, string> = {
  NO_VALUE: 'sin valor nutricional',
  NO_DENSITY: 'sin densidad para convertir ml',
  NO_UNIT_WEIGHT: 'sin peso por unidad',
  NO_YIELD: 'sin rendimiento crudo/cocido',
  NO_EDIBLE_FRACTION: 'sin fracción comestible',
};

/** Decimal exacto de la API con coma argentina, sin redondear más de lo pedido. */
export function formatDecimal(value: string, digits = 2): string {
  return new Intl.NumberFormat('es-AR', {
    maximumFractionDigits: digits,
  }).format(Number(value));
}
export function formatQuantity(quantity: string, unit: Unit): string {
  const amount = formatDecimal(quantity, 3);
  if (unit === 'UNIT')
    return amount + (amount === '1' ? ' unidad' : ' unidades');
  return amount + ' ' + unitLabels[unit];
}

const quantity = z
  .string()
  .trim()
  .regex(/^\d{1,10}(?:[.,]\d{1,6})?$/, 'Usá un número con hasta 6 decimales.')
  .refine((v) => Number(v.replace(',', '.')) > 0, 'Debe ser mayor que 0.');
export const recipeSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'El título debe tener al menos 3 caracteres.')
    .max(120, 'Hasta 120 caracteres.'),
  description: z.string().trim().max(1000, 'Hasta 1000 caracteres.'),
  servings: z.number().int().min(1).max(24),
  group: z.string().min(1, 'Elegí un grupo.'),
  tags: z
    .string()
    .refine(
      (v) => splitTags(v).every((t) => t.length >= 2 && t.length <= 32),
      'Cada etiqueta lleva de 2 a 32 caracteres.',
    )
    .refine((v) => splitTags(v).length <= 10, 'Hasta 10 etiquetas.'),
  steps: z
    .array(
      z.object({
        text: z
          .string()
          .trim()
          .min(3, 'Cada paso lleva al menos 3 caracteres.')
          .max(1000, 'Hasta 1000 caracteres.'),
      }),
    )
    .min(1, 'Agregá al menos un paso.')
    .max(30, 'Hasta 30 pasos.'),
  lines: z
    .array(
      z.object({
        ingredientId: z.string(),
        name: z.string(),
        quantity,
        unit: z.enum(['G', 'KG', 'ML', 'L', 'UNIT']),
        state: z.enum(['RAW', 'COOKED']),
        note: z.string().trim().max(120, 'Hasta 120 caracteres.'),
      }),
    )
    .min(1, 'Agregá al menos un ingrediente.')
    .max(40, 'Hasta 40 ingredientes.'),
});
export type RecipeForm = z.infer<typeof recipeSchema>;

export function splitTags(text: string): string[] {
  return text
    .split(',')
    .map((t) => t.trim().replace(/\s+/g, ' '))
    .filter(Boolean);
}
export const emptyRecipe: RecipeForm = {
  title: '',
  description: '',
  servings: 2,
  group: '',
  tags: '',
  steps: [{ text: '' }],
  lines: [],
};
export function toForm(v: RecipeVersion): RecipeForm {
  return {
    title: v.title,
    description: v.description,
    servings: v.servings,
    group: v.group,
    tags: v.tags.join(', '),
    steps: v.steps.map((text) => ({ text })),
    lines: v.lines.map((l) => ({
      ingredientId: l.ingredientId,
      name: l.ingredientName,
      quantity: l.quantity.replace('.', ','),
      unit: l.unit,
      state: l.state,
      note: l.note ?? '',
    })),
  };
}
export function toInput(form: RecipeForm): RecipeInput {
  return {
    title: form.title,
    description: form.description,
    servings: form.servings,
    group: form.group,
    tags: splitTags(form.tags),
    steps: form.steps.map((s) => s.text),
    lines: form.lines.map((l) => ({
      ingredientId: l.ingredientId,
      quantity: l.quantity.replace(',', '.'),
      unit: l.unit,
      state: l.state,
      note: l.note.trim() || null,
    })),
  };
}
