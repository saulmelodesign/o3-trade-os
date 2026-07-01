import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrototypeFrame({
  src,
  title,
  description,
}: {
  src: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="flex h-[calc(100vh-1px)] flex-col">
      <header className="flex items-center justify-between border-b border-border bg-card/80 px-6 py-3 backdrop-blur">
        <div>
          <h1 className="text-sm font-semibold leading-tight">{title}</h1>
          {description ? (
            <p className="text-xs text-muted-foreground">{description}</p>
          ) : null}
        </div>
        <Button variant="outline" size="sm" asChild>
          <a href={src} target="_blank" rel="noreferrer">
            <ExternalLink className="mr-2 h-3.5 w-3.5" /> Abrir em nova aba
          </a>
        </Button>
      </header>
      <iframe
        src={src}
        title={title}
        className="flex-1 w-full border-0 bg-background"
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
      />
    </div>
  );
}
