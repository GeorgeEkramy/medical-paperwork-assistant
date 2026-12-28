/** Keep a text whose details are hidden. The server looks once more before it saves. */
import { Save } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Link } from "react-router";
import { t } from "../i18n";
import { post } from "../lib/api";
import { useAuth } from "../lib/auth";
import { AppError } from "../lib/errors";
import { KIND_NAMES, type Kind } from "../lib/labels";
import { Button, Card, ErrorNote, Field, Select } from "./ui";

export function SaveDocument({ text }: { text: string }) {
  const { session } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState("");
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<Kind>("note");

  if (!session) {
    return (
      <p className="text-sm text-ink-soft">
        <Link to="/login" className="font-medium text-brand underline">
          {t("Sign in")}
        </Link>{" "}
        {t("to keep this text and open it later.")}
      </p>
    );
  }

  async function save(confirmed: boolean) {
    setBusy(true);
    setError(null);
    try {
      await post("/documents", { title, kind, text, confirmed });
      setSaved(text);
    } catch (problem) {
      setError(problem);
    } finally {
      setBusy(false);
    }
  }

  const stillIdentifies = error instanceof AppError && error.values.count !== undefined;
  return (
    <Card title={t("Keep this text")} hint={t("Only the version with details hidden is sent and stored, encrypted.")}>
      <form
        className="space-y-3"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void save(false);
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("Title")} value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={80} autoComplete="off" />
          <Select label={t("Kind of document")} value={kind} onChange={(event) => setKind(event.target.value as Kind)}>
            {Object.entries(KIND_NAMES).map(([value, name]) => (
              <option key={value} value={value}>
                {t(name)}
              </option>
            ))}
          </Select>
        </div>
        {error !== null && <ErrorNote error={error} />}
        {saved === text && (
          <p role="status" className="text-sm font-medium text-ok">
            {t("Saved.")}{" "}
            <Link to="/saved" className="underline">
              {t("See your documents")}
            </Link>
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary" busy={busy}>
            <Save aria-hidden className="size-4" /> {t("Save")}
          </Button>
          {stillIdentifies && (
            <Button variant="danger" busy={busy} onClick={() => void save(true)}>
              {t("I checked it, save anyway")}
            </Button>
          )}
        </div>
      </form>
    </Card>
  );
}
