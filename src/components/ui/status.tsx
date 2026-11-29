import type { ReactNode } from 'react';
import { CircleAlert, CircleCheck, Info } from 'lucide-react';

/** Mensaje con ícono y texto: nunca depende sólo del color. */
export function Status({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'error' | 'success';
  children: ReactNode;
}) {
  const Icon =
    tone === 'error' ? CircleAlert : tone === 'success' ? CircleCheck : Info;
  return (
    <p
      className={'status status-' + tone}
      role={tone === 'error' ? 'alert' : 'status'}
    >
      <Icon size={18} aria-hidden />
      <span>{children}</span>
    </p>
  );
}
