import { CircleAlert, ShieldCheck } from 'lucide-react';
import { labelOf, useAllergens } from '@/features/catalog/queries';
import {
  dietLabels,
  formatDecimal,
  gapLabels,
  missingLabels,
  type Evaluation,
  type RecipeVersion,
} from './model';

/** Alérgenos y alimentación con su nivel de evidencia: nunca se presume ausencia. */
export function EvidenceSummary({
  evidence,
  names,
}: {
  evidence: Evaluation['evidence'];
  names: Map<string, string>;
}) {
  const allergens = useAllergens();
  const listed = evidence.allergens.map((a) => labelOf(allergens.data, a));
  return (
    <div className="stack">
      <p className="evidence-line">
        <strong>Alérgenos:</strong>{' '}
        {listed.length > 0
          ? 'contiene ' + listed.join(', ') + '.'
          : evidence.complete
            ? 'ninguno declarado en los ingredientes revisados.'
            : 'sin información suficiente.'}
      </p>
      <p className="evidence-line">
        <strong>Alimentación:</strong>{' '}
        {evidence.dietClass
          ? dietLabels[evidence.dietClass]
          : 'sin información suficiente.'}
      </p>
      {evidence.complete ? (
        <p className="hint">
          <ShieldCheck size={16} aria-hidden /> Evidencia completa para los
          ingredientes y sus derivados. Revisá igualmente las etiquetas: no
          podemos certificar contaminación cruzada.
        </p>
      ) : (
        <div className="status status-error" role="note">
          <CircleAlert size={18} aria-hidden />
          <span>
            Evidencia incompleta:{' '}
            {evidence.gaps
              .map(
                (g) =>
                  gapLabels[g.kind] +
                  ' (' +
                  g.ingredientIds.map((id) => names.get(id) ?? id).join(', ') +
                  ')',
              )
              .join('; ')}
            . Esta receta no se considera apta para restricciones.
          </span>
        </div>
      )}
    </div>
  );
}

const rows = [
  { key: 'kcal', label: 'Energía', unit: 'kcal', digits: 0 },
  { key: 'protein', label: 'Proteínas', unit: 'g', digits: 1 },
  { key: 'carbs', label: 'Carbohidratos', unit: 'g', digits: 1 },
  { key: 'fat', label: 'Grasas', unit: 'g', digits: 1 },
] as const;

/** Aporte por porción. Un dato faltante se muestra como incompleto, nunca como cero. */
export function NutritionTable({
  nutrition,
  names,
}: {
  nutrition: Evaluation['nutrition'];
  names: Map<string, string>;
}) {
  // Motivos únicos de todos los nutrientes: se listan una sola vez bajo la tabla.
  const missing = [
    ...new Set(
      rows.flatMap(({ key }) =>
        nutrition[key].missing.map(
          (m) =>
            (names.get(m.ingredientId) ?? m.ingredientId) +
            ': ' +
            missingLabels[m.reason],
        ),
      ),
    ),
  ].sort();
  return (
    <>
      <table className="targets">
        <caption className="sr-only">Aporte nutricional por porción</caption>
        <thead>
          <tr>
            <th scope="col">Nutriente</th>
            <th scope="col">Por porción</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ key, label, unit, digits }) => {
            const value = nutrition[key];
            return (
              <tr key={key}>
                <th scope="row">{label}</th>
                <td>
                  {value.perServing !== null ? (
                    formatDecimal(value.perServing, digits) + ' ' + unit
                  ) : (
                    <span className="incomplete">Incompleto</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {missing.length > 0 && (
        <div className="stack">
          <p className="hint">Faltan datos para completar el cálculo:</p>
          <ul className="missing-list">
            {missing.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

export const namesOf = (version: RecipeVersion) =>
  new Map(version.lines.map((l) => [l.ingredientId, l.ingredientName]));
