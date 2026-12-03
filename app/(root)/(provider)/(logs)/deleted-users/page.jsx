import EntityPage from "@/components/EntityPage";
import DeletedUsersManager from "./_components/DeletedUsersManager";

export default function DeletedUsersPage() {
  return (
    <EntityPage pageId="deletedUsers">
      <DeletedUsersManager />
    </EntityPage>
  );
}
