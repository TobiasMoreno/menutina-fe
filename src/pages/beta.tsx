import { ArrowLeft, RefreshCw } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { checkReadiness } from '@/api/health';
import { Button } from '@/components/ui/button';
export function Beta() {
  const health = useQuery({
    queryKey: ['readiness'],
    queryFn: ({ signal }) => checkReadiness(signal),
    retry: false,
    refetchOnWindowFocus: false,
  });
  return (
    <main id="contenido" className="beta">
      <Link className="back" to="/">
        <ArrowLeft size={16} aria-hidden /> Volver al inicio
      </Link>
      <h1>Beta privada</h1>
      <p>
        Estamos preparando Menutina. Cuando abramos la beta, vas a poder
        ingresar con Google si recibiste una invitación.
      </p>
      <section className="connection">
        <h2>Conexión al servicio</h2>
        <p role="status">
          {health.isFetching
            ? 'Comprobando la conexión…'
            : health.isError
              ? 'No pudimos conectar con Menutina.'
              : 'El servicio está disponible.'}
        </p>
        <Button
          variant="secondary"
          disabled={health.isFetching}
          onClick={() => void health.refetch()}
        >
          <RefreshCw size={16} aria-hidden /> Volver a comprobar
        </Button>
      </section>
    </main>
  );
}
