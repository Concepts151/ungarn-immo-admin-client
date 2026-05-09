"use client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { signIn, useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import { useGetAuthUserQuery } from "@/state/api";
import { logout } from "@/utils/actions";
import toast, { Toaster } from "react-hot-toast";
import { useMatrixStore } from "@/store/matrixStore";
import { initializeMatrixClient } from "@/lib/matrixUtils";
import { Spinner } from "@/components/ui/spinner";
import { useRouter } from "next/navigation";

export function LoginForm({
  className,
  ...props
}: React.ComponentProps<"div">) {
  const { data: session, status } = useSession();
  const { data: authData, refetch } = useGetAuthUserQuery(undefined, {
    skip: status !== "authenticated",
  });
  const router = useRouter();
  const [formData, setFormData] = useState({ email: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const setMatrixCredentials = useMatrixStore(
    (state) => state.setMatrixCredentials
  );

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const result = await signIn("credentials", {
        email: formData.email,
        password: formData.password,
        redirect: false,
      });

      if (result?.error) {
        setError("Invalid email or password");
        toast.error("Invalid credentials");
        return;
      }

      toast.success("Login Successful!");

      // Refetch auth user to get Matrix credentials
      const { data: authUserData } = await refetch();

      // Initialize Matrix if credentials are available (only on client side)
      if (typeof window !== "undefined" && authUserData?.matrix) {
        try {
          setMatrixCredentials({
            matrixUserId: authUserData.matrix.matrixUserId,
            matrixAccessToken: authUserData.matrix.matrixAccessToken,
            matrixHomeserver: authUserData.matrix.matrixHomeserver,
          });

          // Wait a bit for Matrix SDK to load, then initialize
          setTimeout(() => {
            try {
              initializeMatrixClient(
                authUserData.matrix.matrixUserId,
                authUserData.matrix.matrixAccessToken,
                authUserData.matrix.matrixHomeserver
              );
              console.log("Matrix client initialized successfully");
            } catch (matrixInitError) {
              console.error(
                "Failed to initialize Matrix client:",
                matrixInitError
              );
            }
          }, 500);
        } catch (matrixError) {
          console.error("Failed to set Matrix credentials:", matrixError);
        }
      }

      setFormData({ email: "", password: "" });
    } catch (err: any) {
      setError(err.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (status === "loading") return;
    
    if (status === "authenticated" && authData?.user?.role === "ADMIN") {
      console.log("Admin logged in, redirecting...");
      router.push("/dashboard");
    } else if (status === "authenticated") {
      console.log("Authenticated but not an admin.");
      toast.error("Unauthorized access.");
      logout();
    }
  }, [authData, status, router]);

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card>
        <CardHeader className="text-center">
          <CardTitle className="text-xl">Welcome back</CardTitle>
          <CardDescription>Login with your Admin account</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="email">Email</FieldLabel>
                <Input
                  id="email"
                  type="email"
                  name="email"
                  placeholder="m@example.com"
                  required
                  onChange={handleChange}
                  value={formData.email}
                  disabled={loading}
                />
              </Field>
              <Field>
                <div className="flex items-center">
                  <FieldLabel htmlFor="password">Password</FieldLabel>
                  <a
                    href="#"
                    className="ml-auto text-sm underline-offset-4 hover:underline"
                  >
                    Forgot your password?
                  </a>
                </div>
                <Input
                  id="password"
                  type="password"
                  name="password"
                  placeholder="Password"
                  required
                  onChange={handleChange}
                  value={formData.password}
                  disabled={loading}
                />
              </Field>
              <Field>
                <Button type="submit" disabled={loading}>
                  {loading ? (
                    <>
                      <Spinner /> Signing in...
                    </>
                  ) : (
                    "Sign In"
                  )}
                </Button>
              </Field>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
