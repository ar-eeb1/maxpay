"use client";

import Link from "next/link";
import { useDispatch, useSelector } from "react-redux";
import { NAVIGATION, getNavigationPath } from "@/lib/paths";
import { toggleSection as toggleNavigationSection } from "@/lib/store";
import { USER_ROLES } from "@/lib/userRoles";
import { useSession } from "next-auth/react";
import { useSidebar } from "./SidebarProvider";

export default function Sidebar() {
  const { activePath, closeMobileSidebar, isMobileOpen } = useSidebar();
  const { data: session, status: sessionStatus } = useSession();
  const dispatch = useDispatch();
  const expandedSections = useSelector(
    (state) => state.navigation.expandedSections,
  );

  const toggleSection = (section) => {
    dispatch(toggleNavigationSection(section));
  };
  const navigation =
    sessionStatus === "loading" || !session
      ? []
      : session.user.role === USER_ROLES.ADMIN
        ? NAVIGATION
        : [
            {
              type: "link",
              id: "usersCollection",
              label:
                session.user.role === USER_ROLES.CUSTOMER
                  ? "My Account"
                  : "Collections",
              icon: "users",
            },
          ];

  return (
    <aside
      aria-label="Main navigation"
      className={`fixed inset-y-0 left-0 z-20 flex h-screen w-[200px] shrink-0 -translate-x-full flex-col overflow-hidden rounded-tr-[30px] border-r border-slate-200 bg-white px-[10px] py-[18px] shadow-[3px_0_16px_rgba(34,45,60,0.04)] transition-transform duration-200 print:hidden md:sticky md:top-0 md:translate-x-0 ${
        isMobileOpen ? "translate-x-0" : ""
      }`}
    >
      <Link
        aria-label="MaxPay dashboard"
        className="mx-0.5 mb-[18px] flex min-h-[76px] items-center gap-3 border border-slate-100 px-3.5 py-2.5 text-inherit no-underline"
        href={getNavigationPath("dashboard")}
        onClick={closeMobileSidebar}
      >
        <span
          aria-hidden="true"
          className="grid size-[42px] shrink-0 place-items-center rounded-full bg-gradient-to-br from-sky-500 to-blue-700 text-lg font-extrabold text-white"
        >
          M
        </span>
        <span className="grid gap-0.5">
          <span className="text-[19px] font-extrabold tracking-[1.4px] text-sky-700">MAXPAY</span>
          <span className="text-[11px] text-slate-500">Billing workspace</span>
        </span>
      </Link>

      <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-px pb-3">
        {navigation.map((item) => {
          if (item.type === "link") {
            const path = getNavigationPath(item.id);
            const isActive = activePath === path;

            return (
              <Link
                aria-current={isActive ? "page" : undefined}
                className={`flex min-h-[42px] w-full items-center gap-[11px] rounded-lg border px-[11px] text-left text-sm font-medium no-underline transition hover:bg-slate-50 ${
                  isActive
                    ? "border-sky-100 bg-sky-50 text-sky-700"
                    : "border-transparent text-slate-700"
                }`}
                href={path}
                key={item.id}
                onClick={closeMobileSidebar}
              >
                <NavIcon name={item.icon} />
                <span>{item.label}</span>
              </Link>
            );
          }

          const isExpanded = expandedSections[item.id];

          return (
            <section key={item.id}>
              <button
                aria-expanded={isExpanded}
                className={`flex min-h-[42px] w-full items-center gap-[11px] rounded-lg border px-[11px] text-left text-sm font-medium transition hover:bg-slate-50 ${
                  item.items.some((child) => getNavigationPath(child.id) === activePath)
                  ? " border-sky-100 bg-sky-50 text-sky-700"
                  : " border-transparent text-slate-700"
                }`}
                onClick={() => toggleSection(item.id)}
                type="button"
              >
                <NavIcon name={item.icon} />
                <span>{item.label}</span>
                <ChevronIcon expanded={isExpanded} />
              </button>
              {isExpanded && (
                <div className="grid gap-px py-1 pl-5">
                  {item.items.map((child) => {
                    const path = getNavigationPath(child.id);
                    const isActive = activePath === path;

                    return (
                      <Link
                        aria-current={isActive ? "page" : undefined}
                        className={`flex min-h-[35px] items-center gap-[13px] rounded-md pr-2 text-[13px] no-underline transition hover:bg-slate-50 ${
                          isActive ? "font-semibold text-sky-700" : "text-slate-700"
                        }`}
                        href={path}
                        key={child.id}
                        onClick={closeMobileSidebar}
                      >
                        <svg
                          aria-hidden="true"
                          className="h-5 w-4 shrink-0 text-slate-400"
                          fill="none"
                          viewBox="0 0 16 20"
                        >
                          <path
                            d="M2 0v12c0 4 2 6 6 6"
                            stroke="currentColor"
                            strokeLinecap="round"
                            strokeWidth="1.2"
                          />
                        </svg>
                        <span>{child.label}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </nav>
    </aside>
  );
}

function NavIcon({ name }) {
  const icons = {
    dashboard: (
      <>
        <rect height="11" rx="1" width="16" x="4" y="5" />
        <path d="M8 20h8M12 16v4" />
      </>
    ),
    company: (
      <>
        <path d="M4 20V8l8-4v16M12 10h8v10M7 9h2m-2 4h2m-2 4h2m8-3h1m-1 3h1" />
        <path d="M3 20h18" />
      </>
    ),
    area: (
      <>
        <path d="M4 6.5 9 4l6 2.5L20 4v13.5L15 20l-6-2.5L4 20zM9 4v13.5m6-11V20" />
        <circle cx="15" cy="9" r="1.3" />
      </>
    ),
    users: (
      <>
        <circle cx="9" cy="8" r="3" />
        <path d="M3.5 19v-1.5a5.5 5.5 0 0 1 11 0V19zM16 5.5a3 3 0 0 1 0 5.8m1 3a4.5 4.5 0 0 1 3.5 4.4V19h-4" />
      </>
    ),
    logs: (
      <>
        <path d="M8 5h12v15H8zM4 8v14h12" />
        <path d="M11 9h6m-6 4h6m-6 4h4" />
      </>
    ),
    reports: (
      <>
        <path d="M5 3h10l4 4v14H5z" />
        <path d="M14 3v5h5M8 12h8m-8 4h8m-8 4h5" />
      </>
    ),
  };

  return (
    <svg
      aria-hidden="true"
      className="h-[19px] w-[19px] shrink-0"
      fill="none"
      height="19"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
      viewBox="0 0 24 24"
      width="19"
    >
      {icons[name]}
    </svg>
  );
}

function ChevronIcon({ expanded }) {
  return (
    <svg
      aria-hidden="true"
      className={`ml-auto h-4 w-4 shrink-0 text-slate-400 transition-transform ${
        expanded ? "rotate-180" : ""
      }`}
      fill="none"
      height="16"
      viewBox="0 0 24 24"
      width="16"
    >
      <path d="m7 10 5 5 5-5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
    </svg>
  );
}
