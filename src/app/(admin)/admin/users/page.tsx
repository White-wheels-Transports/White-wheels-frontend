'use client';

import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { listUsers, createUser, changeRole, changeStatus } from '@/lib/api/users';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { PasswordStrength } from '@/components/auth/PasswordStrength';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@/lib/password';
import { Modal } from '@/components/ui/Modal';
import { Table, TableCard, TableMessage, TablePager, TableSkeleton, TBody, Td, Th, THead, Tr } from '@/components/ui/DataTable';
import { useAuthStore } from '@/store/auth';
import type { User, UserRole, UserStatus } from '@/types/user';
import toast from 'react-hot-toast';
import { extractApiError } from '@/lib/api/client';

export default function AdminUsersPage() {
  const currentUser = useAuthStore((state) => state.user);
  const isAdmin = currentUser?.role === 'admin';
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  const [newRole, setNewRole] = useState<UserRole>('user');
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [newStatus, setNewStatus] = useState<UserStatus>('active');
  const [isUpdating, setIsUpdating] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newStaff, setNewStaff] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    role: 'staff' as Extract<UserRole, 'admin' | 'sub_admin' | 'staff'>,
  });

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['admin-users', page, search, roleFilter, statusFilter],
    queryFn: async () => {
      const res = await listUsers({
        page,
        limit: 10,
        search: search || undefined,
        role: (roleFilter as UserRole) || undefined,
        status: (statusFilter as UserStatus) || undefined,
      });
      return res;
    },
  });

  const handleRoleChange = async () => {
    if (!selectedUser) return;
    try {
      setIsUpdating(true);
      await changeRole(selectedUser.id, newRole);
      toast.success(`Role updated to ${newRole}`);
      setIsRoleModalOpen(false);
      refetch();
    } catch (err) {
      toast.error(extractApiError(err) || 'Failed to update role');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleStatusChange = async () => {
    if (!selectedUser) return;
    try {
      setIsUpdating(true);
      await changeStatus(selectedUser.id, newStatus);
      toast.success(`Status updated to ${newStatus}`);
      setIsStatusModalOpen(false);
      refetch();
    } catch (err) {
      toast.error(extractApiError(err) || 'Failed to update status');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleCreateStaff = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      setIsUpdating(true);
      const created = await createUser(newStaff);
      toast.success(`${created.fullName} added as ${created.role.replace('_', ' ')}`);
      setNewStaff({ fullName: '', email: '', phone: '', password: '', role: 'staff' });
      setIsCreateModalOpen(false);
      setPage(1);
      void refetch();
    } catch (error) {
      toast.error(extractApiError(error));
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold">People & access</p>
          <h1 className="mt-2 text-2xl font-black tracking-tight text-white sm:text-3xl">
            User management
          </h1>
          <p className="mt-1 text-sm text-gray-400">
            Review accounts, manage access, and keep staff roles under admin control.
          </p>
        </div>
        {isAdmin && (
          <Button onClick={() => setIsCreateModalOpen(true)}>
            <UserPlus size={16} className="mr-2" />
            Add staff
          </Button>
        )}
      </div>

      {/* Filter toolbar */}
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full sm:max-w-sm">
          <Input
            placeholder="Search by name, email..."
            aria-label="Search users by name or email"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-white focus:outline-none focus:ring-1 focus:ring-gold"
          >
            <option value="">All roles</option>
            <option value="user">User</option>
            <option value="driver">Driver</option>
            <option value="staff">Staff</option>
            <option value="sub_admin">Sub Admin</option>
            <option value="admin">Admin</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-white focus:outline-none focus:ring-1 focus:ring-gold"
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="deactivated">Deactivated</option>
          </select>
        </div>
      </div>

      <TableCard footer={data && <TablePager page={page} limit={10} total={data.total} onPage={setPage} />}>
        <Table>
          <THead>
            <Th>Account</Th>
            <Th className="hidden lg:table-cell">Phone</Th>
            <Th className="hidden sm:table-cell">Role</Th>
            <Th>Status</Th>
            <Th className="hidden xl:table-cell">Joined</Th>
            <Th align="right"><span className="sr-only">Actions</span></Th>
          </THead>
          <TBody>
            {isLoading ? (
              <TableSkeleton colSpan={6} />
            ) : data?.items?.length ? (
              data.items.map((u: User) => (
                <Tr key={u.id}>
                  <Td className="min-w-0">
                    <p className="break-words font-semibold text-white">{u.fullName}</p>
                    <p className="mt-0.5 break-all text-xs text-gray-500">{u.email}</p>
                    <p className="mt-1 text-xs text-gray-500 lg:hidden">{u.phone || 'No phone'}</p>
                    <div className="mt-1.5 sm:hidden"><Badge variant={u.role} /></div>
                  </Td>
                  <Td className="hidden whitespace-nowrap text-gray-400 lg:table-cell">{u.phone || '—'}</Td>
                  <Td className="hidden sm:table-cell"><Badge variant={u.role} /></Td>
                  <Td><Badge variant={u.status} /></Td>
                  <Td className="hidden whitespace-nowrap text-xs text-gray-500 xl:table-cell">
                    {new Date(u.createdAt).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </Td>
                  <Td align="right">
                    <div className="flex flex-col items-end gap-2 sm:flex-row sm:justify-end">
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedUser(u);
                            setNewRole(u.role);
                            setIsRoleModalOpen(true);
                          }}
                          className="inline-flex h-8 items-center rounded-lg border border-gold/40 px-3 text-xs font-semibold text-gold transition-colors hover:bg-gold/10"
                        >
                          Role
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedUser(u);
                          setNewStatus(u.status);
                          setIsStatusModalOpen(true);
                        }}
                        className="inline-flex h-8 items-center rounded-lg border border-border px-3 text-xs font-semibold text-gray-300 transition-colors hover:border-gold/40 hover:text-white"
                      >
                        Access
                      </button>
                    </div>
                  </Td>
                </Tr>
              ))
            ) : (
              <TableMessage colSpan={6}>No users match these filters.</TableMessage>
            )}
          </TBody>
        </Table>
      </TableCard>

      {/* Role Change Modal */}
      <Modal
        isOpen={isRoleModalOpen}
        onClose={() => setIsRoleModalOpen(false)}
        title="Update User Role"
        description={`Assign a new system authorization role for ${selectedUser?.fullName}.`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setIsRoleModalOpen(false)}>
              Cancel
            </Button>
            <Button isLoading={isUpdating} onClick={handleRoleChange}>
              Save Role
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <select
            value={newRole}
            onChange={(e) => setNewRole(e.target.value as UserRole)}
            className="w-full rounded-lg border border-border bg-surface px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-gold"
          >
            <option value="user">User (Passenger / Client)</option>
            <option value="driver">Driver (Fleet operator / Courier rider)</option>
            <option value="staff">Staff (Back-office operator)</option>
            <option value="sub_admin">Sub Admin (Support / Fleet dispatcher)</option>
            <option value="admin">Admin (Full administrative privileges)</option>
          </select>
        </div>
      </Modal>

      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Add a staff account"
        description="Only administrators can create staff accounts and assign their initial role."
        className="max-w-xl"
      >
        <form onSubmit={handleCreateStaff} className="space-y-4">
          <Input
            label="Full name"
            autoComplete="name"
            required
            minLength={2}
            maxLength={100}
            value={newStaff.fullName}
            onChange={(event) => setNewStaff({ ...newStaff, fullName: event.target.value })}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Email"
              type="email"
              autoComplete="email"
              required
              value={newStaff.email}
              onChange={(event) => setNewStaff({ ...newStaff, email: event.target.value })}
            />
            <Input
              label="Phone (international format)"
              type="tel"
              autoComplete="tel"
              placeholder="+2348012345678"
              required
              value={newStaff.phone}
              onChange={(event) => setNewStaff({ ...newStaff, phone: event.target.value })}
            />
          </div>
          <Input
            label="Temporary password"
            type="password"
            autoComplete="new-password"
            minLength={PASSWORD_MIN_LENGTH}
            maxLength={PASSWORD_MAX_LENGTH}
            required
            hint="Share it securely with the new staff member."
            value={newStaff.password}
            onChange={(event) => setNewStaff({ ...newStaff, password: event.target.value })}
          />
          <PasswordStrength
            className="!mt-2"
            password={newStaff.password}
            personal={[newStaff.fullName, newStaff.email]}
          />
          <label className="flex flex-col gap-1.5 text-sm font-medium text-white/80">
            Initial role
            <select
              value={newStaff.role}
              onChange={(event) => setNewStaff({
                ...newStaff,
                role: event.target.value as Extract<UserRole, 'admin' | 'sub_admin' | 'staff'>,
              })}
              className="w-full rounded-lg border border-border bg-surface px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-gold"
            >
              <option value="staff">Staff — operational access</option>
              <option value="sub_admin">Sub-admin — support and fleet access</option>
              <option value="admin">Admin — full access</option>
            </select>
          </label>
          <div className="flex justify-end gap-3 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => setIsCreateModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isUpdating}>
              Create account
            </Button>
          </div>
        </form>
      </Modal>

      {/* Status Change Modal */}
      <Modal
        isOpen={isStatusModalOpen}
        onClose={() => setIsStatusModalOpen(false)}
        title="Update Account Status"
        description={`Update account standing for ${selectedUser?.fullName}.`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setIsStatusModalOpen(false)}>
              Cancel
            </Button>
            <Button isLoading={isUpdating} onClick={handleStatusChange}>
              Save Status
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <select
            value={newStatus}
            onChange={(e) => setNewStatus(e.target.value as UserStatus)}
            className="w-full rounded-lg border border-border bg-surface px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-gold"
          >
            <option value="active">Active (Full access)</option>
            <option value="suspended">Suspended (Temporarily blocked)</option>
            <option value="deactivated">Deactivated (Permanently closed)</option>
          </select>
        </div>
      </Modal>
    </div>
  );
}
