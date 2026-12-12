import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Data Processing Agreement template" };

export default function DpaTemplate() {
  return (
    <>
      <h1 className="text-3xl font-medium">Data Processing Agreement template</h1>
      <p>
        Complete and agree this template with your service operator before using it as a contract.
      </p>
      <h2 className="text-xl font-medium">Parties and processing details</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>Controller and privacy contact [organisation legal name, address, contact]</li>
        <li>Processor and incident contact [operator legal name, address, contact]</li>
        <li>Subject matter and duration [workspace, service term, exit period]</li>
        <li>
          Purpose [operate the workspace, store records, calculate estimates, deliver notices and
          support exports]
        </li>
        <li>
          Data subjects and categories [members, customer and supplier contacts, identifiers,
          financial records and attachments]
        </li>
        <li>Data locations and safeguards [approved regions, providers and transfer safeguards]</li>
      </ul>
      <h2 className="text-xl font-medium">Processor obligations</h2>
      <p>
        Process personal data on documented controller instructions. Restrict access to authorised
        personnel subject to confidentiality. Maintain appropriate access controls, encryption and
        incident procedures. Identify approved{" "}
        <Link className="underline" href="/sub-processors">
          sub-processors
        </Link>
        , notify the controller of proposed changes, and apply equivalent obligations to them.
      </p>
      <p>
        Assist the controller with data subject requests, security incidents, assessments and
        compliance evidence. Notify the controller of a suspected breach without undue delay through
        the agreed contact. Specify evidence, audit arrangements and incident timelines in the
        service agreement.
      </p>
      <h2 className="text-xl font-medium">Return, retention and deletion</h2>
      <p>
        Agree how records are returned or deleted at the end of processing. Document retained
        categories, legal grounds, retention and backup schedules, holds, access restrictions and
        final deletion procedures.
      </p>
      <p>Effective date and signatures [controller, processor, date]</p>
    </>
  );
}
