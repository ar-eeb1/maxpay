import SidebarProvider from "@/components/SidebarProvider";
import EntityManager from "@/components/EntityManager";
import { getNavigationPage, getNavigationPath } from "@/lib/paths";

export default function EntityPage({ pageId, resourceKey = pageId, children }) {
  const page = getNavigationPage(pageId);

  return (
    <SidebarProvider activePath={getNavigationPath(page.id)}>
      <div className="grid gap-7">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
            {page.parent ?? "Workspace"}
          </p>
          <h1 className="m-0 text-[clamp(26px,3vw,34px)] font-bold tracking-[-0.035em] text-slate-800">
            {page.label}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">
            Manage {page.label.toLowerCase()} for your MaxPay workspace.
          </p>
        </div>
        {children ?? <EntityManager resourceKey={resourceKey} />}
      </div>
    </SidebarProvider>
  );
}
