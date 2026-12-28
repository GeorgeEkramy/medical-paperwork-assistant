/** For hospital software: the same hiding over an API, including FHIR records. */
import { Link } from "react-router";
import { ApiKeys } from "../components/ApiKeys";
import { Card, PageHeader } from "../components/ui";
import { t } from "../i18n";
import { isDemo, useAuth } from "../lib/auth";

const code = (text: string) => (
  <pre dir="ltr" tabIndex={0} className="overflow-x-auto rounded-lg bg-raised p-3 font-mono text-xs">
    {text}
  </pre>
);

export default function Api() {
  const { session } = useAuth();
  const origin = window.location.origin;
  return (
    <>
      <PageHeader title={t("Hospital API")} subtitle={t("Let your own software hide details, one text, many texts or FHIR records at a time.")} />
      <div className="space-y-4">
        <Card title={t("One text")} hint={t("Send up to 20 texts at once to /api/v1/deidentify/batch.")}>
          {code(`curl ${origin}/api/v1/deidentify \\
  -H "Authorization: Bearer YOUR_KEY" -H "Content-Type: application/json" \\
  -d '{"text":"John Smith, 555-123-4567","country":"US","style":"label","strictness":"strict"}'`)}
        </Card>
        <Card title={t("A FHIR record or bundle")} hint={t("Identifying fields are removed, birth dates become years and free text is hidden. Attachments other than plain text are removed.")}>
          {code(`curl "${origin}/api/v1/fhir/\\$de-identify?country=EG&style=surrogate&subject=patient-1" \\
  -H "Authorization: Bearer YOUR_KEY" -H "Content-Type: application/fhir+json" \\
  -d @bundle.json`)}
        </Card>
        <Card title={t("Privacy")}>
          <p className="text-sm">{t("Text sent to the API is processed in memory and is neither stored nor written to logs. For notes that must not leave your building, run the server yourself.")}</p>
        </Card>
        {!session || isDemo(session) ? (
          <p className="text-sm">
            <Link to="/register" className="font-medium text-brand underline">
              {t("Create an account")}
            </Link>{" "}
            {t("to make a key for your software.")}
          </p>
        ) : (
          <ApiKeys />
        )}
      </div>
    </>
  );
}
