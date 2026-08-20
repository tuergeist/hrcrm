import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LoginForm } from "@/components/login-form";

export const metadata = { title: "Anmelden — HR CRM" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  // Only ever a path of this app - the value is re-checked in the action.
  const target = next?.startsWith("/") && !next.startsWith("//") ? next : "/today";

  return (
    <div className="mx-auto flex w-full max-w-sm flex-1 items-center">
      <Card className="w-full">
        <CardHeader>
          <CardTitle>HR CRM</CardTitle>
        </CardHeader>
        <CardContent>
          <LoginForm next={target} />
        </CardContent>
      </Card>
    </div>
  );
}
