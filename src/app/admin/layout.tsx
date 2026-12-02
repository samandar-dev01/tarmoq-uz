import { Container } from "@/components/ui/Container";

// Width only. The admin pages are in the side menu (src/lib/shellNav.ts), which is drawn around every page.
// Every admin PAGE and API route re-checks the ADMIN role itself.
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <Container size="xl">{children}</Container>;
}
