import { cva, type VariantProps } from 'class-variance-authority';
import type { ButtonHTMLAttributes } from 'react';

// Variante local del patrón Button de shadcn/ui. Los enlaces conservan su semántica.
export const buttonVariants = cva('button', {
  variants: {
    variant: { primary: 'button-primary', secondary: 'button-secondary' },
  },
  defaultVariants: { variant: 'primary' },
});
export function Button({
  variant,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants>) {
  return (
    <button
      type="button"
      className={buttonVariants({ variant, className })}
      {...props}
    />
  );
}
