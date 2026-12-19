import type { ReactNode } from "react";
import { AudioLines, Crop, Scissors, Type } from "lucide-react";

export function StudiosPage() {
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <header>
        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
          Edit
        </p>
        <h1 className="mt-2 text-[2rem] leading-none font-medium tracking-tight">Studios</h1>
        <p className="mt-3 text-sm text-muted-foreground">More features coming soon</p>
      </header>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <SoonTile icon={<Type className="size-5" />} title="Text" />
        <SoonTile icon={<Crop className="size-5" />} title="Crop" />
        <SoonTile icon={<Scissors className="size-5" />} title="Cut" />
        <SoonTile icon={<AudioLines className="size-5" />} title="Audio" />
      </section>
    </div>
  );
}

function SoonTile({ icon, title }: { icon: ReactNode; title: string }) {
  return (
    <div className="flex min-h-28 flex-col items-center justify-center gap-3 rounded-[1.4rem] border border-border bg-card px-3 py-4 text-center shadow-soft">
      <span className="flex size-11 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
        {icon}
      </span>
      <span className="text-sm font-medium tracking-tight">{title}</span>
    </div>
  );
}
