import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacy notice" };

export default function PrivacyNotice() {
  return (
    <>
      <h1 className="text-3xl font-medium">Privacy notice</h1>
      <p>
        The operator of your Mizan deployment is responsible for this notice and the service it
        operates. If your employer invited you, your employer manages your access to its business
        workspace.
      </p>
      <h2 className="text-xl font-medium">What Mizan processes</h2>
      <p>
        Mizan uses account and session data to authenticate you. Personal workspaces store the
        financial records and settings you enter for your own tax and zakat estimates. Business
        workspaces store company details, member and contact information, transactions, tax records,
        uploaded documents and activity history. Mizan uses these records to calculate estimates,
        track deadlines, generate reports and maintain security and audit controls.
      </p>
      <h2 className="text-xl font-medium">Controller and processor roles</h2>
      <p>
        The organisation controls personal data entered into its business workspace, including
        customer and supplier data. The service operator processes those records on the
        organisation’s instructions. The operator acts as controller when it decides how to process
        account and service administration data for its own purposes. The{" "}
        <Link className="underline" href="/dpa">
          DPA template
        </Link>{" "}
        describes the parties’ business-data responsibilities.
      </p>
      <h2 className="text-xl font-medium">Service providers and transfers</h2>
      <p>
        The operator may use providers for hosting, databases, identity, email delivery and file
        storage. Provider and region details depend on your deployment. See the{" "}
        <Link className="underline" href="/sub-processors">
          sub-processor list
        </Link>
        .
      </p>
      <h2 className="text-xl font-medium">Access, correction and retention</h2>
      <p>
        Business Owners can export their organisation data or request deletion from Settings. A
        request starts a seven-day grace period, followed by archiving and retention for applicable
        tax and legal obligations. Permanent deletion is paused while the retention policy needs
        verification or a hold is active. Backup retention may differ from the active database.
      </p>
      <p>
        For a request about customer or supplier information, contact the organisation that controls
        the workspace. For account or personal-workspace requests, contact the operator of your
        Mizan deployment.
      </p>
    </>
  );
}
