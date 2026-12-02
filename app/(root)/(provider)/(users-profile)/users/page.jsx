import EntityPage from "@/components/EntityPage";
import UsersDetailsManager from "./_components/UsersDetailsManager";

export default function UsersPage() {
  return (
    <EntityPage pageId="customers">
      <UsersDetailsManager />
    </EntityPage>
  );
}
