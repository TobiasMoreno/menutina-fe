import { ArrowUpRight, CalendarDays, ShoppingBasket } from 'lucide-react';
import { Link } from 'react-router';
import { buttonVariants } from '@/components/ui/button';

export function Welcome() {
  return (
    <main id="contenido" className="welcome">
      <div className="cover">
        <section className="cover-copy" aria-labelledby="title">
          <h1 id="title">
            Tu menú,
            <br />
            tu rutina<span>.</span>
          </h1>
          <p>
            Almuerzos, cenas y una lista de compras pensados para tu semana.
          </p>
          <div className="actions">
            <Link className={buttonVariants()} to="/ingresar">
              Ingresar
            </Link>
            <Link
              className={buttonVariants({ variant: 'secondary' })}
              to="/beta"
            >
              Conocer la beta <ArrowUpRight size={18} aria-hidden />
            </Link>
          </div>
        </section>
        <figure className="cover-art">
          <img
            src="/verduras.webp"
            width="1200"
            height="1200"
            alt="Ilustración de tomates, zapallo, zanahoria y hojas sobre un repasador."
            fetchPriority="high"
          />
        </figure>
      </div>
      <section
        className="details"
        aria-label="Qué podés organizar con Menutina"
      >
        <article>
          <CalendarDays aria-hidden />
          <div>
            <h2>Un menú a tu medida</h2>
            <p>
              Tus gustos, tus restricciones y la cantidad de personas que se
              sientan a la mesa.
            </p>
          </div>
        </article>
        <article>
          <ShoppingBasket aria-hidden />
          <div>
            <h2>Las compras de la semana</h2>
            <p>
              Los ingredientes de tus comidas, reunidos por rubro y con sus
              cantidades.
            </p>
          </div>
        </article>
      </section>
    </main>
  );
}
