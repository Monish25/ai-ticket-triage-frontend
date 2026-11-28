import { useMemo, useState } from "react";
import { FilterX, KeyRound, Pencil, Plus, RotateCcw, UserCog } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import useResource from "../../hooks/useResource";
import { memberService } from "../../services/memberService";
import { userService } from "../../services/userService";
import { ROLES, can, domainLabel, roleLabel } from "../../lib/labels";
import { formatDate } from "../../lib/format";
import PageHeader from "../../components/PageHeader";
import { Button, EmptyState, ErrorBanner, Select, TableSkeleton } from "../../components/ui/controls";
import { Table, TableWrap, Td, Th } from "../../components/ui/DataTable";
import UserFormDialog from "./UserFormDialog";
import SetPasswordDialog from "./SetPasswordDialog";
import ResetDemoDialog from "./ResetDemoDialog";

export default function UserAccounts() {
  const { user } = useAuth();
  const [role, setRole] = useState("");
  const [dialog, setDialog] = useState({ open: false, target: null });
  const [passwordTarget, setPasswordTarget] = useState(null);
  const [resetOpen, setResetOpen] = useState(false);

  const users = useResource((signal) => userService.list(signal), []);
  const members = useResource((signal) => memberService.list(signal), []);

  const memberById = useMemo(() => Object.fromEntries((members.data || []).map((m) => [m.id, m])), [members.data]);
  const takenMemberIds = useMemo(() => new Set((users.data || []).map((u) => u.member_id).filter(Boolean)), [users.data]);
  const rows = useMemo(() => users.data || [], [users.data]);
  const visible = useMemo(() => rows.filter((u) => !role || u.role === role), [rows, role]);

  const open = (target = null) => setDialog({ open: true, target });
  const close = () => setDialog({ open: false, target: null });

  return (
    <div>
      <PageHeader
        title="User accounts"
        context="Only an Administrator can add people. There is no public sign-up."
        actions={(
          <>
            {can(user, "reset_demo") && <Button icon={RotateCcw} onClick={() => setResetOpen(true)}>Reset demo</Button>}
            <Button variant="primary" icon={Plus} onClick={() => open()}>Add user</Button>
          </>
        )}
      />

      <div className="mb-3 flex flex-wrap items-center gap-2" role="search" aria-label="Filter accounts">
        <Select aria-label="Role" className="w-48" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">All roles</option>
          {ROLES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
        </Select>
        {role && <Button size="sm" variant="ghost" icon={FilterX} onClick={() => setRole("")}>Clear filter</Button>}
      </div>

      {users.error ? (
        <ErrorBanner message={users.error.message} onRetry={() => users.reload()} title="Could not load user accounts" />
      ) : (
        <TableWrap className="max-h-[calc(100dvh-13rem)]" label="User accounts">
          {users.loading && !users.data ? <TableSkeleton rows={6} cols={5} /> : visible.length === 0 ? (
            rows.length === 0 ? (
              <EmptyState icon={UserCog} title="No accounts yet" action={<Button variant="primary" icon={Plus} onClick={() => open()}>Add user</Button>}>
                Add the people who may sign in and choose a role for each.
              </EmptyState>
            ) : (
              <EmptyState icon={FilterX} title="No accounts have this role" action={<Button onClick={() => setRole("")}>Clear filter</Button>}>
                Choose a different role, or clear the filter.
              </EmptyState>
            )
          ) : (
            <Table caption="User accounts with role, linked member and status" className="min-w-[760px]">
              <thead>
                <tr><Th>Email</Th><Th>Role</Th><Th>Linked member</Th><Th>Status</Th><Th>Created</Th><Th className="text-right">Actions</Th></tr>
              </thead>
              <tbody>
                {visible.map((u) => (
                  <tr key={u.id} className={u.is_active ? "hover:bg-paper" : "bg-rail/50 text-mute"}>
                    <Td className="font-medium">{u.email}{u.id === user.id && <span className="ml-2 text-meta font-normal text-mute">(you)</span>}</Td>
                    <Td>{roleLabel(u.role)}{u.department && <span className="text-mute">, {domainLabel(u.department)}</span>}</Td>
                    <Td>{u.member_id ? (memberById[u.member_id]?.name || `Member ${u.member_id}`) : <span className="text-mute">-</span>}</Td>
                    <Td>{u.is_active ? "Active" : "Inactive"}</Td>
                    <Td className="whitespace-nowrap">{formatDate(u.created_at)}</Td>
                    <Td className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button size="sm" icon={KeyRound} onClick={() => setPasswordTarget(u)}>Set password</Button>
                        <Button size="sm" icon={Pencil} onClick={() => open(u)}>Edit</Button>
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </TableWrap>
      )}

      <UserFormDialog
        open={dialog.open}
        target={dialog.target}
        members={members.data || []}
        takenMemberIds={takenMemberIds}
        selfId={user.id}
        onClose={close}
        onSaved={() => {
          users.reload({ silent: true });
          members.reload({ silent: true }); // a new Support Agent may have joined the roster
        }}
      />
      <SetPasswordDialog target={passwordTarget} selfId={user.id} onClose={() => setPasswordTarget(null)} />
      <ResetDemoDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onDone={() => { users.reload({ silent: true }); members.reload({ silent: true }); }}
      />
    </div>
  );
}
