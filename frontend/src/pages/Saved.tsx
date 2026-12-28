/** The person's kept texts: open, copy, pass on to be explained, delete. */
import { useQuery } from "@tanstack/react-query";
import { FileText, HeartHandshake, ReceiptText, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { CopyRow } from "../components/CopyRow";
import { Badge, Button, Card, Empty, ErrorNote, Loading, PageHeader } from "../components/ui";
import { t } from "../i18n";
import { get, remove } from "../lib/api";
import { isDemo, useAuth } from "../lib/auth";
import { dateTime } from "../lib/format";
import { handOver } from "../lib/handoff";
import { KIND_NAMES, type Kind } from "../lib/labels";
import type { DocumentPage, DocumentView } from "../lib/types";

function Opened({ id, onGone }: { id: number; onGone: () => void }) {
  const { session } = useAuth();
  const navigate = useNavigate();
  const document = useQuery({ queryKey: ["document", id], queryFn: () => get<DocumentView>(`/documents/${id}`) });
  const [sure, setSure] = useState(false);
  const [error, setError] = useState<unknown>(null);
  if (document.error) return <ErrorNote error={document.error} onRetry={() => void document.refetch()} />;
  if (!document.data) return <Loading />;
  const { title, text } = document.data;

  async function drop() {
    if (!sure) return setSure(true);
    try {
      await remove(`/documents/${id}`);
      onGone();
    } catch (problem) {
      setError(problem);
    }
  }
  const goTo = (path: string) => {
    handOver(text);
    void navigate(path);
  };

  return (
    <Card title={title}>
      <div className="space-y-3">
        {error !== null && <ErrorNote error={error} />}
        <div dir="auto" tabIndex={0} role="region" aria-label={title} className="max-h-96 overflow-y-auto rounded-lg bg-raised p-3 text-sm wrap-anywhere whitespace-pre-wrap">
          {text}
        </div>
        <CopyRow text={text} filename="document.txt">
          <Button onClick={() => goTo("/explain")}>
            <HeartHandshake aria-hidden className="size-4" /> {t("Explain it")}
          </Button>
          <Button onClick={() => goTo("/bill")}>
            <ReceiptText aria-hidden className="size-4" /> {t("Check it as a bill")}
          </Button>
          {!isDemo(session) && (
            <Button variant="danger" onClick={() => void drop()}>
              <Trash2 aria-hidden className="size-4" /> {sure ? t("Press again to delete") : t("Delete")}
            </Button>
          )}
        </CopyRow>
      </div>
    </Card>
  );
}

export default function Saved() {
  const list = useQuery({ queryKey: ["documents"], queryFn: () => get<DocumentPage>("/documents?limit=200") });
  const [open, setOpen] = useState<number | null>(null);
  const header = <PageHeader title={t("My documents")} subtitle={t("Texts you chose to keep, with details hidden. Only you can open them.")} />;

  if (list.error) return <ErrorNote error={list.error} onRetry={() => void list.refetch()} />;
  if (!list.data) return <Loading />;
  if (!list.data.items.length) {
    return (
      <>
        {header}
        <Empty title={t("Nothing kept yet")}>
          <Link to="/" className="font-medium text-brand underline">
            {t("Hide the details of a document, then save it.")}
          </Link>
        </Empty>
      </>
    );
  }
  return (
    <>
      {header}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        <ul className="space-y-2">
          {list.data.items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                aria-current={open === item.id || undefined}
                onClick={() => setOpen(item.id)}
                className="flex min-h-11 w-full items-start gap-2 rounded-lg border border-line bg-surface p-3 text-start text-sm hover:bg-raised aria-[current]:border-brand"
              >
                <FileText aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" />
                <span className="min-w-0">
                  <span className="block font-medium wrap-anywhere">{item.title}</span>
                  <Badge tone="neutral">{t(KIND_NAMES[item.kind as Kind] ?? KIND_NAMES.other)}</Badge>
                  <span className="block text-xs text-ink-soft">{dateTime(item.created_at)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {open !== null && (
          <Opened
            key={open}
            id={open}
            onGone={() => {
              setOpen(null);
              void list.refetch();
            }}
          />
        )}
      </div>
    </>
  );
}
