/**
 * The owner: the ONE admin account that may add other admin accounts. It is the admin whose sign-in email is OWNER_EMAIL,
 * set in the host's dashboard (never in git: the repository is public). Nothing on the site can change who that is.
 * Empty or unset means nobody can add admins.
 */
export const ownerEmail = (): string | null => process.env.OWNER_EMAIL?.trim().toLowerCase() || null;

export function isOwner(user: { role: string; email: string } | null | undefined): boolean {
  const owner = ownerEmail();
  return !!owner && user?.role === "ADMIN" && user.email.toLowerCase() === owner;
}
