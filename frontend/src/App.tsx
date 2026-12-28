import { lazy, type ReactNode, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router";
import { seesAdmin, useAuth } from "./lib/auth";
import { Layout } from "./components/Layout";
import { NotFound } from "./components/feedback";
import { Loading } from "./components/ui";
import Login from "./pages/Login";
import { t, useLanguage } from "./i18n";

// Pages load on demand so the first screen stays small.
const Hide = lazy(() => import("./pages/Hide"));
const Explain = lazy(() => import("./pages/Explain"));
const Bill = lazy(() => import("./pages/Bill"));
const Saved = lazy(() => import("./pages/Saved"));
const Api = lazy(() => import("./pages/Api"));
const About = lazy(() => import("./pages/About"));
const Admin = lazy(() => import("./pages/Admin"));
const Account = lazy(() => import("./pages/Account"));

export default function App() {
  const { session, restoring } = useAuth();
  useLanguage(); // every page renders again when it changes

  if (restoring) return <Loading label={t("Restoring your session")} />;
  // Hiding and explaining need no account; keeping a document does, and asks for it where the page would be.
  const account = (page: ReactNode) => (session ? page : <Login />);

  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Hide />} />
          {(["login", "register", "reset"] as const).map((mode) => (
            <Route key={mode} path={mode} element={session ? <Navigate to="/" replace /> : <Login key={mode} start={mode} />} />
          ))}
          <Route path="explain" element={<Explain />} />
          <Route path="bill" element={<Bill />} />
          <Route path="developers" element={<Api />} />
          <Route path="account" element={account(<Account />)} />
          <Route path="saved" element={account(<Saved />)} />
          {/* The server enforces the role; this only hides a page that would fail. */}
          <Route path="admin" element={account(seesAdmin(session) ? <Admin /> : <NotFound />)} />
          <Route path="about" element={<About />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
