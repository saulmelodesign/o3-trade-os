import { cn } from "@/lib/utils";

interface Props {
  className?: string;
  title?: string;
}

/** Símbolo da O3 Trade (o "3" geométrico). Herda a cor do texto: use text-* para colorir. */
export function O3Mark({ className, title = "O3 Trade" }: Props) {
  return (
    <svg
      viewBox="0 0 76 63"
      xmlns="http://www.w3.org/2000/svg"
      fill="currentColor"
      role="img"
      aria-label={title}
      className={cn("h-4 w-5", className)}
    >
      <title>{title}</title>
      <path d="M10.3117 0L0 10.1014V24.5854H10.098V9.94105H65.2894V16.7287L51.9323 29.7697H25.2182V39.7641H56.3669L65.1291 31.2661V52.1637H10.098V37.5194H0V52.1103L10.3117 62.2116H65.1291L75.2271 52.3241V28.968H67.4265L75.3873 21.2182V10.0479L65.1291 0H10.3117Z" />
    </svg>
  );
}
