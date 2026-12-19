import { Film, House, Info, Settings } from "lucide-react";

import { Mark } from "@/components/layout/Mark";
import { Button } from "@/components/ui/button";
import { useLibraryStore } from "@/store/library-store";
import { useUiStore, type Page } from "@/store/ui-store";
import { formatBytes } from "@/utils/format";
import { cn } from "@/utils/cn";

const ITEMS: Array<{ page: Page; label: string; icon: typeof House }> = [
  { page: "home", label: "Home", icon: House },
  { page: "recordings", label: "Recordings", icon: Film },
  { page: "settings", label: "Settings", icon: Settings },
  { page: "about", label: "About", icon: Info },
];

export function Sidebar() {
  const page = useUiStore((state) => state.page);
  const setPage = useUiStore((state) => state.setPage);
  const storageBytes = useLibraryStore((state) => state.dashboard?.storageBytes);

  return (
    <aside className="flex w-60 shrink-0 flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex items-center gap-3 px-5 pt-6">
        <Mark />
        <div>
          <div className="text-sm font-medium tracking-tight">Paroom</div>
          <div className="text-xs text-muted-foreground">Local recorder</div>
        </div>
      </div>

      <div className="px-4 pt-6">
        <Button className="w-full" onClick={() => setPage("record")}>
          <span className="size-2 rounded-full bg-record" aria-hidden="true" />
          New recording
        </Button>
      </div>

      <nav className="mt-5 flex flex-1 flex-col gap-1 px-3" aria-label="Primary">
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
                "flex h-10 items-center gap-2.5 rounded-xl px-3 text-left text-sm text-muted-foreground transition-colors hover:bg-card hover:text-foreground",
                active && "bg-card font-medium text-foreground shadow-soft",
              )}
            >
              <Icon className="size-4" />
              {item.label}
            </button>
          );
        })}
      </nav>

      <div className="px-5 pb-5 text-xs text-muted-foreground">
        {storageBytes === undefined ? "Library" : `${formatBytes(storageBytes)} saved`}
      </div>
    </aside>
  );
}
