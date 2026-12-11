import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata, Viewport } from "next";
import { Outfit } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

const outfit = Outfit({ subsets: ["latin"], variable: "--font-outfit", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Mizan", template: "%s · Mizan" },
  description: "Personal income tax and zakat tracker.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0b0b09" },
    { media: "(prefers-color-scheme: light)", color: "#ecebe4" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={outfit.variable} suppressHydrationWarning>
      <body>
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem={false}
          disableTransitionOnChange
        >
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
            <TooltipProvider>{children}</TooltipProvider>
          </ClerkProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
