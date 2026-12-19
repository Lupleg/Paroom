import { Clapperboard, Film, House, Info, Scale, Settings } from "lucide-react";

import { Mark } from "@/components/layout/Mark";
import { Button } from "@/components/ui/button";
import { useLibraryStore } from "@/store/library-store";
import { useUiStore, type Page } from "@/store/ui-store";
import { formatBytes } from "@/utils/format";
import { cn } from "@/utils/cn";

const ITEMS: Array<{ page: Page; label: string; icon: typeof House }> = [
  { page: "home", label: "Home", icon: House },
  { page: "recordings", label: "Recordings", icon: Film },
  { page: "studios", label: "Studios", icon: Clapperboard },
  { page: "settings", label: "Settings", icon: Settings },
  { page: "about", label: "About", icon: Info },
];

export function Sidebar() {
  const page = useUiStore((state) => state.page);
  const setPage = useUiStore((state) => state.setPage);
  const storageBytes = useLibraryStore((state) => state.dashboard?.storageBytes);

  return (
    <aside className="flex w-60 shrink-0 flex-col bg-sidebar px-4 text-sidebar-foreground">
      <div className="flex items-center gap-3 pt-6">
        <Mark className="size-8 shrink-0" />
        <div className="min-w-0">
          <div className="text-sm font-medium leading-none tracking-tight">Paroom</div>
          {/* <div className="mt-1 text-xs leading-none text-muted-foreground">Local recorder</div> */}
        </div>
      </div>

      <Button
        className="mt-6 grid h-10 w-full grid-cols-[2rem_minmax(0,1fr)] items-center gap-3 px-0 text-left"
        onClick={() => setPage("record")}
      >
        <span className="size-2 justify-self-center rounded-full bg-record" aria-hidden="true" />
        <span className="truncate leading-none">New recording</span>
      </Button>

      <nav className="mt-5 flex flex-1 flex-col gap-1" aria-label="Primary">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const active = page === item.page;
          return (
            <button
              key={item.page}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => setPage(item.page)}
              className={cn(
                "grid h-10 grid-cols-[2rem_minmax(0,1fr)] items-center gap-3 rounded-xl px-0 text-left text-sm text-muted-foreground transition-colors hover:bg-card hover:text-foreground",
                active && "bg-card font-medium text-foreground shadow-soft",
              )}
            >
              <Icon className="size-4 justify-self-center" />
              <span className="truncate leading-none">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="pb-5">
        <button
          type="button"
          aria-current={page === "legal" ? "page" : undefined}
          onClick={() => setPage("legal")}
          className={cn(
            "grid h-10 w-full grid-cols-[2rem_minmax(0,1fr)] items-center gap-3 rounded-xl px-0 text-left text-sm text-muted-foreground transition-colors hover:bg-card hover:text-foreground",
            page === "legal" && "bg-card font-medium text-foreground shadow-soft",
          )}
        >
          <Scale className="size-4 justify-self-center" />
          <span className="truncate leading-none">Legal</span>
        </button>
        <div className="mt-3 text-xs leading-none text-muted-foreground">
          {storageBytes === undefined ? "Library" : `${formatBytes(storageBytes)} saved`}
        </div>
      </div>
    </aside>
  );
}
