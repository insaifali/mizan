import { ClerkProvider } from "@clerk/nextjs";

export function AuthProvider({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <ClerkProvider
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/dashboard"
      signUpFallbackRedirectUrl="/dashboard"
      afterSignOutUrl="/sign-in"
      appearance={{
        variables: {
          colorPrimary: "var(--primary)",
          colorPrimaryForeground: "var(--primary-foreground)",
          colorBackground: "var(--panel)",
          colorForeground: "var(--foreground)",
          colorMutedForeground: "var(--muted-foreground)",
          colorInput: "var(--panel-raised)",
          colorInputForeground: "var(--foreground)",
          colorDanger: "var(--danger)",
          colorSuccess: "var(--success)",
          fontFamily: "var(--font-outfit), system-ui, sans-serif",
          borderRadius: "var(--radius)",
        },
        elements: {
          cardBox: "max-w-full rounded-card! shadow-panel!",
          card: "rounded-card! border backdrop-blur-xl",
          formFieldInput: "min-h-11",
          formButtonPrimary: "min-h-11",
          socialButtonsBlockButton: "min-h-11",
          userButtonPopoverCard: "border backdrop-blur-xl",
        },
      }}
    >
      {children}
    </ClerkProvider>
  );
}
