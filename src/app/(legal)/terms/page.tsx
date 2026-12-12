import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Terms of service" };

export default function Terms() {
  return (
    <>
      <h1 className="text-3xl font-medium">Terms of service</h1>
      <p>
        These terms describe use of the Mizan personal and business workspaces. Your deployment
        operator provides the service and identifies any applicable service agreement.
      </p>
      <h2 className="text-xl font-medium">Accounts and authority</h2>
      <p>
        Use an account you are authorised to access. Organisation Owners manage member access and
        are responsible for assigning appropriate roles. Upload only records you are authorised to
        process.
      </p>
      <h2 className="text-xl font-medium">Financial records and estimates</h2>
      <p>
        Tax and zakat figures are estimates prepared from your records and the rules available in
        Mizan. Review them before relying on them or filing. A filing reference records the
        acknowledgement you enter.
      </p>
      <h2 className="text-xl font-medium">Organisation data</h2>
      <p>
        The organisation is responsible for the accuracy and lawful collection of workspace records.
        The operator processes business personal data according to the agreed instructions. See the{" "}
        <Link className="underline" href="/privacy">
          privacy notice
        </Link>{" "}
        and{" "}
        <Link className="underline" href="/dpa">
          DPA template
        </Link>
        .
      </p>
      <h2 className="text-xl font-medium">Export and closure</h2>
      <p>
        Owners can download an organisation archive and request deletion. The workspace remains
        available during the seven-day cancellation window. After archiving, records remain subject
        to applicable retention obligations and legal holds.
      </p>
    </>
  );
}
